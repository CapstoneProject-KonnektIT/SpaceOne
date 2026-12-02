/**
 * Centralized Google Gemini API Provider (SpaceOne AI Platform)
 *
 * Single integration boundary for all server-side Gemini calls.
 * - Reads GEMINI_API_KEY, GEMINI_MODEL, GEMINI_TIMEOUT_MS, AI_ENABLED exclusively from env.
 * - Passes API key via x-goog-api-key header (never query string, never logged/returned).
 * - Supports structured JSON outputs (responseMimeType + responseSchema).
 * - Enforces bounded timeouts & retries on transient 429/5xx responses.
 * - Extracts token usage metadata & estimated cost without storing sensitive payloads.
 * - Provides deterministic test-injection hooks so unit/integration tests verify failures safely.
 */

const DEFAULT_GEMINI_MODEL = 'gemini-3.5-flash-lite';
const DEFAULT_GEMINI_TIMEOUT_MS = 12000;
const MIN_TIMEOUT_MS = 1500;
const MAX_TIMEOUT_MS = 60000;
const TRANSIENT_STATUS_CODES = new Set([429, 500, 502, 503, 504]);

// Approximate public USD pricing per 1M tokens for known Gemini Flash/Pro tiers (null when unknown).
const MODEL_PRICING_PER_MILLION = Object.freeze({
  'gemini-3.5-flash-lite': { input: 0.075, output: 0.3 },
  'gemini-3.5-flash': { input: 0.15, output: 0.6 },
  'gemini-2.5-flash': { input: 0.15, output: 0.6 },
  'gemini-2.5-flash-lite': { input: 0.075, output: 0.3 },
  'gemini-2.5-pro': { input: 1.25, output: 5.0 },
  'gemini-2.0-flash': { input: 0.1, output: 0.4 }
});

let testProviderOverride = null;

const setProviderOverrideForTests = (overrideFnOrNull) => {
  testProviderOverride = typeof overrideFnOrNull === 'function' ? overrideFnOrNull : null;
};

const resetProviderOverrideForTests = () => {
  testProviderOverride = null;
};

const parseBooleanEnv = (value, defaultValue = true) => {
  if (value === undefined || value === null || String(value).trim() === '') {
    return defaultValue;
  }
  const normalized = String(value).trim().toLowerCase();
  if (['false', '0', 'no', 'off'].includes(normalized)) return false;
  if (['true', '1', 'yes', 'on'].includes(normalized)) return true;
  return defaultValue;
};

const resolveTimeoutMs = (overrideMs) => {
  const hasOverride =
    overrideMs !== null &&
    overrideMs !== undefined &&
    overrideMs !== '' &&
    Number.isFinite(Number(overrideMs)) &&
    Number(overrideMs) > 0;
  const envRaw = Number(process.env.GEMINI_TIMEOUT_MS);
  const candidate = hasOverride
    ? Number(overrideMs)
    : Number.isFinite(envRaw) && envRaw > 0
      ? envRaw
      : DEFAULT_GEMINI_TIMEOUT_MS;
  return Math.min(MAX_TIMEOUT_MS, Math.max(MIN_TIMEOUT_MS, Math.round(candidate)));
};

const resolveModelName = (overrideModel) => {
  if (typeof overrideModel === 'string' && overrideModel.trim()) {
    return overrideModel.trim();
  }
  if (typeof process.env.GEMINI_MODEL === 'string' && process.env.GEMINI_MODEL.trim()) {
    return process.env.GEMINI_MODEL.trim();
  }
  return DEFAULT_GEMINI_MODEL;
};

const getAiProviderStatus = () => {
  const apiKey = typeof process.env.GEMINI_API_KEY === 'string' ? process.env.GEMINI_API_KEY.trim() : '';
  const enabled = parseBooleanEnv(process.env.AI_ENABLED, true);
  const model = resolveModelName();
  const timeoutMs = resolveTimeoutMs();

  return {
    provider: 'gemini',
    enabled,
    configured: Boolean(apiKey),
    ready: Boolean(enabled && (apiKey || testProviderOverride)),
    model,
    timeoutMs,
    testOverrideActive: Boolean(testProviderOverride)
  };
};

const extractJsonBlock = (text) => {
  if (!text || typeof text !== 'string') return null;
  const trimmed = text.trim();
  try {
    return JSON.parse(trimmed);
  } catch {
    const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fenced && fenced[1]) {
      try {
        return JSON.parse(fenced[1].trim());
      } catch {
        return null;
      }
    }
    const firstBrace = trimmed.indexOf('{');
    const lastBrace = trimmed.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      try {
        return JSON.parse(trimmed.slice(firstBrace, lastBrace + 1));
      } catch {
        return null;
      }
    }
    return null;
  }
};

const estimateCostUsd = (model, inputTokens, outputTokens) => {
  const pricing = MODEL_PRICING_PER_MILLION[model];
  if (!pricing || inputTokens === null || outputTokens === null) return null;
  const cost = (inputTokens / 1_000_000) * pricing.input + (outputTokens / 1_000_000) * pricing.output;
  return Number(cost.toFixed(6));
};

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const classifyHttpError = (status) => {
  if (status === 429) return 'RATE_LIMITED';
  if (status === 401 || status === 403) return 'AUTH_ERROR';
  if (status === 400) return 'INVALID_REQUEST';
  return `PROVIDER_HTTP_${status}`;
};

/**
 * Invoke Gemini generateContent expecting structured JSON output.
 * Never throws; returns structured telemetry + safe fallback metadata.
 */
const generateStructuredJson = async ({
  systemInstruction = '',
  prompt = '',
  contents = null,
  responseSchema = null,
  temperature = 0.2,
  maxOutputTokens = 2048,
  timeoutMs = null,
  maxRetries = 2,
  model: modelOverride = null
}) => {
  const startedAt = Date.now();
  const status = getAiProviderStatus();
  const model = resolveModelName(modelOverride);
  const resolvedTimeout = resolveTimeoutMs(timeoutMs);

  if (!status.enabled) {
    return {
      ok: false,
      statusCode: 'DISABLED',
      reason: 'DISABLED',
      data: null,
      rawText: '',
      model,
      latencyMs: 0,
      usage: { inputTokens: null, outputTokens: null, totalTokens: null, estimatedCostUsd: null }
    };
  }

  if (!status.configured && !testProviderOverride) {
    return {
      ok: false,
      statusCode: 'NOT_CONFIGURED',
      reason: 'NOT_CONFIGURED',
      data: null,
      rawText: '',
      model,
      latencyMs: 0,
      usage: { inputTokens: null, outputTokens: null, totalTokens: null, estimatedCostUsd: null }
    };
  }

  const normalizedContents =
    Array.isArray(contents) && contents.length > 0
      ? contents
      : [{ role: 'user', parts: [{ text: String(prompt || '') }] }];

  const body = {
    contents: normalizedContents,
    generationConfig: {
      temperature,
      maxOutputTokens,
      responseMimeType: 'application/json',
      ...(responseSchema ? { responseSchema } : {})
    }
  };

  if (systemInstruction) {
    body.systemInstruction = {
      parts: [{ text: String(systemInstruction) }]
    };
  }

  // Test hook shortcut for deterministic unit/integration testing without live network calls
  if (testProviderOverride) {
    try {
      const mocked = await testProviderOverride({ model, body, systemInstruction, prompt, timeoutMs: resolvedTimeout });
      const latencyMs = Date.now() - startedAt;
      if (mocked?.throwError) {
        throw mocked.throwError;
      }
      if (mocked?.httpStatus && mocked.httpStatus >= 400) {
        const reason = classifyHttpError(mocked.httpStatus);
        return {
          ok: false,
          statusCode: reason,
          reason,
          data: null,
          rawText: '',
          model,
          latencyMs,
          usage: { inputTokens: null, outputTokens: null, totalTokens: null, estimatedCostUsd: null }
        };
      }
      if (mocked && mocked.ok === false) {
        return {
          ok: false,
          statusCode: mocked.reason || 'PROVIDER_ERROR',
          reason: mocked.reason || 'PROVIDER_ERROR',
          data: null,
          rawText: '',
          model,
          latencyMs,
          usage: { inputTokens: null, outputTokens: null, totalTokens: null, estimatedCostUsd: null }
        };
      }

      const rawText =
        typeof mocked?.rawText === 'string'
          ? mocked.rawText
          : mocked?.data !== undefined
            ? JSON.stringify(mocked.data)
            : '';
      const parsed = extractJsonBlock(rawText);
      const usageMeta = mocked?.usageMetadata || {};
      const inputTokens = Number.isFinite(usageMeta.promptTokenCount) ? usageMeta.promptTokenCount : null;
      const outputTokens = Number.isFinite(usageMeta.candidatesTokenCount) ? usageMeta.candidatesTokenCount : null;
      const totalTokens = Number.isFinite(usageMeta.totalTokenCount)
        ? usageMeta.totalTokenCount
        : inputTokens !== null && outputTokens !== null
          ? inputTokens + outputTokens
          : null;

      if (!parsed || typeof parsed !== 'object') {
        return {
          ok: false,
          statusCode: 'INVALID_JSON_RESPONSE',
          reason: 'INVALID_JSON_RESPONSE',
          data: null,
          rawText: '',
          model,
          latencyMs,
          usage: {
            inputTokens,
            outputTokens,
            totalTokens,
            estimatedCostUsd: estimateCostUsd(model, inputTokens, outputTokens)
          }
        };
      }

      return {
        ok: true,
        statusCode: 'SUCCESS',
        reason: null,
        data: parsed,
        rawText,
        model,
        latencyMs,
        usage: {
          inputTokens,
          outputTokens,
          totalTokens,
          estimatedCostUsd: estimateCostUsd(model, inputTokens, outputTokens)
        }
      };
    } catch (err) {
      const reason = err?.name === 'AbortError' ? 'TIMEOUT' : 'REQUEST_FAILED';
      return {
        ok: false,
        statusCode: reason,
        reason,
        data: null,
        rawText: '',
        model,
        latencyMs: Date.now() - startedAt,
        usage: { inputTokens: null, outputTokens: null, totalTokens: null, estimatedCostUsd: null }
      };
    }
  }

  const apiKey = process.env.GEMINI_API_KEY.trim();
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:generateContent`;

  const attempts = Math.max(1, Math.min(3, Number(maxRetries) + 1));
  let lastResult = null;

  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), resolvedTimeout);

    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey
        },
        body: JSON.stringify(body),
        signal: controller.signal
      });
      clearTimeout(timer);

      if (!response.ok) {
        const reason = classifyHttpError(response.status);
        lastResult = {
          ok: false,
          statusCode: reason,
          reason,
          data: null,
          rawText: '',
          model,
          latencyMs: Date.now() - startedAt,
          usage: { inputTokens: null, outputTokens: null, totalTokens: null, estimatedCostUsd: null }
        };
        if (TRANSIENT_STATUS_CODES.has(response.status) && attempt < attempts) {
          await sleep(150 * attempt);
          continue;
        }
        return lastResult;
      }

      const payload = await response.json();
      const rawText = payload?.candidates?.[0]?.content?.parts?.[0]?.text || '';
      const usageMeta = payload?.usageMetadata || {};
      const inputTokens = Number.isFinite(usageMeta.promptTokenCount) ? usageMeta.promptTokenCount : null;
      const outputTokens = Number.isFinite(usageMeta.candidatesTokenCount)
        ? usageMeta.candidatesTokenCount
        : null;
      const totalTokens = Number.isFinite(usageMeta.totalTokenCount)
        ? usageMeta.totalTokenCount
        : inputTokens !== null && outputTokens !== null
          ? inputTokens + outputTokens
          : null;
      const usage = {
        inputTokens,
        outputTokens,
        totalTokens,
        estimatedCostUsd: estimateCostUsd(model, inputTokens, outputTokens)
      };

      const parsed = extractJsonBlock(rawText);
      if (!parsed || typeof parsed !== 'object') {
        return {
          ok: false,
          statusCode: 'INVALID_JSON_RESPONSE',
          reason: 'INVALID_JSON_RESPONSE',
          data: null,
          rawText: '',
          model,
          latencyMs: Date.now() - startedAt,
          usage
        };
      }

      return {
        ok: true,
        statusCode: 'SUCCESS',
        reason: null,
        data: parsed,
        rawText,
        model,
        latencyMs: Date.now() - startedAt,
        usage
      };
    } catch (err) {
      clearTimeout(timer);
      const reason = err?.name === 'AbortError' ? 'TIMEOUT' : 'REQUEST_FAILED';
      lastResult = {
        ok: false,
        statusCode: reason,
        reason,
        data: null,
        rawText: '',
        model,
        latencyMs: Date.now() - startedAt,
        usage: { inputTokens: null, outputTokens: null, totalTokens: null, estimatedCostUsd: null }
      };
      if (attempt < attempts && reason === 'REQUEST_FAILED') {
        await sleep(150 * attempt);
        continue;
      }
      return lastResult;
    }
  }

  return lastResult;
};

module.exports = {
  DEFAULT_GEMINI_MODEL,
  DEFAULT_GEMINI_TIMEOUT_MS,
  getAiProviderStatus,
  generateStructuredJson,
  extractJsonBlock,
  setProviderOverrideForTests,
  resetProviderOverrideForTests
};
