const authService = require('../services/authService');
const oauthService = require('../services/oauthService');
const rbacService = require('../../rbac/rbacService');
const integrationController = require('../../integrations/controllers/integrationController');
const { peekIntegrationOAuthState } = require('../../integrations/utils/oauthState');
const {
  setRefreshTokenCookie,
  clearRefreshTokenCookie,
  clearLegacyRefreshTokenCookies,
  setOAuthStateCookie,
  clearOAuthStateCookie
} = require('../../../utils/tokenUtils');

const register = async (req, res, next) => {
  try {
    const { name, email, password } = req.body;
    const userAgent = req.headers['user-agent'] || '';
    const ipAddress = req.ip || req.connection.remoteAddress || '';

    const {
      user,
      accessToken,
      refreshToken,
      requiresEmailVerification,
      verificationEmailSent,
      verificationExpiresInSeconds,
      resendCooldownSeconds
    } = await authService.registerUser({
      name,
      email,
      password,
      userAgent,
      ipAddress
    });

    setRefreshTokenCookie(res, refreshToken);
    const rbac = await rbacService.getEffectiveAuthorizationContext(user);

    return res.status(201).json({
      success: true,
      message: verificationEmailSent
        ? 'Account created. Please check your email for the 6-digit verification code.'
        : 'User registered successfully',
      data: {
        user,
        accessToken,
        rbac,
        requiresEmailVerification: Boolean(requiresEmailVerification),
        verificationEmailSent: Boolean(verificationEmailSent),
        verificationExpiresInSeconds,
        resendCooldownSeconds
      }
    });
  } catch (error) {
    next(error);
  }
};

const login = async (req, res, next) => {
  try {
    const { email, password, organizationId = null, organizationSlug = null } = req.body;
    const userAgent = req.headers['user-agent'] || '';
    const ipAddress = req.ip || req.connection.remoteAddress || '';

    const { user, accessToken, refreshToken, resolvedOrganization } = await authService.loginUser({
      email,
      password,
      organizationId,
      organizationSlug,
      userAgent,
      ipAddress
    });

    setRefreshTokenCookie(res, refreshToken);
    const rbac = await rbacService.getEffectiveAuthorizationContext(user);

    return res.status(200).json({
      success: true,
      message: 'Login successful',
      data: {
        user,
        accessToken,
        rbac,
        ...(resolvedOrganization ? { resolvedOrganization } : {})
      }
    });
  } catch (error) {
    next(error);
  }
};

const lookupOrganization = async (req, res, next) => {
  try {
    const result = await authService.lookupOrganizationForLogin({
      query: req.body?.query,
      organizationSlug: req.body?.organizationSlug,
      domain: req.body?.domain
    });

    return res.status(200).json({
      success: true,
      data: result
    });
  } catch (error) {
    next(error);
  }
};

const refresh = async (req, res, next) => {
  try {
    const rawRefreshToken = req.cookies?.refreshToken || req.body?.refreshToken;
    const userAgent = req.headers['user-agent'] || '';
    const ipAddress = req.ip || req.connection.remoteAddress || '';

    const { accessToken, newRefreshToken, user } = await authService.refreshAccessToken({
      rawRefreshToken,
      userAgent,
      ipAddress
    });

    setRefreshTokenCookie(res, newRefreshToken);
    const rbac = await rbacService.getEffectiveAuthorizationContext(user);

    return res.status(200).json({
      success: true,
      message: 'Access token refreshed successfully',
      data: {
        accessToken,
        user,
        rbac
      }
    });
  } catch (error) {
    if (error?.statusCode === 401 && !req.body?.refreshToken && req.cookies?.refreshToken) {
      clearLegacyRefreshTokenCookies(res);
    }
    next(error);
  }
};

const logout = async (req, res, next) => {
  try {
    const rawRefreshToken = req.cookies?.refreshToken || req.body?.refreshToken;
    await authService.logoutUser({ rawRefreshToken });

    clearRefreshTokenCookie(res);

    return res.status(200).json({
      success: true,
      message: 'Logged out successfully'
    });
  } catch (error) {
    next(error);
  }
};

const logoutAll = async (req, res, next) => {
  try {
    await authService.logoutAllSessions({ userId: req.user._id });

    clearRefreshTokenCookie(res);

    return res.status(200).json({
      success: true,
      message: 'Logged out from all sessions successfully'
    });
  } catch (error) {
    next(error);
  }
};

const getMe = async (req, res, next) => {
  try {
    const rbac = await rbacService.getEffectiveAuthorizationContext(req.user);
    return res.status(200).json({
      success: true,
      data: {
        user: req.user,
        rbac
      }
    });
  } catch (error) {
    next(error);
  }
};

const changePassword = async (req, res, next) => {
  try {
    const { currentPassword, newPassword } = req.body;
    await authService.changePassword({
      userId: req.user._id,
      currentPassword,
      newPassword
    });

    clearRefreshTokenCookie(res);

    return res.status(200).json({
      success: true,
      message: 'Password changed successfully. All sessions have been logged out.'
    });
  } catch (error) {
    next(error);
  }
};

const forgotPassword = async (req, res, next) => {
  try {
    const { email } = req.body;
    if (!email) {
      return res.status(400).json({
        success: false,
        message: 'Email address is required'
      });
    }

    const result = await authService.forgotPassword({ email });
    return res.status(202).json({
      success: true,
      message: result.message,
      ...(result.testToken && { testToken: result.testToken })
    });
  } catch (error) {
    next(error);
  }
};

const resetPassword = async (req, res, next) => {
  try {
    const { token, newPassword } = req.body;
    if (!token || !newPassword) {
      return res.status(400).json({
        success: false,
        message: 'Token and new password are required'
      });
    }

    if (newPassword.length < 8) {
      return res.status(400).json({
        success: false,
        message: 'New password must be at least 8 characters long'
      });
    }

    const result = await authService.resetPassword({ token, newPassword });
    return res.status(200).json(result);
  } catch (error) {
    next(error);
  }
};

const completeAccountSetup = async (req, res, next) => {
  try {
    const { token, password, name = null } = req.body || {};
    const userAgent = req.headers['user-agent'] || '';
    const ipAddress = req.ip || req.connection.remoteAddress || '';

    const { user, accessToken, refreshToken } = await authService.completeAccountSetup({
      token,
      password,
      name,
      userAgent,
      ipAddress
    });

    setRefreshTokenCookie(res, refreshToken);
    const rbac = await rbacService.getEffectiveAuthorizationContext(user);

    return res.status(200).json({
      success: true,
      message: 'Account setup completed',
      data: {
        user,
        accessToken,
        rbac
      }
    });
  } catch (error) {
    next(error);
  }
};

const requestEmailVerification = async (req, res, next) => {
  try {
    const result = await authService.requestEmailVerification({
      userId: req.user?._id || null,
      email: req.body?.email || null
    });
    return res.status(200).json({
      success: true,
      message: result.message,
      data: {
        alreadyVerified: Boolean(result.alreadyVerified),
        sent: Boolean(result.sent),
        ...(result.expiresInSeconds ? { expiresInSeconds: result.expiresInSeconds } : {}),
        ...(result.cooldownSeconds ? { cooldownSeconds: result.cooldownSeconds } : {})
      }
    });
  } catch (error) {
    next(error);
  }
};

const verifyEmail = async (req, res, next) => {
  try {
    const result = await authService.verifyEmail({
      userId: req.user?._id || null,
      email: req.body?.email || null,
      otp: req.body?.otp,
      code: req.body?.code,
      token: req.body?.token || req.query?.token
    });
    const rbac = await rbacService.getEffectiveAuthorizationContext(result.user);
    return res.status(200).json({
      success: true,
      message: result.message,
      data: { user: result.user, rbac }
    });
  } catch (error) {
    next(error);
  }
};

const initiateOAuthForProvider = (req, res, provider, { mode = 'login', linkUserId = null } = {}) => {
  const result =
    provider === 'google'
      ? oauthService.getGoogleAuthUrl({ mode, linkUserId })
      : oauthService.getGitHubAuthUrl({ mode, linkUserId });

  setOAuthStateCookie(res, result.state);

  if (req.query?.redirect === 'true') {
    return res.redirect(302, result.authUrl);
  }

  return res.status(200).json({
    success: true,
    data: {
      authUrl: result.authUrl,
      state: result.state
    }
  });
};

const isBrowserOAuthRedirect = (req) =>
  req.method === 'GET' &&
  (req.query?.format === 'redirect' ||
    Boolean(req.headers.accept && req.headers.accept.includes('text/html')));

const mapOAuthErrorToSafeFrontendCode = (error, { isLinkMode = false } = {}) => {
  if (!error) return 'oauth_authentication_failed';

  switch (error.code) {
    case 'OAUTH_ACCESS_DENIED':
      return 'oauth_access_denied';
    case 'OAUTH_INVALID_STATE':
      return 'oauth_invalid_state';
    case 'OAUTH_PROVIDER_ERROR':
      return 'oauth_provider_error';
    case 'OAUTH_NOT_CONFIGURED':
    case 'OAUTH_CALLBACK_NOT_CONFIGURED':
      return 'oauth_configuration_error';
    case 'OAUTH_VERIFIED_EMAIL_REQUIRED':
      return 'oauth_verified_email_required';
    case 'OAUTH_LINK_STATE_REQUIRED':
    case 'OAUTH_LINK_SESSION_REQUIRED':
    case 'OAUTH_LINK_SESSION_MISMATCH':
    case 'OAUTH_LINK_AUTH_REQUIRED':
      return 'oauth_account_link_failed';
    default:
      break;
  }

  if (error.statusCode === 503) {
    return 'oauth_configuration_error';
  }
  if (isLinkMode || error.statusCode === 409) {
    return 'oauth_account_link_failed';
  }
  return 'oauth_authentication_failed';
};

const buildFrontendOAuthRedirectUrl = ({ provider, params = {} }) => {
  const frontendBase = oauthService.resolveFrontendBaseUrl();
  const query = new URLSearchParams({ provider });
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && String(value) !== '') {
      query.set(key, String(value));
    }
  }
  const pathWithQuery = `/oauth/callback?${query.toString()}`;
  return frontendBase ? `${frontendBase}${pathWithQuery}` : pathWithQuery;
};

const completeOAuthForProvider = async ({ req, res, provider, forcedLinkMode = false }) => {
  const browserRedirect = isBrowserOAuthRedirect(req);
  const code = req.body?.code || req.query?.code || null;
  const idToken = req.body?.idToken || req.query?.idToken || null;
  const state = req.body?.state || req.query?.state || null;
  const cookieState = req.cookies?.oauth_state || null;
  const userAgent = req.headers['user-agent'] || '';
  const ipAddress = req.ip || req.connection?.remoteAddress || '';

  clearOAuthStateCookie(res);

  if (req.query?.error || req.query?.error_description) {
    const rawProviderError = String(req.query.error || '').trim().toLowerCase();
    const isAccessDenied = rawProviderError === 'access_denied';
    const err = new Error(
      isAccessDenied ? 'OAuth authorization was denied by user' : 'OAuth provider returned an error'
    );
    err.statusCode = 400;
    err.code = isAccessDenied ? 'OAUTH_ACCESS_DENIED' : 'OAUTH_PROVIDER_ERROR';
    throw err;
  }

  const verified =
    provider === 'google'
      ? await oauthService.verifyGoogleCallback({
          code,
          idToken,
          state,
          cookieState,
          requireCookieState: browserRedirect
        })
      : await oauthService.verifyGitHubCallback({
          code,
          state,
          cookieState,
          requireCookieState: browserRedirect
        });

  if (forcedLinkMode && verified.statePayload?.mode !== 'link') {
    const err = new Error('OAuth state must be initiated in link mode for account linking');
    err.statusCode = 400;
    err.code = 'OAUTH_INVALID_STATE';
    throw err;
  }

  const authenticatedUser =
    verified.statePayload?.mode === 'link'
      ? await oauthService.resolveLinkUserFromRequest({
          reqUser: req.user || null,
          rawRefreshToken: req.cookies?.refreshToken || null,
          statePayload: verified.statePayload,
          cookieState,
          rawState: state
        })
      : req.user || null;

  const result = await oauthService.authenticateOrLinkOAuthUser({
    profile: verified.profile,
    statePayload: verified.statePayload,
    authenticatedUser,
    userAgent,
    ipAddress
  });

  if (result.refreshToken) {
    setRefreshTokenCookie(res, result.refreshToken);
  }

  if (browserRedirect) {
    return res.redirect(
      302,
      buildFrontendOAuthRedirectUrl({
        provider,
        params: {
          status: 'success',
          ...(verified.statePayload?.mode === 'link' ? { mode: 'link' } : {})
        }
      })
    );
  }

  const rbac = await rbacService.getEffectiveAuthorizationContext(result.user);

  return res.status(200).json({
    success: true,
    message:
      verified.statePayload?.mode === 'link'
        ? `${provider} account linked successfully`
        : 'Authentication successful',
    data: {
      user: result.user,
      rbac,
      ...(result.accessToken && { accessToken: result.accessToken }),
      isNewUser: Boolean(result.isNewUser),
      accountLinked: Boolean(result.accountLinked),
      alreadyLinked: Boolean(result.alreadyLinked),
      linkedProvider: result.linkedProvider
    }
  });
};

const startGoogleOAuth = async (req, res, next) => {
  try {
    const mode = req.query?.mode === 'link' ? 'link' : 'login';
    if (mode === 'link' && !req.user) {
      if (req.query?.redirect === 'true') {
        return res.redirect(
          302,
          buildFrontendOAuthRedirectUrl({
            provider: 'google',
            params: {
              error: 'oauth_account_link_failed',
              mode: 'link'
            }
          })
        );
      }
      return res.status(401).json({
        success: false,
        message: 'Authentication required to initiate OAuth account linking'
      });
    }
    return initiateOAuthForProvider(req, res, 'google', {
      mode,
      linkUserId: req.user?._id || null
    });
  } catch (error) {
    if (req.query?.redirect === 'true') {
      clearOAuthStateCookie(res);
      return res.redirect(
        302,
        buildFrontendOAuthRedirectUrl({
          provider: 'google',
          params: {
            error: mapOAuthErrorToSafeFrontendCode(error, {
              isLinkMode: req.query?.mode === 'link'
            })
          }
        })
      );
    }
    next(error);
  }
};

const startGitHubOAuth = async (req, res, next) => {
  try {
    const mode = req.query?.mode === 'link' ? 'link' : 'login';
    if (mode === 'link' && !req.user) {
      if (req.query?.redirect === 'true') {
        return res.redirect(
          302,
          buildFrontendOAuthRedirectUrl({
            provider: 'github',
            params: {
              error: 'oauth_account_link_failed',
              mode: 'link'
            }
          })
        );
      }
      return res.status(401).json({
        success: false,
        message: 'Authentication required to initiate OAuth account linking'
      });
    }
    return initiateOAuthForProvider(req, res, 'github', {
      mode,
      linkUserId: req.user?._id || null
    });
  } catch (error) {
    if (req.query?.redirect === 'true') {
      clearOAuthStateCookie(res);
      return res.redirect(
        302,
        buildFrontendOAuthRedirectUrl({
          provider: 'github',
          params: {
            error: mapOAuthErrorToSafeFrontendCode(error, {
              isLinkMode: req.query?.mode === 'link'
            })
          }
        })
      );
    }
    next(error);
  }
};

const handleGoogleCallback = async (req, res, next) => {
  try {
    return await completeOAuthForProvider({ req, res, provider: 'google' });
  } catch (error) {
    clearOAuthStateCookie(res);
    if (isBrowserOAuthRedirect(req)) {
      return res.redirect(
        302,
        buildFrontendOAuthRedirectUrl({
          provider: 'google',
          params: {
            error: mapOAuthErrorToSafeFrontendCode(error)
          }
        })
      );
    }
    next(error);
  }
};

const handleGitHubCallback = async (req, res, next) => {
  try {
    if (
      req.method === 'GET' &&
      req.query?.state &&
      peekIntegrationOAuthState(req.query.state, 'github')
    ) {
      return await integrationController.handleOAuthCallbackForProvider(req, res, 'github');
    }
    return await completeOAuthForProvider({ req, res, provider: 'github' });
  } catch (error) {
    clearOAuthStateCookie(res);
    if (isBrowserOAuthRedirect(req)) {
      return res.redirect(
        302,
        buildFrontendOAuthRedirectUrl({
          provider: 'github',
          params: {
            error: mapOAuthErrorToSafeFrontendCode(error)
          }
        })
      );
    }
    next(error);
  }
};

const linkOAuthProvider = async (req, res, next) => {
  try {
    const provider = String(req.body?.provider || '').trim().toLowerCase();
    if (!oauthService.SUPPORTED_PROVIDERS.includes(provider)) {
      return res.status(400).json({
        success: false,
        message: "provider must be 'google' or 'github'"
      });
    }

    const hasCallbackPayload = Boolean(req.body?.code || req.body?.idToken);
    if (!hasCallbackPayload) {
      return initiateOAuthForProvider(req, res, provider, {
        mode: 'link',
        linkUserId: req.user._id
      });
    }

    return await completeOAuthForProvider({
      req,
      res,
      provider,
      forcedLinkMode: true
    });
  } catch (error) {
    next(error);
  }
};

const unlinkOAuthProvider = async (req, res, next) => {
  try {
    const provider = String(req.params.provider || '').trim().toLowerCase();
    const { user } = await oauthService.unlinkOAuthProvider({
      userId: req.user._id,
      provider
    });
    const rbac = await rbacService.getEffectiveAuthorizationContext(user);

    return res.status(200).json({
      success: true,
      message: `${provider} account unlinked successfully`,
      data: { user, rbac }
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  register,
  login,
  lookupOrganization,
  completeAccountSetup,
  refresh,
  logout,
  logoutAll,
  getMe,
  changePassword,
  forgotPassword,
  resetPassword,
  requestEmailVerification,
  verifyEmail,
  startGoogleOAuth,
  handleGoogleCallback,
  startGitHubOAuth,
  handleGitHubCallback,
  linkOAuthProvider,
  unlinkOAuthProvider
};
