/**
 * Learning Module Authorization Helpers
 *
 * Centralizes role, institution membership, and draft-visibility checks
 * for Courses, Lessons, Question Banks, Exams, and Assignments.
 */

const mongoose = require('mongoose');
const rbacService = require('../../rbac/rbacService');
const { INSTITUTION_ROLES, isPlatformAdminRole } = require('../../rbac/roles');

const createHttpError = (message, statusCode) => {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
};

const INSTRUCTOR_OR_ADMIN_ROLES = [
  INSTITUTION_ROLES.INSTITUTION_TEACHER,
  INSTITUTION_ROLES.INSTITUTION_ADMIN
];

const DRAFT_READER_ROLES = [
  INSTITUTION_ROLES.INSTITUTION_MODERATOR,
  INSTITUTION_ROLES.INSTITUTION_TEACHER,
  INSTITUTION_ROLES.INSTITUTION_ADMIN
];

const isPlatformAdmin = (user) => Boolean(user && isPlatformAdminRole(user.platformRole));

const isResourceInstructorOrOwner = (resource, user) => {
  if (!user || !resource) return false;
  const userId = user._id.toString();
  const ownerId = resource.ownerId?._id
    ? resource.ownerId._id.toString()
    : resource.ownerId?.toString();
  if (ownerId === userId) return true;
  if (Array.isArray(resource.instructors)) {
    return resource.instructors.some((inst) => (inst._id || inst).toString() === userId);
  }
  return false;
};

/**
 * Authorize creation of a Course, Exam, or QuestionBank.
 */
const assertCreatorPrivilege = async (user, scope = 'global', targetInstitutionId = null, resourceLabel = 'resource') => {
  if (!user || !user._id) {
    throw createHttpError('Authentication required', 401);
  }

  if (isPlatformAdmin(user)) {
    return;
  }

  if (scope === 'institution') {
    if (!targetInstitutionId) {
      throw createHttpError(`Institution ID is required for institution-scoped ${resourceLabel}`, 400);
    }
    const membership = await rbacService.getActiveInstitutionMembership(user._id, targetInstitutionId);
    if (!membership || !rbacService.satisfiesInstitutionRole(membership.role, INSTRUCTOR_OR_ADMIN_ROLES)) {
      throw createHttpError(
        `Only teachers or institution admins can create institution-scoped ${resourceLabel}`,
        403
      );
    }
    return;
  }

  const hasInstructorRole = await rbacService.hasAnyActiveInstitutionRole(
    user._id,
    INSTRUCTOR_OR_ADMIN_ROLES
  );
  if (!hasInstructorRole) {
    throw createHttpError(
      `Forbidden: only verified instructors or administrators can create ${resourceLabel}`,
      403
    );
  }
};

/**
 * Resolve the list of institution IDs where the user holds active membership (optionally filtered by roles).
 */
const getUserActiveInstitutionIds = async (user, allowedRoles = []) => {
  if (!user || !user._id) return [];
  const memberships = await rbacService.listActiveInstitutionMemberships(user._id);
  return memberships
    .filter((m) =>
      allowedRoles.length === 0
        ? true
        : rbacService.satisfiesInstitutionRole(m.role, allowedRoles)
    )
    .map((m) => m.institutionId.toString());
};

/**
 * Enforce institution-scoped listing access (?scope=institution&institutionId=...).
 * Returns the authorized institution filter value (string ID or array of IDs), or null if unrestricted platform admin.
 */
const resolveAuthorizedInstitutionListFilter = async (user, requestedInstitutionId = null) => {
  if (
    requestedInstitutionId !== null &&
    requestedInstitutionId !== undefined &&
    requestedInstitutionId !== '' &&
    (typeof requestedInstitutionId !== 'string' || !mongoose.isValidObjectId(requestedInstitutionId))
  ) {
    throw createHttpError('Invalid institution ID', 400);
  }

  if (isPlatformAdmin(user)) {
    return requestedInstitutionId || null;
  }

  if (!user || !user._id) {
    throw createHttpError('Authentication required to view institution-scoped resources', 401);
  }

  if (requestedInstitutionId) {
    const membership = await rbacService.getActiveInstitutionMembership(user._id, requestedInstitutionId);
    if (!membership) {
      throw createHttpError('Forbidden: you must be an active member of this institution', 403);
    }
    return requestedInstitutionId;
  }

  return getUserActiveInstitutionIds(user);
};

/**
 * Authorize listing non-published (e.g. 'draft', 'archived') resources via query filters.
 * Returns an additional ownership/instructor Mongo condition for non-platform-admins.
 */
const resolveUnpublishedListFilter = async (user, requestedStatus) => {
  if (
    typeof requestedStatus !== 'string' ||
    !['published', 'draft', 'archived'].includes(requestedStatus)
  ) {
    throw createHttpError('Invalid status filter', 400);
  }

  if (requestedStatus === 'published') {
    return null;
  }

  if (isPlatformAdmin(user)) {
    return null;
  }

  if (!user || !user._id) {
    throw createHttpError('Forbidden: cannot access unpublished resources', 403);
  }

  const privilegedInstIds = await getUserActiveInstitutionIds(user, DRAFT_READER_ROLES);
  if (privilegedInstIds.length === 0) {
    throw createHttpError('Forbidden: only instructors or administrators can access unpublished resources', 403);
  }

  return {
    $or: [
      { ownerId: user._id },
      { instructors: user._id },
      { scope: 'institution', institutionId: { $in: privilegedInstIds } }
    ]
  };
};

/**
 * Verify caller is permitted to read a specific resource (checks both institution membership and draft visibility).
 */
const assertCanReadLearningResource = async (resource, user, resourceLabel = 'resource') => {
  if (!resource) {
    throw createHttpError(`${resourceLabel} not found`, 404);
  }

  if (isPlatformAdmin(user)) {
    return;
  }

  const isOwnerOrInst = isResourceInstructorOrOwner(resource, user);

  if (resource.status && resource.status !== 'published' && !isOwnerOrInst) {
    if (!user || !user._id) {
      throw createHttpError(`Forbidden: cannot view unpublished ${resourceLabel}`, 403);
    }
    let isInstReviewer = false;
    if (resource.scope === 'institution' && resource.institutionId) {
      const instId = resource.institutionId._id || resource.institutionId;
      const membership = await rbacService.getActiveInstitutionMembership(user._id, instId);
      isInstReviewer = Boolean(
        membership && rbacService.satisfiesInstitutionRole(membership.role, DRAFT_READER_ROLES)
      );
    }
    if (!isInstReviewer) {
      throw createHttpError(`Forbidden: you do not have permission to view this unpublished ${resourceLabel}`, 403);
    }
  }

  if (resource.scope === 'institution' && resource.institutionId && !isOwnerOrInst) {
    if (!user || !user._id) {
      throw createHttpError(`Authentication required to view institution ${resourceLabel}`, 401);
    }
    const instId = resource.institutionId._id || resource.institutionId;
    const membership = await rbacService.getActiveInstitutionMembership(user._id, instId);
    if (!membership) {
      throw createHttpError(`You must be an active member of this institution to view this ${resourceLabel}`, 403);
    }
  }
};

/**
 * Verify caller has active institution membership when accessing an institution-scoped entity directly.
 */
const assertInstitutionMembershipIfScoped = async (resource, user, actionMessage = 'access this resource') => {
  if (!resource || resource.scope !== 'institution' || !resource.institutionId) {
    return;
  }
  if (isPlatformAdmin(user)) {
    return;
  }
  if (!user || !user._id) {
    throw createHttpError('Authentication required', 401);
  }
  const instId = resource.institutionId._id || resource.institutionId;
  const membership = await rbacService.getActiveInstitutionMembership(user._id, instId);
  if (!membership) {
    throw createHttpError(`Forbidden: active institution membership required to ${actionMessage}`, 403);
  }
};

const assertCourseWritePermission = async (
  course,
  user,
  actionMessage = 'Not authorized to modify this course'
) => {
  if (!course) {
    throw createHttpError('Course not found', 404);
  }
  if (!user || !user._id) {
    throw createHttpError('Authentication required', 401);
  }
  if (isPlatformAdmin(user)) {
    return course;
  }

  const isOwnerOrInst = isResourceInstructorOrOwner(course, user);
  if (!isOwnerOrInst) {
    throw createHttpError(actionMessage, 403);
  }

  if (course.scope === 'institution' && course.institutionId) {
    const instId = course.institutionId._id || course.institutionId;
    const membership = await rbacService.getActiveInstitutionMembership(user._id, instId);
    if (
      !membership ||
      !rbacService.satisfiesInstitutionRole(membership.role, INSTRUCTOR_OR_ADMIN_ROLES)
    ) {
      throw createHttpError(
        'Forbidden: active institution teacher or admin membership is required to modify this institution course',
        403
      );
    }
  }

  return course;
};

module.exports = {
  isPlatformAdmin,
  isResourceInstructorOrOwner,
  assertCreatorPrivilege,
  assertCourseWritePermission,
  getUserActiveInstitutionIds,
  resolveAuthorizedInstitutionListFilter,
  resolveUnpublishedListFilter,
  assertCanReadLearningResource,
  assertInstitutionMembershipIfScoped
};
