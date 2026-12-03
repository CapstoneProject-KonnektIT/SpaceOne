const crypto = require('crypto');
const mongoose = require('mongoose');
const { Problem, Submission } = require('../models');
const { isPlatformAdminRole } = require('../../rbac/roles');
const { emitActivity } = require('../../../events');
const {
  resolveLanguage,
  getCodingConfig,
  createHttpError
} = require('../config/codingConfig');
const {
  validateSingleRunPayload,
  validateRunTestsPayload,
  invokeOnlineCompiler
} = require('./codeExecutionService');
const { executeWithQuota } = require('./quotaService');
const { createSubmissionWithHook } = require('./quotaStore');
const {
  evaluateSubmissionOutcome,
  formatSingleRunDTO,
  formatSubmissionDTO
} = require('./judgingService');
const { loadExecutableProblem } = require('./problemService');

// Per-(userId, problemId, language, codeHash) debounce window to prevent accidental double-submit
const DUPLICATE_DEBOUNCE_MS = 3000;
const recentSubmissionLocks = new Map();

const clearSubmissionDebounceCache = () => {
  recentSubmissionLocks.clear();
};

const acquireSubmissionDebounce = (userId, problemId, language, code) => {
  const now = Date.now();
  for (const [k, expiresAt] of recentSubmissionLocks.entries()) {
    if (expiresAt <= now) recentSubmissionLocks.delete(k);
  }
  const codeHash = crypto.createHash('sha256').update(code).digest('hex').slice(0, 16);
  const key = `${userId}:${problemId}:${language}:${codeHash}`;
  const existing = recentSubmissionLocks.get(key);
  if (existing && existing > now) {
    throw createHttpError(
      429,
      'Identical submission was just sent. Please wait a few seconds before resubmitting.',
      'DUPLICATE_SUBMISSION'
    );
  }
  recentSubmissionLocks.set(key, now + DUPLICATE_DEBOUNCE_MS);
  return key;
};

/**
 * Executes custom code with stdin (Run Code) via /api/run-code-sync/ under authoritative quota protection.
 */
const runCustomCode = async ({
  user,
  problemId = null,
  language,
  code,
  input = '',
  timeLimitSeconds = 2
}) => {
  if (!user || !user._id) {
    throw createHttpError(401, 'Authentication required', 'AUTH_REQUIRED');
  }

  // Ensure API key & config are ready BEFORE doing work
  const cfg = getCodingConfig({ requireConfigured: true, requireApiKey: true });

  let problem = null;
  let effectiveTimeLimit = timeLimitSeconds !== undefined ? Number(timeLimitSeconds) : 2;

  if (problemId) {
    problem = await loadExecutableProblem(problemId, user, { includeTests: false });
    const resolvedLang = resolveLanguage(language);
    if (!resolvedLang || !problem.supportedLanguages.includes(resolvedLang.key)) {
      throw createHttpError(
        400,
        `Language "${language}" is not enabled for this problem`,
        'UNSUPPORTED_PROBLEM_LANGUAGE'
      );
    }
    effectiveTimeLimit = problem.timeLimitSeconds;
  } else {
    effectiveTimeLimit = Math.min(Math.max(Number(effectiveTimeLimit) || 2, 1), 10);
  }

  // Validate payload BEFORE reserving quota
  const validated = validateSingleRunPayload({
    language,
    code,
    input,
    timeLimitSeconds: effectiveTimeLimit
  });

  const execOutcome = await executeWithQuota({
    userId: user._id,
    problem,
    type: 'RUN',
    callProvider: () => invokeOnlineCompiler('/api/run-code-sync/', validated.payload, cfg)
  });

  emitActivity('coding.code.executed', {
    userId: String(user._id),
    problemId: problem ? String(problem._id) : null,
    language: validated.language,
    outcomeKind: execOutcome.classification.kind
  });

  if (execOutcome.classification.kind !== 'VERIFIED') {
    throw createHttpError(
      503,
      'Code execution provider returned an unverified or unavailable response. Please try again shortly.',
      'EXECUTION_PROVIDER_UNAVAILABLE'
    );
  }

  return {
    language: validated.language,
    compiler: validated.compiler,
    result: formatSingleRunDTO(execOutcome.raw, execOutcome.classification)
  };
};

/**
 * Evaluates a learner's solution against all 2..8 server-side test cases via /api/run-tests/
 * under authoritative single-ledger quota accounting.
 */
const submitSolution = async ({ user, problemId, language, code }) => {
  if (!user || !user._id) {
    throw createHttpError(401, 'Authentication required', 'AUTH_REQUIRED');
  }
  if (!problemId) {
    throw createHttpError(400, 'problemId is required', 'MISSING_PROBLEM_ID');
  }

  const cfg = getCodingConfig({ requireConfigured: true, requireApiKey: true });
  const problem = await loadExecutableProblem(problemId, user, { includeTests: true });

  const resolvedLang = resolveLanguage(language);
  if (!resolvedLang || !problem.supportedLanguages.includes(resolvedLang.key)) {
    throw createHttpError(
      400,
      `Language "${language}" is not enabled for this problem`,
      'UNSUPPORTED_PROBLEM_LANGUAGE'
    );
  }

  const validated = validateRunTestsPayload({
    language: resolvedLang.key,
    code,
    timeLimitSeconds: problem.timeLimitSeconds,
    checker: problem.checker,
    tests: problem.testCases
  });

  acquireSubmissionDebounce(String(user._id), String(problem._id), resolvedLang.key, code);

  const hadAcceptedBefore = Boolean(
    await Submission.exists({
      userId: user._id,
      problemId: problem._id,
      verdict: 'ACCEPTED'
    })
  );

  const execOutcome = await executeWithQuota({
    userId: user._id,
    problem,
    type: 'SUBMISSION',
    callProvider: () => invokeOnlineCompiler('/api/run-tests/', validated.payload, cfg),
    saveSubmission: async ({ reservationId, raw, classification, billingEvidence }) => {
      const evaluated = evaluateSubmissionOutcome(
        raw,
        classification,
        problem.testCases.length,
        problem.testCases
      );
      return createSubmissionWithHook(
        {
          userId: user._id,
          problemId: problem._id,
          institutionId: problem.institutionId || null,
          reservationId,
          language: validated.language,
          compiler: validated.compiler,
          code,
          verdict: evaluated.verdict,
          passedCount: evaluated.passedCount,
          totalCount: evaluated.totalCount,
          score: evaluated.score,
          executionTimeMs: evaluated.executionTimeMs,
          memoryKb: evaluated.memoryKb,
          compileError: evaluated.compileError,
          testResults: evaluated.testResults,
          billingEvidence
        },
        { reservationId }
      );
    }
  });

  if (
    execOutcome.classification.kind === 'NOT_SENT' ||
    execOutcome.classification.kind === 'PROVIDER_REJECTED' ||
    !execOutcome.submission
  ) {
    throw createHttpError(
      503,
      'Code judging provider is temporarily unavailable. Please retry shortly.',
      'EXECUTION_PROVIDER_UNAVAILABLE'
    );
  }

  const submission = execOutcome.submission;

  // Update problem submission counters (best-effort analytics)
  const statsInc = { 'stats.totalSubmissions': 1 };
  if (submission.verdict === 'ACCEPTED') {
    statsInc['stats.acceptedSubmissions'] = 1;
  }
  await Problem.updateOne({ _id: problem._id }, { $inc: statsInc });

  // Emit module activity events for Module 6 (Gamification / XP / Leaderboards)
  emitActivity('coding.submission.completed', {
    userId: String(user._id),
    problemId: String(problem._id),
    submissionId: String(submission._id),
    language: submission.language,
    verdict: submission.verdict,
    passedCount: submission.passedCount,
    totalCount: submission.totalCount
  });

  if (submission.verdict === 'ACCEPTED' && !hadAcceptedBefore) {
    emitActivity('coding.problem.solved', {
      userId: String(user._id),
      problemId: String(problem._id),
      submissionId: String(submission._id),
      difficulty: problem.difficulty,
      scope: problem.scope,
      institutionId: problem.institutionId ? String(problem.institutionId) : null
    });
  }

  return formatSubmissionDTO(submission);
};

const listMySubmissions = async ({ user, query = {} }) => {
  if (!user || !user._id) {
    throw createHttpError(401, 'Authentication required', 'AUTH_REQUIRED');
  }

  const filter = { userId: user._id };
  if (query.problemId && mongoose.Types.ObjectId.isValid(query.problemId)) {
    filter.problemId = query.problemId;
  }
  if (query.verdict) {
    filter.verdict = String(query.verdict).trim().toUpperCase();
  }
  if (query.language) {
    filter.language = String(query.language).trim().toLowerCase();
  }

  const page = Math.max(parseInt(query.page, 10) || 1, 1);
  const limit = Math.min(Math.max(parseInt(query.limit, 10) || 20, 1), 100);
  const skip = (page - 1) * limit;

  const [submissions, total] = await Promise.all([
    Submission.find(filter)
      .populate('problemId', 'title slug difficulty')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Submission.countDocuments(filter)
  ]);

  return {
    submissions: submissions.map((s) => formatSubmissionDTO(s, { includeCode: false })),
    meta: {
      page,
      limit,
      total,
      pages: Math.ceil(total / limit) || 1
    }
  };
};

const getSubmissionById = async ({ submissionId, user }) => {
  if (!user || !user._id) {
    throw createHttpError(401, 'Authentication required', 'AUTH_REQUIRED');
  }
  if (!mongoose.Types.ObjectId.isValid(submissionId)) {
    throw createHttpError(400, 'Invalid submission ID format', 'INVALID_SUBMISSION_ID');
  }

  const submission = await Submission.findById(submissionId)
    .populate('problemId', 'title slug difficulty')
    .lean();

  if (!submission) {
    throw createHttpError(404, 'Submission not found', 'SUBMISSION_NOT_FOUND');
  }

  const isOwner = String(submission.userId) === String(user._id);
  const isPlatformAdmin = isPlatformAdminRole(user.platformRole);
  if (!isOwner && !isPlatformAdmin) {
    throw createHttpError(403, 'Not authorized to view this submission', 'FORBIDDEN');
  }

  return formatSubmissionDTO(submission, { includeCode: true });
};

/**
 * Computes deduplicated coding progress & statistics for a user.
 * Multiple ACCEPTED submissions on the same problem count as 1 solved problem.
 */
const getUserCodingStats = async (userId) => {
  const userObjId =
    userId instanceof mongoose.Types.ObjectId ? userId : new mongoose.Types.ObjectId(String(userId));

  const [totalSubmissions, acceptedSubmissions, solvedProblemIds, langAgg, recentSubs] =
    await Promise.all([
      Submission.countDocuments({ userId: userObjId }),
      Submission.countDocuments({ userId: userObjId, verdict: 'ACCEPTED' }),
      Submission.distinct('problemId', { userId: userObjId, verdict: 'ACCEPTED' }),
      Submission.aggregate([
        { $match: { userId: userObjId } },
        { $group: { _id: '$language', count: { $sum: 1 } } },
        { $sort: { count: -1 } }
      ]),
      Submission.find({ userId: userObjId })
        .populate('problemId', 'title slug difficulty')
        .sort({ createdAt: -1 })
        .limit(10)
        .lean()
    ]);

  const solvedProblems =
    solvedProblemIds.length > 0
      ? await Problem.find(
          { _id: { $in: solvedProblemIds } },
          { title: 1, slug: 1, difficulty: 1 }
        ).lean()
      : [];

  const solvedByDifficulty = {
    EASY: 0,
    MEDIUM: 0,
    HARD: 0
  };
  for (const pr of solvedProblems) {
    if (solvedByDifficulty[pr.difficulty] !== undefined) {
      solvedByDifficulty[pr.difficulty] += 1;
    }
  }

  return {
    totalSolved: solvedProblems.length,
    solvedByDifficulty,
    totalSubmissions,
    acceptedSubmissions,
    acceptanceRate:
      totalSubmissions > 0
        ? Number(((acceptedSubmissions / totalSubmissions) * 100).toFixed(1))
        : 0,
    languageBreakdown: langAgg.map((item) => ({
      language: item._id,
      submissions: item.count
    })),
    recentSubmissions: recentSubs.map((s) => formatSubmissionDTO(s, { includeCode: false }))
  };
};

module.exports = {
  clearSubmissionDebounceCache,
  runCustomCode,
  submitSolution,
  listMySubmissions,
  getSubmissionById,
  getUserCodingStats
};
