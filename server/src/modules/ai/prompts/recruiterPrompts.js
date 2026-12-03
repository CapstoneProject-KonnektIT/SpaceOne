const { UNTRUSTED_GUARD, wrapUntrustedData } = require('../services/promptService');

const parseRecruiterQueryPrompt = ({ prompt, previousCriteria = null }) => ({
  systemInstruction: `${UNTRUSTED_GUARD}
Convert recruiter talent search requirements into structured JSON criteria only. If previousCriteria is provided, refine/merge the criteria according to the follow-up prompt. NEVER infer skills or fitness from names, photos, age, gender, religion, or protected traits. Output JSON:
{
  "skills": string[],
  "minProjects": integer,
  "graduationYear": integer|null,
  "minExperienceYears": number,
  "minCodingSolved": integer,
  "hasAchievements": boolean,
  "finalYearHint": boolean,
  "educationKeywords": string[]
}`,
  prompt: wrapUntrustedData({ prompt, previousCriteria }),
  schema: {
    properties: {
      skills: { type: 'array', items: { type: 'string', maxLength: 60 }, maxItems: 15 },
      minProjects: { type: 'integer', min: 0, max: 10, default: 0 },
      graduationYear: { type: 'integer', min: 2000, max: 2040, default: null },
      minExperienceYears: { type: 'number', min: 0, max: 20, default: 0 },
      minCodingSolved: { type: 'integer', min: 0, max: 200, default: 0 },
      hasAchievements: { type: 'boolean', default: false },
      finalYearHint: { type: 'boolean', default: false },
      educationKeywords: { type: 'array', items: { type: 'string', maxLength: 60 }, maxItems: 5 }
    }
  }
});

const explainCandidatesPrompt = ({ query, candidates }) => ({
  systemInstruction: `${UNTRUSTED_GUARD}
Summarize fit concisely for each provided candidateId using ONLY the disclosed verified evidence below. Never invent attributes, schools, grades, or contact info. Respond in JSON:
{
  "explanations": { "<candidateId>": "<1-2 sentence grounded summary of strengths and missing requirements>" }
}`,
  prompt: wrapUntrustedData({ query, candidates }),
  schema: {
    properties: {
      explanations: { type: 'object', maxKeys: 12, maxValueLength: 500 }
    }
  }
});

const compareCandidatesPrompt = ({ criteriaSummary, candidateRows }) => ({
  systemInstruction: `${UNTRUSTED_GUARD}
Compare the authorized candidates objectively strictly on their disclosed verified evidence (skills, projects, coding activity, achievements). Do NOT make hiring decisions or infer protected attributes. Respond in JSON:
{
  "summary": string,
  "tradeOffs": string[],
  "candidateNotes": { "<candidateId>": "<concise strength & gap note>" }
}`,
  prompt: wrapUntrustedData({ criteriaSummary, candidateRows }),
  schema: {
    properties: {
      summary: { type: 'string', required: true, maxLength: 900 },
      tradeOffs: { type: 'array', items: { type: 'string', maxLength: 300 }, maxItems: 6 },
      candidateNotes: { type: 'object', maxKeys: 8, maxValueLength: 400 }
    }
  }
});

module.exports = {
  parseRecruiterQueryPrompt,
  explainCandidatesPrompt,
  compareCandidatesPrompt
};
