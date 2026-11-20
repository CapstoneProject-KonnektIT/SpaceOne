const express = require('express');
const router = express.Router();
const authController = require('../controllers/authController');
const authenticate = require('../../../middleware/authMiddleware');
const { authRateLimiter } = require('../../../middleware/rateLimiter');
const {
  validateRegister,
  validateLogin,
  validateChangePassword
} = require('../validators/authValidators');

// Public endpoints with rate limiting
router.post('/register', authRateLimiter, validateRegister, authController.register);
router.post('/login', authRateLimiter, validateLogin, authController.login);
router.post('/refresh', authController.refresh);
router.post('/logout', authController.logout);
router.post('/forgot-password', authRateLimiter, authController.forgotPassword);
router.post('/reset-password', authRateLimiter, authController.resetPassword);

// Protected endpoints
router.get('/me', authenticate, authController.getMe);
router.post('/logout-all', authenticate, authController.logoutAll);
router.post('/change-password', authenticate, validateChangePassword, authController.changePassword);

module.exports = router;
