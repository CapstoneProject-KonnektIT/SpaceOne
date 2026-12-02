/**
 * Coding Arena AI Assistant Service
 *
 * Provides progressive hints (Levels 1-4), compiler/runtime error explanation,
 * code review, and approach improvement over public problem statements and
 * user-submitted code ONLY.
 * - Strictly excludes hidden test cases and reference solutions.
 * - Blocks assistance if an active ExamAttempt is in progress.
 * - Never touches submission verdicts or OnlineCompiler.io quota accounting.
 */

const { loadCodingProblemContext } = require('./contextService');
const { assertNoActiveExamRestriction, createHttpError } = require('./aiPermissionService');
const {
  codingHintPrompt,
  codingExplainErrorPrompt,
  codingReviewPrompt,
  codingImprovePrompt
} = require('../prompts/codingAssistantPrompts');
const { orchestrateStructuredAi } = require('./aiOrchestrator');
const { sanitizeText } = require('./responseValidator');

const DISCLAIMER =
  'Coding Assistant explains concepts and complexity trade-offs only. Official verdicts and OnlineCompiler.io judging remain completely unchanged.';

const requestProgressiveHint = async ({
  userId,
  problemIdOrSlug,
  language = 'python',
  code = '',
  level = 1,
  trackProviderResult
}) => {
  await assertNoActiveExamRestriction(userId);
  const clampedLevel = Math.min(4, Math.max(1, Number(level) || 1));
  const { problem } = await loadCodingProblemContext(userId, problemIdOrSlug);

  const verifiedData = {
    problemId: problem.id,
    problemTitle: problem.title,
    difficulty: problem.difficulty,
    tags: problem.tags,
    hintLevel: clampedLevel,
    totalLevels: 4,
    hiddenTestsExposed: false
  };

  const promptSpec = codingHintPrompt({
    problem,
    language: sanitizeText(language, 30),
    code: String(code || '').slice(0, 6000),
    level: clampedLevel
  });

  const { envelope } = await orchestrateStructuredAi({
    feature: 'CODING_HINT',
    verifiedData,
    promptSpec,
    disclaimer: DISCLAIMER,
    trackProviderResult
  });

  return envelope;
};

const explainCodingError = async ({
  userId,
  problemIdOrSlug,
  language = 'python',
  code = '',
  compilerOutput = '',
  errorType = 'RUNTIME_OR_COMPILE',
  trackProviderResult
}) => {
  await assertNoActiveExamRestriction(userId);
  const cleanOutput = sanitizeText(compilerOutput, 3000);
  const cleanCode = String(code || '').slice(0, 6000);
  if (!cleanOutput && !cleanCode.trim()) {
    throw createHttpError('Please provide code or compiler/runtime output to explain.', 400, 'EMPTY_ERROR_CONTEXT');
  }

  const { problem } = await loadCodingProblemContext(userId, problemIdOrSlug);
  const verifiedData = {
    problemId: problem.id,
    problemTitle: problem.title,
    language: sanitizeText(language, 30),
    errorType: sanitizeText(errorType, 60),
    hiddenTestsExposed: false
  };

  const promptSpec = codingExplainErrorPrompt({
    problem,
    language: verifiedData.language,
    code: cleanCode,
    compilerOutput: cleanOutput,
    errorType: verifiedData.errorType
  });

  const { envelope } = await orchestrateStructuredAi({
    feature: 'CODING_EXPLAIN_ERROR',
    verifiedData,
    promptSpec,
    disclaimer: DISCLAIMER,
    trackProviderResult
  });

  return envelope;
};

const reviewSubmittedCode = async ({
  userId,
  problemIdOrSlug,
  language = 'python',
  code = '',
  trackProviderResult
}) => {
  await assertNoActiveExamRestriction(userId);
  const cleanCode = String(code || '').slice(0, 6000);
  if (cleanCode.trim().length < 5) {
    throw createHttpError('Please provide code to review.', 400, 'EMPTY_CODE');
  }

  const { problem } = await loadCodingProblemContext(userId, problemIdOrSlug);
  const verifiedData = {
    problemId: problem.id,
    problemTitle: problem.title,
    language: sanitizeText(language, 30),
    codeLengthChars: cleanCode.length
  };

  const promptSpec = codingReviewPrompt({
    problem,
    language: verifiedData.language,
    code: cleanCode
  });

  const { envelope } = await orchestrateStructuredAi({
    feature: 'CODING_REVIEW',
    verifiedData,
    promptSpec,
    disclaimer: DISCLAIMER,
    trackProviderResult
  });

  return envelope;
};

const suggestApproachImprovements = async ({
  userId,
  problemIdOrSlug,
  language = 'python',
  code = '',
  trackProviderResult
}) => {
  await assertNoActiveExamRestriction(userId);
  const cleanCode = String(code || '').slice(0, 6000);
  if (cleanCode.trim().length < 5) {
    throw createHttpError('Please provide your current approach/code first.', 400, 'EMPTY_CODE');
  }

  const { problem } = await loadCodingProblemContext(userId, problemIdOrSlug);
  const verifiedData = {
    problemId: problem.id,
    problemTitle: problem.title,
    language: sanitizeText(language, 30),
    tags: problem.tags
  };

  const promptSpec = codingImprovePrompt({
    problem,
    language: verifiedData.language,
    code: cleanCode
  });

  const { envelope } = await orchestrateStructuredAi({
    feature: 'CODING_IMPROVE',
    verifiedData,
    promptSpec,
    disclaimer: DISCLAIMER,
    trackProviderResult
  });

  return envelope;
};

module.exports = {
  requestProgressiveHint,
  explainCodingError,
  reviewSubmittedCode,
  suggestApproachImprovements
};
