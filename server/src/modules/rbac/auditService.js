/**
 * Central Security Audit Logging Service
 *
 * Persists append-only security and identity events into MongoDB AuditLog
 * while stripping sensitive credentials/tokens/secrets from metadata.
 */

const mongoose = require('mongoose');
const AuditLog = require('./models/AuditLog');
const { onActivity } = require('../../events');

const SENSITIVE_KEY_PATTERN = /password|secret|token|authorization|cookie|code|hash/i;

const sanitizeAuditMetadata = (input, depth = 0) => {
  if (depth > 5 || input === null || input === undefined) {
    return input === undefined ? null : input;
  }

  if (Array.isArray(input)) {
    return input.map((item) => sanitizeAuditMetadata(item, depth + 1));
  }

  if (input instanceof Date) {
    return input.toISOString();
  }

  if (typeof input === 'object') {
    if (input._bsontype || typeof input.toHexString === 'function') {
      return String(input);
    }
    const clean = {};
    Object.keys(input).forEach((key) => {
      if (SENSITIVE_KEY_PATTERN.test(key)) {
        return;
      }
      clean[key] = sanitizeAuditMetadata(input[key], depth + 1);
    });
    return clean;
  }

  if (typeof input === 'function' || typeof input === 'symbol') {
    return undefined;
  }

  return input;
};

const recordAuditEvent = async ({
  actorId = null,
  actorRole = '',
  targetUserId = null,
  targetEntityType = '',
  targetEntityId = '',
  action,
  institutionId = null,
  correlationId = '',
  ipAddress = '',
  status = 'SUCCESS',
  metadata = {}
}) => {
  if (!action || typeof action !== 'string') {
    return null;
  }

  if (mongoose.connection.readyState !== 1) {
    return null;
  }

  const resolvedTargetEntityType =
    targetEntityType ||
    (targetUserId ? 'USER' : institutionId ? 'ORGANIZATION' : String(action.split('.')[0] || '').toUpperCase());
  const resolvedTargetEntityId =
    targetEntityId || (targetUserId ? String(targetUserId) : institutionId ? String(institutionId) : '');

  try {
    return await AuditLog.create({
      actorId: actorId && mongoose.isValidObjectId(actorId) ? actorId : null,
      actorRole: typeof actorRole === 'string' ? actorRole.trim() : '',
      targetUserId: targetUserId && mongoose.isValidObjectId(targetUserId) ? targetUserId : null,
      targetEntityType: typeof resolvedTargetEntityType === 'string' ? resolvedTargetEntityType.trim() : '',
      targetEntityId: typeof resolvedTargetEntityId === 'string' ? resolvedTargetEntityId.trim() : '',
      action: action.trim(),
      institutionId: institutionId && mongoose.isValidObjectId(institutionId) ? institutionId : null,
      correlationId: typeof correlationId === 'string' ? correlationId.trim() : '',
      ipAddress: typeof ipAddress === 'string' ? ipAddress : '',
      status: status === 'FAILURE' ? 'FAILURE' : 'SUCCESS',
      metadata: sanitizeAuditMetadata(metadata) || {}
    });
  } catch {
    return null;
  }
};

const queryAuditLogs = async (query = {}) => {
  const filter = {};

  if (query.action && typeof query.action === 'string' && query.action.trim()) {
    filter.action = query.action.trim();
  }
  if (query.resource && typeof query.resource === 'string' && query.resource.trim()) {
    const escaped = query.resource.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    filter.action = filter.action || new RegExp(`^${escaped}`, 'i');
  }
  if (query.q && typeof query.q === 'string' && query.q.trim()) {
    const regex = new RegExp(query.q.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = [{ action: regex }, { ipAddress: regex }];
  }
  if (query.actorId && mongoose.isValidObjectId(query.actorId)) {
    filter.actorId = query.actorId;
  }
  if (query.targetUserId && mongoose.isValidObjectId(query.targetUserId)) {
    filter.targetUserId = query.targetUserId;
  }
  if (query.institutionId && mongoose.isValidObjectId(query.institutionId)) {
    filter.institutionId = query.institutionId;
  }
  if (query.status && ['SUCCESS', 'FAILURE'].includes(query.status)) {
    filter.status = query.status;
  }
  if (query.targetEntityType && typeof query.targetEntityType === 'string' && query.targetEntityType.trim()) {
    filter.targetEntityType = query.targetEntityType.trim().toUpperCase();
  }
  if (query.targetEntityId && typeof query.targetEntityId === 'string' && query.targetEntityId.trim()) {
    filter.targetEntityId = query.targetEntityId.trim();
  }
  if (query.from || query.to) {
    filter.createdAt = {};
    if (query.from && !Number.isNaN(Date.parse(query.from))) {
      filter.createdAt.$gte = new Date(query.from);
    }
    if (query.to && !Number.isNaN(Date.parse(query.to))) {
      filter.createdAt.$lte = new Date(query.to);
    }
    if (Object.keys(filter.createdAt).length === 0) {
      delete filter.createdAt;
    }
  }

  const page = Math.max(parseInt(query.page, 10) || 1, 1);
  const limit = Math.min(Math.max(parseInt(query.limit, 10) || 50, 1), 100);
  const skip = (page - 1) * limit;

  const [logs, total] = await Promise.all([
    AuditLog.find(filter)
      .populate('actorId', 'name email platformRole')
      .populate('targetUserId', 'name email platformRole')
      .populate('institutionId', 'name slug')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    AuditLog.countDocuments(filter)
  ]);

  return {
    logs,
    meta: {
      page,
      limit,
      total,
      pages: Math.ceil(total / limit) || 1
    }
  };
};

const getAuditLogById = async (auditId) => {
  if (!mongoose.isValidObjectId(auditId)) return null;
  return AuditLog.findById(auditId)
    .populate('actorId', 'name email platformRole status')
    .populate('targetUserId', 'name email platformRole status')
    .populate('institutionId', 'name slug institutionType')
    .lean();
};

let subscribersRegistered = false;

const registerAuditEventSubscribers = () => {
  if (subscribersRegistered) return;
  subscribersRegistered = true;

  onActivity('auth.user.registered', async (payload = {}) => {
    await recordAuditEvent({
      actorId: payload.userId,
      targetUserId: payload.userId,
      action: 'auth.user.registered',
      metadata: payload
    });
  });

  onActivity('auth.user.email_verified', async (payload = {}) => {
    await recordAuditEvent({
      actorId: payload.userId,
      targetUserId: payload.userId,
      action: 'auth.user.email_verified',
      metadata: payload
    });
  });

  onActivity('auth.oauth.login', async (payload = {}) => {
    await recordAuditEvent({
      actorId: payload.userId,
      targetUserId: payload.userId,
      action: 'auth.oauth.login',
      metadata: payload
    });
  });

  onActivity('auth.oauth.linked', async (payload = {}) => {
    await recordAuditEvent({
      actorId: payload.userId,
      targetUserId: payload.userId,
      action: 'auth.oauth.linked',
      metadata: payload
    });
  });

  onActivity('auth.oauth.unlinked', async (payload = {}) => {
    await recordAuditEvent({
      actorId: payload.userId,
      targetUserId: payload.userId,
      action: 'auth.oauth.unlinked',
      metadata: payload
    });
  });

  onActivity('auth.membership.started', async (payload = {}) => {
    await recordAuditEvent({
      actorId: payload.userId,
      targetUserId: payload.userId,
      institutionId: payload.institutionId,
      action: 'auth.membership.started',
      metadata: payload
    });
  });

  onActivity('auth.membership.ended', async (payload = {}) => {
    await recordAuditEvent({
      actorId: payload.userId,
      targetUserId: payload.userId,
      institutionId: payload.institutionId,
      action: 'auth.membership.ended',
      metadata: payload
    });
  });

  onActivity('rbac.owner.bootstrapped', async (payload = {}) => {
    await recordAuditEvent({
      targetUserId: payload.targetUserId,
      action: 'rbac.owner.bootstrapped',
      metadata: payload
    });
  });
};

registerAuditEventSubscribers();

module.exports = {
  AuditLog,
  sanitizeAuditMetadata,
  recordAuditEvent,
  queryAuditLogs,
  getAuditLogById,
  registerAuditEventSubscribers
};
