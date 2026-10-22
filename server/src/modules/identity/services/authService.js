const crypto = require('crypto');
const User = require('../models/User');
const RefreshSession = require('../models/RefreshSession');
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

module.exports = {
  registerUser,
  loginUser,
  refreshAccessToken,
  logoutUser,
  logoutAllSessions,
  changePassword
};
