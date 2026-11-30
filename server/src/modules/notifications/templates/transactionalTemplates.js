/**
 * SpaceOne — Additional Reusable Transactional Email Templates
 *
 * Shares the same clean white-canvas SpaceOne transactional email design system
 * so password resets, security alerts, institution invitations, and assignment
 * notices stay visually consistent across the entire platform.
 */

const {
  DEFAULT_BRAND_NAME,
  DEFAULT_BRAND_TAGLINE,
  escapeHtml,
  sanitizeText,
  extractFirstName,
  renderBaseEmailLayout
} = require('./baseEmailLayout');

const buildPasswordResetTemplate = ({
  userName,
  name,
  resetUrl,
  expiryMinutes,
  expiresInMinutes,
  expiresMinutes,
  brandName = DEFAULT_BRAND_NAME
}) => {
  const resolvedBrand = sanitizeText(brandName || DEFAULT_BRAND_NAME) || DEFAULT_BRAND_NAME;
  const firstName = extractFirstName(userName || name || '');
  const safeFirstName = escapeHtml(firstName);
  const safeUrl = escapeHtml(String(resetUrl || '').trim());
  const parsedMinutes = Number(expiryMinutes ?? expiresInMinutes ?? expiresMinutes ?? 60);
  const safeMinutes = Number.isFinite(parsedMinutes) && parsedMinutes > 0 ? parsedMinutes : 60;
  const minuteUnit = safeMinutes === 1 ? 'minute' : 'minutes';
  const currentYear = new Date().getUTCFullYear();

  const subject = `Reset your ${resolvedBrand} password`;

  const bodyHtml = `
    <p style="margin:0 0 12px 0;font-size:15px;line-height:1.6;color:#202124;">
      Hi <strong style="color:#202124;">${safeFirstName}</strong>,
    </p>
    <p style="margin:0 0 22px 0;font-size:15px;line-height:1.65;color:#3C4043;">
      We received a request to reset the password for your ${escapeHtml(resolvedBrand)} account. Select the button below to choose a new password.
    </p>
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:0 0 22px 0;">
      <tr>
        <td align="center">
          <a href="${safeUrl}" style="display:inline-block;padding:12px 26px;background-color:#1A73E8;color:#FFFFFF;text-decoration:none;border-radius:8px;font-size:14px;font-weight:600;">
            Reset Password
          </a>
        </td>
      </tr>
    </table>
    <p style="margin:0 0 16px 0;font-size:13px;line-height:1.6;color:#5F6368;">
      This password reset link expires in <strong style="color:#202124;">${safeMinutes} ${minuteUnit}</strong>.
    </p>
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
      <tr>
        <td style="padding:14px 16px;background-color:#F8F9FA;border-left:3px solid #1A73E8;border-radius:6px;">
          <p style="margin:0;font-size:13px;line-height:1.6;color:#5F6368;">
            If you did not request a password reset, you can safely ignore this email. Your password will remain unchanged.
          </p>
        </td>
      </tr>
    </table>
  `;

  const html = renderBaseEmailLayout({
    brandName: resolvedBrand,
    tagline: DEFAULT_BRAND_TAGLINE,
    eyebrow: 'Password Reset',
    heading: 'Reset Your Password',
    preheader: `Reset your ${resolvedBrand} password within ${safeMinutes} ${minuteUnit}.`,
    bodyHtml
  });

  const text = [
    `${resolvedBrand} — ${DEFAULT_BRAND_TAGLINE}`,
    'Reset Your Password',
    '',
    `Hi ${firstName},`,
    '',
    `We received a request to reset your ${resolvedBrand} password. Open the link below to set a new password:`,
    '',
    String(resetUrl || '').trim(),
    '',
    `This link expires in ${safeMinutes} ${minuteUnit}.`,
    '',
    'If you did not request a password reset, you can safely ignore this email.',
    '',
    `© ${currentYear} ${resolvedBrand}. All rights reserved.`
  ].join('\n');

  return { subject, html, text };
};

const buildPasswordChangedTemplate = ({
  userName,
  name,
  changedAt = new Date(),
  brandName = DEFAULT_BRAND_NAME
}) => {
  const resolvedBrand = sanitizeText(brandName || DEFAULT_BRAND_NAME) || DEFAULT_BRAND_NAME;
  const firstName = extractFirstName(userName || name || '');
  const safeFirstName = escapeHtml(firstName);
  const formattedTime = new Date(changedAt).toUTCString();
  const currentYear = new Date().getUTCFullYear();

  const subject = `Your ${resolvedBrand} password was changed`;

  const bodyHtml = `
    <p style="margin:0 0 12px 0;font-size:15px;line-height:1.6;color:#202124;">
      Hi <strong style="color:#202124;">${safeFirstName}</strong>,
    </p>
    <p style="margin:0 0 18px 0;font-size:15px;line-height:1.65;color:#3C4043;">
      This is a confirmation that the password for your ${escapeHtml(resolvedBrand)} account was changed on <strong style="color:#202124;">${escapeHtml(formattedTime)}</strong>.
    </p>
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
      <tr>
        <td style="padding:14px 16px;background-color:#F8F9FA;border-left:3px solid #1A73E8;border-radius:6px;">
          <p style="margin:0;font-size:13px;line-height:1.6;color:#5F6368;">
            If you made this change, no further action is needed. If you did not authorize this change, reset your password immediately and review your active sessions.
          </p>
        </td>
      </tr>
    </table>
  `;

  const html = renderBaseEmailLayout({
    brandName: resolvedBrand,
    tagline: DEFAULT_BRAND_TAGLINE,
    eyebrow: 'Security Alert',
    heading: 'Password Changed',
    preheader: `Your ${resolvedBrand} account password was updated.`,
    bodyHtml
  });

  const text = [
    `${resolvedBrand} — ${DEFAULT_BRAND_TAGLINE}`,
    'Password Changed',
    '',
    `Hi ${firstName},`,
    '',
    `Your ${resolvedBrand} account password was changed on ${formattedTime}.`,
    'If you did not authorize this change, reset your password immediately and review your active sessions.',
    '',
    `© ${currentYear} ${resolvedBrand}. All rights reserved.`
  ].join('\n');

  return { subject, html, text };
};

const buildInstitutionInvitationTemplate = ({
  userName,
  name,
  institutionName = 'an institution',
  role = 'STUDENT',
  inviterName = '',
  inviteUrl = '',
  brandName = DEFAULT_BRAND_NAME
}) => {
  const resolvedBrand = sanitizeText(brandName || DEFAULT_BRAND_NAME) || DEFAULT_BRAND_NAME;
  const firstName = extractFirstName(userName || name || '');
  const safeFirstName = escapeHtml(firstName);
  const safeInst = escapeHtml(sanitizeText(institutionName));
  const safeRole = escapeHtml(sanitizeText(role));
  const safeInviter = inviterName ? escapeHtml(sanitizeText(inviterName)) : '';
  const safeUrl = inviteUrl ? escapeHtml(String(inviteUrl).trim()) : '';
  const currentYear = new Date().getUTCFullYear();

  const subject = `You're invited to join ${sanitizeText(institutionName)} on ${resolvedBrand}`;

  const bodyHtml = `
    <p style="margin:0 0 12px 0;font-size:15px;line-height:1.6;color:#202124;">
      Hi <strong style="color:#202124;">${safeFirstName}</strong>,
    </p>
    <p style="margin:0 0 20px 0;font-size:15px;line-height:1.65;color:#3C4043;">
      ${safeInviter ? `<strong style="color:#202124;">${safeInviter}</strong> has invited you` : 'You have been invited'} to join <strong style="color:#202124;">${safeInst}</strong> on ${escapeHtml(resolvedBrand)} with the role <strong style="color:#1A73E8;">${safeRole}</strong>.
    </p>
    ${
      safeUrl
        ? `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:0 0 20px 0;">
      <tr>
        <td align="center">
          <a href="${safeUrl}" style="display:inline-block;padding:12px 26px;background-color:#1A73E8;color:#FFFFFF;text-decoration:none;border-radius:8px;font-size:14px;font-weight:600;">
            Accept Invitation
          </a>
        </td>
      </tr>
    </table>`
        : ''
    }
    <p style="margin:0;font-size:13px;line-height:1.6;color:#5F6368;">
      If you were not expecting this invitation, you can safely ignore this email.
    </p>
  `;

  const html = renderBaseEmailLayout({
    brandName: resolvedBrand,
    tagline: DEFAULT_BRAND_TAGLINE,
    eyebrow: 'Institution Invitation',
    heading: `Join ${sanitizeText(institutionName)}`,
    preheader: `Invitation to join ${sanitizeText(institutionName)} as ${sanitizeText(role)}.`,
    bodyHtml,
    footerNote: 'Automated platform notification. Please do not reply to this email.'
  });

  const text = [
    `${resolvedBrand} — ${DEFAULT_BRAND_TAGLINE}`,
    `Institution Invitation: ${sanitizeText(institutionName)}`,
    '',
    `Hi ${firstName},`,
    '',
    `You have been invited to join ${sanitizeText(institutionName)} on ${resolvedBrand} as ${sanitizeText(role)}.`,
    ...(inviteUrl ? ['', `Open invitation: ${String(inviteUrl).trim()}`] : []),
    '',
    `© ${currentYear} ${resolvedBrand}. All rights reserved.`
  ].join('\n');

  return { subject, html, text };
};

const buildAssignmentPublishedTemplate = ({
  userName,
  name,
  assignmentTitle = 'New Assignment',
  courseTitle = 'Course',
  creatorName = 'Your Instructor',
  dueDate = '',
  actionUrl = '',
  brandName = DEFAULT_BRAND_NAME
}) => {
  const resolvedBrand = sanitizeText(brandName || DEFAULT_BRAND_NAME) || DEFAULT_BRAND_NAME;
  const firstName = extractFirstName(userName || name || '');
  const safeFirstName = escapeHtml(firstName);
  const safeTitle = escapeHtml(sanitizeText(assignmentTitle));
  const safeCourse = escapeHtml(sanitizeText(courseTitle));
  const safeCreator = escapeHtml(sanitizeText(creatorName));
  const safeDue = dueDate ? escapeHtml(sanitizeText(dueDate)) : 'See assignment page';
  const safeUrl = actionUrl ? escapeHtml(String(actionUrl).trim()) : '';
  const currentYear = new Date().getUTCFullYear();

  const subject = `New Assignment: ${sanitizeText(assignmentTitle)} — ${resolvedBrand}`;

  const bodyHtml = `
    <p style="margin:0 0 12px 0;font-size:15px;line-height:1.6;color:#202124;">
      Hi <strong style="color:#202124;">${safeFirstName}</strong>,
    </p>
    <p style="margin:0 0 18px 0;font-size:15px;line-height:1.65;color:#3C4043;">
      <strong style="color:#202124;">${safeCreator}</strong> published a new assignment in <strong style="color:#1A73E8;">${safeCourse}</strong>.
    </p>
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:0 0 22px 0;background-color:#F8F9FA;border:1px solid #E5E7EB;border-radius:10px;">
      <tr>
        <td style="padding:18px 20px;">
          <div style="font-size:16px;font-weight:700;color:#202124;margin-bottom:8px;">${safeTitle}</div>
          <div style="font-size:13px;color:#5F6368;margin-bottom:4px;">Course: <strong style="color:#202124;">${safeCourse}</strong></div>
          <div style="font-size:13px;color:#5F6368;">Due Date: <strong style="color:#202124;">${safeDue}</strong></div>
        </td>
      </tr>
    </table>
    ${
      safeUrl
        ? `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
      <tr>
        <td align="center">
          <a href="${safeUrl}" style="display:inline-block;padding:12px 26px;background-color:#1A73E8;color:#FFFFFF;text-decoration:none;border-radius:8px;font-size:14px;font-weight:600;">
            View Assignment
          </a>
        </td>
      </tr>
    </table>`
        : ''
    }
  `;

  const html = renderBaseEmailLayout({
    brandName: resolvedBrand,
    tagline: DEFAULT_BRAND_TAGLINE,
    eyebrow: 'New Assignment',
    heading: sanitizeText(assignmentTitle),
    preheader: `${sanitizeText(creatorName)} published "${sanitizeText(assignmentTitle)}" in ${sanitizeText(courseTitle)}.`,
    bodyHtml,
    footerNote: 'Automated learning notification. Please do not reply to this email.'
  });

  const text = [
    `${resolvedBrand} — ${DEFAULT_BRAND_TAGLINE}`,
    `New Assignment: ${sanitizeText(assignmentTitle)}`,
    '',
    `Hi ${firstName},`,
    '',
    `${sanitizeText(creatorName)} published "${sanitizeText(assignmentTitle)}" in ${sanitizeText(courseTitle)}.`,
    `Due Date: ${dueDate ? sanitizeText(dueDate) : 'See assignment page'}`,
    ...(actionUrl ? ['', `View assignment: ${String(actionUrl).trim()}`] : []),
    '',
    `© ${currentYear} ${resolvedBrand}. All rights reserved.`
  ].join('\n');

  return { subject, html, text };
};

module.exports = {
  buildPasswordResetTemplate,
  buildPasswordChangedTemplate,
  buildInstitutionInvitationTemplate,
  buildAssignmentPublishedTemplate
};
