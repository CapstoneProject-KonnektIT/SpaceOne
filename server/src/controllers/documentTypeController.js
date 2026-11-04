
const documentTypeService = require('../services/documentTypeService');

// Create an application error with an HTTP status code.
const createError = (message, statusCode) => {
    const error = new Error(message);
    error.statusCode = statusCode;
    return error;
};

// Validate that the request body is a JSON object.
const validateRequestBody = (body) => {
    if (
        !body ||
        typeof body !== 'object' ||
        Array.isArray(body)
    ) {
        throw createError(
            'Request body must be a valid JSON object',
            400
        );
    }
};

// Require an authenticated user.
// The authentication middleware contract is not confirmed yet.
const getAuthenticatedUserId = (req) => {
    if (!req.user || !req.user.id) {
        throw createError('Authentication required', 401);
    }

    return req.user.id;
};

// Parse boolean query parameters.
const parseBooleanQuery = (value, fieldName) => {
    if (value === undefined) {
        return undefined;
    }

    if (value === 'true') {
        return true;
    }

    if (value === 'false') {
        return false;
    }

    throw createError(`${fieldName} must be true or false`, 400);
};

// Create a document type.
// Appropriate platform-admin or tenant-admin authorization
// must be enforced before exposing this endpoint.
const createDocumentType = async (req, res, next) => {
    try {
        validateRequestBody(req.body);
        getAuthenticatedUserId(req);

        const {
            name,
            key,
            scope,
            tenantId,
            isRequired,
            isActive,
            description
        } = req.body;

        const documentType =
            await documentTypeService.createDocumentType({
                name,
                key,
                scope,
                tenantId,
                isRequired,
                isActive,
                description
            });

        return res.status(201).json({
            success: true,
            message: 'Document type created successfully',
            data: documentType
        });
    } catch (error) {
        return next(error);
    }
};

// Get a document type by ID.
const getDocumentTypeById = async (req, res, next) => {
    try {
        const { id } = req.params;

        const documentType =
            await documentTypeService.getDocumentTypeById(id);

        return res.status(200).json({
            success: true,
            message: 'Document type retrieved successfully',
            data: documentType
        });
    } catch (error) {
        return next(error);
    }
};

// List document types using optional query filters.
const getDocumentTypes = async (req, res, next) => {
    try {
        const { scope, tenantId } = req.query;

        const isActive = parseBooleanQuery(
            req.query.isActive,
            'isActive'
        );

        const documentTypes =
            await documentTypeService.getDocumentTypes({
                scope,
                tenantId,
                isActive
            });

        return res.status(200).json({
            success: true,
            message: 'Document types retrieved successfully',
            data: documentTypes
        });
    } catch (error) {
        return next(error);
    }
};

// Update a document type.
// Appropriate admin authorization must be enforced by the route.
const updateDocumentType = async (req, res, next) => {
    try {
        validateRequestBody(req.body);
        getAuthenticatedUserId(req);

        const { id } = req.params;

        const documentType =
            await documentTypeService.updateDocumentType(
                id,
                req.body
            );

        return res.status(200).json({
            success: true,
            message: 'Document type updated successfully',
            data: documentType
        });
    } catch (error) {
        return next(error);
    }
};

// Deactivate a document type without deleting its history.
const deactivateDocumentType = async (req, res, next) => {
    try {
        getAuthenticatedUserId(req);

        const { id } = req.params;

        const documentType =
            await documentTypeService.deactivateDocumentType(id);

        return res.status(200).json({
            success: true,
            message: 'Document type deactivated successfully',
            data: documentType
        });
    } catch (error) {
        return next(error);
    }
};

module.exports = {
    createDocumentType,
    getDocumentTypeById,
    getDocumentTypes,
    updateDocumentType,
    deactivateDocumentType
};
