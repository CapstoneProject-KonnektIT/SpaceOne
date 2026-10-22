const InstitutionMembership = require('../models/InstitutionMembership');

/**
 * Middleware to check membership and role within a specific institution
 * Never relies on client-supplied claims in tokens; checks database directly.
 */
const authorizeInstitution = (allowedRoles = []) => {
  return async (req, res, next) => {
    try {
      if (!req.user) {
        return res.status(401).json({
          success: false,
          message: 'Authentication required'
        });
      }

      // Platform administrators have global privileges
      if (req.user.platformRole === 'PLATFORM_ADMIN') {
        return next();
      }

      const institutionId = req.params.institutionId;
      if (!institutionId) {
        return res.status(400).json({
          success: false,
          message: 'Institution ID is required in URL parameters'
        });
      }

      const membership = await InstitutionMembership.findOne({
        institutionId,
        userId: req.user._id,
        status: 'ACTIVE'
      });

      if (!membership) {
        return res.status(403).json({
          success: false,
          message: 'You are not an active member of this institution'
        });
      }

      if (allowedRoles.length > 0 && !allowedRoles.includes(membership.role)) {
        return res.status(403).json({
          success: false,
          message: `Forbidden: requires institution role [${allowedRoles.join(', ')}]`
        });
      }

      req.institutionMembership = membership;
      next();
    } catch (error) {
      next(error);
    }
  };
};

module.exports = {
  authorizeInstitution
};
