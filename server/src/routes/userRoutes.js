
/**
 * userRoutes.js
 *
 * Routes for user authentication and profile management.
 *
 * Public  (no token required):
 *   POST   /api/users/register
 *   POST   /api/users/login
 *
 * Protected (Bearer JWT required):
 *   GET    /api/users/me
 *   PATCH  /api/users/me
 *   DELETE /api/users/me
 */

const express = require('express');

const userController    = require('../controllers/userController');
const { authenticateToken } = require('../middleware/authMiddleware');
const { authLimiter }   = require('../middleware/rateLimitMiddleware');

const router = express.Router();

// ---------------------------------------------------------------------------
// Public routes
// ---------------------------------------------------------------------------

// Apply a strict rate limit on auth endpoints to slow brute-force attacks.
router.post('/register', authLimiter, userController.register);
router.post('/login',    authLimiter, userController.login);

// ---------------------------------------------------------------------------
// Protected routes — authenticated user acting on their own account
// ---------------------------------------------------------------------------

router.get(   '/me', authenticateToken, userController.getUser);
router.patch( '/me', authenticateToken, userController.updateProfile);
router.delete('/me', authenticateToken, userController.disableAccount);

module.exports = router;
