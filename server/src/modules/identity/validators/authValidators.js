/**
 * Input validators for identity and authentication routes
 */

const { MEMBERSHIP_MODEL_ROLE_VALUES } = require('../../rbac/roles');

const EMAIL_REGEX = /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)*$/;

const validateRegister = (req, res, next) => {
  const { name, email, password } = req.body;

  if (!name || typeof name !== 'string' || name.trim().length < 2) {
    return res.status(400).json({
      success: false,
      message: 'Name is required and must be at least 2 characters long'
    });
  }

  if (!email || typeof email !== 'string' || !EMAIL_REGEX.test(email.trim())) {
    return res.status(400).json({
      success: false,
      message: 'A valid email address is required'
    });
  }

  if (!password || typeof password !== 'string' || password.length < 8) {
    return res.status(400).json({
      success: false,
      message: 'Password must be at least 8 characters long'
    });
  }

  next();
};

const validateLogin = (req, res, next) => {
  const { email, password } = req.body;

  if (!email || !password || typeof email !== 'string' || typeof password !== 'string') {
    return res.status(400).json({
      success: false,
      message: 'Email and password are required'
    });
  }

  next();
};

const validateChangePassword = (req, res, next) => {
  const { currentPassword, newPassword } = req.body;

  if (!currentPassword || !newPassword) {
    return res.status(400).json({
      success: false,
      message: 'Both currentPassword and newPassword are required'
    });
  }

  if (typeof newPassword !== 'string' || newPassword.length < 8) {
    return res.status(400).json({
      success: false,
      message: 'New password must be at least 8 characters long'
    });
  }

  if (currentPassword === newPassword) {
    return res.status(400).json({
      success: false,
      message: 'New password must be different from current password'
    });
  }

  next();
};

const validateProfileUpdate = (req, res, next) => {
  const { name, bio } = req.body;

  if (name !== undefined && (typeof name !== 'string' || name.trim().length < 2)) {
    return res.status(400).json({
      success: false,
      message: 'Name must be at least 2 characters long'
    });
  }

  if (bio !== undefined && (typeof bio !== 'string' || bio.length > 500)) {
    return res.status(400).json({
      success: false,
      message: 'Bio cannot exceed 500 characters'
    });
  }

  next();
};

const validateInvite = (req, res, next) => {
  const { email, role } = req.body;

  if (!email || typeof email !== 'string' || !EMAIL_REGEX.test(email.trim())) {
    return res.status(400).json({
      success: false,
      message: 'A valid email address is required'
    });
  }

  const allowedRoles = MEMBERSHIP_MODEL_ROLE_VALUES;
  if (role && !allowedRoles.includes(role)) {
    return res.status(400).json({
      success: false,
      message: `Role must be one of: ${allowedRoles.join(', ')}`
    });
  }

  next();
};

const validateStatusUpdate = (req, res, next) => {
  const { status } = req.body;

  const allowedStatuses = ['ACTIVE', 'SUSPENDED', 'COMPLETED', 'WITHDRAWN', 'REMOVED'];
  if (!status || !allowedStatuses.includes(status)) {
    return res.status(400).json({
      success: false,
      message: `Status is required and must be one of: ${allowedStatuses.join(', ')}`
    });
  }

  next();
};

const validateRequestEmailOtp = (req, res, next) => {
  const { email } = req.body || {};

  if (!req.user && (!email || typeof email !== 'string' || !EMAIL_REGEX.test(email.trim()))) {
    return res.status(400).json({
      success: false,
      message: 'A valid email address is required'
    });
  }

  if (email !== undefined && (typeof email !== 'string' || !EMAIL_REGEX.test(email.trim()))) {
    return res.status(400).json({
      success: false,
      message: 'A valid email address is required'
    });
  }

  next();
};

const validateVerifyEmailOtp = (req, res, next) => {
  const { email, otp, code, token } = req.body || {};
  const candidate = String(otp ?? code ?? token ?? req.query?.token ?? '').trim();

  if (!req.user && (!email || typeof email !== 'string' || !EMAIL_REGEX.test(email.trim()))) {
    return res.status(400).json({
      success: false,
      message: 'Email address and 6-digit verification code are required'
    });
  }

  if (!/^\d{6}$/.test(candidate)) {
    return res.status(400).json({
      success: false,
      code: 'OTP_INVALID_FORMAT',
      message: 'Verification code must be a valid 6-digit numeric code'
    });
  }

  next();
};

module.exports = {
  validateRegister,
  validateLogin,
  validateChangePassword,
  validateProfileUpdate,
  validateInvite,
  validateStatusUpdate,
  validateRequestEmailOtp,
  validateVerifyEmailOtp
};
