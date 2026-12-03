const notificationService = require('../services/notificationService');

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

module.exports = {
  listNotifications,
  getUnreadCount,
  markAsRead,
  markAllAsRead
};
