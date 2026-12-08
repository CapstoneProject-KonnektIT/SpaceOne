
const mongoose = require('mongoose');

const tenantDocumentSchema = new mongoose.Schema(
    {
        // College or organization that owns this document
        tenantId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Tenant',
            required: true,
        },

        // Admin-managed document type
        documentTypeId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'DocumentType',
            required: true,
        },

        // Reference to the file in secure storage
        fileReference: {
            type: String,
            required: true,
            trim: true,
            maxlength: 1000,
        },

        storageKey: {
            type: String,
            trim: true,
            default: '',
            maxlength: 400,
        },

        storageProvider: {
            type: String,
            trim: true,
            default: '',
            maxlength: 40,
        },

        originalFileName: {
            type: String,
            trim: true,
            default: '',
            maxlength: 200,
        },

        mimeType: {
            type: String,
            trim: true,
            default: '',
            maxlength: 120,
        },

        sizeBytes: {
            type: Number,
            min: 0,
            default: 0,
        },

        // Current verification state
        verificationStatus: {
            type: String,
            enum: ['pending', 'verified', 'rejected'],
            default: 'pending',
            required: true,
        },

        // User who uploaded the document
        uploadedBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User',
            required: true,
        },

        // Authorized reviewer; empty until reviewed
        verifiedBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User',
            default: null,
        },

        // Time when verification was completed
        verifiedAt: {
            type: Date,
            default: null,
        },

        // Reason when the document is rejected
        rejectionReason: {
            type: String,
            trim: true,
            default: '',
            maxlength: 1000,
        },
    },
    {
        timestamps: true,
    }
);

// Helpful for finding documents by tenant and status
tenantDocumentSchema.index({
    tenantId: 1,
    verificationStatus: 1,
});

const TenantDocument =
    mongoose.models.TenantDocument ||
    mongoose.model('TenantDocument', tenantDocumentSchema);

module.exports = TenantDocument;
