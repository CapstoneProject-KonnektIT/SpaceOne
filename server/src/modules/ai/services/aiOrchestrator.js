/**
 * Centralized AI Orchestrator
 *
 * Coordinates prompt generation, Gemini invocation, schema validation, short-TTL
 * caching for read-only insights, and deterministic fallback envelopes.
 */

const crypto = require('crypto');
const { getAiProviderStatus, generateStructuredJson } = require('../providers/geminiProvider');
const {
  validateStructuredOutput,
  buildAiEnvelope,
  DEFAULT_DISCLAIMER
} = require('./responseValidator');

const CACHE_TTL_MS = 45 * 1000;
const responseCache = new Map();

const clearOrchestratorCache = () => {
  responseCache.clear();
};

const computeCacheKey = (prefix, payload) => {
  const hash = crypto.createHash('sha256').update(JSON.stringify(payload ?? {})).digest('hex').slice(0, 20);
  return `${prefix}:${hash}`;
};

const mapProviderStatusToEnvelopeStatus = (reason) => {
  if (!reason) return 'NOT_CONFIGURED';
  if (reason === 'NOT_CONFIGURED') return 'NOT_CONFIGURED';
  if (reason === 'DISABLED') return 'DISABLED';
  if (reason === 'TIMEOUT') return 'TIMEOUT';
  if (reason === 'RATE_LIMITED') return 'RATE_LIMITED';
  if (reason === 'INVALID_JSON_RESPONSE') return 'INVALID_OUTPUT';
  return 'PROVIDER_ERROR';
};

/**
 * Execute a structured AI enrichment over verified deterministic data.
 * Always returns `{ envelope, providerResult }` without fabricating AI responses.
 */
const orchestrateStructuredAi = async ({
  feature,
  verifiedData,
  promptSpec,
  disclaimer = DEFAULT_DISCLAIMER,
  temperature = 0.2,
  maxOutputTokens = 2048,
  timeoutMs = null,
  useCache = false,
  cacheScopeKey = null,
  trackProviderResult = null
}) => {
  const providerStatus = getAiProviderStatus();

  if (useCache && cacheScopeKey) {
    const key = computeCacheKey(feature, { cacheScopeKey, verifiedData });
    const cached = responseCache.get(key);
    if (cached && cached.expiresAt > Date.now()) {
      return {
        envelope: cached.envelope,
        providerResult: {
          ok: cached.envelope.aiMeta.status === 'OK',
          statusCode: cached.envelope.aiMeta.status === 'OK' ? 'SUCCESS' : cached.envelope.aiMeta.status,
          latencyMs: 0,
          usage: { inputTokens: 0, outputTokens: 0, totalTokens: 0, estimatedCostUsd: 0 }
        },
        fromCache: true
      };
    }
  }

  if (!providerStatus.ready) {
    const aiStatus = !providerStatus.enabled ? 'DISABLED' : 'NOT_CONFIGURED';
    const providerResult = {
      ok: false,
      statusCode: aiStatus,
      reason: aiStatus,
      model: providerStatus.model,
      latencyMs: 0,
      usage: { inputTokens: null, outputTokens: null, totalTokens: null, estimatedCostUsd: null }
    };
    if (trackProviderResult) trackProviderResult(providerResult);
    return {
      envelope: buildAiEnvelope({
        verifiedData,
        aiInsights: null,
        providerStatus,
        aiStatus,
        disclaimer
      }),
      providerResult,
      fromCache: false
    };
  }

  const providerResult = await generateStructuredJson({
    systemInstruction: promptSpec.systemInstruction,
    prompt: promptSpec.prompt,
    contents: promptSpec.contents || null,
    responseSchema: promptSpec.responseSchema || null,
    temperature,
    maxOutputTokens,
    timeoutMs
  });

  if (trackProviderResult) {
    trackProviderResult(providerResult);
  }

  if (!providerResult.ok) {
    return {
      envelope: buildAiEnvelope({
        verifiedData,
        aiInsights: null,
        providerStatus,
        aiStatus: mapProviderStatusToEnvelopeStatus(providerResult.statusCode || providerResult.reason),
        disclaimer
      }),
      providerResult,
      fromCache: false
    };
  }

  const validated = validateStructuredOutput(providerResult.data, promptSpec.schema);
  if (!validated.ok) {
    const invalidResult = {
      ...providerResult,
      ok: false,
      statusCode: 'INVALID_JSON_RESPONSE',
      reason: validated.error
    };
    if (trackProviderResult) trackProviderResult(invalidResult);
    return {
      envelope: buildAiEnvelope({
        verifiedData,
        aiInsights: null,
        providerStatus,
        aiStatus: 'INVALID_OUTPUT',
        disclaimer
      }),
      providerResult: invalidResult,
      fromCache: false
    };
  }

  const envelope = buildAiEnvelope({
    verifiedData,
    aiInsights: validated.data,
    providerStatus,
    aiStatus: 'OK',
    disclaimer
  });

  if (useCache && cacheScopeKey) {
    const key = computeCacheKey(feature, { cacheScopeKey, verifiedData });
    responseCache.set(key, {
      envelope,
      expiresAt: Date.now() + CACHE_TTL_MS
    });
  }

  return { envelope, providerResult, fromCache: false };
};

module.exports = {
  orchestrateStructuredAi,
  clearOrchestratorCache
};
