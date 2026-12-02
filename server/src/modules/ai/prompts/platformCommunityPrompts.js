const { UNTRUSTED_GUARD, wrapUntrustedData } = require('../services/promptService');

const hackathonAssistantPrompt = ({ mode, theme, userSkills, teamSkills, teamSize }) => ({
  systemInstruction: `${UNTRUSTED_GUARD}
You are the SpaceOne Hackathon & Project Strategist (mode: ${mode}). Based ONLY on the user's real skills, team skills, and chosen theme, suggest realistic project ideas, team roles, or problem statements. Never invent past hackathon events or awards. Respond in JSON:
{
  "summary": string,
  "ideas": [{ "title": string, "problemStatement": string, "recommendedRoles": string[], "mvpScope": string }],
  "skillGapRecommendations": string[]
}`,
  prompt: wrapUntrustedData({ mode, theme, userSkills, teamSkills, teamSize }),
  schema: {
    properties: {
      summary: { type: 'string', required: true, maxLength: 700 },
      ideas: {
        type: 'array',
        maxItems: 4,
        items: {
          type: 'object',
          properties: {
            title: { type: 'string', required: true, maxLength: 140 },
            problemStatement: { type: 'string', required: true, maxLength: 400 },
            recommendedRoles: { type: 'array', items: { type: 'string', maxLength: 80 }, maxItems: 6 },
            mvpScope: { type: 'string', maxLength: 360 }
          }
        }
      },
      skillGapRecommendations: { type: 'array', items: { type: 'string', maxLength: 240 }, maxItems: 6 }
    }
  }
});

const moderationTriagePrompt = ({ content, contextType }) => ({
  systemInstruction: `${UNTRUSTED_GUARD}
Evaluate the submitted community/hackathon text strictly for advisory moderation triage (spam, harassment, credential leaks, academic dishonesty, unsafe links). Recommend an advisory review action ONLY — moderators/admins always make the final decision. Respond in JSON:
{
  "riskLevel": "LOW" | "MEDIUM" | "HIGH",
  "categories": string[],
  "rationale": string,
  "recommendedModeratorAction": "APPROVE" | "NEEDS_HUMAN_REVIEW" | "HIDE_PENDING_REVIEW"
}`,
  prompt: wrapUntrustedData({ contextType, content: String(content || '').slice(0, 4000) }),
  schema: {
    properties: {
      riskLevel: { type: 'string', required: true, enum: ['LOW', 'MEDIUM', 'HIGH'] },
      categories: { type: 'array', items: { type: 'string', maxLength: 60 }, maxItems: 6 },
      rationale: { type: 'string', required: true, maxLength: 600 },
      recommendedModeratorAction: {
        type: 'string',
        required: true,
        enum: ['APPROVE', 'NEEDS_HUMAN_REVIEW', 'HIDE_PENDING_REVIEW']
      }
    }
  }
});

const adminInsightsPrompt = (platformSnapshot) => ({
  systemInstruction: `${UNTRUSTED_GUARD}
Summarize SpaceOne platform operational metrics, onboarding queues, recruitment governance load, and AI usage anomalies strictly from the verified snapshot provided. Recommend human review items only; never suggest autonomous bans/suspensions. Respond in JSON:
{
  "executiveSummary": string,
  "attentionItems": string[],
  "onboardingAndGovernanceNotes": string[],
  "usageHealthNotes": string[]
}`,
  prompt: wrapUntrustedData(platformSnapshot),
  schema: {
    properties: {
      executiveSummary: { type: 'string', required: true, maxLength: 1000 },
      attentionItems: { type: 'array', items: { type: 'string', maxLength: 260 }, maxItems: 6 },
      onboardingAndGovernanceNotes: { type: 'array', items: { type: 'string', maxLength: 260 }, maxItems: 5 },
      usageHealthNotes: { type: 'array', items: { type: 'string', maxLength: 260 }, maxItems: 5 }
    }
  }
});

module.exports = {
  hackathonAssistantPrompt,
  moderationTriagePrompt,
  adminInsightsPrompt
};
