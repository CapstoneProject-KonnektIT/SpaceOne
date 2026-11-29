
const userTenantService = require('../services/userTenantService');
const { assertMembershipRecordAccess } = require('../modules/rbac/tenantAuthorization');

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

// Create a membership.
// Before exposing this endpoint, enforce the appropriate
// permission to create memberships for the requested user and tenant.
const createMembership = async (req, res, next) => {
    try {
        validateRequestBody(req.body);

        const {
            userId,
            tenantId,
            role,
            membershipStatus,
            memberCode
        } = req.body;

        const scopedTenantId = req.scopedTenantId || req.params?.tenantId || null;
        if (scopedTenantId && tenantId && String(tenantId) !== String(scopedTenantId)) {
            throw createError('Forbidden: tenant ID mismatch with route scope', 403);
        }

        const membership = await userTenantService.createMembership({
            userId,
            tenantId: tenantId || scopedTenantId,
            role,
            membershipStatus,
            memberCode
        });

        return res.status(201).json({
            success: true,
            message: 'Membership created successfully',
            data: membership
        });
    } catch (error) {
        return next(error);
    }
};

// Get membership details by membership ID.
// Protect this endpoint with the appropriate membership-access policy.
const getMembershipById = async (req, res, next) => {
    try {
        const { id } = req.params;
        const scopedTenantId = req.scopedTenantId || req.params?.tenantId || null;

        const membership = await assertMembershipRecordAccess({
            user: req.user,
            membershipId: id,
            scopedTenantId
        });

        return res.status(200).json({
            success: true,
            message: 'Membership retrieved successfully',
            data: membership
        });
    } catch (error) {
        return next(error);
    }
};

// Get memberships for a user.
// Users must not be allowed to retrieve another user's memberships
// unless an explicit authorization policy permits it.
const getUserMemberships = async (req, res, next) => {
    try {
        const authenticatedUserId = getAuthenticatedUserId(req);
        const targetUserId = req.params?.userId;

        if (
            targetUserId &&
            targetUserId !== authenticatedUserId
        ) {
            throw createError(
                'You do not have permission to view these memberships',
                403
            );
        }

        const memberships =
            await userTenantService.getUserMemberships(
                authenticatedUserId
            );

        return res.status(200).json({
            success: true,
            message: 'User memberships retrieved successfully',
            data: memberships
        });
    } catch (error) {
        return next(error);
    }
};

const assertMembershipMatchesScopedTenant = async (req, membershipId) => {
    const scopedTenantId = req.scopedTenantId || req.params?.tenantId || null;
    if (!scopedTenantId) return;

    const existing = await userTenantService.getMembershipById(membershipId);
    if (String(existing.tenantId) !== String(scopedTenantId)) {
        throw createError('Forbidden: membership does not belong to scoped tenant', 403);
    }
};

// Update membership status.
// Requires an appropriate authorization policy before route exposure.
const updateMembershipStatus = async (req, res, next) => {
    try {
        validateRequestBody(req.body);

        const { id } = req.params;
        const { membershipStatus } = req.body;
        await assertMembershipMatchesScopedTenant(req, id);

        const membership =
            await userTenantService.updateMembershipStatus(
                id,
                membershipStatus
            );

        return res.status(200).json({
            success: true,
            message: 'Membership status updated successfully',
            data: membership
        });
    } catch (error) {
        return next(error);
    }
};

// Update membership role.
// Requires explicit authorization; users must not be able to
// grant themselves or others elevated roles without permission.
const updateMembershipRole = async (req, res, next) => {
    try {
        validateRequestBody(req.body);

        const { id } = req.params;
        const { role } = req.body;
        await assertMembershipMatchesScopedTenant(req, id);

        const membership =
            await userTenantService.updateMembershipRole(id, role);

        return res.status(200).json({
            success: true,
            message: 'Membership role updated successfully',
            data: membership
        });
    } catch (error) {
        return next(error);
    }
};

// Update membership code.
// Requires the appropriate authorization policy before route exposure.
const updateMemberCode = async (req, res, next) => {
    try {
        validateRequestBody(req.body);

        const { id } = req.params;
        const { memberCode } = req.body;
        await assertMembershipMatchesScopedTenant(req, id);

        const membership =
            await userTenantService.updateMemberCode(
                id,
                memberCode
            );

        return res.status(200).json({
            success: true,
            message: 'Membership code updated successfully',
            data: membership
        });
    } catch (error) {
        return next(error);
    }
};

// Delete a membership.
// Requires explicit authorization before route exposure.
const deleteMembership = async (req, res, next) => {
    try {
        const { id } = req.params;
        await assertMembershipMatchesScopedTenant(req, id);

        const result =
            await userTenantService.deleteMembership(id);

        return res.status(200).json({
            success: true,
            message: result.message,
            data: null
        });
    } catch (error) {
        return next(error);
    }
};

module.exports = {
    createMembership,
    getMembershipById,
    getUserMemberships,
    updateMembershipStatus,
    updateMembershipRole,
    updateMemberCode,
    deleteMembership
};
