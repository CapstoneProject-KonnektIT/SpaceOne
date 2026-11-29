
/**
 * customFieldRoutes.js
 *
 * Routes for custom field definitions.
 *
 * Public reads:
 *   GET  /api/custom-fields                       – list (optional filters: scope, ownerScope, tenantId, isActive)
 *   GET  /api/custom-fields/tenant/:tenantId      – fields applicable to a tenant
 *   GET  /api/custom-fields/:id                   – get by ID
 *
 * Platform admin writes:
 *   POST   /api/custom-fields          – create
 *   PATCH  /api/custom-fields/:id      – update
 *   DELETE /api/custom-fields/:id      – soft-delete (deactivate)
 */

const express = require('express');

const customFieldController  = require('../controllers/customFieldController');
const { authenticateToken, requirePlatformAdmin } = require('../middleware/authMiddleware');
const { validateObjectId }   = require('../middleware/validateObjectId');

const router = express.Router({ mergeParams: true });

// ---------------------------------------------------------------------------
// Public reads
// ---------------------------------------------------------------------------

router.get('/', customFieldController.getCustomFields);

// More-specific route first to avoid '/tenant/:tenantId' being captured by '/:id'.
router.get(
    '/tenant/:tenantId',
    validateObjectId('tenantId'),
    customFieldController.getCustomFieldsByTenant
);

router.get('/:id', validateObjectId('id'), customFieldController.getCustomFieldById);

// ---------------------------------------------------------------------------
// Platform admin writes
// ---------------------------------------------------------------------------

router.post(
    '/',
    authenticateToken,
    requirePlatformAdmin,
    customFieldController.createCustomField
);

router.patch(
    '/:id',
    authenticateToken,
    requirePlatformAdmin,
    validateObjectId('id'),
    customFieldController.updateCustomField
);

router.delete(
    '/:id',
    authenticateToken,
    requirePlatformAdmin,
    validateObjectId('id'),
    customFieldController.deleteCustomField
);

module.exports = router;
