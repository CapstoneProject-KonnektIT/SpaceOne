/**
 * Admin Security Events & RefreshSession Management Service
 *
 * Exposes real MongoDB-backed security events (AuditLog + RefreshSession reuse alerts)
 * and safe RefreshSession inspection/revocation without ever exposing raw tokens or hashes.
 */

const mongoose = require('mongoose');
const RefreshSession = require('../../identity/models/RefreshSession');
const User = require('../../identity/models/User');
const AuditLog = require('../models/AuditLog');
const auditService = require('../auditService');
const { isPlatformAdminRole, isSuperAdminRole } = require('../roles');

const createHttpError = (message, statusCode) => {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
};

const SECURITY_ACTIONS = Object.freeze([
  'auth.user.login_failed',
  'auth.user.password_changed',
  'auth.user.email_verified',
  'auth.oauth.login',
  'auth.oauth.linked',
  'auth.oauth.unlinked',
  'auth.session.revoked',
  'auth.session.revoked_all',
  'rbac.role.updated',
  'rbac.user.status_updated',
  'rbac.membership.role_updated',
  'rbac.membership.removed',
  'rbac.owner.bootstrapped',
  'platform.settings.updated'
]);

const listSecurityEvents = async (query = {}) => {
  const { category, status, from, to } = query;
  const filter = {};

  if (category === 'failed_logins') {
    filter.action = 'auth.user.login_failed';
  } else if (category === 'role_changes') {
    filter.action = { $in: ['rbac.role.updated', 'rbac.membership.role_updated', 'rbac.owner.bootstrapped'] };
  } else if (category === 'suspensions') {
    filter.action = 'rbac.user.status_updated';
  } else if (category === 'sessions') {
    filter.action = { $in: ['auth.session.revoked', 'auth.session.revoked_all'] };
  } else if (category === 'oauth') {
    filter.action = { $in: ['auth.oauth.login', 'auth.oauth.linked', 'auth.oauth.unlinked'] };
  } else {
    filter.$or = [{ action: { $in: SECURITY_ACTIONS } }, { status: 'FAILURE' }];
  }

  if (status && ['SUCCESS', 'FAILURE'].includes(status)) {
    filter.status = status;
  }

  if (from || to) {
    filter.createdAt = {};
    if (from && !Number.isNaN(Date.parse(from))) filter.createdAt.$gte = new Date(from);
    if (to && !Number.isNaN(Date.parse(to))) filter.createdAt.$lte = new Date(to);
    if (Object.keys(filter.createdAt).length === 0) delete filter.createdAt;
  }

  const page = Math.max(parseInt(query.page, 10) || 1, 1);
  const limit = Math.min(Math.max(parseInt(query.limit, 10) || 30, 1), 100);
  const skip = (page - 1) * limit;

  const since7d = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

  const [events, total, summaryCounts, reuseAlerts] = await Promise.all([
    AuditLog.find(filter)
      .populate('actorId', 'name email platformRole')
      .populate('targetUserId', 'name email platformRole')
      .populate('institutionId', 'name slug')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    AuditLog.countDocuments(filter),
    Promise.all([
      AuditLog.countDocuments({ action: 'auth.user.login_failed', createdAt: { $gte: since7d } }),
      AuditLog.countDocuments({ action: 'rbac.user.status_updated', createdAt: { $gte: since7d } }),
      AuditLog.countDocuments({ action: 'rbac.role.updated', createdAt: { $gte: since7d } }),
      AuditLog.countDocuments({
        action: { $in: ['auth.session.revoked', 'auth.session.revoked_all'] },
        createdAt: { $gte: since7d }
      }),
      RefreshSession.countDocuments({ isRevoked: false, expiresAt: { $gt: new Date() } })
    ]),
    RefreshSession.find({
      isRevoked: true,
      revokedReason: /reuse detected/i
    })
      .select('-tokenHash -replacedByTokenHash')
      .populate('userId', 'name email platformRole status')
      .sort({ updatedAt: -1 })
      .limit(15)
      .lean()
  ]);

  return {
    summary: {
      failedLogins7d: summaryCounts[0],
      accountStatusChanges7d: summaryCounts[1],
      roleChanges7d: summaryCounts[2],
      sessionRevocations7d: summaryCounts[3],
      activeSessions: summaryCounts[4],
      tokenReuseAlertsCount: reuseAlerts.length
    },
    events,
    reuseAlerts,
    meta: { page, limit, total, pages: Math.ceil(total / limit) || 1 }
  };
};

const listSessions = async (query = {}) => {
  const { userId, status = 'active' } = query;
  const filter = {};
  if (userId && mongoose.isValidObjectId(userId)) {
    filter.userId = userId;
  }
  const now = new Date();
  if (status === 'active') {
    filter.isRevoked = false;
    filter.expiresAt = { $gt: now };
  } else if (status === 'revoked') {
    filter.isRevoked = true;
  }

  const page = Math.max(parseInt(query.page, 10) || 1, 1);
  const limit = Math.min(Math.max(parseInt(query.limit, 10) || 30, 1), 100);
  const skip = (page - 1) * limit;

  const [sessions, total] = await Promise.all([
    RefreshSession.find(filter)
      .select('-tokenHash -replacedByTokenHash')
      .populate('userId', 'name email platformRole status')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    RefreshSession.countDocuments(filter)
  ]);

  return {
    sessions,
    meta: { page, limit, total, pages: Math.ceil(total / limit) || 1 }
  };
};

const listUserSessions = async (userId, query = {}) => {
  const target = await User.findById(userId).select('_id name email');
  if (!target) {
    throw createHttpError('User not found', 404);
  }
  return listSessions({ ...query, userId: target._id, status: query.status || 'all' });
};

const revokeUserSession = async ({ userId, sessionId, reason = '', actor, ipAddress = '' }) => {
  const target = await User.findById(userId);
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

  const session = await RefreshSession.findOne({ _id: sessionId, userId: target._id });
  if (!session) {
    throw createHttpError('Session not found', 404);
  }

  const effectiveReason =
    (typeof reason === 'string' && reason.trim()) || `Revoked by administrator ${actor._id}`;

  if (!session.isRevoked) {
    session.isRevoked = true;
    session.revokedAt = new Date();
    session.revokedReason = effectiveReason;
    await session.save();
  }

  await auditService.recordAuditEvent({
    actorId: actor._id,
    targetUserId: target._id,
    action: 'auth.session.revoked',
    ipAddress,
    status: 'SUCCESS',
    metadata: {
      sessionId: session._id.toString(),
      family: session.family,
      reason: effectiveReason
    }
  });

  return {
    _id: session._id,
    userId: session.userId,
    isRevoked: session.isRevoked,
    revokedAt: session.revokedAt,
    revokedReason: session.revokedReason
  };
};

module.exports = {
  listSecurityEvents,
  listSessions,
  listUserSessions,
  revokeUserSession
};
