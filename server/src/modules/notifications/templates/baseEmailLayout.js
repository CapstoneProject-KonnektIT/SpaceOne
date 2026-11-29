/**
 * SpaceOne — Shared Email Layout System
 *
 * Table-based, email-client-compatible HTML + inline CSS layout engineered
 * for Gmail desktop/mobile, Apple Mail, and Outlook without external stylesheets,
 * JavaScript, or external image dependencies.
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
 * Renders the shared dark-navy SpaceOne transactional email shell.
 */
const renderBaseEmailLayout = ({
  brandName = DEFAULT_BRAND_NAME,
  tagline = DEFAULT_BRAND_TAGLINE,
  eyebrow = 'Security Notification',
  heading = '',
  preheader = '',
  bodyHtml = '',
  footerNote = 'This is an automated security notification. Please do not reply to this message.'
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
  <meta name="color-scheme" content="dark light" />
  <meta name="supported-color-schemes" content="dark light" />
  <title>${safeHeading || safeBrand}</title>
</head>
<body style="margin:0;padding:0;background-color:#060913;color:#F8FAFC;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;-webkit-font-smoothing:antialiased;">
  <!-- Hidden preview preheader -->
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all;font-size:1px;line-height:1px;color:#060913;">
    ${safePreheader}
  </div>

  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="width:100%;background-color:#060913;margin:0;padding:32px 12px;">
    <tr>
      <td align="center" style="padding:0;">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:560px;width:100%;background-color:#0D1324;border-radius:16px;border:1px solid #1E2942;overflow:hidden;">
          <!-- Top electric blue-to-purple accent bar -->
          <tr>
            <td style="height:4px;line-height:4px;font-size:4px;background-color:#4F46E5;background-image:linear-gradient(90deg,#2563EB 0%,#7C3AED 100%);">&nbsp;</td>
          </tr>

          <!-- Text-based SpaceOne Brand Header (zero external image dependency) -->
          <tr>
            <td style="padding:28px 32px 22px 32px;background-color:#0B1020;background-image:linear-gradient(135deg,#0B1124 0%,#141534 100%);border-bottom:1px solid #1E2942;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                <tr>
                  <td align="left" valign="middle">
                    <table role="presentation" cellspacing="0" cellpadding="0" border="0">
                      <tr>
                        <td style="padding-right:10px;" valign="middle">
                          <span style="display:inline-block;width:30px;height:30px;line-height:30px;text-align:center;border-radius:8px;background-color:#3B82F6;background-image:linear-gradient(135deg,#3B82F6 0%,#7C3AED 100%);color:#FFFFFF;font-size:15px;font-weight:800;letter-spacing:0.02em;">S1</span>
                        </td>
                        <td valign="middle">
                          <div style="font-size:20px;line-height:1.15;font-weight:800;letter-spacing:-0.01em;color:#FFFFFF;">${safeBrand}</div>
                          <div style="font-size:11px;line-height:1.3;font-weight:600;letter-spacing:0.16em;text-transform:uppercase;color:#93C5FD;margin-top:2px;">${safeTagline}</div>
                        </td>
                      </tr>
                    </table>
                  </td>
                  ${
                    safeEyebrow
                      ? `<td align="right" valign="middle">
                    <span style="display:inline-block;padding:5px 11px;border-radius:999px;background-color:#17203A;border:1px solid #2D3D66;color:#C4B5FD;font-size:11px;font-weight:600;letter-spacing:0.04em;text-transform:uppercase;">${safeEyebrow}</span>
                  </td>`
                      : ''
                  }
                </tr>
              </table>
            </td>
          </tr>

          <!-- Main Content -->
          <tr>
            <td style="padding:32px 32px 28px 32px;background-color:#0D1324;">
              ${
                safeHeading
                  ? `<h1 style="margin:0 0 18px 0;font-size:24px;line-height:1.3;font-weight:700;letter-spacing:-0.015em;color:#FFFFFF;">${safeHeading}</h1>`
                  : ''
              }
              ${bodyHtml}
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="padding:20px 32px 24px 32px;background-color:#090E1B;border-top:1px solid #1B253E;text-align:center;">
              <div style="font-size:13px;font-weight:700;color:#E2E8F0;letter-spacing:0.02em;margin-bottom:6px;">
                ${safeBrand} &mdash; ${safeTagline}
              </div>
              <div style="font-size:12px;line-height:1.5;color:#94A3B8;margin-bottom:8px;">
                ${safeFooterNote}
              </div>
              <div style="font-size:11px;line-height:1.4;color:#64748B;">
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
