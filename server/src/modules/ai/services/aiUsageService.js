/**
 * Centralized AI Usage Accounting, Daily Quotas & Anomaly Detection
 *
 * Tracks provider calls, fallback events, tokens, latency, and estimated cost
 * cleanly without logging raw prompts, secrets, or student PII.
 */

const AIUsage = require('../models/AIUsage');
const { getAiProviderStatus } = require('../providers/geminiProvider');
const { createHttpError } = require('./aiPermissionService');

const startOfUtcDay = () => {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 0, 0, 0, 0));
};

const getDailyQuotaLimit = (settings, roleCategory) => {
  const limits = settings?.aiSettings?.dailyLimits || {};
  const defaults = {
    student: 40,
    teacher: 60,
    recruiter: 60,
    institutionAdmin: 40,
    platformAdmin: 100
  };
  return Number(limits[roleCategory]) || defaults[roleCategory] || 40;
};

const getUserDailyUsageCount = async (userId) => {
  const since = startOfUtcDay();
  return AIUsage.countDocuments({
    userId,
    createdAt: { $gte: since },
    status: { $nin: ['DISABLED', 'BLOCKED'] }
  });
};

const assertDailyQuotaAvailable = async ({ userId, settings, roleCategory }) => {
  const limit = getDailyQuotaLimit(settings, roleCategory);
  const used = await getUserDailyUsageCount(userId);
  if (used >= limit) {
    const err = createHttpError(
      `Daily AI request quota reached (${used}/${limit}). Quota resets at 00:00 UTC.`,
      429,
      'AI_DAILY_QUOTA_EXCEEDED'
    );
    err.retryAfterSeconds = 3600;
    throw err;
  }
  return { used, limit, remaining: Math.max(0, limit - used) };
};

const recordUsageEvent = async ({
  userId,
  tenantId = null,
  organizationId = null,
  roleCategory = 'student',
  feature,
  providerResult = null,
  statusOverride = null,
  latencyMs = 0,
  errorCode = ''
}) => {
  try {
    const statusMeta = getAiProviderStatus();
    const resolvedStatus =
      statusOverride ||
      (providerResult?.ok
        ? 'SUCCESS'
        : providerResult?.statusCode === 'NOT_CONFIGURED'
          ? 'NOT_CONFIGURED'
          : providerResult?.statusCode === 'DISABLED'
            ? 'DISABLED'
            : providerResult?.statusCode === 'TIMEOUT'
              ? 'TIMEOUT'
              : providerResult?.statusCode === 'RATE_LIMITED'
                ? 'RATE_LIMITED'
                : providerResult?.statusCode === 'INVALID_JSON_RESPONSE'
                  ? 'VALIDATION_ERROR'
                  : providerResult
                    ? 'PROVIDER_ERROR'
                    : 'FALLBACK_DETERMINISTIC');

    await AIUsage.create({
      userId,
      tenantId: tenantId || null,
      organizationId: organizationId || null,
      roleCategory,
      feature,
      provider: statusMeta.provider || 'gemini',
      model: providerResult?.model || statusMeta.model || '',
      inputTokens: providerResult?.usage?.inputTokens ?? null,
      outputTokens: providerResult?.usage?.outputTokens ?? null,
      totalTokens: providerResult?.usage?.totalTokens ?? null,
      latencyMs: Math.max(0, Math.round(providerResult?.latencyMs ?? latencyMs ?? 0)),
      status: resolvedStatus,
      errorCode: String(errorCode || providerResult?.reason || '').slice(0, 80),
      estimatedCostUsd: providerResult?.usage?.estimatedCostUsd ?? null
    });
  } catch {
    // Telemetry write failure must never break user response path
  }
};

const detectUsageAnomalies = ({ totalRequests, errorCount, rateLimitedCount, topUsers }) => {
  const anomalies = [];
  const errorRate = totalRequests > 0 ? errorCount / totalRequests : 0;

  if (totalRequests >= 10 && errorRate >= 0.25) {
    anomalies.push({
      severity: 'HIGH',
      code: 'HIGH_AI_ERROR_RATE',
      message: `${Math.round(errorRate * 100)}% of recent AI requests experienced provider or validation errors.`
    });
  }

  if (rateLimitedCount >= 5) {
    anomalies.push({
      severity: 'MEDIUM',
      code: 'QUOTA_OR_RATE_LIMIT_SPIKE',
      message: `${rateLimitedCount} AI requests hit rate limits or daily quotas in the selected window.`
    });
  }

  for (const userRow of topUsers || []) {
    if (userRow.count >= 35) {
      anomalies.push({
        severity: 'LOW',
        code: 'HEAVY_USER_VOLUME',
        message: `Account ${userRow.userId} generated ${userRow.count} AI requests in the window (review only; no automated action).`
      });
    }
  }

  return anomalies;
};

const getUsageSummary = async ({ days = 7, tenantId = null } = {}) => {
  const lookbackDays = Math.min(90, Math.max(1, Number(days) || 7));
  const since = new Date(Date.now() - lookbackDays * 24 * 60 * 60 * 1000);

  const match = { createdAt: { $gte: since } };
  if (tenantId) {
    match.tenantId = tenantId;
  }

  const [totalsAgg, byFeatureAgg, byStatusAgg, topUsersAgg, dailyAgg] = await Promise.all([
    AIUsage.aggregate([
      { $match: match },
      {
        $group: {
          _id: null,
          totalRequests: { $sum: 1 },
          totalInputTokens: { $sum: { $ifNull: ['$inputTokens', 0] } },
          totalOutputTokens: { $sum: { $ifNull: ['$outputTokens', 0] } },
          totalTokens: { $sum: { $ifNull: ['$totalTokens', 0] } },
          avgLatencyMs: { $avg: '$latencyMs' },
          totalEstimatedCostUsd: { $sum: { $ifNull: ['$estimatedCostUsd', 0] } },
          errorCount: {
            $sum: {
              $cond: [{ $in: ['$status', ['TIMEOUT', 'PROVIDER_ERROR', 'VALIDATION_ERROR']] }, 1, 0]
            }
          },
          rateLimitedCount: {
            $sum: {
              $cond: [{ $in: ['$status', ['RATE_LIMITED', 'QUOTA_EXCEEDED']] }, 1, 0]
            }
          }
        }
      }
    ]),
    AIUsage.aggregate([
      { $match: match },
      {
        $group: {
          _id: '$feature',
          requests: { $sum: 1 },
          totalTokens: { $sum: { $ifNull: ['$totalTokens', 0] } },
          avgLatencyMs: { $avg: '$latencyMs' },
          errors: {
            $sum: {
              $cond: [{ $in: ['$status', ['TIMEOUT', 'PROVIDER_ERROR', 'VALIDATION_ERROR']] }, 1, 0]
            }
          }
        }
      },
      { $sort: { requests: -1 } }
    ]),
    AIUsage.aggregate([
      { $match: match },
      { $group: { _id: '$status', count: { $sum: 1 } } },
      { $sort: { count: -1 } }
    ]),
    AIUsage.aggregate([
      { $match: match },
      { $group: { _id: '$userId', count: { $sum: 1 } } },
      { $sort: { count: -1 } },
      { $limit: 5 }
    ]),
    AIUsage.aggregate([
      { $match: match },
      {
        $group: {
          _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
          requests: { $sum: 1 },
          totalTokens: { $sum: { $ifNull: ['$totalTokens', 0] } }
        }
      },
      { $sort: { _id: 1 } }
    ])
  ]);

  const totals = totalsAgg[0] || {
    totalRequests: 0,
    totalInputTokens: 0,
    totalOutputTokens: 0,
    totalTokens: 0,
    avgLatencyMs: 0,
    totalEstimatedCostUsd: 0,
    errorCount: 0,
    rateLimitedCount: 0
  };

  const topUsers = topUsersAgg.map((r) => ({ userId: String(r._id), count: r.count }));

  return {
    windowDays: lookbackDays,
    providerStatus: getAiProviderStatus(),
    totals: {
      totalRequests: totals.totalRequests,
      totalInputTokens: totals.totalInputTokens,
      totalOutputTokens: totals.totalOutputTokens,
      totalTokens: totals.totalTokens,
      avgLatencyMs: Math.round(totals.avgLatencyMs || 0),
      totalEstimatedCostUsd: Number((totals.totalEstimatedCostUsd || 0).toFixed(4)),
      errorCount: totals.errorCount,
      rateLimitedCount: totals.rateLimitedCount
    },
    byFeature: byFeatureAgg.map((row) => ({
      feature: row._id,
      requests: row.requests,
      totalTokens: row.totalTokens,
      avgLatencyMs: Math.round(row.avgLatencyMs || 0),
      errors: row.errors
    })),
    byStatus: byStatusAgg.map((row) => ({ status: row._id, count: row.count })),
    dailyTrend: dailyAgg.map((row) => ({
      date: row._id,
      requests: row.requests,
      totalTokens: row.totalTokens
    })),
    anomalies: detectUsageAnomalies({
      totalRequests: totals.totalRequests,
      errorCount: totals.errorCount,
      rateLimitedCount: totals.rateLimitedCount,
      topUsers
    })
  };
};

module.exports = {
  getDailyQuotaLimit,
  getUserDailyUsageCount,
  assertDailyQuotaAvailable,
  recordUsageEvent,
  detectUsageAnomalies,
  getUsageSummary
};
