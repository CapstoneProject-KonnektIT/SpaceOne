const express = require('express');
const router = express.Router();
const institutionController = require('../controllers/institutionController');
const membershipController = require('../controllers/membershipController');
const authenticate = require('../../../middleware/authMiddleware');
const { authorizePlatformRole } = require('../../../middleware/roleMiddleware');
const { authorizeInstitution } = require('../../../middleware/institutionAuthMiddleware');
const { validateInvite, validateStatusUpdate } = require('../validators/authValidators');

// Platform-level institution creation (restricted to PLATFORM_ADMIN)
router.post('/', authenticate, authorizePlatformRole('PLATFORM_ADMIN'), institutionController.createInstitution);

// Public / Authenticated institution profile inspection
router.get('/:institutionId', authenticate, institutionController.getInstitution);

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
