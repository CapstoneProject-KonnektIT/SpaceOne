const notificationService = require('../services/notificationService');

const getIp = (req) =>
  req.ip || req.headers['x-forwarded-for'] || req.connection?.remoteAddress || '';

const listNotifications = async (req, res, next) => {
  try {
    const data = await notificationService.listUserNotifications(req.user._id, req.query);
    return res.status(200).json({
      success: true,
      data
    });
  } catch (err) {
    return next(err);
  }
};

const getUnreadCount = async (req, res, next) => {
  try {
    const data = await notificationService.getUnreadCount(req.user._id);
    return res.status(200).json({
      success: true,
      data
    });
  } catch (err) {
    return next(err);
  }
};

const markAsRead = async (req, res, next) => {
  try {
    const data = await notificationService.markNotificationAsRead(
      req.params.notificationId,
      req.user._id
    );
    return res.status(200).json({
      success: true,
      data
    });
  } catch (err) {
    return next(err);
  }
};

const markAllAsRead = async (req, res, next) => {
  try {
    const data = await notificationService.markAllAsRead(req.user._id);
    return res.status(200).json({
      success: true,
      data
    });
  } catch (err) {
    return next(err);
  }
};

const getComposerOptions = async (req, res, next) => {
  try {
    const data = await notificationService.getComposerOptions(req.user);
    return res.status(200).json({ success: true, data });
  } catch (err) {
    return next(err);
  }
};

const previewAudience = async (req, res, next) => {
  try {
    const data = await notificationService.previewTargetAudience({
      actor: req.user,
      targetScope: req.body?.targetScope,
      targetFilters: req.body?.targetFilters || {}
    });
    return res.status(200).json({ success: true, data });
  } catch (err) {
    return next(err);
  }
};

const dispatchNotification = async (req, res, next) => {
  try {
    const data = await notificationService.dispatchTargetedNotification({
      actor: req.user,
      payload: req.body || {},
      ipAddress: getIp(req)
    });
    return res.status(201).json({ success: true, data });
  } catch (err) {
    return next(err);
  }
};

const listDispatches = async (req, res, next) => {
  try {
    const data = await notificationService.listDispatches({
      actor: req.user,
      query: req.query
    });
    return res.status(200).json({ success: true, data });
  } catch (err) {
    return next(err);
  }
};

module.exports = {
  listNotifications,
  getUnreadCount,
  markAsRead,
  markAllAsRead,
  getComposerOptions,
  previewAudience,
  dispatchNotification,
  listDispatches
};
