/**
 * Central RBAC Enforcement Middleware
 *
 * Reusable, fail-closed authorization guards backed by central roles,
 * permission matrix, and live database membership queries.
 */

const mongoose = require('mongoose');
const rbacService = require('../modules/rbac/rbacService');
const {
  PLATFORM_ROLES,
  INSTITUTION_ROLES,
  RECRUITER_ROLES,
  ACCOUNT_TYPES,
  normalizePlatformRole,
  normalizeInstitutionRole,
  normalizeRecruiterRole,
  isPlatformAdminRole,
  isSuperAdminRole
} = require('../modules/rbac/roles');
const {
  PERMISSIONS,
  ALL_PERMISSIONS,
  PLACEMENT_HEAD_PERMISSIONS
} = require('../modules/rbac/permissions');
const { getPermissionsForRole } = require('../modules/rbac/rbacService');

const createHttpError = (message, statusCode) => {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
};

const getRequestUserId = (req) => {
  if (!req.user) return null;
  if (req.user._id) return req.user._id.toString();
  if (req.user.id) return String(req.user.id);
  return null;
};

const ensureUser = (req) => {
  const userId = getRequestUserId(req);
  if (!userId) {
    throw createHttpError('Authentication required', 401);
  }
  if (req.user.status && req.user.status !== 'ACTIVE') {
    throw createHttpError(`Account is ${String(req.user.status).toLowerCase()}. Access denied.`, 403);
  }
  return userId;
};

const resolveInstitutionIdFromRequest = (req) => {
  return (
    req.institutionId ||
    req.params?.institutionId ||
    req.headers?.['x-institution-id'] ||
    null
  );
};

const resolveTenantIdFromRequest = (req) => {
  return (
    req.scopedTenantId ||
    req.params?.tenantId ||
    req.tenantId ||
    null
  );
};

/**
 * Restrict access strictly to specified platform-level roles.
 */
const requirePlatformRole = (...allowedRoles) => {
  const flatRoles = allowedRoles.flat();
  const options =
    flatRoles.length > 0 && typeof flatRoles[flatRoles.length - 1] === 'object'
      ? flatRoles.pop()
      : {};

  return (req, res, next) => {
    try {
      ensureUser(req);

      const userRole = req.user.platformRole;
      if (!rbacService.satisfiesPlatformRole(userRole, flatRoles, options)) {
        throw createHttpError(
          `Forbidden: requires platform role [${flatRoles.join(', ')}]`,
          403
        );
      }

      return next();
    } catch (err) {
      return next(err);
    }
  };
};

/**
 * Restrict access to an institution (or legacy tenant) based on canonical institution roles.
 * Platform admins/super admins bypass membership check unless { allowPlatformAdmin: false }.
 */
const requireInstitutionRole = (...args) => {
  const flat = args.flat();
  const options =
    flat.length > 0 && typeof flat[flat.length - 1] === 'object' && !Array.isArray(flat[flat.length - 1])
      ? flat.pop()
      : {};

  const { allowPlatformAdmin = true, exact = false, scopeType = 'auto' } = options;

  return async (req, res, next) => {
    try {
      const userId = ensureUser(req);

      const institutionId = scopeType === 'tenant' ? null : resolveInstitutionIdFromRequest(req);
      const tenantId = scopeType === 'institution' ? null : resolveTenantIdFromRequest(req);

      if (!institutionId && !tenantId) {
        throw createHttpError('Valid institution or tenant context is required', 400);
      }

      if (institutionId && !mongoose.isValidObjectId(institutionId)) {
        throw createHttpError('Invalid institution ID', 400);
      }
      if (tenantId && !mongoose.isValidObjectId(tenantId)) {
        throw createHttpError('Invalid tenant ID', 400);
      }

      if (allowPlatformAdmin && isPlatformAdminRole(req.user.platformRole)) {
        req.institutionId = institutionId ? String(institutionId) : req.institutionId;
        return next();
      }

      if (tenantId) {
        const tenantMembership = await rbacService.getActiveTenantMembership(userId, tenantId);
        if (!tenantMembership) {
          throw createHttpError('Forbidden: no active membership in this tenant', 403);
        }
        if (
          flat.length > 0 &&
          !rbacService.satisfiesInstitutionRole(tenantMembership.role, flat, { exact })
        ) {
          throw createHttpError(
            `Forbidden: requires role [${flat.join(', ')}] in this tenant`,
            403
          );
        }
        req.membership = tenantMembership;
        req.tenantRole = normalizeInstitutionRole(tenantMembership.role);
        return next();
      }

      const instMembership = await rbacService.getActiveInstitutionMembership(userId, institutionId);
      if (!instMembership) {
        throw createHttpError('Forbidden: no active membership in this institution', 403);
      }

      if (
        flat.length > 0 &&
        !rbacService.satisfiesInstitutionRole(instMembership.role, flat, { exact })
      ) {
        throw createHttpError(
          `Forbidden: requires institution role [${flat.join(', ')}]`,
          403
        );
      }

      req.membership = instMembership;
      req.institutionId = String(institutionId);
      req.institutionRole = normalizeInstitutionRole(instMembership.role);
      return next();
    } catch (err) {
      return next(err);
    }
  };
};

/**
 * Verifies active membership in the target institution (or tenant) for any role,
 * or platform admin access.
 */
const requireInstitutionAccess = (options = {}) => {
  const { allowPlatformAdmin = true, allowPlatformSupport = false, scopeType = 'auto' } = options;

  return async (req, res, next) => {
    try {
      const userId = ensureUser(req);
      const institutionId = scopeType === 'tenant' ? null : resolveInstitutionIdFromRequest(req);
      const tenantId = scopeType === 'institution' ? null : resolveTenantIdFromRequest(req);

      if (!institutionId && !tenantId) {
        throw createHttpError('Valid institution or tenant context is required', 400);
      }

      if (institutionId && !mongoose.isValidObjectId(institutionId)) {
        throw createHttpError('Invalid institution ID', 400);
      }
      if (tenantId && !mongoose.isValidObjectId(tenantId)) {
        throw createHttpError('Invalid tenant ID', 400);
      }

      const canonicalPlatform = normalizePlatformRole(req.user.platformRole);
      if (allowPlatformAdmin && isPlatformAdminRole(canonicalPlatform)) {
        if (institutionId) req.institutionId = String(institutionId);
        return next();
      }
      if (allowPlatformSupport && canonicalPlatform === PLATFORM_ROLES.PLATFORM_SUPPORT) {
        if (institutionId) req.institutionId = String(institutionId);
        return next();
      }

      if (tenantId) {
        const tenantMembership = await rbacService.getActiveTenantMembership(userId, tenantId);
        if (!tenantMembership) {
          throw createHttpError('Forbidden: you do not have access to this tenant', 403);
        }
        req.membership = tenantMembership;
        req.tenantRole = normalizeInstitutionRole(tenantMembership.role);
        return next();
      }

      const instMembership = await rbacService.getActiveInstitutionMembership(userId, institutionId);
      if (!instMembership) {
        throw createHttpError('Forbidden: you do not have access to this institution', 403);
      }
      req.membership = instMembership;
      req.institutionId = String(institutionId);
      req.institutionRole = normalizeInstitutionRole(instMembership.role);
      return next();
    } catch (err) {
      return next(err);
    }
  };
};

/**
 * General scoped role guard supporting platform roles and institution/tenant roles.
 * When an institutionId or tenantId exists on the request, institution roles are checked
 * strictly against that target scope; otherwise checks whether the caller holds any active
 * qualifying institution role (unless { requireExplicitScope: true }).
 */
const requireRole = (...args) => {
  const flat = args.flat();
  const options =
    flat.length > 0 && typeof flat[flat.length - 1] === 'object'
      ? flat.pop()
      : {};
  const { requireExplicitScope = false } = options;

  return async (req, res, next) => {
    try {
      const userId = ensureUser(req);
      const canonicalPlatform = normalizePlatformRole(req.user.platformRole);

      const allowedPlatform = flat.filter((r) =>
        Object.values(PLATFORM_ROLES).includes(normalizePlatformRole(r))
      );
      if (
        allowedPlatform.length > 0 &&
        rbacService.satisfiesPlatformRole(canonicalPlatform, allowedPlatform)
      ) {
        return next();
      }

      if (
        flat.includes(ACCOUNT_TYPES.INDIVIDUAL_USER) &&
        canonicalPlatform === ACCOUNT_TYPES.INDIVIDUAL_USER
      ) {
        return next();
      }

      const allowedInstitution = flat.filter((r) => normalizeInstitutionRole(r) !== null);
      if (allowedInstitution.length > 0) {
        const institutionId = resolveInstitutionIdFromRequest(req);
        const tenantId = resolveTenantIdFromRequest(req);

        if (tenantId) {
          if (!mongoose.isValidObjectId(tenantId)) {
            throw createHttpError('Invalid tenant ID', 400);
          }
          const membership = await rbacService.getActiveTenantMembership(userId, tenantId);
          if (membership && rbacService.satisfiesInstitutionRole(membership.role, allowedInstitution)) {
            req.membership = membership;
            req.tenantRole = normalizeInstitutionRole(membership.role);
            return next();
          }
          throw createHttpError('Forbidden: insufficient tenant role permissions', 403);
        }

        if (institutionId) {
          if (!mongoose.isValidObjectId(institutionId)) {
            throw createHttpError('Invalid institution ID', 400);
          }
          const membership = await rbacService.getActiveInstitutionMembership(userId, institutionId);
          if (membership && rbacService.satisfiesInstitutionRole(membership.role, allowedInstitution)) {
            req.membership = membership;
            req.institutionId = String(institutionId);
            req.institutionRole = normalizeInstitutionRole(membership.role);
            return next();
          }
          throw createHttpError('Forbidden: insufficient institution role permissions', 403);
        }

        if (!requireExplicitScope) {
          const hasInstRole = await rbacService.hasAnyActiveInstitutionRole(userId, allowedInstitution);
          if (hasInstRole) {
            return next();
          }
        }
      }

      const allowedRecruiter = flat.filter((r) => normalizeRecruiterRole(r) !== null);
      if (allowedRecruiter.length > 0) {
        const recruiterOrgId = resolveRecruiterOrgIdFromRequest(req);
        if (recruiterOrgId) {
          if (!mongoose.isValidObjectId(recruiterOrgId)) {
            throw createHttpError('Invalid recruiter organization ID', 400);
          }
          const membership = await rbacService.getActiveRecruiterMembership(userId, recruiterOrgId);
          if (membership && rbacService.satisfiesRecruiterRole(membership.role, allowedRecruiter)) {
            req.recruiterMembership = membership;
            req.recruiterOrganizationId = String(recruiterOrgId);
            req.recruiterRole = normalizeRecruiterRole(membership.role);
            return next();
          }
          throw createHttpError('Forbidden: insufficient recruiter organization role permissions', 403);
        }

        if (!requireExplicitScope) {
          const hasRecRole = await rbacService.hasAnyActiveRecruiterRole(userId, allowedRecruiter);
          if (hasRecRole) {
            return next();
          }
        }
      }

      throw createHttpError(`Forbidden: requires one of [${flat.join(', ')}]`, 403);
    } catch (err) {
      return next(err);
    }
  };
};

/**
 * Permission-based middleware. Checks central permission registry against
 * caller's platform role and optional active institution/tenant membership.
 */
const requirePermission = (...args) => {
  const flat = args.flat();
  const options =
    flat.length > 0 && typeof flat[flat.length - 1] === 'object'
      ? flat.pop()
      : {};
  const { requireAll = false } = options;

  return async (req, res, next) => {
    try {
      ensureUser(req);

      const institutionId = resolveInstitutionIdFromRequest(req);
      const tenantId = resolveTenantIdFromRequest(req);
      const recruiterOrganizationId = resolveRecruiterOrgIdFromRequest(req);
      const scope = { institutionId, tenantId, recruiterOrganizationId };

      if (requireAll) {
        for (const perm of flat) {
          const ok = await rbacService.hasPermission(req.user, perm, scope);
          if (!ok) {
            throw createHttpError(`Forbidden: missing required permission '${perm}'`, 403);
          }
        }
        return next();
      }

      for (const perm of flat) {
        const ok = await rbacService.hasPermission(req.user, perm, scope);
        if (ok) {
          return next();
        }
      }

      throw createHttpError(
        `Forbidden: missing required permission [${flat.join(', ')}]`,
        403
      );
    } catch (err) {
      return next(err);
    }
  };
};

/**
 * Reusable resource ownership & scope guard to prevent IDOR.
 * resolveResource returns either an ownerId string/ObjectId OR an object
 * { ownerId, institutionId, tenantId }.
 */
const requireOwnership = (resolveResource, options = {}) => {
  const { allowPlatformAdmin = true, allowInstitutionAdmin = false } = options;

  return async (req, res, next) => {
    try {
      const userId = ensureUser(req);

      if (allowPlatformAdmin && isPlatformAdminRole(req.user.platformRole)) {
        return next();
      }

      const resolved = await resolveResource(req);
      if (!resolved) {
        throw createHttpError('Resource not found', 404);
      }

      const ownerId =
        typeof resolved === 'object' && !resolved._bsontype && resolved.ownerId !== undefined
          ? resolved.ownerId
          : resolved;
      const institutionId = typeof resolved === 'object' ? resolved.institutionId : null;
      const tenantId = typeof resolved === 'object' ? resolved.tenantId : null;

      if (ownerId && String(ownerId) === userId) {
        return next();
      }

      if (allowInstitutionAdmin && institutionId) {
        const membership = await rbacService.getActiveInstitutionMembership(userId, institutionId);
        if (membership && rbacService.satisfiesInstitutionRole(membership.role, [INSTITUTION_ROLES.INSTITUTION_ADMIN])) {
          req.membership = membership;
          return next();
        }
      }

      if (allowInstitutionAdmin && tenantId) {
        const membership = await rbacService.getActiveTenantMembership(userId, tenantId);
        if (membership && rbacService.satisfiesInstitutionRole(membership.role, [INSTITUTION_ROLES.INSTITUTION_ADMIN])) {
          req.membership = membership;
          return next();
        }
      }

      throw createHttpError('Forbidden: you do not have ownership or admin rights for this resource', 403);
    } catch (err) {
      return next(err);
    }
  };
};

const resolveRecruiterOrgIdFromRequest = (req) => {
  return (
    req.recruiterOrganizationId ||
    req.params?.orgId ||
    req.params?.organizationId ||
    req.headers?.['x-recruiter-org-id'] ||
    null
  );
};

/**
 * Server-verified recruiter organization membership, status, verification, and permission guard.
 * Never trusts client-supplied organization IDs without an active DB RecruiterMembership.
 * Platform Admins do NOT bypass by default unless { allowPlatformAdmin: true }.
 */
const requireRecruiterAccess = (options = {}) => {
  const {
    roles = [],
    permissions = [],
    requireAllPermissions = false,
    requireVerifiedOrg = false,
    allowPlatformAdmin = false,
    requireOrgContext = false
  } = options;

  return async (req, res, next) => {
    try {
      const userId = ensureUser(req);
      const platformRole = normalizePlatformRole(req.user.platformRole);

      if (platformRole === PLATFORM_ROLES.PLATFORM_SUPPORT) {
        throw createHttpError('Forbidden: Platform Support does not have recruitment portal access', 403);
      }

      if (allowPlatformAdmin && isPlatformAdminRole(platformRole)) {
        const RecruiterOrganization = require('../modules/recruitment/models/RecruiterOrganization');
        const requestedOrgId = resolveRecruiterOrgIdFromRequest(req);
        if (requestedOrgId) {
          if (!mongoose.isValidObjectId(requestedOrgId)) {
            throw createHttpError('Invalid recruiter organization ID', 400);
          }
          const org = await RecruiterOrganization.findById(requestedOrgId).lean();
          if (!org) {
            throw createHttpError('Recruiter organization not found', 404);
          }
          req.recruiterOrganization = org;
          req.recruiterOrganizationId = org._id.toString();
        }

        if (isSuperAdminRole(platformRole)) {
          if (requireOrgContext && !req.recruiterOrganizationId) {
            const err = createHttpError(
              'Please select an employer organization context to perform this action',
              400
            );
            err.code = 'ORG_CONTEXT_REQUIRED';
            throw err;
          }
          req.recruiterPermissions = [...ALL_PERMISSIONS];
          req.recruitmentScope = {
            mode: 'PLATFORM_ALL',
            role: PLATFORM_ROLES.PLATFORM_SUPER_ADMIN,
            isPlatformWide: true,
            authorizedInstitutionIds: [],
            activeInstitutionId: null,
            organizationId: req.recruiterOrganizationId || null,
            permissions: [...ALL_PERMISSIONS]
          };
          return next();
        }

        const effectivePlatformPerms = rbacService.getPlatformPermissions(req.user);
        const permSet = new Set(effectivePlatformPerms);
        const hasRecruitPortalAccess =
          permSet.has(PERMISSIONS.RECRUITMENT_ACCESS) ||
          permSet.has(PERMISSIONS.RECRUITMENT_MANAGE_ALL);
        const passed =
          permSet.has(PERMISSIONS.RECRUITMENT_MANAGE_ALL) ||
          permissions.length === 0 ||
          (requireAllPermissions
            ? permissions.every((p) => permSet.has(p))
            : permissions.some((p) => permSet.has(p)));

        if (!hasRecruitPortalAccess || !passed) {
          throw createHttpError(
            'Forbidden: Platform Admin requires explicitly assigned recruitment permissions for this action',
            403
          );
        }

        if (requireOrgContext && !req.recruiterOrganizationId) {
          const err = createHttpError(
            'Please select an employer organization context to perform this action',
            400
          );
          err.code = 'ORG_CONTEXT_REQUIRED';
          throw err;
        }

        req.recruiterPermissions = [...permSet];
        req.recruitmentScope = {
          mode: 'PLATFORM_SCOPED',
          role: PLATFORM_ROLES.PLATFORM_ADMIN,
          isPlatformWide: permSet.has(PERMISSIONS.RECRUITMENT_MANAGE_ALL),
          authorizedInstitutionIds: [],
          activeInstitutionId: null,
          organizationId: req.recruiterOrganizationId || null,
          permissions: [...permSet]
        };
        return next();
      }

      const RecruiterMembership = require('../modules/recruitment/models/RecruiterMembership');
      const RecruiterOrganization = require('../modules/recruitment/models/RecruiterOrganization');

      const explicitOrgId = resolveRecruiterOrgIdFromRequest(req);
      let membership = null;

      if (explicitOrgId) {
        if (!mongoose.isValidObjectId(explicitOrgId)) {
          throw createHttpError('Invalid recruiter organization ID', 400);
        }
        membership = await RecruiterMembership.findOne({
          userId,
          organizationId: explicitOrgId,
          status: 'ACTIVE'
        }).lean();
      } else {
        const activeMemberships = await RecruiterMembership.find({
          userId,
          status: 'ACTIVE'
        })
          .sort({ createdAt: 1 })
          .lean();
        if (activeMemberships.length === 1) {
          membership = activeMemberships[0];
        } else if (activeMemberships.length > 1) {
          // Prefer verified active org if user belongs to multiple orgs without header
          const orgIds = activeMemberships.map((m) => m.organizationId);
          const verifiedOrg = await RecruiterOrganization.findOne({
            _id: { $in: orgIds },
            verificationStatus: 'VERIFIED'
          })
            .select('_id')
            .lean();
          membership =
            (verifiedOrg &&
              activeMemberships.find(
                (m) => m.organizationId.toString() === verifiedOrg._id.toString()
              )) ||
            activeMemberships[0];
        }
      }

      if (!membership) {
        const InstitutionMembership = require('../modules/identity/models/InstitutionMembership');
        const hasPlacementMembership = await InstitutionMembership.exists({
          userId,
          role: INSTITUTION_ROLES.PLACEMENT_HEAD,
          status: 'ACTIVE'
        });
        if (hasPlacementMembership) {
          throw createHttpError(
            'Forbidden: employer organization management is not available for institutional placement accounts',
            403
          );
        }
        throw createHttpError('Forbidden: active recruiter organization membership required', 403);
      }

      const organization = await RecruiterOrganization.findById(membership.organizationId).lean();
      if (!organization) {
        throw createHttpError('Recruiter organization not found', 404);
      }

      if (organization.verificationStatus === 'SUSPENDED' || organization.organizationStatus === 'SUSPENDED') {
        throw createHttpError('Recruiter organization is suspended', 403);
      }
      if (organization.organizationStatus === 'INACTIVE') {
        throw createHttpError('Recruiter organization is inactive', 403);
      }

      if (requireVerifiedOrg && organization.verificationStatus !== 'VERIFIED') {
        const err = createHttpError(
          'Your recruiter organization must be verified before performing this action',
          403
        );
        err.code = 'ORGANIZATION_NOT_VERIFIED';
        throw err;
      }

      const canonicalRole = normalizeRecruiterRole(membership.role);
      if (!canonicalRole) {
        throw createHttpError('Forbidden: invalid recruiter membership role', 403);
      }

      if (roles.length > 0 && !rbacService.satisfiesRecruiterRole(canonicalRole, roles)) {
        throw createHttpError(
          `Forbidden: requires recruiter role [${roles.join(', ')}]`,
          403
        );
      }

      const effectivePerms = rbacService.resolveRecruiterMembershipPermissions(membership);
      const explicitUserPerms = Array.isArray(req.user.grantedPermissions)
        ? req.user.grantedPermissions
        : [];
      const permSet = new Set([...effectivePerms, ...explicitUserPerms]);

      if (permissions.length > 0) {
        const passed = requireAllPermissions
          ? permissions.every((p) => permSet.has(p))
          : permissions.some((p) => permSet.has(p));
        if (!passed) {
          throw createHttpError(
            `Forbidden: missing required recruiter permission [${permissions.join(', ')}]`,
            403
          );
        }
      }

      req.recruiterMembership = membership;
      req.recruiterOrganization = organization;
      req.recruiterOrganizationId = organization._id.toString();
      req.recruiterRole = canonicalRole;
      req.recruiterPermissions = [...permSet];
      return next();
    } catch (err) {
      return next(err);
    }
  };
};

/**
 * Multi-role scoped authorization middleware for the For Recruiters & Opportunity Management domain.
 * Resolves live DB state without trusting client-supplied role/org/institution claims:
 * - PLATFORM_SUPER_ADMIN: platform-wide across all organizations & institutions
 * - PLATFORM_ADMIN: only if explicitly assigned recruitment.access & required permissions
 * - PLACEMENT_HEAD (and INSTITUTION_ADMIN only with explicit recruitment.access): strictly scoped to authorized institutions
 * - RECRUITER / RECRUITER_ADMIN: strictly scoped to active RecruiterOrganization & assigned permissions
 * - Blocks INDIVIDUAL_USER, STUDENT, INSTITUTION_TEACHER, INSTITUTION_MODERATOR, PLATFORM_SUPPORT
 */
const requireRecruitmentAccess = (options = {}) => {
  const {
    permissions = [],
    requireAllPermissions = false,
    requireVerifiedRecruiterOrg = false,
    allowPlatformAdminWithoutExplicitPerms = false
  } = options;

  const checkPerms = (permSet) => {
    if (permSet.has(PERMISSIONS.RECRUITMENT_MANAGE_ALL)) return true;
    if (!permissions || permissions.length === 0) return true;
    return requireAllPermissions
      ? permissions.every((p) => permSet.has(p))
      : permissions.some((p) => permSet.has(p));
  };

  return async (req, res, next) => {
    try {
      const userId = ensureUser(req);
      const platformRole = normalizePlatformRole(req.user.platformRole);

      // 1. Super Admin: platform-wide wildcard scope
      if (isSuperAdminRole(platformRole)) {
        const requestedOrgId = resolveRecruiterOrgIdFromRequest(req);
        const requestedInstId = resolveInstitutionIdFromRequest(req);
        if (requestedOrgId) {
          if (!mongoose.isValidObjectId(requestedOrgId)) {
            throw createHttpError('Invalid recruiter organization ID', 400);
          }
          const RecruiterOrganization = require('../modules/recruitment/models/RecruiterOrganization');
          const org = await RecruiterOrganization.findById(requestedOrgId).lean();
          if (!org) {
            throw createHttpError('Recruiter organization not found', 404);
          }
          req.recruiterOrganization = org;
          req.recruiterOrganizationId = org._id.toString();
        }
        req.recruitmentScope = {
          mode: 'PLATFORM_ALL',
          role: PLATFORM_ROLES.PLATFORM_SUPER_ADMIN,
          isPlatformWide: true,
          authorizedInstitutionIds: [],
          activeInstitutionId:
            requestedInstId && mongoose.isValidObjectId(requestedInstId) ? String(requestedInstId) : null,
          organizationId: req.recruiterOrganizationId || null,
          permissions: [...ALL_PERMISSIONS]
        };
        return next();
      }

      const effectivePlatformPerms = rbacService.getPlatformPermissions(req.user);
      const platformPermSet = new Set(effectivePlatformPerms);
      const explicitUserGranted = new Set(
        Array.isArray(req.user.grantedPermissions) ? req.user.grantedPermissions : []
      );
      const explicitUserRevoked = new Set(
        Array.isArray(req.user.revokedPermissions) ? req.user.revokedPermissions : []
      );

      // 2. Platform Admin (NO automatic global recruitment access — must have assigned permissions)
      if (platformRole === PLATFORM_ROLES.PLATFORM_ADMIN) {
        const hasRecruitAccess =
          allowPlatformAdminWithoutExplicitPerms ||
          platformPermSet.has(PERMISSIONS.RECRUITMENT_ACCESS) ||
          platformPermSet.has(PERMISSIONS.RECRUITMENT_MANAGE_ALL);

        if (!hasRecruitAccess || !checkPerms(platformPermSet)) {
          throw createHttpError(
            'Forbidden: Platform Admin requires explicitly assigned recruitment permissions for this action',
            403
          );
        }

        const requestedOrgId = resolveRecruiterOrgIdFromRequest(req);
        const requestedInstId = resolveInstitutionIdFromRequest(req);
        if (requestedOrgId) {
          if (!mongoose.isValidObjectId(requestedOrgId)) {
            throw createHttpError('Invalid recruiter organization ID', 400);
          }
          const RecruiterOrganization = require('../modules/recruitment/models/RecruiterOrganization');
          const org = await RecruiterOrganization.findById(requestedOrgId).lean();
          if (!org) {
            throw createHttpError('Recruiter organization not found', 404);
          }
          req.recruiterOrganization = org;
          req.recruiterOrganizationId = org._id.toString();
        }

        req.recruitmentScope = {
          mode: 'PLATFORM_SCOPED',
          role: PLATFORM_ROLES.PLATFORM_ADMIN,
          isPlatformWide: platformPermSet.has(PERMISSIONS.RECRUITMENT_MANAGE_ALL),
          authorizedInstitutionIds: [],
          activeInstitutionId:
            requestedInstId && mongoose.isValidObjectId(requestedInstId) ? String(requestedInstId) : null,
          organizationId: req.recruiterOrganizationId || null,
          permissions: [...platformPermSet]
        };
        return next();
      }

      // 3. Explicitly reject PLATFORM_SUPPORT from operational recruitment portal
      if (platformRole === PLATFORM_ROLES.PLATFORM_SUPPORT) {
        throw createHttpError('Forbidden: Platform Support does not have recruitment portal access', 403);
      }

      // 4. Institutional Placement Head (or Institution Admin with explicit recruitment.access grant)
      const Institution = require('../modules/identity/models/Institution');
      const InstitutionMembership = require('../modules/identity/models/InstitutionMembership');
      const rawInstMemberships = await InstitutionMembership.find({
        userId,
        status: 'ACTIVE'
      }).lean();
      const candidateInstIds = [...new Set(rawInstMemberships.map((m) => m.institutionId).filter(Boolean))];
      let instMemberships = rawInstMemberships;
      if (candidateInstIds.length > 0 && mongoose.connection.readyState === 1) {
        const activeInsts = await Institution.find({ _id: { $in: candidateInstIds }, status: 'ACTIVE' })
          .select('_id')
          .lean();
        const activeInstSet = new Set(activeInsts.map((i) => String(i._id)));
        instMemberships = rawInstMemberships.filter(
          (m) => m.institutionId && activeInstSet.has(String(m.institutionId))
        );
      }

      const hasExplicitInstAdminGrant =
        explicitUserGranted.has(PERMISSIONS.RECRUITMENT_ACCESS) &&
        !explicitUserRevoked.has(PERMISSIONS.RECRUITMENT_ACCESS);

      const placementMemberships = instMemberships.filter((m) => {
        const cRole = normalizeInstitutionRole(m.role);
        if (cRole === INSTITUTION_ROLES.PLACEMENT_HEAD) return true;
        if (cRole === INSTITUTION_ROLES.INSTITUTION_ADMIN && hasExplicitInstAdminGrant) return true;
        return false;
      });

      const requestedRecruiterOrgHeader = resolveRecruiterOrgIdFromRequest(req);
      const requestedInstId = resolveInstitutionIdFromRequest(req);

      // Prefer institutional placement path when user holds active placement scope and did not target a recruiter org
      const RecruiterMembership = require('../modules/recruitment/models/RecruiterMembership');
      const RecruiterOrganization = require('../modules/recruitment/models/RecruiterOrganization');

      if (placementMemberships.length > 0 && !requestedRecruiterOrgHeader) {
        const authorizedInstitutionIds = [
          ...new Set(placementMemberships.map((m) => String(m.institutionId)))
        ];

        if (requestedInstId) {
          if (
            !mongoose.isValidObjectId(requestedInstId) ||
            !authorizedInstitutionIds.includes(String(requestedInstId))
          ) {
            throw createHttpError(
              'Forbidden: you do not have placement authority for the requested institution',
              403
            );
          }
        }

        const activeInstId = requestedInstId
          ? String(requestedInstId)
          : authorizedInstitutionIds[0];
        const activeMembership = placementMemberships.find(
          (m) => String(m.institutionId) === activeInstId
        );
        const canonicalInstRole = normalizeInstitutionRole(activeMembership?.role);

        const permSet = new Set(
          canonicalInstRole === INSTITUTION_ROLES.PLACEMENT_HEAD ? PLACEMENT_HEAD_PERMISSIONS : []
        );
        for (const p of explicitUserGranted) {
          if (p !== PERMISSIONS.RECRUITMENT_MANAGE_ALL && p !== PERMISSIONS.PLATFORM_MANAGE_ADMINS) {
            permSet.add(p);
          }
        }
        for (const r of explicitUserRevoked) {
          permSet.delete(r);
        }

        if (!checkPerms(permSet)) {
          throw createHttpError(
            `Forbidden: missing required recruitment permission [${permissions.join(', ')}]`,
            403
          );
        }

        req.institutionId = activeInstId;
        req.institutionMembership = activeMembership;
        req.recruitmentScope = {
          mode: 'INSTITUTION_SCOPED',
          role: canonicalInstRole || INSTITUTION_ROLES.PLACEMENT_HEAD,
          isPlatformWide: false,
          authorizedInstitutionIds,
          activeInstitutionId: activeInstId,
          organizationId: null,
          permissions: [...permSet]
        };
        return next();
      }

      // 5. Recruiter / Recruiter Admin organization scope
      let membership = null;
      if (requestedRecruiterOrgHeader) {
        if (!mongoose.isValidObjectId(requestedRecruiterOrgHeader)) {
          throw createHttpError('Invalid recruiter organization ID', 400);
        }
        membership = await RecruiterMembership.findOne({
          userId,
          organizationId: requestedRecruiterOrgHeader,
          status: 'ACTIVE'
        }).lean();
      } else {
        const activeRecMemberships = await RecruiterMembership.find({
          userId,
          status: 'ACTIVE'
        })
          .sort({ createdAt: 1 })
          .lean();
        if (activeRecMemberships.length === 1) {
          membership = activeRecMemberships[0];
        } else if (activeRecMemberships.length > 1) {
          const orgIds = activeRecMemberships.map((m) => m.organizationId);
          const verifiedOrg = await RecruiterOrganization.findOne({
            _id: { $in: orgIds },
            verificationStatus: 'VERIFIED'
          })
            .select('_id')
            .lean();
          membership =
            (verifiedOrg &&
              activeRecMemberships.find(
                (m) => m.organizationId.toString() === verifiedOrg._id.toString()
              )) ||
            activeRecMemberships[0];
        }
      }

      if (!membership) {
        throw createHttpError(
          'Forbidden: authorized recruitment role (Super Admin, authorized Platform Admin, Placement Head, or Recruiter) required',
          403
        );
      }

      const organization = await RecruiterOrganization.findById(membership.organizationId).lean();
      if (!organization) {
        throw createHttpError('Recruiter organization not found', 404);
      }
      if (organization.verificationStatus === 'SUSPENDED' || organization.organizationStatus === 'SUSPENDED') {
        throw createHttpError('Recruiter organization is suspended', 403);
      }
      if (organization.organizationStatus === 'INACTIVE') {
        throw createHttpError('Recruiter organization is inactive', 403);
      }
      if (requireVerifiedRecruiterOrg && organization.verificationStatus !== 'VERIFIED') {
        const err = createHttpError(
          'Your recruiter organization must be verified before performing this action',
          403
        );
        err.code = 'ORGANIZATION_NOT_VERIFIED';
        throw err;
      }

      const canonicalRecRole = normalizeRecruiterRole(membership.role);
      if (!canonicalRecRole) {
        throw createHttpError('Forbidden: invalid recruiter membership role', 403);
      }

      const permSet = new Set(rbacService.resolveRecruiterMembershipPermissions(membership));
      for (const p of explicitUserGranted) {
        if (p !== PERMISSIONS.RECRUITMENT_MANAGE_ALL && p !== PERMISSIONS.PLATFORM_MANAGE_ADMINS) {
          permSet.add(p);
        }
      }
      for (const r of explicitUserRevoked) {
        permSet.delete(r);
      }

      if (!checkPerms(permSet)) {
        throw createHttpError(
          `Forbidden: missing required recruitment permission [${permissions.join(', ')}]`,
          403
        );
      }

      req.recruiterMembership = membership;
      req.recruiterOrganization = organization;
      req.recruiterOrganizationId = organization._id.toString();
      req.recruiterRole = canonicalRecRole;
      req.recruiterPermissions = [...permSet];
      req.recruitmentScope = {
        mode: 'RECRUITER_ORG_SCOPED',
        role: canonicalRecRole,
        isPlatformWide: false,
        authorizedInstitutionIds: [],
        activeInstitutionId: null,
        organizationId: organization._id.toString(),
        verificationStatus: organization.verificationStatus,
        permissions: [...permSet]
      };
      return next();
    } catch (err) {
      return next(err);
    }
  };
};

module.exports = {
  requireRole,
  requirePermission,
  requirePlatformRole,
  requireInstitutionRole,
  requireInstitutionAccess,
  requireOwnership,
  requireRecruiterAccess,
  requireRecruitmentAccess
};
