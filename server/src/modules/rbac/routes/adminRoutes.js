/**
 * Central Platform Administration & Security Governance Routes
 *
 * Mounted at /api/v1/admin and /api/admin.
 * Every endpoint enforces backend authentication, account status, role,
 * permission, scope, ObjectId validation, and audit logging.
 */

const express = require('express');
const rateLimit = require('express-rate-limit');
const router = express.Router();
const authenticate = require('../../../middleware/authMiddleware');
const {
  requireRole,
  requirePlatformRole,
  requireInstitutionRole,
  requirePermission
} = require('../../../middleware/rbacMiddleware');
const { validateObjectId } = require('../../../middleware/validateObjectId');
const adminController = require('../controllers/adminController');

const adminMutationLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: process.env.NODE_ENV === 'test' ? 1000 : 90,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: 'Too many administrative changes. Please wait a moment and try again.'
  }
});

const PLATFORM_STAFF = ['PLATFORM_SUPPORT', 'PLATFORM_ADMIN', 'PLATFORM_SUPER_ADMIN'];
const PLATFORM_ADMINS = ['PLATFORM_ADMIN', 'PLATFORM_SUPER_ADMIN'];

// ============================================================================
// Dashboard & Analytics
// ============================================================================

router.get(
  '/dashboard/overview',
  authenticate,
  requirePlatformRole(...PLATFORM_STAFF),
  requirePermission('platform:read_metrics'),
  adminController.getDashboardOverview
);

router.get(
  '/dashboard/activity',
  authenticate,
  requirePlatformRole(...PLATFORM_STAFF),
  requirePermission('platform:read_metrics'),
  adminController.getDashboardActivity
);

router.get(
  '/dashboard/module-statistics',
  authenticate,
  requirePlatformRole(...PLATFORM_STAFF),
  requirePermission('platform:read_metrics'),
  adminController.getDashboardModuleStatistics
);

// ============================================================================
// Roles & Permission Explorer
// ============================================================================

router.get('/permissions/matrix', authenticate, adminController.getPermissionMatrix);

router.get(
  '/roles',
  authenticate,
  requireRole(...PLATFORM_STAFF, 'INSTITUTION_ADMIN'),
  adminController.listRoles
);

router.get(
  '/roles/:roleId',
  authenticate,
  requireRole(...PLATFORM_STAFF, 'INSTITUTION_ADMIN'),
  adminController.getRoleDetail
);

router.get(
  '/permissions',
  authenticate,
  requireRole(...PLATFORM_STAFF, 'INSTITUTION_ADMIN'),
  adminController.listPermissions
);

router.get(
  '/permissions/usage',
  authenticate,
  requireRole(...PLATFORM_STAFF, 'INSTITUTION_ADMIN'),
  adminController.getPermissionUsage
);

// ============================================================================
// Users & Role Assignment
// ============================================================================

router.get(
  '/users',
  authenticate,
  requirePlatformRole(...PLATFORM_STAFF),
  requirePermission('users:read'),
  adminController.listUsers
);

router.post(
  '/users',
  authenticate,
  adminMutationLimiter,
  requirePlatformRole(...PLATFORM_ADMINS),
  requirePermission('users:create'),
  adminController.createUser
);

router.delete(
  '/users/:userId',
  authenticate,
  adminMutationLimiter,
  validateObjectId('userId'),
  requirePlatformRole('PLATFORM_SUPER_ADMIN'),
  requirePermission('users:delete'),
  adminController.deleteUser
);

router.get(
  '/users/:userId',
  authenticate,
  validateObjectId('userId'),
  requirePlatformRole(...PLATFORM_STAFF),
  requirePermission('users:read'),
  adminController.getUserDetail
);

router.get(
  '/users/:userId/permissions',
  authenticate,
  validateObjectId('userId'),
  requirePlatformRole('PLATFORM_SUPER_ADMIN'),
  requirePermission('users:manage_permissions'),
  adminController.getUserPermissions
);

router.put(
  '/users/:userId/permissions',
  authenticate,
  adminMutationLimiter,
  validateObjectId('userId'),
  requirePlatformRole('PLATFORM_SUPER_ADMIN'),
  requirePermission('users:manage_permissions'),
  adminController.updateUserPermissions
);

router.patch(
  '/users/:userId',
  authenticate,
  adminMutationLimiter,
  validateObjectId('userId'),
  requirePlatformRole(...PLATFORM_ADMINS),
  requirePermission('users:update'),
  adminController.updateUserProfile
);

router.patch(
  '/users/:userId/role',
  authenticate,
  adminMutationLimiter,
  validateObjectId('userId'),
  requirePlatformRole(...PLATFORM_ADMINS),
  requirePermission('users:manage_roles'),
  adminController.updateUserPlatformRole
);

router.post(
  '/users/:userId/platform-role',
  authenticate,
  adminMutationLimiter,
  validateObjectId('userId'),
  requirePlatformRole(...PLATFORM_ADMINS),
  requirePermission('users:manage_roles'),
  adminController.updateUserPlatformRole
);

router.patch(
  '/users/:userId/status',
  authenticate,
  adminMutationLimiter,
  validateObjectId('userId'),
  requirePlatformRole(...PLATFORM_ADMINS),
  requirePermission('users:update'),
  adminController.updateUserAccountStatus
);

router.post(
  '/users/:userId/suspend',
  authenticate,
  adminMutationLimiter,
  validateObjectId('userId'),
  requirePlatformRole(...PLATFORM_ADMINS),
  requirePermission('users:suspend'),
  adminController.suspendUser
);

router.post(
  '/users/:userId/activate',
  authenticate,
  adminMutationLimiter,
  validateObjectId('userId'),
  requirePlatformRole(...PLATFORM_ADMINS),
  requirePermission('users:activate'),
  adminController.activateUser
);

router.post(
  '/users/:userId/revoke-sessions',
  authenticate,
  adminMutationLimiter,
  validateObjectId('userId'),
  requirePlatformRole(...PLATFORM_ADMINS),
  requirePermission('users:revoke_sessions'),
  adminController.revokeAllUserSessions
);

router.post(
  '/users/:userId/institution-role',
  authenticate,
  adminMutationLimiter,
  validateObjectId('userId'),
  requireRole(...PLATFORM_ADMINS, 'INSTITUTION_ADMIN'),
  adminController.assignUserInstitutionRole
);

router.delete(
  '/users/:userId/institution-role',
  authenticate,
  adminMutationLimiter,
  validateObjectId('userId'),
  requireRole(...PLATFORM_ADMINS, 'INSTITUTION_ADMIN'),
  adminController.removeUserInstitutionRole
);

// ============================================================================
// Institutions, Memberships & Document Verification
// ============================================================================

router.get(
  '/institutions',
  authenticate,
  requirePlatformRole(...PLATFORM_STAFF),
  requirePermission('institutions:read'),
  adminController.listInstitutions
);

router.get(
  '/organization-applications',
  authenticate,
  requirePlatformRole(...PLATFORM_STAFF),
  requirePermission('institutions:read'),
  adminController.listOrganizationApplications
);

router.get(
  '/organization-applications/:applicationId',
  authenticate,
  validateObjectId('applicationId'),
  requirePlatformRole(...PLATFORM_STAFF),
  requirePermission('institutions:read'),
  adminController.getOrganizationApplicationDetail
);

router.patch(
  '/organization-applications/:applicationId/review',
  authenticate,
  adminMutationLimiter,
  validateObjectId('applicationId'),
  requirePlatformRole(...PLATFORM_ADMINS),
  requirePermission('institutions:review_applications'),
  adminController.reviewOrganizationApplication
);

router.post(
  '/organization-applications/:applicationId/approve',
  authenticate,
  adminMutationLimiter,
  validateObjectId('applicationId'),
  requirePlatformRole(...PLATFORM_ADMINS),
  requirePermission('institutions:approve'),
  adminController.approveOrganizationApplication
);

router.post(
  '/organization-applications/:applicationId/reject',
  authenticate,
  adminMutationLimiter,
  validateObjectId('applicationId'),
  requirePlatformRole(...PLATFORM_ADMINS),
  requirePermission('institutions:review_applications'),
  adminController.rejectOrganizationApplication
);

router.post(
  '/organization-applications/:applicationId/request-info',
  authenticate,
  adminMutationLimiter,
  validateObjectId('applicationId'),
  requirePlatformRole(...PLATFORM_ADMINS),
  requirePermission('institutions:review_applications'),
  adminController.requestOrgApplicationInfo
);

router.post(
  '/institutions',
  authenticate,
  adminMutationLimiter,
  requirePlatformRole(...PLATFORM_ADMINS),
  requirePermission('institutions:create'),
  adminController.createInstitution
);

router.get(
  '/institutions/:institutionId',
  authenticate,
  validateObjectId('institutionId'),
  requireRole(...PLATFORM_STAFF, 'INSTITUTION_ADMIN', { requireExplicitScope: true }),
  adminController.getInstitutionDetail
);

router.patch(
  '/institutions/:institutionId',
  authenticate,
  adminMutationLimiter,
  validateObjectId('institutionId'),
  requireInstitutionRole('INSTITUTION_ADMIN'),
  requirePermission('institutions:update'),
  adminController.updateInstitution
);

router.post(
  '/institutions/:institutionId/approve',
  authenticate,
  adminMutationLimiter,
  validateObjectId('institutionId'),
  requirePlatformRole(...PLATFORM_ADMINS),
  requirePermission('institutions:approve'),
  adminController.approveInstitution
);

router.post(
  '/institutions/:institutionId/suspend',
  authenticate,
  adminMutationLimiter,
  validateObjectId('institutionId'),
  requirePlatformRole(...PLATFORM_ADMINS),
  requirePermission('institutions:suspend'),
  adminController.suspendInstitution
);

router.post(
  '/institutions/:institutionId/activate',
  authenticate,
  adminMutationLimiter,
  validateObjectId('institutionId'),
  requirePlatformRole(...PLATFORM_ADMINS),
  requirePermission('institutions:suspend'),
  adminController.activateInstitution
);

router.post(
  '/institutions/:institutionId/reactivate',
  authenticate,
  adminMutationLimiter,
  validateObjectId('institutionId'),
  requirePlatformRole(...PLATFORM_ADMINS),
  requirePermission('institutions:suspend'),
  adminController.activateInstitution
);

router.delete(
  '/institutions/:institutionId',
  authenticate,
  adminMutationLimiter,
  validateObjectId('institutionId'),
  requirePlatformRole(...PLATFORM_ADMINS),
  requirePermission('institutions:delete'),
  adminController.deleteInstitution
);

router.get(
  '/institutions/:institutionId/members',
  authenticate,
  validateObjectId('institutionId'),
  requireInstitutionRole('INSTITUTION_ADMIN'),
  adminController.listInstitutionMembers
);

router.post(
  '/institutions/:institutionId/members',
  authenticate,
  adminMutationLimiter,
  validateObjectId('institutionId'),
  requireInstitutionRole('INSTITUTION_ADMIN'),
  requirePermission('institutions:manage_members'),
  adminController.addInstitutionMember
);

router.patch(
  '/institutions/:institutionId/members/:membershipId',
  authenticate,
  adminMutationLimiter,
  validateObjectId('institutionId', 'membershipId'),
  requireInstitutionRole('INSTITUTION_ADMIN'),
  requirePermission('institutions:manage_members'),
  adminController.updateInstitutionMember
);

router.patch(
  '/institutions/:institutionId/memberships/:membershipId/role',
  authenticate,
  adminMutationLimiter,
  validateObjectId('institutionId', 'membershipId'),
  requireInstitutionRole('INSTITUTION_ADMIN'),
  adminController.updateInstitutionMemberRole
);

router.delete(
  '/institutions/:institutionId/members/:membershipId',
  authenticate,
  adminMutationLimiter,
  validateObjectId('institutionId', 'membershipId'),
  requireInstitutionRole('INSTITUTION_ADMIN'),
  requirePermission('institutions:manage_members'),
  adminController.removeInstitutionMember
);

router.post(
  '/institutions/:institutionId/members/:membershipId/resend-invite',
  authenticate,
  adminMutationLimiter,
  validateObjectId('institutionId', 'membershipId'),
  requireInstitutionRole('INSTITUTION_ADMIN'),
  requirePermission('institutions:manage_members'),
  adminController.resendInstitutionInvitation
);

router.post(
  '/institutions/:institutionId/members/:membershipId/revoke-invite',
  authenticate,
  adminMutationLimiter,
  validateObjectId('institutionId', 'membershipId'),
  requireInstitutionRole('INSTITUTION_ADMIN'),
  requirePermission('institutions:manage_members'),
  adminController.revokeInstitutionInvitation
);

router.get(
  '/institutions/:institutionId/departments',
  authenticate,
  validateObjectId('institutionId'),
  requireRole(
    ...PLATFORM_STAFF,
    'INSTITUTION_ADMIN',
    'INSTITUTION_TEACHER',
    'INSTITUTION_MODERATOR',
    'PLACEMENT_HEAD',
    { requireExplicitScope: true }
  ),
  adminController.listInstitutionDepartments
);

router.post(
  '/institutions/:institutionId/departments',
  authenticate,
  adminMutationLimiter,
  validateObjectId('institutionId'),
  requireInstitutionRole('INSTITUTION_ADMIN'),
  requirePermission('institutions:update'),
  adminController.createInstitutionDepartment
);

router.patch(
  '/institutions/:institutionId/departments/:departmentId',
  authenticate,
  adminMutationLimiter,
  validateObjectId('institutionId', 'departmentId'),
  requireInstitutionRole('INSTITUTION_ADMIN'),
  requirePermission('institutions:update'),
  adminController.updateInstitutionDepartment
);

router.delete(
  '/institutions/:institutionId/departments/:departmentId',
  authenticate,
  adminMutationLimiter,
  validateObjectId('institutionId', 'departmentId'),
  requireInstitutionRole('INSTITUTION_ADMIN'),
  requirePermission('institutions:update'),
  adminController.archiveInstitutionDepartment
);

router.get(
  '/institutions/:institutionId/audit-logs',
  authenticate,
  validateObjectId('institutionId'),
  requireInstitutionRole('INSTITUTION_ADMIN'),
  adminController.getInstitutionAuditLogs
);

router.get(
  '/memberships',
  authenticate,
  requirePlatformRole(...PLATFORM_STAFF),
  requirePermission('users:read'),
  adminController.listAllMemberships
);

router.get(
  '/documents',
  authenticate,
  requireRole(...PLATFORM_STAFF, 'INSTITUTION_ADMIN', 'INSTITUTION_MODERATOR'),
  adminController.listDocuments
);

router.patch(
  '/documents/:documentId/verify',
  authenticate,
  adminMutationLimiter,
  validateObjectId('documentId'),
  requireRole(...PLATFORM_ADMINS, 'INSTITUTION_ADMIN', 'INSTITUTION_MODERATOR'),
  adminController.reviewDocument
);

// ============================================================================
// Module Administration (Learning, Assessments, Coding)
// ============================================================================

router.get(
  '/learning/overview',
  authenticate,
  requirePlatformRole(...PLATFORM_STAFF),
  requirePermission('learning:read'),
  adminController.getLearningOverview
);

router.patch(
  '/learning/courses/:courseId/status',
  authenticate,
  adminMutationLimiter,
  validateObjectId('courseId'),
  requirePlatformRole(...PLATFORM_ADMINS),
  requirePermission('learning:update_course'),
  adminController.updateCourseStatus
);

router.delete(
  '/learning/courses/:courseId',
  authenticate,
  adminMutationLimiter,
  validateObjectId('courseId'),
  requirePlatformRole('PLATFORM_SUPER_ADMIN'),
  requirePermission('learning:delete_course'),
  adminController.deleteCourse
);

router.get(
  '/assessments/overview',
  authenticate,
  requirePlatformRole(...PLATFORM_STAFF),
  requirePermission('assessments:read'),
  adminController.getAssessmentsOverview
);

router.patch(
  '/assessments/exams/:examId/status',
  authenticate,
  adminMutationLimiter,
  validateObjectId('examId'),
  requirePlatformRole(...PLATFORM_ADMINS),
  requirePermission('assessments:update'),
  adminController.updateExamStatus
);

router.delete(
  '/assessments/exams/:examId',
  authenticate,
  adminMutationLimiter,
  validateObjectId('examId'),
  requirePlatformRole('PLATFORM_SUPER_ADMIN'),
  requirePermission('assessments:delete'),
  adminController.deleteExam
);

router.get(
  '/coding/overview',
  authenticate,
  requirePlatformRole(...PLATFORM_STAFF),
  requirePermission('coding:read'),
  adminController.getCodingOverview
);

router.patch(
  '/coding/problems/:problemId/status',
  authenticate,
  adminMutationLimiter,
  validateObjectId('problemId'),
  requirePlatformRole(...PLATFORM_ADMINS),
  requirePermission('coding:update_problem'),
  adminController.updateCodingProblemStatus
);

router.delete(
  '/coding/problems/:problemId',
  authenticate,
  adminMutationLimiter,
  validateObjectId('problemId'),
  requirePlatformRole('PLATFORM_SUPER_ADMIN'),
  requirePermission('coding:update_problem'),
  adminController.deleteCodingProblem
);

// ============================================================================
// Security Events, Sessions & Audit Logs (Append-Only)
// ============================================================================

router.get(
  '/security/events',
  authenticate,
  requirePlatformRole(...PLATFORM_STAFF),
  requirePermission('security:view_events'),
  adminController.listSecurityEvents
);

router.get(
  '/sessions',
  authenticate,
  requirePlatformRole(...PLATFORM_STAFF),
  requirePermission('users:view_sessions'),
  adminController.listSessions
);

router.get(
  '/users/:userId/sessions',
  authenticate,
  validateObjectId('userId'),
  requirePlatformRole(...PLATFORM_STAFF),
  requirePermission('users:view_sessions'),
  adminController.listUserSessions
);

router.post(
  '/users/:userId/sessions/:sessionId/revoke',
  authenticate,
  adminMutationLimiter,
  validateObjectId('userId', 'sessionId'),
  requirePlatformRole(...PLATFORM_ADMINS),
  requirePermission('security:revoke_sessions'),
  adminController.revokeUserSession
);

router.get(
  '/audit-logs',
  authenticate,
  requirePlatformRole(...PLATFORM_STAFF),
  requirePermission('platform:view_audit_logs'),
  adminController.getAuditLogs
);

router.get(
  '/audit-logs/:auditId',
  authenticate,
  validateObjectId('auditId'),
  requirePlatformRole(...PLATFORM_STAFF),
  requirePermission('platform:view_audit_logs'),
  adminController.getAuditLogDetail
);

// ============================================================================
// Integrations & Platform Settings
// ============================================================================

router.get(
  '/integrations',
  authenticate,
  requirePlatformRole(...PLATFORM_STAFF),
  requirePermission('integrations:read'),
  adminController.getIntegrationsStatus
);

router.get(
  '/settings',
  authenticate,
  requirePlatformRole(...PLATFORM_ADMINS),
  requirePermission('platform:manage_settings'),
  adminController.getPlatformSettings
);

router.patch(
  '/settings',
  authenticate,
  adminMutationLimiter,
  requirePlatformRole('PLATFORM_SUPER_ADMIN'),
  requirePermission('platform:manage_settings'),
  adminController.updatePlatformSettings
);

// ============================================================================
// Super Admin Global Data Management
// ============================================================================

router.get(
  '/data/summary',
  authenticate,
  requirePlatformRole('PLATFORM_SUPER_ADMIN'),
  requirePermission('platform:global_data_read'),
  adminController.getGlobalDataSummary
);

router.get(
  '/data/:domain',
  authenticate,
  requirePlatformRole('PLATFORM_SUPER_ADMIN'),
  requirePermission('platform:global_data_read'),
  adminController.listGlobalDomainRecords
);

router.patch(
  '/data/:domain/:recordId/status',
  authenticate,
  adminMutationLimiter,
  validateObjectId('recordId'),
  requirePlatformRole('PLATFORM_SUPER_ADMIN'),
  requirePermission('platform:global_data_manage'),
  adminController.updateGlobalDomainRecordStatus
);

router.delete(
  '/data/:domain/:recordId',
  authenticate,
  adminMutationLimiter,
  validateObjectId('recordId'),
  requirePlatformRole('PLATFORM_SUPER_ADMIN'),
  requirePermission('platform:global_data_manage'),
  adminController.softDeleteGlobalDomainRecord
);

module.exports = router;
