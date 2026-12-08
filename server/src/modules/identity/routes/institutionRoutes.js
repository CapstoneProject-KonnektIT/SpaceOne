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
const { validateObjectId } = require('../../../middleware/validateObjectId');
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

// Public organization onboarding application, official email OTP, status/response & verified directory
router.post('/applications/otp/send', publicOrgAppLimiter, institutionController.sendApplicationOtp);
router.post('/applications/otp/verify', publicOrgAppLimiter, institutionController.verifyApplicationOtp);
router.get('/applications/status', publicOrgAppLimiter, institutionController.getApplicationStatus);
router.post(
  '/applications/:applicationId/respond',
  publicOrgAppLimiter,
  validateObjectId('applicationId'),
  institutionController.respondToAdditionalInfo
);
router.post('/applications', publicOrgAppLimiter, institutionController.submitApplication);
router.get('/directory/public', institutionController.listPublicDirectory);

// Platform-level institution creation (restricted to PLATFORM_ADMIN / PLATFORM_SUPER_ADMIN)
router.post('/', authenticate, requirePlatformRole('PLATFORM_ADMIN'), institutionController.createInstitution);

// Scoped institution profile inspection (active members or platform support/admin only)
router.get(
  '/:institutionId',
  authenticate,
  validateObjectId('institutionId'),
  requireInstitutionAccess({ allowPlatformSupport: true }),
  institutionController.getInstitution
);

// Current user's membership in institution
router.get(
  '/:institutionId/memberships/me',
  authenticate,
  validateObjectId('institutionId'),
  membershipController.getMyInstitutionMembership
);

// Invite a user to the institution (restricted to INSTITUTION_ADMIN or PLATFORM_ADMIN)
router.post(
  '/:institutionId/memberships/invite',
  authenticate,
  validateObjectId('institutionId'),
  authorizeInstitution(['INSTITUTION_ADMIN']),
  validateInvite,
  membershipController.inviteMember
);

// User acceptance of an invitation
router.post(
  '/:institutionId/memberships/accept',
  authenticate,
  validateObjectId('institutionId'),
  membershipController.acceptInvitation
);

// Lifecycle status management (e.g. graduation/COMPLETED, SUSPENDED, REMOVED)
router.patch(
  '/:institutionId/memberships/:membershipId/status',
  authenticate,
  validateObjectId('institutionId', 'membershipId'),
  authorizeInstitution(['INSTITUTION_ADMIN']),
  validateStatusUpdate,
  membershipController.updateStatus
);

// Resend / revoke pending membership invitations
router.post(
  '/:institutionId/memberships/:membershipId/resend',
  authenticate,
  validateObjectId('institutionId', 'membershipId'),
  authorizeInstitution(['INSTITUTION_ADMIN']),
  membershipController.resendInvitation
);

router.post(
  '/:institutionId/memberships/:membershipId/revoke',
  authenticate,
  validateObjectId('institutionId', 'membershipId'),
  authorizeInstitution(['INSTITUTION_ADMIN']),
  membershipController.revokeInvitation
);

// Institution Departments management (strictly tenant-isolated)
router.get(
  '/:institutionId/departments',
  authenticate,
  validateObjectId('institutionId'),
  requireInstitutionAccess({ allowPlatformSupport: true }),
  institutionController.listDepartments
);

router.post(
  '/:institutionId/departments',
  authenticate,
  validateObjectId('institutionId'),
  authorizeInstitution(['INSTITUTION_ADMIN']),
  institutionController.createDepartment
);

router.patch(
  '/:institutionId/departments/:departmentId',
  authenticate,
  validateObjectId('institutionId', 'departmentId'),
  authorizeInstitution(['INSTITUTION_ADMIN']),
  institutionController.updateDepartment
);

router.delete(
  '/:institutionId/departments/:departmentId',
  authenticate,
  validateObjectId('institutionId', 'departmentId'),
  authorizeInstitution(['INSTITUTION_ADMIN']),
  institutionController.archiveDepartment
);

module.exports = router;
