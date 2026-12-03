const express = require('express');
const rateLimit = require('express-rate-limit');
const router = express.Router();
const authenticate = require('../../../middleware/authMiddleware');
const { validateObjectId } = require('../../../middleware/validateObjectId');
const controller = require('../controllers/externalCodingPlatformController');

const profileMutationLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: () => (process.env.NODE_ENV === 'test' ? 1000 : 30),
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: 'Too many profile updates. Please wait a moment and try again.'
  }
});

// Authenticated user's own saved coding platforms
router.get('/coding-platforms', authenticate, controller.listMyCodingPlatforms);
router.post('/coding-platforms', authenticate, profileMutationLimiter, controller.addCodingPlatform);
router.patch(
  '/coding-platforms/:id',
  authenticate,
  profileMutationLimiter,
  validateObjectId('id'),
  controller.updateCodingPlatform
);
router.delete(
  '/coding-platforms/:id',
  authenticate,
  profileMutationLimiter,
  validateObjectId('id'),
  controller.removeCodingPlatform
);

// Visibility-controlled lookup for another user's coding platforms
router.get(
  '/:userId/coding-platforms',
  authenticate,
  validateObjectId('userId'),
  controller.listUserCodingPlatforms
);

module.exports = router;
