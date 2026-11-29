
const customFieldValueService = require('../services/customFieldValueService');
const { assertCustomFieldTargetAccess } = require('../modules/rbac/tenantAuthorization');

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

// Require authentication.
// The middleware contract must provide req.user.id.
const getAuthenticatedUserId = (req) => {
    if (!req.user || !req.user.id) {
        throw createError('Authentication required', 401);
    }

    return req.user.id;
};

// Set or replace a custom field value.
const setCustomFieldValue = async (req, res, next) => {
    try {
        validateRequestBody(req.body);
        getAuthenticatedUserId(req);

        const {
            customFieldId,
            targetType,
            targetId,
            value
        } = req.body;

        await assertCustomFieldTargetAccess({
            user: req.user,
            targetType,
            targetId,
            action: 'write',
            scopedTenantId: req.scopedTenantId || req.params?.tenantId || null
        });

        const customFieldValue =
            await customFieldValueService.setCustomFieldValue({
                customFieldId,
                targetType,
                targetId,
                value
            });

        return res.status(200).json({
            success: true,
            message: 'Custom field value saved successfully',
            data: customFieldValue
        });
    } catch (error) {
        return next(error);
    }
};

// Get one custom field value for a target.
const getCustomFieldValue = async (req, res, next) => {
    try {
        getAuthenticatedUserId(req);

        const {
            customFieldId,
            targetType,
            targetId
        } = req.query;

        await assertCustomFieldTargetAccess({
            user: req.user,
            targetType,
            targetId,
            action: 'read',
            scopedTenantId: req.scopedTenantId || req.params?.tenantId || null
        });

        const customFieldValue =
            await customFieldValueService.getCustomFieldValue({
                customFieldId,
                targetType,
                targetId
            });

        return res.status(200).json({
            success: true,
            message: 'Custom field value retrieved successfully',
            data: customFieldValue
        });
    } catch (error) {
        return next(error);
    }
};

// Get all custom field values belonging to a target.
const getCustomFieldValuesByTarget = async (req, res, next) => {
    try {
        getAuthenticatedUserId(req);

        const { targetType, targetId } = req.params;

        await assertCustomFieldTargetAccess({
            user: req.user,
            targetType,
            targetId,
            action: 'read',
            scopedTenantId: req.scopedTenantId || req.params?.tenantId || null
        });

        const customFieldValues =
            await customFieldValueService.getCustomFieldValuesByTarget({
                targetType,
                targetId
            });

        return res.status(200).json({
            success: true,
            message: 'Custom field values retrieved successfully',
            data: customFieldValues
        });
    } catch (error) {
        return next(error);
    }
};

// Update an existing custom field value.
const updateCustomFieldValue = async (req, res, next) => {
    try {
        validateRequestBody(req.body);
        getAuthenticatedUserId(req);

        const {
            customFieldId,
            targetType,
            targetId,
            value
        } = req.body;

        await assertCustomFieldTargetAccess({
            user: req.user,
            targetType,
            targetId,
            action: 'write',
            scopedTenantId: req.scopedTenantId || req.params?.tenantId || null
        });

        const customFieldValue =
            await customFieldValueService.updateCustomFieldValue({
                customFieldId,
                targetType,
                targetId,
                value
            });

        return res.status(200).json({
            success: true,
            message: 'Custom field value updated successfully',
            data: customFieldValue
        });
    } catch (error) {
        return next(error);
    }
};

// Permanently delete a custom field value.
const deleteCustomFieldValue = async (req, res, next) => {
    try {
        getAuthenticatedUserId(req);

        const {
            customFieldId,
            targetType,
            targetId
        } = req.params;

        await assertCustomFieldTargetAccess({
            user: req.user,
            targetType,
            targetId,
            action: 'write',
            scopedTenantId: req.scopedTenantId || req.params?.tenantId || null
        });

        const deletedValue =
            await customFieldValueService.deleteCustomFieldValue({
                customFieldId,
                targetType,
                targetId
            });

        return res.status(200).json({
            success: true,
            message: 'Custom field value deleted successfully',
            data: deletedValue
        });
    } catch (error) {
        return next(error);
    }
};

module.exports = {
    setCustomFieldValue,
    getCustomFieldValue,
    getCustomFieldValuesByTarget,
    updateCustomFieldValue,
    deleteCustomFieldValue
};
