
/**
 * documentTypeRoutes.js
 *
 * Routes for document-type management.
 *
 * Public (read):
 *   GET  /api/document-types          – list with optional filters
 *   GET  /api/document-types/:id      – get by ID
 *
 * Platform admin only (write):
 *   POST   /api/document-types              – create
 *   PATCH  /api/document-types/:id          – update
 *   PATCH  /api/document-types/:id/deactivate – soft-deactivate
 */

const express = require('express');

const documentTypeController = require('../controllers/documentTypeController');
const { authenticateToken, requirePlatformAdmin } = require('../middleware/authMiddleware');
const { validateObjectId }   = require('../middleware/validateObjectId');

const router = express.Router();

// ---------------------------------------------------------------------------
// Public reads
// ---------------------------------------------------------------------------

router.get('/', documentTypeController.getDocumentTypes);
router.get('/:id', validateObjectId('id'), documentTypeController.getDocumentTypeById);

// ---------------------------------------------------------------------------
// Platform admin writes
// ---------------------------------------------------------------------------

router.post(
    '/',
    authenticateToken,
    requirePlatformAdmin,
    documentTypeController.createDocumentType
);

router.patch(
    '/:id',
    authenticateToken,
    requirePlatformAdmin,
    validateObjectId('id'),
    documentTypeController.updateDocumentType
);

router.patch(
    '/:id/deactivate',
    authenticateToken,
    requirePlatformAdmin,
    validateObjectId('id'),
    documentTypeController.deactivateDocumentType
);

module.exports = router;
