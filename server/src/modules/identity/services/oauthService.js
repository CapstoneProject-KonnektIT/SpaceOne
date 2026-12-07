/**
 * Unified OAuth 2.0 Service (Google & GitHub)
 *
 * Handles state/nonce generation and verification, server-side code exchange,
 * provider profile & verified-email validation, safe account linking,
 * individual user creation, and SpaceOne session issuance.
 */

const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const RefreshSession = require('../models/RefreshSession');
const authService = require('./authService');
const { hashToken } = require('../../../utils/tokenUtils');
const { isPlatformAdminRole } = require('../../rbac/roles');
const { invalidateUserAuthorization } = require('../../rbac/sessionSecurity');
const { emitActivity } = require('../../../events');

const SUPPORTED_PROVIDERS = Object.freeze(['google', 'github']);
const GOOGLE_VALID_ISSUERS = Object.freeze(['https://accounts.google.com', 'accounts.google.com']);
const consumedOAuthStates = new Map();

const pruneConsumedOAuthStates = (now = Date.now()) => {
  for (const [stateId, expiresAtMs] of consumedOAuthStates.entries()) {
    if (!Number.isFinite(expiresAtMs) || expiresAtMs <= now) {
      consumedOAuthStates.delete(stateId);
    }
  }
};

const consumeOAuthState = (statePayload) => {
  if (!statePayload || !statePayload.stateId) {
    throw createHttpError('Invalid or expired OAuth state', 401, 'OAUTH_INVALID_STATE');
  }
  const now = Date.now();
  pruneConsumedOAuthStates(now);
  if (consumedOAuthStates.has(statePayload.stateId)) {
    throw createHttpError('OAuth state has already been used', 401, 'OAUTH_INVALID_STATE');
  }
  const expiresAtMs =
    typeof statePayload.exp === 'number' ? statePayload.exp * 1000 : now + 10 * 60 * 1000;
  consumedOAuthStates.set(statePayload.stateId, expiresAtMs);
};

const getOAuthStateSecret = () =>
  process.env.JWT_ACCESS_SECRET || 'dev-spaceone-access-secret-32-chars-min';

const createHttpError = (message, statusCode, code = null) => {
  const err = new Error(message);
  err.statusCode = statusCode;
  if (code) err.code = code;
  return err;
};

/**
 * Default HTTP transport using native fetch with a strict timeout.
 */
const defaultOAuthTransport = async ({ provider, operation, ...params }) => {
  const signal = AbortSignal.timeout(10000);

  if (provider === 'google' && operation === 'google_exchange_code') {
    const body = new URLSearchParams({
      client_id: params.clientId,
      client_secret: params.clientSecret,
      code: params.code,
      grant_type: 'authorization_code',
      redirect_uri: params.redirectUri
    });

    const resp = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
      body: body.toString(),
      signal
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok || data.error) {
      throw createHttpError(
        `Google code exchange failed: ${data.error_description || data.error || resp.status}`,
        401
      );
    }
    return data;
  }

  if (provider === 'google' && operation === 'google_verify_id_token') {
    const url = `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(params.idToken)}`;
    const resp = await fetch(url, { method: 'GET', headers: { Accept: 'application/json' }, signal });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok || data.error_description || data.error) {
      throw createHttpError(
        `Invalid Google ID token: ${data.error_description || data.error || resp.status}`,
        401
      );
    }
    return data;
  }

  if (provider === 'google' && operation === 'google_get_userinfo') {
    const resp = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${params.accessToken}`,
        Accept: 'application/json'
      },
      signal
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok || data.error) {
      return {};
    }
    return data;
  }

  if (provider === 'github' && operation === 'github_exchange_code') {
    const resp = await fetch('https://github.com/login/oauth/access_token', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json'
      },
      body: JSON.stringify({
        client_id: params.clientId,
        client_secret: params.clientSecret,
        code: params.code,
        redirect_uri: params.redirectUri
      }),
      signal
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok || data.error || !data.access_token) {
      throw createHttpError(
        `GitHub code exchange failed: ${data.error_description || data.error || resp.status}`,
        401
      );
    }
    return data;
  }

  if (provider === 'github' && operation === 'github_get_user') {
    const resp = await fetch('https://api.github.com/user', {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${params.accessToken}`,
        Accept: 'application/vnd.github+json',
        'User-Agent': 'SpaceOne-OAuth'
      },
      signal
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok || !data.id) {
      throw createHttpError('Failed to retrieve GitHub user profile', 401);
    }
    return data;
  }

  if (provider === 'github' && operation === 'github_get_emails') {
    const resp = await fetch('https://api.github.com/user/emails', {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${params.accessToken}`,
        Accept: 'application/vnd.github+json',
        'User-Agent': 'SpaceOne-OAuth'
      },
      signal
    });
    const data = await resp.json().catch(() => []);
    if (!resp.ok || !Array.isArray(data)) {
      return [];
    }
    return data;
  }

  throw createHttpError(`Unsupported OAuth transport operation: ${provider}/${operation}`, 500);
};

let activeTransport = defaultOAuthTransport;

const setOAuthTransport = (transportFn) => {
  if (typeof transportFn !== 'function') {
    throw new Error('OAuth transport must be a function');
  }
  activeTransport = transportFn;
};

const resetOAuthTransport = () => {
  activeTransport = defaultOAuthTransport;
};

/**
 * Signed OAuth state & nonce tokens for CSRF and replay protection
 */
const createOAuthState = ({ provider, mode = 'login', linkUserId = null }) => {
  if (!SUPPORTED_PROVIDERS.includes(provider)) {
    throw createHttpError(`Unsupported OAuth provider: ${provider}`, 400);
  }
  if (!['login', 'link'].includes(mode)) {
    throw createHttpError(`Invalid OAuth mode: ${mode}`, 400);
  }
  if (mode === 'link' && !linkUserId) {
    throw createHttpError('Authenticated user ID is required for OAuth link mode', 401);
  }

  const stateId = crypto.randomBytes(16).toString('hex');
  const nonce = crypto.randomBytes(16).toString('hex');

  const state = jwt.sign(
    {
      purpose: 'oauth_state',
      provider,
      mode,
      linkUserId: linkUserId ? String(linkUserId) : null,
      stateId,
      nonce
    },
    getOAuthStateSecret(),
    { expiresIn: '10m' }
  );

  return { state, nonce };
};

const verifyOAuthState = ({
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
    throw createHttpError('OAuth state mismatch', 401, 'OAUTH_INVALID_STATE');
  }

  let decoded;
  try {
    decoded = jwt.verify(state, getOAuthStateSecret());
  } catch {
    throw createHttpError('Invalid or expired OAuth state', 401, 'OAUTH_INVALID_STATE');
  }

  if (!decoded || decoded.purpose !== 'oauth_state' || decoded.provider !== expectedProvider) {
    throw createHttpError('Invalid OAuth state context', 401, 'OAUTH_INVALID_STATE');
  }

  pruneConsumedOAuthStates();
  if (!decoded.stateId || consumedOAuthStates.has(decoded.stateId)) {
    throw createHttpError('OAuth state has already been used', 401, 'OAUTH_INVALID_STATE');
  }

  return decoded;
};

const isLocalhostUrl = (value) => /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/i.test(value || '');

const validateOAuthCallbackUrl = (redirectUri, providerLabel) => {
  if (!redirectUri) {
    throw createHttpError(
      `${providerLabel} OAuth callback URL is not configured`,
      503,
      'OAUTH_CALLBACK_NOT_CONFIGURED'
    );
  }

  let parsed;
  try {
    parsed = new URL(redirectUri);
  } catch {
    throw createHttpError(
      `${providerLabel} OAuth callback URL has invalid format`,
      503,
      'OAUTH_CALLBACK_NOT_CONFIGURED'
    );
  }

  if (!['http:', 'https:'].includes(parsed.protocol)) {
    throw createHttpError(
      `${providerLabel} OAuth callback URL must use HTTP or HTTPS`,
      503,
      'OAUTH_CALLBACK_NOT_CONFIGURED'
    );
  }

  if (process.env.NODE_ENV === 'production' && (isLocalhostUrl(redirectUri) || parsed.protocol !== 'https:')) {
    throw createHttpError(
      `${providerLabel} OAuth callback URL must be an HTTPS non-localhost URL in production`,
      503,
      'OAUTH_CALLBACK_NOT_CONFIGURED'
    );
  }
};

const resolveBackendBaseUrl = () => {
  const configured = (process.env.BACKEND_URL || '').trim().replace(/\/+$/, '');
  if (configured) {
    return configured;
  }
  return process.env.NODE_ENV === 'production' ? '' : 'http://localhost:5000';
};

const resolveFrontendBaseUrl = () => {
  const raw = [process.env.FRONTEND_URL, process.env.CLIENT_URL]
    .filter(Boolean)
    .flatMap((value) => String(value).split(','))
    .map((entry) => entry.trim().replace(/\/+$/, ''))
    .find(Boolean);

  if (raw) {
    return raw;
  }
  return process.env.NODE_ENV === 'production' ? '' : 'http://localhost:5173';
};

const getGoogleConfig = () => {
  const clientId = (process.env.GOOGLE_CLIENT_ID || '').trim();
  const clientSecret = (process.env.GOOGLE_CLIENT_SECRET || '').trim();
  const backendBase = resolveBackendBaseUrl();
  const explicitCallback = (process.env.GOOGLE_CALLBACK_URL || '').trim();
  const redirectUri =
    explicitCallback || (backendBase ? `${backendBase}/api/v1/auth/google/callback` : '');

  if (!clientId || !clientSecret) {
    throw createHttpError(
      'Google OAuth is not configured: GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET are required',
      503,
      'OAUTH_NOT_CONFIGURED'
    );
  }
  validateOAuthCallbackUrl(redirectUri, 'Google');
  return { clientId, clientSecret, redirectUri };
};

const getGitHubConfig = () => {
  const clientId = (process.env.GITHUB_CLIENT_ID || '').trim();
  const clientSecret = (process.env.GITHUB_CLIENT_SECRET || '').trim();
  const backendBase = resolveBackendBaseUrl();
  const explicitCallback = (process.env.GITHUB_CALLBACK_URL || '').trim();
  const redirectUri =
    explicitCallback || (backendBase ? `${backendBase}/api/v1/auth/github/callback` : '');

  if (!clientId || !clientSecret) {
    throw createHttpError(
      'GitHub OAuth is not configured: GITHUB_CLIENT_ID and GITHUB_CLIENT_SECRET are required',
      503,
      'OAUTH_NOT_CONFIGURED'
    );
  }
  validateOAuthCallbackUrl(redirectUri, 'GitHub');
  return { clientId, clientSecret, redirectUri };
};

const getGoogleAuthUrl = ({ mode = 'login', linkUserId = null } = {}) => {
  const { clientId, redirectUri } = getGoogleConfig();
  const { state, nonce } = createOAuthState({ provider: 'google', mode, linkUserId });

  const url = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  url.searchParams.set('client_id', clientId);
  url.searchParams.set('redirect_uri', redirectUri);
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('scope', 'openid email profile');
  url.searchParams.set('state', state);
  url.searchParams.set('nonce', nonce);
  url.searchParams.set('access_type', 'online');
  url.searchParams.set('prompt', 'select_account');

  return { authUrl: url.toString(), state, nonce };
};

const getGitHubAuthUrl = ({ mode = 'login', linkUserId = null } = {}) => {
  const { clientId, redirectUri } = getGitHubConfig();
  const { state } = createOAuthState({ provider: 'github', mode, linkUserId });

  const url = new URL('https://github.com/login/oauth/authorize');
  url.searchParams.set('client_id', clientId);
  url.searchParams.set('redirect_uri', redirectUri);
  url.searchParams.set('scope', 'read:user user:email');
  url.searchParams.set('state', state);

  return { authUrl: url.toString(), state };
};

/**
 * Exchange Google authorization code (if provided) and verify Google ID token server-side
 */
const verifyGoogleCallback = async ({
  code = null,
  idToken = null,
  state,
  cookieState = null,
  requireCookieState = false
}) => {
  const statePayload = verifyOAuthState({
    state,
    expectedProvider: 'google',
    cookieState,
    requireCookieState
  });
  consumeOAuthState(statePayload);
  const { clientId, clientSecret, redirectUri } = getGoogleConfig();

  let rawIdToken = idToken;
  let googleAccessToken = null;
  if (!rawIdToken) {
    if (!code) {
      throw createHttpError('Google authorization code or ID token is required', 400);
    }
    const tokenResponse = await activeTransport({
      provider: 'google',
      operation: 'google_exchange_code',
      clientId,
      clientSecret,
      code,
      redirectUri
    });
    rawIdToken = tokenResponse?.id_token;
    googleAccessToken = tokenResponse?.access_token || null;
  }

  if (!rawIdToken) {
    throw createHttpError('Google did not return an ID token', 401);
  }

  const tokenInfo = await activeTransport({
    provider: 'google',
    operation: 'google_verify_id_token',
    idToken: rawIdToken
  });

  if (!tokenInfo || !GOOGLE_VALID_ISSUERS.includes(tokenInfo.iss)) {
    throw createHttpError('Invalid Google ID token issuer', 401);
  }

  if (tokenInfo.aud !== clientId) {
    throw createHttpError('Google ID token audience mismatch', 401);
  }

  if (tokenInfo.exp !== undefined) {
    const expiresAtMs = Number(tokenInfo.exp) * 1000;
    if (!Number.isFinite(expiresAtMs) || expiresAtMs <= Date.now()) {
      throw createHttpError('Google ID token has expired', 401);
    }
  }

  if (statePayload.nonce && tokenInfo.nonce && tokenInfo.nonce !== statePayload.nonce) {
    throw createHttpError('Google ID token nonce mismatch', 401);
  }

  if (!tokenInfo.sub || String(tokenInfo.sub).trim() === '') {
    throw createHttpError('Invalid Google ID token subject', 401);
  }

  let userInfo = {};
  if (googleAccessToken && (!tokenInfo.name || !tokenInfo.picture)) {
    try {
      const fetchedInfo = await activeTransport({
        provider: 'google',
        operation: 'google_get_userinfo',
        accessToken: googleAccessToken
      });
      if (fetchedInfo && (!fetchedInfo.sub || String(fetchedInfo.sub) === String(tokenInfo.sub))) {
        userInfo = fetchedInfo;
      }
    } catch {
      // Best-effort enrichment only; verified ID token remains authoritative
    }
  }

  const normalizedEmail = tokenInfo.email ? String(tokenInfo.email).trim().toLowerCase() : '';
  const emailVerified =
    tokenInfo.email_verified === true || tokenInfo.email_verified === 'true';

  const resolvedName =
    userInfo.name ||
    tokenInfo.name ||
    [userInfo.given_name, userInfo.family_name].filter(Boolean).join(' ') ||
    [tokenInfo.given_name, tokenInfo.family_name].filter(Boolean).join(' ') ||
    (normalizedEmail ? normalizedEmail.split('@')[0] : 'Google User');
  const resolvedAvatar = userInfo.picture || tokenInfo.picture || '';

  const profile = {
    provider: 'google',
    providerUserId: String(tokenInfo.sub).trim(),
    email: normalizedEmail,
    emailVerified,
    name: resolvedName,
    avatarUrl: resolvedAvatar
  };

  return { profile, statePayload };
};

/**
 * Exchange GitHub authorization code and resolve verified primary email strictly from GitHub API
 */
const verifyGitHubCallback = async ({
  code,
  state,
  cookieState = null,
  requireCookieState = false
}) => {
  const statePayload = verifyOAuthState({
    state,
    expectedProvider: 'github',
    cookieState,
    requireCookieState
  });
  consumeOAuthState(statePayload);
  const { clientId, clientSecret, redirectUri } = getGitHubConfig();

  if (!code) {
    throw createHttpError('GitHub authorization code is required', 400);
  }

  const tokenResponse = await activeTransport({
    provider: 'github',
    operation: 'github_exchange_code',
    clientId,
    clientSecret,
    code,
    redirectUri
  });

  const accessToken = tokenResponse?.access_token;
  if (!accessToken) {
    throw createHttpError('GitHub did not return an access token', 401);
  }

  const userProfile = await activeTransport({
    provider: 'github',
    operation: 'github_get_user',
    accessToken
  });

  if (!userProfile || userProfile.id === undefined || userProfile.id === null) {
    throw createHttpError('Invalid GitHub user profile response', 401);
  }

  const emails = await activeTransport({
    provider: 'github',
    operation: 'github_get_emails',
    accessToken
  });

  const verifiedEmails = Array.isArray(emails)
    ? emails.filter(
        (e) => e && e.verified === true && typeof e.email === 'string' && e.email.trim() !== ''
      )
    : [];

  const chosenVerified = verifiedEmails.find((e) => e.primary) || verifiedEmails[0] || null;
  const normalizedEmail = chosenVerified ? chosenVerified.email.trim().toLowerCase() : '';

  const profile = {
    provider: 'github',
    providerUserId: String(userProfile.id).trim(),
    email: normalizedEmail,
    emailVerified: Boolean(chosenVerified),
    name: userProfile.name || userProfile.login || 'GitHub User',
    avatarUrl: userProfile.avatar_url || ''
  };

  return { profile, statePayload };
};

const sanitizeDisplayName = (rawName, fallbackEmail) => {
  const candidate = typeof rawName === 'string' ? rawName.trim() : '';
  if (candidate.length >= 2) {
    return candidate.slice(0, 100);
  }
  const emailPrefix = (fallbackEmail || 'user').split('@')[0].trim();
  return emailPrefix.length >= 2 ? emailPrefix.slice(0, 100) : 'SpaceOne User';
};

const buildProviderEntry = (profile) => ({
  provider: profile.provider,
  providerUserId: profile.providerUserId,
  providerEmail: profile.emailVerified && profile.email ? profile.email : '',
  emailVerified: Boolean(profile.emailVerified),
  displayName: sanitizeDisplayName(profile.name, profile.email),
  avatarUrl: profile.avatarUrl || '',
  linkedAt: new Date()
});

const syncUserProfileFromOAuth = ({ user, profile, updateUserIdentity = true }) => {
  const providerDisplayName = sanitizeDisplayName(profile.name, profile.email);
  const existingProvider = user.authProviders.find(
    (entry) =>
      entry.provider === profile.provider && entry.providerUserId === profile.providerUserId
  );

  if (existingProvider) {
    existingProvider.displayName = providerDisplayName;
    if (profile.avatarUrl) {
      existingProvider.avatarUrl = profile.avatarUrl;
    }
    if (profile.emailVerified && profile.email) {
      existingProvider.providerEmail = profile.email;
      existingProvider.emailVerified = true;
    }
  }

  if (updateUserIdentity) {
    if (typeof profile.name === 'string' && profile.name.trim().length >= 2) {
      user.name = providerDisplayName;
    }
    if (profile.avatarUrl) {
      user.avatarUrl = profile.avatarUrl;
    }
  } else if (!user.avatarUrl && profile.avatarUrl) {
    user.avatarUrl = profile.avatarUrl;
  }
};

/**
 * Resolve login, individual account creation, or authenticated linking for verified OAuth profiles
 */
const authenticateOrLinkOAuthUser = async ({
  profile,
  statePayload,
  authenticatedUser = null,
  userAgent = '',
  ipAddress = ''
}) => {
  if (!profile || !profile.provider || !profile.providerUserId) {
    throw createHttpError('Incomplete OAuth profile data', 401);
  }

  // A. Explicit account linking flow (requires authenticated session + verified identity)
  if (statePayload?.mode === 'link') {
    if (!authenticatedUser || !authenticatedUser._id) {
      throw createHttpError('Authentication is required to link a social account', 401);
    }
    if (statePayload.linkUserId && String(authenticatedUser._id) !== String(statePayload.linkUserId)) {
      throw createHttpError('OAuth link state does not match authenticated user', 403);
    }

    const existingOwner = await User.findOne({
      'authProviders.provider': profile.provider,
      'authProviders.providerUserId': profile.providerUserId
    });
    if (existingOwner && String(existingOwner._id) !== String(authenticatedUser._id)) {
      throw createHttpError('This social account is already linked to another SpaceOne user', 409);
    }

    const targetUser = await User.findById(authenticatedUser._id);
    if (!targetUser || targetUser.status !== 'ACTIVE') {
      throw createHttpError('User account is inactive or not found', 403);
    }

    const existingForProvider = targetUser.authProviders.find(
      (entry) => entry.provider === profile.provider
    );
    if (existingForProvider) {
      if (existingForProvider.providerUserId !== profile.providerUserId) {
        throw createHttpError(
          `Another ${profile.provider} account is already linked to your profile`,
          409
        );
      }
      syncUserProfileFromOAuth({ user: targetUser, profile, updateUserIdentity: false });
      await targetUser.save();
      return {
        user: targetUser,
        linkedProvider: profile.provider,
        alreadyLinked: true,
        accountLinked: false,
        isNewUser: false
      };
    }

    targetUser.authProviders.push(buildProviderEntry(profile));
    if (profile.emailVerified && profile.email && targetUser.email === profile.email) {
      targetUser.isEmailVerified = true;
      targetUser.emailVerifiedAt = targetUser.emailVerifiedAt || new Date();
    }
    syncUserProfileFromOAuth({ user: targetUser, profile, updateUserIdentity: false });
    await targetUser.save();

    emitActivity('auth.oauth.linked', {
      userId: targetUser._id.toString(),
      provider: profile.provider,
      providerUserId: profile.providerUserId
    });

    return {
      user: targetUser,
      linkedProvider: profile.provider,
      alreadyLinked: false,
      accountLinked: true,
      isNewUser: false
    };
  }

  // B1. Lookup directly by linked (provider, providerUserId)
  let user = await User.findOne({
    'authProviders.provider': profile.provider,
    'authProviders.providerUserId': profile.providerUserId
  });

  if (user) {
    if (user.status !== 'ACTIVE') {
      throw createHttpError(
        `Your account is ${user.status.toLowerCase()}. Please contact support.`,
        403
      );
    }

    syncUserProfileFromOAuth({ user, profile, updateUserIdentity: true });
    user.lastLoginAt = new Date();
    await user.save();

    const session = await authService.createSessionForUser(user, { userAgent, ipAddress });
    emitActivity('auth.oauth.login', {
      userId: user._id.toString(),
      provider: profile.provider,
      isNewUser: false
    });

    return {
      ...session,
      isNewUser: false,
      accountLinked: false,
      linkedProvider: profile.provider
    };
  }

  // B2. Require verified provider email before linking by email or registering a new user
  if (!profile.email || !profile.emailVerified) {
    const msg =
      profile.provider === 'github'
        ? 'GitHub account does not have a verified primary or public email address. Please verify an email in GitHub or verify via SpaceOne.'
        : 'A verified email address from the OAuth provider is required to sign in or link accounts.';
    throw createHttpError(msg, 403, 'OAUTH_VERIFIED_EMAIL_REQUIRED');
  }

  // B3. Check existing SpaceOne user with identical verified email -> safe link
  user = await User.findOne({ email: profile.email });
  if (user) {
    if (user.status !== 'ACTIVE') {
      throw createHttpError(
        `Your account is ${user.status.toLowerCase()}. Please contact support.`,
        403
      );
    }

    const conflictingProvider = user.authProviders.find(
      (entry) =>
        entry.provider === profile.provider && entry.providerUserId !== profile.providerUserId
    );
    if (conflictingProvider) {
      throw createHttpError(
        `Another ${profile.provider} account is already linked to this user`,
        409
      );
    }

    const wasPreviouslyUnverified = !user.isEmailVerified && !user.emailVerifiedAt;

    user.authProviders.push(buildProviderEntry(profile));
    user.isEmailVerified = true;
    user.emailVerifiedAt = user.emailVerifiedAt || new Date();
    user.lastLoginAt = new Date();
    syncUserProfileFromOAuth({ user, profile, updateUserIdentity: true });
    await user.save();

    // Prevent pre-hijack attacks where an attacker pre-registered an unverified email/password account
    if (wasPreviouslyUnverified) {
      await invalidateUserAuthorization(
        user._id,
        `Verified ${profile.provider} OAuth linked to previously unverified account`
      );
      user = await User.findById(user._id);
    }

    const session = await authService.createSessionForUser(user, { userAgent, ipAddress });

    emitActivity('auth.oauth.linked', {
      userId: user._id.toString(),
      provider: profile.provider,
      providerUserId: profile.providerUserId
    });
    emitActivity('auth.oauth.login', {
      userId: user._id.toString(),
      provider: profile.provider,
      isNewUser: false
    });

    return {
      ...session,
      isNewUser: false,
      accountLinked: true,
      linkedProvider: profile.provider
    };
  }

  // B4. Register new individual user account
  const displayName = sanitizeDisplayName(profile.name, profile.email);
  user = await User.create({
    name: displayName,
    email: profile.email,
    passwordHash: null,
    avatarUrl: profile.avatarUrl || '',
    platformRole: 'USER',
    status: 'ACTIVE',
    isEmailVerified: true,
    emailVerifiedAt: new Date(),
    lastLoginAt: new Date(),
    authProviders: [buildProviderEntry(profile)]
  });

  const session = await authService.createSessionForUser(user, { userAgent, ipAddress });

  emitActivity('auth.user.registered', {
    userId: user._id.toString(),
    provider: profile.provider,
    createdAt: user.createdAt
  });
  emitActivity('auth.oauth.login', {
    userId: user._id.toString(),
    provider: profile.provider,
    isNewUser: true
  });

  return {
    ...session,
    isNewUser: true,
    accountLinked: false,
    linkedProvider: profile.provider
  };
};

/**
 * Unlink a social provider from an authenticated user's account
 */
const unlinkOAuthProvider = async ({ userId, provider }) => {
  if (!SUPPORTED_PROVIDERS.includes(provider)) {
    throw createHttpError(`Unsupported OAuth provider: ${provider}`, 400);
  }

  const user = await User.findById(userId).select('+passwordHash');
  if (!user) {
    throw createHttpError('User not found', 404);
  }

  const hasProvider = user.authProviders.some((entry) => entry.provider === provider);
  if (!hasProvider) {
    throw createHttpError(`Provider '${provider}' is not linked to your account`, 404);
  }

  if (!user.passwordHash && user.authProviders.length <= 1) {
    throw createHttpError(
      'Cannot unlink your only sign-in provider without setting a password first',
      400
    );
  }

  user.authProviders = user.authProviders.filter((entry) => entry.provider !== provider);
  await user.save();

  emitActivity('auth.oauth.unlinked', {
    userId: user._id.toString(),
    provider
  });

  return { user };
};

/**
 * Resolve authenticated user for browser OAuth account linking when Bearer accessToken
 * is absent during top-level provider GET callbacks, binding oauth_state cookie + RefreshSession.
 */
const resolveLinkUserFromRequest = async ({
  reqUser = null,
  rawRefreshToken = null,
  statePayload = null,
  cookieState = null,
  rawState = null
} = {}) => {
  if (reqUser && reqUser._id) {
    return reqUser;
  }

  if (!statePayload || statePayload.mode !== 'link' || !statePayload.linkUserId) {
    return null;
  }

  if (!cookieState || !rawState || cookieState !== rawState) {
    throw createHttpError(
      'OAuth link verification failed: matching state cookie is required',
      401,
      'OAUTH_LINK_STATE_REQUIRED'
    );
  }

  if (!rawRefreshToken) {
    throw createHttpError(
      'Authentication is required to link a social account',
      401,
      'OAUTH_LINK_SESSION_REQUIRED'
    );
  }

  const session = await RefreshSession.findOne({
    tokenHash: hashToken(rawRefreshToken),
    isRevoked: false,
    expiresAt: { $gt: new Date() }
  });

  if (!session || String(session.userId) !== String(statePayload.linkUserId)) {
    throw createHttpError(
      'Authenticated session expired or does not match link initiator',
      401,
      'OAUTH_LINK_SESSION_MISMATCH'
    );
  }

  const user = await User.findById(session.userId);
  if (!user || user.status !== 'ACTIVE') {
    throw createHttpError('User account is inactive or not found', 403, 'USER_INACTIVE');
  }

  user.isPlatformAdmin = isPlatformAdminRole(user.platformRole);
  return user;
};

module.exports = {
  SUPPORTED_PROVIDERS,
  setOAuthTransport,
  resetOAuthTransport,
  resolveBackendBaseUrl,
  resolveFrontendBaseUrl,
  validateOAuthCallbackUrl,
  resolveLinkUserFromRequest,
  createOAuthState,
  verifyOAuthState,
  getGoogleAuthUrl,
  getGitHubAuthUrl,
  verifyGoogleCallback,
  verifyGitHubCallback,
  authenticateOrLinkOAuthUser,
  unlinkOAuthProvider
};
