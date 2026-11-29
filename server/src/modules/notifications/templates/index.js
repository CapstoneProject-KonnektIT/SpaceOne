const baseEmailLayout = require('./baseEmailLayout');
const { buildEmailVerificationTemplate } = require('./emailVerificationTemplate');
const {
  buildPasswordResetTemplate,
  buildPasswordChangedTemplate,
  buildInstitutionInvitationTemplate,
  buildAssignmentPublishedTemplate
} = require('./transactionalTemplates');

module.exports = {
  ...baseEmailLayout,
  buildEmailVerificationTemplate,
  buildPasswordResetTemplate,
  buildPasswordChangedTemplate,
  buildInstitutionInvitationTemplate,
  buildAssignmentPublishedTemplate
};
