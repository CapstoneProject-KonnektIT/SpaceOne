
const mongoose = require('mongoose');

const tenantSchema = new mongoose.Schema(
    {
        // Basic identity
        institutionId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Institution',
            default: null,
            index: true,
        },

        name: {
            type: String,
            required: true,
            trim: true,
            maxlength: 150,
        },

        slug: {
            type: String,
            required: true,
            unique: true,
            lowercase: true,
            trim: true,
            match: /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
            maxlength: 100,
        },

        tenantType: {
            type: String,
            enum: ['college', 'university', 'organization'],
            required: true,
        },

        // Account status, separate from verification
        status: {
            type: String,
            enum: ['active', 'suspended'],
            default: 'active',
            required: true,
        },

        // Official contact information
        email: {
            type: String,
            lowercase: true,
            trim: true,
            maxlength: 254,
            default: '',
        },

        website: {
            type: String,
            trim: true,
            default: '',
            maxlength: 2048,
        },

        contactPersonName: {
            type: String,
            trim: true,
            default: '',
            maxlength: 150,
        },

        contactPersonEmail: {
            type: String,
            lowercase: true,
            trim: true,
            default: '',
            maxlength: 254,
        },

        contactPersonPhone: {
            type: String,
            trim: true,
            default: '',
            maxlength: 30,
        },

        // Location
        address: {
            type: String,
            trim: true,
            default: '',
            maxlength: 500,
        },

        city: {
            type: String,
            trim: true,
            default: '',
            maxlength: 100,
        },

        state: {
            type: String,
            trim: true,
            default: '',
            maxlength: 100,
        },

        country: {
            type: String,
            trim: true,
            default: '',
            maxlength: 100,
        },

        postalCode: {
            type: String,
            trim: true,
            default: '',
            maxlength: 20,
        },

        // Branding
        logoUrl: {
            type: String,
            trim: true,
            default: '',
            maxlength: 2048,
        },

        description: {
            type: String,
            trim: true,
            default: '',
            maxlength: 2000,
        },

        // Verification lifecycle
        verificationStatus: {
            type: String,
            enum: ['unverified', 'pending', 'verified', 'rejected'],
            default: 'unverified',
            required: true,
        },

        verifiedAt: {
            type: Date,
            default: null,
        },

        verifiedBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User',
            default: null,
        },
    },
    {
        timestamps: true,
    }
);

const Tenant =
    mongoose.models.Tenant ||
    mongoose.model('Tenant', tenantSchema);

module.exports = Tenant;
