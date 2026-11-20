
const mongoose = require('mongoose');
const CustomField = require('../models/customFieldModel');

const ALLOWED_SCOPES = ['user', 'tenant', 'membership'];
const ALLOWED_OWNER_SCOPES = ['platform', 'tenant'];

const ALLOWED_FIELD_TYPES = [
    'text',
    'textarea',
    'number',
    'date',
    'url',
    'email',
    'boolean',
    'select',
    'multiSelect'
];

const ALLOWED_ROLES = [
    'student',
    'faculty',
    'tpo',
    'tenantAdmin'
];

// handling the error
const createError = (message, statusCode) => {
    const error = new Error(message);
    error.statusCode = statusCode;
    return error;
};

// create custom field
const createCustomField = async (
    name,
    key,
    scope,
    ownerScope = 'platform',
    tenantId,
    fieldType,
    isRequired = false,
    isActive = true,
    appliesToRoles = [],
    options = [],
    validation = {},
    description = '',
    createdBy
) => {
    // validate Name
    if (typeof name !== 'string' || !name.trim()) {
        throw createError("Invalid Name or Name not Entered", 400);
    }

    // validating the length of the name as it can exceed the length of 150
    if (name.trim().length > 150) {
        throw createError("Name exceeds the length of 150 letters including spaces", 400);
    }

    // validating the key
    if (typeof key !== 'string' || !key.trim()) {
        throw createError("Invalid key Entered !", 400);
    }

    // cleaning the key for further use/process in the logic
    const normalizedKey = key.trim().toLocaleLowerCase();

    // validating the length of the final normalized key it should not be greater than 50 letter
    if (normalizedKey.length > 50) {
        throw createError("Length of the key should be less than 50 !", 400);
    }

    // validating scope
    if (typeof scope !== 'string' || !ALLOWED_SCOPES.includes(scope)) {
        throw createError("Invalid Scope !!", 400);
    }

    // validating ownerScope
    if (typeof ownerScope !== 'string' || !ALLOWED_OWNER_SCOPES.includes(ownerScope)) {
        throw createError("Invalid Owner Scope !", 400);
    }

    // validated allowd fieldType
    if (typeof fieldType !== 'string' || !ALLOWED_FIELD_TYPES.includes(fieldType)) {
        throw createError("Invalid Field Type !", 400);
    }

    if (typeof isRequired !== 'boolean' || typeof isActive !== 'boolean') {
        throw createError('isRequired and isActive must be boolean values', 400);
    }

    if (ownerScope === 'tenant') {
        if (!tenantId || !mongoose.isValidObjectId(tenantId)) {
            throw createError('Valid tenant ID is required for tenant-owned fields', 400);
        }
    } else if (tenantId !== undefined && tenantId !== null) {
        throw createError('Platform-owned fields must not have a tenant ID', 400);
    }

    if (!Array.isArray(appliesToRoles)) {
        throw createError('appliesToRoles must be an array', 400);
    }

    if (scope !== 'membership' && appliesToRoles.length > 0) {
        throw createError('appliesToRoles is only valid for membership fields', 400);
    }

    if (!appliesToRoles.every(role => ALLOWED_ROLES.includes(role))) {
        throw createError('Invalid role in appliesToRoles', 400);
    }

    if (!Array.isArray(options)) {
        throw createError('Options must be an array', 400);
    }

    if (
        ['select', 'multiSelect'].includes(fieldType) &&
        (
            options.length === 0 ||
            options.some(option => typeof option !== 'string' || !option.trim())
        )
    ) {
        throw createError('Select fields require non-empty string options', 400);
    }

    if (
        !['select', 'multiSelect'].includes(fieldType) &&
        options.length > 0
    ) {
        throw createError('Options are only allowed for select field types', 400);
    }

    if (
        typeof description !== 'string' ||
        description.trim().length > 500
    ) {
        throw createError('Description must be a string of at most 500 characters', 400);
    }

    if (
        !validation ||
        typeof validation !== 'object' ||
        Array.isArray(validation)
    ) {
        throw createError('Validation must be an object', 400);
    }

    if (createdBy !== undefined && createdBy !== null &&
        !mongoose.isValidObjectId(createdBy)) {
        throw createError('Invalid createdBy user ID', 400);
    }

    try {
        return await CustomField.create({
            name: name.trim(),
            key: normalizedKey,
            scope,
            ownerScope,
            tenantId: ownerScope === 'tenant' ? tenantId : null,
            fieldType,
            isRequired,
            isActive,
            appliesToRoles,
            options: options.map(option => option.trim()),
            validation,
            description: description.trim(),
            createdBy: createdBy ?? null
        });
    } catch (error) {
        if (error.code === 11000) {
            throw createError('A custom field with this key already exists for this owner and scope', 409);
        }

        throw error;
    }

};

// gettting the custom field by ID
const getCustomFieldById = async (fieldId) => {
    if (!mongoose.isValidObjectId(fieldId)) {
        throw createError('Invalid custom field ID', 400);
    }

    const customField = await CustomField.findById(fieldId);

    if (!customField) {
        throw createError('Custom field not found', 404);
    }

    return customField;
};

// geeting customfield by scope,ownerscope,tenantId, isActive
const getCustomFields = async ({
    scope,
    ownerScope,
    tenantId,
    isActive,
} = {}) => {
    const filter = {};

    if (scope !== undefined) {
        if (!ALLOWED_SCOPES.includes(scope)) {
            throw createError('Invalid custom field scope', 400);
        }

        filter.scope = scope;
    }

    if (ownerScope !== undefined) {
        if (!ALLOWED_OWNER_SCOPES.includes(ownerScope)) {
            throw createError('Invalid owner scope', 400);
        }

        filter.ownerScope = ownerScope;
    }

    if (tenantId !== undefined) {
        if (!mongoose.isValidObjectId(tenantId)) {
            throw createError('Invalid tenant ID', 400);
        }

        filter.tenantId = tenantId;
    }

    if (isActive !== undefined) {
        if (typeof isActive !== 'boolean') {
            throw createError('isActive must be a boolean', 400);
        }

        filter.isActive = isActive;
    }

    return CustomField.find(filter).sort({ createdAt: -1 });
};

// updating the customFields
const updateCustomField = async (fieldId, updates) => {

    // validating the fieldId
    if (!mongoose.isValidObjectId(fieldId)) {
        throw createError("FieldId is invalid", 400);
    }

    // validating the updates
    if (!updates || typeof updates != 'object' || Array.isArray(updates)) {
        throw createError("Invalid Format for the updates", 400);
    }

    // Array of the allowed fields that cna updated
    const allowedFields = [
        'name',
        'isRequired',
        'isActive',
        'appliesToRoles',
        'options',
        'validation',
        'description',
    ]
    // array that will track the fields that needs to be updated
    const updateData = [];

    // getting the data that needs to be updated
    for (const field of allowedFields) {
        if (Object.prototype.hasOwnProperty.call(updates, field)) {
            updateData[field] = updates[field];
        }
    }

    // validating if any key have alength of 0
    if (Object.keys(updateData).length === 0) {
        throw createError('No valid fields provided for update', 400);
    }

    try {
        const customField = await CustomField.findById(fieldId);

        if (!customField) {
            throw createError('Custom field not found', 404);
        }

        Object.assign(customField, updateData);

        await customField.save();

        return customField;
    } catch (error) {
        if (error.code === 11000) {
            throw createError('A custom field with this key already exists', 409);
        }

        if (error.name === 'ValidationError') {
            throw createError(error.message, 400);
        }

        throw error;
    }
};


// delete teh custom field
const deleteCustomField = async (fieldId) => {
    if (!mongoose.isValidObjectId(fieldId)) {
        throw createError('Invalid custom field ID', 400);
    }

    const customField = await CustomField.findById(fieldId);

    if (!customField) {
        throw createError('Custom field not found', 404);
    }

    if (!customField.isActive) {
        throw createError('Custom field is already inactive', 400);
    }

    customField.isActive = false;

    await customField.save();

    return customField;
};

// get field by tenant
const getCustomFieldsByTenant = async (tenantId, scope) => {
    if (!mongoose.isValidObjectId(tenantId)) {
        throw createError('Invalid tenant ID', 400);
    }

    if (scope !== undefined && !ALLOWED_SCOPES.includes(scope)) {
        throw createError('Invalid custom field scope', 400);
    }

    const filter = {
        isActive: true,
        $or: [
            { ownerScope: 'platform', tenantId: null },
            { ownerScope: 'tenant', tenantId },
        ],
    };

    if (scope !== undefined) {
        filter.scope = scope;
    }

    return CustomField.find(filter).sort({ createdAt: -1 });
};

module.exports = {
    createCustomField,
    getCustomFieldById,
    getCustomFields,
    updateCustomField,
    deleteCustomField,
    getCustomFieldsByTenant,
};