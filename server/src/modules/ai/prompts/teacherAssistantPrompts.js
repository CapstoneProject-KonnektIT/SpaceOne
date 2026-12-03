const { UNTRUSTED_GUARD, wrapUntrustedData } = require('../services/promptService');

const assessmentGeneratorPrompt = ({
  subject,
  topic,
  difficulty,
  count,
  questionTypes,
  learningOutcomes,
  courseContext
}) => ({
  systemInstruction: `${UNTRUSTED_GUARD}
Generate ${count} original DRAFT educational assessment questions for a SpaceOne instructor grounded in the provided subject, topic, learning outcomes, and authorized course outline. Respond strictly in JSON:
{
  "titleSuggestion": string,
  "questions": [{
    "type": "MCQ" | "SHORT_ANSWER" | "TRUE_FALSE" | "LONG_ANSWER" | "CODING",
    "text": string,
    "options": [{ "id": string, "text": string }],
    "correctAnswer": string,
    "explanation": string,
    "rubric": string,
    "marks": integer,
    "difficulty": "EASY" | "MEDIUM" | "HARD",
    "tags": string[]
  }],
  "overallRubricNotes": string
}`,
  prompt: wrapUntrustedData({
    subject,
    topic,
    difficulty,
    count,
    questionTypes,
    learningOutcomes,
    courseContext
  }),
  schema: {
    properties: {
      titleSuggestion: { type: 'string', required: true, maxLength: 200 },
      questions: {
        type: 'array',
        maxItems: 15,
        items: {
          type: 'object',
          properties: {
            type: { type: 'string', required: true, enum: ['MCQ', 'SHORT_ANSWER', 'TRUE_FALSE', 'LONG_ANSWER', 'CODING'] },
            text: { type: 'string', required: true, maxLength: 1200 },
            options: {
              type: 'array',
              maxItems: 6,
              items: {
                type: 'object',
                properties: {
                  id: { type: 'string', required: true, maxLength: 10 },
                  text: { type: 'string', required: true, maxLength: 300 }
                }
              }
            },
            correctAnswer: { type: 'string', required: true, maxLength: 1200 },
            explanation: { type: 'string', maxLength: 800 },
            rubric: { type: 'string', maxLength: 600 },
            marks: { type: 'integer', min: 1, max: 50, default: 2 },
            difficulty: { type: 'string', enum: ['EASY', 'MEDIUM', 'HARD'], default: 'MEDIUM' },
            tags: { type: 'array', items: { type: 'string', maxLength: 50 }, maxItems: 5 }
          }
        }
      },
      overallRubricNotes: { type: 'string', maxLength: 900 }
    }
  }
});

const teacherPerformancePrompt = (metricsSummary) => ({
  systemInstruction: `${UNTRUSTED_GUARD}
Analyze the authorized cohort learning and assessment statistics for an instructor. Identify topics where students appear to struggle, potential misconceptions, and supportive teaching interventions based ONLY on provided figures. Respond in JSON:
{
  "executiveSummary": string,
  "strugglingAreas": string[],
  "interventionSuggestions": string[],
  "positiveHighlights": string[]
}`,
  prompt: wrapUntrustedData(metricsSummary),
  schema: {
    properties: {
      executiveSummary: { type: 'string', required: true, maxLength: 1000 },
      strugglingAreas: { type: 'array', items: { type: 'string', maxLength: 280 }, maxItems: 6 },
      interventionSuggestions: { type: 'array', items: { type: 'string', maxLength: 280 }, maxItems: 6 },
      positiveHighlights: { type: 'array', items: { type: 'string', maxLength: 280 }, maxItems: 5 }
    }
  }
});

const assignmentFeedbackPrompt = ({ assignment, submissionContent }) => ({
  systemInstruction: `${UNTRUSTED_GUARD}
Draft constructive, encouraging, strictly advisory feedback on a student assignment submission. NEVER decide or assert an official numeric score as final; instructors own all grading. Respond in JSON:
{
  "summary": string,
  "strengths": string[],
  "improvements": string[],
  "suggestedNextStep": string
}`,
  prompt: wrapUntrustedData({
    assignmentTitle: assignment.title,
    instructions: String(assignment.instructions || '').slice(0, 1500),
    maxScore: assignment.maxScore,
    submissionContent: String(submissionContent || '').slice(0, 4000)
  }),
  schema: {
    properties: {
      summary: { type: 'string', required: true, maxLength: 900 },
      strengths: { type: 'array', items: { type: 'string', maxLength: 260 }, maxItems: 5 },
      improvements: { type: 'array', items: { type: 'string', maxLength: 260 }, maxItems: 5 },
      suggestedNextStep: { type: 'string', maxLength: 400 }
    }
  }
});

const courseAssistantPrompt = ({ mode, courseTitle, topic, currentDescription, modules }) => ({
  systemInstruction: `${UNTRUSTED_GUARD}
You are a SpaceOne Curriculum Assistant helping an instructor author DRAFT course materials (mode: ${mode}). Require instructor review before publishing. Respond in JSON:
{
  "title": string,
  "draftContent": string,
  "learningObjectives": string[],
  "outlineItems": string[]
}`,
  prompt: wrapUntrustedData({ mode, courseTitle, topic, currentDescription, modules }),
  schema: {
    properties: {
      title: { type: 'string', required: true, maxLength: 200 },
      draftContent: { type: 'string', required: true, maxLength: 3500 },
      learningObjectives: { type: 'array', items: { type: 'string', maxLength: 240 }, maxItems: 8 },
      outlineItems: { type: 'array', items: { type: 'string', maxLength: 240 }, maxItems: 10 }
    }
  }
});

module.exports = {
  assessmentGeneratorPrompt,
  teacherPerformancePrompt,
  assignmentFeedbackPrompt,
  courseAssistantPrompt
};
