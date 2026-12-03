
/**
 * documentVerificationHistoryRoutes.js
 *
 * Routes for the immutable verification-history audit trail.
 *
 * All routes require a valid JWT and platform-admin privileges –
 * history records are sensitive audit data.
 *
 *   POST  /api/verification-history                             – create record (admin)
 *   GET   /api/verification-history/:id                        – get single record (admin)
 *   GET   /api/verification-history/document/:tenantDocumentId – all records for a document (admin)
 */

const express = require('express');

const documentVerificationHistoryController = require('../controllers/documentVerificationHistoryController');
const { authenticateToken, requirePlatformAdmin } = require('../middleware/authMiddleware');
const { validateObjectId } = require('../middleware/validateObjectId');

const router = express.Router({ mergeParams: true });

// All history routes require authentication + admin privileges.
router.use(authenticateToken, requirePlatformAdmin);

// ---------------------------------------------------------------------------
// Routes
// ---------------------------------------------------------------------------

router.post(
    '/',
    documentVerificationHistoryController.createVerificationHistory
);

router.get(
    '/document/:tenantDocumentId',
    validateObjectId('tenantDocumentId'),
    documentVerificationHistoryController.getVerificationHistoryByDocument
);

router.get(
    '/:id',
    validateObjectId('id'),
    documentVerificationHistoryController.getVerificationHistoryById
);

module.exports = router;
