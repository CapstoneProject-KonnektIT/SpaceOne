const express = require('express');
const router = express.Router();
const authenticate = require('../../../middleware/authMiddleware');
const { requirePlatformRole, requirePermission } = require('../../../middleware/rbacMiddleware');
const { validateObjectId } = require('../../../middleware/validateObjectId');
const { PERMISSIONS } = require('../../rbac/permissions');
const adminController = require('../controllers/adminRecruitmentController');

const PLATFORM_STAFF = ['PLATFORM_SUPPORT', 'PLATFORM_ADMIN', 'PLATFORM_SUPER_ADMIN'];
const PLATFORM_ADMINS = ['PLATFORM_ADMIN', 'PLATFORM_SUPER_ADMIN'];

router.get(
  '/overview',
  authenticate,
  requirePlatformRole(...PLATFORM_STAFF),
  requirePermission(PERMISSIONS.RECRUITMENT_ADMIN_READ),
  adminController.getOverview
);

router.get(
  '/organizations',
  authenticate,
  requirePlatformRole(...PLATFORM_STAFF),
  requirePermission(PERMISSIONS.RECRUITMENT_ADMIN_READ),
  adminController.listOrganizations
);

router.patch(
  '/organizations/:orgId/verification',
  authenticate,
  validateObjectId('orgId'),
  requirePlatformRole(...PLATFORM_ADMINS),
  requirePermission(PERMISSIONS.RECRUITMENT_ADMIN_MANAGE),
  adminController.reviewOrganizationVerification
);

router.get(
  '/opportunities',
  authenticate,
  requirePlatformRole(...PLATFORM_STAFF),
  requirePermission(PERMISSIONS.RECRUITMENT_ADMIN_READ),
  adminController.listOpportunities
);

router.patch(
  '/opportunities/:opportunityId/moderate',
  authenticate,
  validateObjectId('opportunityId'),
  requirePlatformRole(...PLATFORM_ADMINS),
  requirePermission(PERMISSIONS.RECRUITMENT_ADMIN_MANAGE),
  adminController.moderateOpportunity
);

router.get(
  '/audit-logs',
  authenticate,
  requirePlatformRole(...PLATFORM_STAFF),
  requirePermission(PERMISSIONS.RECRUITMENT_ADMIN_READ),
  adminController.listAuditLogs
);

router.get(
  '/settings',
  authenticate,
  requirePlatformRole(...PLATFORM_STAFF),
  requirePermission(PERMISSIONS.RECRUITMENT_ADMIN_READ),
  adminController.getSettings
);

router.patch(
  '/settings',
  authenticate,
  requirePlatformRole(...PLATFORM_ADMINS),
  requirePermission(PERMISSIONS.RECRUITMENT_ADMIN_MANAGE),
  adminController.updateSettings
);

module.exports = router;
