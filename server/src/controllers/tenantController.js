
const tenantService = require('../services/tenantService');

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

// Create a tenant.
const createTenant = async (req, res, next) => {
    try {
        validateRequestBody(req.body);

        const tenant = await tenantService.createTenant(req.body);

        return res.status(201).json({
            success: true,
            message: 'Tenant created successfully',
            data: tenant
        });
    } catch (error) {
        return next(error);
    }
};

// Get a tenant by its MongoDB ID.
const getTenantById = async (req, res, next) => {
    try {
        const { id } = req.params;

        const tenant = await tenantService.getTenantById(id);

        return res.status(200).json({
            success: true,
            message: 'Tenant retrieved successfully',
            data: tenant
        });
    } catch (error) {
        return next(error);
    }
};

// Get a tenant by its slug.
const getTenantBySlug = async (req, res, next) => {
    try {
        const { slug } = req.params;

        const tenant = await tenantService.getTenantBySlug(slug);

        return res.status(200).json({
            success: true,
            message: 'Tenant retrieved successfully',
            data: tenant
        });
    } catch (error) {
        return next(error);
    }
};

// List tenants with pagination, search and filters.
const listTenants = async (req, res, next) => {
    try {
        const result = await tenantService.listTenants(req.query);

        return res.status(200).json({
            success: true,
            message: 'Tenants retrieved successfully',
            data: result
        });
    } catch (error) {
        return next(error);
    }
};

// Update tenant profile fields.
const updateTenant = async (req, res, next) => {
    try {
        validateRequestBody(req.body);

        const { id } = req.params;

        const tenant = await tenantService.updateTenant(
            id,
            req.body
        );

        return res.status(200).json({
            success: true,
            message: 'Tenant updated successfully',
            data: tenant
        });
    } catch (error) {
        return next(error);
    }
};

// Update tenant status.
// Must be connected to appropriate authorization middleware before use.
const updateTenantStatus = async (req, res, next) => {
    try {
        validateRequestBody(req.body);

        const { id } = req.params;
        const { status } = req.body;

        const tenant = await tenantService.updateTenantStatus(
            id,
            status
        );

        return res.status(200).json({
            success: true,
            message: 'Tenant status updated successfully',
            data: tenant
        });
    } catch (error) {
        return next(error);
    }
};

// Verify a tenant.
// Must be connected to appropriate admin authorization before use.
const verifyTenant = async (req, res, next) => {
    try {
        if (!req.user || !req.user.id) {
            throw createError('Authentication required', 401);
        }

        const { id } = req.params;

        const tenant = await tenantService.verifyTenant(
            id,
            req.user.id
        );

        return res.status(200).json({
            success: true,
            message: 'Tenant verified successfully',
            data: tenant
        });
    } catch (error) {
        return next(error);
    }
};

// Reject tenant verification.
// Must be connected to appropriate admin authorization before use.
const rejectTenant = async (req, res, next) => {
    try {
        if (!req.user || !req.user.id) {
            throw createError('Authentication required', 401);
        }

        const { id } = req.params;

        const tenant = await tenantService.rejectTenant(
            id,
            req.user.id
        );

        return res.status(200).json({
            success: true,
            message: 'Tenant verification rejected',
            data: tenant
        });
    } catch (error) {
        return next(error);
    }
};

module.exports = {
    createTenant,
    getTenantById,
    getTenantBySlug,
    listTenants,
    updateTenant,
    updateTenantStatus,
    verifyTenant,
    rejectTenant
};
