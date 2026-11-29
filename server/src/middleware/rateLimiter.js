const rateLimit = require('express-rate-limit');
const { ipKeyGenerator } = rateLimit;

const resolveAccountOrIpKey = (req) => {
  if (req.user && req.user._id) {
    return `acct:${String(req.user._id)}`;
  }
  const bodyEmail =
    typeof req.body?.email === 'string' && req.body.email.trim()
      ? req.body.email.trim().toLowerCase()
      : null;
  const ipKey =
    typeof ipKeyGenerator === 'function' ? ipKeyGenerator(req.ip || '') : req.ip || 'unknown';
  return bodyEmail ? `email:${bodyEmail}|ip:${ipKey}` : `ip:${ipKey}`;
};

const isRelaxedTestRateLimit = () =>
  process.env.NODE_ENV === 'test' && process.env.REQUIRE_STRICT_RATE_LIMIT_IN_TEST !== 'true';

/**
 * Strict rate limiter for authentication endpoints (login, register)
 */
const authRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: () => (isRelaxedTestRateLimit() ? 1000 : 30), // Relaxed for tests, strict for prod/dev
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: 'Too many authentication attempts. Please try again after 15 minutes.'
  }
});

/**
 * IP + per-account rate limiters for OTP generation / resend endpoints
 */
const otpRequestIpLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: () => (isRelaxedTestRateLimit() ? 1000 : 12),
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    code: 'OTP_RATE_LIMITED',
    message: 'Too many verification code requests from this network. Please try again later.'
  }
});

const otpSendAccountRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: () => (isRelaxedTestRateLimit() ? 1000 : 6),
  keyGenerator: resolveAccountOrIpKey,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    code: 'OTP_RATE_LIMITED',
    message: 'Too many verification codes requested for this account. Please wait before trying again.'
  }
});

/**
 * IP + per-account rate limiter for OTP verification submissions
 */
const otpVerifyIpLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: () => (isRelaxedTestRateLimit() ? 1000 : 20),
  keyGenerator: resolveAccountOrIpKey,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    code: 'OTP_VERIFY_RATE_LIMITED',
    message: 'Too many OTP verification attempts. Please wait 15 minutes before trying again.'
  }
});

module.exports = {
  authRateLimiter,
  otpRequestIpLimiter,
  otpVerifyIpLimiter,
  otpSendIpRateLimiter: otpRequestIpLimiter,
  otpSendAccountRateLimiter,
  otpVerifyRateLimiter: otpVerifyIpLimiter
};
