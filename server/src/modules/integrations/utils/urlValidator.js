/**
 * SSRF-Safe Public URL & Manual Platform Domain Validators
 */

const { PROVIDERS, createHttpError } = require('./provenance');

const MANUAL_PLATFORM_CONFIG = Object.freeze({
  [PROVIDERS.LEETCODE]: {
    label: 'LeetCode',
    hosts: ['leetcode.com', 'www.leetcode.com'],
    buildUrl: (username) => `https://leetcode.com/u/${encodeURIComponent(username)}/`
  },
  [PROVIDERS.CODECHEF]: {
    label: 'CodeChef',
    hosts: ['codechef.com', 'www.codechef.com'],
    buildUrl: (username) => `https://www.codechef.com/users/${encodeURIComponent(username)}`
  },
  [PROVIDERS.HACKERRANK]: {
    label: 'HackerRank',
    hosts: ['hackerrank.com', 'www.hackerrank.com'],
    buildUrl: (username) => `https://www.hackerrank.com/profile/${encodeURIComponent(username)}`
  }
});

const PRIVATE_OR_LOCAL_HOST_REGEX =
  /^(localhost|127\.\d+\.\d+\.\d+|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[0-1])\.\d+\.\d+|169\.254\.\d+\.\d+|0\.0\.0\.0|\[?::1\]?|.*\.local|.*\.internal)$/i;

const isSafePublicHttpUrl = (rawUrl) => {
  if (!rawUrl || typeof rawUrl !== 'string') return false;
  let parsed;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return false;
  }
  if (!['http:', 'https:'].includes(parsed.protocol)) return false;
  if (parsed.username || parsed.password) return false;
  const hostname = (parsed.hostname || '').toLowerCase();
  if (!hostname || !hostname.includes('.') || PRIVATE_OR_LOCAL_HOST_REGEX.test(hostname)) {
    return false;
  }
  return true;
};

const normalizeUsernameInput = (username) => {
  const clean = String(username || '').trim();
  if (!clean) return '';
  if (!/^[a-zA-Z0-9._-]{2,64}$/.test(clean)) {
    throw createHttpError(
      'Username may contain only letters, numbers, dots, underscores, and hyphens (2-64 chars)',
      400,
      'INVALID_USERNAME'
    );
  }
  return clean;
};

const extractUsernameFromUrl = (parsedUrl) => {
  const segments = parsedUrl.pathname.split('/').filter(Boolean);
  if (segments.length === 0) return '';
  return decodeURIComponent(segments[segments.length - 1]).slice(0, 64);
};

const validateManualProfileInput = ({ provider, username = '', profileUrl = '' }) => {
  const spec = MANUAL_PLATFORM_CONFIG[provider];
  if (!spec) {
    throw createHttpError(`Unsupported manual profile provider: ${provider}`, 400, 'UNSUPPORTED_PROVIDER');
  }

  const cleanUsername = username ? normalizeUsernameInput(username) : '';
  const trimmedUrl = String(profileUrl || '').trim();

  if (!trimmedUrl && !cleanUsername) {
    throw createHttpError(
      `Provide either your ${spec.label} username or profile URL`,
      400,
      'MANUAL_PROFILE_INPUT_REQUIRED'
    );
  }

  if (!trimmedUrl && cleanUsername) {
    return {
      username: cleanUsername,
      profileUrl: spec.buildUrl(cleanUsername)
    };
  }

  if (!isSafePublicHttpUrl(trimmedUrl)) {
    throw createHttpError(
      `Invalid or unsafe URL provided for ${spec.label}. Use a public HTTPS URL.`,
      400,
      'INVALID_PROFILE_URL'
    );
  }

  const parsed = new URL(trimmedUrl);
  const host = parsed.hostname.toLowerCase();
  if (!spec.hosts.includes(host)) {
    throw createHttpError(
      `URL domain "${host}" does not match supported ${spec.label} domains (${spec.hosts.join(', ')})`,
      400,
      'UNSUPPORTED_PLATFORM_DOMAIN'
    );
  }

  if (parsed.pathname === '/' || parsed.pathname.trim() === '') {
    throw createHttpError(
      `Please enter the full ${spec.label} profile path including your handle.`,
      400,
      'INCOMPLETE_PROFILE_URL'
    );
  }

  const inferredUsername = cleanUsername || extractUsernameFromUrl(parsed);
  return {
    username: inferredUsername,
    profileUrl: parsed.toString()
  };
};

module.exports = {
  MANUAL_PLATFORM_CONFIG,
  isSafePublicHttpUrl,
  normalizeUsernameInput,
  validateManualProfileInput
};
