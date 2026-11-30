/**
 * SpaceOne — Email Verification OTP Template
 *
 * Generates clean white-canvas HTML + plain-text email content containing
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

  const subject = `Verify your ${resolvedBrand} email address`;

  const welcomeSentence =
    `Welcome to ${resolvedBrand}! Use the verification code below to verify your email address and secure your account.`;

  const securityNotice =
    'If you did not request this verification code, you can safely ignore this email. Never share your verification code with anyone.';

  const accountLineHtml =
    safeFullName && safeFullName.toLowerCase() !== safeFirstName.toLowerCase()
      ? `<p style="margin:0 0 16px 0;font-size:13px;line-height:1.5;color:#5F6368;">Account: <strong style="color:#202124;">${safeFullName}</strong></p>`
      : '';

  const bodyHtml = `
    <p style="margin:0 0 12px 0;font-size:15px;line-height:1.6;color:#202124;">
      Hi <strong style="color:#202124;">${safeFirstName}</strong>,
    </p>
    ${accountLineHtml}
    <p style="margin:0 0 24px 0;font-size:15px;line-height:1.65;color:#3C4043;">
      ${escapeHtml(welcomeSentence)}
    </p>

    <!-- Prominent Clean Rounded OTP Container -->
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:0 0 22px 0;">
      <tr>
        <td align="center" style="padding:24px 18px;background-color:#F8FAFF;border:1px solid #E0E7FF;border-radius:12px;">
          <div style="font-size:11px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;color:#4F46E5;margin-bottom:12px;">
            Verification Code
          </div>
          <div style="display:inline-block;padding:12px 24px;background-color:#FFFFFF;border:1px solid #C7D2FE;border-radius:10px;">
            <span style="font-family:'JetBrains Mono','SFMono-Regular',Consolas,'Liberation Mono',Menlo,Courier,monospace;font-size:34px;line-height:1.2;font-weight:700;letter-spacing:10px;padding-left:10px;color:#111827;display:inline-block;">${safeOtp}</span>
          </div>
          <div style="font-size:13px;line-height:1.5;color:#5F6368;margin-top:14px;">
            This code expires in <strong style="color:#202124;">${safeMinutes} ${minuteUnit}</strong> and can only be used once.
          </div>
        </td>
      </tr>
    </table>

    <!-- Subtle Security Note -->
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:0;">
      <tr>
        <td style="padding:14px 16px;background-color:#F8F9FA;border-left:3px solid #4F46E5;border-radius:6px;">
          <p style="margin:0;font-size:13px;line-height:1.6;color:#5F6368;">
            <strong style="color:#202124;">Security note:</strong> ${escapeHtml(securityNotice)}
          </p>
        </td>
      </tr>
    </table>
  `;

  const html = renderBaseEmailLayout({
    brandName: resolvedBrand,
    tagline: DEFAULT_BRAND_TAGLINE,
    eyebrow: 'Email Verification',
    heading: 'Verify your email',
    preheader: `Your ${resolvedBrand} verification code expires in ${safeMinutes} ${minuteUnit}.`,
    bodyHtml,
    footerNote: 'Automated security notification. Please do not reply to this email.'
  });

  const text = [
    `${resolvedBrand} — ${DEFAULT_BRAND_TAGLINE}`,
    'Email Verification: Verify your email',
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
    `Security note: ${securityNotice}`,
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
