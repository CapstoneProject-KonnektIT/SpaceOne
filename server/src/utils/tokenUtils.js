const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const { normalizePlatformRole } = require('../modules/rbac/roles');

const JWT_ACCESS_SECRET = process.env.JWT_ACCESS_SECRET || 'dev-spaceone-access-secret-32-chars-min';
const JWT_ACCESS_EXPIRY = process.env.JWT_ACCESS_EXPIRY || '15m';
const REFRESH_TOKEN_EXPIRY_DAYS = 7;

/**
 * Generates short-lived JWT access token
 */
const generateAccessToken = (user) => {
  const tokenVersion = typeof user.tokenVersion === 'number' ? user.tokenVersion : 0;
  return jwt.sign(
    {
      userId: user._id.toString(),
      platformRole: user.platformRole,
      canonicalRole: normalizePlatformRole(user.platformRole),
      tokenVersion
    },
    JWT_ACCESS_SECRET,
    {
      expiresIn: JWT_ACCESS_EXPIRY
    }
  );
};

/**
 * Verifies JWT access token
 */
const verifyAccessToken = (token) => {
  return jwt.verify(token, JWT_ACCESS_SECRET);
};

/**
 * Generates cryptographically secure random refresh token string
 */
const generateRefreshToken = () => {
  return crypto.randomBytes(48).toString('hex');
};

/**
 * Hashes raw token using SHA-256 for secure database storage
 */
const hashToken = (token) => {
  return crypto.createHash('sha256').update(token).digest('hex');
};

/**
 * Returns refresh token expiration date (e.g., 7 days from now)
 */
const getRefreshTokenExpiresAt = () => {
  const expiresAt = new Date();
  expiresAt.setDate(expiresAt.getDate() + REFRESH_TOKEN_EXPIRY_DAYS);
  return expiresAt;
};

const REFRESH_COOKIE_PATH = '/api';
const LEGACY_REFRESH_COOKIE_PATHS = Object.freeze(['/api/auth', '/api/v1/auth', '/']);

const extractPrimaryOrigin = (rawUrl) => {
  if (!rawUrl) return null;
  const firstEntry = String(rawUrl)
    .split(',')
    .map((entry) => entry.trim())
    .find(Boolean);
  if (!firstEntry) return null;
  try {
    return new URL(firstEntry).origin;
  } catch {
    return null;
  }
};

const resolveCookieSecurityOptions = () => {
  const isProduction = process.env.NODE_ENV === 'production';
  const configuredSameSite = (process.env.COOKIE_SAME_SITE || '').trim().toLowerCase();

  let sameSite = 'lax';
  if (configuredSameSite === 'none' || configuredSameSite === 'lax' || configuredSameSite === 'strict') {
    sameSite = configuredSameSite;
  } else if (isProduction) {
    const frontendOrigin = extractPrimaryOrigin(process.env.FRONTEND_URL || process.env.CLIENT_URL);
    const backendOrigin = extractPrimaryOrigin(process.env.BACKEND_URL);
    if (frontendOrigin && backendOrigin && frontendOrigin !== backendOrigin) {
      sameSite = 'none';
    }
  }

  const secure = isProduction || sameSite === 'none';
  return { secure, sameSite };
};

const buildRefreshCookieOptions = ({ path = REFRESH_COOKIE_PATH, includeMaxAge = false } = {}) => {
  const { secure, sameSite } = resolveCookieSecurityOptions();
  return {
    httpOnly: true,
    secure,
    sameSite,
    path,
    ...(includeMaxAge ? { maxAge: REFRESH_TOKEN_EXPIRY_DAYS * 24 * 60 * 60 * 1000 } : {})
  };
};

/**
 * Clears refreshToken cookies previously issued under deprecated paths so RFC 6265
 * longest-path cookie ordering never shadows the canonical Path=/api cookie.
 */
const clearLegacyRefreshTokenCookies = (res) => {
  for (const legacyPath of LEGACY_REFRESH_COOKIE_PATHS) {
    res.clearCookie('refreshToken', buildRefreshCookieOptions({ path: legacyPath }));
  }
};

/**
 * Sets secure HttpOnly cookie for refresh token and clears deprecated cookie paths
 */
const setRefreshTokenCookie = (res, token) => {
  res.cookie(
    'refreshToken',
    token,
    buildRefreshCookieOptions({ path: REFRESH_COOKIE_PATH, includeMaxAge: true })
  );
  clearLegacyRefreshTokenCookies(res);
};

/**
 * Clears refresh token cookie on logout across canonical and deprecated paths
 */
const clearRefreshTokenCookie = (res) => {
  res.clearCookie('refreshToken', buildRefreshCookieOptions({ path: REFRESH_COOKIE_PATH }));
  clearLegacyRefreshTokenCookies(res);
};

/**
 * Sets signed OAuth state cookie for CSRF protection across OAuth redirects
 */
const setOAuthStateCookie = (res, stateToken) => {
  const { secure, sameSite } = resolveCookieSecurityOptions();
  res.cookie('oauth_state', stateToken, {
    httpOnly: true,
    secure,
    sameSite,
    path: REFRESH_COOKIE_PATH,
    maxAge: 10 * 60 * 1000
  });
};

/**
 * Clears OAuth state cookie after callback validation
 */
const clearOAuthStateCookie = (res) => {
  const { secure, sameSite } = resolveCookieSecurityOptions();
  res.clearCookie('oauth_state', {
    httpOnly: true,
    secure,
    sameSite,
    path: REFRESH_COOKIE_PATH
  });
};

module.exports = {
  generateAccessToken,
  verifyAccessToken,
  generateRefreshToken,
  hashToken,
  getRefreshTokenExpiresAt,
  setRefreshTokenCookie,
  clearRefreshTokenCookie,
  clearLegacyRefreshTokenCookies,
  setOAuthStateCookie,
  clearOAuthStateCookie
};
