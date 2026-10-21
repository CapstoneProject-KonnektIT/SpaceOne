
const mongoose = require('mongoose');

const membershipRoles = [
    'student',
    'faculty',
    'tpo',
    'tenantAdmin',
];

const customFieldSchema = new mongoose.Schema(
    {
        name: {
            type: String,
            required: true,
            trim: true,
            maxlength: 150,
        },

        key: {
            type: String,
            required: true,
            lowercase: true,
            trim: true,
            maxlength: 100,
            match: /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
        },

        // Entity where the value belongs
        scope: {
            type: String,
            enum: ['user', 'tenant', 'membership'],
            required: true,
        },

        // Who owns/defines this field
        ownerScope: {
            type: String,
            enum: ['platform', 'tenant'],
            required: true,
            default: 'platform',
        },

        tenantId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Tenant',
            default: null,
            validate: {
                validator: function (value) {
                    if (this.ownerScope === 'tenant') {
                        return value != null;
                    }

                    return value == null;
                },
                message:
                    'Platform fields must not have tenantId; tenant-owned fields must have one.',
            },
        },

        // Roles this membership field applies to.
        // Empty array means all membership roles.
        appliesToRoles: {
            type: [
                {
                    type: String,
                    enum: membershipRoles,
                },
            ],
            default: [],
            validate: {
                validator: function (roles) {
                    return (
                        this.scope === 'membership' ||
                        roles.length === 0
                    );
                },
                message:
                    'appliesToRoles can only be used with membership-scoped fields.',
            },
        },

        fieldType: {
            type: String,
            enum: [
                'text',
                'textarea',
                'number',
                'date',
                'url',
                'email',
                'boolean',
                'select',
                'multiSelect',
            ],
            required: true,
        },

        isRequired: {
            type: Boolean,
            default: false,
            required: true,
        },

        isActive: {
            type: Boolean,
            default: true,
            required: true,
        },

        options: {
            type: [String],
            default: [],
            validate: {
                validator: function (options) {
                    if (
                        this.fieldType === 'select' ||
                        this.fieldType === 'multiSelect'
                    ) {
                        return options.length > 0;
                    }

                    return options.length === 0;
                },
                message:
                    'select/multiSelect fields need options; other field types must not have options.',
            },
        },

        validation: {
            type: mongoose.Schema.Types.Mixed,
            default: () => ({}),
        },

        description: {
            type: String,
            trim: true,
            default: '',
            maxlength: 500,
        },

        createdBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User',
            default: null,
        },
    },
    {
        timestamps: true,
    }
);

customFieldSchema.index(
    { ownerScope: 1, tenantId: 1, scope: 1, key: 1 },
    {
        unique: true,
        name: 'unique_custom_field_key_per_owner',
    }
);

const CustomField =
    mongoose.models.CustomField ||
    mongoose.model('CustomField', customFieldSchema);

module.exports = CustomField;
