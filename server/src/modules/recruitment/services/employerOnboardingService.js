/**
 * Direct Employer Organization Onboarding & Governance Service
 *
 * Strictly enforces DIRECT EMPLOYERS ONLY (rejects third-party recruitment
 * agencies). Reuses VerificationToken for official company email OTP checks,
 * OrganizationApplication for onboarding workflows, RecruiterOrganization for
 * verified company tenants, and RecruiterMembership + EMPLOYER_ADMIN for access.
 */

const crypto = require('crypto');
const mongoose = require('mongoose');
const User = require('../../identity/models/User');
const OrganizationApplication = require('../../identity/models/OrganizationApplication');
const VerificationToken = require('../../identity/models/VerificationToken');
const emailService = require('../../identity/services/emailService');
const auditService = require('../../rbac/auditService');
const { invalidateUserAuthorization } = require('../../rbac/sessionSecurity');
const { RECRUITER_ROLES } = require('../../rbac/roles');
const {
  RecruiterOrganization,
  RecruiterMembership,
  JobOpportunity
} = require('../models');
const { createHttpError } = require('./txHelper');

const SIMPLE_EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const AGENCY_BLOCKED_TYPES = new Set([
  'RECRUITMENT_AGENCY',
  'AGENCY',
  'THIRD_PARTY_AGENCY',
  'STAFFING_AGENCY',
  'CONSULTANCY_AGENCY',
  'MANPOWER_AGENCY'
]);
const ALLOWED_EMPLOYER_ORG_STATUSES = ['ACTIVE', 'INACTIVE', 'SUSPENDED'];

const normalizeEmail = (email) => String(email || '').trim().toLowerCase();

const extractDomain = (emailOrUrl) => {
  const raw = String(emailOrUrl || '').trim().toLowerCase();
  if (!raw) return '';
  if (raw.includes('@')) {
    return raw.split('@')[1] || '';
  }
  try {
    const withProto = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
    return new URL(withProto).hostname.replace(/^www\./, '').toLowerCase();
  } catch {
    return '';
  }
};

const sanitizeHttpUrl = (value) => {
  if (!value || typeof value !== 'string') return '';
  const trimmed = value.trim();
  if (!trimmed) return '';
  if (/^https?:\/\/[^\s]+$/i.test(trimmed)) {
    return trimmed.slice(0, 500);
  }
  return '';
};

const slugify = (name) =>
  String(name || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 70) || 'employer-org';

const generateUniqueOrgSlug = async (companyName) => {
  const base = slugify(companyName);
  let candidate = base;
  let suffix = 1;
  while (await RecruiterOrganization.exists({ slug: candidate })) {
    suffix += 1;
    candidate = `${base}-${suffix}`;
  }
  return candidate;
};

const assertDirectEmployerOnly = (payload = {}) => {
  const rawOrgType = String(payload.organizationType || payload.employerCategory || 'EMPLOYER')
    .trim()
    .toUpperCase();

  if (AGENCY_BLOCKED_TYPES.has(rawOrgType) || rawOrgType.includes('AGENCY') || payload.isAgency === true) {
    throw createHttpError(
      'SpaceOne supports direct employers only. Third-party recruitment agencies are not permitted.',
      400
    );
  }

  if (rawOrgType && rawOrgType !== 'EMPLOYER') {
    throw createHttpError(
      'Invalid employer organizationType. Only direct EMPLOYER organizations are permitted.',
      400
    );
  }
};

const sanitizeDocuments = (docs = []) => {
  if (!Array.isArray(docs)) return [];
  return docs
    .slice(0, 5)
    .map((doc) => ({
      name: String(doc?.name || 'Verification Document').trim().slice(0, 120),
      url: sanitizeHttpUrl(doc?.url)
    }))
    .filter((doc) => doc.url);
};

// ============================================================================
// 1. Official Company Email OTP Verification (No Auto-Approval)
// ============================================================================

const sendEmployerVerificationOtp = async ({
  officialEmail,
  companyName = 'Your Company',
  ipAddress = ''
}) => {
  const cleanEmail = normalizeEmail(officialEmail);
  if (!cleanEmail || !SIMPLE_EMAIL_REGEX.test(cleanEmail)) {
    throw createHttpError('A valid official company email address is required', 400);
  }

  const otp = String(crypto.randomInt(100000, 1000000));
  const tokenHash = VerificationToken.hashOtp(cleanEmail, 'EMPLOYER_EMAIL_OTP', otp);
  const expiryMinutes = 10;

  await VerificationToken.updateMany(
    { email: cleanEmail, purpose: 'EMPLOYER_EMAIL_OTP', usedAt: null },
    { $set: { usedAt: new Date() } }
  );

  await VerificationToken.create({
    userId: null,
    email: cleanEmail,
    purpose: 'EMPLOYER_EMAIL_OTP',
    tokenHash,
    expiresAt: new Date(Date.now() + expiryMinutes * 60 * 1000)
  });

  let emailDispatched = false;
  if (emailService.isSmtpConfigured() || emailService.hasCustomTransporter()) {
    try {
      await emailService.sendEmployerEmailOtp({
        to: cleanEmail,
        companyName: String(companyName || 'Your Company').trim().slice(0, 140),
        otp,
        expiryMinutes
      });
      emailDispatched = true;
    } catch {
      emailDispatched = false;
    }
  }

  await auditService.recordAuditEvent({
    actorId: null,
    action: 'employer.otp.sent',
    ipAddress,
    status: 'SUCCESS',
    metadata: {
      officialEmail: cleanEmail,
      emailDispatched
    }
  });

  return {
    officialEmail: cleanEmail,
    verifiedDomain: extractDomain(cleanEmail),
    expiresInMinutes: expiryMinutes,
    emailDispatched,
    ...(process.env.NODE_ENV !== 'production' ? { devOtp: otp } : {})
  };
};

const verifyEmployerEmailOtp = async ({ officialEmail, otp, ipAddress = '' }) => {
  const cleanEmail = normalizeEmail(officialEmail);
  const cleanOtp = String(otp || '').trim();
  if (!cleanEmail || !SIMPLE_EMAIL_REGEX.test(cleanEmail) || !cleanOtp) {
    throw createHttpError('Official email and 6-digit verification code are required', 400);
  }

  const tokenDoc = await VerificationToken.findOne({
    email: cleanEmail,
    purpose: 'EMPLOYER_EMAIL_OTP',
    usedAt: null,
    expiresAt: { $gt: new Date() }
  }).sort({ createdAt: -1 });

  if (!tokenDoc) {
    throw createHttpError('Verification code expired or not found. Please request a new OTP.', 400);
  }

  if ((tokenDoc.attempts || 0) >= 5) {
    throw createHttpError('Too many invalid attempts. Please request a new verification OTP.', 429);
  }

  const isValid = VerificationToken.verifyOtpHash(
    tokenDoc.tokenHash,
    cleanEmail,
    'EMPLOYER_EMAIL_OTP',
    cleanOtp
  );

  if (!isValid) {
    tokenDoc.attempts = (tokenDoc.attempts || 0) + 1;
    await tokenDoc.save();
    throw createHttpError('Invalid verification code', 400);
  }

  tokenDoc.usedAt = new Date();
  await tokenDoc.save();

  await auditService.recordAuditEvent({
    actorId: null,
    action: 'employer.otp.verified',
    ipAddress,
    status: 'SUCCESS',
    metadata: {
      officialEmail: cleanEmail,
      verifiedDomain: extractDomain(cleanEmail)
    }
  });

  return {
    verified: true,
    officialEmail: cleanEmail,
    verifiedDomain: extractDomain(cleanEmail)
  };
};

// ============================================================================
// 2. Public Employer Onboarding Application Submission & Status Check
// ============================================================================

const submitEmployerApplication = async (payload = {}, ipAddress = '') => {
  assertDirectEmployerOnly(payload);

  const companyName = String(payload.organizationName || payload.companyName || '').trim();
  const officialEmail = normalizeEmail(payload.officialEmail);
  const contactPersonName = String(payload.contactPersonName || payload.contactName || '').trim();
  const contactEmail = normalizeEmail(payload.contactEmail || officialEmail);

  if (!companyName || companyName.length < 2) {
    throw createHttpError('Company name is required', 400);
  }
  if (!officialEmail || !SIMPLE_EMAIL_REGEX.test(officialEmail)) {
    throw createHttpError('A valid official company email is required', 400);
  }
  if (!contactPersonName) {
    throw createHttpError('Primary contact person name is required', 400);
  }
  if (!contactEmail || !SIMPLE_EMAIL_REGEX.test(contactEmail)) {
    throw createHttpError('A valid contact email is required', 400);
  }

  // Verify official email via OTP unless an inline OTP matches an active unused token
  let verifiedOtpRecord = await VerificationToken.findOne({
    email: officialEmail,
    purpose: 'EMPLOYER_EMAIL_OTP',
    usedAt: { $ne: null }
  }).sort({ usedAt: -1 });

  if (!verifiedOtpRecord && payload.otp) {
    await verifyEmployerEmailOtp({ officialEmail, otp: payload.otp, ipAddress });
    verifiedOtpRecord = true;
  }

  if (!verifiedOtpRecord) {
    throw createHttpError(
      'Official company email must be verified via OTP before submitting an employer application',
      400
    );
  }

  const escapedName = companyName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const nameRegex = new RegExp(`^${escapedName}$`, 'i');

  const [existingApp, existingOrg] = await Promise.all([
    OrganizationApplication.findOne({
      applicationCategory: 'EMPLOYER',
      status: { $in: ['PENDING', 'UNDER_REVIEW', 'APPROVED'] },
      $or: [{ officialEmail }, { organizationName: nameRegex }]
    }).lean(),
    RecruiterOrganization.findOne({
      $or: [{ officialEmail }, { companyName: nameRegex }]
    }).lean()
  ]);

  if (existingApp) {
    throw createHttpError(
      `An employer application already exists for this company or official email (status: ${existingApp.status})`,
      409
    );
  }
  if (existingOrg) {
    throw createHttpError('An employer organization with this company name or email is already registered', 409);
  }

  const website = sanitizeHttpUrl(payload.website);
  const officialDomain =
    extractDomain(officialEmail) || extractDomain(website) || String(payload.officialDomain || '').trim().toLowerCase();

  const application = await OrganizationApplication.create({
    organizationName: companyName.slice(0, 140),
    organizationType: 'EMPLOYER',
    applicationCategory: 'EMPLOYER',
    officialEmail,
    officialDomain,
    officialEmailVerified: true,
    website,
    logoUrl: sanitizeHttpUrl(payload.logoUrl),
    industry: String(payload.industry || '').trim().slice(0, 80),
    companySize: String(payload.companySize || '').trim().slice(0, 40),
    headquarters: String(payload.headquarters || payload.country || '').trim().slice(0, 120),
    country: String(payload.country || payload.headquarters || '').trim().slice(0, 80),
    address: String(payload.address || '').trim().slice(0, 300),
    description: String(payload.description || '').trim().slice(0, 1200),
    contactPersonName: contactPersonName.slice(0, 100),
    contactEmail,
    contactNumber: String(payload.contactNumber || payload.contactPhone || '').trim().slice(0, 30),
    contactDesignation: String(payload.contactDesignation || payload.designation || '').trim().slice(0, 80),
    verificationDocuments: sanitizeDocuments(payload.verificationDocuments),
    status: 'PENDING'
  });

  await auditService.recordAuditEvent({
    actorId: null,
    targetEntityType: 'ORGANIZATION_APPLICATION',
    targetEntityId: application._id.toString(),
    action: 'employer.application.submitted',
    ipAddress,
    status: 'SUCCESS',
    metadata: {
      organizationName: application.organizationName,
      officialEmail: application.officialEmail,
      officialDomain: application.officialDomain
    }
  });

  return application;
};

const getEmployerApplicationStatus = async ({ applicationId, email }) => {
  const filter = { applicationCategory: 'EMPLOYER' };

  if (applicationId && mongoose.isValidObjectId(applicationId)) {
    filter._id = applicationId;
  } else if (email) {
    const cleanEmail = normalizeEmail(email);
    filter.$or = [{ officialEmail: cleanEmail }, { contactEmail: cleanEmail }];
  } else {
    throw createHttpError('Application ID or official email is required', 400);
  }

  const app = await OrganizationApplication.findOne(filter)
    .select(
      'organizationName officialEmail officialDomain industry companySize headquarters status officialEmailVerified additionalInfoRequestNote additionalInfoRequestedAt rejectionReason createdAt reviewedAt'
    )
    .sort({ createdAt: -1 })
    .lean();

  if (!app) {
    throw createHttpError('Employer application not found', 404);
  }

  return app;
};

// ============================================================================
// 3. Platform Admin Approval, Request Info, Direct Provisioning & Suspension
// ============================================================================

const listEmployerApplications = async (query = {}) => {
  const filter = {
    $or: [{ applicationCategory: 'EMPLOYER' }, { organizationType: 'EMPLOYER' }]
  };

  if (query.status && ['PENDING', 'UNDER_REVIEW', 'APPROVED', 'REJECTED', 'SUSPENDED'].includes(query.status)) {
    filter.status = query.status;
  }

  if (query.q && typeof query.q === 'string' && query.q.trim()) {
    const escaped = query.q.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(escaped, 'i');
    filter.$and = [
      {
        $or: [
          { organizationName: regex },
          { officialEmail: regex },
          { officialDomain: regex },
          { contactPersonName: regex },
          { industry: regex }
        ]
      }
    ];
  }

  const page = Math.max(parseInt(query.page, 10) || 1, 1);
  const limit = Math.min(Math.max(parseInt(query.limit, 10) || 20, 1), 100);
  const skip = (page - 1) * limit;

  const [applications, total] = await Promise.all([
    OrganizationApplication.find(filter)
      .populate('reviewedBy', 'name email')
      .populate('provisionedEmployerOrgId', 'companyName slug organizationStatus verificationStatus')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    OrganizationApplication.countDocuments(filter)
  ]);

  return {
    applications,
    meta: { page, limit, total, pages: Math.ceil(total / limit) || 1 }
  };
};

const startReviewEmployerApplication = async ({ applicationId, actor, ipAddress = '' }) => {
  if (!mongoose.isValidObjectId(applicationId)) {
    throw createHttpError('Invalid application ID', 400);
  }
  const app = await OrganizationApplication.findById(applicationId);
  if (!app || (app.applicationCategory !== 'EMPLOYER' && app.organizationType !== 'EMPLOYER')) {
    throw createHttpError('Employer application not found', 404);
  }
  if (app.status === 'PENDING') {
    app.status = 'UNDER_REVIEW';
    app.reviewedBy = actor._id;
    await app.save();
  }

  await auditService.recordAuditEvent({
    actorId: actor._id,
    actorRole: actor.platformRole,
    targetEntityType: 'ORGANIZATION_APPLICATION',
    targetEntityId: app._id.toString(),
    action: 'employer.application.review_started',
    ipAddress,
    status: 'SUCCESS',
    metadata: { status: app.status }
  });

  return app;
};

const requestAdditionalInfo = async ({ applicationId, note, actor, ipAddress = '' }) => {
  if (!mongoose.isValidObjectId(applicationId)) {
    throw createHttpError('Invalid application ID', 400);
  }
  const cleanNote = String(note || '').trim();
  if (cleanNote.length < 5) {
    throw createHttpError('Please enter a specific information request note (at least 5 characters)', 400);
  }

  const app = await OrganizationApplication.findById(applicationId);
  if (!app || (app.applicationCategory !== 'EMPLOYER' && app.organizationType !== 'EMPLOYER')) {
    throw createHttpError('Employer application not found', 404);
  }

  app.status = 'UNDER_REVIEW';
  app.reviewedBy = actor._id;
  app.additionalInfoRequestNote = cleanNote.slice(0, 1000);
  app.additionalInfoRequestedAt = new Date();
  app.internalNotes.push({
    note: `Info requested: ${cleanNote.slice(0, 950)}`,
    authorId: actor._id,
    createdAt: new Date()
  });
  await app.save();

  await auditService.recordAuditEvent({
    actorId: actor._id,
    actorRole: actor.platformRole,
    targetEntityType: 'ORGANIZATION_APPLICATION',
    targetEntityId: app._id.toString(),
    action: 'employer.application.info_requested',
    ipAddress,
    status: 'SUCCESS',
    metadata: { officialEmail: app.officialEmail }
  });

  return app;
};

const provisionEmployerAdminUser = async ({
  organization,
  adminName,
  adminEmail,
  password = '',
  actor
}) => {
  const cleanEmail = normalizeEmail(adminEmail);
  if (!cleanEmail || !SIMPLE_EMAIL_REGEX.test(cleanEmail)) {
    throw createHttpError('Valid employer administrator email is required', 400);
  }

  let user = await User.findOne({ email: cleanEmail });
  let isNewUser = false;
  let setupInviteSent = false;

  if (!user) {
    isNewUser = true;
    const useInvite = !password || String(password).length < 8;
    const initialSecret = useInvite ? `${crypto.randomBytes(24).toString('hex')}!A1a` : String(password);
    const passwordHash = await User.hashPassword(initialSecret);

    user = await User.create({
      name: String(adminName || `${organization.companyName} Admin`).trim().slice(0, 100),
      email: cleanEmail,
      passwordHash,
      platformRole: 'USER',
      status: 'ACTIVE',
      isEmailVerified: !useInvite,
      emailVerifiedAt: useInvite ? null : new Date()
    });

    if (useInvite) {
      const rawSetupToken = crypto.randomBytes(32).toString('hex');
      await VerificationToken.create({
        userId: user._id,
        purpose: 'ACCOUNT_SETUP',
        tokenHash: VerificationToken.hashToken(rawSetupToken),
        expiresAt: new Date(Date.now() + 72 * 60 * 60 * 1000)
      });
      if (emailService.isSmtpConfigured() || emailService.hasCustomTransporter()) {
        try {
          await emailService.sendAccountSetupEmail({
            to: cleanEmail,
            userName: user.name,
            setupToken: rawSetupToken,
            organizationName: organization.companyName,
            roleLabel: 'Employer Admin'
          });
          setupInviteSent = true;
        } catch {
          setupInviteSent = false;
        }
      }
    }
  }

  const membership = await RecruiterMembership.findOneAndUpdate(
    { organizationId: organization._id, userId: user._id },
    {
      $set: {
        role: RECRUITER_ROLES.EMPLOYER_ADMIN,
        status: 'ACTIVE',
        invitedBy: actor?._id || null,
        joinedAt: new Date()
      }
    },
    { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true }
  );

  await invalidateUserAuthorization(
    user._id,
    `Provisioned as EMPLOYER_ADMIN for ${organization.companyName}`
  );

  return {
    user: typeof user.toJSON === 'function' ? user.toJSON() : user,
    membership,
    isNewUser,
    setupInviteSent
  };
};

const approveEmployerApplication = async ({
  applicationId,
  internalNote = '',
  actor,
  ipAddress = ''
}) => {
  if (!mongoose.isValidObjectId(applicationId)) {
    throw createHttpError('Invalid application ID', 400);
  }

  const app = await OrganizationApplication.findById(applicationId);
  if (!app || (app.applicationCategory !== 'EMPLOYER' && app.organizationType !== 'EMPLOYER')) {
    throw createHttpError('Employer application not found', 404);
  }

  if (app.status === 'REJECTED') {
    throw createHttpError('Rejected employer applications cannot be approved directly', 400);
  }

  // Idempotent guard: avoid duplicate organization creation on double submit / retry
  if (app.status === 'APPROVED' && app.provisionedEmployerOrgId) {
    const existingOrg = await RecruiterOrganization.findById(app.provisionedEmployerOrgId).lean();
    if (existingOrg) {
      return {
        application: app,
        organization: existingOrg,
        alreadyProvisioned: true
      };
    }
  }

  let organization = app.provisionedEmployerOrgId
    ? await RecruiterOrganization.findById(app.provisionedEmployerOrgId)
    : null;

  if (!organization) {
    const slug = await generateUniqueOrgSlug(app.organizationName);
    organization = await RecruiterOrganization.create({
      companyName: app.organizationName,
      slug,
      organizationType: 'EMPLOYER',
      officialEmail: app.officialEmail,
      verifiedDomain: app.officialDomain || extractDomain(app.officialEmail),
      industry: app.industry || '',
      companySize: app.companySize || '',
      website: app.website || '',
      logoUrl: app.logoUrl || '',
      headquarters: app.headquarters || app.country || app.address || '',
      description: app.description || '',
      verificationStatus: 'VERIFIED',
      organizationStatus: 'ACTIVE',
      verificationNotes: 'Verified through platform employer onboarding review',
      verifiedBy: actor._id,
      verifiedAt: new Date(),
      approvedBy: actor._id,
      approvedAt: new Date(),
      createdBy: actor._id
    });
  }

  const provisionedAdmin = await provisionEmployerAdminUser({
    organization,
    adminName: app.contactPersonName || `${app.organizationName} Admin`,
    adminEmail: app.contactEmail || app.officialEmail,
    actor
  });

  app.status = 'APPROVED';
  app.reviewedBy = actor._id;
  app.reviewedAt = new Date();
  app.provisionedEmployerOrgId = organization._id;
  app.provisionedAdminUserId = provisionedAdmin.user._id;
  if (internalNote && typeof internalNote === 'string' && internalNote.trim()) {
    app.internalNotes.push({
      note: internalNote.trim().slice(0, 1000),
      authorId: actor._id,
      createdAt: new Date()
    });
  }
  await app.save();

  await auditService.recordAuditEvent({
    actorId: actor._id,
    actorRole: actor.platformRole,
    targetUserId: provisionedAdmin.user._id,
    targetEntityType: 'ORGANIZATION_APPLICATION',
    targetEntityId: app._id.toString(),
    action: 'employer.application.approved',
    ipAddress,
    status: 'SUCCESS',
    metadata: {
      organizationId: organization._id.toString(),
      companyName: organization.companyName,
      slug: organization.slug,
      adminEmail: provisionedAdmin.user.email,
      setupInviteSent: provisionedAdmin.setupInviteSent
    }
  });

  return {
    application: app,
    organization: typeof organization.toObject === 'function' ? organization.toObject() : organization,
    provisionedAdmin,
    alreadyProvisioned: false
  };
};

const rejectEmployerApplication = async ({
  applicationId,
  reason,
  internalNote = '',
  actor,
  ipAddress = ''
}) => {
  if (!mongoose.isValidObjectId(applicationId)) {
    throw createHttpError('Invalid application ID', 400);
  }
  const cleanReason = String(reason || '').trim();
  if (cleanReason.length < 3) {
    throw createHttpError('Rejection reason (at least 3 characters) is required', 400);
  }

  const app = await OrganizationApplication.findById(applicationId);
  if (!app || (app.applicationCategory !== 'EMPLOYER' && app.organizationType !== 'EMPLOYER')) {
    throw createHttpError('Employer application not found', 404);
  }
  if (app.status === 'APPROVED') {
    throw createHttpError('Cannot reject an already approved employer application', 400);
  }

  app.status = 'REJECTED';
  app.rejectionReason = cleanReason.slice(0, 1000);
  app.reviewedBy = actor._id;
  app.reviewedAt = new Date();
  if (internalNote && typeof internalNote === 'string' && internalNote.trim()) {
    app.internalNotes.push({
      note: internalNote.trim().slice(0, 1000),
      authorId: actor._id,
      createdAt: new Date()
    });
  }
  await app.save();

  await auditService.recordAuditEvent({
    actorId: actor._id,
    actorRole: actor.platformRole,
    targetEntityType: 'ORGANIZATION_APPLICATION',
    targetEntityId: app._id.toString(),
    action: 'employer.application.rejected',
    ipAddress,
    status: 'SUCCESS',
    metadata: {
      organizationName: app.organizationName,
      reason: app.rejectionReason
    }
  });

  return app;
};

const createEmployerDirectly = async ({ payload = {}, actor, ipAddress = '' }) => {
  assertDirectEmployerOnly(payload);

  const companyName = String(payload.companyName || payload.organizationName || '').trim();
  const officialEmail = normalizeEmail(payload.officialEmail || payload.adminEmail);
  const adminEmail = normalizeEmail(payload.adminEmail || payload.officialEmail);

  if (!companyName || companyName.length < 2) {
    throw createHttpError('Company name is required', 400);
  }
  if (!officialEmail || !SIMPLE_EMAIL_REGEX.test(officialEmail)) {
    throw createHttpError('Valid official company email is required', 400);
  }

  const escapedName = companyName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const existing = await RecruiterOrganization.findOne({
    $or: [{ officialEmail }, { companyName: new RegExp(`^${escapedName}$`, 'i') }]
  }).lean();
  if (existing) {
    throw createHttpError('An employer organization with this name or email already exists', 409);
  }

  const slug = await generateUniqueOrgSlug(companyName);
  const website = sanitizeHttpUrl(payload.website);
  const organization = await RecruiterOrganization.create({
    companyName: companyName.slice(0, 140),
    slug,
    organizationType: 'EMPLOYER',
    officialEmail,
    verifiedDomain: extractDomain(officialEmail) || extractDomain(website),
    industry: String(payload.industry || '').trim().slice(0, 80),
    companySize: String(payload.companySize || '').trim().slice(0, 40),
    website,
    logoUrl: sanitizeHttpUrl(payload.logoUrl),
    headquarters: String(payload.headquarters || '').trim().slice(0, 120),
    description: String(payload.description || '').trim().slice(0, 1200),
    verificationStatus: 'VERIFIED',
    organizationStatus: 'ACTIVE',
    verificationNotes: 'Created and verified directly by platform admin',
    verifiedBy: actor._id,
    verifiedAt: new Date(),
    approvedBy: actor._id,
    approvedAt: new Date(),
    createdBy: actor._id
  });

  const provisionedAdmin = await provisionEmployerAdminUser({
    organization,
    adminName: payload.adminName || payload.contactPersonName || `${companyName} Admin`,
    adminEmail,
    password: payload.adminPassword || payload.password || '',
    actor
  });

  await auditService.recordAuditEvent({
    actorId: actor._id,
    actorRole: actor.platformRole,
    targetUserId: provisionedAdmin.user._id,
    targetEntityType: 'RECRUITER_ORGANIZATION',
    targetEntityId: organization._id.toString(),
    action: 'employer.organization.created_by_admin',
    ipAddress,
    status: 'SUCCESS',
    metadata: {
      companyName: organization.companyName,
      slug: organization.slug,
      adminEmail: provisionedAdmin.user.email
    }
  });

  return {
    organization: typeof organization.toObject === 'function' ? organization.toObject() : organization,
    provisionedAdmin
  };
};

const setEmployerOrganizationStatus = async ({
  orgId,
  organizationStatus,
  reason = '',
  actor,
  ipAddress = ''
}) => {
  if (!mongoose.isValidObjectId(orgId)) {
    throw createHttpError('Invalid organization ID', 400);
  }
  const cleanStatus = String(organizationStatus || '').trim().toUpperCase();
  if (!ALLOWED_EMPLOYER_ORG_STATUSES.includes(cleanStatus)) {
    throw createHttpError('Invalid organization status. Must be ACTIVE, INACTIVE, or SUSPENDED.', 400);
  }

  const org = await RecruiterOrganization.findById(orgId);
  if (!org) {
    throw createHttpError('Employer organization not found', 404);
  }

  const cleanReason = String(reason || '').trim().slice(0, 500);
  org.organizationStatus = cleanStatus;
  if (cleanStatus === 'SUSPENDED') {
    org.verificationStatus = 'SUSPENDED';
    org.suspendedAt = new Date();
    org.suspensionReason = cleanReason;
    await JobOpportunity.updateMany(
      { organizationId: org._id, status: 'PUBLISHED' },
      { $set: { status: 'CLOSED', closedAt: new Date() } }
    );
  } else if (cleanStatus === 'ACTIVE') {
    if (org.verificationStatus === 'SUSPENDED') {
      org.verificationStatus = 'VERIFIED';
    }
    org.suspendedAt = null;
    org.suspensionReason = '';
  }

  await org.save();

  const members = await RecruiterMembership.find({
    organizationId: org._id,
    status: 'ACTIVE'
  })
    .select('userId')
    .lean();

  await Promise.all(
    members.map((m) =>
      invalidateUserAuthorization(
        m.userId,
        `Employer organization ${org.companyName} status updated to ${cleanStatus}`
      )
    )
  );

  await auditService.recordAuditEvent({
    actorId: actor._id,
    actorRole: actor.platformRole,
    targetEntityType: 'RECRUITER_ORGANIZATION',
    targetEntityId: org._id.toString(),
    action: 'employer.organization.status_updated',
    ipAddress,
    status: 'SUCCESS',
    metadata: {
      companyName: org.companyName,
      organizationStatus: cleanStatus,
      reason: cleanReason
    }
  });

  return typeof org.toObject === 'function' ? org.toObject() : org;
};

module.exports = {
  assertDirectEmployerOnly,
  sendEmployerVerificationOtp,
  verifyEmployerEmailOtp,
  submitEmployerApplication,
  getEmployerApplicationStatus,
  listEmployerApplications,
  startReviewEmployerApplication,
  requestAdditionalInfo,
  approveEmployerApplication,
  rejectEmployerApplication,
  createEmployerDirectly,
  setEmployerOrganizationStatus
};
