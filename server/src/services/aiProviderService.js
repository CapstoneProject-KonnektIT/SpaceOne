/**
 * Backward-Compatible AI Provider Facade
 *
 * Delegates directly to the centralized Gemini provider inside modules/ai
 * so existing callers (such as Recruitment or Admin Settings) share one provider boundary.
 */
module.exports = require('../modules/ai/providers/geminiProvider');
