
const customFieldService = require('../services/customFieldService');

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
// The authentication middleware must populate req.user.id.
const getAuthenticatedUserId = (req) => {
    if (!req.user || !req.user.id) {
        throw createError('Authentication required', 401);
    }

    return req.user.id;
};

// Convert the query-string boolean into a real boolean.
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

// Create a custom field.
const createCustomField = async (req, res, next) => {
    try {
        validateRequestBody(req.body);

        const createdBy = getAuthenticatedUserId(req);

        const {
            name,
            key,
            scope,
            ownerScope,
            tenantId,
            fieldType,
            isRequired,
            isActive,
            appliesToRoles,
            options,
            validation,
            description
        } = req.body;

        // The service expects positional arguments, not one object.
        const customField = await customFieldService.createCustomField(
            name,
            key,
            scope,
            ownerScope,
            tenantId,
            fieldType,
            isRequired,
            isActive,
            appliesToRoles,
            options,
            validation,
            description,
            createdBy
        );

        return res.status(201).json({
            success: true,
            message: 'Custom field created successfully',
            data: customField
        });
    } catch (error) {
        return next(error);
    }
};

// Get a custom field by ID.
const getCustomFieldById = async (req, res, next) => {
    try {
        const { id } = req.params;

        const customField =
            await customFieldService.getCustomFieldById(id);

        return res.status(200).json({
            success: true,
            message: 'Custom field retrieved successfully',
            data: customField
        });
    } catch (error) {
        return next(error);
    }
};

// List custom fields using optional query filters.
const getCustomFields = async (req, res, next) => {
    try {
        const {
            scope,
            ownerScope,
            tenantId
        } = req.query;

        const isActive = parseBooleanQuery(
            req.query.isActive,
            'isActive'
        );

        const customFields = await customFieldService.getCustomFields({
            scope,
            ownerScope,
            tenantId,
            isActive
        });

        return res.status(200).json({
            success: true,
            message: 'Custom fields retrieved successfully',
            data: customFields
        });
    } catch (error) {
        return next(error);
    }
};

// Update an existing custom field.
const updateCustomField = async (req, res, next) => {
    try {
        validateRequestBody(req.body);
        getAuthenticatedUserId(req);

        const { id } = req.params;

        const customField =
            await customFieldService.updateCustomField(id, req.body);

        return res.status(200).json({
            success: true,
            message: 'Custom field updated successfully',
            data: customField
        });
    } catch (error) {
        return next(error);
    }
};

// Soft-delete a custom field by deactivating it.
const deleteCustomField = async (req, res, next) => {
    try {
        getAuthenticatedUserId(req);

        const { id } = req.params;

        const customField =
            await customFieldService.deleteCustomField(id);

        return res.status(200).json({
            success: true,
            message: 'Custom field deactivated successfully',
            data: customField
        });
    } catch (error) {
        return next(error);
    }
};

// Get active platform-owned and tenant-owned fields applicable
// to the requested tenant.
const getCustomFieldsByTenant = async (req, res, next) => {
    try {
        const { tenantId } = req.params;
        const { scope } = req.query;

        const customFields =
            await customFieldService.getCustomFieldsByTenant(
                tenantId,
                scope
            );

        return res.status(200).json({
            success: true,
            message: 'Tenant custom fields retrieved successfully',
            data: customFields
        });
    } catch (error) {
        return next(error);
    }
};

module.exports = {
    createCustomField,
    getCustomFieldById,
    getCustomFields,
    updateCustomField,
    deleteCustomField,
    getCustomFieldsByTenant
};
