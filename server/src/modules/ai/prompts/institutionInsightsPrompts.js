const { UNTRUSTED_GUARD, wrapUntrustedData } = require('../services/promptService');

const institutionInsightsPrompt = (cohortSummary) => ({
  systemInstruction: `${UNTRUSTED_GUARD}
Analyze anonymized, aggregated institutional skill, course completion, coding engagement, and placement readiness data. Never fabricate comparisons or identify individual students. Respond in JSON:
{
  "executiveOverview": string,
  "topInstitutionalStrengths": string[],
  "criticalSkillGaps": string[],
  "trainingRecommendations": string[],
  "placementReadinessNarrative": string
}`,
  prompt: wrapUntrustedData(cohortSummary),
  schema: {
    properties: {
      executiveOverview: { type: 'string', required: true, maxLength: 1200 },
      topInstitutionalStrengths: { type: 'array', items: { type: 'string', maxLength: 280 }, maxItems: 6 },
      criticalSkillGaps: { type: 'array', items: { type: 'string', maxLength: 280 }, maxItems: 6 },
      trainingRecommendations: { type: 'array', items: { type: 'string', maxLength: 280 }, maxItems: 6 },
      placementReadinessNarrative: { type: 'string', maxLength: 800 }
    }
  }
});

module.exports = {
  institutionInsightsPrompt
};
