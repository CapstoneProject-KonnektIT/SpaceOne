const Institution = require('../models/Institution');
const InstitutionMembership = require('../models/InstitutionMembership');
const { isPlatformAdminRole } = require('../modules/rbac/roles');
const { satisfiesInstitutionRole } = require('../modules/rbac/rbacService');

/**
 * Institution Context Middleware
 * Resolves active institution membership from X-Institution-Id header or URL parameters
 * Attaches req.institution = { id, role } without bloating JWT tokens
 */
const institutionContext = async (req, res, next) => {
  try {
    const institutionId =
      req.headers['x-institution-id'] ||
      req.params.institutionId ||
      req.query.institutionId;

    if (!institutionId) {
      req.institution = null;
      return next();
    }

    if (!req.user) {
      req.institution = null;
      return next();
    }

    // Platform Admins have full access
    if (isPlatformAdminRole(req.user.platformRole)) {
      req.institution = {
        id: institutionId.toString(),
        role: req.user.platformRole
      };
      return next();
    }

    // Verify active membership and active institution in MongoDB
    const [institution, membership] = await Promise.all([
      Institution.findById(institutionId).select('status').lean(),
      InstitutionMembership.findOne({
        institutionId,
        userId: req.user._id,
        status: 'ACTIVE'
      })
    ]);

    if (institution && institution.status === 'ACTIVE' && membership) {
      req.institution = {
        id: membership.institutionId.toString(),
        role: membership.role
      };
    } else {
      req.institution = null;
    }

    next();
  } catch (error) {
    next(error);
  }
};

/**
 * Guard that enforces that the caller has an active membership with one of the allowed roles
 */
const requireMembershipRole = (...allowedRoles) => {
  return (req, res, next) => {
    if (!req.institution) {
      return res.status(403).json({
        success: false,
        message: 'Active institution membership required. Please supply a valid X-Institution-Id header.'
      });
    }

    if (req.user && isPlatformAdminRole(req.user.platformRole)) {
      return next();
    }

    if (allowedRoles.length > 0 && !satisfiesInstitutionRole(req.institution.role, allowedRoles)) {
      return res.status(403).json({
        success: false,
        message: `Forbidden: requires institution role [${allowedRoles.join(', ')}]`
      });
    }

    next();
  };
};

module.exports = {
  institutionContext,
  requireMembershipRole
};
