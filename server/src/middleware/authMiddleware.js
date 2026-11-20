const User = require('../models/User');
const { verifyAccessToken } = require('../utils/tokenUtils');

/**
 * Authentication middleware to verify JWT access tokens
 * Checks Authorization header Bearer token or cookies
 */
const authenticate = async (req, res, next) => {
  try {
    let token = null;

    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      token = authHeader.split(' ')[1];
    } else if (req.cookies && req.cookies.accessToken) {
      token = req.cookies.accessToken;
    }

    if (!token) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required. No token provided.'
      });
    }

    // Verify token
    let decoded;
    try {
      decoded = verifyAccessToken(token);
    } catch (err) {
      if (err.name === 'TokenExpiredError') {
        return res.status(401).json({
          success: false,
          message: 'Access token has expired'
        });
      }
      return res.status(401).json({
        success: false,
        message: 'Invalid access token'
      });
    }

    const userId = decoded.userId || decoded.sub;
    if (!userId) {
      return res.status(401).json({
        success: false,
        message: 'Invalid access token'
      });
    }

    // Check user existence and status
    const user = await User.findById(userId);
    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'User belonging to this token no longer exists'
      });
    }

    if (user.status !== 'ACTIVE') {
      return res.status(403).json({
        success: false,
        message: `Account is ${user.status.toLowerCase()}. Access denied.`
      });
    }

    // Attach user to request (preserve platform admin helper for tenant/document routes)
    user.isPlatformAdmin = user.platformRole === 'PLATFORM_ADMIN';
    req.user = user;
    next();
  } catch (error) {
    next(error);
  }
};

/**
 * Optional authentication: populates req.user if valid token provided, but does not block if absent
 */
const optionalAuthenticate = async (req, res, next) => {
  try {
    let token = null;

    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      token = authHeader.split(' ')[1];
    } else if (req.cookies && req.cookies.accessToken) {
      token = req.cookies.accessToken;
    }

    if (!token) {
      return next();
    }

    let decoded;
    try {
      decoded = verifyAccessToken(token);
    } catch {
      return next();
    }

    const userId = decoded.userId || decoded.sub;
    if (!userId) {
      return next();
    }

    const user = await User.findById(userId);
    if (user && user.status === 'ACTIVE') {
      user.isPlatformAdmin = user.platformRole === 'PLATFORM_ADMIN';
      req.user = user;
    }
    next();
  } catch {
    next();
  }
};

/**
 * Permit only platform administrators.
 */
const requirePlatformAdmin = (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({
      success: false,
      message: 'Authentication required'
    });
  }

  if (req.user.platformRole !== 'PLATFORM_ADMIN' && !req.user.isPlatformAdmin) {
    return res.status(403).json({
      success: false,
      message: 'Forbidden: platform admin access required'
    });
  }

  return next();
};

authenticate.authenticate = authenticate;
authenticate.optionalAuthenticate = optionalAuthenticate;
authenticate.authenticateToken = authenticate;
authenticate.requirePlatformAdmin = requirePlatformAdmin;

module.exports = authenticate;
