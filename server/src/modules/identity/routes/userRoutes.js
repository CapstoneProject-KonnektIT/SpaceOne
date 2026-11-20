const express = require('express');
const router = express.Router();
const userController = require('../controllers/userController');
const membershipController = require('../controllers/membershipController');
const authenticate = require('../../../middleware/authMiddleware');
const { validateProfileUpdate } = require('../validators/authValidators');

// User profile endpoints (protected)
router.get('/me', authenticate, userController.getProfile);
router.patch('/me', authenticate, validateProfileUpdate, userController.updateProfile);

// User membership overview
router.get('/me/memberships', authenticate, membershipController.getMyMemberships);

module.exports = router;
