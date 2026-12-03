/**
 * SpaceOne — Shared Email Layout System
 *
 * Clean, minimalist white-canvas SaaS transactional email shell engineered
 * with table-based layout and inline CSS for Gmail desktop/mobile, Apple Mail,
 * and Outlook without external stylesheets, JavaScript, or external image dependencies.
 */

const DEFAULT_BRAND_NAME = 'SpaceOne';
const DEFAULT_BRAND_TAGLINE = 'All In One';

const escapeHtml = (value = '') =>
  String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const sanitizeText = (value = '') => String(value).replace(/[\r\n]+/g, ' ').trim();

const extractFirstName = (fullName = '') => {
  const clean = sanitizeText(fullName);
  if (!clean) return 'there';
  const firstToken = clean.split(/\s+/)[0];
  return firstToken || 'there';
};

/**
 * Renders the shared clean white-canvas SpaceOne transactional email shell.
 */
const renderBaseEmailLayout = ({
  brandName = DEFAULT_BRAND_NAME,
  tagline = DEFAULT_BRAND_TAGLINE,
  eyebrow = 'Security Notification',
  heading = '',
  preheader = '',
  bodyHtml = '',
  footerNote = 'This is an automated security notification. Please do not reply to this email.'
}) => {
  const safeBrand = escapeHtml(sanitizeText(brandName || DEFAULT_BRAND_NAME));
  const safeTagline = escapeHtml(sanitizeText(tagline || DEFAULT_BRAND_TAGLINE));
  const safeEyebrow = escapeHtml(sanitizeText(eyebrow || ''));
  const safeHeading = escapeHtml(sanitizeText(heading || ''));
  const safePreheader = escapeHtml(sanitizeText(preheader || heading || safeBrand));
  const safeFooterNote = escapeHtml(sanitizeText(footerNote));
  const currentYear = new Date().getUTCFullYear();

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="color-scheme" content="light" />
  <meta name="supported-color-schemes" content="light" />
  <title>${safeHeading || safeBrand}</title>
</head>
<body style="margin:0;padding:0;background-color:#F8F9FA;color:#202124;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;-webkit-font-smoothing:antialiased;">
  <!-- Hidden preview preheader -->
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all;font-size:1px;line-height:1px;color:#F8F9FA;">
    ${safePreheader}
  </div>

  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="width:100%;background-color:#F8F9FA;margin:0;padding:36px 12px;">
    <tr>
      <td align="center" style="padding:0;">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:560px;width:100%;background-color:#FFFFFF;border-radius:16px;border:1px solid #E5E7EB;overflow:hidden;">
          <!-- Restrained Stitch Indigo hairline accent -->
          <tr>
            <td style="height:3px;line-height:3px;font-size:3px;background-color:#4F46E5;background-image:linear-gradient(90deg,#3525CD 0%,#4F46E5 100%);">&nbsp;</td>
          </tr>

          <!-- Clean Text-based SpaceOne Brand Header (zero external image dependency) -->
          <tr>
            <td style="padding:24px 32px 20px 32px;background-color:#FFFFFF;border-bottom:1px solid #F1F3F4;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                <tr>
                  <td align="left" valign="middle">
                    <table role="presentation" cellspacing="0" cellpadding="0" border="0">
                      <tr>
                        <td style="padding-right:10px;" valign="middle">
                          <span style="display:inline-block;width:30px;height:30px;line-height:30px;text-align:center;border-radius:8px;background-color:#4F46E5;background-image:linear-gradient(135deg,#3525CD 0%,#4F46E5 100%);color:#FFFFFF;font-size:14px;font-weight:700;letter-spacing:0.02em;">S1</span>
                        </td>
                        <td valign="middle">
                          <div style="font-size:18px;line-height:1.15;font-weight:700;letter-spacing:-0.02em;color:#202124;">${safeBrand}</div>
                          <div style="font-size:10px;line-height:1.3;font-weight:600;letter-spacing:0.14em;text-transform:uppercase;color:#5F6368;margin-top:2px;">${safeTagline}</div>
                        </td>
                      </tr>
                    </table>
                  </td>
                  ${
                    safeEyebrow
                      ? `<td align="right" valign="middle">
                    <span style="display:inline-block;padding:4px 10px;border-radius:999px;background-color:#F1F3F4;border:1px solid #E0E3E7;color:#3C4043;font-size:11px;font-weight:600;letter-spacing:0.03em;">${safeEyebrow}</span>
                  </td>`
                      : ''
                  }
                </tr>
              </table>
            </td>
          </tr>

          <!-- Main Content -->
          <tr>
            <td style="padding:32px 32px 28px 32px;background-color:#FFFFFF;">
              ${
                safeHeading
                  ? `<h1 style="margin:0 0 16px 0;font-size:22px;line-height:1.3;font-weight:700;letter-spacing:-0.02em;color:#202124;">${safeHeading}</h1>`
                  : ''
              }
              ${bodyHtml}
            </td>
          </tr>

          <!-- Clean Minimal Footer -->
          <tr>
            <td style="padding:20px 32px 24px 32px;background-color:#F8F9FA;border-top:1px solid #ECEFF1;text-align:center;">
              <div style="font-size:12px;font-weight:600;color:#3C4043;letter-spacing:0.01em;margin-bottom:6px;">
                ${safeBrand} &mdash; ${safeTagline}
              </div>
              <div style="font-size:12px;line-height:1.5;color:#5F6368;margin-bottom:6px;">
                ${safeFooterNote}
              </div>
              <div style="font-size:11px;line-height:1.4;color:#80868B;">
                &copy; ${currentYear} ${safeBrand}. All rights reserved.
              </div>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
};

module.exports = {
  DEFAULT_BRAND_NAME,
  DEFAULT_BRAND_TAGLINE,
  escapeHtml,
  sanitizeText,
  extractFirstName,
  renderBaseEmailLayout
};
