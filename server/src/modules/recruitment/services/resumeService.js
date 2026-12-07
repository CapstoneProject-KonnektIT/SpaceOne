/**
 * Scoped Candidate Resume Upload & Authorized Download Service
 *
 * Allows authenticated INDIVIDUAL_USER and STUDENT candidates to upload PDF,
 * DOC, or DOCX resumes (max 4 MB) without third-party dependencies, stores them
 * safely outside public webroots, and restricts downloads strictly to:
 *  - The owning candidate
 *  - Active recruiters/admins of organizations to which the candidate applied
 *  - Placement Heads of institutions to which the student applied (scoped)
 *  - Platform Super Admin
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const User = require('../../identity/models/User');
const InstitutionMembership = require('../../identity/models/InstitutionMembership');
const { JobApplication, RecruiterMembership } = require('../models');
const auditService = require('../../rbac/auditService');
const { isSuperAdminRole } = require('../../rbac/roles');
const { createHttpError } = require('./txHelper');

const UPLOAD_ROOT = path.resolve(__dirname, '../../../../uploads/resumes');
const MAX_RESUME_BYTES = 4 * 1024 * 1024;
const RESUME_ID_REGEX = /^[a-f0-9-]{16,80}$/i;

const EXT_TO_MIME = new Map([
  ['.pdf', 'application/pdf'],
  ['.doc', 'application/msword'],
  ['.docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document']
]);

const MIME_TO_EXT = new Map([
  ['application/pdf', '.pdf'],
  ['application/msword', '.doc'],
  ['application/vnd.openxmlformats-officedocument.wordprocessingml.document', '.docx']
]);

const hasValidMagicBytes = (buf, ext) => {
  if (!Buffer.isBuffer(buf) || buf.length < 4) return false;
  if (ext === '.pdf') {
    return buf.slice(0, 5).toString('ascii') === '%PDF-';
  }
  if (ext === '.docx') {
    return buf[0] === 0x50 && buf[1] === 0x4b && buf[2] === 0x03 && buf[3] === 0x04;
  }
  if (ext === '.doc') {
    return buf[0] === 0xd0 && buf[1] === 0xcf && buf[2] === 0x11 && buf[3] === 0xe0;
  }
  return false;
};

const sanitizeFileName = (rawName) => {
  const base = path.basename(String(rawName || 'resume.pdf')).replace(/[^a-zA-Z0-9._-]/g, '_');
  return base.slice(0, 140) || 'resume.pdf';
};

const uploadResume = async ({
  userId,
  fileName,
  mimeType = '',
  contentBase64 = '',
  ipAddress = ''
}) => {
  if (!userId) {
    throw createHttpError('Authentication required', 401);
  }

  const cleanFileName = sanitizeFileName(fileName);
  const rawExt = path.extname(cleanFileName).toLowerCase();
  const ext = EXT_TO_MIME.has(rawExt) ? rawExt : MIME_TO_EXT.get(String(mimeType || '').toLowerCase()) || '';
  if (!ext || !EXT_TO_MIME.has(ext)) {
    throw createHttpError('Only PDF, DOC, or DOCX resume files are supported', 400);
  }

  const normalizedMime = EXT_TO_MIME.get(ext);
  const base64Body = String(contentBase64 || '').replace(/^data:[^;]+;base64,/i, '').trim();
  if (!base64Body) {
    throw createHttpError('Resume file content is required', 400);
  }

  const buffer = Buffer.from(base64Body, 'base64');
  if (!buffer.length || buffer.length > MAX_RESUME_BYTES) {
    throw createHttpError('Resume file size must be between 1 byte and 4 MB', 400);
  }

  if (!hasValidMagicBytes(buffer, ext)) {
    throw createHttpError(`Invalid ${ext.slice(1).toUpperCase()} file signature`, 400);
  }

  const resumeId = `${crypto.randomUUID()}`;
  const storedFileName = `${resumeId}${ext}`;
  const userDir = path.join(UPLOAD_ROOT, String(userId));
  await fs.promises.mkdir(userDir, { recursive: true });
  await fs.promises.writeFile(path.join(userDir, storedFileName), buffer);

  const meta = {
    resumeId,
    fileName: cleanFileName.endsWith(ext) ? cleanFileName : `${cleanFileName}${ext}`,
    mimeType: normalizedMime,
    url: `/api/v1/recruitment/resumes/${resumeId}`,
    sizeBytes: buffer.length,
    uploadedAt: new Date()
  };

  await User.findByIdAndUpdate(userId, { $set: { 'careerProfile.resume': meta } });

  await auditService.recordAuditEvent({
    actorId: userId,
    targetEntityType: 'Resume',
    targetEntityId: resumeId,
    action: 'recruitment.resume.uploaded',
    ipAddress,
    status: 'SUCCESS',
    metadata: { fileName: meta.fileName, sizeBytes: meta.sizeBytes }
  });

  return meta;
};

const getMyResume = async (userId) => {
  const user = await User.findById(userId).select('careerProfile.resume').lean();
  const resume = user?.careerProfile?.resume;
  return resume && resume.resumeId ? resume : null;
};

const getAuthorizedResumeFile = async ({ resumeId, actor }) => {
  const cleanId = String(resumeId || '').trim();
  if (!RESUME_ID_REGEX.test(cleanId)) {
    throw createHttpError('Invalid resume identifier', 400);
  }

  const [ownerUser, matchingApps] = await Promise.all([
    User.findOne({ 'careerProfile.resume.resumeId': cleanId })
      .select('_id careerProfile.resume')
      .lean(),
    JobApplication.find({ 'resume.resumeId': cleanId })
      .select('candidateId organizationId ownerInstitutionId resume')
      .lean()
  ]);

  const ownerId =
    ownerUser?._id?.toString() || matchingApps[0]?.candidateId?.toString() || null;
  const meta = ownerUser?.careerProfile?.resume || matchingApps[0]?.resume || null;

  if (!ownerId || !meta) {
    throw createHttpError('Resume not found', 404);
  }

  const actorId = String(actor?._id || actor?.id || '');
  let authorized =
    actorId === ownerId || isSuperAdminRole(actor?.platformRole);

  if (!authorized && matchingApps.length > 0) {
    const appOrgIds = matchingApps.map((a) => a.organizationId).filter(Boolean);
    if (appOrgIds.length > 0) {
      const recMember = await RecruiterMembership.findOne({
        userId: actor._id,
        organizationId: { $in: appOrgIds },
        status: 'ACTIVE'
      })
        .select('_id')
        .lean();
      if (recMember) authorized = true;
    }

    const appInstIds = matchingApps.map((a) => a.ownerInstitutionId).filter(Boolean);
    if (!authorized && appInstIds.length > 0) {
      const [placementHead, candidateStudent] = await Promise.all([
        InstitutionMembership.findOne({
          userId: actor._id,
          institutionId: { $in: appInstIds },
          role: 'PLACEMENT_HEAD',
          status: 'ACTIVE'
        })
          .select('_id')
          .lean(),
        InstitutionMembership.findOne({
          userId: ownerId,
          institutionId: { $in: appInstIds },
          status: 'ACTIVE'
        })
          .select('_id')
          .lean()
      ]);
      if (placementHead && candidateStudent) authorized = true;
    }
  }

  if (!authorized) {
    throw createHttpError('Forbidden: you are not authorized to access this resume', 403);
  }

  const ext = EXT_TO_MIME.has(path.extname(meta.fileName || '').toLowerCase())
    ? path.extname(meta.fileName || '').toLowerCase()
    : MIME_TO_EXT.get(meta.mimeType) || '.pdf';
  const filePath = path.join(UPLOAD_ROOT, ownerId, `${cleanId}${ext}`);

  let buffer;
  try {
    buffer = await fs.promises.readFile(filePath);
  } catch {
    throw createHttpError('Resume file is unavailable on storage', 404);
  }

  return {
    buffer,
    fileName: meta.fileName || `resume${ext}`,
    mimeType: meta.mimeType || EXT_TO_MIME.get(ext) || 'application/pdf',
    sizeBytes: buffer.length
  };
};

module.exports = {
  uploadResume,
  getMyResume,
  getAuthorizedResumeFile,
  MAX_RESUME_BYTES
};
