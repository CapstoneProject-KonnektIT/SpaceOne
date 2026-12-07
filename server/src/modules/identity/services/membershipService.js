const Institution = require('../models/Institution');
const OrganizationApplication = require('../models/OrganizationApplication');
const InstitutionMembership = require('../models/InstitutionMembership');
const User = require('../models/User');
const { emitActivity } = require('../../../events');
const { invalidateUserAuthorization } = require('../../rbac/sessionSecurity');
const { recordAuditEvent } = require('../../rbac/auditService');

/**
 * Retrieve all memberships for a global user
 */
const getUserMemberships = async (userId) => {
  return InstitutionMembership.find({ userId })
    .populate('institutionId', 'name slug institutionType status')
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

  return institution;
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
  const derivedDomain =
    String(payload.officialDomain || '')
      .trim()
      .toLowerCase()
      .replace(/^https?:\/\//, '')
      .replace(/^www\./, '')
      .split('/')[0] || (officialEmail.includes('@') ? officialEmail.split('@')[1] : '');

  if (organizationName.length < 2) {
    const err = new Error('Organization name (min 2 characters) is required');
    err.statusCode = 400;
    throw err;
  }
  if (!officialEmail.includes('@')) {
    const err = new Error('Valid official email is required');
    err.statusCode = 400;
    throw err;
  }
  if (contactPersonName.length < 2 || !contactEmail.includes('@')) {
    const err = new Error('Valid contact person name and email are required');
    err.statusCode = 400;
    throw err;
  }

  const dupFilter = [
    { officialEmail, status: { $in: ['PENDING', 'UNDER_REVIEW', 'APPROVED'] } }
  ];
  if (derivedDomain && !['gmail.com', 'outlook.com', 'yahoo.com', 'hotmail.com'].includes(derivedDomain)) {
    dupFilter.push({ officialDomain: derivedDomain, status: { $in: ['PENDING', 'UNDER_REVIEW'] } });
  }

  const duplicate = await OrganizationApplication.findOne({ $or: dupFilter }).lean();
  if (duplicate) {
    const err = new Error('An active or pending application already exists for this organization email/domain');
    err.statusCode = 409;
    throw err;
  }

  const supportingDocuments = Array.isArray(payload.supportingDocuments)
    ? payload.supportingDocuments
        .filter((d) => d && d.name)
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
    officialDomain: derivedDomain,
    contactPersonName,
    contactEmail,
    contactNumber,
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
      officialDomain: derivedDomain
    }
  });

  return application;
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
const inviteMember = async ({ institutionId, email, role = 'STUDENT', invitedByUserId }) => {
  const institution = await Institution.findById(institutionId);
  if (!institution) {
    const error = new Error('Institution not found');
    error.statusCode = 404;
    throw error;
  }

  const normalizedEmail = (email || '').trim().toLowerCase();
  const targetUser = await User.findOne({ email: normalizedEmail });
  if (!targetUser) {
    const error = new Error('No SpaceOne user account found with this email address');
    error.statusCode = 404;
    throw error;
  }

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
    // Update existing invitation
    membership.role = role;
    membership.status = 'INVITED';
    membership.invitedBy = invitedByUserId;
    await membership.save();
    await recordAuditEvent({
      actorId: invitedByUserId,
      targetUserId: targetUser._id,
      institutionId,
      action: 'rbac.membership.invited',
      status: 'SUCCESS',
      metadata: { email: normalizedEmail, role }
    });
    return membership;
  }

  // Create new invitation
  membership = await InstitutionMembership.create({
    userId: targetUser._id,
    institutionId,
    role,
    status: 'INVITED',
    invitedBy: invitedByUserId
  });

  await recordAuditEvent({
    actorId: invitedByUserId,
    targetUserId: targetUser._id,
    institutionId,
    action: 'rbac.membership.invited',
    status: 'SUCCESS',
    metadata: { email: normalizedEmail, role }
  });

  return membership;
};

/**
 * Accept an institution invitation
 */
const acceptInvitation = async ({ institutionId, userId }) => {
  const membership = await InstitutionMembership.findOne({
    institutionId,
    userId,
    status: 'INVITED'
  });

  if (!membership) {
    const error = new Error('No pending invitation found for this institution');
    error.statusCode = 404;
    throw error;
  }

  membership.status = 'ACTIVE';
  membership.joinedAt = new Date();
  await membership.save();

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
  submitOrganizationApplication,
  listPublicOrganizationDirectory,
  inviteMember,
  acceptInvitation,
  updateMemberStatus
};
