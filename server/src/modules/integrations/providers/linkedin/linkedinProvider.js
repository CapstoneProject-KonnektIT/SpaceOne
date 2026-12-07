/**
 * Official LinkedIn OpenID Connect Integration Provider
 *
 * Scopes: `openid profile email` only (minimum approved OpenID Connect scopes).
 * Explicit Limitation: Standard LinkedIn OAuth/OpenID Connect does not grant open access to
 * full work history, education, skills, or certifications without separate LinkedIn Partner /
 * Member Data Portability approval. Those sections are managed cleanly in Career Passport
 * as USER_PROVIDED records.
 */

const BaseProvider = require('../BaseProvider');
const {
  PROVIDERS,
  PROVENANCE,
  CONNECTION_METHODS,
  createHttpError
} = require('../../utils/provenance');
const { createIntegrationOAuthState, verifyAndConsumeIntegrationOAuthState } = require('../../utils/oauthState');
const { encryptSecret, decryptSecret } = require('../../utils/tokenCrypto');
const { performRequest } = require('../../utils/httpClient');

const LINKEDIN_SCOPES = Object.freeze(['openid', 'profile', 'email']);

const getLinkedInConfig = () => {
  const clientId = (process.env.LINKEDIN_CLIENT_ID || '').trim();
  const clientSecret = (process.env.LINKEDIN_CLIENT_SECRET || '').trim();
  const backendBase = (process.env.BACKEND_URL || (process.env.NODE_ENV === 'production' ? '' : 'http://localhost:5000'))
    .trim()
    .replace(/\/+$/, '');
  const redirectUri = (
    process.env.LINKEDIN_CALLBACK_URL ||
    (backendBase ? `${backendBase}/api/v1/integrations/oauth/linkedin/callback` : '')
  ).trim();

  return {
    clientId,
    clientSecret,
    redirectUri,
    configured: Boolean(clientId && clientSecret && redirectUri)
  };
};

class LinkedInProvider extends BaseProvider {
  constructor() {
    super({
      id: PROVIDERS.LINKEDIN,
      displayName: 'LinkedIn',
      connectionMethod: CONNECTION_METHODS.OAUTH,
      defaultProvenance: PROVENANCE.OAUTH_PROFILE,
      supportsAutoSync: true
    });
  }

  getAvailability() {
    const cfg = getLinkedInConfig();
    return {
      ...super.getAvailability(),
      configured: cfg.configured,
      status: cfg.configured ? 'READY' : 'AWAITING_CREDENTIALS',
      scopes: LINKEDIN_SCOPES,
      limitations: [
        'Official OpenID Connect retrieves only name, profile picture, and authorized email.',
        'Work experience, education, skills, certifications, and projects are entered manually as USER_PROVIDED unless partner/portability access is approved.'
      ]
    };
  }

  async connect({ userId }) {
    const cfg = getLinkedInConfig();
    if (!cfg.configured) {
      throw createHttpError(
        'LinkedIn integration is awaiting LINKEDIN_CLIENT_ID and LINKEDIN_CLIENT_SECRET configuration in this environment.',
        503,
        'INTEGRATION_NOT_CONFIGURED'
      );
    }

    const { state } = createIntegrationOAuthState({ provider: PROVIDERS.LINKEDIN, userId });
    const authUrl = new URL('https://www.linkedin.com/oauth/v2/authorization');
    authUrl.searchParams.set('response_type', 'code');
    authUrl.searchParams.set('client_id', cfg.clientId);
    authUrl.searchParams.set('redirect_uri', cfg.redirectUri);
    authUrl.searchParams.set('scope', LINKEDIN_SCOPES.join(' '));
    authUrl.searchParams.set('state', state);

    return {
      provider: PROVIDERS.LINKEDIN,
      authUrl: authUrl.toString(),
      state,
      scopes: LINKEDIN_SCOPES
    };
  }

  async fetchProfile({ accessToken }) {
    if (!accessToken) {
      throw createHttpError('LinkedIn access token missing or expired', 401, 'PROVIDER_TOKEN_EXPIRED');
    }

    const res = await performRequest({
      url: 'https://api.linkedin.com/v2/userinfo',
      method: 'GET',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        Accept: 'application/json'
      }
    });

    if (res.status === 401) {
      throw createHttpError(
        'LinkedIn OAuth token has expired. Please reconnect your LinkedIn account.',
        401,
        'PROVIDER_TOKEN_EXPIRED'
      );
    }
    if (res.status === 403) {
      throw createHttpError(
        'LinkedIn OpenID Connect permissions missing or declined.',
        403,
        'LINKEDIN_MISSING_SCOPE'
      );
    }
    if (!res.ok || !res.data?.sub) {
      throw createHttpError('Failed to retrieve LinkedIn userinfo profile', 502, 'LINKEDIN_PROFILE_FAILED');
    }
    return res.data;
  }

  async fetchStats() {
    return {
      note: 'Standard LinkedIn OpenID Connect returns basic identity claims only; extended career sections remain USER_PROVIDED.'
    };
  }

  async handleCallback({ code, state, cookieState = null, requireCookieState = false }) {
    const statePayload = verifyAndConsumeIntegrationOAuthState({
      state,
      expectedProvider: PROVIDERS.LINKEDIN,
      cookieState,
      requireCookieState
    });

    const cfg = getLinkedInConfig();
    if (!cfg.configured) {
      throw createHttpError(
        'LinkedIn OAuth credentials are not configured on this server.',
        503,
        'INTEGRATION_NOT_CONFIGURED'
      );
    }
    if (!code || typeof code !== 'string') {
      throw createHttpError('LinkedIn authorization code is required', 400, 'OAUTH_CODE_REQUIRED');
    }

    const body = new URLSearchParams({
      grant_type: 'authorization_code',
      code,
      client_id: cfg.clientId,
      client_secret: cfg.clientSecret,
      redirect_uri: cfg.redirectUri
    });

    const tokenResp = await performRequest({
      url: 'https://www.linkedin.com/oauth/v2/accessToken',
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
      body: body.toString()
    });

    const accessToken = tokenResp.data?.access_token;
    if (!tokenResp.ok || !accessToken || tokenResp.data?.error) {
      throw createHttpError(
        `LinkedIn token exchange failed: ${tokenResp.data?.error_description || tokenResp.data?.error || tokenResp.status}`,
        401,
        'LINKEDIN_OAUTH_EXCHANGE_FAILED'
      );
    }

    const rawProfile = await this.fetchProfile({ accessToken });
    const scopes = tokenResp.data?.scope
      ? String(tokenResp.data.scope).split(/[\s,]+/).filter(Boolean)
      : [...LINKEDIN_SCOPES];

    const expiresInSec = Number(tokenResp.data?.expires_in);
    const tokenExpiresAt = Number.isFinite(expiresInSec) && expiresInSec > 0
      ? new Date(Date.now() + expiresInSec * 1000)
      : null;

    return {
      userId: statePayload.userId,
      externalUserId: String(rawProfile.sub),
      username: rawProfile.name || rawProfile.email || String(rawProfile.sub),
      profileUrl: '',
      oauthCredentials: {
        encryptedAccessToken: encryptSecret(accessToken),
        encryptedRefreshToken: tokenResp.data?.refresh_token ? encryptSecret(tokenResp.data.refresh_token) : '',
        tokenExpiresAt,
        scopes
      },
      rawProfile,
      rawStats: await this.fetchStats()
    };
  }

  normalizeData({ connection, rawProfile }) {
    const emailAuthorized = Boolean(rawProfile?.email);
    const fullName =
      rawProfile?.name ||
      [rawProfile?.given_name, rawProfile?.family_name].filter(Boolean).join(' ') ||
      connection?.username ||
      '';

    return {
      provider: PROVIDERS.LINKEDIN,
      username: fullName,
      profileUrl: connection?.profileUrl || '',
      metrics: {
        sub: rawProfile?.sub || connection?.externalUserId || '',
        name: fullName,
        avatarUrl: rawProfile?.picture || '',
        emailAuthorized,
        email: emailAuthorized ? rawProfile.email : '',
        scopesGranted: connection?.oauthCredentials?.scopes || LINKEDIN_SCOPES,
        limitations: [
          'Extended work history, education, certifications, and skills are not returned by standard LinkedIn OpenID Connect and are stored as USER_PROVIDED in Career Passport.'
        ],
        provenance: PROVENANCE.OAUTH_PROFILE
      },
      skills: [],
      repositories: [],
      source: 'LinkedIn OpenID Connect',
      collectionMethod: PROVENANCE.OAUTH_PROFILE,
      capturedAt: new Date()
    };
  }

  async syncProfile({ connection }) {
    const expiresAt = connection?.oauthCredentials?.tokenExpiresAt;
    if (expiresAt && new Date(expiresAt).getTime() <= Date.now()) {
      throw createHttpError(
        'LinkedIn access token has expired. Please reconnect LinkedIn.',
        401,
        'PROVIDER_TOKEN_EXPIRED'
      );
    }

    const encrypted = connection?.oauthCredentials?.encryptedAccessToken || '';
    const accessToken = encrypted ? decryptSecret(encrypted) : '';
    const rawProfile = await this.fetchProfile({ accessToken });

    return {
      rawProfile,
      normalized: this.normalizeData({ connection, rawProfile })
    };
  }
}

module.exports = new LinkedInProvider();
module.exports.LinkedInProvider = LinkedInProvider;
module.exports.getLinkedInConfig = getLinkedInConfig;
