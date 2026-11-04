
const mongoose = require('mongoose');

const userSchema = new mongoose.Schema(
    {
        // Basic identity
        firstName: {
            type: String,
            required: true,
            trim: true,
            maxlength: 50,
        },

        lastName: {
            type: String,
            trim: true,
            maxlength: 50,
            default: '',
        },

        // Global account email
        email: {
            type: String,
            required: true,
            unique: true,
            lowercase: true,
            trim: true,
            maxlength: 254,
        },

        // Store a password hash, never the plain password
        passwordHash: {
            type: String,
            required: true,
            select: false,
        },

        // Optional profile picture URL
        profilePicture: {
            type: String,
            default: '',
            trim: true,
        },

        // Global account status
        accountStatus: {
            type: String,
            enum: ['active', 'suspended', 'disabled'],
            default: 'active',
            required: true,
        },

        // Email verification timestamp
        emailVerifiedAt: {
            type: Date,
            default: null,
        },

        // Last successful login timestamp
        lastLoginAt: {
            type: Date,
            default: null,
        },

        // Platform-level super-admin flag.
        // Set manually in the database; never exposed through public APIs.
        isPlatformAdmin: {
            type: Boolean,
            default: false,
        },
    },
    {
        timestamps: true,
    }
);

// Reuse the model if it is already registered
const User =
    mongoose.models.User ||
    mongoose.model('User', userSchema);

module.exports = User;
