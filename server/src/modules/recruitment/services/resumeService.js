/**
 * Scoped Candidate Resume Upload, Replacement Cleanup & Authorized Download Service
 *
 * Uses storageProvider abstraction (server/src/modules/storage/storageProvider.js)
 * outside public webroots and restricts downloads strictly to:
 *  - The owning candidate
 *  - Active recruiters/admins of organizations to which the candidate applied
 *  - Placement Heads of institutions to which the student applied (scoped)
 *  - Platform Super Admin
 */

const path = require('path');
const crypto = require('crypto');
const User = require('../../identity/models/User');
const InstitutionMembership = require('../../identity/models/InstitutionMembership');
const { JobApplication, RecruiterMembership } = require('../models');
const auditService = require('../../rbac/auditService');
const { isSuperAdminRole } = require('../../rbac/roles');
const { getStorageProvider } = require('../../storage/storageProvider');
const { createHttpError } = require('./txHelper');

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

const resolveResumeExt = (meta = {}) => {
  const nameExt = path.extname(meta.fileName || '').toLowerCase();
  if (EXT_TO_MIME.has(nameExt)) return nameExt;
  return MIME_TO_EXT.get(meta.mimeType) || '.pdf';
};

const resolveResumeStorageKey = (ownerId, meta = {}) => {
  if (meta.storageKey) return meta.storageKey;
  const ext = resolveResumeExt(meta);
  return `resumes/${String(ownerId)}/${String(meta.resumeId)}${ext}`;
};

const cleanupResumeIfUnreferenced = async ({ userId, resumeMeta, storage }) => {
  if (!resumeMeta || !resumeMeta.resumeId) {
    return { cleaned: false, preservedForApplications: false };
  }
  const referenced = await JobApplication.exists({ 'resume.resumeId': resumeMeta.resumeId });
  if (referenced) {
    return { cleaned: false, preservedForApplications: true };
  }
  try {
    const key = resolveResumeStorageKey(userId, resumeMeta);
    const del = await storage.deleteObject({ key });
    return { cleaned: Boolean(del?.deleted), preservedForApplications: false };
  } catch {
    return { cleaned: false, preservedForApplications: false };
  }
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

  const existingUser = await User.findById(userId).select('careerProfile.resume').lean();
  const previousResume = existingUser?.careerProfile?.resume || null;

  const storage = getStorageProvider();
  const resumeId = `${crypto.randomUUID()}`;
  const storageKey = `resumes/${String(userId)}/${resumeId}${ext}`;
  const stored = await storage.putObject({ key: storageKey, buffer, contentType: normalizedMime });

  const meta = {
    resumeId,
    fileName: cleanFileName.endsWith(ext) ? cleanFileName : `${cleanFileName}${ext}`,
    mimeType: normalizedMime,
    url: `/api/v1/recruitment/resumes/${resumeId}`,
    storageKey: stored.key,
    storageProvider: stored.provider || storage.providerName || 'local',
    sizeBytes: buffer.length,
    uploadedAt: new Date()
  };

  await User.findByIdAndUpdate(userId, { $set: { 'careerProfile.resume': meta } });

  let replacementInfo = { cleaned: false, preservedForApplications: false };
  if (previousResume?.resumeId && previousResume.resumeId !== resumeId) {
    replacementInfo = await cleanupResumeIfUnreferenced({
      userId,
      resumeMeta: previousResume,
      storage
    });
  }

  await auditService.recordAuditEvent({
    actorId: userId,
    targetEntityType: 'Resume',
    targetEntityId: resumeId,
    action: 'recruitment.resume.uploaded',
    ipAddress,
    status: 'SUCCESS',
    metadata: {
      fileName: meta.fileName,
      sizeBytes: meta.sizeBytes,
      storageProvider: meta.storageProvider,
      replacedAndCleaned: replacementInfo.cleaned,
      preservedPreviousForApplications: replacementInfo.preservedForApplications
    }
  });

  return meta;
};

const getMyResume = async (userId) => {
  const user = await User.findById(userId).select('careerProfile.resume').lean();
  const resume = user?.careerProfile?.resume;
  return resume && resume.resumeId ? resume : null;
};

const deleteMyResume = async ({ userId, ipAddress = '' }) => {
  if (!userId) {
    throw createHttpError('Authentication required', 401);
  }

  const user = await User.findById(userId).select('careerProfile.resume').lean();
  const currentResume = user?.careerProfile?.resume;
  if (!currentResume || !currentResume.resumeId) {
    return { removed: false, cleanedFromStorage: false, preservedForApplications: false };
  }

  await User.findByIdAndUpdate(userId, {
    $set: {
      'careerProfile.resume': {
        resumeId: '',
        fileName: '',
        mimeType: '',
        url: '',
        storageKey: '',
        storageProvider: 'local',
        sizeBytes: 0,
        uploadedAt: null
      }
    }
  });

  const storage = getStorageProvider();
  const cleanup = await cleanupResumeIfUnreferenced({
    userId,
    resumeMeta: currentResume,
    storage
  });

  await auditService.recordAuditEvent({
    actorId: userId,
    targetEntityType: 'Resume',
    targetEntityId: currentResume.resumeId,
    action: 'recruitment.resume.deleted',
    ipAddress,
    status: 'SUCCESS',
    metadata: {
      fileName: currentResume.fileName || '',
      cleanedFromStorage: cleanup.cleaned,
      preservedForApplications: cleanup.preservedForApplications
    }
  });

  return {
    removed: true,
    cleanedFromStorage: cleanup.cleaned,
    preservedForApplications: cleanup.preservedForApplications
  };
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

  const ext = resolveResumeExt(meta);
  const storage = getStorageProvider();
  const storageKey = resolveResumeStorageKey(ownerId, meta);

  let buffer;
  try {
    buffer = await storage.getObject({ key: storageKey });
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
  deleteMyResume,
  getAuthorizedResumeFile,
  MAX_RESUME_BYTES
};
