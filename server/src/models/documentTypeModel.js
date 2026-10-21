
const mongoose = require('mongoose');

const documentTypeSchema = new mongoose.Schema(
    {
        // Human-readable document name
        name: {
            type: String,
            required: true,
            trim: true,
            maxlength: 150,
        },

        // Stable identifier, e.g. registration-certificate
        key: {
            type: String,
            required: true,
            lowercase: true,
            trim: true,
            maxlength: 100,
            match: /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
        },

        // Who owns this document type?
        scope: {
            type: String,
            enum: ['platform', 'tenant'],
            required: true,
        },

        // Required for tenant-specific types; null for global types
        tenantId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Tenant',
            default: null,
            validate: {
                validator: function (value) {
                    if (this.scope === 'platform') {
                        return value == null;
                    }

                    if (this.scope === 'tenant') {
                        return value != null;
                    }

                    return true;
                },
                message:
                    'Platform types must not have a tenantId; tenant types must have one.',
            },
        },

        // Whether this document is mandatory
        isRequired: {
            type: Boolean,
            default: false,
            required: true,
        },

        // Allows admins to disable a type without deleting its history
        isActive: {
            type: Boolean,
            default: true,
            required: true,
        },

        // Optional instructions for the uploader
        description: {
            type: String,
            trim: true,
            default: '',
            maxlength: 500,
        },
    },
    {
        timestamps: true,
    }
);

// Same key cannot be duplicated within the same scope and tenant
documentTypeSchema.index(
    { scope: 1, tenantId: 1, key: 1 },
    { unique: true, name: 'unique_document_type_key_per_scope' }
);

const DocumentType =
    mongoose.models.DocumentType ||
    mongoose.model('DocumentType', documentTypeSchema);

module.exports = DocumentType;
