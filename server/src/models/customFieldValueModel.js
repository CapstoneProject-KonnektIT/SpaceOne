
const mongoose = require('mongoose');

const customFieldValueSchema = new mongoose.Schema(
    {
        // The field definition this value belongs to
        customFieldId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'CustomField',
            required: true,
        },

        // The entity that owns this value
        targetType: {
            type: String,
            enum: ['user', 'tenant', 'membership'],
            required: true,
        },

        // ID of the User, Tenant, or UserTenant document
        targetId: {
            type: mongoose.Schema.Types.ObjectId,
            required: true,
        },

        // Typed value storage: use only the slot matching the field type
        textValue: {
            type: String,
            trim: true,
        },

        numberValue: {
            type: Number,
        },

        dateValue: {
            type: Date,
        },

        booleanValue: {
            type: Boolean,
        },

        arrayValue: {
            type: [String],
            default: undefined,
        },
    },
    {
        timestamps: true,
    }
);

// Require exactly one typed value per document.
customFieldValueSchema.pre('validate', function () {
    const valueFields = [
        'textValue',
        'numberValue',
        'dateValue',
        'booleanValue',
        'arrayValue',
    ];

    const populatedFields = valueFields.filter(
        (field) => this[field] !== undefined && this[field] !== null
    );

    if (populatedFields.length !== 1) {
        this.invalidate(
            'textValue',
            'Exactly one typed value field must be provided.'
        );
    }
});

// One value per custom field for each target entity.
customFieldValueSchema.index(
    { customFieldId: 1, targetType: 1, targetId: 1 },
    {
        unique: true,
        name: 'unique_custom_field_value_per_target',
    }
);

const CustomFieldValue =
    mongoose.models.CustomFieldValue ||
    mongoose.model('CustomFieldValue', customFieldValueSchema);

module.exports = CustomFieldValue;
