const InstitutionMembership = require('../models/InstitutionMembership');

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
    if (req.user.platformRole === 'PLATFORM_ADMIN') {
      req.institution = {
        id: institutionId.toString(),
        role: 'PLATFORM_ADMIN'
      };
      return next();
    }

    // Verify active membership in MongoDB
    const membership = await InstitutionMembership.findOne({
      institutionId,
      userId: req.user._id,
      status: 'ACTIVE'
    });

    if (membership) {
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

    if (req.user && req.user.platformRole === 'PLATFORM_ADMIN') {
      return next();
    }

    if (allowedRoles.length > 0 && !allowedRoles.includes(req.institution.role)) {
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
