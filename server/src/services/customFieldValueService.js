
const mongoose = require('mongoose');

const CustomField = require('../models/customFieldModel');
const CustomFieldValue = require('../models/customFieldValueModel');

const ALLOWED_TARGET_TYPES = [
    'user',
    'tenant',
    'membership',
];

const TYPED_VALUE_FIELDS = [
    'textValue',
    'numberValue',
    'dateValue',
    'booleanValue',
    'arrayValue',
];

const createError = (message, statusCode) => {
    const error = new Error(message);
    error.statusCode = statusCode;
    return error;
};

// Validate input and build the correct typed value.
const validateAndBuildValueData = async ({
    customFieldId,
    targetType,
    targetId,
    value,
}) => {
    if (!mongoose.isValidObjectId(customFieldId)) {
        throw createError('Invalid custom field ID', 400);
    }

    if (!ALLOWED_TARGET_TYPES.includes(targetType)) {
        throw createError('Invalid target type', 400);
    }

    if (!mongoose.isValidObjectId(targetId)) {
        throw createError('Invalid target ID', 400);
    }

    const customField = await CustomField.findById(customFieldId);

    if (!customField) {
        throw createError('Custom field not found', 404);
    }

    if (!customField.isActive) {
        throw createError('Custom field is inactive', 400);
    }

    if (customField.scope !== targetType) {
        throw createError(
            'Custom field scope does not match target type',
            400
        );
    }

    const isEmpty =
        value === undefined ||
        value === null ||
        (typeof value === 'string' && value.trim() === '') ||
        (Array.isArray(value) && value.length === 0);

    if (customField.isRequired && isEmpty) {
        throw createError('This custom field is required', 400);
    }

    const valueData = {
        customFieldId: customField._id,
        targetType,
        targetId,
    };

    switch (customField.fieldType) {
        case 'text':
        case 'textarea':
        case 'url':
        case 'email':
            if (typeof value !== 'string' || (customField.isRequired && !value.trim())) {
                throw createError('Value must be a non-empty string', 400);
            }

            valueData.textValue = value;
            break;

        case 'number':
            if (typeof value !== 'number' || !Number.isFinite(value)) {
                throw createError('Value must be a valid number', 400);
            }

            valueData.numberValue = value;
            break;

        case 'date': {
            if (typeof value !== 'string' && !(value instanceof Date)) {
                throw createError('Value must be a valid date', 400);
            }

            const parsedDate = new Date(value);

            if (Number.isNaN(parsedDate.getTime())) {
                throw createError('Value must be a valid date', 400);
            }

            valueData.dateValue = parsedDate;
            break;
        }

        case 'boolean':
            if (typeof value !== 'boolean') {
                throw createError('Value must be true or false', 400);
            }

            valueData.booleanValue = value;
            break;

        case 'select':
            if (
                typeof value !== 'string' ||
                !customField.options.includes(value)
            ) {
                throw createError('Value is not an allowed option', 400);
            }

            // Store single-select as a one-element array.
            valueData.arrayValue = [value];
            break;

        case 'multiSelect':
            if (
                !Array.isArray(value) ||
                value.length === 0 ||
                !value.every(
                    (item) =>
                        typeof item === 'string' &&
                        customField.options.includes(item)
                )
            ) {
                throw createError(
                    'Value must be a non-empty array of allowed options',
                    400
                );
            }

            if (new Set(value).size !== value.length) {
                throw createError('Duplicate options are not allowed', 400);
            }

            valueData.arrayValue = value;
            break;

        default:
            throw createError('Unsupported custom field type', 400);
    }

    return valueData;
};

// Replace the old typed value instead of leaving stale values behind.
const applyValueData = (document, valueData) => {
    for (const field of TYPED_VALUE_FIELDS) {
        document.set(field, undefined);
    }

    document.set('customFieldId', valueData.customFieldId);
    document.set('targetType', valueData.targetType);
    document.set('targetId', valueData.targetId);

    for (const field of TYPED_VALUE_FIELDS) {
        if (Object.prototype.hasOwnProperty.call(valueData, field)) {
            document.set(field, valueData[field]);
        }
    }

    return document;
};

// Convert known database validation errors to client errors.
const handleDatabaseError = (error) => {
    if (error.statusCode) {
        throw error;
    }

    if (error.code === 11000) {
        throw createError(
            'A value already exists for this custom field and target',
            409
        );
    }

    if (
        error.name === 'ValidationError' ||
        error.name === 'CastError'
    ) {
        throw createError(error.message, 400);
    }

    throw error;
};

// Create a value or replace the existing value for the same target.
const setCustomFieldValue = async (input) => {
    const valueData = await validateAndBuildValueData(input);

    const filter = {
        customFieldId: valueData.customFieldId,
        targetType: valueData.targetType,
        targetId: valueData.targetId,
    };

    try {
        let document = await CustomFieldValue.findOne(filter);

        if (document) {
            applyValueData(document, valueData);
            await document.save();
            return document;
        }

        document = new CustomFieldValue(valueData);

        try {
            await document.save();
            return document;
        } catch (error) {
            // Another request may have inserted the same unique key.
            if (error.code !== 11000) {
                throw error;
            }

            document = await CustomFieldValue.findOne(filter);

            if (!document) {
                throw error;
            }

            applyValueData(document, valueData);
            await document.save();

            return document;
        }
    } catch (error) {
        handleDatabaseError(error);
    }
};

// Fetch one custom field value for a target.
const getCustomFieldValue = async ({
    customFieldId,
    targetType,
    targetId,
}) => {
    if (!mongoose.isValidObjectId(customFieldId)) {
        throw createError('Invalid custom field ID', 400);
    }

    if (!ALLOWED_TARGET_TYPES.includes(targetType)) {
        throw createError('Invalid target type', 400);
    }

    if (!mongoose.isValidObjectId(targetId)) {
        throw createError('Invalid target ID', 400);
    }

    const customFieldValue = await CustomFieldValue.findOne({
        customFieldId,
        targetType,
        targetId,
    });

    if (!customFieldValue) {
        throw createError('Custom field value not found', 404);
    }

    return customFieldValue;
};

// Fetch all custom field values belonging to a target.
const getCustomFieldValuesByTarget = async ({
    targetType,
    targetId,
}) => {
    if (!ALLOWED_TARGET_TYPES.includes(targetType)) {
        throw createError('Invalid target type', 400);
    }

    if (!mongoose.isValidObjectId(targetId)) {
        throw createError('Invalid target ID', 400);
    }

    return CustomFieldValue.find({
        targetType,
        targetId,
    }).sort({ createdAt: -1 });
};

// Update an existing value only; never create a missing record.
const updateCustomFieldValue = async (input) => {
    const valueData = await validateAndBuildValueData(input);

    const filter = {
        customFieldId: valueData.customFieldId,
        targetType: valueData.targetType,
        targetId: valueData.targetId,
    };

    try {
        const document = await CustomFieldValue.findOne(filter);

        if (!document) {
            throw createError('Custom field value not found', 404);
        }

        applyValueData(document, valueData);

        await document.save();

        return document;
    } catch (error) {
        handleDatabaseError(error);
    }
};

// Permanently delete one target's value, not the field definition.
const deleteCustomFieldValue = async ({
    customFieldId,
    targetType,
    targetId,
}) => {
    if (!mongoose.isValidObjectId(customFieldId)) {
        throw createError('Invalid custom field ID', 400);
    }

    if (!ALLOWED_TARGET_TYPES.includes(targetType)) {
        throw createError('Invalid target type', 400);
    }

    if (!mongoose.isValidObjectId(targetId)) {
        throw createError('Invalid target ID', 400);
    }

    const deletedValue = await CustomFieldValue.findOneAndDelete({
        customFieldId,
        targetType,
        targetId,
    });

    if (!deletedValue) {
        throw createError('Custom field value not found', 404);
    }

    return deletedValue;
};

module.exports = {
    setCustomFieldValue,
    getCustomFieldValue,
    getCustomFieldValuesByTarget,
    updateCustomFieldValue,
    deleteCustomFieldValue,
};
