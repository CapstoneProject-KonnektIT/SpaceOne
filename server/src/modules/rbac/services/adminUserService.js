/**
 * Admin User Management Service
 *
 * Server-side paginated/filtered user directory, rich user detail inspection,
 * permitted profile editing, account suspension/reactivation, session revocation,
 * and institution role management.
 */

const mongoose = require('mongoose');
const User = require('../../identity/models/User');
const Institution = require('../../identity/models/Institution');
const InstitutionMembership = require('../../identity/models/InstitutionMembership');
const RefreshSession = require('../../identity/models/RefreshSession');
const VerificationToken = require('../../identity/models/VerificationToken');
const identityFacade = require('../../identity');
const { Course, Enrollment, ExamAttempt } = require('../../learning/models');
const { Submission: CodingSubmission } = require('../../coding/models');
const AuditLog = require('../models/AuditLog');
const rbacService = require('../rbacService');
const auditService = require('../auditService');
const { invalidateUserAuthorization } = require('../sessionSecurity');
const {
  USER_MODEL_ROLE_VALUES,
  MEMBERSHIP_MODEL_ROLE_VALUES,
  INSTITUTION_ROLES,
  normalizeInstitutionRole,
  isPlatformAdminRole,
  isSuperAdminRole
} = require('../roles');

const createHttpError = (message, statusCode) => {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
};

const ALLOWED_SORT_FIELDS = Object.freeze({
  createdAt: 'createdAt',
  name: 'name',
  email: 'email',
  lastLoginAt: 'lastLoginAt',
  status: 'status',
  platformRole: 'platformRole'
});

const listUsers = async (query = {}) => {
  const {
    q,
    platformRole,
    status,
    isEmailVerified,
    institutionId,
    registeredFrom,
    registeredTo,
    sortBy = 'createdAt',
    sortOrder = 'desc'
  } = query;

  const filter = {};

  if (q && typeof q === 'string' && q.trim()) {
    const trimmed = q.trim();
    const escaped = trimmed.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(escaped, 'i');
    const orClauses = [{ name: regex }, { email: regex }];
    if (mongoose.isValidObjectId(trimmed)) {
      orClauses.push({ _id: new mongoose.Types.ObjectId(trimmed) });
    }
    filter.$or = orClauses;
  }

  if (platformRole && typeof platformRole === 'string') {
    if (platformRole === 'INDIVIDUAL_USER') {
      filter.platformRole = { $in: ['USER', 'INDIVIDUAL_USER'] };
    } else if (USER_MODEL_ROLE_VALUES.includes(platformRole)) {
      filter.platformRole = platformRole;
    }
  }

  if (status && ['ACTIVE', 'SUSPENDED', 'DEACTIVATED'].includes(status)) {
    filter.status = status;
  }

  if (isEmailVerified === 'true' || isEmailVerified === true) {
    filter.isEmailVerified = true;
  } else if (isEmailVerified === 'false' || isEmailVerified === false) {
    filter.isEmailVerified = false;
  }

  if (registeredFrom || registeredTo) {
    filter.createdAt = {};
    if (registeredFrom && !Number.isNaN(Date.parse(registeredFrom))) {
      filter.createdAt.$gte = new Date(registeredFrom);
    }
    if (registeredTo && !Number.isNaN(Date.parse(registeredTo))) {
      filter.createdAt.$lte = new Date(registeredTo);
    }
    if (Object.keys(filter.createdAt).length === 0) {
      delete filter.createdAt;
    }
  }

  if (institutionId && mongoose.isValidObjectId(institutionId)) {
    const memberUserIds = await InstitutionMembership.distinct('userId', {
      institutionId: new mongoose.Types.ObjectId(institutionId)
    });
    filter._id = { $in: memberUserIds };
  }

  const page = Math.max(parseInt(query.page, 10) || 1, 1);
  const limit = Math.min(Math.max(parseInt(query.limit, 10) || 20, 1), 100);
  const skip = (page - 1) * limit;

  const sortField = ALLOWED_SORT_FIELDS[sortBy] || 'createdAt';
  const sortDir = String(sortOrder).toLowerCase() === 'asc' ? 1 : -1;

  const [users, total] = await Promise.all([
    User.find(filter).sort({ [sortField]: sortDir }).skip(skip).limit(limit),
    User.countDocuments(filter)
  ]);

  const userIds = users.map((u) => u._id);
  const membershipCounts =
    userIds.length > 0
      ? await InstitutionMembership.aggregate([
          { $match: { userId: { $in: userIds }, status: 'ACTIVE' } },
          { $group: { _id: '$userId', count: { $sum: 1 } } }
        ])
      : [];

  const countByUser = new Map(membershipCounts.map((row) => [String(row._id), row.count]));

  const serialized = users.map((u) => {
    const obj = u.toJSON();
    return {
      ...obj,
      activeInstitutionCount: countByUser.get(String(u._id)) || 0
    };
  });

  return {
    users: serialized,
    meta: {
      page,
      limit,
      total,
      pages: Math.ceil(total / limit) || 1,
      sortBy: sortField,
      sortOrder: sortDir === 1 ? 'asc' : 'desc'
    }
  };
};

const getUserDetail = async (userId) => {
  const user = await User.findById(userId);
  if (!user) {
    throw createHttpError('User not found', 404);
  }

  const [
    rbac,
    memberships,
    activeSessionCount,
    enrollmentCount,
    examAttemptCount,
    codingSummary,
    securityEvents,
    recentAuditEvents
  ] = await Promise.all([
    rbacService.getEffectiveAuthorizationContext(user),
    identityFacade.listMemberships(user._id),
    RefreshSession.countDocuments({
      userId: user._id,
      isRevoked: false,
      expiresAt: { $gt: new Date() }
    }),
    Enrollment.countDocuments({ userId: user._id }),
    ExamAttempt.countDocuments({ userId: user._id }),
    CodingSubmission.aggregate([
      { $match: { userId: user._id } },
      {
        $group: {
          _id: null,
          totalSubmissions: { $sum: 1 },
          acceptedSubmissions: {
            $sum: { $cond: [{ $eq: ['$verdict', 'ACCEPTED'] }, 1, 0] }
          },
          solvedProblems: {
            $addToSet: {
              $cond: [{ $eq: ['$verdict', 'ACCEPTED'] }, '$problemId', null]
            }
          }
        }
      }
    ]),
    AuditLog.find({
      action: /^(auth\.|rbac\.)/i,
      $or: [{ targetUserId: user._id }, { actorId: user._id }]
    })
      .populate('actorId', 'name email platformRole')
      .sort({ createdAt: -1 })
      .limit(15)
      .lean(),
    AuditLog.find({
      $or: [{ targetUserId: user._id }, { actorId: user._id }]
    })
      .populate('actorId', 'name email platformRole')
      .populate('institutionId', 'name slug')
      .sort({ createdAt: -1 })
      .limit(20)
      .lean()
  ]);

  const codingRow = codingSummary[0];
  const solvedCount = codingRow
    ? (codingRow.solvedProblems || []).filter(Boolean).length
    : 0;

  // Strip provider internal IDs from authProviders summary
  const userJson = user.toJSON();
  userJson.authProviders = (userJson.authProviders || []).map((p) => ({
    provider: p.provider,
    emailVerified: Boolean(p.emailVerified),
    linkedAt: p.linkedAt
  }));

  return {
    user: userJson,
    rbac,
    memberships,
    activeSessionCount,
    learningActivity: {
      enrollments: enrollmentCount,
      examAttempts: examAttemptCount
    },
    codingActivity: {
      totalSubmissions: codingRow?.totalSubmissions || 0,
      acceptedSubmissions: codingRow?.acceptedSubmissions || 0,
      solvedProblems: solvedCount
    },
    securityEvents,
    recentAuditEvents
  };
};

const assertCanManageTargetUser = (actor, targetUser, actionLabel = 'modify') => {
  if (String(actor._id) === String(targetUser._id)) {
    throw createHttpError(`Forbidden: administrators cannot ${actionLabel} their own account`, 403);
  }
  if (isPlatformAdminRole(targetUser.platformRole) && !isSuperAdminRole(actor.platformRole)) {
    throw createHttpError(
      'Forbidden: only PLATFORM_SUPER_ADMIN may modify a protected administrator account',
      403
    );
  }
};

const updateUserProfile = async ({ targetUserId, updates = {}, actor, ipAddress = '' }) => {
  const target = await User.findById(targetUserId);
  if (!target) {
    throw createHttpError('User not found', 404);
  }
  if (
    String(actor._id) !== String(target._id) &&
    isPlatformAdminRole(target.platformRole) &&
    !isSuperAdminRole(actor.platformRole)
  ) {
    throw createHttpError(
      'Forbidden: only PLATFORM_SUPER_ADMIN may edit a protected administrator profile',
      403
    );
  }

  const allowedFields = ['name', 'bio', 'avatarUrl'];
  const changed = {};
  for (const field of allowedFields) {
    if (updates[field] !== undefined) {
      if (typeof updates[field] !== 'string') {
        throw createHttpError(`${field} must be a string`, 400);
      }
      const nextVal = updates[field].trim();
      if (field === 'name' && (nextVal.length < 2 || nextVal.length > 100)) {
        throw createHttpError('Name must be between 2 and 100 characters', 400);
      }
      if (field === 'bio' && nextVal.length > 500) {
        throw createHttpError('Bio cannot exceed 500 characters', 400);
      }
      if (field === 'avatarUrl' && nextVal && !/^https?:\/\//i.test(nextVal)) {
        throw createHttpError('avatarUrl must be a valid http/https URL', 400);
      }
      if (target[field] !== nextVal) {
        changed[field] = { previous: target[field], next: nextVal };
        target[field] = nextVal;
      }
    }
  }

  await target.save();

  await auditService.recordAuditEvent({
    actorId: actor._id,
    targetUserId: target._id,
    action: 'rbac.user.profile_updated',
    ipAddress,
    status: 'SUCCESS',
    metadata: { changedFields: Object.keys(changed) }
  });

  return target;
};

const suspendUser = async ({ targetUserId, reason, actor, ipAddress = '' }) => {
  if (!reason || typeof reason !== 'string' || reason.trim().length < 3) {
    throw createHttpError('A suspension reason (at least 3 characters) is required', 400);
  }
  const target = await User.findById(targetUserId);
  if (!target) {
    throw createHttpError('User not found', 404);
  }
  assertCanManageTargetUser(actor, target, 'suspend');

  return identityFacade.setUserStatus(target._id, 'SUSPENDED', {
    actorId: actor._id,
    ipAddress,
    reason: reason.trim()
  });
};

const activateUser = async ({ targetUserId, reason = '', actor, ipAddress = '' }) => {
  const target = await User.findById(targetUserId);
  if (!target) {
    throw createHttpError('User not found', 404);
  }
  assertCanManageTargetUser(actor, target, 'activate');

  return identityFacade.setUserStatus(target._id, 'ACTIVE', {
    actorId: actor._id,
    ipAddress,
    reason: reason ? String(reason).trim() : 'Account reactivated by administrator'
  });
};

const revokeAllUserSessions = async ({ targetUserId, reason = '', actor, ipAddress = '' }) => {
  const target = await User.findById(targetUserId);
  if (!target) {
    throw createHttpError('User not found', 404);
  }
  if (
    String(actor._id) !== String(target._id) &&
    isPlatformAdminRole(target.platformRole) &&
    !isSuperAdminRole(actor.platformRole)
  ) {
    throw createHttpError(
      'Forbidden: only PLATFORM_SUPER_ADMIN may revoke sessions for a protected administrator',
      403
    );
  }

  const effectiveReason =
    (typeof reason === 'string' && reason.trim()) || `Sessions revoked by admin ${actor._id}`;

  const activeBefore = await RefreshSession.countDocuments({
    userId: target._id,
    isRevoked: false
  });

  await invalidateUserAuthorization(target._id, effectiveReason);

  await auditService.recordAuditEvent({
    actorId: actor._id,
    targetUserId: target._id,
    action: 'auth.session.revoked_all',
    ipAddress,
    status: 'SUCCESS',
    metadata: { revokedCount: activeBefore, reason: effectiveReason }
  });

  return { revokedCount: activeBefore };
};

const assignInstitutionRoleToUser = async ({
  targetUserId,
  institutionId,
  role,
  status = 'ACTIVE',
  reason = '',
  actor,
  ipAddress = ''
}) => {
  if (!mongoose.isValidObjectId(institutionId)) {
    throw createHttpError('Valid institutionId is required', 400);
  }
  if (!MEMBERSHIP_MODEL_ROLE_VALUES.includes(role)) {
    throw createHttpError(`Invalid institution role: ${role}`, 400);
  }
  if (!['ACTIVE', 'INVITED'].includes(status)) {
    throw createHttpError('Status must be ACTIVE or INVITED', 400);
  }

  const canonicalRole = normalizeInstitutionRole(role);
  const actorIsPlatformAdmin = isPlatformAdminRole(actor.platformRole);

  if (!actorIsPlatformAdmin) {
    const actorMembership = await rbacService.getActiveInstitutionMembership(actor._id, institutionId);
    if (
      !actorMembership ||
      normalizeInstitutionRole(actorMembership.role) !== INSTITUTION_ROLES.INSTITUTION_ADMIN
    ) {
      throw createHttpError('Forbidden: INSTITUTION_ADMIN access required for this institution', 403);
    }
    if (canonicalRole === INSTITUTION_ROLES.INSTITUTION_ADMIN) {
      throw createHttpError(
        'Forbidden: platform administrator approval is required to assign INSTITUTION_ADMIN',
        403
      );
    }
  }

  if (String(actor._id) === String(targetUserId)) {
    throw createHttpError('Forbidden: users cannot modify their own institution role', 403);
  }

  const [target, institution] = await Promise.all([
    User.findById(targetUserId),
    Institution.findById(institutionId)
  ]);
  if (!target) throw createHttpError('User not found', 404);
  if (!institution) throw createHttpError('Institution not found', 404);

  let membership = await InstitutionMembership.findOne({
    userId: target._id,
    institutionId: institution._id
  });

  const previousRole = membership?.role || null;
  if (membership) {
    if (
      !actorIsPlatformAdmin &&
      normalizeInstitutionRole(membership.role) === INSTITUTION_ROLES.INSTITUTION_ADMIN
    ) {
      throw createHttpError(
        'Forbidden: platform administrator authorization is required to modify another INSTITUTION_ADMIN',
        403
      );
    }
    membership.role = role;
    membership.status = status;
    if (status === 'ACTIVE' && !membership.joinedAt) {
      membership.joinedAt = new Date();
    }
    await membership.save();
  } else {
    membership = await InstitutionMembership.create({
      userId: target._id,
      institutionId: institution._id,
      role,
      status,
      invitedBy: actor._id,
      joinedAt: status === 'ACTIVE' ? new Date() : null
    });
  }

  await invalidateUserAuthorization(target._id, 'Institution role updated by administrator');

  await auditService.recordAuditEvent({
    actorId: actor._id,
    targetUserId: target._id,
    institutionId: institution._id,
    action: 'rbac.membership.role_updated',
    ipAddress,
    status: 'SUCCESS',
    metadata: {
      membershipId: membership._id.toString(),
      previousRole,
      newRole: role,
      status,
      ...(reason ? { reason: String(reason).trim().slice(0, 500) } : {})
    }
  });

  return membership;
};

const removeInstitutionRoleFromUser = async ({
  targetUserId,
  institutionId,
  reason = '',
  actor,
  ipAddress = ''
}) => {
  if (!mongoose.isValidObjectId(institutionId)) {
    throw createHttpError('Valid institutionId is required', 400);
  }
  const actorIsPlatformAdmin = isPlatformAdminRole(actor.platformRole);
  if (!actorIsPlatformAdmin) {
    const actorMembership = await rbacService.getActiveInstitutionMembership(actor._id, institutionId);
    if (
      !actorMembership ||
      normalizeInstitutionRole(actorMembership.role) !== INSTITUTION_ROLES.INSTITUTION_ADMIN
    ) {
      throw createHttpError('Forbidden: INSTITUTION_ADMIN access required for this institution', 403);
    }
  }

  if (String(actor._id) === String(targetUserId)) {
    throw createHttpError('Forbidden: administrators cannot remove their own membership here', 403);
  }

  const membership = await InstitutionMembership.findOne({
    userId: targetUserId,
    institutionId
  });
  if (!membership) {
    throw createHttpError('Institution membership not found', 404);
  }

  if (
    !actorIsPlatformAdmin &&
    normalizeInstitutionRole(membership.role) === INSTITUTION_ROLES.INSTITUTION_ADMIN
  ) {
    throw createHttpError(
      'Forbidden: platform administrator authorization is required to remove another INSTITUTION_ADMIN',
      403
    );
  }

  const previousStatus = membership.status;
  membership.status = 'REMOVED';
  await membership.save();

  await invalidateUserAuthorization(targetUserId, 'Institution membership removed');

  await auditService.recordAuditEvent({
    actorId: actor._id,
    targetUserId,
    institutionId,
    action: 'rbac.membership.removed',
    ipAddress,
    status: 'SUCCESS',
    metadata: {
      membershipId: membership._id.toString(),
      previousStatus,
      ...(reason ? { reason: String(reason).trim().slice(0, 500) } : {})
    }
  });

  return membership;
};

const createUser = async ({ payload = {}, actor, ipAddress = '' }) => {
  const { name, email, password, platformRole = 'USER', isEmailVerified = true, bio = '' } = payload;

  if (!name || typeof name !== 'string' || name.trim().length < 2) {
    throw createHttpError('Name (min 2 characters) is required', 400);
  }
  if (!email || typeof email !== 'string' || !email.includes('@')) {
    throw createHttpError('Valid email address is required', 400);
  }
  if (!password || typeof password !== 'string' || password.length < 8) {
    throw createHttpError('Password (min 8 characters) is required', 400);
  }
  if (!USER_MODEL_ROLE_VALUES.includes(platformRole)) {
    throw createHttpError(`Invalid platform role: ${platformRole}`, 400);
  }
  if (isPlatformAdminRole(platformRole) && !isSuperAdminRole(actor.platformRole)) {
    throw createHttpError('Forbidden: only PLATFORM_SUPER_ADMIN may create administrator accounts', 403);
  }

  const normalizedEmail = email.trim().toLowerCase();
  const existing = await User.findOne({ email: normalizedEmail });
  if (existing) {
    throw createHttpError('A user with this email already exists', 409);
  }

  const passwordHash = await User.hashPassword(password);
  const created = await User.create({
    name: name.trim(),
    email: normalizedEmail,
    passwordHash,
    platformRole,
    status: 'ACTIVE',
    bio: typeof bio === 'string' ? bio.trim().slice(0, 500) : '',
    isEmailVerified: Boolean(isEmailVerified),
    emailVerifiedAt: isEmailVerified ? new Date() : null
  });

  await auditService.recordAuditEvent({
    actorId: actor._id,
    targetUserId: created._id,
    action: 'rbac.user.created',
    ipAddress,
    status: 'SUCCESS',
    metadata: { email: normalizedEmail, platformRole, isEmailVerified: Boolean(isEmailVerified) }
  });

  return created;
};

const deleteUser = async ({ targetUserId, reason, hardDelete = false, actor, ipAddress = '' }) => {
  if (!reason || typeof reason !== 'string' || reason.trim().length < 3) {
    throw createHttpError('A deletion reason (at least 3 characters) is required', 400);
  }
  if (!isSuperAdminRole(actor.platformRole)) {
    throw createHttpError('Forbidden: only PLATFORM_SUPER_ADMIN may delete user accounts', 403);
  }
  if (String(actor._id) === String(targetUserId)) {
    throw createHttpError('Forbidden: administrators cannot delete their own account', 403);
  }

  const target = await User.findById(targetUserId);
  if (!target) {
    throw createHttpError('User not found', 404);
  }

  const [enrollments, attempts, submissions, ownedCourses] = await Promise.all([
    Enrollment.countDocuments({ userId: target._id }),
    ExamAttempt.countDocuments({ userId: target._id }),
    CodingSubmission.countDocuments({ userId: target._id }),
    Course.countDocuments({ ownerId: target._id })
  ]);

  const hasHistoricalRecords = enrollments + attempts + submissions + ownedCourses > 0;
  let deletionMode = 'soft';

  if (hardDelete && !hasHistoricalRecords) {
    await Promise.all([
      RefreshSession.deleteMany({ userId: target._id }),
      VerificationToken.deleteMany({ userId: target._id }),
      InstitutionMembership.deleteMany({ userId: target._id }),
      User.deleteOne({ _id: target._id })
    ]);
    deletionMode = 'hard';
  } else {
    target.status = 'DEACTIVATED';
    await target.save();
    await invalidateUserAuthorization(target._id, `Account deleted by Super Admin: ${reason.trim()}`);
    await InstitutionMembership.updateMany(
      { userId: target._id, status: { $in: ['ACTIVE', 'INVITED'] } },
      { status: 'REMOVED' }
    );
  }

  await auditService.recordAuditEvent({
    actorId: actor._id,
    targetUserId: target._id,
    action: 'rbac.user.deleted',
    ipAddress,
    status: 'SUCCESS',
    metadata: {
      email: target.email,
      deletionMode,
      reason: reason.trim().slice(0, 500)
    }
  });

  return {
    userId: String(target._id),
    email: target.email,
    deletionMode
  };
};

module.exports = {
  listUsers,
  createUser,
  getUserDetail,
  updateUserProfile,
  suspendUser,
  activateUser,
  deleteUser,
  revokeAllUserSessions,
  assignInstitutionRoleToUser,
  removeInstitutionRoleFromUser
};
