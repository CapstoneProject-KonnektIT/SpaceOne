/**
 * Role-based authorization middleware for platform roles (USER, PLATFORM_ADMIN)
 */
const authorizePlatformRole = (...allowedRoles) => {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required'
      });
    }

    if (!allowedRoles.includes(req.user.platformRole)) {
      return res.status(403).json({
        success: false,
        message: `Forbidden: requires platform role [${allowedRoles.join(', ')}]`
      });
    }

    next();
  };
};

module.exports = {
  authorizePlatformRole
};
