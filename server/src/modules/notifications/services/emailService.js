/**
 * SpaceOne Notifications Email Facade
 *
 * Reuses the single configured Nodemailer SMTP transporter from
 * `server/src/modules/identity/services/emailService.js` — never creates a
 * duplicate SMTP transporter — and exposes template-driven transactional sends.
 */

const identityEmailService = require('../../identity/services/emailService');
const templates = require('../templates');

const sendTemplatedEmail = async ({ to, template, redactValues = [], rawEnv = process.env }) => {
  return identityEmailService.sendTemplateEmail({
    to,
    template,
    redactValues,
    rawEnv
  });
};

const sendVerificationOtpEmail = async ({
  to,
  userName,
  name,
  otp,
  expiryMinutes,
  expiresInMinutes,
  expiresMinutes,
  brandName,
  rawEnv = process.env
}) => {
  return identityEmailService.sendVerificationOtpEmail({
    to,
    userName: userName || name,
    name: userName || name,
    otp,
    expiryMinutes: expiryMinutes ?? expiresInMinutes ?? expiresMinutes ?? 5,
    brandName,
    rawEnv
  });
};

const sendPasswordChangedEmail = async ({ to, userName, name, changedAt, brandName, rawEnv = process.env }) => {
  const template = templates.buildPasswordChangedTemplate({
    userName: userName || name,
    changedAt,
    brandName
  });
  return sendTemplatedEmail({ to, template, rawEnv });
};

const sendInstitutionInvitationEmail = async ({
  to,
  userName,
  name,
  institutionName,
  role,
  inviterName,
  inviteUrl,
  brandName,
  rawEnv = process.env
}) => {
  const template = templates.buildInstitutionInvitationTemplate({
    userName: userName || name,
    institutionName,
    role,
    inviterName,
    inviteUrl,
    brandName
  });
  return sendTemplatedEmail({ to, template, rawEnv });
};

const sendAssignmentPublishedEmail = async ({
  to,
  userName,
  name,
  assignmentTitle,
  courseTitle,
  creatorName,
  dueDate,
  actionUrl,
  brandName,
  rawEnv = process.env
}) => {
  const template = templates.buildAssignmentPublishedTemplate({
    userName: userName || name,
    assignmentTitle,
    courseTitle,
    creatorName,
    dueDate,
    actionUrl,
    brandName
  });
  return sendTemplatedEmail({ to, template, rawEnv });
};

module.exports = {
  ...identityEmailService,
  templates,
  sendTemplatedEmail,
  sendVerificationOtpEmail,
  sendPasswordChangedEmail,
  sendInstitutionInvitationEmail,
  sendAssignmentPublishedEmail
};
