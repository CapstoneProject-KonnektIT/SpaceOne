
/**
 * userTenantRoutes.js
 *
 * Routes for user ↔ tenant membership management.
 *
 * All routes require authentication.
 *
 *   POST   /api/memberships                            – create (platform admin)
 *   GET    /api/memberships/my                         – authenticated user's own memberships
 *   GET    /api/memberships/:id                        – get by ID (self or admin)
 *   PATCH  /api/memberships/:id/status                 – update status (tpo/tenantAdmin or admin)
 *   PATCH  /api/memberships/:id/role                   – update role (tenantAdmin or admin)
 *   PATCH  /api/memberships/:id/member-code            – update member code (tpo/tenantAdmin or admin)
 *   DELETE /api/memberships/:id                        – delete (tenantAdmin or admin)
 *
 * Note: Fine-grained tenant-role guards (e.g. requireTpo, requireTenantAdmin)
 * require a tenantId in the URL to load the caller's membership.  For the
 * membership resource the tenantId is embedded inside the membership document
 * itself.  To keep the URL flat (/api/memberships/:id) the controller already
 * verifies ownership; more granular guards can be layered in a later iteration
 * when the tenantId becomes a URL segment.
 */

const express = require('express');

const userTenantController  = require('../controllers/userTenantController');
const { authenticateToken, requirePlatformAdmin } = require('../middleware/authMiddleware');
const { validateObjectId }  = require('../middleware/validateObjectId');

const router = express.Router({ mergeParams: true });

// All membership routes require a valid JWT.
router.use(authenticateToken);

// ---------------------------------------------------------------------------
// Authenticated user – own memberships
// ---------------------------------------------------------------------------

router.get('/my', userTenantController.getUserMemberships);

// ---------------------------------------------------------------------------
// Platform admin – create membership on behalf of a user
// ---------------------------------------------------------------------------

router.post('/', requirePlatformAdmin, userTenantController.createMembership);

// ---------------------------------------------------------------------------
// Individual membership routes
// ---------------------------------------------------------------------------

// Read a single membership (controller enforces that only the member or admin can read it).
router.get('/:id', validateObjectId('id'), userTenantController.getMembershipById);

// Update status (platform admin only – tenant-level guards come in a later iteration).
router.patch(
    '/:id/status',
    validateObjectId('id'),
    requirePlatformAdmin,
    userTenantController.updateMembershipStatus
);

// Update role (platform admin only).
router.patch(
    '/:id/role',
    validateObjectId('id'),
    requirePlatformAdmin,
    userTenantController.updateMembershipRole
);

// Update member code (platform admin only).
router.patch(
    '/:id/member-code',
    validateObjectId('id'),
    requirePlatformAdmin,
    userTenantController.updateMemberCode
);

// Delete membership (platform admin only).
router.delete(
    '/:id',
    validateObjectId('id'),
    requirePlatformAdmin,
    userTenantController.deleteMembership
);

module.exports = router;
