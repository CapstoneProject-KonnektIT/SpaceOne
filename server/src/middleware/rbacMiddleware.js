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
  ACCOUNT_TYPES,
  normalizePlatformRole,
  normalizeInstitutionRole,
  isPlatformAdminRole
} = require('../modules/rbac/roles');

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
      const scope = { institutionId, tenantId };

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

module.exports = {
  requireRole,
  requirePermission,
  requirePlatformRole,
  requireInstitutionRole,
  requireInstitutionAccess,
  requireOwnership
};
