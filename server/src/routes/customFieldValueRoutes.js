
/**
 * customFieldValueRoutes.js
 *
 * Routes for custom field values (data attached to users / tenants / memberships).
 *
 * All routes require a valid JWT.
 *
 *   PUT    /api/custom-field-values                              – set/replace a value
 *   PATCH  /api/custom-field-values                              – update an existing value
 *   GET    /api/custom-field-values                              – get one value (query: customFieldId, targetType, targetId)
 *   GET    /api/custom-field-values/:targetType/:targetId        – get all values for a target
 *   DELETE /api/custom-field-values/:targetType/:targetId/:customFieldId – delete a value
 */

const express = require('express');

const customFieldValueController = require('../controllers/customFieldValueController');
const { authenticateToken }      = require('../middleware/authMiddleware');
const { validateObjectId }       = require('../middleware/validateObjectId');

const router = express.Router({ mergeParams: true });

// All custom-field-value routes require authentication.
router.use(authenticateToken);

// ---------------------------------------------------------------------------
// Set / replace a value (upsert-style)
// ---------------------------------------------------------------------------

router.put('/', customFieldValueController.setCustomFieldValue);

// ---------------------------------------------------------------------------
// Update an existing value
// ---------------------------------------------------------------------------

router.patch('/', customFieldValueController.updateCustomFieldValue);

// ---------------------------------------------------------------------------
// Read a single value via query params
// ---------------------------------------------------------------------------

router.get('/', customFieldValueController.getCustomFieldValue);

// ---------------------------------------------------------------------------
// Read all values for a given target entity
// ---------------------------------------------------------------------------

router.get(
    '/:targetType/:targetId',
    validateObjectId('targetId'),
    customFieldValueController.getCustomFieldValuesByTarget
);

// ---------------------------------------------------------------------------
// Delete a specific value
// ---------------------------------------------------------------------------

router.delete(
    '/:targetType/:targetId/:customFieldId',
    validateObjectId('targetId', 'customFieldId'),
    customFieldValueController.deleteCustomFieldValue
);

module.exports = router;
