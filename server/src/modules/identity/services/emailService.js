/**
 * SpaceOne Transactional Email Service (Nodemailer SMTP)
 *
 * Centralizes SMTP configuration validation, connection verification,
 * SpaceOne-branded HTML + plain-text email templates, and safe error handling
 * without ever exposing SMTP credentials or OTP values in logs or responses.
 */

const nodemailer = require('nodemailer');

const SIMPLE_EMAIL_REGEX =
  /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)*$/;

const createEmailError = (message, statusCode = 503, code = 'EMAIL_SERVICE_ERROR') => {
  const err = new Error(message);
  err.statusCode = statusCode;
  err.code = code;
  return err;
};

const escapeHtml = (value = '') =>
  String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const sanitizeHeaderValue = (value = '') => String(value).replace(/[\r\n]+/g, ' ').trim();

/**
 * Redacts credentials and 6-digit OTPs from any error message before logging or rethrowing.
 */
const sanitizeErrorReason = (rawMessage = '', secretsToRedact = []) => {
  let clean = String(rawMessage || 'SMTP operation failed');
  for (const secret of secretsToRedact) {
    if (secret && typeof secret === 'string' && secret.length >= 3) {
      clean = clean.split(secret).join('[REDACTED]');
    }
  }
  clean = clean.replace(/\b\d{6}\b/g, '[REDACTED_CODE]');
  return clean.slice(0, 240);
};

/**
 * Reads and validates SMTP configuration strictly from environment variables.
 */
const getSmtpConfig = ({ rawEnv = process.env } = {}) => {
  const host = (rawEnv.SMTP_HOST || '').trim();
  const portRaw = (rawEnv.SMTP_PORT || '').trim();
  const secureRaw = (rawEnv.SMTP_SECURE || '').trim().toLowerCase();
  const user = (rawEnv.SMTP_USER || '').trim();
  const pass = (rawEnv.SMTP_PASS || '').trim();
  const fromName = sanitizeHeaderValue(rawEnv.SMTP_FROM_NAME || 'SpaceOne') || 'SpaceOne';
  const fromEmail = sanitizeHeaderValue(rawEnv.SMTP_FROM_EMAIL || rawEnv.EMAIL_FROM || '');

  const missing = [];
  if (!host) missing.push('SMTP_HOST');
  if (!portRaw) missing.push('SMTP_PORT');
  if (!user) missing.push('SMTP_USER');
  if (!pass) missing.push('SMTP_PASS');
  if (!fromEmail) missing.push('SMTP_FROM_EMAIL');

  if (missing.length > 0) {
    throw createEmailError(
      `SMTP email service is not configured (missing: ${missing.join(', ')})`,
      503,
      'SMTP_NOT_CONFIGURED'
    );
  }

  const port = Number(portRaw);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw createEmailError(
      'Invalid SMTP_PORT configuration: must be an integer between 1 and 65535',
      503,
      'SMTP_INVALID_CONFIG'
    );
  }

  let secure = port === 465;
  if (secureRaw !== '') {
    if (secureRaw === 'true' || secureRaw === '1') {
      secure = true;
    } else if (secureRaw === 'false' || secureRaw === '0') {
      secure = false;
    } else {
      throw createEmailError(
        "Invalid SMTP_SECURE configuration: expected 'true' or 'false'",
        503,
        'SMTP_INVALID_CONFIG'
      );
    }
  }

  if (!SIMPLE_EMAIL_REGEX.test(fromEmail)) {
    throw createEmailError(
      'Invalid SMTP_FROM_EMAIL configuration: must be a valid email address',
      503,
      'SMTP_INVALID_CONFIG'
    );
  }

  return {
    host,
    port,
    secure,
    user,
    pass,
    fromName,
    fromEmail,
    formattedFrom: `"${fromName.replace(/"/g, '')}" <${fromEmail}>`
  };
};

let customTransportOverride = null;
let cachedTransporter = null;
let cachedConfigKey = null;

/**
 * Injects a custom Nodemailer-like transporter or send function (used in automated tests).
 */
const setMailTransport = (transport) => {
  if (!transport || (typeof transport !== 'function' && typeof transport.sendMail !== 'function')) {
    throw new Error('Mail transport must be an async function or an object implementing sendMail()');
  }
  customTransportOverride = transport;
};

const resetMailTransport = () => {
  customTransportOverride = null;
  if (cachedTransporter && typeof cachedTransporter.close === 'function') {
    cachedTransporter.close();
  }
  cachedTransporter = null;
  cachedConfigKey = null;
};

const hasCustomTransporter = () => Boolean(customTransportOverride);

const isSmtpConfigured = (rawEnv = process.env) => {
  if (customTransportOverride) {
    return true;
  }
  try {
    getSmtpConfig({ rawEnv });
    return true;
  } catch {
    return false;
  }
};

const resolveTransporter = ({ rawEnv = process.env } = {}) => {
  if (customTransportOverride) {
    const fallbackFromName = sanitizeHeaderValue(rawEnv.SMTP_FROM_NAME || 'SpaceOne') || 'SpaceOne';
    const fallbackFromEmail =
      sanitizeHeaderValue(rawEnv.SMTP_FROM_EMAIL || rawEnv.EMAIL_FROM || '') ||
      'no-reply@spaceone.local';
    const fallbackConfig = {
      user: '',
      pass: '',
      fromName: fallbackFromName,
      fromEmail: fallbackFromEmail,
      formattedFrom: `"${fallbackFromName.replace(/"/g, '')}" <${fallbackFromEmail}>`
    };

    if (typeof customTransportOverride === 'function') {
      return {
        transporter: {
          sendMail: customTransportOverride,
          verify: customTransportOverride.verify || (async () => true)
        },
        config: fallbackConfig
      };
    }

    return {
      transporter: customTransportOverride,
      config: fallbackConfig
    };
  }

  const config = getSmtpConfig({ rawEnv });
  const nextKey = `${config.host}|${config.port}|${config.secure}|${config.user}|${config.fromEmail}`;

  if (!cachedTransporter || cachedConfigKey !== nextKey) {
    if (cachedTransporter && typeof cachedTransporter.close === 'function') {
      cachedTransporter.close();
    }
    cachedTransporter = nodemailer.createTransport({
      host: config.host,
      port: config.port,
      secure: config.secure,
      auth: {
        user: config.user,
        pass: config.pass
      },
      connectionTimeout: 10000,
      greetingTimeout: 10000,
      socketTimeout: 15000
    });
    cachedConfigKey = nextKey;
  }

  return { transporter: cachedTransporter, config };
};

/**
 * Verifies live SMTP server connectivity and authentication without exposing credentials.
 */
const verifySmtpConnection = async ({ rawEnv = process.env } = {}) => {
  const { transporter, config } = resolveTransporter({ rawEnv });
  try {
    if (typeof transporter.verify === 'function') {
      await transporter.verify();
    }
    return { ok: true };
  } catch (err) {
    const safeReason = sanitizeErrorReason(err.message, [config.pass, config.user]);
    if (process.env.NODE_ENV !== 'test') {
      console.error(`[SpaceOne Email] SMTP verification failed: ${safeReason}`);
    }
    throw createEmailError(
      'Unable to connect to the configured SMTP mail server',
      502,
      'SMTP_CONNECTION_FAILED'
    );
  }
};

/**
 * Builds the SpaceOne-branded responsive HTML + plain-text email for 6-digit OTP verification.
 */
const buildVerificationOtpEmail = ({
  name = 'SpaceOne User',
  otp,
  expiresInMinutes,
  expiresMinutes
}) => {
  const cleanOtp = String(otp || '').trim();
  if (!/^\d{6}$/.test(cleanOtp)) {
    throw createEmailError('Invalid OTP format for verification email', 500, 'INVALID_OTP_TEMPLATE');
  }

  const resolvedMinutes = expiresInMinutes ?? expiresMinutes ?? 5;
  const safeName = escapeHtml(sanitizeHeaderValue(name || 'SpaceOne User'));
  const safeOtp = escapeHtml(cleanOtp);
  const safeMinutes = Number.isFinite(Number(resolvedMinutes)) ? Number(resolvedMinutes) : 5;

  const subject = 'Verify your SpaceOne email address';

  const text = [
    'SpaceOne — Email Verification',
    '',
    `Hi ${sanitizeHeaderValue(name || 'SpaceOne User')},`,
    '',
    'Use the six-digit verification code below to confirm your email address on SpaceOne:',
    '',
    `    ${cleanOtp}`,
    '',
    `This verification code expires in ${safeMinutes} minutes.`,
    '',
    'If you did not create a SpaceOne account or request this verification code, please ignore this email. Your account remains secure and no further action is required.',
    '',
    '— The SpaceOne Team'
  ].join('\n');

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Verify your SpaceOne email address</title>
</head>
<body style="margin:0;padding:0;background-color:#f4f5fb;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#17152a;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#f4f5fb;padding:28px 14px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:540px;width:100%;background-color:#ffffff;border-radius:16px;border:1px solid #e6e5f2;overflow:hidden;box-shadow:0 8px 24px rgba(23,21,42,0.06);">
          <tr>
            <td style="padding:26px 32px;background:linear-gradient(135deg,#6338e8 0%,#4f46e5 100%);text-align:left;">
              <span style="display:inline-block;padding:5px 12px;background-color:rgba(255,255,255,0.18);border-radius:999px;color:#ffffff;font-size:12px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;">SpaceOne</span>
              <h1 style="margin:14px 0 0 0;color:#ffffff;font-size:22px;line-height:1.3;font-weight:700;">Email Verification</h1>
            </td>
          </tr>
          <tr>
            <td style="padding:32px;">
              <p style="margin:0 0 14px 0;font-size:15px;line-height:1.6;color:#2c2948;">Hi <strong>${safeName}</strong>,</p>
              <p style="margin:0 0 22px 0;font-size:15px;line-height:1.6;color:#4a4768;">Enter the six-digit verification code below in SpaceOne to verify your email address:</p>
              <div style="margin:0 0 22px 0;padding:20px 16px;background-color:#f6f5ff;border:1px dashed #815cf4;border-radius:12px;text-align:center;">
                <span style="display:inline-block;font-family:'SFMono-Regular',Consolas,'Liberation Mono',Menlo,monospace;font-size:32px;font-weight:800;letter-spacing:0.32em;color:#4324b5;padding-left:0.32em;">${safeOtp}</span>
              </div>
              <p style="margin:0 0 16px 0;font-size:14px;line-height:1.6;color:#5a567a;">
                <strong>Expiration notice:</strong> This code is valid for <strong>${safeMinutes} minutes</strong> and can only be used once. Never share this code with anyone.
              </p>
              <hr style="border:none;border-top:1px solid #ecebf6;margin:24px 0;" />
              <p style="margin:0;font-size:13px;line-height:1.6;color:#787496;">
                If you did not request this verification code or sign up for SpaceOne, you can safely ignore this email.
              </p>
            </td>
          </tr>
          <tr>
            <td style="padding:16px 32px;background-color:#fafafe;border-top:1px solid #ecebf6;text-align:center;font-size:12px;color:#8a86a6;">
              &copy; ${new Date().getUTCFullYear()} SpaceOne Platform &bull; Unified Learning &amp; Developer Ecosystem
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  return { subject, text, html };
};

/**
 * Builds SpaceOne password-reset email template (used when SMTP is configured).
 */
const buildPasswordResetEmail = ({
  name = 'SpaceOne User',
  resetUrl,
  expiresInMinutes,
  expiresMinutes
}) => {
  const resolvedMinutes = expiresInMinutes ?? expiresMinutes ?? 60;
  const safeName = escapeHtml(sanitizeHeaderValue(name || 'SpaceOne User'));
  const safeUrl = escapeHtml(String(resetUrl || ''));
  const safeMinutes = Number.isFinite(Number(resolvedMinutes)) ? Number(resolvedMinutes) : 60;

  const subject = 'Reset your SpaceOne password';
  const text = [
    'SpaceOne — Password Reset Request',
    '',
    `Hi ${sanitizeHeaderValue(name || 'SpaceOne User')},`,
    '',
    'We received a request to reset your SpaceOne password. Open the link below to set a new password:',
    '',
    String(resetUrl || ''),
    '',
    `This link expires in ${safeMinutes} minutes.`,
    '',
    'If you did not request a password reset, please ignore this email.'
  ].join('\n');

  const html = `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8" /><meta name="viewport" content="width=device-width, initial-scale=1.0" /></head>
<body style="margin:0;padding:24px;background-color:#f4f5fb;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#17152a;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:540px;margin:0 auto;background:#ffffff;border-radius:16px;border:1px solid #e6e5f2;overflow:hidden;">
    <tr>
      <td style="padding:24px 32px;background:#6338e8;color:#ffffff;">
        <strong style="font-size:18px;">SpaceOne — Password Reset</strong>
      </td>
    </tr>
    <tr>
      <td style="padding:28px 32px;">
        <p style="margin:0 0 14px 0;font-size:15px;">Hi <strong>${safeName}</strong>,</p>
        <p style="margin:0 0 20px 0;font-size:15px;line-height:1.6;color:#4a4768;">Click the button below to choose a new SpaceOne password. This link expires in <strong>${safeMinutes} minutes</strong>.</p>
        <p style="margin:0 0 22px 0;"><a href="${safeUrl}" style="display:inline-block;padding:12px 22px;background:#6338e8;color:#ffffff;text-decoration:none;border-radius:8px;font-weight:600;font-size:14px;">Reset Password</a></p>
        <p style="margin:0;font-size:13px;color:#787496;">If you did not request a password reset, you can safely ignore this email.</p>
      </td>
    </tr>
  </table>
</body>
</html>`;

  return { subject, text, html };
};

/**
 * Sends a 6-digit verification OTP email via Nodemailer SMTP.
 */
const sendVerificationOtpEmail = async ({
  to,
  name = 'SpaceOne User',
  otp,
  expiresInMinutes,
  expiresMinutes,
  rawEnv = process.env
}) => {
  const cleanRecipient = sanitizeHeaderValue(to).toLowerCase();
  if (!cleanRecipient || !SIMPLE_EMAIL_REGEX.test(cleanRecipient)) {
    throw createEmailError('A valid recipient email address is required', 400, 'INVALID_RECIPIENT');
  }

  const { subject, text, html } = buildVerificationOtpEmail({
    name,
    otp,
    expiresInMinutes: expiresInMinutes ?? expiresMinutes ?? 5
  });
  const { transporter, config } = resolveTransporter({ rawEnv });

  try {
    const info = await transporter.sendMail({
      from: config.formattedFrom,
      to: cleanRecipient,
      subject,
      text,
      html
    });
    return {
      sent: true,
      messageId: info?.messageId || null
    };
  } catch (err) {
    const safeReason = sanitizeErrorReason(err.message, [config.pass, config.user, otp]);
    if (process.env.NODE_ENV !== 'test') {
      console.error(`[SpaceOne Email] Failed to send verification email: ${safeReason}`);
    }
    throw createEmailError(
      'Failed to send verification email through SMTP provider',
      502,
      'EMAIL_DELIVERY_FAILED'
    );
  }
};

/**
 * Sends a password-reset email via Nodemailer SMTP.
 */
const sendPasswordResetEmail = async ({
  to,
  name = 'SpaceOne User',
  resetToken,
  token,
  expiresInMinutes,
  expiresMinutes,
  rawEnv = process.env
}) => {
  const cleanRecipient = sanitizeHeaderValue(to).toLowerCase();
  const actualToken = resetToken || token;
  if (!cleanRecipient || !SIMPLE_EMAIL_REGEX.test(cleanRecipient) || !actualToken) {
    throw createEmailError('Valid recipient and reset token are required', 400, 'INVALID_RESET_EMAIL');
  }

  const frontendBase = (rawEnv.FRONTEND_URL || rawEnv.CLIENT_URL || 'http://localhost:5173')
    .split(',')[0]
    .trim()
    .replace(/\/+$/, '');
  const resetUrl = `${frontendBase}/reset-password?token=${encodeURIComponent(actualToken)}`;

  const { subject, text, html } = buildPasswordResetEmail({
    name,
    resetUrl,
    expiresInMinutes: expiresInMinutes ?? expiresMinutes ?? 60
  });
  const { transporter, config } = resolveTransporter({ rawEnv });

  try {
    const info = await transporter.sendMail({
      from: config.formattedFrom,
      to: cleanRecipient,
      subject,
      text,
      html
    });
    return {
      sent: true,
      messageId: info?.messageId || null
    };
  } catch (err) {
    const safeReason = sanitizeErrorReason(err.message, [config.pass, config.user, actualToken]);
    if (process.env.NODE_ENV !== 'test') {
      console.error(`[SpaceOne Email] Failed to send password reset email: ${safeReason}`);
    }
    throw createEmailError(
      'Failed to send password reset email through SMTP provider',
      502,
      'EMAIL_DELIVERY_FAILED'
    );
  }
};

module.exports = {
  escapeHtml,
  sanitizeErrorReason,
  getSmtpConfig,
  isSmtpConfigured,
  hasCustomTransporter,
  setMailTransport,
  resetMailTransport,
  setEmailTransporter: setMailTransport,
  resetEmailTransporter: resetMailTransport,
  setCustomTransporter: setMailTransport,
  resetCustomTransporter: resetMailTransport,
  verifySmtpConnection,
  buildVerificationOtpEmail,
  buildPasswordResetEmail,
  sendVerificationOtpEmail,
  sendPasswordResetEmail
};
