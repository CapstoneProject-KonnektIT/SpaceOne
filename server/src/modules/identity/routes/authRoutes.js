const express = require('express');
const router = express.Router();
const authController = require('../controllers/authController');
const authenticate = require('../../../middleware/authMiddleware');
const { optionalAuthenticate } = authenticate;
const {
  authRateLimiter,
  otpRequestIpLimiter,
  otpSendAccountRateLimiter,
  otpVerifyIpLimiter
} = require('../../../middleware/rateLimiter');
const {
  validateRegister,
  validateLogin,
  validateChangePassword,
  validateRequestEmailOtp,
  validateVerifyEmailOtp
} = require('../validators/authValidators');

// Public endpoints with rate limiting
router.post('/register', authRateLimiter, validateRegister, authController.register);
router.post('/login', authRateLimiter, validateLogin, authController.login);
router.post('/organization-lookup', authRateLimiter, authController.lookupOrganization);
router.post('/complete-setup', authRateLimiter, authController.completeAccountSetup);
router.post('/refresh', authController.refresh);
router.post('/logout', authController.logout);
router.post('/forgot-password', authRateLimiter, authController.forgotPassword);
router.post('/reset-password', authRateLimiter, authController.resetPassword);
router.post(
  '/verify-email',
  otpVerifyIpLimiter,
  optionalAuthenticate,
  validateVerifyEmailOtp,
  authController.verifyEmail
);

// OAuth 2.0 endpoints (Google & GitHub)
router.get('/google', optionalAuthenticate, authController.startGoogleOAuth);
router.get('/google/callback', authRateLimiter, optionalAuthenticate, authController.handleGoogleCallback);
router.post('/google/callback', authRateLimiter, optionalAuthenticate, authController.handleGoogleCallback);

router.get('/github', optionalAuthenticate, authController.startGitHubOAuth);
router.get('/github/callback', authRateLimiter, optionalAuthenticate, authController.handleGitHubCallback);
router.post('/github/callback', authRateLimiter, optionalAuthenticate, authController.handleGitHubCallback);

// Protected / hybrid OTP endpoints
router.get('/me', authenticate, authController.getMe);
router.post('/logout-all', authenticate, authController.logoutAll);
router.post('/change-password', authenticate, validateChangePassword, authController.changePassword);
router.post(
  '/request-email-verification',
  otpRequestIpLimiter,
  otpSendAccountRateLimiter,
  optionalAuthenticate,
  validateRequestEmailOtp,
  authController.requestEmailVerification
);
router.post('/providers/link', authenticate, authController.linkOAuthProvider);
router.delete('/providers/:provider', authenticate, authController.unlinkOAuthProvider);

module.exports = router;
