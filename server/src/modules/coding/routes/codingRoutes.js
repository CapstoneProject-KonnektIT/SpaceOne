const express = require('express');
const rateLimit = require('express-rate-limit');
const { authenticate, optionalAuthenticate } = require('../../../middleware/authMiddleware');
const { authorizePlatformRole } = require('../../../middleware/roleMiddleware');
const { institutionContext } = require('../../../middleware/institutionContext');
const { validateObjectId } = require('../../../middleware/validateObjectId');
const codingController = require('../controllers/codingController');
const {
  validateCreateProblem,
  validateRunCode,
  validateSubmitCode,
  validateAdminSettle
} = require('../validators/codingValidators');
const { getCodingConfig } = require('../config/codingConfig');
const { getModuleReadiness } = require('../services/quotaService');

const router = express.Router();

const executionRateLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute window (aligned with OnlineCompiler.io 30 req/min free-tier burst)
  max: process.env.NODE_ENV === 'test' ? 1000 : 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: 'Too many code execution requests. Please wait a moment before trying again.'
  }
});

/**
 * Ensures execution configuration, API key, and ledger boot checks are ready before
 * accepting execution requests. Fails closed (503) without leaking secrets.
 */
const requireExecutionReady = (req, res, next) => {
  const readiness = getModuleReadiness();
  if (readiness.reason === 'BOOT_LEDGER_COUNT_MISMATCH') {
    return res.status(503).json({
      success: false,
      code: 'LEDGER_INTEGRITY_HALT',
      message: 'Code execution is halted pending administrator ledger verification.'
    });
  }

  let cfg;
  try {
    cfg = getCodingConfig();
  } catch {
    return res.status(503).json({
      success: false,
      code: 'CODING_CONFIG_INVALID',
      message: 'Code execution service configuration is invalid or incomplete.'
    });
  }

  if (!cfg.configured || !cfg.apiKeyConfigured) {
    return res.status(503).json({
      success: false,
      code: 'EXECUTION_NOT_CONFIGURED',
      message: 'Code execution service is currently unavailable (provider credentials not configured).'
    });
  }

  return next();
};

// Public / Optional-Auth Discovery
router.get('/languages', codingController.getLanguages);
router.get('/problems', optionalAuthenticate, institutionContext, codingController.listProblems);
router.get(
  '/problems/:idOrSlug',
  optionalAuthenticate,
  institutionContext,
  codingController.getProblem
);

// Authoring & Lifecycle Management
router.post(
  '/problems',
  authenticate,
  institutionContext,
  validateCreateProblem,
  codingController.createProblem
);
router.get(
  '/problems/:idOrSlug/manage',
  authenticate,
  institutionContext,
  codingController.getProblemManage
);
router.patch(
  '/problems/:idOrSlug',
  authenticate,
  institutionContext,
  codingController.updateProblem
);
router.post(
  '/problems/:idOrSlug/publish',
  authenticate,
  institutionContext,
  codingController.publishProblem
);
router.post(
  '/problems/:idOrSlug/archive',
  authenticate,
  institutionContext,
  codingController.archiveProblem
);

// Execution & Submissions
router.post(
  '/run',
  authenticate,
  executionRateLimiter,
  requireExecutionReady,
  validateRunCode,
  codingController.runCode
);
router.post(
  '/submissions',
  authenticate,
  executionRateLimiter,
  requireExecutionReady,
  validateSubmitCode,
  codingController.submitSolution
);
router.get('/submissions/me', authenticate, codingController.listMySubmissions);
router.get('/submissions/:submissionId', authenticate, validateObjectId('submissionId'), codingController.getSubmission);
router.get('/progress/me', authenticate, codingController.getMyProgress);

// PLATFORM_ADMIN Quota Ledger & Recovery Management
router.get(
  '/admin/quota',
  authenticate,
  authorizePlatformRole('PLATFORM_ADMIN'),
  codingController.getQuotaStatus
);
router.get(
  '/admin/reservations',
  authenticate,
  authorizePlatformRole('PLATFORM_ADMIN'),
  codingController.getOpenReservations
);
router.post(
  '/admin/reservations/:reservationId/settle',
  authenticate,
  authorizePlatformRole('PLATFORM_ADMIN'),
  validateAdminSettle,
  codingController.settleReservationByAdmin
);
router.post(
  '/admin/quota/sweep',
  authenticate,
  authorizePlatformRole('PLATFORM_ADMIN'),
  codingController.triggerQuotaSweep
);
router.get(
  '/admin/discrepancies',
  authenticate,
  authorizePlatformRole('PLATFORM_ADMIN'),
  codingController.getDiscrepancies
);

module.exports = router;
