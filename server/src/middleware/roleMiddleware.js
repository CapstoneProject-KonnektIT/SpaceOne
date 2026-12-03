const mongoose = require('mongoose');
const UserTenant = require('../models/userTenantModel');
const rbacService = require('../modules/rbac/rbacService');
const { isSuperAdminRole } = require('../modules/rbac/roles');
const { requireRole: centralRequireRole } = require('./rbacMiddleware');

const createError = (message, statusCode) => {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
};

const ensureAuthenticated = (req) => {
  if (!req.user || (!req.user.id && !req.user._id)) {
    throw createError('Authentication required', 401);
  }
};

/**
 * Role-based authorization middleware for platform roles
 */
const authorizePlatformRole = (...allowedRoles) => {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required'
      });
    }

    if (!rbacService.satisfiesPlatformRole(req.user.platformRole, allowedRoles)) {
      return res.status(403).json({
        success: false,
        message: `Forbidden: requires platform role [${allowedRoles.join(', ')}]`
      });
    }

    next();
  };
};

/**
 * Global role guard backed by central RBAC normalization
 */
const requireRole = (...roles) => centralRequireRole(...roles);

/**
 * Verifies the authenticated user has an active membership in req.params.tenantId
 */
const requireTenantMembership = async (req, res, next) => {
  try {
    ensureAuthenticated(req);

    const { tenantId } = req.params;

    if (!tenantId || !mongoose.isValidObjectId(tenantId)) {
      throw createError('Valid tenant ID is required in the URL', 400);
    }

    if (
      isSuperAdminRole(req.user.platformRole) &&
      (!req.user.status || req.user.status === 'ACTIVE')
    ) {
      req.membership = {
        userId: req.user._id || req.user.id,
        tenantId,
        role: 'tenantAdmin',
        membershipStatus: 'active',
        isSuperAdminOverride: true
      };
      return next();
    }

    const membership = await UserTenant.findOne({
      userId: req.user.id || req.user._id.toString(),
      tenantId,
      membershipStatus: 'active'
    });

    if (!membership) {
      throw createError(
        'You do not have an active membership in this tenant',
        403
      );
    }

    req.membership = membership;

    return next();
  } catch (err) {
    return next(err);
  }
};

/**
 * Guards a route so only members with one of the given tenant-level roles may proceed.
 */
const requireTenantRole = (...roles) => (req, res, next) => {
  try {
    if (
      req.user &&
      isSuperAdminRole(req.user.platformRole) &&
      (!req.user.status || req.user.status === 'ACTIVE')
    ) {
      return next();
    }
    if (!req.membership) {
      throw createError('Membership context not established', 500);
    }

    const rawMatch = roles.includes(req.membership.role);
    const normalizedMatch = rbacService.satisfiesInstitutionRole(req.membership.role, roles, { exact: true });
    if (!rawMatch && !normalizedMatch) {
      throw createError(
        `Forbidden: one of [${roles.join(', ')}] tenant role required`,
        403
      );
    }

    return next();
  } catch (err) {
    return next(err);
  }
};

const requireTenantAdmin = requireTenantRole('tenantAdmin');
const requireTpo = requireTenantRole('tpo');
const requireTpoOrAdmin = requireTenantRole('tpo', 'tenantAdmin');
const requireFacultyOrAbove = requireTenantRole('faculty', 'tpo', 'tenantAdmin');

module.exports = {
  authorizePlatformRole,
  requireRole,
  requireTenantMembership,
  requireTenantRole,
  requireTenantAdmin,
  requireTpo,
  requireTpoOrAdmin,
  requireFacultyOrAbove
};
