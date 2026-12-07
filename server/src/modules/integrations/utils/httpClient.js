/**
 * Backend-Only Integration HTTP Client with Caching, Rate-Limit Detection & Test Injection
 */

const { createHttpError } = require('./provenance');

const DEFAULT_TIMEOUT_MS = 10000;
const responseCache = new Map();
const hostLastRequestAt = new Map();

let customTransport = null;

const setIntegrationHttpTransport = (fn) => {
  customTransport = typeof fn === 'function' ? fn : null;
};

const resetIntegrationHttpTransport = () => {
  customTransport = null;
};

const clearHttpCache = () => {
  responseCache.clear();
  hostLastRequestAt.clear();
};

const getCached = (key) => {
  const entry = responseCache.get(key);
  if (!entry) return null;
  if (entry.expiresAt <= Date.now()) {
    responseCache.delete(key);
    return null;
  }
  return entry.value;
};

const setCached = (key, value, ttlMs = 5 * 60 * 1000) => {
  if (!key || ttlMs <= 0) return;
  responseCache.set(key, {
    value,
    expiresAt: Date.now() + ttlMs
  });
};

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const enforceHostSpacing = async (host, minIntervalMs) => {
  if (!host || !minIntervalMs || customTransport || process.env.NODE_ENV === 'test') return;
  const lastAt = hostLastRequestAt.get(host) || 0;
  const waitMs = minIntervalMs - (Date.now() - lastAt);
  if (waitMs > 0 && waitMs <= 5000) {
    await sleep(waitMs);
  }
  hostLastRequestAt.set(host, Date.now());
};

const parseRetryAfterSeconds = (headers = {}) => {
  const retryAfter = headers['retry-after'] || headers['Retry-After'];
  if (retryAfter !== undefined) {
    const secs = Number(retryAfter);
    if (Number.isFinite(secs) && secs > 0) return Math.ceil(secs);
  }
  const reset = headers['x-ratelimit-reset'] || headers['X-RateLimit-Reset'];
  if (reset !== undefined) {
    const resetEpoch = Number(reset);
    if (Number.isFinite(resetEpoch) && resetEpoch > 0) {
      return Math.max(1, Math.ceil(resetEpoch - Date.now() / 1000));
    }
  }
  return 60;
};

const normalizeHeaders = (rawHeaders) => {
  const out = {};
  if (!rawHeaders) return out;
  if (typeof rawHeaders.forEach === 'function') {
    rawHeaders.forEach((v, k) => {
      out[String(k).toLowerCase()] = v;
    });
  } else if (typeof rawHeaders === 'object') {
    Object.entries(rawHeaders).forEach(([k, v]) => {
      out[String(k).toLowerCase()] = v;
    });
  }
  return out;
};

const performRequest = async ({
  url,
  method = 'GET',
  headers = {},
  body = undefined,
  timeoutMs = DEFAULT_TIMEOUT_MS,
  minHostIntervalMs = 0,
  retries = 1
}) => {
  const parsed = new URL(url);
  await enforceHostSpacing(parsed.hostname, minHostIntervalMs);

  const reqHeaders = {
    'User-Agent': 'SpaceOne-Integrations/1.0',
    Accept: 'application/json',
    ...headers
  };

  let attempt = 0;
  const maxAttempts = Math.max(1, retries + 1);

  while (attempt < maxAttempts) {
    attempt += 1;
    try {
      let status;
      let respHeaders;
      let data;

      if (customTransport) {
        const res = await customTransport({ url, method, headers: reqHeaders, body });
        status = res?.status ?? 200;
        respHeaders = normalizeHeaders(res?.headers);
        data = res?.data;
      } else {
        const resp = await fetch(url, {
          method,
          headers: reqHeaders,
          body,
          signal: AbortSignal.timeout(timeoutMs)
        });
        status = resp.status;
        respHeaders = normalizeHeaders(resp.headers);
        const text = await resp.text();
        try {
          data = text ? JSON.parse(text) : null;
        } catch {
          data = text;
        }
      }

      if (
        status === 429 ||
        (status === 403 && respHeaders['x-ratelimit-remaining'] === '0')
      ) {
        const retryAfterSeconds = parseRetryAfterSeconds(respHeaders);
        throw createHttpError(
          'External provider rate limit reached. Please retry after the cooldown window.',
          429,
          'PROVIDER_RATE_LIMITED',
          { retryAfterSeconds }
        );
      }

      if ([502, 503, 504].includes(status) && attempt < maxAttempts) {
        await sleep(120 * attempt);
        continue;
      }

      return { ok: status >= 200 && status < 300, status, headers: respHeaders, data };
    } catch (err) {
      if (err.code === 'PROVIDER_RATE_LIMITED') throw err;
      if (attempt < maxAttempts && !['AbortError', 'TimeoutError'].includes(err?.name)) {
        await sleep(120 * attempt);
        continue;
      }
      if (['AbortError', 'TimeoutError'].includes(err?.name)) {
        throw createHttpError('External provider request timed out', 504, 'PROVIDER_TIMEOUT');
      }
      throw createHttpError(err.message || 'External provider request failed', 502, 'PROVIDER_REQUEST_FAILED');
    }
  }

  throw createHttpError('External provider request failed', 502, 'PROVIDER_REQUEST_FAILED');
};

module.exports = {
  performRequest,
  getCached,
  setCached,
  clearHttpCache,
  setIntegrationHttpTransport,
  resetIntegrationHttpTransport
};
