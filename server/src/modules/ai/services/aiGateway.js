/**
 * Centralized AI Request Gateway
 *
 * Enforces rate limiting, feature enablement, daily user quotas, usage accounting,
 * and consistent error responses before any AI module invokes the orchestrator.
 */

const rateLimit = require('express-rate-limit');
const {
  assertAiFeatureEnabled,
  resolveRoleCategory,
  createHttpError
} = require('./aiPermissionService');
const { assertDailyQuotaAvailable, recordUsageEvent } = require('./aiUsageService');

const buildAiRateLimiter = ({ max = 20, windowMs = 60 * 1000, enableInTest = false } = {}) =>
  rateLimit({
    windowMs,
    max,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: (req) => (req.user?._id ? `ai_user_${req.user._id}` : `ai_anon`),
    skip: () => process.env.NODE_ENV === 'test' && !enableInTest,
    handler: (req, res) => {
      res.status(429).json({
        success: false,
        code: 'AI_RATE_LIMITED',
        message: 'Too many AI requests in a short window. Please pause briefly and retry.'
      });
    }
  });

const defaultAiRateLimiter = buildAiRateLimiter();

/**
 * Wrap an AI handler with feature-flag gating, daily quota verification, and AIUsage logging.
 */
const runThroughGateway = async ({
  req,
  feature,
  tenantId = null,
  organizationId = null,
  skipQuota = false,
  handler
}) => {
  const startedAt = Date.now();
  if (!req.user || !req.user._id) {
    throw createHttpError('Authentication required', 401, 'UNAUTHORIZED');
  }

  const settings = await assertAiFeatureEnabled(feature);
  const roleCategory = await resolveRoleCategory(req.user, {
    institutionId: tenantId,
    recruiterOrganizationId: organizationId
  });

  if (!skipQuota) {
    try {
      await assertDailyQuotaAvailable({
        userId: req.user._id,
        settings,
        roleCategory
      });
    } catch (quotaErr) {
      await recordUsageEvent({
        userId: req.user._id,
        tenantId,
        organizationId,
        roleCategory,
        feature,
        statusOverride: 'QUOTA_EXCEEDED',
        latencyMs: Date.now() - startedAt,
        errorCode: quotaErr.code || 'AI_DAILY_QUOTA_EXCEEDED'
      });
      throw quotaErr;
    }
  }

  let capturedProviderResult = null;
  const trackProviderResult = (providerResp) => {
    if (providerResp && typeof providerResp === 'object') {
      capturedProviderResult = providerResp;
    }
  };

  try {
    const result = await handler({
      settings,
      roleCategory,
      trackProviderResult
    });

    await recordUsageEvent({
      userId: req.user._id,
      tenantId,
      organizationId,
      roleCategory,
      feature,
      providerResult: capturedProviderResult,
      statusOverride: capturedProviderResult ? undefined : 'FALLBACK_DETERMINISTIC',
      latencyMs: Date.now() - startedAt
    });

    return result;
  } catch (err) {
    await recordUsageEvent({
      userId: req.user._id,
      tenantId,
      organizationId,
      roleCategory,
      feature,
      providerResult: capturedProviderResult,
      statusOverride:
        err.code === 'ACTIVE_EXAM_AI_RESTRICTED' || err.statusCode === 403 ? 'BLOCKED' : 'PROVIDER_ERROR',
      latencyMs: Date.now() - startedAt,
      errorCode: err.code || err.message
    });
    throw err;
  }
};

module.exports = {
  buildAiRateLimiter,
  defaultAiRateLimiter,
  runThroughGateway
};
