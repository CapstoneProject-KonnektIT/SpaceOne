/**
 * SpaceOne Transactional Email Service (Nodemailer SMTP)
 *
 * Centralizes SMTP configuration validation, connection verification,
 * SpaceOne-branded HTML + plain-text email templates, and safe error handling
 * without ever exposing SMTP credentials or OTP values in logs or responses.
 */

const nodemailer = require('nodemailer');
const {
  renderBaseEmailLayout,
  buildEmailVerificationTemplate,
  buildPasswordResetTemplate,
  buildPasswordChangedTemplate,
  buildInstitutionInvitationTemplate,
  buildAssignmentPublishedTemplate
} = require('../../notifications/templates');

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
 * Delegates to the shared SpaceOne notification template system.
 */
const buildVerificationOtpEmail = ({
  userName,
  name = 'SpaceOne User',
  otp,
  expiryMinutes,
  expiresInMinutes,
  expiresMinutes,
  brandName = 'SpaceOne'
}) => {
  return buildEmailVerificationTemplate({
    userName: userName || name,
    otp,
    expiryMinutes: expiryMinutes ?? expiresInMinutes ?? expiresMinutes ?? 5,
    brandName
  });
};

/**
 * Builds SpaceOne password-reset email template using the shared dark-navy design system.
 */
const buildPasswordResetEmail = ({
  userName,
  name = 'SpaceOne User',
  resetUrl,
  expiryMinutes,
  expiresInMinutes,
  expiresMinutes,
  brandName = 'SpaceOne'
}) => {
  return buildPasswordResetTemplate({
    userName: userName || name,
    resetUrl,
    expiryMinutes: expiryMinutes ?? expiresInMinutes ?? expiresMinutes ?? 60,
    brandName
  });
};

/**
 * Generic template sender reusing the single configured Nodemailer SMTP transporter.
 */
const sendTemplateEmail = async ({
  to,
  template,
  redactValues = [],
  errorMessage = 'Failed to send email through SMTP provider',
  rawEnv = process.env
}) => {
  const cleanRecipient = sanitizeHeaderValue(to).toLowerCase();
  if (!cleanRecipient || !SIMPLE_EMAIL_REGEX.test(cleanRecipient)) {
    throw createEmailError('A valid recipient email address is required', 400, 'INVALID_RECIPIENT');
  }
  if (!template || !template.subject || (!template.html && !template.text)) {
    throw createEmailError('A valid email template with subject and body is required', 400, 'INVALID_EMAIL_TEMPLATE');
  }

  const { transporter, config } = resolveTransporter({ rawEnv });

  try {
    const info = await transporter.sendMail({
      from: config.formattedFrom,
      to: cleanRecipient,
      subject: sanitizeHeaderValue(template.subject),
      text: template.text || '',
      html: template.html || ''
    });
    return {
      sent: true,
      messageId: info?.messageId || null
    };
  } catch (err) {
    const safeReason = sanitizeErrorReason(err.message, [
      config.pass,
      config.user,
      ...(Array.isArray(redactValues) ? redactValues : [])
    ]);
    if (process.env.NODE_ENV !== 'test') {
      console.error(`[SpaceOne Email] Failed to send email: ${safeReason}`);
    }
    throw createEmailError(errorMessage, 502, 'EMAIL_DELIVERY_FAILED');
  }
};

/**
 * Sends a 6-digit verification OTP email via Nodemailer SMTP.
 */
const sendVerificationOtpEmail = async ({
  to,
  userName,
  name = 'SpaceOne User',
  otp,
  expiryMinutes,
  expiresInMinutes,
  expiresMinutes,
  brandName = 'SpaceOne',
  rawEnv = process.env
}) => {
  const cleanRecipient = sanitizeHeaderValue(to).toLowerCase();
  if (!cleanRecipient || !SIMPLE_EMAIL_REGEX.test(cleanRecipient)) {
    throw createEmailError('A valid recipient email address is required', 400, 'INVALID_RECIPIENT');
  }

  const template = buildVerificationOtpEmail({
    userName: userName || name,
    otp,
    expiryMinutes: expiryMinutes ?? expiresInMinutes ?? expiresMinutes ?? 5,
    brandName
  });

  return sendTemplateEmail({
    to: cleanRecipient,
    template,
    redactValues: [otp],
    errorMessage: 'Failed to send verification email through SMTP provider',
    rawEnv
  });
};

/**
 * Sends a password-reset email via Nodemailer SMTP.
 */
const sendPasswordResetEmail = async ({
  to,
  userName,
  name = 'SpaceOne User',
  resetToken,
  token,
  expiryMinutes,
  expiresInMinutes,
  expiresMinutes,
  brandName = 'SpaceOne',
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

  const template = buildPasswordResetEmail({
    userName: userName || name,
    resetUrl,
    expiryMinutes: expiryMinutes ?? expiresInMinutes ?? expiresMinutes ?? 60,
    brandName
  });

  return sendTemplateEmail({
    to: cleanRecipient,
    template,
    redactValues: [actualToken],
    errorMessage: 'Failed to send password reset email through SMTP provider',
    rawEnv
  });
};

/**
 * Sends a secure account activation / password-setup invitation email without exposing passwords.
 */
const sendAccountSetupEmail = async ({
  to,
  userName,
  name = 'SpaceOne User',
  setupToken,
  organizationName = '',
  roleLabel = 'Account',
  expiryMinutes = 72 * 60,
  brandName = 'SpaceOne',
  rawEnv = process.env
}) => {
  const cleanRecipient = sanitizeHeaderValue(to).toLowerCase();
  if (!cleanRecipient || !SIMPLE_EMAIL_REGEX.test(cleanRecipient) || !setupToken) {
    throw createEmailError('Valid recipient and setup token are required', 400, 'INVALID_SETUP_EMAIL');
  }

  const frontendBase = (rawEnv.FRONTEND_URL || rawEnv.CLIENT_URL || 'http://localhost:5173')
    .split(',')[0]
    .trim()
    .replace(/\/+$/, '');
  const setupUrl = `${frontendBase}/setup-account?token=${encodeURIComponent(setupToken)}`;

  const displayName = userName || name;
  const orgPhrase = organizationName ? ` for ${organizationName}` : '';
  const template = buildPasswordResetTemplate({
    userName: `${displayName} (${roleLabel}${orgPhrase})`,
    resetUrl: setupUrl,
    expiryMinutes,
    brandName
  });
  template.subject = `Set up your ${brandName} account${orgPhrase}`;

  return sendTemplateEmail({
    to: cleanRecipient,
    template,
    redactValues: [setupToken],
    errorMessage: 'Failed to send account setup email through SMTP provider',
    rawEnv
  });
};

/**
 * Sends a 6-digit verification OTP to verify official employer domain email ownership.
 */
const sendEmployerEmailOtp = async ({
  to,
  companyName = 'your company',
  otp,
  expiryMinutes = 10,
  brandName = 'SpaceOne',
  rawEnv = process.env
}) => {
  const cleanRecipient = sanitizeHeaderValue(to).toLowerCase();
  const cleanOtp = sanitizeHeaderValue(otp);
  if (!cleanRecipient || !SIMPLE_EMAIL_REGEX.test(cleanRecipient) || !cleanOtp) {
    throw createEmailError('Valid employer email and OTP are required', 400, 'INVALID_OTP_EMAIL');
  }

  const template = buildVerificationOtpEmail({
    userName: `${companyName} Onboarding`,
    otp: cleanOtp,
    expiryMinutes,
    brandName
  });
  template.subject = `Verify official company email for ${companyName} on ${brandName}`;

  return sendTemplateEmail({
    to: cleanRecipient,
    template,
    redactValues: [cleanOtp],
    errorMessage: 'Failed to send employer verification email through SMTP provider',
    rawEnv
  });
};

/**
 * Sends a single-use team invitation email to join a verified employer organization.
 */
const sendEmployerTeamInviteEmail = async ({
  to,
  companyName = 'Employer Organization',
  roleLabel = 'Employer Recruiter',
  inviteToken,
  expiryHours = 72,
  brandName = 'SpaceOne',
  rawEnv = process.env
}) => {
  const cleanRecipient = sanitizeHeaderValue(to).toLowerCase();
  if (!cleanRecipient || !SIMPLE_EMAIL_REGEX.test(cleanRecipient) || !inviteToken) {
    throw createEmailError('Valid recipient and invitation token are required', 400, 'INVALID_INVITE_EMAIL');
  }

  const frontendBase = (rawEnv.FRONTEND_URL || rawEnv.CLIENT_URL || 'http://localhost:5173')
    .split(',')[0]
    .trim()
    .replace(/\/+$/, '');
  const acceptUrl = `${frontendBase}/employer/invitations/accept?token=${encodeURIComponent(inviteToken)}`;

  const template = buildPasswordResetTemplate({
    userName: `${roleLabel} — ${companyName}`,
    resetUrl: acceptUrl,
    expiryMinutes: expiryHours * 60,
    brandName
  });
  template.subject = `You are invited to join ${companyName} on ${brandName}`;

  return sendTemplateEmail({
    to: cleanRecipient,
    template,
    redactValues: [inviteToken],
    errorMessage: 'Failed to send employer invitation email through SMTP provider',
    rawEnv
  });
};

/**
 * Sends a 6-digit verification OTP to verify official institution email ownership.
 */
const sendInstitutionEmailOtp = async ({
  to,
  organizationName = 'Your Institution',
  otp,
  expiryMinutes = 10,
  brandName = 'SpaceOne',
  rawEnv = process.env
}) => {
  const cleanRecipient = sanitizeHeaderValue(to).toLowerCase();
  const cleanOtp = sanitizeHeaderValue(otp);
  if (!cleanRecipient || !SIMPLE_EMAIL_REGEX.test(cleanRecipient) || !cleanOtp) {
    throw createEmailError('Valid institution email and OTP are required', 400, 'INVALID_OTP_EMAIL');
  }

  const template = buildVerificationOtpEmail({
    userName: `${organizationName} Onboarding`,
    otp: cleanOtp,
    expiryMinutes,
    brandName
  });
  template.subject = `Verify official email for ${sanitizeHeaderValue(organizationName)} on ${brandName}`;

  return sendTemplateEmail({
    to: cleanRecipient,
    template,
    redactValues: [cleanOtp],
    errorMessage: 'Failed to send institution verification email through SMTP provider',
    rawEnv
  });
};

/**
 * Notifies an organization onboarding applicant when platform admins request additional information.
 */
const sendOrganizationAdditionalInfoRequestEmail = async ({
  to,
  organizationName = 'Your Organization',
  requestNote = '',
  applicationId = '',
  brandName = 'SpaceOne',
  rawEnv = process.env
}) => {
  const cleanRecipient = sanitizeHeaderValue(to).toLowerCase();
  if (!cleanRecipient || !SIMPLE_EMAIL_REGEX.test(cleanRecipient)) {
    throw createEmailError('Valid recipient email is required', 400, 'INVALID_RECIPIENT_EMAIL');
  }

  const frontendBase = (rawEnv.FRONTEND_URL || rawEnv.CLIENT_URL || 'http://localhost:5173')
    .split(',')[0]
    .trim()
    .replace(/\/+$/, '');
  const statusUrl = `${frontendBase}/organizations/apply`;
  const safeOrg = escapeHtml(sanitizeHeaderValue(organizationName));
  const safeNote = escapeHtml(String(requestNote || '').trim());
  const safeAppId = escapeHtml(String(applicationId || '').trim());
  const subject = `Action required: additional details requested for ${sanitizeHeaderValue(organizationName)}`;

  const bodyHtml = `
    <p style="margin:0 0 12px 0;font-size:15px;line-height:1.6;color:#202124;">
      Hello <strong style="color:#202124;">${safeOrg}</strong> team,
    </p>
    <p style="margin:0 0 16px 0;font-size:15px;line-height:1.65;color:#3C4043;">
      Our platform governance team reviewed your onboarding application${safeAppId ? ` (ID: <code>${safeAppId}</code>)` : ''} and requested additional details before approval:
    </p>
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:0 0 20px 0;">
      <tr>
        <td style="padding:14px 16px;background-color:#F8F9FA;border-left:3px solid #1A73E8;border-radius:6px;">
          <p style="margin:0;font-size:14px;line-height:1.6;color:#202124;">${safeNote}</p>
        </td>
      </tr>
    </table>
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:0 0 20px 0;">
      <tr>
        <td align="center">
          <a href="${escapeHtml(statusUrl)}" style="display:inline-block;padding:12px 26px;background-color:#1A73E8;color:#FFFFFF;text-decoration:none;border-radius:8px;font-size:14px;font-weight:600;">
            Check Status &amp; Respond
          </a>
        </td>
      </tr>
    </table>
  `;

  const html = renderBaseEmailLayout({
    brandName,
    eyebrow: 'Onboarding Review',
    heading: 'Additional Information Requested',
    preheader: `Additional information is requested for ${organizationName}.`,
    bodyHtml
  });

  const text = [
    `${brandName} — Additional Information Requested`,
    '',
    `Application for ${organizationName}${applicationId ? ` (${applicationId})` : ''}:`,
    String(requestNote || '').trim(),
    '',
    `Submit your response at: ${statusUrl}`
  ].join('\n');

  return sendTemplateEmail({
    to: cleanRecipient,
    template: { subject, html, text },
    errorMessage: 'Failed to send additional information request email through SMTP provider',
    rawEnv
  });
};

/**
 * Sends a branded institution membership invitation email using the shared invitation template.
 */
const sendInstitutionInvitationEmail = async ({
  to,
  userName = 'SpaceOne Member',
  institutionName = 'an institution',
  roleLabel = 'Student',
  inviterName = '',
  expiresAt = null,
  brandName = 'SpaceOne',
  rawEnv = process.env
}) => {
  const cleanRecipient = sanitizeHeaderValue(to).toLowerCase();
  if (!cleanRecipient || !SIMPLE_EMAIL_REGEX.test(cleanRecipient)) {
    throw createEmailError('Valid recipient email is required', 400, 'INVALID_INVITE_EMAIL');
  }

  const frontendBase = (rawEnv.FRONTEND_URL || rawEnv.CLIENT_URL || 'http://localhost:5173')
    .split(',')[0]
    .trim()
    .replace(/\/+$/, '');
  const inviteUrl = `${frontendBase}/profile?tab=institutions`;

  const template = buildInstitutionInvitationTemplate({
    userName,
    institutionName,
    role: roleLabel,
    inviterName,
    inviteUrl,
    brandName
  });

  if (expiresAt) {
    const expiryStr = new Date(expiresAt).toUTCString();
    template.text += `\n\nThis invitation expires on ${expiryStr}.`;
  }

  return sendTemplateEmail({
    to: cleanRecipient,
    template,
    errorMessage: 'Failed to send institution invitation email through SMTP provider',
    rawEnv
  });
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
  buildPasswordChangedTemplate,
  buildInstitutionInvitationTemplate,
  buildAssignmentPublishedTemplate,
  sendTemplateEmail,
  sendVerificationOtpEmail,
  sendPasswordResetEmail,
  sendAccountSetupEmail,
  sendEmployerEmailOtp,
  sendEmployerTeamInviteEmail,
  sendInstitutionEmailOtp,
  sendOrganizationAdditionalInfoRequestEmail,
  sendInstitutionInvitationEmail
};
