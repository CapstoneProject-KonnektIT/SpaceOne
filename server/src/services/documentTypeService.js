
const mongoose = require('mongoose');
const DocumentType = require('../models/documentTypeModel');

const ALLOWED_SCOPES = ['platform', 'tenant'];

const createError = (message, statusCode) => {
    const error = new Error(message);
    error.statusCode = statusCode;
    return error;
};

const handleDatabaseError = (error) => {
    if (error.statusCode) {
        throw error;
    }

    if (error.code === 11000) {
        throw createError(
            'A document type with this key already exists in this scope',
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

// Create a document type.
const createDocumentType = async ({
    name,
    key,
    scope,
    tenantId,
    isRequired = false,
    isActive = true,
    description = '',
}) => {
    if (typeof name !== 'string' || !name.trim() || name.trim().length > 150) {
        throw createError('Name must be a non-empty string of at most 150 characters', 400);
    }

    if (
        typeof key !== 'string' ||
        !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(key.trim().toLowerCase()) ||
        key.trim().length > 100
    ) {
        throw createError('Invalid document type key', 400);
    }

    if (!ALLOWED_SCOPES.includes(scope)) {
        throw createError('Invalid document type scope', 400);
    }

    if (scope === 'tenant' && !mongoose.isValidObjectId(tenantId)) {
        throw createError('A valid tenant ID is required for tenant scope', 400);
    }

    if (scope === 'platform' && tenantId != null) {
        throw createError('Platform document types cannot have a tenant ID', 400);
    }

    if (typeof isRequired !== 'boolean' || typeof isActive !== 'boolean') {
        throw createError('isRequired and isActive must be booleans', 400);
    }

    if (typeof description !== 'string' || description.length > 500) {
        throw createError('Description must be a string of at most 500 characters', 400);
    }

    try {
        return await DocumentType.create({
            name: name.trim(),
            key: key.trim().toLowerCase(),
            scope,
            tenantId: scope === 'tenant' ? tenantId : null,
            isRequired,
            isActive,
            description: description.trim(),
        });
    } catch (error) {
        handleDatabaseError(error);
    }
};

// Fetch a document type by ID.
const getDocumentTypeById = async (documentTypeId) => {
    if (!mongoose.isValidObjectId(documentTypeId)) {
        throw createError('Invalid document type ID', 400);
    }

    const documentType = await DocumentType.findById(documentTypeId);

    if (!documentType) {
        throw createError('Document type not found', 404);
    }

    return documentType;
};

// List document types using optional filters.
const getDocumentTypes = async ({
    scope,
    tenantId,
    isActive,
} = {}) => {
    const filter = {};

    if (scope !== undefined) {
        if (!ALLOWED_SCOPES.includes(scope)) {
            throw createError('Invalid document type scope', 400);
        }

        filter.scope = scope;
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

    return DocumentType.find(filter).sort({ createdAt: -1 });
};

// Update only explicitly permitted fields.
const updateDocumentType = async (documentTypeId, updates) => {
    if (!mongoose.isValidObjectId(documentTypeId)) {
        throw createError('Invalid document type ID', 400);
    }

    if (!updates || typeof updates !== 'object' || Array.isArray(updates)) {
        throw createError('Updates must be an object', 400);
    }

    const allowedFields = [
        'name',
        'isRequired',
        'isActive',
        'description',
    ];

    const updateData = {};

    for (const field of allowedFields) {
        if (Object.prototype.hasOwnProperty.call(updates, field)) {
            updateData[field] = updates[field];
        }
    }

    if (Object.keys(updateData).length === 0) {
        throw createError('No valid fields provided for update', 400);
    }

    if (
        Object.prototype.hasOwnProperty.call(updateData, 'name') &&
        (
            typeof updateData.name !== 'string' ||
            !updateData.name.trim() ||
            updateData.name.trim().length > 150
        )
    ) {
        throw createError('Invalid document type name', 400);
    }

    if (
        Object.prototype.hasOwnProperty.call(updateData, 'isRequired') &&
        typeof updateData.isRequired !== 'boolean'
    ) {
        throw createError('isRequired must be a boolean', 400);
    }

    if (
        Object.prototype.hasOwnProperty.call(updateData, 'isActive') &&
        typeof updateData.isActive !== 'boolean'
    ) {
        throw createError('isActive must be a boolean', 400);
    }

    if (
        Object.prototype.hasOwnProperty.call(updateData, 'description') &&
        (
            typeof updateData.description !== 'string' ||
            updateData.description.length > 500
        )
    ) {
        throw createError('Invalid document type description', 400);
    }

    if (typeof updateData.name === 'string') {
        updateData.name = updateData.name.trim();
    }

    if (typeof updateData.description === 'string') {
        updateData.description = updateData.description.trim();
    }

    try {
        const documentType = await DocumentType.findById(documentTypeId);

        if (!documentType) {
            throw createError('Document type not found', 404);
        }

        documentType.set(updateData);
        await documentType.save();

        return documentType;
    } catch (error) {
        handleDatabaseError(error);
    }
};

// Disable a document type without deleting its history.
const deactivateDocumentType = async (documentTypeId) => {
    return updateDocumentType(documentTypeId, { isActive: false });
};

module.exports = {
    createDocumentType,
    getDocumentTypeById,
    getDocumentTypes,
    updateDocumentType,
    deactivateDocumentType,
};
