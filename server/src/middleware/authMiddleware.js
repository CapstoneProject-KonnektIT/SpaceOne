
const jwt = require('jsonwebtoken');
const User = require('../models/userModel');

// Create an HTTP error with a status code.
const createError = (message, statusCode) => {
    const error = new Error(message);
    error.statusCode = statusCode;
    return error;
};

// Verify the JWT and load the trusted user from MongoDB.
const authenticateToken = async (req, res, next) => {
    try {
        const authHeader = req.headers.authorization;

        if (!authHeader || !authHeader.startsWith('Bearer ')) {
            throw createError('Authentication required', 401);
        }

        const token = authHeader.slice(7).trim();

        if (!token) {
            throw createError('Authentication required', 401);
        }

        const secret = process.env.JWT_SECRET;

        if (!secret) {
            throw createError('Authentication configuration error', 500);
        }

        const payload = jwt.verify(token, secret);

        if (!payload.sub) {
            throw createError('Invalid authentication token', 401);
        }

        // Select only the fields we need; User has no global 'role' – that
        // lives on UserTenant.  A boolean 'isPlatformAdmin' flag can be added
        // to userModel.js when platform-admin accounts are introduced.
        const user = await User.findById(payload.sub)
            .select('_id accountStatus isPlatformAdmin');

        if (!user) {
            throw createError('Invalid authentication token', 401);
        }

        if (user.accountStatus !== 'active') {
            throw createError('This account is not active', 403);
        }

        req.user = {
            id: user._id.toString(),
            // Coerce to boolean so downstream guards can rely on a truthy check.
            isPlatformAdmin: Boolean(user.isPlatformAdmin),
        };

        return next();
    } catch (error) {
        if (
            error.name === 'JsonWebTokenError' ||
            error.name === 'TokenExpiredError' ||
            error.name === 'NotBeforeError'
        ) {
            return next(
                createError('Invalid or expired authentication token', 401)
            );
        }

        return next(error);
    }
};

// Permit only platform administrators.
// Relies on req.user.isPlatformAdmin set by authenticateToken above.
const requirePlatformAdmin = (req, res, next) => {
    if (!req.user) {
        return next(createError('Authentication required', 401));
    }

    if (!req.user.isPlatformAdmin) {
        return next(
            createError('Forbidden: platform admin access required', 403)
        );
    }

    return next();
};

module.exports = {
    authenticateToken,
    requirePlatformAdmin
};
