const crypto = require('crypto');
const mongoose = require('mongoose');
const User = require('../models/User');
const Institution = require('../models/Institution');
const InstitutionMembership = require('../models/InstitutionMembership');
const RefreshSession = require('../models/RefreshSession');
const VerificationToken = require('../models/VerificationToken');
const emailService = require('./emailService');
const { emitActivity } = require('../../../events');
const {
  generateAccessToken,
  generateRefreshToken,
  hashToken,
  getRefreshTokenExpiresAt
} = require('../../../utils/tokenUtils');
const AuditLog = require('../../rbac/models/AuditLog');
const { invalidateUserAuthorization } = require('../../rbac/sessionSecurity');
const { recordAuditEvent } = require('../../rbac/auditService');

const OTP_EXPIRY_MS = 5 * 60 * 1000; // 5 minutes
const OTP_MAX_ATTEMPTS = 5;
const OTP_RESEND_COOLDOWN_MS = 60 * 1000; // 60 seconds
const OTP_ACCOUNT_WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const OTP_ACCOUNT_MAX_SENDS = 5;
const inFlightOtpSends = new Set();

const createAuthError = (message, statusCode, code = null, extras = {}) => {
  const err = new Error(message);
  err.statusCode = statusCode;
  if (code) err.code = code;
  Object.assign(err, extras);
  return err;
};

const generateNumericOtp = () => String(crypto.randomInt(0, 1000000)).padStart(6, '0');

const enforcePersistentAccountOtpRate = async (userId) => {
  const windowStart = new Date(Date.now() - OTP_ACCOUNT_WINDOW_MS);
  const [auditSendCount, tokenSendCount] = await Promise.all([
    AuditLog.countDocuments({
      targetUserId: userId,
      action: 'auth.verification_otp.sent',
      status: 'SUCCESS',
      createdAt: { $gte: windowStart }
    }),
    VerificationToken.countDocuments({
      userId,
      purpose: 'EMAIL_VERIFICATION',
      lastSentAt: { $gte: windowStart }
    })
  ]);

  if (Math.max(auditSendCount, tokenSendCount) >= OTP_ACCOUNT_MAX_SENDS) {
    throw createAuthError(
      'Too many verification code requests for this account. Please try again later.',
      429,
      'OTP_ACCOUNT_RATE_LIMITED'
    );
  }
};

const clearAccountOtpRateTracking = () => {
  inFlightOtpSends.clear();
};

/**
 * Generates, stores (hashed), and dispatches a 6-digit email verification OTP.
 */
const issueAndSendVerificationOtp = async ({ user, enforceCooldown = true }) => {
  if (!user) {
    throw createAuthError('User not found', 404);
  }

  if (user.isEmailVerified) {
    return {
      alreadyVerified: true,
      sent: false,
      message: 'Email is already verified'
    };
  }

  const userIdStr = user._id.toString();
  if (inFlightOtpSends.has(userIdStr)) {
    throw createAuthError(
      'A verification email is already being sent. Please wait a moment before retrying.',
      429,
      'OTP_RESEND_COOLDOWN',
      { retryAfterSeconds: Math.ceil(OTP_RESEND_COOLDOWN_MS / 1000) }
    );
  }

  inFlightOtpSends.add(userIdStr);
  try {
    const now = new Date();
    const nowMs = now.getTime();

    // Explicit cleanup of expired verification OTP records alongside TTL index
    await VerificationToken.deleteMany({
      purpose: 'EMAIL_VERIFICATION',
      expiresAt: { $lte: now }
    });

    if (enforceCooldown) {
      const latestDoc = await VerificationToken.findOne({
        userId: user._id,
        purpose: 'EMAIL_VERIFICATION'
      }).sort({ createdAt: -1 });

      if (latestDoc && latestDoc.lastSentAt) {
        const elapsedMs = nowMs - new Date(latestDoc.lastSentAt).getTime();
        if (elapsedMs < OTP_RESEND_COOLDOWN_MS) {
          const retryAfterSeconds = Math.max(1, Math.ceil((OTP_RESEND_COOLDOWN_MS - elapsedMs) / 1000));
          throw createAuthError(
            `Please wait ${retryAfterSeconds}s before requesting a new verification code.`,
            429,
            'OTP_RESEND_COOLDOWN',
            { retryAfterSeconds }
          );
        }
      }
    }

    await enforcePersistentAccountOtpRate(user._id);

    const otp = generateNumericOtp();
    const tokenHash = VerificationToken.hashOtp(user._id, 'EMAIL_VERIFICATION', otp);
    const expiresAt = new Date(nowMs + OTP_EXPIRY_MS);
    const expiryMinutes = Math.round(OTP_EXPIRY_MS / 60000);

    const shouldSendEmail =
      process.env.NODE_ENV !== 'test' ||
      emailService.isSmtpConfigured() ||
      emailService.hasCustomTransporter();

    const newTokenDoc = await VerificationToken.create({
      userId: user._id,
      purpose: 'EMAIL_VERIFICATION',
      tokenHash,
      expiresAt,
      attempts: 0,
      maxAttempts: OTP_MAX_ATTEMPTS,
      lastSentAt: shouldSendEmail ? now : null
    });

    try {
      if (shouldSendEmail) {
        await emailService.sendVerificationOtpEmail({
          to: user.email,
          userName: user.name,
          name: user.name,
          otp,
          expiryMinutes
        });
      }
    } catch (err) {
      // Roll back unsent OTP so failed SMTP delivery does not invalidate prior valid state or trigger cooldown
      await VerificationToken.deleteOne({ _id: newTokenDoc._id });
      throw err;
    }

    // Invalidate any prior unused OTPs for this user after new OTP succeeds
    await VerificationToken.updateMany(
      {
        _id: { $ne: newTokenDoc._id },
        userId: user._id,
        purpose: 'EMAIL_VERIFICATION',
        usedAt: null
      },
      { $set: { usedAt: now } }
    );

    if (shouldSendEmail) {
      await recordAuditEvent({
        actorId: user._id,
        targetUserId: user._id,
        action: 'auth.verification_otp.sent',
        status: 'SUCCESS',
        metadata: { purpose: 'EMAIL_VERIFICATION' }
      });
    }

    return {
      alreadyVerified: false,
      sent: Boolean(shouldSendEmail),
      expiresInSeconds: OTP_EXPIRY_MS / 1000,
      cooldownSeconds: shouldSendEmail ? OTP_RESEND_COOLDOWN_MS / 1000 : 0,
      message: shouldSendEmail
        ? 'Verification code sent to your registered email address'
        : 'Account registered. Configure SMTP to deliver email verification codes.'
    };
  } finally {
    inFlightOtpSends.delete(userIdStr);
  }
};

/**
 * Issue a new refresh session & short-lived access token for an authenticated user
 */
const createSessionForUser = async (user, { userAgent = '', ipAddress = '' } = {}) => {
  const rawRefreshToken = generateRefreshToken();
  const tokenHash = hashToken(rawRefreshToken);
  const family = crypto.randomUUID();

  await RefreshSession.create({
    userId: user._id,
    tokenHash,
    family,
    expiresAt: getRefreshTokenExpiresAt(),
    userAgent,
    ipAddress
  });

  const accessToken = generateAccessToken(user);

  return {
    user,
    accessToken,
    refreshToken: rawRefreshToken
  };
};

/**
 * Register a new global user account and dispatch email verification OTP
 */
const registerUser = async ({ name, email, password, userAgent = '', ipAddress = '' }) => {
  const normalizedEmail = (email || '').trim().toLowerCase();

  // Check email uniqueness
  const existingUser = await User.findOne({ email: normalizedEmail });
  if (existingUser) {
    const error = new Error('An account with this email address already exists');
    error.statusCode = 409;
    throw error;
  }

  // Hash password
  const passwordHash = await User.hashPassword(password);

  // Create user in unverified state (platformRole strictly defaults to 'USER')
  const user = await User.create({
    name: name.trim(),
    email: normalizedEmail,
    passwordHash,
    platformRole: 'USER',
    status: 'ACTIVE',
    isEmailVerified: false
  });

  let otpResult;
  try {
    otpResult = await issueAndSendVerificationOtp({ user, enforceCooldown: false });
  } catch (err) {
    // Prevent inconsistent half-registered accounts when SMTP email delivery fails
    await VerificationToken.deleteMany({ userId: user._id, purpose: 'EMAIL_VERIFICATION' });
    await User.deleteOne({ _id: user._id });
    clearAccountOtpRateTracking(user._id);
    throw err;
  }

  const session = await createSessionForUser(user, { userAgent, ipAddress });

  emitActivity('auth.user.registered', {
    userId: user._id.toString(),
    createdAt: user.createdAt
  });

  return {
    ...session,
    requiresEmailVerification: true,
    verificationEmailSent: Boolean(otpResult.sent),
    verificationExpiresInSeconds: otpResult.expiresInSeconds || 300,
    resendCooldownSeconds: otpResult.sent ? otpResult.cooldownSeconds || 60 : 0
  };
};

const escapeRegex = (value = '') => String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const resolveOrganizationScope = async ({ organizationId = null, organizationSlug = null }) => {
  let institution = null;
  if (organizationId && mongoose.Types.ObjectId.isValid(String(organizationId))) {
    institution = await Institution.findById(organizationId);
  } else if (organizationSlug && typeof organizationSlug === 'string' && organizationSlug.trim()) {
    const normalized = organizationSlug.trim().toLowerCase();
    institution = await Institution.findOne({
      $or: [{ slug: normalized }, { officialDomain: normalized }]
    });
  }

  if (!institution) {
    throw createAuthError('Organization not found', 404, 'ORGANIZATION_NOT_FOUND');
  }

  if (institution.status === 'SUSPENDED') {
    throw createAuthError(
      'This organization is currently suspended. Please contact platform support.',
      403,
      'ORGANIZATION_SUSPENDED'
    );
  }

  if (institution.status !== 'ACTIVE') {
    throw createAuthError('This organization is not currently active.', 403, 'ORGANIZATION_INACTIVE');
  }

  return institution;
};

/**
 * Look up an active organization by slug, official domain, email domain, or exact name for unified login
 */
const lookupOrganizationForLogin = async ({ query = '', organizationSlug = '', domain = '' }) => {
  const raw = String(query || organizationSlug || domain || '').trim().toLowerCase();
  if (raw.length < 2) {
    throw createAuthError('Enter an organization code, domain, or email domain', 400, 'VALIDATION_ERROR');
  }

  const emailDomain = raw.includes('@') ? raw.split('@').pop() : null;
  const conditions = [
    { slug: raw },
    { officialDomain: raw },
    { name: new RegExp(`^${escapeRegex(raw)}$`, 'i') }
  ];
  if (emailDomain && emailDomain.length >= 3) {
    conditions.push({ officialDomain: emailDomain });
  }

  const institution = await Institution.findOne({ $or: conditions });
  if (!institution) {
    throw createAuthError(
      'No matching organization found for that code or domain.',
      404,
      'ORGANIZATION_NOT_FOUND'
    );
  }

  if (institution.status === 'SUSPENDED') {
    throw createAuthError(
      'This organization is currently suspended. Contact your organization admin or SpaceOne support.',
      403,
      'ORGANIZATION_SUSPENDED'
    );
  }

  if (institution.status !== 'ACTIVE') {
    throw createAuthError('This organization is not currently active.', 403, 'ORGANIZATION_INACTIVE');
  }

  return {
    organization: {
      _id: institution._id,
      name: institution.name,
      slug: institution.slug,
      type: institution.type,
      officialDomain: institution.officialDomain || '',
      status: institution.status
    }
  };
};

/**
 * Log in an existing user (optionally scoped to an organization slug or ID)
 */
const loginUser = async ({
  email,
  password,
  organizationId = null,
  organizationSlug = null,
  userAgent = '',
  ipAddress = ''
}) => {
  const normalizedEmail = (email || '').trim().toLowerCase();

  // Retrieve user with passwordHash
  const user = await User.findOne({ email: normalizedEmail }).select('+passwordHash');
  if (!user) {
    await recordAuditEvent({
      actorId: null,
      targetUserId: null,
      action: 'auth.user.login_failed',
      ipAddress,
      status: 'FAILURE',
      metadata: { email: normalizedEmail, reason: 'Invalid credentials' }
    });
    const error = new Error('Invalid email or password');
    error.statusCode = 401;
    throw error;
  }

  // Verify password
  const isMatch = await user.comparePassword(password);
  if (!isMatch) {
    await recordAuditEvent({
      actorId: user._id,
      targetUserId: user._id,
      action: 'auth.user.login_failed',
      ipAddress,
      status: 'FAILURE',
      metadata: { email: normalizedEmail, reason: 'Invalid credentials' }
    });
    const error = new Error('Invalid email or password');
    error.statusCode = 401;
    throw error;
  }

  // Check account status
  if (user.status !== 'ACTIVE') {
    await recordAuditEvent({
      actorId: user._id,
      targetUserId: user._id,
      action: 'auth.user.login_failed',
      ipAddress,
      status: 'FAILURE',
      metadata: { email: normalizedEmail, reason: `Account ${user.status}` }
    });
    const error = new Error(`Your account is ${user.status.toLowerCase()}. Please contact support.`);
    error.statusCode = 403;
    throw error;
  }

  let resolvedOrganization = null;
  if (organizationId || (organizationSlug && String(organizationSlug).trim())) {
    const institution = await resolveOrganizationScope({ organizationId, organizationSlug });
    const membership = await InstitutionMembership.findOne({
      userId: user._id,
      institutionId: institution._id,
      status: 'ACTIVE'
    });

    if (!membership) {
      await recordAuditEvent({
        actorId: user._id,
        targetUserId: user._id,
        institutionId: institution._id,
        action: 'auth.user.login_failed',
        ipAddress,
        status: 'FAILURE',
        metadata: {
          email: normalizedEmail,
          organizationSlug: institution.slug,
          reason: 'No active membership in requested organization'
        }
      });
      throw createAuthError(
        `Your account does not have an active membership in ${institution.name}.`,
        403,
        'ORGANIZATION_MEMBERSHIP_REQUIRED'
      );
    }

    resolvedOrganization = {
      _id: institution._id,
      name: institution.name,
      slug: institution.slug,
      type: institution.type,
      role: membership.role
    };
  }

  // Record last login timestamp
  user.lastLoginAt = new Date();
  await user.save();

  const session = await createSessionForUser(user, { userAgent, ipAddress });

  await recordAuditEvent({
    actorId: user._id,
    targetUserId: user._id,
    institutionId: resolvedOrganization?._id || null,
    action: 'auth.user.login',
    ipAddress,
    status: 'SUCCESS',
    metadata: {
      email: user.email,
      ...(resolvedOrganization ? { organizationSlug: resolvedOrganization.slug } : {})
    }
  });

  return {
    ...session,
    resolvedOrganization
  };
};

/**
 * Refresh access token and rotate refresh token with reuse detection
 */
const refreshAccessToken = async ({ rawRefreshToken, userAgent = '', ipAddress = '' }) => {
  if (!rawRefreshToken) {
    const error = new Error('Refresh token is required');
    error.statusCode = 401;
    throw error;
  }

  const incomingHash = hashToken(rawRefreshToken);
  const session = await RefreshSession.findOne({ tokenHash: incomingHash });

  // Token reuse detection: if session is already revoked or replaced, revoke the whole family
  if (!session) {
    const error = new Error('Invalid refresh token');
    error.statusCode = 401;
    throw error;
  }

  if (session.isRevoked || session.replacedByTokenHash) {
    // Invalidate all sessions in this lineage
    await RefreshSession.updateMany(
      { family: session.family },
      {
        isRevoked: true,
        revokedAt: new Date(),
        revokedReason: 'Security alert: Token reuse detected'
      }
    );
    const error = new Error('Invalid session. Token reuse detected. Please log in again.');
    error.statusCode = 401;
    throw error;
  }

  // Check expiration
  if (new Date() > session.expiresAt) {
    session.isRevoked = true;
    session.revokedAt = new Date();
    session.revokedReason = 'Expired';
    await session.save();

    const error = new Error('Refresh token has expired. Please log in again.');
    error.statusCode = 401;
    throw error;
  }

  // Check user status
  const user = await User.findById(session.userId);
  if (!user || user.status !== 'ACTIVE') {
    const error = new Error('User account is inactive or not found');
    error.statusCode = 403;
    throw error;
  }

  // Rotate refresh token
  const newRawRefreshToken = generateRefreshToken();
  const newHash = hashToken(newRawRefreshToken);

  // Mark old session as replaced
  session.isRevoked = true;
  session.revokedAt = new Date();
  session.revokedReason = 'Rotated';
  session.replacedByTokenHash = newHash;
  await session.save();

  // Create new session in same family
  await RefreshSession.create({
    userId: user._id,
    tokenHash: newHash,
    family: session.family,
    expiresAt: getRefreshTokenExpiresAt(),
    userAgent: userAgent || session.userAgent,
    ipAddress: ipAddress || session.ipAddress
  });

  const accessToken = generateAccessToken(user);

  return {
    accessToken,
    newRefreshToken: newRawRefreshToken,
    user
  };
};

/**
 * Log out a single session by refresh token
 */
const logoutUser = async ({ rawRefreshToken }) => {
  if (!rawRefreshToken) return;

  const incomingHash = hashToken(rawRefreshToken);
  await RefreshSession.updateOne(
    { tokenHash: incomingHash, isRevoked: false },
    {
      isRevoked: true,
      revokedAt: new Date(),
      revokedReason: 'User logged out'
    }
  );
};

/**
 * Log out all sessions and invalidate previously issued access tokens for a user
 */
const logoutAllSessions = async ({ userId, reason = 'User requested logout from all devices' }) => {
  await invalidateUserAuthorization(userId, reason);
  await recordAuditEvent({
    actorId: userId,
    targetUserId: userId,
    action: 'auth.user.logout_all',
    status: 'SUCCESS',
    metadata: { reason }
  });
};

/**
 * Secure password change requiring current password verification
 */
const changePassword = async ({ userId, currentPassword, newPassword }) => {
  const user = await User.findById(userId).select('+passwordHash');
  if (!user) {
    const error = new Error('User not found');
    error.statusCode = 404;
    throw error;
  }

  if (!user.passwordHash) {
    const error = new Error(
      'This account uses social login and does not have a password set. Use password reset to set an initial password.'
    );
    error.statusCode = 400;
    throw error;
  }

  const isMatch = await user.comparePassword(currentPassword);
  if (!isMatch) {
    const error = new Error('Current password is incorrect');
    error.statusCode = 400;
    throw error;
  }

  if (currentPassword === newPassword) {
    const error = new Error('New password must be different from current password');
    error.statusCode = 400;
    throw error;
  }

  user.passwordHash = await User.hashPassword(newPassword);
  await user.save();

  // Revoke all existing sessions for security
  await logoutAllSessions({ userId });

  return { success: true };
};

/**
 * Request password reset token (Always returns generic 202 to prevent user enumeration)
 */
const forgotPassword = async ({ email }) => {
  const normalizedEmail = (email || '').trim().toLowerCase();
  const user = await User.findOne({ email: normalizedEmail });

  let testToken = null;
  if (user && user.status === 'ACTIVE') {
    // Purge prior reset tokens
    await VerificationToken.deleteMany({
      userId: user._id,
      purpose: 'PASSWORD_RESET'
    });

    const rawToken = crypto.randomBytes(32).toString('hex');
    const tokenHash = VerificationToken.hashToken(rawToken);

    // 1-hour expiration
    const expiresAt = new Date(Date.now() + 60 * 60 * 1000);

    await VerificationToken.create({
      userId: user._id,
      purpose: 'PASSWORD_RESET',
      tokenHash,
      expiresAt
    });

    // In dev / test environments, expose token for testing convenience
    if (process.env.NODE_ENV !== 'production') {
      testToken = rawToken;
    }

    if (
      process.env.NODE_ENV !== 'test' &&
      emailService.isSmtpConfigured()
    ) {
      await emailService.sendPasswordResetEmail({
        to: user.email,
        name: user.name,
        token: rawToken,
        expiresMinutes: 60
      });
    } else if (process.env.NODE_ENV === 'test' && emailService.hasCustomTransporter()) {
      await emailService.sendPasswordResetEmail({
        to: user.email,
        name: user.name,
        token: rawToken,
        expiresMinutes: 60
      });
    }
  }

  return {
    statusCode: 202,
    message: 'If an account with that email exists, password reset instructions have been sent.',
    testToken
  };
};

/**
 * Reset password using a valid verification token
 */
const resetPassword = async ({ token, newPassword }) => {
  if (!token || !newPassword) {
    const error = new Error('Token and new password are required');
    error.statusCode = 400;
    throw error;
  }

  const tokenHash = VerificationToken.hashToken(token);
  const tokenDoc = await VerificationToken.findOne({
    tokenHash,
    purpose: 'PASSWORD_RESET',
    usedAt: null,
    expiresAt: { $gt: new Date() }
  });

  if (!tokenDoc) {
    const error = new Error('Invalid or expired password reset token');
    error.statusCode = 400;
    throw error;
  }

  const user = await User.findById(tokenDoc.userId);
  if (!user || user.status !== 'ACTIVE') {
    const error = new Error('User account is invalid or inactive');
    error.statusCode = 400;
    throw error;
  }

  // Update password
  user.passwordHash = await User.hashPassword(newPassword);
  await user.save();

  // Mark token consumed
  tokenDoc.usedAt = new Date();
  await tokenDoc.save();

  // Revoke all existing sessions
  await logoutAllSessions({ userId: user._id });

  return {
    success: true,
    message: 'Password has been reset successfully. Please log in with your new password.'
  };
};

/**
 * Complete account setup using a password-free invitation token (from admin or org provisioning)
 */
const completeAccountSetup = async ({
  token,
  password,
  name = null,
  userAgent = '',
  ipAddress = ''
}) => {
  if (!token || typeof token !== 'string') {
    throw createAuthError('Account setup token is required', 400, 'INVALID_SETUP_TOKEN');
  }
  if (!password || typeof password !== 'string' || password.length < 8) {
    throw createAuthError('Password must be at least 8 characters long', 400, 'VALIDATION_ERROR');
  }

  const tokenHash = VerificationToken.hashToken(token.trim());
  const tokenDoc = await VerificationToken.findOne({
    tokenHash,
    purpose: 'ACCOUNT_SETUP',
    usedAt: null,
    expiresAt: { $gt: new Date() }
  });

  if (!tokenDoc) {
    throw createAuthError('Invalid or expired account setup link', 400, 'INVALID_SETUP_TOKEN');
  }

  const user = await User.findById(tokenDoc.userId);
  if (!user || user.status === 'SUSPENDED' || user.status === 'DELETED') {
    throw createAuthError('User account is invalid or suspended', 403, 'ACCOUNT_UNAVAILABLE');
  }

  user.passwordHash = await User.hashPassword(password);
  user.isEmailVerified = true;
  user.status = 'ACTIVE';
  if (name && typeof name === 'string' && name.trim().length >= 2) {
    user.name = name.trim();
  }
  user.lastLoginAt = new Date();
  await user.save();

  tokenDoc.usedAt = new Date();
  await tokenDoc.save();

  await InstitutionMembership.updateMany(
    { userId: user._id, status: 'INVITED' },
    { $set: { status: 'ACTIVE', joinedAt: new Date() } }
  );

  await invalidateUserAuthorization(user._id);

  const session = await createSessionForUser(user, { userAgent, ipAddress });

  await recordAuditEvent({
    actorId: user._id,
    actorRole: user.platformRole,
    targetUserId: user._id,
    targetEntityType: 'User',
    targetEntityId: String(user._id),
    action: 'auth.account.setup_completed',
    ipAddress,
    status: 'SUCCESS',
    metadata: { email: user.email }
  });

  return session;
};

/**
 * Request a SpaceOne 6-digit email verification OTP for an authenticated user or unverified email
 */
const requestEmailVerification = async ({ userId = null, email = null }) => {
  let user = null;
  if (userId) {
    user = await User.findById(userId);
    if (!user) {
      throw createAuthError('User not found', 404);
    }
  } else if (email) {
    const normalizedEmail = String(email).trim().toLowerCase();
    user = await User.findOne({ email: normalizedEmail });
    if (!user || user.status !== 'ACTIVE' || user.isEmailVerified) {
      // Avoid user enumeration for unauthenticated OTP resend requests
      return {
        alreadyVerified: false,
        sent: false,
        expiresInSeconds: OTP_EXPIRY_MS / 1000,
        cooldownSeconds: OTP_RESEND_COOLDOWN_MS / 1000,
        message: 'If an unverified account exists for this email, a verification code has been sent.'
      };
    }
  } else {
    throw createAuthError('Authentication or email address is required', 400);
  }

  return issueAndSendVerificationOtp({ user, enforceCooldown: true });
};

/**
 * Verify a user's email address atomically using a hashed 6-digit OTP
 */
const verifyEmail = async ({ userId = null, email = null, otp = null, code = null, token = null }) => {
  const rawOtp = String(otp ?? code ?? token ?? '').trim();
  if (!/^\d{6}$/.test(rawOtp)) {
    throw createAuthError(
      'Verification code must be a valid 6-digit numeric code',
      400,
      'OTP_INVALID_FORMAT'
    );
  }

  let user = null;
  if (userId) {
    user = await User.findById(userId);
  } else if (email) {
    user = await User.findOne({ email: String(email).trim().toLowerCase() });
  } else {
    throw createAuthError('Email address and 6-digit verification code are required', 400);
  }

  if (!user || user.status !== 'ACTIVE') {
    throw createAuthError('Invalid or expired verification code', 400, 'OTP_INVALID');
  }

  if (email && String(email).trim().toLowerCase() !== user.email) {
    throw createAuthError('Email does not match the authenticated account', 403, 'OTP_EMAIL_MISMATCH');
  }

  const now = new Date();
  const candidateHash = VerificationToken.hashOtp(user._id, 'EMAIL_VERIFICATION', rawOtp);

  // Atomic single-use claim prevents concurrent replay races
  const claimedToken = await VerificationToken.findOneAndUpdate(
    {
      userId: user._id,
      purpose: 'EMAIL_VERIFICATION',
      tokenHash: candidateHash,
      usedAt: null,
      expiresAt: { $gt: now },
      attempts: { $lt: OTP_MAX_ATTEMPTS }
    },
    { $set: { usedAt: now } },
    { returnDocument: 'after' }
  );

  if (claimedToken) {
    user.isEmailVerified = true;
    user.emailVerifiedAt = user.emailVerifiedAt || now;
    await user.save();

    await VerificationToken.updateMany(
      {
        _id: { $ne: claimedToken._id },
        userId: user._id,
        purpose: 'EMAIL_VERIFICATION',
        usedAt: null
      },
      { $set: { usedAt: now } }
    );

    await recordAuditEvent({
      actorId: user._id,
      targetUserId: user._id,
      action: 'auth.user.email_verified',
      status: 'SUCCESS',
      metadata: { method: 'EMAIL_OTP' }
    });

    emitActivity('auth.user.email_verified', {
      userId: user._id.toString(),
      email: user.email
    });

    return {
      success: true,
      message: 'Email verified successfully',
      user
    };
  }

  // Distinguish replay vs expiry vs exhausted attempts vs wrong code safely
  const alreadyUsedMatch = await VerificationToken.findOne({
    userId: user._id,
    purpose: 'EMAIL_VERIFICATION',
    tokenHash: candidateHash,
    usedAt: { $ne: null }
  }).sort({ createdAt: -1 });

  if (alreadyUsedMatch) {
    throw createAuthError(
      'This verification code has already been used. Please request a new code.',
      400,
      'OTP_ALREADY_USED'
    );
  }

  const latestToken = await VerificationToken.findOne({
    userId: user._id,
    purpose: 'EMAIL_VERIFICATION'
  }).sort({ createdAt: -1 });

  if (!latestToken) {
    throw createAuthError('Invalid or expired verification code', 400, 'OTP_INVALID');
  }

  if (latestToken.usedAt !== null) {
    throw createAuthError(
      'This verification code is no longer active. Please request a new code.',
      400,
      'OTP_ALREADY_USED'
    );
  }

  if (latestToken.expiresAt <= now) {
    throw createAuthError(
      'Verification code has expired. Please request a new verification code.',
      400,
      'OTP_EXPIRED'
    );
  }

  if (latestToken.attempts >= OTP_MAX_ATTEMPTS) {
    throw createAuthError(
      'Maximum verification attempts reached. Please request a new verification code.',
      429,
      'OTP_MAX_ATTEMPTS',
      { attemptsRemaining: 0 }
    );
  }

  // Atomic attempt increment prevents bypassing the 5-attempt limit concurrently
  const incremented = await VerificationToken.findOneAndUpdate(
    {
      _id: latestToken._id,
      usedAt: null,
      expiresAt: { $gt: now },
      attempts: { $lt: OTP_MAX_ATTEMPTS }
    },
    { $inc: { attempts: 1 } },
    { returnDocument: 'after' }
  );

  if (!incremented) {
    throw createAuthError(
      'Maximum verification attempts reached. Please request a new verification code.',
      429,
      'OTP_MAX_ATTEMPTS',
      { attemptsRemaining: 0 }
    );
  }

  const remaining = Math.max(0, OTP_MAX_ATTEMPTS - incremented.attempts);
  if (remaining === 0) {
    throw createAuthError(
      'Maximum verification attempts reached. Please request a new verification code.',
      429,
      'OTP_MAX_ATTEMPTS',
      { attemptsRemaining: 0 }
    );
  }

  throw createAuthError(
    `Incorrect verification code. ${remaining} attempt${remaining === 1 ? '' : 's'} remaining.`,
    400,
    'OTP_INVALID',
    { attemptsRemaining: remaining }
  );
};

module.exports = {
  OTP_EXPIRY_MS,
  OTP_MAX_ATTEMPTS,
  OTP_RESEND_COOLDOWN_MS,
  clearAccountOtpRateTracking,
  createSessionForUser,
  registerUser,
  lookupOrganizationForLogin,
  loginUser,
  completeAccountSetup,
  refreshAccessToken,
  logoutUser,
  logoutAllSessions,
  changePassword,
  forgotPassword,
  resetPassword,
  requestEmailVerification,
  verifyEmail
};
