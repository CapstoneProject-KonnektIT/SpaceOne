const express = require('express');
const router = express.Router();
const authenticate = require('../../../middleware/authMiddleware');
const { validateObjectId } = require('../../../middleware/validateObjectId');
const notificationController = require('../controllers/notificationController');

router.get('/', authenticate, notificationController.listNotifications);
router.get('/unread-count', authenticate, notificationController.getUnreadCount);
router.patch('/read-all', authenticate, notificationController.markAllAsRead);
router.patch(
  '/:notificationId/read',
  authenticate,
  validateObjectId('notificationId'),
  notificationController.markAsRead
);

module.exports = router;
