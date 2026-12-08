/**
 * Central Platform Administration Controller
 *
 * Exposes platform-wide dashboard analytics, user & role governance,
 * institution/membership/document administration, module oversight,
 * security & session management, audit trail, integrations, and settings.
 */

const identityFacade = require('../../identity');
const auditService = require('../auditService');
const adminDashboardService = require('../services/adminDashboardService');
const adminUserService = require('../services/adminUserService');
const adminRoleService = require('../services/adminRoleService');
const adminInstitutionService = require('../services/adminInstitutionService');
const adminModuleService = require('../services/adminModuleService');
const adminSecurityService = require('../services/adminSecurityService');
const adminSettingsService = require('../services/adminSettingsService');
const adminGlobalDataService = require('../services/adminGlobalDataService');
const membershipService = require('../../identity/services/membershipService');
const departmentService = require('../../identity/services/departmentService');
const {
  PLATFORM_ROLES,
  INSTITUTION_ROLES,
  ACCOUNT_TYPES,
  isPlatformAdminRole,
  isSuperAdminRole
} = require('../roles');
const {
  PERMISSIONS,
  ROLE_PERMISSIONS,
  PERMISSION_CATALOG,
  ROLE_CATALOG
} = require('../permissions');
const User = require('../../identity/models/User');

const getClientIp = (req) => req.ip || req.connection?.remoteAddress || '';

// ============================================================================
// Dashboard & Analytics
// ============================================================================

const getDashboardOverview = async (req, res, next) => {
  try {
    const data = await adminDashboardService.getDashboardOverview({
      days: req.query.days
    });
    return res.status(200).json({ success: true, data });
  } catch (error) {
    return next(error);
  }
};

const getDashboardActivity = async (req, res, next) => {
  try {
    const data = await adminDashboardService.getDashboardActivity({
      days: req.query.days
    });
    return res.status(200).json({ success: true, data });
  } catch (error) {
    return next(error);
  }
};

const getDashboardModuleStatistics = async (req, res, next) => {
  try {
    const data = await adminDashboardService.getModuleStatistics();
    return res.status(200).json({ success: true, data });
  } catch (error) {
    return next(error);
  }
};

// ============================================================================
// Roles & Permissions Governance
// ============================================================================

const getPermissionMatrix = (req, res) => {
  return res.status(200).json({
    success: true,
    data: {
      platformRoles: PLATFORM_ROLES,
      institutionRoles: INSTITUTION_ROLES,
      accountTypes: ACCOUNT_TYPES,
      permissions: PERMISSIONS,
      rolePermissions: ROLE_PERMISSIONS,
      permissionCatalog: PERMISSION_CATALOG,
      roleCatalog: ROLE_CATALOG
    }
  });
};

const listRoles = async (req, res, next) => {
  try {
    const roles = await adminRoleService.listRoles();
    return res.status(200).json({ success: true, data: { roles } });
  } catch (error) {
    return next(error);
  }
};

const getRoleDetail = async (req, res, next) => {
  try {
    const role = await adminRoleService.getRoleDetail(req.params.roleId);
    return res.status(200).json({ success: true, data: { role } });
  } catch (error) {
    return next(error);
  }
};

const listPermissions = (req, res, next) => {
  try {
    const data = adminRoleService.listPermissions(req.query);
    return res.status(200).json({ success: true, data });
  } catch (error) {
    return next(error);
  }
};

const getPermissionUsage = (req, res, next) => {
  try {
    const data = adminRoleService.getPermissionUsage();
    return res.status(200).json({ success: true, data });
  } catch (error) {
    return next(error);
  }
};

// ============================================================================
// Users & Account Operations
// ============================================================================

const listUsers = async (req, res, next) => {
  try {
    const data = await adminUserService.listUsers(req.query);
    return res.status(200).json({ success: true, data });
  } catch (error) {
    return next(error);
  }
};

const createUser = async (req, res, next) => {
  try {
    const user = await adminUserService.createUser({
      payload: req.body,
      actor: req.user,
      ipAddress: getClientIp(req)
    });
    return res.status(201).json({
      success: true,
      message: 'User created successfully',
      data: { user }
    });
  } catch (error) {
    return next(error);
  }
};

const deleteUser = async (req, res, next) => {
  try {
    if (req.body?.confirm !== true) {
      return res.status(400).json({
        success: false,
        message: 'Explicit confirmation (confirm: true) is required to delete a user'
      });
    }
    const result = await adminUserService.deleteUser({
      targetUserId: req.params.userId,
      reason: req.body?.reason,
      hardDelete: Boolean(req.body?.hardDelete),
      actor: req.user,
      ipAddress: getClientIp(req)
    });
    return res.status(200).json({
      success: true,
      message:
        result.deletionMode === 'hard'
          ? 'User account permanently deleted'
          : 'User account soft-deleted (deactivated) while preserving historical records',
      data: result
    });
  } catch (error) {
    return next(error);
  }
};

const getUserDetail = async (req, res, next) => {
  try {
    const data = await adminUserService.getUserDetail(req.params.userId);
    return res.status(200).json({ success: true, data });
  } catch (error) {
    return next(error);
  }
};

const getUserPermissions = async (req, res, next) => {
  try {
    const data = await adminUserService.getUserPermissions(req.params.userId);
    return res.status(200).json({ success: true, data });
  } catch (error) {
    return next(error);
  }
};

const updateUserPermissions = async (req, res, next) => {
  try {
    const data = await adminUserService.updateUserPermissions({
      targetUserId: req.params.userId,
      permissionMode: req.body?.permissionMode || null,
      grantedPermissions: req.body?.grantedPermissions || [],
      revokedPermissions: req.body?.revokedPermissions || [],
      reason: req.body?.reason || '',
      actor: req.user,
      ipAddress: getClientIp(req)
    });
    return res.status(200).json({
      success: true,
      message: 'User granular permissions updated successfully',
      data
    });
  } catch (error) {
    return next(error);
  }
};

const updateUserProfile = async (req, res, next) => {
  try {
    const user = await adminUserService.updateUserProfile({
      targetUserId: req.params.userId,
      updates: req.body,
      actor: req.user,
      ipAddress: getClientIp(req)
    });
    return res.status(200).json({
      success: true,
      message: 'User profile updated successfully',
      data: { user }
    });
  } catch (error) {
    return next(error);
  }
};

const updateUserPlatformRole = async (req, res, next) => {
  try {
    if (req.body?.confirm !== true) {
      return res.status(400).json({
        success: false,
        message: 'Explicit confirmation (confirm: true) is required for role changes'
      });
    }

    const updated = await identityFacade.setUserPlatformRole({
      targetUserId: req.params.userId,
      newPlatformRole: req.body.platformRole,
      actor: req.user,
      reason: req.body.reason || '',
      ipAddress: getClientIp(req)
    });

    return res.status(200).json({
      success: true,
      message: 'User platform role updated successfully',
      data: { user: updated }
    });
  } catch (error) {
    return next(error);
  }
};

const updateUserAccountStatus = async (req, res, next) => {
  try {
    if (String(req.user._id) === String(req.params.userId)) {
      return res.status(403).json({
        success: false,
        message: 'Forbidden: users cannot suspend or modify their own account status'
      });
    }

    const target = await User.findById(req.params.userId);
    if (!target) {
      return res.status(404).json({
        success: false,
        message: 'User not found'
      });
    }

    if (isPlatformAdminRole(target.platformRole) && !isSuperAdminRole(req.user.platformRole)) {
      return res.status(403).json({
        success: false,
        message: 'Forbidden: only PLATFORM_SUPER_ADMIN may modify an administrator account status'
      });
    }

    const { status, reason = '' } = req.body || {};
    if (!['ACTIVE', 'SUSPENDED', 'DEACTIVATED'].includes(status)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid status. Must be ACTIVE, SUSPENDED, or DEACTIVATED'
      });
    }

    const updated = await identityFacade.setUserStatus(req.params.userId, status, {
      actorId: req.user._id,
      ipAddress: getClientIp(req),
      reason
    });

    return res.status(200).json({
      success: true,
      message: 'User account status updated successfully',
      data: { user: updated }
    });
  } catch (error) {
    return next(error);
  }
};

const suspendUser = async (req, res, next) => {
  try {
    if (req.body?.confirm !== true) {
      return res.status(400).json({
        success: false,
        message: 'Explicit confirmation (confirm: true) is required to suspend an account'
      });
    }
    const updated = await adminUserService.suspendUser({
      targetUserId: req.params.userId,
      reason: req.body?.reason,
      actor: req.user,
      ipAddress: getClientIp(req)
    });
    return res.status(200).json({
      success: true,
      message: 'User account suspended and active sessions invalidated',
      data: { user: updated }
    });
  } catch (error) {
    return next(error);
  }
};

const activateUser = async (req, res, next) => {
  try {
    const updated = await adminUserService.activateUser({
      targetUserId: req.params.userId,
      reason: req.body?.reason || '',
      actor: req.user,
      ipAddress: getClientIp(req)
    });
    return res.status(200).json({
      success: true,
      message: 'User account reactivated successfully',
      data: { user: updated }
    });
  } catch (error) {
    return next(error);
  }
};

const revokeAllUserSessions = async (req, res, next) => {
  try {
    const result = await adminUserService.revokeAllUserSessions({
      targetUserId: req.params.userId,
      reason: req.body?.reason || '',
      actor: req.user,
      ipAddress: getClientIp(req)
    });
    return res.status(200).json({
      success: true,
      message: 'All user sessions revoked successfully',
      data: result
    });
  } catch (error) {
    return next(error);
  }
};

const assignUserInstitutionRole = async (req, res, next) => {
  try {
    const membership = await adminUserService.assignInstitutionRoleToUser({
      targetUserId: req.params.userId,
      institutionId: req.body?.institutionId,
      role: req.body?.role,
      status: req.body?.status || 'ACTIVE',
      reason: req.body?.reason || '',
      actor: req.user,
      ipAddress: getClientIp(req)
    });
    return res.status(200).json({
      success: true,
      message: 'Institution role assigned successfully',
      data: { membership }
    });
  } catch (error) {
    return next(error);
  }
};

const removeUserInstitutionRole = async (req, res, next) => {
  try {
    const institutionId = req.body?.institutionId || req.query?.institutionId;
    const membership = await adminUserService.removeInstitutionRoleFromUser({
      targetUserId: req.params.userId,
      institutionId,
      reason: req.body?.reason || '',
      actor: req.user,
      ipAddress: getClientIp(req)
    });
    return res.status(200).json({
      success: true,
      message: 'Institution membership removed successfully',
      data: { membership }
    });
  } catch (error) {
    return next(error);
  }
};

// ============================================================================
// Institutions, Memberships & Documents
// ============================================================================

const listInstitutions = async (req, res, next) => {
  try {
    const data = await adminInstitutionService.listInstitutions(req.query);
    return res.status(200).json({ success: true, data });
  } catch (error) {
    return next(error);
  }
};

const createInstitution = async (req, res, next) => {
  try {
    const institution = await adminInstitutionService.createInstitution({
      payload: req.body,
      actor: req.user,
      ipAddress: getClientIp(req)
    });
    return res.status(201).json({
      success: true,
      message: 'Institution created successfully',
      data: { institution }
    });
  } catch (error) {
    return next(error);
  }
};

const getInstitutionDetail = async (req, res, next) => {
  try {
    const data = await adminInstitutionService.getInstitutionDetail(req.params.institutionId);
    return res.status(200).json({ success: true, data });
  } catch (error) {
    return next(error);
  }
};

const updateInstitution = async (req, res, next) => {
  try {
    const institution = await adminInstitutionService.updateInstitution({
      institutionId: req.params.institutionId,
      updates: req.body,
      actor: req.user,
      ipAddress: getClientIp(req)
    });
    return res.status(200).json({
      success: true,
      message: 'Institution updated successfully',
      data: { institution }
    });
  } catch (error) {
    return next(error);
  }
};

const approveInstitution = async (req, res, next) => {
  try {
    const institution = await adminInstitutionService.approveInstitution({
      institutionId: req.params.institutionId,
      reason: req.body?.reason || '',
      actor: req.user,
      ipAddress: getClientIp(req)
    });
    return res.status(200).json({
      success: true,
      message: 'Institution approved successfully',
      data: { institution }
    });
  } catch (error) {
    return next(error);
  }
};

const suspendInstitution = async (req, res, next) => {
  try {
    if (req.body?.confirm !== true) {
      return res.status(400).json({
        success: false,
        message: 'Explicit confirmation (confirm: true) is required to suspend an institution'
      });
    }
    const institution = await adminInstitutionService.suspendInstitution({
      institutionId: req.params.institutionId,
      reason: req.body?.reason,
      actor: req.user,
      ipAddress: getClientIp(req)
    });
    return res.status(200).json({
      success: true,
      message: 'Institution suspended successfully',
      data: { institution }
    });
  } catch (error) {
    return next(error);
  }
};

const activateInstitution = async (req, res, next) => {
  try {
    if (req.body?.confirm === false) {
      return res.status(400).json({
        success: false,
        message: 'Explicit confirmation is required to reactivate an institution'
      });
    }
    const institution = await adminInstitutionService.reactivateInstitution({
      institutionId: req.params.institutionId,
      reason: req.body?.reason || '',
      actor: req.user,
      ipAddress: getClientIp(req)
    });
    return res.status(200).json({
      success: true,
      message: 'Institution reactivated successfully',
      data: { institution }
    });
  } catch (error) {
    return next(error);
  }
};

const deleteInstitution = async (req, res, next) => {
  try {
    if (req.body?.confirm !== true) {
      return res.status(400).json({
        success: false,
        message: 'Explicit confirmation (confirm: true) is required to permanently delete an institution'
      });
    }
    const result = await adminInstitutionService.permanentlyDeleteInstitution({
      institutionId: req.params.institutionId,
      reason: req.body?.reason,
      confirmInstitutionName: req.body?.confirmInstitutionName,
      actor: req.user,
      ipAddress: getClientIp(req)
    });
    return res.status(200).json({
      success: true,
      message: 'Institution permanently deleted',
      data: result
    });
  } catch (error) {
    return next(error);
  }
};

const listInstitutionMembers = async (req, res, next) => {
  try {
    const data = await adminInstitutionService.listInstitutionMembers(
      req.params.institutionId,
      req.query
    );
    return res.status(200).json({ success: true, data });
  } catch (error) {
    return next(error);
  }
};

const addInstitutionMember = async (req, res, next) => {
  try {
    const membership = await adminInstitutionService.addInstitutionMember({
      institutionId: req.params.institutionId,
      email: req.body?.email,
      role: req.body?.role || 'STUDENT',
      status: req.body?.status || 'INVITED',
      departmentId: req.body?.departmentId || null,
      batch: req.body?.batch || '',
      actor: req.user,
      ipAddress: getClientIp(req)
    });
    return res.status(201).json({
      success: true,
      message: 'Institution member added successfully',
      data: { membership }
    });
  } catch (error) {
    return next(error);
  }
};

const updateInstitutionMember = async (req, res, next) => {
  try {
    const membership = await adminInstitutionService.updateInstitutionMember({
      institutionId: req.params.institutionId,
      membershipId: req.params.membershipId,
      role: req.body?.role,
      status: req.body?.status,
      departmentId: req.body?.departmentId,
      batch: req.body?.batch,
      confirm: req.body?.confirm,
      reason: req.body?.reason || '',
      actor: req.user,
      ipAddress: getClientIp(req)
    });
    return res.status(200).json({
      success: true,
      message: 'Institution member updated successfully',
      data: { membership }
    });
  } catch (error) {
    return next(error);
  }
};

const resendInstitutionInvitation = async (req, res, next) => {
  try {
    const result = await membershipService.resendInvitation({
      institutionId: req.params.institutionId,
      membershipId: req.params.membershipId,
      actorId: req.user._id,
      ipAddress: getClientIp(req)
    });
    return res.status(200).json({
      success: true,
      message: 'Invitation resent successfully',
      data: result
    });
  } catch (error) {
    return next(error);
  }
};

const revokeInstitutionInvitation = async (req, res, next) => {
  try {
    const membership = await membershipService.revokeInvitation({
      institutionId: req.params.institutionId,
      membershipId: req.params.membershipId,
      reason: req.body?.reason || '',
      actorId: req.user._id,
      ipAddress: getClientIp(req)
    });
    return res.status(200).json({
      success: true,
      message: 'Invitation revoked',
      data: { membership }
    });
  } catch (error) {
    return next(error);
  }
};

const listInstitutionDepartments = async (req, res, next) => {
  try {
    const departments = await departmentService.listDepartments({
      institutionId: req.params.institutionId,
      status: req.query?.status || '',
      q: req.query?.q || '',
      includeArchived: req.query?.includeArchived === 'true'
    });
    return res.status(200).json({ success: true, data: { departments } });
  } catch (error) {
    return next(error);
  }
};

const createInstitutionDepartment = async (req, res, next) => {
  try {
    const department = await departmentService.createDepartment({
      institutionId: req.params.institutionId,
      name: req.body?.name,
      code: req.body?.code,
      description: req.body?.description,
      headUserId: req.body?.headUserId || null,
      actor: req.user,
      ipAddress: getClientIp(req)
    });
    return res.status(201).json({
      success: true,
      message: 'Department created successfully',
      data: { department }
    });
  } catch (error) {
    return next(error);
  }
};

const updateInstitutionDepartment = async (req, res, next) => {
  try {
    const department = await departmentService.updateDepartment({
      institutionId: req.params.institutionId,
      departmentId: req.params.departmentId,
      name: req.body?.name,
      code: req.body?.code,
      description: req.body?.description,
      headUserId: req.body?.headUserId,
      status: req.body?.status,
      actor: req.user,
      ipAddress: getClientIp(req)
    });
    return res.status(200).json({
      success: true,
      message: 'Department updated successfully',
      data: { department }
    });
  } catch (error) {
    return next(error);
  }
};

const archiveInstitutionDepartment = async (req, res, next) => {
  try {
    const result = await departmentService.archiveDepartment({
      institutionId: req.params.institutionId,
      departmentId: req.params.departmentId,
      hardDelete: req.query?.hardDelete === 'true' || req.body?.hardDelete === true,
      actor: req.user,
      ipAddress: getClientIp(req)
    });
    return res.status(200).json({
      success: true,
      message:
        result.deletionMode === 'deleted'
          ? 'Department permanently deleted'
          : 'Department archived',
      data: result
    });
  } catch (error) {
    return next(error);
  }
};

const updateInstitutionMemberRole = async (req, res, next) => {
  try {
    if (req.body?.confirm !== true) {
      return res.status(400).json({
        success: false,
        message: 'Explicit confirmation (confirm: true) is required for role changes'
      });
    }
    const membership = await adminInstitutionService.updateInstitutionMember({
      institutionId: req.params.institutionId,
      membershipId: req.params.membershipId,
      role: req.body?.role,
      confirm: true,
      reason: req.body?.reason || '',
      actor: req.user,
      ipAddress: getClientIp(req)
    });
    return res.status(200).json({
      success: true,
      message: 'Institution member role updated successfully',
      data: { membership }
    });
  } catch (error) {
    return next(error);
  }
};

const removeInstitutionMember = async (req, res, next) => {
  try {
    const membership = await adminInstitutionService.removeInstitutionMember({
      institutionId: req.params.institutionId,
      membershipId: req.params.membershipId,
      reason: req.body?.reason || '',
      actor: req.user,
      ipAddress: getClientIp(req)
    });
    return res.status(200).json({
      success: true,
      message: 'Institution membership removed successfully',
      data: { membership }
    });
  } catch (error) {
    return next(error);
  }
};

const getInstitutionAuditLogs = async (req, res, next) => {
  try {
    const data = await auditService.queryAuditLogs({
      ...req.query,
      institutionId: req.params.institutionId
    });
    return res.status(200).json({ success: true, data });
  } catch (error) {
    return next(error);
  }
};

const listOrganizationApplications = async (req, res, next) => {
  try {
    const data = await adminInstitutionService.listOrganizationApplications(req.query);
    return res.status(200).json({ success: true, data });
  } catch (error) {
    return next(error);
  }
};

const getOrganizationApplicationDetail = async (req, res, next) => {
  try {
    const application = await adminInstitutionService.getOrganizationApplicationDetail(req.params.applicationId);
    return res.status(200).json({ success: true, data: { application } });
  } catch (error) {
    return next(error);
  }
};

const reviewOrganizationApplication = async (req, res, next) => {
  try {
    const application = await adminInstitutionService.reviewOrganizationApplication({
      applicationId: req.params.applicationId,
      status: req.body?.status || null,
      internalNote: req.body?.internalNote || req.body?.notes || '',
      additionalInfoRequestNote:
        req.body?.additionalInfoRequestNote || req.body?.requestNote || '',
      actor: req.user,
      ipAddress: getClientIp(req)
    });
    return res.status(200).json({
      success: true,
      message: 'Organization application updated',
      data: { application }
    });
  } catch (error) {
    return next(error);
  }
};

const approveOrganizationApplication = async (req, res, next) => {
  try {
    const result = await adminInstitutionService.approveOrganizationApplication({
      applicationId: req.params.applicationId,
      internalNote: req.body?.internalNote || req.body?.notes || '',
      actor: req.user,
      ipAddress: getClientIp(req)
    });
    return res.status(200).json({
      success: true,
      message: result.alreadyProvisioned
        ? 'Organization application already approved and provisioned'
        : 'Organization approved, tenant created, and Institution Admin provisioned',
      data: result
    });
  } catch (error) {
    return next(error);
  }
};

const rejectOrganizationApplication = async (req, res, next) => {
  try {
    const application = await adminInstitutionService.rejectOrganizationApplication({
      applicationId: req.params.applicationId,
      reason: req.body?.reason || req.body?.rejectionReason || '',
      internalNote: req.body?.internalNote || req.body?.notes || '',
      actor: req.user,
      ipAddress: getClientIp(req)
    });
    return res.status(200).json({
      success: true,
      message: 'Organization application rejected',
      data: { application }
    });
  } catch (error) {
    return next(error);
  }
};

const requestOrgApplicationInfo = async (req, res, next) => {
  try {
    const result = await adminInstitutionService.requestAdditionalInfoForApplication({
      applicationId: req.params.applicationId,
      requestNote: req.body?.requestNote || req.body?.reason || '',
      internalNote: req.body?.internalNote || req.body?.notes || '',
      actor: req.user,
      ipAddress: getClientIp(req)
    });
    return res.status(200).json({
      success: true,
      message: 'Additional information requested from organization applicant',
      data: result
    });
  } catch (error) {
    return next(error);
  }
};

const listAllMemberships = async (req, res, next) => {
  try {
    const data = await adminInstitutionService.listAllMemberships(req.query);
    return res.status(200).json({ success: true, data });
  } catch (error) {
    return next(error);
  }
};

const listDocuments = async (req, res, next) => {
  try {
    const data = await adminInstitutionService.listDocuments({
      query: req.query,
      actor: req.user
    });
    return res.status(200).json({ success: true, data });
  } catch (error) {
    return next(error);
  }
};

const reviewDocument = async (req, res, next) => {
  try {
    const document = await adminInstitutionService.reviewDocument({
      documentId: req.params.documentId,
      decision: req.body?.decision,
      rejectionReason: req.body?.rejectionReason || '',
      actor: req.user,
      ipAddress: getClientIp(req)
    });
    return res.status(200).json({
      success: true,
      message: `Document marked as ${document.verificationStatus}`,
      data: { document }
    });
  } catch (error) {
    return next(error);
  }
};

// ============================================================================
// Module Administration (Learning, Assessments, Coding)
// ============================================================================

const getLearningOverview = async (req, res, next) => {
  try {
    const data = await adminModuleService.getLearningOverview(req.query);
    return res.status(200).json({ success: true, data });
  } catch (error) {
    return next(error);
  }
};

const updateCourseStatus = async (req, res, next) => {
  try {
    const course = await adminModuleService.updateCourseStatus({
      courseId: req.params.courseId,
      status: req.body?.status,
      reason: req.body?.reason || '',
      actor: req.user,
      ipAddress: getClientIp(req)
    });
    return res.status(200).json({
      success: true,
      message: 'Course status updated successfully',
      data: { course }
    });
  } catch (error) {
    return next(error);
  }
};

const deleteCourse = async (req, res, next) => {
  try {
    if (req.body?.confirm !== true) {
      return res.status(400).json({
        success: false,
        message: 'Explicit confirmation (confirm: true) is required to delete a course'
      });
    }
    const result = await adminModuleService.deleteCourse({
      courseId: req.params.courseId,
      reason: req.body?.reason,
      actor: req.user,
      ipAddress: getClientIp(req)
    });
    return res.status(200).json({
      success: true,
      message: result.deletionMode === 'hard' ? 'Course permanently deleted' : 'Course archived',
      data: result
    });
  } catch (error) {
    return next(error);
  }
};

const getAssessmentsOverview = async (req, res, next) => {
  try {
    const data = await adminModuleService.getAssessmentsOverview(req.query);
    return res.status(200).json({ success: true, data });
  } catch (error) {
    return next(error);
  }
};

const updateExamStatus = async (req, res, next) => {
  try {
    const exam = await adminModuleService.updateExamStatus({
      examId: req.params.examId,
      status: req.body?.status,
      reason: req.body?.reason || '',
      actor: req.user,
      ipAddress: getClientIp(req)
    });
    return res.status(200).json({
      success: true,
      message: 'Exam status updated successfully',
      data: { exam }
    });
  } catch (error) {
    return next(error);
  }
};

const deleteExam = async (req, res, next) => {
  try {
    if (req.body?.confirm !== true) {
      return res.status(400).json({
        success: false,
        message: 'Explicit confirmation (confirm: true) is required to delete an exam'
      });
    }
    const result = await adminModuleService.deleteExam({
      examId: req.params.examId,
      reason: req.body?.reason,
      actor: req.user,
      ipAddress: getClientIp(req)
    });
    return res.status(200).json({
      success: true,
      message: result.deletionMode === 'hard' ? 'Exam permanently deleted' : 'Exam archived',
      data: result
    });
  } catch (error) {
    return next(error);
  }
};

const getCodingOverview = async (req, res, next) => {
  try {
    const data = await adminModuleService.getCodingOverview(req.query);
    return res.status(200).json({ success: true, data });
  } catch (error) {
    return next(error);
  }
};

const updateCodingProblemStatus = async (req, res, next) => {
  try {
    const problem = await adminModuleService.updateCodingProblemStatus({
      problemId: req.params.problemId,
      status: req.body?.status,
      reason: req.body?.reason || '',
      actor: req.user,
      ipAddress: getClientIp(req)
    });
    return res.status(200).json({
      success: true,
      message: 'Coding problem status updated successfully',
      data: { problem }
    });
  } catch (error) {
    return next(error);
  }
};

const deleteCodingProblem = async (req, res, next) => {
  try {
    if (req.body?.confirm !== true) {
      return res.status(400).json({
        success: false,
        message: 'Explicit confirmation (confirm: true) is required to delete a coding problem'
      });
    }
    const result = await adminModuleService.deleteCodingProblem({
      problemId: req.params.problemId,
      reason: req.body?.reason,
      actor: req.user,
      ipAddress: getClientIp(req)
    });
    return res.status(200).json({
      success: true,
      message: result.deletionMode === 'hard' ? 'Coding problem permanently deleted' : 'Coding problem archived',
      data: result
    });
  } catch (error) {
    return next(error);
  }
};

// ============================================================================
// Security Events, Sessions & Audit Logs
// ============================================================================

const listSecurityEvents = async (req, res, next) => {
  try {
    const data = await adminSecurityService.listSecurityEvents(req.query);
    return res.status(200).json({ success: true, data });
  } catch (error) {
    return next(error);
  }
};

const listSessions = async (req, res, next) => {
  try {
    const data = await adminSecurityService.listSessions(req.query);
    return res.status(200).json({ success: true, data });
  } catch (error) {
    return next(error);
  }
};

const listUserSessions = async (req, res, next) => {
  try {
    const data = await adminSecurityService.listUserSessions(req.params.userId, req.query);
    return res.status(200).json({ success: true, data });
  } catch (error) {
    return next(error);
  }
};

const revokeUserSession = async (req, res, next) => {
  try {
    const session = await adminSecurityService.revokeUserSession({
      userId: req.params.userId,
      sessionId: req.params.sessionId,
      reason: req.body?.reason || '',
      actor: req.user,
      ipAddress: getClientIp(req)
    });
    return res.status(200).json({
      success: true,
      message: 'Session revoked successfully',
      data: { session }
    });
  } catch (error) {
    return next(error);
  }
};

const getAuditLogs = async (req, res, next) => {
  try {
    const result = await auditService.queryAuditLogs(req.query);
    return res.status(200).json({ success: true, data: result });
  } catch (error) {
    return next(error);
  }
};

const getAuditLogDetail = async (req, res, next) => {
  try {
    const log = await auditService.getAuditLogById(req.params.auditId);
    if (!log) {
      return res.status(404).json({ success: false, message: 'Audit log entry not found' });
    }
    return res.status(200).json({ success: true, data: { log } });
  } catch (error) {
    return next(error);
  }
};

// ============================================================================
// Settings & Integrations
// ============================================================================

const getPlatformSettings = async (req, res, next) => {
  try {
    const settings = await adminSettingsService.getOrCreateSettings();
    return res.status(200).json({ success: true, data: { settings } });
  } catch (error) {
    return next(error);
  }
};

const updatePlatformSettings = async (req, res, next) => {
  try {
    const settings = await adminSettingsService.updatePlatformSettings({
      updates: req.body,
      actor: req.user,
      ipAddress: getClientIp(req)
    });
    return res.status(200).json({
      success: true,
      message: 'Platform settings updated successfully',
      data: { settings }
    });
  } catch (error) {
    return next(error);
  }
};

const getIntegrationsStatus = (req, res, next) => {
  try {
    const data = adminSettingsService.getIntegrationsStatus();
    return res.status(200).json({ success: true, data });
  } catch (error) {
    return next(error);
  }
};

// ============================================================================
// Super Admin Global Data Management
// ============================================================================

const getGlobalDataSummary = async (req, res, next) => {
  try {
    const data = await adminGlobalDataService.getGlobalDataSummary();
    return res.status(200).json({ success: true, data });
  } catch (error) {
    return next(error);
  }
};

const listGlobalDomainRecords = async (req, res, next) => {
  try {
    const data = await adminGlobalDataService.listGlobalDomainRecords(req.params.domain, req.query);
    return res.status(200).json({ success: true, data });
  } catch (error) {
    return next(error);
  }
};

const updateGlobalDomainRecordStatus = async (req, res, next) => {
  try {
    const record = await adminGlobalDataService.updateGlobalDomainRecordStatus(
      req.params.domain,
      req.params.recordId,
      req.body || {},
      req.user,
      getClientIp(req)
    );
    return res.status(200).json({
      success: true,
      message: 'Record status updated successfully',
      data: { record }
    });
  } catch (error) {
    return next(error);
  }
};

const softDeleteGlobalDomainRecord = async (req, res, next) => {
  try {
    const record = await adminGlobalDataService.softDeleteGlobalDomainRecord(
      req.params.domain,
      req.params.recordId,
      req.body || {},
      req.user,
      getClientIp(req)
    );
    return res.status(200).json({
      success: true,
      message: 'Record archived successfully',
      data: { record }
    });
  } catch (error) {
    return next(error);
  }
};

module.exports = {
  getDashboardOverview,
  getDashboardActivity,
  getDashboardModuleStatistics,
  getPermissionMatrix,
  listRoles,
  getRoleDetail,
  listPermissions,
  getPermissionUsage,
  listUsers,
  createUser,
  getUserDetail,
  getUserPermissions,
  updateUserPermissions,
  updateUserProfile,
  updateUserPlatformRole,
  updateUserAccountStatus,
  suspendUser,
  activateUser,
  deleteUser,
  revokeAllUserSessions,
  assignUserInstitutionRole,
  removeUserInstitutionRole,
  listInstitutions,
  createInstitution,
  getInstitutionDetail,
  updateInstitution,
  approveInstitution,
  suspendInstitution,
  activateInstitution,
  deleteInstitution,
  listOrganizationApplications,
  getOrganizationApplicationDetail,
  reviewOrganizationApplication,
  approveOrganizationApplication,
  rejectOrganizationApplication,
  requestOrgApplicationInfo,
  listInstitutionMembers,
  addInstitutionMember,
  updateInstitutionMember,
  updateInstitutionMemberRole,
  removeInstitutionMember,
  resendInstitutionInvitation,
  revokeInstitutionInvitation,
  listInstitutionDepartments,
  createInstitutionDepartment,
  updateInstitutionDepartment,
  archiveInstitutionDepartment,
  getInstitutionAuditLogs,
  listAllMemberships,
  listDocuments,
  reviewDocument,
  getLearningOverview,
  updateCourseStatus,
  deleteCourse,
  getAssessmentsOverview,
  updateExamStatus,
  deleteExam,
  getCodingOverview,
  updateCodingProblemStatus,
  deleteCodingProblem,
  listSecurityEvents,
  listSessions,
  listUserSessions,
  revokeUserSession,
  getAuditLogs,
  getAuditLogDetail,
  getPlatformSettings,
  updatePlatformSettings,
  getIntegrationsStatus,
  getGlobalDataSummary,
  listGlobalDomainRecords,
  updateGlobalDomainRecordStatus,
  softDeleteGlobalDomainRecord
};
