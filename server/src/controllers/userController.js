
const userService = require('../services/userService');

// Create an application error for HTTP-level validation.
const createError = (message, statusCode) => {
    const error = new Error(message);
    error.statusCode = statusCode;
    return error;
};

// Validate that the request body is a plain JSON object.
const validateRequestBody = (body) => {
    if (
        !body ||
        typeof body !== 'object' ||
        Array.isArray(body)
    ) {
        throw createError(
            'Request body must be a valid JSON object',
            400
        );
    }
};

// Get the authenticated user's ID from the auth middleware.
const getAuthenticatedUserId = (req) => {
    if (!req.user || !req.user.id) {
        throw createError('Authentication required', 401);
    }

    return req.user.id;
};

// Prevent access to another user's account.
const ensureSelfAccess = (req, targetUserId) => {
    const authenticatedUserId = getAuthenticatedUserId(req);

    if (targetUserId && targetUserId !== authenticatedUserId) {
        throw createError(
            'You do not have permission to access this account',
            403
        );
    }

    return authenticatedUserId;
};

// Register a new user.
const register = async (req, res, next) => {
    try {
        validateRequestBody(req.body);

        const { firstName, lastName, email, password } = req.body;

        const user = await userService.registerUser({
            firstName,
            lastName,
            email,
            password
        });

        return res.status(201).json({
            success: true,
            message: 'User registered successfully',
            data: user
        });
    } catch (error) {
        return next(error);
    }
};

// Log in an existing user.
const login = async (req, res, next) => {
    try {
        validateRequestBody(req.body);

        const { email, password } = req.body;

        const result = await userService.loginUser({
            email,
            password
        });

        return res.status(200).json({
            success: true,
            message: 'Login successful',
            data: result
        });
    } catch (error) {
        return next(error);
    }
};

// Retrieve the authenticated user's profile.
const getUser = async (req, res, next) => {
    try {
        const userId = ensureSelfAccess(req, req.params?.id);

        const user = await userService.getUserById(userId);

        return res.status(200).json({
            success: true,
            message: 'User profile retrieved successfully',
            data: user
        });
    } catch (error) {
        return next(error);
    }
};

// Update the authenticated user's profile.
const updateProfile = async (req, res, next) => {
    try {
        validateRequestBody(req.body);

        const userId = ensureSelfAccess(req, req.params?.id);

        const user = await userService.updateUserProfile(
            userId,
            req.body
        );

        return res.status(200).json({
            success: true,
            message: 'User profile updated successfully',
            data: user
        });
    } catch (error) {
        return next(error);
    }
};

// Disable the authenticated user's account.
const disableAccount = async (req, res, next) => {
    try {
        const userId = ensureSelfAccess(req, req.params?.id);

        const user = await userService.disableUserAccount(userId);

        return res.status(200).json({
            success: true,
            message: 'User account disabled successfully',
            data: user
        });
    } catch (error) {
        return next(error);
    }
};

module.exports = {
    register,
    login,
    getUser,
    updateProfile,
    disableAccount
};
