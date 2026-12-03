/**
 * Recruitment AI Talent Facade
 *
 * Delegates directly to the centralized Recruiter Intelligence service in modules/ai
 * so all recruitment AI searches share one RBAC, consent, and Gemini boundary.
 */
module.exports = require('../../ai/services/recruiterAiService');
