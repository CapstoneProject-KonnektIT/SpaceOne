const { UNTRUSTED_GUARD, wrapUntrustedData } = require('../services/promptService');

const codingHintPrompt = ({ problem, language, code, level }) => ({
  systemInstruction: `${UNTRUSTED_GUARD}
You are a SpaceOne Coding Mentor giving progressive Hint Level ${level} of 4:
- Level 1: Conceptual hint (problem-solving idea only, zero code).
- Level 2: Algorithmic direction (data structures / pattern to consider, zero full code).
- Level 3: Step-by-step approach explanation (pseudocode ideas, NEVER complete solution code).
- Level 4: Time/space complexity target & edge-case checklist.
Never invent hidden test cases or reveal complete solutions. Respond in JSON:
{
  "levelTitle": string,
  "hint": string,
  "checklist": string[]
}`,
  prompt: wrapUntrustedData({ problem, language, userCode: String(code || '').slice(0, 6000), level }),
  schema: {
    properties: {
      levelTitle: { type: 'string', required: true, maxLength: 140 },
      hint: { type: 'string', required: true, maxLength: 2000 },
      checklist: { type: 'array', items: { type: 'string', maxLength: 240 }, maxItems: 6 }
    }
  }
});

const codingExplainErrorPrompt = ({ problem, language, code, compilerOutput, errorType }) => ({
  systemInstruction: `${UNTRUSTED_GUARD}
Explain the compilation, runtime, or wrong-output issue in the user's code using the actual compiler/execution output provided. Suggest concrete debugging fixes without giving away a full drop-in solution. Respond in JSON:
{
  "summary": string,
  "rootCause": string,
  "fixSuggestions": string[],
  "syntaxOrLogicNotes": string
}`,
  prompt: wrapUntrustedData({
    problem: { title: problem.title, difficulty: problem.difficulty, sampleCases: problem.sampleCases },
    language,
    errorType,
    compilerOutput: String(compilerOutput || '').slice(0, 3000),
    userCode: String(code || '').slice(0, 6000)
  }),
  schema: {
    properties: {
      summary: { type: 'string', required: true, maxLength: 600 },
      rootCause: { type: 'string', required: true, maxLength: 1000 },
      fixSuggestions: { type: 'array', items: { type: 'string', maxLength: 280 }, maxItems: 6 },
      syntaxOrLogicNotes: { type: 'string', maxLength: 800 }
    }
  }
});

const codingReviewPrompt = ({ problem, language, code }) => ({
  systemInstruction: `${UNTRUSTED_GUARD}
Review the submitted code for readability, maintainability, naming, edge cases, algorithmic efficiency, and estimated Big-O time/space complexity. Do not fabricate execution verdicts. Respond in JSON:
{
  "summary": string,
  "timeComplexity": string,
  "spaceComplexity": string,
  "strengths": string[],
  "edgeCaseRisks": string[],
  "maintainabilityTips": string[]
}`,
  prompt: wrapUntrustedData({
    problem: { title: problem.title, constraints: problem.constraints, tags: problem.tags },
    language,
    userCode: String(code || '').slice(0, 6000)
  }),
  schema: {
    properties: {
      summary: { type: 'string', required: true, maxLength: 700 },
      timeComplexity: { type: 'string', required: true, maxLength: 160 },
      spaceComplexity: { type: 'string', required: true, maxLength: 160 },
      strengths: { type: 'array', items: { type: 'string', maxLength: 260 }, maxItems: 6 },
      edgeCaseRisks: { type: 'array', items: { type: 'string', maxLength: 260 }, maxItems: 6 },
      maintainabilityTips: { type: 'array', items: { type: 'string', maxLength: 260 }, maxItems: 6 }
    }
  }
});

const codingImprovePrompt = ({ problem, language, code }) => ({
  systemInstruction: `${UNTRUSTED_GUARD}
Suggest cleaner or more optimal algorithmic approaches and explain time/space trade-offs compared to the user's current draft without providing hidden test inputs. Respond in JSON:
{
  "currentApproachSummary": string,
  "alternatives": [{ "name": string, "complexity": string, "tradeOff": string }],
  "recommendedNextRefinement": string
}`,
  prompt: wrapUntrustedData({
    problem: { title: problem.title, constraints: problem.constraints, tags: problem.tags },
    language,
    userCode: String(code || '').slice(0, 6000)
  }),
  schema: {
    properties: {
      currentApproachSummary: { type: 'string', required: true, maxLength: 700 },
      alternatives: {
        type: 'array',
        maxItems: 4,
        items: {
          type: 'object',
          properties: {
            name: { type: 'string', required: true, maxLength: 140 },
            complexity: { type: 'string', required: true, maxLength: 140 },
            tradeOff: { type: 'string', required: true, maxLength: 320 }
          }
        }
      },
      recommendedNextRefinement: { type: 'string', maxLength: 600 }
    }
  }
});

module.exports = {
  codingHintPrompt,
  codingExplainErrorPrompt,
  codingReviewPrompt,
  codingImprovePrompt
};
