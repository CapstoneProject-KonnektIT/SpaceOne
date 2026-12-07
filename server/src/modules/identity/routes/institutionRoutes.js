const express = require('express');
const rateLimit = require('express-rate-limit');
const router = express.Router();
const institutionController = require('../controllers/institutionController');
const membershipController = require('../controllers/membershipController');
const authenticate = require('../../../middleware/authMiddleware');
const { authorizeInstitution } = require('../../../middleware/institutionAuthMiddleware');
const {
  requirePlatformRole,
  requireInstitutionAccess
} = require('../../../middleware/rbacMiddleware');
const { validateInvite, validateStatusUpdate } = require('../validators/authValidators');

const publicOrgAppLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: process.env.NODE_ENV === 'test' ? 500 : 15,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: 'Too many organization application requests. Please try again later.'
  }
});

// Public organization onboarding application & verified directory
router.post('/applications', publicOrgAppLimiter, institutionController.submitApplication);
router.get('/directory/public', institutionController.listPublicDirectory);

// Platform-level institution creation (restricted to PLATFORM_ADMIN / PLATFORM_SUPER_ADMIN)
router.post('/', authenticate, requirePlatformRole('PLATFORM_ADMIN'), institutionController.createInstitution);

// Scoped institution profile inspection (active members or platform support/admin only)
router.get(
  '/:institutionId',
  authenticate,
  requireInstitutionAccess({ allowPlatformSupport: true }),
  institutionController.getInstitution
);

// Current user's membership in institution
router.get('/:institutionId/memberships/me', authenticate, membershipController.getMyInstitutionMembership);

// Invite a user to the institution (restricted to INSTITUTION_ADMIN or PLATFORM_ADMIN)
router.post(
  '/:institutionId/memberships/invite',
  authenticate,
  authorizeInstitution(['INSTITUTION_ADMIN']),
  validateInvite,
  membershipController.inviteMember
);

// User acceptance of an invitation
router.post(
  '/:institutionId/memberships/accept',
  authenticate,
  membershipController.acceptInvitation
);

// Lifecycle status management (e.g. graduation/COMPLETED, SUSPENDED, REMOVED)
router.patch(
  '/:institutionId/memberships/:membershipId/status',
  authenticate,
  authorizeInstitution(['INSTITUTION_ADMIN']),
  validateStatusUpdate,
  membershipController.updateStatus
);

module.exports = router;
