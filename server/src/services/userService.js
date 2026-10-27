
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const User = require('../models/userModel');

const SALT_ROUNDS = 12;

// Standard application error with an HTTP status code for the controller.
const createError = (message, statusCode) => {
    const error = new Error(message);
    error.statusCode = statusCode;
    return error;
};

// Return only approved user fields. Never expose passwordHash.
const toSafeUser = (user) => {
    if (!user) return null;

    return {
        id: user._id.toString(),
        firstName: user.firstName,
        lastName: user.lastName,
        email: user.email,
        profilePicture: user.profilePicture,
        accountStatus: user.accountStatus,
        emailVerifiedAt: user.emailVerifiedAt,
        lastLoginAt: user.lastLoginAt,
        createdAt: user.createdAt,
        updatedAt: user.updatedAt
    };
};

// Generate a JWT using environment configuration.
// The payload uses the standard "sub" claim for the user's ID.
const createAccessToken = (user) => {
    const secret = process.env.JWT_SECRET;

    if (!secret) {
        throw createError(
            'JWT_SECRET is not configured',
            500
        );
    }

    return jwt.sign(
        { sub: user._id.toString() },
        secret,
        { expiresIn: process.env.JWT_EXPIRES_IN || '1d' }
    );
};

// REGISTER
const registerUser = async ({ firstName, lastName, email, password }) => {
    if (
        typeof firstName !== 'string' ||
        !firstName.trim() ||
        typeof email !== 'string' ||
        !email.trim() ||
        typeof password !== 'string' ||
        !password
    ) {
        throw createError(
            'First name, email, and password are required',
            400
        );
    }

    if (password.length < 8) {
        throw createError(
            'Password must be at least 8 characters long',
            400
        );
    }

    const normalizedEmail = email.trim().toLowerCase();

    const existingUser = await User.findOne({
        email: normalizedEmail
    });

    if (existingUser) {
        throw createError('Email is already registered', 409);
    }

    const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);

    try {
        const user = await User.create({
            firstName: firstName.trim(),
            lastName: typeof lastName === 'string' ? lastName.trim() : '',
            email: normalizedEmail,
            passwordHash
        });

        return toSafeUser(user);
    } catch (error) {
        // Handles a concurrent registration for the same email.
        if (error.code === 11000) {
            throw createError('Email is already registered', 409);
        }

        throw error;
    }
};

// LOGIN
const loginUser = async ({ email, password }) => {
    if (
        typeof email !== 'string' ||
        !email.trim() ||
        typeof password !== 'string' ||
        !password
    ) {
        throw createError('Email and password are required', 400);
    }

    const user = await User.findOne({
        email: email.trim().toLowerCase()
    }).select('+passwordHash');

    // Use the same error for an unknown email and a wrong password.
    if (!user) {
        throw createError('Invalid email or password', 401);
    }

    const passwordMatches = await bcrypt.compare(
        password,
        user.passwordHash
    );

    if (!passwordMatches) {
        throw createError('Invalid email or password', 401);
    }

    if (user.accountStatus !== 'active') {
        throw createError('This account is not active', 403);
    }

    const accessToken = createAccessToken(user);

    user.lastLoginAt = new Date();
    await user.save();

    return {
        user: toSafeUser(user),
        accessToken
    };
};

// READ: Get a user by ID.
const getUserById = async (userId) => {
    if (!userId) {
        throw createError('User ID is required', 400);
    }

    const user = await User.findById(userId);

    if (!user) {
        throw createError('User not found', 404);
    }

    return toSafeUser(user);
};

// UPDATE: Allow profile fields only.
// Account status, email, and password have separate rules.
const updateUserProfile = async (userId, updates) => {
    if (!userId) {
        throw createError('User ID is required', 400);
    }

    if (!updates || typeof updates !== 'object' || Array.isArray(updates)) {
        throw createError('Valid profile updates are required', 400);
    }

    const allowedFields = ['firstName', 'lastName', 'profilePicture'];
    const updateData = {};

    for (const field of allowedFields) {
        if (Object.prototype.hasOwnProperty.call(updates, field)) {
            if (typeof updates[field] !== 'string') {
                throw createError(`${field} must be a string`, 400);
            }

            updateData[field] = updates[field].trim();
        }
    }

    if (Object.keys(updateData).length === 0) {
        throw createError('No valid profile fields provided', 400);
    }

    const user = await User.findById(userId);

    if (!user) {
        throw createError('User not found', 404);
    }

    Object.assign(user, updateData);
    await user.save();

    return toSafeUser(user);
};

// DELETE: Disable the account instead of hard-deleting it.
// This helps preserve relationships with other records.
const disableUserAccount = async (userId) => {
    if (!userId) {
        throw createError('User ID is required', 400);
    }

    const user = await User.findById(userId);

    if (!user) {
        throw createError('User not found', 404);
    }

    user.accountStatus = 'disabled';
    await user.save();

    return toSafeUser(user);
};

module.exports = {
    registerUser,
    loginUser,
    getUserById,
    updateUserProfile,
    disableUserAccount
};
