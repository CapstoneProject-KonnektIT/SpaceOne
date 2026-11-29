
/**
 * tenantRoutes.js
 *
 * Routes for tenant (college / university / organization) management.
 *
 * Public:
 *   GET    /api/tenants            – paginated list with filters
 *   GET    /api/tenants/:id        – get by MongoDB ID
 *   GET    /api/tenants/slug/:slug – get by slug
 *
 * Platform admin only:
 *   POST   /api/tenants                   – create a new tenant
 *   PATCH  /api/tenants/:id               – update profile fields
 *   PATCH  /api/tenants/:id/status        – toggle active/suspended
 *   POST   /api/tenants/:id/verify        – mark as verified
 *   POST   /api/tenants/:id/reject        – mark as rejected
 */

const express = require('express');

const tenantController = require('../controllers/tenantController');
const { authenticateToken, requirePlatformAdmin } = require('../middleware/authMiddleware');
const { requireInstitutionAccess } = require('../middleware/rbacMiddleware');
const { validateObjectId } = require('../middleware/validateObjectId');

const bindScopedTenant = (req, res, next) => {
  req.scopedTenantId = req.params.tenantId;
  next();
};

// Sub‑routers
const tenantDocumentRoutes = require('../routes/tenantDocumentRoutes');
const verificationHistoryRoutes = require('../routes/documentVerificationHistoryRoutes');
const customFieldRoutes = require('../routes/customFieldRoutes');
const customFieldValueRoutes = require('../routes/customFieldValueRoutes');
const membershipRoutes = require('../routes/userTenantRoutes');

const router = express.Router();



// ---------------------------------------------------------------------------
// Public routes
// ---------------------------------------------------------------------------

router.get('/', tenantController.listTenants);
router.get('/slug/:slug', tenantController.getTenantBySlug);
router.get('/:id', validateObjectId('id'), tenantController.getTenantById);

// ---------------------------------------------------------------------------
// Platform admin – protected routes
// ---------------------------------------------------------------------------

router.post(
    '/',
    authenticateToken,
    requirePlatformAdmin,
    tenantController.createTenant
);

router.patch(
    '/:id',
    authenticateToken,
    requirePlatformAdmin,
    validateObjectId('id'),
    tenantController.updateTenant
);

router.patch(
    '/:id/status',
    authenticateToken,
    requirePlatformAdmin,
    validateObjectId('id'),
    tenantController.updateTenantStatus
);

router.post(
    '/:id/verify',
    authenticateToken,
    requirePlatformAdmin,
    validateObjectId('id'),
    tenantController.verifyTenant
);

router.post(
    '/:id/reject',
    authenticateToken,
    requirePlatformAdmin,
    validateObjectId('id'),
    tenantController.rejectTenant
);
// ---------------------------------------------------------------------------
// Sub‑router mounts – scoped to a specific tenant ID
// ---------------------------------------------------------------------------
router.use(
  '/:tenantId/documents',
  validateObjectId('tenantId'),
  authenticateToken,
  bindScopedTenant,
  requireInstitutionAccess({ scopeType: 'tenant' }),
  tenantDocumentRoutes
);

router.use(
  '/:tenantId/verification-history',
  validateObjectId('tenantId'),
  bindScopedTenant,
  verificationHistoryRoutes
);

router.use(
  '/:tenantId/custom-fields',
  validateObjectId('tenantId'),
  bindScopedTenant,
  customFieldRoutes
);

router.use(
  '/:tenantId/custom-field-values',
  validateObjectId('tenantId'),
  authenticateToken,
  bindScopedTenant,
  requireInstitutionAccess({ scopeType: 'tenant' }),
  customFieldValueRoutes
);

router.use(
  '/:tenantId/members',
  validateObjectId('tenantId'),
  authenticateToken,
  bindScopedTenant,
  requireInstitutionAccess({ scopeType: 'tenant' }),
  membershipRoutes
);

module.exports = router;
