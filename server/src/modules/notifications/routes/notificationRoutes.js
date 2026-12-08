const express = require('express');
const router = express.Router();
const authenticate = require('../../../middleware/authMiddleware');
const { validateObjectId } = require('../../../middleware/validateObjectId');
const notificationController = require('../controllers/notificationController');

router.get('/', authenticate, notificationController.listNotifications);
router.get('/unread-count', authenticate, notificationController.getUnreadCount);
router.get('/composer-options', authenticate, notificationController.getComposerOptions);
router.get('/dispatches', authenticate, notificationController.listDispatches);
router.post('/preview-audience', authenticate, notificationController.previewAudience);
router.post('/dispatch', authenticate, notificationController.dispatchNotification);
router.patch('/read-all', authenticate, notificationController.markAllAsRead);
router.patch(
  '/:notificationId/read',
  authenticate,
  validateObjectId('notificationId'),
  notificationController.markAsRead
);

module.exports = router;
