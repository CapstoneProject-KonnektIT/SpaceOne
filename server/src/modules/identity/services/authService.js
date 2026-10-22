const crypto = require('crypto');
const User = require('../models/User');
const RefreshSession = require('../models/RefreshSession');
const VerificationToken = require('../models/VerificationToken');
const { emitActivity } = require('../../../events');
const {
  generateAccessToken,
  generateRefreshToken,
  hashToken,
  getRefreshTokenExpiresAt
} = require('../../../utils/tokenUtils');

/**
 * Register a new global user account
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

  // Create user (platformRole strictly defaults to 'USER')
  const user = await User.create({
    name: name.trim(),
    email: normalizedEmail,
    passwordHash,
    platformRole: 'USER',
    status: 'ACTIVE'
  });

  // Create session and tokens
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

  // Emit activity event for downstream modules (e.g. M6 Recognition/Notifications)
  emitActivity('auth.user.registered', {
    userId: user._id.toString(),
    createdAt: user.createdAt
  });

  return {
    user,
    accessToken,
    refreshToken: rawRefreshToken
  };
};

/**
 * Log in an existing user
 */
const loginUser = async ({ email, password, userAgent = '', ipAddress = '' }) => {
  const normalizedEmail = (email || '').trim().toLowerCase();

  // Retrieve user with passwordHash
  const user = await User.findOne({ email: normalizedEmail }).select('+passwordHash');
  if (!user) {
    const error = new Error('Invalid email or password');
    error.statusCode = 401;
    throw error;
  }

  // Verify password
  const isMatch = await user.comparePassword(password);
  if (!isMatch) {
    const error = new Error('Invalid email or password');
    error.statusCode = 401;
    throw error;
  }

  // Check account status
  if (user.status !== 'ACTIVE') {
    const error = new Error(`Your account is ${user.status.toLowerCase()}. Please contact support.`);
    error.statusCode = 403;
    throw error;
  }

  // Record last login timestamp
  user.lastLoginAt = new Date();
  await user.save();

  // Create session and tokens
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
 * Log out all sessions for a user
 */
const logoutAllSessions = async ({ userId }) => {
  await RefreshSession.updateMany(
    { userId, isRevoked: false },
    {
      isRevoked: true,
      revokedAt: new Date(),
      revokedReason: 'User requested logout from all devices'
    }
  );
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

module.exports = {
  registerUser,
  loginUser,
  refreshAccessToken,
  logoutUser,
  logoutAllSessions,
  changePassword,
  forgotPassword,
  resetPassword
};
