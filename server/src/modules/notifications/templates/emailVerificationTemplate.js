/**
 * SpaceOne — Email Verification OTP Template
 *
 * Generates responsive dark-navy HTML + plain-text email content containing
 * the actual 6-digit OTP produced by the backend verification service.
 */

const {
  DEFAULT_BRAND_NAME,
  DEFAULT_BRAND_TAGLINE,
  escapeHtml,
  sanitizeText,
  extractFirstName,
  renderBaseEmailLayout
} = require('./baseEmailLayout');

const buildEmailVerificationTemplate = ({
  userName,
  name,
  otp,
  expiryMinutes,
  expiresInMinutes,
  expiresMinutes,
  brandName = DEFAULT_BRAND_NAME
}) => {
  const cleanOtp = String(otp || '').trim();
  if (!/^\d{6}$/.test(cleanOtp)) {
    const err = new Error('Invalid OTP format for verification email');
    err.statusCode = 500;
    err.code = 'INVALID_OTP_TEMPLATE';
    throw err;
  }

  const resolvedBrand = sanitizeText(brandName || DEFAULT_BRAND_NAME) || DEFAULT_BRAND_NAME;
  const resolvedRawName = sanitizeText(userName || name || '');
  const firstName = extractFirstName(resolvedRawName);
  const safeFirstName = escapeHtml(firstName);
  const safeFullName = resolvedRawName ? escapeHtml(resolvedRawName) : '';
  const safeOtp = escapeHtml(cleanOtp);

  const rawMinutes = expiryMinutes ?? expiresInMinutes ?? expiresMinutes ?? 5;
  const parsedMinutes = Number(rawMinutes);
  const safeMinutes = Number.isFinite(parsedMinutes) && parsedMinutes > 0 ? parsedMinutes : 5;
  const minuteUnit = safeMinutes === 1 ? 'minute' : 'minutes';
  const currentYear = new Date().getUTCFullYear();

  const subject = `Verify Your Email Address — ${resolvedBrand}`;

  const welcomeSentence =
    `Welcome to ${resolvedBrand}! We're excited to have you on board. To complete your registration and secure your account, please verify your email address using the verification code below.`;

  const securityNotice =
    "If you didn't request this verification code, you can safely ignore this email. Never share your verification code with anyone.";

  const accountLineHtml =
    safeFullName && safeFullName.toLowerCase() !== safeFirstName.toLowerCase()
      ? `<p style="margin:0 0 18px 0;font-size:13px;line-height:1.5;color:#94A3B8;">Account: <strong style="color:#E2E8F0;">${safeFullName}</strong></p>`
      : '';

  const bodyHtml = `
    <p style="margin:0 0 12px 0;font-size:15px;line-height:1.6;color:#F1F5F9;">
      Hi <strong style="color:#FFFFFF;">${safeFirstName}</strong>,
    </p>
    ${accountLineHtml}
    <p style="margin:0 0 24px 0;font-size:15px;line-height:1.65;color:#CBD5E1;">
      ${escapeHtml(welcomeSentence)}
    </p>

    <!-- Prominent Rounded OTP Container -->
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:0 0 22px 0;">
      <tr>
        <td align="center" style="padding:24px 18px;background-color:#070B17;border:1px solid #3B82F6;border-radius:14px;">
          <div style="font-size:11px;font-weight:700;letter-spacing:0.14em;text-transform:uppercase;color:#93C5FD;margin-bottom:12px;">
            Your 6-Digit Verification Code
          </div>
          <div style="display:inline-block;padding:12px 24px;background-color:#111B33;border:1px solid #4C1D95;border-radius:10px;">
            <span style="font-family:'SFMono-Regular',Consolas,'Liberation Mono',Menlo,Courier,monospace;font-size:34px;line-height:1.2;font-weight:800;letter-spacing:10px;padding-left:10px;color:#FFFFFF;display:inline-block;">${safeOtp}</span>
          </div>
          <div style="font-size:13px;line-height:1.5;color:#A5B4FC;margin-top:14px;">
            This code expires in <strong style="color:#FFFFFF;">${safeMinutes} ${minuteUnit}</strong> and can only be used once.
          </div>
        </td>
      </tr>
    </table>

    <!-- Security Notice Box -->
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:0;">
      <tr>
        <td style="padding:14px 16px;background-color:#11192E;border-left:3px solid #7C3AED;border-radius:8px;">
          <p style="margin:0;font-size:13px;line-height:1.6;color:#CBD5E1;">
            <strong style="color:#E2E8F0;">Security notice:</strong> ${escapeHtml(securityNotice)}
          </p>
        </td>
      </tr>
    </table>
  `;

  const html = renderBaseEmailLayout({
    brandName: resolvedBrand,
    tagline: DEFAULT_BRAND_TAGLINE,
    eyebrow: 'Email Verification',
    heading: 'Verify Your Email Address',
    preheader: `Your ${resolvedBrand} verification code expires in ${safeMinutes} ${minuteUnit}.`,
    bodyHtml,
    footerNote: 'Automated security notification. Please do not reply to this email.'
  });

  const text = [
    `${resolvedBrand} — ${DEFAULT_BRAND_TAGLINE}`,
    'Email Verification: Verify Your Email Address',
    '',
    `Hi ${firstName},`,
    ...(resolvedRawName && resolvedRawName.toLowerCase() !== firstName.toLowerCase()
      ? [`Account: ${resolvedRawName}`]
      : []),
    '',
    welcomeSentence,
    '',
    'Your 6-digit verification code:',
    `    ${cleanOtp}`,
    '',
    `This code expires in ${safeMinutes} ${minuteUnit} and can only be used once.`,
    '',
    `Security notice: ${securityNotice}`,
    '',
    `${resolvedBrand} — ${DEFAULT_BRAND_TAGLINE}`,
    'Automated security notification.',
    `© ${currentYear} ${resolvedBrand}. All rights reserved.`
  ].join('\n');

  return { subject, html, text };
};

module.exports = {
  buildEmailVerificationTemplate
};
