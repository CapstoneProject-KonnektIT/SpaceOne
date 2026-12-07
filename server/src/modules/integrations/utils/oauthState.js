/**
 * Signed Single-Use OAuth State & Replay Guard for Integration Linking
 */

const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const { createHttpError } = require('./provenance');

const consumedStates = new Map();

const getOAuthStateSecret = () =>
  process.env.JWT_ACCESS_SECRET || 'dev-spaceone-access-secret-32-chars-min';

const pruneConsumedStates = (now = Date.now()) => {
  for (const [stateId, expiresAtMs] of consumedStates.entries()) {
    if (!Number.isFinite(expiresAtMs) || expiresAtMs <= now) {
      consumedStates.delete(stateId);
    }
  }
};

const createIntegrationOAuthState = ({ provider, userId }) => {
  if (!provider || !userId) {
    throw createHttpError('Provider and authenticated userId are required for OAuth state', 400, 'INVALID_OAUTH_STATE_INPUT');
  }

  const stateId = crypto.randomBytes(16).toString('hex');
  const nonce = crypto.randomBytes(16).toString('hex');

  const state = jwt.sign(
    {
      purpose: 'integration_oauth_state',
      provider: String(provider).toLowerCase(),
      userId: String(userId),
      stateId,
      nonce
    },
    getOAuthStateSecret(),
    { expiresIn: '10m' }
  );

  return { state, stateId, nonce };
};

const peekIntegrationOAuthState = (state, expectedProvider = null) => {
  if (!state || typeof state !== 'string') return null;

  let decoded;
  try {
    decoded = jwt.verify(state, getOAuthStateSecret());
  } catch {
    return null;
  }

  if (
    !decoded ||
    decoded.purpose !== 'integration_oauth_state' ||
    !decoded.provider ||
    !decoded.userId ||
    !decoded.stateId ||
    typeof decoded.nonce !== 'string' ||
    !decoded.nonce
  ) {
    return null;
  }

  if (expectedProvider && decoded.provider !== String(expectedProvider).toLowerCase()) {
    return null;
  }

  return decoded;
};

const verifyAndConsumeIntegrationOAuthState = ({
  state,
  expectedProvider,
  cookieState = null,
  requireCookieState = false
}) => {
  if (!state || typeof state !== 'string') {
    throw createHttpError('Missing OAuth state parameter', 400, 'OAUTH_INVALID_STATE');
  }

  if (requireCookieState && !cookieState) {
    throw createHttpError('Missing OAuth state cookie', 401, 'OAUTH_INVALID_STATE');
  }

  if (cookieState && cookieState !== state) {
    throw createHttpError('OAuth state cookie mismatch', 401, 'OAUTH_INVALID_STATE');
  }

  let decoded;
  try {
    decoded = jwt.verify(state, getOAuthStateSecret());
  } catch {
    throw createHttpError('Invalid or expired OAuth state', 401, 'OAUTH_INVALID_STATE');
  }

  if (
    !decoded ||
    decoded.purpose !== 'integration_oauth_state' ||
    decoded.provider !== String(expectedProvider).toLowerCase() ||
    !decoded.userId ||
    !decoded.stateId ||
    typeof decoded.nonce !== 'string' ||
    !decoded.nonce
  ) {
    throw createHttpError('OAuth state context mismatch', 401, 'OAUTH_INVALID_STATE');
  }

  const now = Date.now();
  pruneConsumedStates(now);
  if (consumedStates.has(decoded.stateId)) {
    throw createHttpError('OAuth state has already been consumed', 401, 'OAUTH_REPLAY_DETECTED');
  }

  const expiresAtMs = typeof decoded.exp === 'number' ? decoded.exp * 1000 : now + 10 * 60 * 1000;
  consumedStates.set(decoded.stateId, expiresAtMs);

  return decoded;
};

const clearConsumedStatesForTests = () => {
  consumedStates.clear();
};

module.exports = {
  createIntegrationOAuthState,
  peekIntegrationOAuthState,
  verifyAndConsumeIntegrationOAuthState,
  clearConsumedStatesForTests
};
