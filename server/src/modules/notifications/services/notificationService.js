const mongoose = require('mongoose');
const Notification = require('../models/Notification');

const createHttpError = (message, statusCode) => {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
};

/**
 * Idempotently create notifications for a set of recipients.
 * When `dedupeKey` is provided, uses upsert + $setOnInsert keyed by (recipientId, dedupeKey)
 * backed by a unique partial MongoDB index so concurrent or retried publishes never duplicate.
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
  metadata = {}
}) => {
  const uniqueIds = [
    ...new Set(
      (Array.isArray(recipientIds) ? recipientIds : [])
        .map((id) => (id && id._id ? id._id.toString() : id ? id.toString() : ''))
        .filter((id) => mongoose.isValidObjectId(id))
    )
  ];

  if (uniqueIds.length === 0) {
    return { recipientCount: 0, createdCount: 0, skippedCount: 0 };
  }

  const safeTitle = String(title || '').trim().slice(0, 200);
  const safeMessage = String(message || '').trim().slice(0, 1000);
  const safeActionUrl = String(actionUrl || '').trim().slice(0, 500);
  const safeDedupeKey =
    typeof dedupeKey === 'string' && dedupeKey.trim().length > 0 ? dedupeKey.trim().slice(0, 240) : null;

  if (safeDedupeKey) {
    const ops = uniqueIds.map((recipientId) => ({
      updateOne: {
        filter: {
          recipientId: new mongoose.Types.ObjectId(recipientId),
          dedupeKey: safeDedupeKey
        },
        update: {
          $setOnInsert: {
            recipientId: new mongoose.Types.ObjectId(recipientId),
            senderId: senderId && mongoose.isValidObjectId(senderId) ? senderId : null,
            institutionId:
              institutionId && mongoose.isValidObjectId(institutionId) ? institutionId : null,
            type,
            title: safeTitle,
            message: safeMessage,
            resourceType,
            resourceId: resourceId && mongoose.isValidObjectId(resourceId) ? resourceId : null,
            actionUrl: safeActionUrl,
            dedupeKey: safeDedupeKey,
            metadata: metadata && typeof metadata === 'object' ? metadata : {},
            isRead: false,
            readAt: null
          }
        },
        upsert: true
      }
    }));

    const result = await Notification.bulkWrite(ops, { ordered: false });
    const createdCount = result.upsertedCount || 0;
    return {
      recipientCount: uniqueIds.length,
      createdCount,
      skippedCount: Math.max(uniqueIds.length - createdCount, 0)
    };
  }

  const docs = uniqueIds.map((recipientId) => ({
    recipientId,
    senderId: senderId && mongoose.isValidObjectId(senderId) ? senderId : null,
    institutionId: institutionId && mongoose.isValidObjectId(institutionId) ? institutionId : null,
    type,
    title: safeTitle,
    message: safeMessage,
    resourceType,
    resourceId: resourceId && mongoose.isValidObjectId(resourceId) ? resourceId : null,
    actionUrl: safeActionUrl,
    dedupeKey: null,
    metadata: metadata && typeof metadata === 'object' ? metadata : {},
    isRead: false,
    readAt: null
  }));

  const inserted = await Notification.insertMany(docs, { ordered: false });
  return {
    recipientCount: uniqueIds.length,
    createdCount: inserted.length,
    skippedCount: 0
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
  if (query.resourceType && typeof query.resourceType === 'string') {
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

module.exports = {
  createBulkNotifications,
  listUserNotifications,
  getUnreadCount,
  markNotificationAsRead,
  markAllAsRead
};
