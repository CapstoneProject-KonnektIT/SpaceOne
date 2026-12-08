const User = require('./models/User');
const Institution = require('./models/Institution');
const InstitutionMembership = require('./models/InstitutionMembership');
const authRoutes = require('./routes/authRoutes');
const userRoutes = require('./routes/userRoutes');
const institutionRoutes = require('./routes/institutionRoutes');
const { invalidateUserAuthorization } = require('../rbac/sessionSecurity');
const { recordAuditEvent } = require('../rbac/auditService');
const {
  PLATFORM_ROLES,
  USER_MODEL_ROLE_VALUES,
  normalizePlatformRole,
  isPlatformAdminRole,
  isSuperAdminRole
} = require('../rbac/roles');

/**
 * Safe public projection for a user
 */
const toSafeUserSummary = (user) => {
  if (!user) return null;
  return {
    id: user._id.toString(),
    name: user.name,
    displayName: user.name,
    avatarUrl: user.avatarUrl || user.profilePicture || '',
    platformRole: user.platformRole,
    status: user.status
  };
};

/**
 * Public Facade API for Module 1
 * Modules 2-6 consume these methods to avoid tight coupling with internal models.
 */

// Retrieve a single safe user summary by ID
const getUserSummary = async (userId) => {
  const user = await User.findById(userId);
  return toSafeUserSummary(user);
};

// Retrieve multiple safe user summaries by IDs (for rosters, standing tables, feeds)
const getUserSummaries = async (userIds = []) => {
  if (!Array.isArray(userIds) || userIds.length === 0) return [];
  const users = await User.find({ _id: { $in: userIds } });
  return users.map(toSafeUserSummary);
};

// Check if a user has an active membership in an active institution
const getActiveMembership = async (userId, institutionId) => {
  const [membership, activeInst] = await Promise.all([
    InstitutionMembership.findOne({
      userId,
      institutionId,
      status: 'ACTIVE'
    }),
    Institution.exists({ _id: institutionId, status: 'ACTIVE' })
  ]);

  if (!membership || !activeInst) return null;

  return {
    id: membership._id.toString(),
    role: membership.role,
    status: membership.status,
    joinedAt: membership.joinedAt
  };
};

// List all memberships for a user
const listMemberships = async (userId) => {
  const memberships = await InstitutionMembership.find({ userId })
    .populate('institutionId', 'name slug institutionType status')
    .sort({ createdAt: -1 });

  return memberships.map((m) => ({
    id: m._id.toString(),
    institution: m.institutionId ? {
      id: m.institutionId._id.toString(),
      name: m.institutionId.name,
      slug: m.institutionId.slug,
      type: m.institutionId.institutionType
    } : null,
    role: m.role,
    status: m.status,
    joinedAt: m.joinedAt,
    completedAt: m.completedAt
  }));
};

// Internal-only contact info lookup (for Module 6 Notification Service)
const getContactInfo = async (userId) => {
  const user = await User.findById(userId).select('name email status');
  if (!user) return null;
  return {
    id: user._id.toString(),
    name: user.name,
    email: user.email,
    status: user.status
  };
};

const assertNotLastActiveSuperAdmin = async (targetUser) => {
  if (!targetUser || !isSuperAdminRole(targetUser.platformRole)) return;
  const otherActiveSuperAdmins = await User.countDocuments({
    _id: { $ne: targetUser._id },
    platformRole: PLATFORM_ROLES.PLATFORM_SUPER_ADMIN,
    status: 'ACTIVE'
  });
  if (otherActiveSuperAdmins === 0) {
    const err = new Error('Action denied: cannot suspend, deactivate, or demote the last active PLATFORM_SUPER_ADMIN.');
    err.statusCode = 409;
    err.code = 'LAST_SUPER_ADMIN_PROTECTED';
    throw err;
  }
};

// Set user account status (e.g. suspension via Module 6 Moderation)
const setUserStatus = async (userId, status, options = {}) => {
  const allowed = ['ACTIVE', 'SUSPENDED', 'DEACTIVATED'];
  if (!allowed.includes(status)) {
    throw new Error(`Invalid status: ${status}. Must be one of ${allowed.join(', ')}`);
  }

  const existing = await User.findById(userId);
  if (existing && status !== 'ACTIVE') {
    await assertNotLastActiveSuperAdmin(existing);
  }

  const user = await User.findByIdAndUpdate(
    userId,
    { status },
    { returnDocument: 'after' }
  );

  if (status !== 'ACTIVE' && user) {
    await invalidateUserAuthorization(user._id, `Account status changed to ${status}`);
  }

  if (user) {
    await recordAuditEvent({
      actorId: options.actorId || null,
      targetUserId: user._id,
      action: 'rbac.user.status_updated',
      ipAddress: options.ipAddress || '',
      status: 'SUCCESS',
      metadata: {
        newStatus: status,
        ...(options.reason ? { reason: String(options.reason).trim().slice(0, 500) } : {})
      }
    });
  }

  return toSafeUserSummary(user);
};

/**
 * Safely update a user's platform role with strict self-modification & privilege-escalation guards.
 * Increments tokenVersion and revokes sessions so old JWTs cannot retain stale roles.
 */
const setUserPlatformRole = async ({
  targetUserId,
  newPlatformRole,
  actor,
  reason = '',
  ipAddress = ''
}) => {
  if (!actor || !actor._id) {
    const err = new Error('Actor authentication required');
    err.statusCode = 401;
    throw err;
  }

  if (String(actor._id) === String(targetUserId)) {
    const err = new Error('Forbidden: users cannot modify their own platform role');
    err.statusCode = 403;
    throw err;
  }

  if (!USER_MODEL_ROLE_VALUES.includes(newPlatformRole)) {
    const err = new Error(`Invalid platform role: ${newPlatformRole}`);
    err.statusCode = 400;
    throw err;
  }

  const actorCanonical = normalizePlatformRole(actor.platformRole);
  const targetCanonical = normalizePlatformRole(newPlatformRole);

  const actorIsSuperAdmin = isSuperAdminRole(actorCanonical);
  const actorIsAdmin = actorCanonical === PLATFORM_ROLES.PLATFORM_ADMIN || actorIsSuperAdmin;

  if (!actorIsAdmin) {
    const err = new Error('Forbidden: platform administrator privileges required');
    err.statusCode = 403;
    throw err;
  }

  if (
    !actorIsSuperAdmin &&
    (targetCanonical === PLATFORM_ROLES.PLATFORM_SUPER_ADMIN ||
      targetCanonical === PLATFORM_ROLES.PLATFORM_ADMIN)
  ) {
    const err = new Error('Forbidden: only PLATFORM_SUPER_ADMIN may assign admin roles');
    err.statusCode = 403;
    throw err;
  }

  const existingTarget = await User.findById(targetUserId);
  if (!existingTarget) {
    const err = new Error('Target user not found');
    err.statusCode = 404;
    throw err;
  }

  if (isPlatformAdminRole(existingTarget.platformRole) && !actorIsSuperAdmin) {
    const err = new Error(
      'Forbidden: only PLATFORM_SUPER_ADMIN may modify a protected administrator account'
    );
    err.statusCode = 403;
    throw err;
  }

  if (isSuperAdminRole(existingTarget.platformRole) && targetCanonical !== PLATFORM_ROLES.PLATFORM_SUPER_ADMIN) {
    await assertNotLastActiveSuperAdmin(existingTarget);
  }

  const previousRole = existingTarget.platformRole;
  existingTarget.platformRole = newPlatformRole;
  await existingTarget.save();

  await invalidateUserAuthorization(
    existingTarget._id,
    `Platform role changed to ${newPlatformRole} by ${actor._id}`
  );

  await recordAuditEvent({
    actorId: actor._id,
    targetUserId: existingTarget._id,
    action: 'rbac.role.updated',
    ipAddress,
    status: 'SUCCESS',
    metadata: {
      previousRole,
      newRole: newPlatformRole,
      ...(reason ? { reason: String(reason).trim().slice(0, 500) } : {})
    }
  });

  return toSafeUserSummary(existingTarget);
};

module.exports = {
  // Routes
  authRoutes,
  userRoutes,
  institutionRoutes,

  // Public Facade
  getUserSummary,
  getUserSummaries,
  getActiveMembership,
  listMemberships,
  getContactInfo,
  setUserStatus,
  setUserPlatformRole,
  assertNotLastActiveSuperAdmin
};
