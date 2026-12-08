
/**
 * tenantDocumentRoutes.js
 *
 * Routes for tenant document uploads and verification.
 *
 * All routes require a valid JWT.
 *
 *   POST   /api/tenant-documents                     – upload document (any active member)
 *   GET    /api/tenant-documents                     – list with filters (admin)
 *   GET    /api/tenant-documents/:id                 – get by ID (admin or uploader)
 *   POST   /api/tenant-documents/:id/verify          – verify document (platform admin)
 *   POST   /api/tenant-documents/:id/reject          – reject document (platform admin)
 *   PATCH  /api/tenant-documents/:id/file-reference  – update file (platform admin)
 */

const express = require('express');

const tenantDocumentController = require('../controllers/tenantDocumentController');
const { authenticateToken, requirePlatformAdmin } = require('../middleware/authMiddleware');
const { validateObjectId }     = require('../middleware/validateObjectId');

const router = express.Router({ mergeParams: true });

// All document routes require a valid session.
router.use(authenticateToken);

// ---------------------------------------------------------------------------
// Upload a new document – any authenticated user may upload
// ---------------------------------------------------------------------------

router.post('/', tenantDocumentController.createTenantDocument);
router.post('/upload', tenantDocumentController.uploadTenantDocument);

// ---------------------------------------------------------------------------
// Read access – platform admin can list / view all; stricter policies are
// enforced inside the controller where needed.
// ---------------------------------------------------------------------------

router.get('/', requirePlatformAdmin, tenantDocumentController.getTenantDocuments);

router.get(
    '/:id/download',
    validateObjectId('id'),
    tenantDocumentController.downloadTenantDocument
);

router.get(
    '/:id',
    validateObjectId('id'),
    tenantDocumentController.getTenantDocumentById
);

// ---------------------------------------------------------------------------
// Admin review actions
// ---------------------------------------------------------------------------

router.post(
    '/:id/verify',
    requirePlatformAdmin,
    validateObjectId('id'),
    tenantDocumentController.verifyTenantDocument
);

router.post(
    '/:id/reject',
    requirePlatformAdmin,
    validateObjectId('id'),
    tenantDocumentController.rejectTenantDocument
);

router.patch(
    '/:id/file-reference',
    requirePlatformAdmin,
    validateObjectId('id'),
    tenantDocumentController.updateTenantDocumentFile
);

module.exports = router;
