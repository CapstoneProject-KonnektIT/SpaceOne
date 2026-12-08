const mongoose = require('mongoose');
const Notification = require('../models/Notification');
const NotificationDispatch = require('../models/NotificationDispatch');
const User = require('../../identity/models/User');
const Institution = require('../../identity/models/Institution');
const InstitutionMembership = require('../../identity/models/InstitutionMembership');
const Department = require('../../identity/models/Department');
const Course = require('../../learning/models/Course');
const Enrollment = require('../../learning/models/Enrollment');
const auditService = require('../../rbac/auditService');
const { isPlatformAdminRole, INSTITUTION_ROLES } = require('../../rbac/roles');

const STAFF_INSTITUTION_ROLES = [
  INSTITUTION_ROLES.INSTITUTION_ADMIN,
  INSTITUTION_ROLES.PLACEMENT_HEAD,
  INSTITUTION_ROLES.INSTITUTION_TEACHER,
  'TEACHER',
  INSTITUTION_ROLES.INSTITUTION_MODERATOR
];

const ALL_DISPATCH_SCOPES = NotificationDispatch.TARGET_SCOPES;
const DEFAULT_CHUNK_SIZE = 500;

const createHttpError = (message, statusCode) => {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
};

const safeActionUrl = (rawUrl) => {
  const val = String(rawUrl || '').trim().slice(0, 500);
  if (!val) return '';
  if (val.startsWith('/') && !val.startsWith('//')) {
    return val;
  }
  try {
    const parsed = new URL(val);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
  } catch {
    // Reject unsafe protocol or malformed URL
  }
  throw createHttpError('Action URL must be a safe app path (/...) or an HTTP/HTTPS URL', 400);
};

const chunkArray = (items, size) => {
  const chunks = [];
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size));
  }
  return chunks;
};

/**
 * Idempotently create notifications for a set of recipients in bounded chunks,
 * tracking per-chunk success/skip/failure counts so a single chunk failure never
 * aborts the entire broadcast.
 */
const createBulkNotifications = async ({
  recipientIds = [],
  senderId = null,
  institutionId = null,
  type,
  title,
  message,
  resourceType,
  resourceId = null,
  actionUrl = '',
  dedupeKey = null,
  metadata = {},
  chunkSize = DEFAULT_CHUNK_SIZE
}) => {
  const uniqueIds = [
    ...new Set(
      (Array.isArray(recipientIds) ? recipientIds : [])
        .map((id) => (id && id._id ? id._id.toString() : id ? id.toString() : ''))
        .filter((id) => mongoose.isValidObjectId(id))
    )
  ];

  const resolvedChunkSize = Math.min(Math.max(parseInt(chunkSize, 10) || DEFAULT_CHUNK_SIZE, 1), 1000);

  if (uniqueIds.length === 0) {
    return {
      recipientCount: 0,
      createdCount: 0,
      skippedCount: 0,
      failedCount: 0,
      chunksProcessed: 0,
      errors: []
    };
  }

  const safeTitle = String(title || '').trim().slice(0, 200);
  const safeMessage = String(message || '').trim().slice(0, 1000);
  const cleanActionUrl = String(actionUrl || '').trim().slice(0, 500);
  const safeDedupeKey =
    typeof dedupeKey === 'string' && dedupeKey.trim().length > 0 ? dedupeKey.trim().slice(0, 240) : null;
  const validSenderId = senderId && mongoose.isValidObjectId(senderId) ? senderId : null;
  const validInstId = institutionId && mongoose.isValidObjectId(institutionId) ? institutionId : null;
  const validResourceId = resourceId && mongoose.isValidObjectId(resourceId) ? resourceId : null;
  const safeMetadata = metadata && typeof metadata === 'object' ? metadata : {};

  const chunks = chunkArray(uniqueIds, resolvedChunkSize);
  let createdCount = 0;
  let skippedCount = 0;
  let failedCount = 0;
  let chunksProcessed = 0;
  const errors = [];

  for (const chunk of chunks) {
    chunksProcessed += 1;
    try {
      if (safeDedupeKey) {
        const ops = chunk.map((recipientId) => ({
          updateOne: {
            filter: {
              recipientId: new mongoose.Types.ObjectId(recipientId),
              dedupeKey: safeDedupeKey
            },
            update: {
              $setOnInsert: {
                recipientId: new mongoose.Types.ObjectId(recipientId),
                senderId: validSenderId,
                institutionId: validInstId,
                type,
                title: safeTitle,
                message: safeMessage,
                resourceType,
                resourceId: validResourceId,
                actionUrl: cleanActionUrl,
                dedupeKey: safeDedupeKey,
                metadata: safeMetadata,
                isRead: false,
                readAt: null
              }
            },
            upsert: true
          }
        }));

        const result = await Notification.bulkWrite(ops, { ordered: false });
        const insertedInChunk = result.upsertedCount || 0;
        createdCount += insertedInChunk;
        skippedCount += Math.max(chunk.length - insertedInChunk, 0);
      } else {
        const docs = chunk.map((recipientId) => ({
          recipientId,
          senderId: validSenderId,
          institutionId: validInstId,
          type,
          title: safeTitle,
          message: safeMessage,
          resourceType,
          resourceId: validResourceId,
          actionUrl: cleanActionUrl,
          dedupeKey: null,
          metadata: safeMetadata,
          isRead: false,
          readAt: null
        }));

        const inserted = await Notification.insertMany(docs, { ordered: false });
        createdCount += inserted.length;
      }
    } catch (err) {
      failedCount += chunk.length;
      if (errors.length < 10) {
        errors.push(err?.message ? String(err.message).slice(0, 200) : 'Chunk write error');
      }
    }
  }

  return {
    recipientCount: uniqueIds.length,
    createdCount,
    skippedCount,
    failedCount,
    chunksProcessed,
    errors
  };
};

const listUserNotifications = async (userId, query = {}) => {
  const page = Math.max(parseInt(query.page, 10) || 1, 1);
  const limit = Math.min(Math.max(parseInt(query.limit, 10) || 20, 1), 100);
  const skip = (page - 1) * limit;

  const filter = { recipientId: userId };
  if (query.unreadOnly === 'true' || query.unreadOnly === true) {
    filter.isRead = false;
  }
  if (query.resourceType && typeof query.resourceType === 'string' && query.resourceType.trim()) {
    filter.resourceType = query.resourceType.trim();
  }

  const [notifications, total, unreadCount] = await Promise.all([
    Notification.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Notification.countDocuments(filter),
    Notification.countDocuments({ recipientId: userId, isRead: false })
  ]);

  return {
    notifications,
    unreadCount,
    meta: {
      page,
      limit,
      total,
      pages: Math.ceil(total / limit) || 1
    }
  };
};

const getUnreadCount = async (userId) => {
  const unreadCount = await Notification.countDocuments({
    recipientId: userId,
    isRead: false
  });
  return { unreadCount };
};

const markNotificationAsRead = async (notificationId, userId) => {
  if (!mongoose.isValidObjectId(notificationId)) {
    throw createHttpError('Invalid notification ID', 400);
  }

  const notification = await Notification.findOneAndUpdate(
    { _id: notificationId, recipientId: userId },
    { $set: { isRead: true, readAt: new Date() } },
    { returnDocument: 'after' }
  ).lean();

  if (!notification) {
    throw createHttpError('Notification not found', 404);
  }

  const unreadCount = await Notification.countDocuments({
    recipientId: userId,
    isRead: false
  });

  return { notification, unreadCount };
};

const markAllAsRead = async (userId) => {
  const res = await Notification.updateMany(
    { recipientId: userId, isRead: false },
    { $set: { isRead: true, readAt: new Date() } }
  );
  return {
    modifiedCount: res.modifiedCount || 0,
    unreadCount: 0
  };
};

const resolveActorDispatchContext = async (actor) => {
  if (!actor || !actor._id) {
    throw createHttpError('Authentication required', 401);
  }
  const isPlatAdmin = isPlatformAdminRole(actor.platformRole);
  const rawMemberships = await InstitutionMembership.find({
    userId: actor._id,
    status: 'ACTIVE',
    role: { $in: STAFF_INSTITUTION_ROLES }
  })
    .select('institutionId role')
    .lean();

  const candidateIds = [
    ...new Set(rawMemberships.map((m) => m.institutionId).filter(Boolean))
  ];
  const activeInsts =
    candidateIds.length > 0
      ? await Institution.find({ _id: { $in: candidateIds }, status: 'ACTIVE' })
          .select('_id')
          .lean()
      : [];
  const activeSet = new Set(activeInsts.map((i) => String(i._id)));
  const memberships = rawMemberships.filter(
    (m) => m.institutionId && activeSet.has(String(m.institutionId))
  );

  const authorizedInstIds = [
    ...new Set(memberships.map((m) => String(m.institutionId)).filter(Boolean))
  ];

  return { isPlatAdmin, authorizedInstIds, memberships };
};

/**
 * Return scopes, institutions, departments, courses, and batches available to the sender.
 */
const getComposerOptions = async (actor) => {
  const { isPlatAdmin, authorizedInstIds } = await resolveActorDispatchContext(actor);

  const allowedScopes = isPlatAdmin
    ? [...ALL_DISPATCH_SCOPES]
    : authorizedInstIds.length > 0
      ? ALL_DISPATCH_SCOPES.filter((s) => s !== 'PLATFORM')
      : [];

  if (allowedScopes.length === 0) {
    return {
      allowedScopes: [],
      institutions: [],
      departments: [],
      courses: [],
      batches: []
    };
  }

  const instFilter = isPlatAdmin ? { status: 'ACTIVE' } : { _id: { $in: authorizedInstIds } };
  const institutions = await Institution.find(instFilter)
    .select('_id name code status')
    .sort({ name: 1 })
    .limit(100)
    .lean();

  const scopedInstIds = institutions.map((i) => i._id);
  const deptFilter = { institutionId: { $in: scopedInstIds }, status: 'ACTIVE' };
  const courseFilter = isPlatAdmin
    ? {}
    : {
        $or: [
          { institutionId: { $in: scopedInstIds } },
          { ownerId: actor._id },
          { instructors: actor._id }
        ]
      };

  const [departments, courses, batchRows] = await Promise.all([
    Department.find(deptFilter).select('_id name code institutionId').sort({ name: 1 }).limit(200).lean(),
    Course.find(courseFilter).select('_id title scope institutionId status').sort({ title: 1 }).limit(150).lean(),
    InstitutionMembership.find({
      institutionId: { $in: scopedInstIds },
      status: 'ACTIVE',
      batch: { $nin: ['', null] }
    })
      .select('institutionId batch')
      .limit(500)
      .lean()
  ]);

  const batchMap = new Map();
  for (const row of batchRows) {
    const cleanBatch = String(row.batch || '').trim();
    if (!cleanBatch) continue;
    const key = `${String(row.institutionId)}:${cleanBatch.toLowerCase()}`;
    if (!batchMap.has(key)) {
      batchMap.set(key, { institutionId: String(row.institutionId), batch: cleanBatch });
    }
  }

  return {
    allowedScopes,
    institutions: institutions.map((i) => ({ id: String(i._id), name: i.name, code: i.code || '' })),
    departments: departments.map((d) => ({
      id: String(d._id),
      name: d.name,
      code: d.code || '',
      institutionId: String(d.institutionId)
    })),
    courses: courses.map((c) => ({
      id: String(c._id),
      title: c.title,
      scope: c.scope,
      institutionId: c.institutionId ? String(c.institutionId) : null
    })),
    batches: [...batchMap.values()]
  };
};

/**
 * Resolve strictly authorized recipient user IDs for a targeted notification dispatch.
 */
const resolveTargetedRecipients = async ({
  actor,
  targetScope,
  targetFilters = {},
  includeSender = false
}) => {
  const scope = String(targetScope || '').toUpperCase().trim();
  if (!ALL_DISPATCH_SCOPES.includes(scope)) {
    throw createHttpError(`Invalid target scope: ${targetScope}`, 400);
  }

  const { isPlatAdmin, authorizedInstIds } = await resolveActorDispatchContext(actor);
  if (!isPlatAdmin && authorizedInstIds.length === 0) {
    throw createHttpError('Forbidden: you do not have permission to send targeted announcements', 403);
  }

  const assertInstAuthorized = (instId) => {
    if (!instId || !mongoose.isValidObjectId(instId)) {
      throw createHttpError('Valid institutionId is required for this target scope', 400);
    }
    if (!isPlatAdmin && !authorizedInstIds.includes(String(instId))) {
      throw createHttpError('Forbidden: cross-institution notification targeting is not allowed', 403);
    }
  };

  let rawUserIds = [];
  let resolvedInstitutionId = null;
  let summaryLabel = scope;
  const normalizedFilters = {
    institutionId: null,
    departmentId: null,
    courseId: null,
    batch: '',
    roleFilter: String(targetFilters.roleFilter || '').trim().toUpperCase(),
    userIds: []
  };

  if (scope === 'PLATFORM') {
    if (!isPlatAdmin) {
      throw createHttpError('Forbidden: only Platform Admins can broadcast platform-wide announcements', 403);
    }
    const userFilter = { status: 'ACTIVE' };
    if (normalizedFilters.roleFilter) {
      userFilter.platformRole = normalizedFilters.roleFilter;
    }
    const users = await User.find(userFilter).select('_id').lean();
    rawUserIds = users.map((u) => String(u._id));
    summaryLabel = normalizedFilters.roleFilter
      ? `Platform (${normalizedFilters.roleFilter})`
      : 'All active SpaceOne users';
  } else if (scope === 'INSTITUTION') {
    const instId = targetFilters.institutionId;
    assertInstAuthorized(instId);
    const inst = await Institution.findById(instId).select('_id name').lean();
    if (!inst) {
      throw createHttpError('Institution not found', 404);
    }
    resolvedInstitutionId = inst._id;
    normalizedFilters.institutionId = inst._id;

    const memFilter = { institutionId: inst._id, status: 'ACTIVE' };
    if (normalizedFilters.roleFilter) {
      memFilter.role = normalizedFilters.roleFilter;
    }
    const memberships = await InstitutionMembership.find(memFilter).select('userId').lean();
    rawUserIds = memberships.map((m) => String(m.userId));
    summaryLabel = `${inst.name}${normalizedFilters.roleFilter ? ` (${normalizedFilters.roleFilter})` : ''}`;
  } else if (scope === 'DEPARTMENT') {
    const deptId = targetFilters.departmentId;
    if (!deptId || !mongoose.isValidObjectId(deptId)) {
      throw createHttpError('Valid departmentId is required for DEPARTMENT scope', 400);
    }
    const dept = await Department.findById(deptId).select('_id name institutionId').lean();
    if (!dept) {
      throw createHttpError('Department not found', 404);
    }
    assertInstAuthorized(dept.institutionId);
    resolvedInstitutionId = dept.institutionId;
    normalizedFilters.institutionId = dept.institutionId;
    normalizedFilters.departmentId = dept._id;

    const memberships = await InstitutionMembership.find({
      institutionId: dept.institutionId,
      departmentId: dept._id,
      status: 'ACTIVE'
    })
      .select('userId')
      .lean();
    rawUserIds = memberships.map((m) => String(m.userId));
    summaryLabel = `Department: ${dept.name}`;
  } else if (scope === 'COURSE') {
    const courseId = targetFilters.courseId;
    if (!courseId || !mongoose.isValidObjectId(courseId)) {
      throw createHttpError('Valid courseId is required for COURSE scope', 400);
    }
    const course = await Course.findById(courseId)
      .select('_id title scope institutionId ownerId instructors')
      .lean();
    if (!course) {
      throw createHttpError('Course not found', 404);
    }

    const actorIdStr = String(actor._id);
    const isCourseInstructor =
      String(course.ownerId) === actorIdStr ||
      (Array.isArray(course.instructors) &&
        course.instructors.some((id) => String(id) === actorIdStr));

    if (!isPlatAdmin) {
      if (course.institutionId) {
        if (!authorizedInstIds.includes(String(course.institutionId)) && !isCourseInstructor) {
          throw createHttpError('Forbidden: you are not authorized to notify learners in this course', 403);
        }
      } else if (!isCourseInstructor) {
        throw createHttpError('Forbidden: only course instructors or platform admins can notify global courses', 403);
      }
    }

    resolvedInstitutionId = course.institutionId || null;
    normalizedFilters.institutionId = resolvedInstitutionId;
    normalizedFilters.courseId = course._id;

    const enrollments = await Enrollment.find({
      courseId: course._id,
      status: { $in: ['active', 'completed'] }
    })
      .select('userId')
      .lean();
    rawUserIds = enrollments.map((e) => String(e.userId));
    summaryLabel = `Course: ${course.title}`;
  } else if (scope === 'BATCH') {
    const instId = targetFilters.institutionId;
    const cleanBatch = String(targetFilters.batch || '').trim();
    assertInstAuthorized(instId);
    if (!cleanBatch) {
      throw createHttpError('Batch label is required for BATCH scope', 400);
    }
    const inst = await Institution.findById(instId).select('_id name').lean();
    if (!inst) {
      throw createHttpError('Institution not found', 404);
    }
    resolvedInstitutionId = inst._id;
    normalizedFilters.institutionId = inst._id;
    normalizedFilters.batch = cleanBatch;

    const escaped = cleanBatch.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const memberships = await InstitutionMembership.find({
      institutionId: inst._id,
      status: 'ACTIVE',
      batch: { $regex: new RegExp(`^${escaped}$`, 'i') }
    })
      .select('userId')
      .lean();
    rawUserIds = memberships.map((m) => String(m.userId));
    summaryLabel = `${inst.name} — Batch ${cleanBatch}`;
  } else {
    // SELECTED_USERS or USER
    const inputIds = Array.isArray(targetFilters.userIds)
      ? targetFilters.userIds
      : targetFilters.userId
        ? [targetFilters.userId]
        : [];
    const uniqueValidIds = [
      ...new Set(
        inputIds
          .map((id) => String(id || '').trim())
          .filter((id) => mongoose.isValidObjectId(id))
      )
    ];

    if (uniqueValidIds.length === 0) {
      throw createHttpError('At least one valid user ID is required', 400);
    }

    if (scope === 'USER' && uniqueValidIds.length > 1) {
      throw createHttpError('USER scope accepts a single target user ID', 400);
    }

    if (!isPlatAdmin) {
      const targetInstId = targetFilters.institutionId;
      const scopeInstList = targetInstId ? [targetInstId] : authorizedInstIds;
      if (targetInstId) {
        assertInstAuthorized(targetInstId);
      }
      const inScopeMemberships = await InstitutionMembership.find({
        institutionId: { $in: scopeInstList },
        userId: { $in: uniqueValidIds },
        status: 'ACTIVE'
      })
        .select('userId institutionId')
        .lean();

      const allowedMemberSet = new Set(inScopeMemberships.map((m) => String(m.userId)));
      const outOfScope = uniqueValidIds.filter((id) => !allowedMemberSet.has(id));
      if (outOfScope.length > 0) {
        throw createHttpError(
          'Forbidden: one or more selected users do not belong to your authorized institution',
          403
        );
      }
      resolvedInstitutionId = targetInstId || inScopeMemberships[0]?.institutionId || null;
      normalizedFilters.institutionId = resolvedInstitutionId;
    }

    const activeUsers = await User.find({
      _id: { $in: uniqueValidIds },
      status: 'ACTIVE'
    })
      .select('_id')
      .lean();
    rawUserIds = activeUsers.map((u) => String(u._id));
    normalizedFilters.userIds = rawUserIds;
    summaryLabel =
      scope === 'USER' ? 'Single user notification' : `${rawUserIds.length} selected users`;
  }

  const actorIdStr = String(actor._id);
  const recipientIds = [...new Set(rawUserIds)].filter((id) =>
    includeSender || scope === 'USER' ? true : id !== actorIdStr
  );

  return {
    scope,
    recipientIds,
    institutionId: resolvedInstitutionId,
    normalizedFilters,
    summaryLabel
  };
};

const previewTargetAudience = async ({ actor, targetScope, targetFilters = {} }) => {
  const resolved = await resolveTargetedRecipients({ actor, targetScope, targetFilters });
  return {
    estimatedCount: resolved.recipientIds.length,
    summaryLabel: resolved.summaryLabel,
    targetScope: resolved.scope
  };
};

const dispatchTargetedNotification = async ({ actor, payload = {}, ipAddress = '' }) => {
  const title = String(payload.title || '').trim();
  const message = String(payload.message || '').trim();
  const priority = NotificationDispatch.DISPATCH_PRIORITIES.includes(
    String(payload.priority || 'NORMAL').toUpperCase()
  )
    ? String(payload.priority || 'NORMAL').toUpperCase()
    : 'NORMAL';
  const type = payload.type || 'ANNOUNCEMENT';
  const actionUrl = safeActionUrl(payload.actionUrl || '');

  if (title.length < 2) {
    throw createHttpError('Notification title is required (minimum 2 characters)', 400);
  }
  if (message.length < 2) {
    throw createHttpError('Notification message is required (minimum 2 characters)', 400);
  }

  const resolved = await resolveTargetedRecipients({
    actor,
    targetScope: payload.targetScope,
    targetFilters: payload.targetFilters || {}
  });

  const chunkSize = Math.min(Math.max(parseInt(payload.chunkSize, 10) || DEFAULT_CHUNK_SIZE, 1), 1000);

  const dispatch = await NotificationDispatch.create({
    senderId: actor._id,
    institutionId: resolved.institutionId,
    title: title.slice(0, 200),
    message: message.slice(0, 1000),
    type,
    priority,
    actionUrl,
    targetScope: resolved.scope,
    targetFilters: resolved.normalizedFilters,
    delivery: {
      totalRecipients: resolved.recipientIds.length,
      deliveredCount: 0,
      skippedCount: 0,
      failedCount: 0,
      chunkSize,
      chunksProcessed: 0,
      status: 'PENDING',
      errors: [],
      completedAt: null
    }
  });

  const summary = await createBulkNotifications({
    recipientIds: resolved.recipientIds,
    senderId: actor._id,
    institutionId: resolved.institutionId,
    type,
    title: dispatch.title,
    message: dispatch.message,
    resourceType: 'announcement',
    resourceId: dispatch._id,
    actionUrl: dispatch.actionUrl,
    dedupeKey: `dispatch:${dispatch._id.toString()}`,
    metadata: {
      dispatchId: dispatch._id.toString(),
      targetScope: resolved.scope,
      priority,
      summaryLabel: resolved.summaryLabel
    },
    chunkSize
  });

  const finalStatus =
    summary.failedCount === 0
      ? 'COMPLETED'
      : summary.createdCount > 0
        ? 'PARTIAL'
        : 'FAILED';

  dispatch.delivery = {
    totalRecipients: resolved.recipientIds.length,
    deliveredCount: summary.createdCount,
    skippedCount: summary.skippedCount,
    failedCount: summary.failedCount,
    chunkSize,
    chunksProcessed: summary.chunksProcessed,
    status: finalStatus,
    errors: summary.errors,
    completedAt: new Date()
  };
  await dispatch.save();

  await auditService.recordAuditEvent({
    actorId: actor._id,
    targetEntityType: 'NotificationDispatch',
    targetEntityId: dispatch._id.toString(),
    action: 'notifications.dispatch.created',
    ipAddress,
    status: finalStatus === 'FAILED' ? 'FAILURE' : 'SUCCESS',
    metadata: {
      targetScope: resolved.scope,
      totalRecipients: resolved.recipientIds.length,
      deliveredCount: summary.createdCount,
      failedCount: summary.failedCount,
      chunksProcessed: summary.chunksProcessed
    }
  });

  return {
    dispatch: dispatch.toObject(),
    delivery: dispatch.delivery,
    summaryLabel: resolved.summaryLabel
  };
};

const listDispatches = async ({ actor, query = {} }) => {
  const { isPlatAdmin, authorizedInstIds } = await resolveActorDispatchContext(actor);
  if (!isPlatAdmin && authorizedInstIds.length === 0) {
    throw createHttpError('Forbidden: dispatch history is restricted to authorized staff', 403);
  }

  const page = Math.max(parseInt(query.page, 10) || 1, 1);
  const limit = Math.min(Math.max(parseInt(query.limit, 10) || 20, 1), 50);
  const skip = (page - 1) * limit;

  const filter = isPlatAdmin
    ? {}
    : {
        $or: [
          { senderId: actor._id },
          { institutionId: { $in: authorizedInstIds } }
        ]
      };

  const [dispatches, total] = await Promise.all([
    NotificationDispatch.find(filter)
      .populate('senderId', 'name email')
      .populate('institutionId', 'name code')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    NotificationDispatch.countDocuments(filter)
  ]);

  return {
    dispatches,
    meta: {
      page,
      limit,
      total,
      pages: Math.ceil(total / limit) || 1
    }
  };
};

module.exports = {
  createBulkNotifications,
  listUserNotifications,
  getUnreadCount,
  markNotificationAsRead,
  markAllAsRead,
  getComposerOptions,
  resolveTargetedRecipients,
  previewTargetAudience,
  dispatchTargetedNotification,
  listDispatches
};
