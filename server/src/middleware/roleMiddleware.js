
/**
 * roleMiddleware.js
 *
 * Role-based access-control (RBAC) middleware for SpaceOne.
 *
 * The project has two orthogonal permission planes:
 *
 *  1. Global user roles – stored on req.user (populated by authMiddleware).
 *     Currently only the implicit "platformAdmin" matters at the global level.
 *
 *  2. Tenant membership roles – stored on userTenantModel.role.
 *     Values: 'student' | 'faculty' | 'tpo' | 'tenantAdmin'
 *     These are looked up at request time from the UserTenant collection and
 *     attached to req.membership by requireTenantMembership().
 *
 * Middleware exported by this file:
 *
 *  • requireRole(...roles)         – Allow any of the listed global roles.
 *  • requireTenantMembership       – Verifies the user has an active membership
 *                                    in req.params.tenantId and attaches it to
 *                                    req.membership.
 *  • requireTenantRole(...roles)   – After requireTenantMembership, ensure the
 *                                    membership role is one of the listed roles.
 *  • requireTenantAdmin            – Shorthand: role must be 'tenantAdmin'.
 *  • requireTpo                    – Shorthand: role must be 'tpo'.
 *  • requireTpoOrAdmin             – Shorthand: role must be 'tpo' or 'tenantAdmin'.
 *
 * Typical route usage:
 *
 *   router.patch(
 *     '/:tenantId/members/:id/status',
 *     authenticateToken,                        // from authMiddleware.js
 *     requireTenantMembership,                  // loads & attaches membership
 *     requireTenantRole('tpo', 'tenantAdmin'),  // gate by tenant role
 *     userTenantController.updateMembershipStatus
 *   );
 */

const mongoose = require('mongoose');
const UserTenant = require('../models/userTenantModel');

// ---------------------------------------------------------------------------
// Internal helpers
// ---------------------------------------------------------------------------

const createError = (message, statusCode) => {
    const err = new Error(message);
    err.statusCode = statusCode;
    return err;
};

const ensureAuthenticated = (req) => {
    if (!req.user || !req.user.id) {
        throw createError('Authentication required', 401);
    }
};

// ---------------------------------------------------------------------------
// Global role guard
// ---------------------------------------------------------------------------

/**
 * requireRole(...roles)
 *
 * Allow any of the supplied global roles.  Roles are compared against
 * req.user.role set by authMiddleware.
 *
 * Example:
 *   requireRole('platformAdmin')
 */
const requireRole = (...roles) => (req, res, next) => {
    try {
        ensureAuthenticated(req);

        if (!roles.includes(req.user.role)) {
            throw createError(
                `Forbidden: one of [${roles.join(', ')}] role required`,
                403
            );
        }

        return next();
    } catch (err) {
        return next(err);
    }
};

// ---------------------------------------------------------------------------
// Tenant membership loader
// ---------------------------------------------------------------------------

/**
 * requireTenantMembership
 *
 * Looks up the authenticated user's active membership in the tenant identified
 * by req.params.tenantId.  On success, attaches the membership document to
 * req.membership so downstream middleware and controllers can inspect it
 * without an extra DB round-trip.
 *
 * Rejects if:
 *  – The user is not authenticated.
 *  – req.params.tenantId is not a valid ObjectId.
 *  – No active membership record exists.
 */
const requireTenantMembership = async (req, res, next) => {
    try {
        ensureAuthenticated(req);

        const { tenantId } = req.params;

        if (!tenantId || !mongoose.isValidObjectId(tenantId)) {
            throw createError('Valid tenant ID is required in the URL', 400);
        }

        const membership = await UserTenant.findOne({
            userId: req.user.id,
            tenantId,
            membershipStatus: 'active',
        });

        if (!membership) {
            throw createError(
                'You do not have an active membership in this tenant',
                403
            );
        }

        // Attach so controllers don't need to repeat the DB call.
        req.membership = membership;

        return next();
    } catch (err) {
        return next(err);
    }
};

// ---------------------------------------------------------------------------
// Tenant role guard  (must come AFTER requireTenantMembership)
// ---------------------------------------------------------------------------

/**
 * requireTenantRole(...roles)
 *
 * Guards a route so that only members with one of the given tenant-level
 * roles may proceed.  Must be placed AFTER requireTenantMembership in the
 * middleware chain so that req.membership is populated.
 *
 * Example:
 *   requireTenantRole('tpo', 'tenantAdmin')
 */
const requireTenantRole = (...roles) => (req, res, next) => {
    try {
        // req.membership is set by requireTenantMembership above.
        if (!req.membership) {
            throw createError('Membership context not established', 500);
        }

        if (!roles.includes(req.membership.role)) {
            throw createError(
                `Forbidden: one of [${roles.join(', ')}] tenant role required`,
                403
            );
        }

        return next();
    } catch (err) {
        return next(err);
    }
};

// ---------------------------------------------------------------------------
// Convenience shortcuts
// ---------------------------------------------------------------------------

/** Allow only 'tenantAdmin' members. */
const requireTenantAdmin = requireTenantRole('tenantAdmin');

/** Allow only 'tpo' members. */
const requireTpo = requireTenantRole('tpo');

/** Allow 'tpo' or 'tenantAdmin' members. */
const requireTpoOrAdmin = requireTenantRole('tpo', 'tenantAdmin');

/** Allow 'faculty', 'tpo', or 'tenantAdmin' members. */
const requireFacultyOrAbove = requireTenantRole('faculty', 'tpo', 'tenantAdmin');

module.exports = {
    requireRole,
    requireTenantMembership,
    requireTenantRole,
    requireTenantAdmin,
    requireTpo,
    requireTpoOrAdmin,
    requireFacultyOrAbove,
};
