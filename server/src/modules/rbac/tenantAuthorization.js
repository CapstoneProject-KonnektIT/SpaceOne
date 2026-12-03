/**
 * Tenant & Multi-Tenant Resource Authorization Policy Helpers
 *
 * Bridges the legacy Tenant/UserTenant models cleanly onto canonical RBAC rules,
 * preventing IDOR, unauthorized uploads/reads, and cross-tenant data access.
 */

const mongoose = require('mongoose');
const UserTenant = require('../../models/userTenantModel');
const rbacService = require('./rbacService');
const { INSTITUTION_ROLES, isPlatformAdminRole } = require('./roles');

const createHttpError = (message, statusCode) => {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
};

const getCallerId = (user) => {
  if (!user || (!user._id && !user.id)) {
    throw createHttpError('Authentication required', 401);
  }
  return (user._id || user.id).toString();
};

const hasActiveTenantRole = async (userId, tenantId, allowedRoles = []) => {
  const membership = await rbacService.getActiveTenantMembership(userId, tenantId);
  if (!membership) return false;
  if (allowedRoles.length === 0) return true;
  return rbacService.satisfiesInstitutionRole(membership.role, allowedRoles);
};

/**
 * Authorize access to CustomFieldValue entities across targetType in ['user', 'tenant', 'membership'].
 */
const assertCustomFieldTargetAccess = async ({
  user,
  targetType,
  targetId,
  action = 'read',
  scopedTenantId = null
}) => {
  const callerId = getCallerId(user);

  if (!targetType || !['user', 'tenant', 'membership'].includes(targetType)) {
    throw createHttpError("targetType must be one of 'user', 'tenant', or 'membership'", 400);
  }

  if (!targetId || !mongoose.isValidObjectId(targetId)) {
    throw createHttpError('Invalid target ID', 400);
  }

  // Enforce nested route tenant boundary even for platform admins if mismatched
  if (scopedTenantId && targetType === 'tenant' && String(targetId) !== String(scopedTenantId)) {
    throw createHttpError('Forbidden: target tenant does not match scoped tenant URL', 403);
  }

  let membershipDoc = null;
  if (targetType === 'membership') {
    membershipDoc = await UserTenant.findById(targetId).lean();
    if (!membershipDoc) {
      throw createHttpError('Target membership not found', 404);
    }
    if (scopedTenantId && String(membershipDoc.tenantId) !== String(scopedTenantId)) {
      throw createHttpError('Forbidden: target membership does not belong to scoped tenant', 403);
    }
  }

  if (isPlatformAdminRole(user.platformRole)) {
    return;
  }

  if (targetType === 'user') {
    if (String(targetId) !== callerId) {
      throw createHttpError(
        'Forbidden: you can only access or modify your own custom field values',
        403
      );
    }
    return;
  }

  if (targetType === 'tenant') {
    if (action === 'write') {
      const isAdmin = await hasActiveTenantRole(callerId, targetId, [
        INSTITUTION_ROLES.INSTITUTION_ADMIN
      ]);
      if (!isAdmin) {
        throw createHttpError(
          'Forbidden: tenant admin privileges required to modify tenant custom fields',
          403
        );
      }
      return;
    }

    const isMember = await hasActiveTenantRole(callerId, targetId);
    if (!isMember) {
      throw createHttpError(
        'Forbidden: active tenant membership required to read tenant custom fields',
        403
      );
    }
    return;
  }

  // targetType === 'membership'
  const isSelfMembership = String(membershipDoc.userId) === callerId;
  if (isSelfMembership) {
    return;
  }

  const isTargetTenantAdmin = await hasActiveTenantRole(
    callerId,
    membershipDoc.tenantId,
    [INSTITUTION_ROLES.INSTITUTION_ADMIN]
  );

  if (!isTargetTenantAdmin) {
    throw createHttpError(
      'Forbidden: you do not have permission to access this membership custom field',
      403
    );
  }
};

/**
 * Authorize uploading a TenantDocument into a target tenant.
 */
const assertTenantDocumentUploadAccess = async ({ user, tenantId, scopedTenantId = null }) => {
  const callerId = getCallerId(user);

  const effectiveTenantId = tenantId || scopedTenantId;
  if (!effectiveTenantId || !mongoose.isValidObjectId(effectiveTenantId)) {
    throw createHttpError('Valid tenant ID is required', 400);
  }

  if (scopedTenantId && String(effectiveTenantId) !== String(scopedTenantId)) {
    throw createHttpError('Forbidden: tenant ID mismatch with route scope', 403);
  }

  if (isPlatformAdminRole(user.platformRole)) {
    return effectiveTenantId;
  }

  const isMember = await hasActiveTenantRole(callerId, effectiveTenantId);
  if (!isMember) {
    throw createHttpError(
      'Forbidden: active membership in the target tenant is required to upload documents',
      403
    );
  }

  return effectiveTenantId;
};

/**
 * Authorize reading a single TenantDocument by ID (uploader, tenant admin/moderator, or platform admin).
 */
const assertTenantDocumentReadAccess = async ({ user, document, scopedTenantId = null }) => {
  const callerId = getCallerId(user);

  if (!document) {
    throw createHttpError('Tenant document not found', 404);
  }

  if (scopedTenantId && String(document.tenantId) !== String(scopedTenantId)) {
    throw createHttpError('Forbidden: document does not belong to scoped tenant', 403);
  }

  if (isPlatformAdminRole(user.platformRole)) {
    return;
  }

  if (document.uploadedBy && String(document.uploadedBy) === callerId) {
    return;
  }

  const isReviewerOrAdmin = await hasActiveTenantRole(callerId, document.tenantId, [
    INSTITUTION_ROLES.INSTITUTION_MODERATOR,
    INSTITUTION_ROLES.INSTITUTION_ADMIN
  ]);

  if (!isReviewerOrAdmin) {
    throw createHttpError(
      'Forbidden: only the uploader, tenant reviewers/admins, or platform admins can view this document',
      403
    );
  }
};

/**
 * Authorize reading a UserTenant membership record by ID.
 */
const assertMembershipRecordAccess = async ({ user, membershipId, scopedTenantId = null }) => {
  const callerId = getCallerId(user);

  if (!membershipId || !mongoose.isValidObjectId(membershipId)) {
    throw createHttpError('Valid membership ID is required', 400);
  }

  const membership = await UserTenant.findById(membershipId);
  if (!membership) {
    throw createHttpError('Membership not found', 404);
  }

  if (scopedTenantId && String(membership.tenantId) !== String(scopedTenantId)) {
    throw createHttpError('Forbidden: membership does not belong to scoped tenant', 403);
  }

  if (isPlatformAdminRole(user.platformRole)) {
    return membership;
  }

  if (String(membership.userId) === callerId) {
    return membership;
  }

  const isReviewerOrAdmin = await hasActiveTenantRole(callerId, membership.tenantId, [
    INSTITUTION_ROLES.INSTITUTION_MODERATOR,
    INSTITUTION_ROLES.INSTITUTION_ADMIN
  ]);

  if (!isReviewerOrAdmin) {
    throw createHttpError(
      'Forbidden: you do not have permission to access this membership record',
      403
    );
  }

  return membership;
};

module.exports = {
  assertCustomFieldTargetAccess,
  assertTenantDocumentUploadAccess,
  assertTenantDocumentReadAccess,
  assertMembershipRecordAccess
};
