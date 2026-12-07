/**
 * Shared Integration Constants, Provenance Enums & Response Sanitizers
 */

const PROVIDERS = Object.freeze({
  GITHUB: 'github',
  CODEFORCES: 'codeforces',
  LINKEDIN: 'linkedin',
  LEETCODE: 'leetcode',
  CODECHEF: 'codechef',
  HACKERRANK: 'hackerrank'
});

const SUPPORTED_PROVIDERS = Object.freeze(Object.values(PROVIDERS));

const PROVENANCE = Object.freeze({
  OFFICIAL_API: 'OFFICIAL_API',
  OAUTH_PROFILE: 'OAUTH_PROFILE',
  USER_PROVIDED: 'USER_PROVIDED',
  USER_REPORTED: 'USER_REPORTED',
  SPACEONE_INTERNAL: 'SPACEONE_INTERNAL'
});

const PROVENANCE_VALUES = Object.freeze(Object.values(PROVENANCE));

const CONNECTION_METHODS = Object.freeze({
  OAUTH: 'OAUTH',
  PUBLIC_API: 'PUBLIC_API',
  MANUAL_URL: 'MANUAL_URL'
});

const OWNERSHIP_STATUS = Object.freeze({
  VERIFIED_OAUTH: 'VERIFIED_OAUTH',
  VERIFIED_CHALLENGE: 'VERIFIED_CHALLENGE',
  PENDING_VERIFICATION: 'PENDING_VERIFICATION',
  UNVERIFIED: 'UNVERIFIED'
});

const CONNECTION_STATUS = Object.freeze({
  CONNECTED: 'CONNECTED',
  DISCONNECTED: 'DISCONNECTED',
  ERROR: 'ERROR',
  EXPIRED: 'EXPIRED',
  NEEDS_REAUTH: 'NEEDS_REAUTH'
});

const SYNC_STATUS = Object.freeze({
  IDLE: 'IDLE',
  SYNCING: 'SYNCING',
  SUCCESS: 'SUCCESS',
  RATE_LIMITED: 'RATE_LIMITED',
  FAILED: 'FAILED',
  MANUAL_ONLY: 'MANUAL_ONLY'
});

const VISIBILITY_SCOPES = Object.freeze({
  PRIVATE: 'PRIVATE',
  INSTITUTION: 'INSTITUTION',
  RECRUITERS: 'RECRUITERS',
  PUBLIC: 'PUBLIC'
});

const VISIBILITY_VALUES = Object.freeze(Object.values(VISIBILITY_SCOPES));

const createHttpError = (message, statusCode = 500, code = null, extra = {}) => {
  const err = new Error(message);
  err.statusCode = statusCode;
  if (code) err.code = code;
  Object.entries(extra || {}).forEach(([k, v]) => {
    if (v !== undefined) err[k] = v;
  });
  return err;
};

/**
 * Strip encrypted OAuth credentials or internal secrets before sending connection docs to clients.
 */
const sanitizeConnectionForClient = (doc) => {
  if (!doc || typeof doc !== 'object') return null;
  const plain = typeof doc.toObject === 'function' ? doc.toObject() : { ...doc };
  delete plain.oauthCredentials;
  delete plain.__v;
  if (plain.verificationChallenge && typeof plain.verificationChallenge === 'object') {
    plain.verificationChallenge = {
      token: plain.verificationChallenge.token || '',
      targetField: plain.verificationChallenge.targetField || '',
      instructions: plain.verificationChallenge.instructions || '',
      expiresAt: plain.verificationChallenge.expiresAt || null
    };
  }
  return plain;
};

module.exports = {
  PROVIDERS,
  SUPPORTED_PROVIDERS,
  PROVENANCE,
  PROVENANCE_VALUES,
  CONNECTION_METHODS,
  OWNERSHIP_STATUS,
  CONNECTION_STATUS,
  SYNC_STATUS,
  VISIBILITY_SCOPES,
  VISIBILITY_VALUES,
  createHttpError,
  sanitizeConnectionForClient
};
