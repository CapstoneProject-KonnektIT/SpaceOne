const Institution = require('../models/Institution');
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
const createInstitution = async ({ name, slug, institutionType, description = '', website = '', createdByUserId }) => {
  const normalizedSlug = (slug || name || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

  const existing = await Institution.findOne({ slug: normalizedSlug });
  if (existing) {
    const error = new Error('An institution with this slug already exists');
    error.statusCode = 409;
    throw error;
  }

  const institution = await Institution.create({
    name: name.trim(),
    slug: normalizedSlug,
    institutionType: institutionType || 'UNIVERSITY',
    description,
    website,
    createdBy: createdByUserId || null,
    status: 'ACTIVE'
  });

  // Automatically assign creator as active INSTITUTION_ADMIN if user is provided
  if (createdByUserId) {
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
  inviteMember,
  acceptInvitation,
  updateMemberStatus
};
