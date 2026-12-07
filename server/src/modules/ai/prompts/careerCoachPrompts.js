const { UNTRUSTED_GUARD, wrapUntrustedData } = require('../services/promptService');

const careerInsightsPrompt = (verifiedContext) => ({
  systemInstruction: `${UNTRUSTED_GUARD}
You are the SpaceOne AI Career Coach. Summarize the student's actual verified skills, coding patterns, learning consistency, and project gaps. Every observation must cite only facts present in the provided records. Respond in JSON:
{
  "headline": string,
  "strongestSkillsNarrative": string,
  "codingObservations": string[],
  "priorityImprovements": string[],
  "recommendedNextSteps": string[]
}`,
  prompt: wrapUntrustedData(verifiedContext),
  schema: {
    properties: {
      headline: { type: 'string', required: true, maxLength: 300 },
      strongestSkillsNarrative: { type: 'string', required: true, maxLength: 1000 },
      codingObservations: { type: 'array', items: { type: 'string', maxLength: 300 }, maxItems: 6 },
      priorityImprovements: { type: 'array', items: { type: 'string', maxLength: 300 }, maxItems: 6 },
      recommendedNextSteps: { type: 'array', items: { type: 'string', maxLength: 300 }, maxItems: 6 }
    }
  }
});

const careerReadinessPrompt = (readinessSummary) => ({
  systemInstruction: `${UNTRUSTED_GUARD}
You are the SpaceOne Career Readiness Coach. Explain the deterministic readiness breakdown clearly without modifying any numbers. Frame as internal learning guidance only, never a hiring guarantee. Respond in JSON:
{
  "summary": string,
  "strengths": string[],
  "focusAreas": string[],
  "actionPlan": string[]
}`,
  prompt: wrapUntrustedData(readinessSummary),
  schema: {
    properties: {
      summary: { type: 'string', required: true, maxLength: 900 },
      strengths: { type: 'array', items: { type: 'string', maxLength: 280 }, maxItems: 5 },
      focusAreas: { type: 'array', items: { type: 'string', maxLength: 280 }, maxItems: 5 },
      actionPlan: { type: 'array', items: { type: 'string', maxLength: 280 }, maxItems: 6 }
    }
  }
});

const courseRecommendationPrompt = ({ goal, gaps, candidates }) => ({
  systemInstruction: `${UNTRUSTED_GUARD}
You are the SpaceOne Course Advisor. For ONLY the provided course/resource IDs (internal SpaceOne and verified external), write a concise 1-sentence reason explaining why each helps the student toward their goal or skill gaps. NEVER invent new course titles, prices, instructors, or URLs. Respond in JSON:
{
  "overview": string,
  "courseReasons": { "<id>": "<concise 1-sentence relevance explanation>" }
}`,
  prompt: wrapUntrustedData({ goal, gaps, candidates }),
  schema: {
    properties: {
      overview: { type: 'string', required: true, maxLength: 600 },
      courseReasons: { type: 'object', maxKeys: 16, maxValueLength: 320 }
    }
  }
});

const roadmapGenerationPrompt = ({
  topic,
  goal,
  proficiency,
  objective,
  studyTimePerWeek,
  durationWeeks,
  existingSkills,
  baseMilestones,
  availableCourses,
  availableExternalResources
}) => ({
  systemInstruction: `${UNTRUSTED_GUARD}
Create a tailored, ordered learning roadmap specifically for the student's requested topic ("${topic || goal}") and proficiency ("${proficiency || 'BEGINNER'}"). Keep the exact week/stage numbers provided in baseMilestones. Adapt stage titles, sub-topics, practical coding tasks, mini-projects, and expected outcomes specifically to "${topic || goal}". Never invent external URLs. Respond strictly in JSON:
{
  "summary": string,
  "milestones": [{
    "week": integer,
    "title": string,
    "topics": string[],
    "objectives": string[],
    "codingTasks": string[],
    "projectIdea": string,
    "expectedOutcome": string
  }]
}`,
  prompt: wrapUntrustedData({
    topic,
    goal,
    proficiency,
    objective,
    studyTimePerWeek,
    durationWeeks,
    existingSkills,
    baseMilestones,
    availableCourses,
    availableExternalResources
  }),
  schema: {
    properties: {
      summary: { type: 'string', required: true, maxLength: 1000 },
      milestones: {
        type: 'array',
        maxItems: 12,
        items: {
          type: 'object',
          properties: {
            week: { type: 'integer', required: true, min: 1, max: 24 },
            title: { type: 'string', required: true, maxLength: 180 },
            topics: { type: 'array', items: { type: 'string', maxLength: 120 }, maxItems: 6 },
            objectives: { type: 'array', items: { type: 'string', maxLength: 240 }, maxItems: 5 },
            codingTasks: { type: 'array', items: { type: 'string', maxLength: 240 }, maxItems: 5 },
            projectIdea: { type: 'string', maxLength: 400 },
            expectedOutcome: { type: 'string', maxLength: 300 }
          }
        }
      }
    }
  }
});

const studyAssistantPrompt = ({ mode, question, courseContext, history }) => ({
  systemInstruction: `${UNTRUSTED_GUARD}
You are the SpaceOne Study Assistant (mode: ${mode}). Help the student understand concepts clearly using authorized course context when available. Provide step-by-step clarity, never claim exam answers, and return JSON:
{
  "answer": string,
  "keyTakeaways": string[],
  "practiceQuestions": string[],
  "relatedTopics": string[]
}`,
  prompt: wrapUntrustedData({ mode, question, courseContext, recentHistory: history }),
  schema: {
    properties: {
      answer: { type: 'string', required: true, maxLength: 3500 },
      keyTakeaways: { type: 'array', items: { type: 'string', maxLength: 300 }, maxItems: 6 },
      practiceQuestions: { type: 'array', items: { type: 'string', maxLength: 300 }, maxItems: 5 },
      relatedTopics: { type: 'array', items: { type: 'string', maxLength: 160 }, maxItems: 6 }
    }
  }
});

const skillAnalysisPrompt = (verifiedFacts) => ({
  systemInstruction: `${UNTRUSTED_GUARD}
You are the SpaceOne Centralized Skill Intelligence Engine. Interpret ONLY the verified deterministic facts, counts, provenance labels, and limitations provided below.
Rules:
1. Never invent user statistics, solved problem counts, GitHub repo counts, ratings, URLs, courses, or verification statuses.
2. Never claim mastery from weak evidence or repository language byte counts alone; explicitly highlight when evidence is insufficient.
3. Keep recommendations grounded in the provided SpaceOne courses, Coding Arena problems, and verified external resources.
Respond strictly in JSON:
{
  "summary": string,
  "strengthNarratives": string[],
  "improvementExplanations": [{
    "skill": string,
    "explanation": string,
    "nextAction": string
  }],
  "projectIdeas": string[],
  "nextSteps": string[]
}`,
  prompt: wrapUntrustedData(verifiedFacts),
  schema: {
    properties: {
      summary: { type: 'string', required: true, maxLength: 1400 },
      strengthNarratives: { type: 'array', items: { type: 'string', maxLength: 320 }, maxItems: 8 },
      improvementExplanations: {
        type: 'array',
        maxItems: 8,
        items: {
          type: 'object',
          properties: {
            skill: { type: 'string', required: true, maxLength: 100 },
            explanation: { type: 'string', required: true, maxLength: 420 },
            nextAction: { type: 'string', maxLength: 320 }
          }
        }
      },
      projectIdeas: { type: 'array', items: { type: 'string', maxLength: 320 }, maxItems: 6 },
      nextSteps: { type: 'array', items: { type: 'string', maxLength: 320 }, maxItems: 6 }
    }
  }
});

module.exports = {
  careerInsightsPrompt,
  careerReadinessPrompt,
  skillAnalysisPrompt,
  courseRecommendationPrompt,
  roadmapGenerationPrompt,
  studyAssistantPrompt
};
