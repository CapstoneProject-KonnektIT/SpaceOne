const crypto = require('crypto');
const mongoose = require('mongoose');
const Institution = require('../models/Institution');
const OrganizationApplication = require('../models/OrganizationApplication');
const InstitutionMembership = require('../models/InstitutionMembership');
const VerificationToken = require('../models/VerificationToken');
const User = require('../models/User');
const emailService = require('./emailService');
const departmentService = require('./departmentService');
const notificationService = require('../../notifications/services/notificationService');
const { syncTenantForInstitution } = require('../../rbac/services/tenantSyncService');
const { emitActivity } = require('../../../events');
const { invalidateUserAuthorization } = require('../../rbac/sessionSecurity');
const { recordAuditEvent } = require('../../rbac/auditService');

const SIMPLE_EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const OTP_RESEND_COOLDOWN_MS = 60 * 1000;
const INVITATION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

const createMembershipError = (message, statusCode = 400, code = null) => {
  const err = new Error(message);
  err.statusCode = statusCode;
  if (code) err.code = code;
  return err;
};

const deriveDomainFromInput = (domainInput, emailInput) => {
  const fromDomain = String(domainInput || '')
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/^www\./, '')
    .split('/')[0];
  if (fromDomain) return fromDomain;
  const email = String(emailInput || '').trim().toLowerCase();
  return email.includes('@') ? email.split('@')[1] || '' : '';
};

const isValidHttpUrl = (value) => {
  if (!value || typeof value !== 'string') return false;
  try {
    const parsed = new URL(value.trim());
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
};

const sanitizeApplicationStatusDto = (app) => ({
  _id: app._id,
  organizationName: app.organizationName,
  organizationType: app.organizationType,
  officialEmail: app.officialEmail,
  officialDomain: app.officialDomain,
  status: app.status,
  officialEmailVerified: Boolean(app.officialEmailVerified),
  expectedUserCount: app.expectedUserCount || null,
  additionalInfoRequestNote: app.additionalInfoRequestNote || '',
  additionalInfoRequestedAt: app.additionalInfoRequestedAt || null,
  additionalInfoResponse: app.additionalInfoResponse || '',
  additionalInfoSubmittedAt: app.additionalInfoSubmittedAt || null,
  reviewDecisionReason: app.reviewDecisionReason || '',
  createdAt: app.createdAt,
  updatedAt: app.updatedAt
});

const notifyAndEmailInvitation = async ({
  institution,
  targetUser,
  role,
  invitedByUserId,
  membership
}) => {
  const result = { notificationSent: false, emailSent: false };
  const roleLabel = String(role || 'STUDENT')
    .replaceAll('_', ' ')
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase());

  let inviterName = '';
  if (invitedByUserId) {
    try {
      const inviter = await User.findById(invitedByUserId).select('name').lean();
      inviterName = inviter?.name || '';
    } catch {
      inviterName = '';
    }
  }

  try {
    const inviteTs = membership.invitedAt
      ? new Date(membership.invitedAt).getTime()
      : Date.now();
    await notificationService.createBulkNotifications({
      recipientIds: [targetUser._id],
      senderId: invitedByUserId || null,
      institutionId: institution._id,
      type: 'INSTITUTION_INVITATION',
      title: `Invitation to join ${institution.name}`,
      message: `${inviterName || 'An administrator'} invited you to join ${institution.name} as ${roleLabel}.`,
      resourceType: 'institution',
      resourceId: institution._id,
      actionUrl: '/profile?tab=institutions',
      dedupeKey: `inst-invite:${institution._id}:${targetUser._id}:${inviteTs}`,
      metadata: {
        institutionName: institution.name,
        role,
        membershipId: membership._id.toString()
      }
    });
    result.notificationSent = true;
  } catch {
    result.notificationSent = false;
  }

  if (emailService.isSmtpConfigured() || emailService.hasCustomTransporter()) {
    try {
      await emailService.sendInstitutionInvitationEmail({
        to: targetUser.email,
        userName: targetUser.name || targetUser.email,
        institutionName: institution.name,
        roleLabel,
        inviterName,
        expiresAt: membership.invitationExpiresAt || null
      });
      result.emailSent = true;
    } catch {
      result.emailSent = false;
    }
  }

  return result;
};

/**
 * Retrieve all memberships for a global user
 */
const getUserMemberships = async (userId) => {
  return InstitutionMembership.find({ userId })
    .populate('institutionId', 'name slug institutionType status')
    .populate('departmentId', 'name code status')
    .sort({ createdAt: -1 });
};

/**
 * Retrieve a user's membership within a specific institution
 */
const getInstitutionMembership = async (institutionId, userId) => {
  return InstitutionMembership.findOne({ institutionId, userId })
    .populate('institutionId', 'name slug institutionType status');
};

/**
 * Retrieve public institution details by ID
 */
const getInstitutionById = async (institutionId) => {
  const institution = await Institution.findById(institutionId);
  if (!institution) {
    const error = new Error('Institution not found');
    error.statusCode = 404;
    throw error;
  }
  return institution;
};

/**
 * Create an institution (authorized platform action)
 */
const createInstitution = async ({
  name,
  slug,
  institutionType,
  description = '',
  website = '',
  officialEmail = '',
  officialDomain = '',
  contactPersonName = '',
  contactEmail = '',
  contactPhone = '',
  address = '',
  country = '',
  verificationStatus = 'PENDING',
  approvedBy = null,
  assignCreatorAsAdmin = true,
  createdByUserId
}) => {
  const baseSlug = (slug || name || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'org';
  let normalizedSlug = baseSlug;

  const existing = await Institution.findOne({ slug: normalizedSlug });
  if (existing) {
    if (slug) {
      const error = new Error('An institution with this slug already exists');
      error.statusCode = 409;
      throw error;
    }
    normalizedSlug = `${baseSlug}-${Date.now().toString(36).slice(-5)}`;
  }

  const institution = await Institution.create({
    name: name.trim(),
    slug: normalizedSlug,
    institutionType: institutionType || 'UNIVERSITY',
    description,
    website,
    officialEmail: String(officialEmail || '').trim().toLowerCase(),
    officialDomain: String(officialDomain || '').trim().toLowerCase(),
    contactPersonName: String(contactPersonName || '').trim(),
    contactEmail: String(contactEmail || '').trim().toLowerCase(),
    contactPhone: String(contactPhone || '').trim(),
    address: String(address || '').trim(),
    country: String(country || '').trim(),
    verificationStatus: ['PENDING', 'VERIFIED', 'REJECTED'].includes(verificationStatus) ? verificationStatus : 'PENDING',
    approvedBy: verificationStatus === 'VERIFIED' ? approvedBy || createdByUserId || null : null,
    approvedAt: verificationStatus === 'VERIFIED' ? new Date() : null,
    createdBy: createdByUserId || null,
    status: 'ACTIVE'
  });

  // Automatically assign creator as active INSTITUTION_ADMIN only when caller creates for themselves
  if (createdByUserId && assignCreatorAsAdmin) {
    await InstitutionMembership.create({
      userId: createdByUserId,
      institutionId: institution._id,
      role: 'INSTITUTION_ADMIN',
      status: 'ACTIVE',
      joinedAt: new Date()
    });
  }

  await syncTenantForInstitution(institution);

  return institution;
};

const sendInstitutionApplicationOtp = async ({
  officialEmail,
  organizationName = 'Your Institution',
  ipAddress = ''
} = {}) => {
  const cleanEmail = String(officialEmail || '').trim().toLowerCase();
  if (!cleanEmail || !SIMPLE_EMAIL_REGEX.test(cleanEmail)) {
    throw createMembershipError('A valid official organization email address is required', 400);
  }

  const latestToken = await VerificationToken.findOne({
    email: cleanEmail,
    purpose: 'INSTITUTION_EMAIL_OTP'
  })
    .sort({ createdAt: -1 })
    .lean();

  if (latestToken?.lastSentAt) {
    const elapsedMs = Date.now() - new Date(latestToken.lastSentAt).getTime();
    if (elapsedMs < OTP_RESEND_COOLDOWN_MS) {
      const retryAfterSeconds = Math.max(Math.ceil((OTP_RESEND_COOLDOWN_MS - elapsedMs) / 1000), 1);
      throw createMembershipError(
        `Please wait ${retryAfterSeconds}s before requesting a new verification OTP.`,
        429,
        'OTP_RESEND_COOLDOWN'
      );
    }
  }

  const otp = String(crypto.randomInt(100000, 1000000));
  const tokenHash = VerificationToken.hashOtp(cleanEmail, 'INSTITUTION_EMAIL_OTP', otp);
  const expiryMinutes = 10;

  await VerificationToken.updateMany(
    { email: cleanEmail, purpose: 'INSTITUTION_EMAIL_OTP', usedAt: null },
    { $set: { usedAt: new Date() } }
  );

  await VerificationToken.create({
    userId: null,
    email: cleanEmail,
    purpose: 'INSTITUTION_EMAIL_OTP',
    tokenHash,
    lastSentAt: new Date(),
    expiresAt: new Date(Date.now() + expiryMinutes * 60 * 1000)
  });

  let emailDispatched = false;
  if (emailService.isSmtpConfigured() || emailService.hasCustomTransporter()) {
    try {
      await emailService.sendInstitutionEmailOtp({
        to: cleanEmail,
        organizationName: String(organizationName || 'Your Institution').trim().slice(0, 140),
        otp,
        expiryMinutes
      });
      emailDispatched = true;
    } catch {
      emailDispatched = false;
    }
  }

  await recordAuditEvent({
    actorId: null,
    action: 'organization.application.otp_sent',
    targetEntityType: 'ORGANIZATION_APPLICATION',
    ipAddress,
    status: 'SUCCESS',
    metadata: { officialEmail: cleanEmail, emailDispatched }
  });

  return {
    officialEmail: cleanEmail,
    verifiedDomain: deriveDomainFromInput('', cleanEmail),
    expiresInMinutes: expiryMinutes,
    emailDispatched,
    ...(process.env.NODE_ENV !== 'production' ? { devOtp: otp } : {})
  };
};

const verifyInstitutionApplicationOtp = async ({
  officialEmail,
  otp,
  ipAddress = ''
} = {}) => {
  const cleanEmail = String(officialEmail || '').trim().toLowerCase();
  const cleanOtp = String(otp || '').trim();
  if (!cleanEmail || !SIMPLE_EMAIL_REGEX.test(cleanEmail) || !/^\d{6}$/.test(cleanOtp)) {
    throw createMembershipError('Valid official email and 6-digit verification code are required', 400);
  }

  const tokenDoc = await VerificationToken.findOne({
    email: cleanEmail,
    purpose: 'INSTITUTION_EMAIL_OTP',
    usedAt: null,
    expiresAt: { $gt: new Date() }
  }).sort({ createdAt: -1 });

  if (!tokenDoc) {
    throw createMembershipError('Verification code expired or not found. Please request a new OTP.', 400);
  }

  if ((tokenDoc.attempts || 0) >= 5) {
    throw createMembershipError('Too many invalid attempts. Please request a new verification OTP.', 429);
  }

  const isValid = VerificationToken.verifyOtpHash(
    tokenDoc.tokenHash,
    cleanEmail,
    'INSTITUTION_EMAIL_OTP',
    cleanOtp
  );
  if (!isValid) {
    tokenDoc.attempts = (tokenDoc.attempts || 0) + 1;
    await tokenDoc.save();
    throw createMembershipError('Invalid 6-digit verification OTP', 400, 'INVALID_OTP');
  }

  tokenDoc.usedAt = new Date();
  await tokenDoc.save();

  await recordAuditEvent({
    actorId: null,
    action: 'organization.application.otp_verified',
    targetEntityType: 'ORGANIZATION_APPLICATION',
    ipAddress,
    status: 'SUCCESS',
    metadata: { officialEmail: cleanEmail }
  });

  return {
    verified: true,
    officialEmail: cleanEmail,
    verifiedDomain: deriveDomainFromInput('', cleanEmail)
  };
};

const submitOrganizationApplication = async (payload = {}, { ipAddress = '' } = {}) => {
  const organizationName = String(payload.organizationName || payload.name || '').trim();
  const officialEmail = String(payload.officialEmail || '').trim().toLowerCase();
  const website = String(payload.website || '').trim();
  const organizationType = ['UNIVERSITY', 'COLLEGE', 'HIGH_SCHOOL', 'ORGANIZATION', 'OTHER'].includes(
    payload.organizationType
  )
    ? payload.organizationType
    : 'UNIVERSITY';
  const contactPersonName = String(payload.contactPersonName || '').trim();
  const contactEmail = String(payload.contactEmail || officialEmail).trim().toLowerCase();
  const contactNumber = String(payload.contactNumber || payload.contactPhone || '').trim();
  const address = String(payload.address || '').trim();
  const country = String(payload.country || '').trim();
  const description = String(payload.description || '').trim();
  const rawExpectedUsers = Number(payload.expectedUserCount);
  const expectedUserCount =
    Number.isFinite(rawExpectedUsers) && rawExpectedUsers >= 1 ? Math.floor(rawExpectedUsers) : null;
  const derivedDomain = deriveDomainFromInput(payload.officialDomain, officialEmail);

  if (organizationName.length < 2) {
    throw createMembershipError('Organization name (min 2 characters) is required', 400);
  }
  if (!SIMPLE_EMAIL_REGEX.test(officialEmail)) {
    throw createMembershipError('Valid official email is required', 400);
  }
  if (contactPersonName.length < 2 || !SIMPLE_EMAIL_REGEX.test(contactEmail)) {
    throw createMembershipError('Valid contact person name and email are required', 400);
  }

  const verifiedOtp = await VerificationToken.findOne({
    email: officialEmail,
    purpose: 'INSTITUTION_EMAIL_OTP',
    usedAt: { $ne: null, $gte: new Date(Date.now() - 24 * 60 * 60 * 1000) }
  })
    .sort({ usedAt: -1 })
    .lean();

  if (!verifiedOtp) {
    throw createMembershipError(
      'Please verify your official organization email with the 6-digit OTP before submitting.',
      400,
      'OFFICIAL_EMAIL_NOT_VERIFIED'
    );
  }

  const dupFilter = [
    { officialEmail, status: { $in: ['PENDING', 'UNDER_REVIEW', 'NEEDS_INFO', 'APPROVED'] } }
  ];
  if (derivedDomain && !['gmail.com', 'outlook.com', 'yahoo.com', 'hotmail.com'].includes(derivedDomain)) {
    dupFilter.push({
      officialDomain: derivedDomain,
      status: { $in: ['PENDING', 'UNDER_REVIEW', 'NEEDS_INFO'] }
    });
  }

  const duplicate = await OrganizationApplication.findOne({ $or: dupFilter }).lean();
  if (duplicate) {
    throw createMembershipError(
      'An active or pending application already exists for this organization email/domain',
      409
    );
  }

  const supportingDocuments = Array.isArray(payload.supportingDocuments)
    ? payload.supportingDocuments
        .filter((d) => d && d.name && (!d.url || isValidHttpUrl(d.url)))
        .slice(0, 5)
        .map((d) => ({
          name: String(d.name).trim().slice(0, 160),
          url: String(d.url || '').trim().slice(0, 500),
          mimeType: String(d.mimeType || '').trim().slice(0, 80)
        }))
    : [];

  // Public applications remain isolated in PENDING state and NEVER auto-create an active Institution
  const application = await OrganizationApplication.create({
    organizationName,
    officialEmail,
    website,
    organizationType,
    applicationCategory: 'INSTITUTION',
    officialEmailVerified: true,
    officialDomain: derivedDomain,
    contactPersonName,
    contactEmail,
    contactNumber,
    expectedUserCount,
    address,
    country,
    description,
    supportingDocuments,
    status: 'PENDING'
  });

  await recordAuditEvent({
    action: 'organization.application.submitted',
    targetEntityType: 'ORGANIZATION_APPLICATION',
    targetEntityId: application._id.toString(),
    ipAddress,
    status: 'SUCCESS',
    metadata: {
      organizationName,
      organizationType,
      officialDomain: derivedDomain,
      officialEmailVerified: true
    }
  });

  return application;
};

const lookupInstitutionApplicationStatus = async ({ officialEmail, applicationId } = {}) => {
  const cleanEmail = String(officialEmail || '').trim().toLowerCase();
  if (!cleanEmail || !SIMPLE_EMAIL_REGEX.test(cleanEmail)) {
    throw createMembershipError('Valid official email is required to check application status', 400);
  }

  const filter = {
    officialEmail: cleanEmail,
    applicationCategory: { $ne: 'EMPLOYER' }
  };
  if (applicationId) {
    if (!mongoose.isValidObjectId(applicationId)) {
      throw createMembershipError('Invalid applicationId', 400);
    }
    filter._id = applicationId;
  }

  const application = await OrganizationApplication.findOne(filter).sort({ createdAt: -1 }).lean();
  if (!application) {
    throw createMembershipError('No institution onboarding application found for this email', 404);
  }

  return sanitizeApplicationStatusDto(application);
};

const respondToAdditionalInfoRequest = async ({
  applicationId,
  officialEmail,
  responseNote,
  supportingDocuments = [],
  ipAddress = ''
} = {}) => {
  if (!mongoose.isValidObjectId(applicationId)) {
    throw createMembershipError('Invalid applicationId', 400);
  }
  const cleanEmail = String(officialEmail || '').trim().toLowerCase();
  const cleanResponse = typeof responseNote === 'string' ? responseNote.trim() : '';
  if (!cleanEmail || !SIMPLE_EMAIL_REGEX.test(cleanEmail)) {
    throw createMembershipError('Valid official email is required to respond', 400);
  }
  if (cleanResponse.length < 5) {
    throw createMembershipError('Response details (at least 5 characters) are required', 400);
  }

  const app = await OrganizationApplication.findOne({
    _id: applicationId,
    officialEmail: cleanEmail,
    applicationCategory: { $ne: 'EMPLOYER' }
  });
  if (!app) {
    throw createMembershipError('Organization application not found for this email', 404);
  }
  if (app.status !== 'NEEDS_INFO') {
    throw createMembershipError(
      'This application is not currently waiting for additional information',
      409
    );
  }

  const extraDocs = Array.isArray(supportingDocuments)
    ? supportingDocuments
        .filter((d) => d && d.name && (!d.url || isValidHttpUrl(d.url)))
        .slice(0, 5)
        .map((d) => ({
          name: String(d.name).trim().slice(0, 160),
          url: String(d.url || '').trim().slice(0, 500),
          mimeType: String(d.mimeType || '').trim().slice(0, 80)
        }))
    : [];

  app.additionalInfoResponse = cleanResponse.slice(0, 2000);
  app.additionalInfoSubmittedAt = new Date();
  if (extraDocs.length > 0) {
    app.supportingDocuments = [...(app.supportingDocuments || []), ...extraDocs].slice(0, 10);
  }
  app.status = 'UNDER_REVIEW';
  await app.save();

  await recordAuditEvent({
    action: 'organization.application.info_submitted',
    targetEntityType: 'ORGANIZATION_APPLICATION',
    targetEntityId: app._id.toString(),
    ipAddress,
    status: 'SUCCESS',
    metadata: { organizationName: app.organizationName, docsAdded: extraDocs.length }
  });

  return sanitizeApplicationStatusDto(app);
};

const listPublicOrganizationDirectory = async ({ q = '', limit = 25 } = {}) => {
  const filter = { status: 'ACTIVE', verificationStatus: 'VERIFIED' };
  if (q && typeof q === 'string' && q.trim()) {
    const escaped = q.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(escaped, 'i');
    filter.$or = [{ name: regex }, { slug: regex }, { officialDomain: regex }];
  }
  const safeLimit = Math.min(Math.max(parseInt(limit, 10) || 25, 1), 50);
  return Institution.find(filter)
    .select('_id name slug institutionType officialDomain')
    .sort({ name: 1 })
    .limit(safeLimit)
    .lean();
};

/**
 * Invite a user to join an institution
 */
const inviteMember = async ({
  institutionId,
  email,
  role = 'STUDENT',
  departmentId = null,
  batch = '',
  invitedByUserId
}) => {
  const institution = await Institution.findById(institutionId);
  if (!institution) {
    const error = new Error('Institution not found');
    error.statusCode = 404;
    throw error;
  }
  if (institution.status !== 'ACTIVE') {
    const error = new Error('Cannot send invitations for an inactive or suspended institution');
    error.statusCode = 403;
    throw error;
  }

  if (departmentId) {
    await departmentService.assertDepartmentInInstitution(departmentId, institutionId);
  }

  const normalizedEmail = (email || '').trim().toLowerCase();
  const targetUser = await User.findOne({ email: normalizedEmail });
  if (!targetUser) {
    const error = new Error('No SpaceOne user account found with this email address');
    error.statusCode = 404;
    throw error;
  }

  const now = new Date();
  const expiresAt = new Date(now.getTime() + INVITATION_TTL_MS);
  const cleanBatch = typeof batch === 'string' ? batch.trim().slice(0, 100) : '';

  // Check for existing membership
  let membership = await InstitutionMembership.findOne({
    userId: targetUser._id,
    institutionId
  });

  if (membership) {
    if (membership.status === 'ACTIVE') {
      const error = new Error('User is already an active member of this institution');
      error.statusCode = 409;
      throw error;
    }
    membership.role = role;
    membership.status = 'INVITED';
    membership.invitedBy = invitedByUserId;
    membership.invitedAt = now;
    membership.invitationExpiresAt = expiresAt;
    if (departmentId !== undefined) membership.departmentId = departmentId || null;
    if (batch !== undefined) membership.batch = cleanBatch;
    await membership.save();
  } else {
    membership = await InstitutionMembership.create({
      userId: targetUser._id,
      institutionId,
      role,
      status: 'INVITED',
      invitedBy: invitedByUserId,
      invitedAt: now,
      invitationExpiresAt: expiresAt,
      departmentId: departmentId || null,
      batch: cleanBatch
    });
  }

  await notifyAndEmailInvitation({
    institution,
    targetUser,
    role,
    invitedByUserId,
    membership
  });

  await recordAuditEvent({
    actorId: invitedByUserId,
    targetUserId: targetUser._id,
    institutionId,
    action: 'rbac.membership.invited',
    status: 'SUCCESS',
    metadata: { email: normalizedEmail, role, departmentId: departmentId || null }
  });

  return membership;
};

/**
 * Resend a pending institution invitation and refresh its 7-day expiration window.
 */
const resendInvitation = async ({
  institutionId,
  membershipId,
  actorId,
  ipAddress = ''
}) => {
  const institution = await Institution.findById(institutionId);
  if (!institution) {
    throw createMembershipError('Institution not found', 404);
  }
  if (institution.status !== 'ACTIVE') {
    throw createMembershipError('Cannot resend invitations for an inactive or suspended institution', 403);
  }

  const membership = await InstitutionMembership.findOne({
    _id: membershipId,
    institutionId
  });
  if (!membership) {
    throw createMembershipError('Invitation record not found', 404);
  }
  if (membership.status === 'ACTIVE') {
    throw createMembershipError('User is already an active member of this institution', 409);
  }
  if (membership.status !== 'INVITED') {
    throw createMembershipError('Only pending INVITED memberships can be resent', 400);
  }

  const targetUser = await User.findById(membership.userId);
  if (!targetUser) {
    throw createMembershipError('Invited user account no longer exists', 404);
  }

  const now = new Date();
  membership.invitedAt = now;
  membership.invitationExpiresAt = new Date(now.getTime() + INVITATION_TTL_MS);
  membership.invitedBy = actorId;
  await membership.save();

  const delivery = await notifyAndEmailInvitation({
    institution,
    targetUser,
    role: membership.role,
    invitedByUserId: actorId,
    membership
  });

  await recordAuditEvent({
    actorId,
    targetUserId: targetUser._id,
    institutionId,
    action: 'rbac.membership.invite_resent',
    ipAddress,
    status: 'SUCCESS',
    metadata: { membershipId: membership._id.toString(), role: membership.role }
  });

  return { membership, delivery };
};

/**
 * Revoke / cancel a pending institution invitation before acceptance.
 */
const revokeInvitation = async ({
  institutionId,
  membershipId,
  reason = '',
  actorId,
  ipAddress = ''
}) => {
  const membership = await InstitutionMembership.findOne({
    _id: membershipId,
    institutionId
  });
  if (!membership) {
    throw createMembershipError('Invitation record not found', 404);
  }
  if (membership.status === 'ACTIVE') {
    throw createMembershipError('Cannot revoke an already accepted active membership', 409);
  }
  if (membership.status !== 'INVITED') {
    throw createMembershipError('This invitation has already been closed or withdrawn', 400);
  }

  membership.status = 'WITHDRAWN';
  await membership.save();

  await recordAuditEvent({
    actorId,
    targetUserId: membership.userId,
    institutionId,
    action: 'rbac.membership.invite_revoked',
    ipAddress,
    status: 'SUCCESS',
    metadata: {
      membershipId: membership._id.toString(),
      reason: reason ? String(reason).trim().slice(0, 500) : ''
    }
  });

  return membership;
};

/**
 * Accept an institution invitation
 */
const acceptInvitation = async ({ institutionId, userId }) => {
  const institution = await Institution.findById(institutionId);
  if (!institution) {
    const error = new Error('Institution not found');
    error.statusCode = 404;
    throw error;
  }

  if (institution.status === 'SUSPENDED' || institution.status === 'INACTIVE') {
    const error = new Error('This institution is currently inactive or suspended');
    error.statusCode = 403;
    throw error;
  }

  const membership = await InstitutionMembership.findOne({
    institutionId,
    userId
  });

  if (!membership) {
    const error = new Error('No pending invitation found for this institution');
    error.statusCode = 404;
    throw error;
  }

  if (membership.status === 'ACTIVE') {
    const error = new Error('You have already accepted this institution invitation');
    error.statusCode = 409;
    throw error;
  }

  if (membership.status !== 'INVITED') {
    const error = new Error('This institution invitation is no longer valid');
    error.statusCode = 400;
    throw error;
  }

  const expiry = membership.invitationExpiresAt || membership.expiresAt;
  if (expiry && new Date(expiry) < new Date()) {
    const error = new Error('This institution invitation has expired');
    error.statusCode = 400;
    throw error;
  }

  membership.status = 'ACTIVE';
  membership.joinedAt = new Date();
  await membership.save();

  await invalidateUserAuthorization(userId, 'Accepted institution invitation');

  await recordAuditEvent({
    actorId: userId,
    targetUserId: userId,
    institutionId,
    action: 'rbac.membership.accepted',
    status: 'SUCCESS',
    metadata: { membershipId: membership._id.toString(), role: membership.role }
  });

  // Emit event to inform other modules (e.g., M6 Leaderboards/Badges)
  emitActivity('auth.membership.started', {
    userId: membership.userId.toString(),
    institutionId: membership.institutionId.toString(),
    role: membership.role
  });

  return membership;
};

/**
 * Update member status (e.g. COMPLETED / graduation, SUSPENDED, WITHDRAWN, REMOVED)
 * IMPORTANT: Membership completion does NOT delete or deactivate the global User account.
 */
const updateMemberStatus = async ({ institutionId, membershipId, newStatus }) => {
  const allowedStatuses = ['ACTIVE', 'SUSPENDED', 'COMPLETED', 'WITHDRAWN', 'REMOVED'];
  if (!allowedStatuses.includes(newStatus)) {
    const error = new Error(`Invalid status. Allowed values: ${allowedStatuses.join(', ')}`);
    error.statusCode = 400;
    throw error;
  }

  const membership = await InstitutionMembership.findOne({
    _id: membershipId,
    institutionId
  });

  if (!membership) {
    const error = new Error('Membership record not found');
    error.statusCode = 404;
    throw error;
  }

  membership.status = newStatus;
  if (newStatus === 'COMPLETED') {
    membership.completedAt = new Date();
  }

  await membership.save();

  await recordAuditEvent({
    actorId: null,
    targetUserId: membership.userId,
    institutionId,
    action: 'rbac.membership.status_updated',
    status: 'SUCCESS',
    metadata: { membershipId: membership._id.toString(), newStatus }
  });

  // Invalidate previously issued tokens when membership privilege is suspended or ended
  if (newStatus !== 'ACTIVE') {
    await invalidateUserAuthorization(
      membership.userId,
      `Institution membership status changed to ${newStatus}`
    );
  }

  // If membership ended/graduated, emit event for leaderboard cleanups
  if (['COMPLETED', 'WITHDRAWN', 'REMOVED'].includes(newStatus)) {
    emitActivity('auth.membership.ended', {
      userId: membership.userId.toString(),
      institutionId: membership.institutionId.toString(),
      reason: newStatus
    });
  }

  return membership;
};

module.exports = {
  getUserMemberships,
  getInstitutionMembership,
  getInstitutionById,
  createInstitution,
  sendInstitutionApplicationOtp,
  verifyInstitutionApplicationOtp,
  submitOrganizationApplication,
  lookupInstitutionApplicationStatus,
  respondToAdditionalInfoRequest,
  listPublicOrganizationDirectory,
  inviteMember,
  resendInvitation,
  revokeInvitation,
  acceptInvitation,
  updateMemberStatus
};
