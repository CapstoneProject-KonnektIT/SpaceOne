const TEST_VERDICT_MAP = Object.freeze({
  accepted: 'ACCEPTED',
  wrong_answer: 'WRONG_ANSWER',
  compile_error: 'COMPILE_ERROR',
  runtime_error: 'RUNTIME_ERROR',
  time_limit_exceeded: 'TIME_LIMIT_EXCEEDED',
  memory_limit_exceeded: 'MEMORY_LIMIT_EXCEEDED',
  output_limit_exceeded: 'OUTPUT_LIMIT_EXCEEDED',
  skipped: 'SKIPPED',
  internal_error: 'INTERNAL_ERROR'
});

const mapTestVerdict = (providerVerdict) =>
  TEST_VERDICT_MAP[providerVerdict] || 'INTERNAL_ERROR';

/**
 * Evaluates a raw OnlineCompiler.io /api/run-tests/ response into a sanitized Submission payload.
 * Guarantees:
 * - 'incomplete' or 'skipped' tests are NEVER treated as ACCEPTED.
 * - Hidden test cases NEVER retain or expose output, stderr, timing, input, or expectedOutput.
 */
const evaluateSubmissionOutcome = (
  raw,
  classification,
  expectedTestCount,
  authoritativeTests = null
) => {
  if (!classification || !classification.judgeable || !raw || !raw.body) {
    return {
      verdict: 'EXECUTION_UNCERTAIN',
      passedCount: 0,
      totalCount: expectedTestCount,
      score: 0,
      executionTimeMs: null,
      memoryKb: null,
      compileError: null,
      testResults: []
    };
  }

  const body = raw.body;
  const rawTests = Array.isArray(body.tests) ? body.tests : [];

  let passedCount = 0;
  let maxTimeMs = 0;
  let hasTime = false;
  let maxMemoryKb = 0;
  let hasMemory = false;

  const sanitizedResults = rawTests.map((t, idx) => {
    const mappedVerdict = mapTestVerdict(t.verdict);
    const dbHidden = Array.isArray(authoritativeTests) ? authoritativeTests[idx]?.hidden : undefined;
    const isHidden = Boolean(dbHidden || t.hidden);

    if (t.verdict === 'accepted') {
      passedCount += 1;
    }

    if (typeof t.time === 'number' && Number.isFinite(t.time)) {
      hasTime = true;
      const ms = Math.round(t.time * 1000);
      if (ms > maxTimeMs) maxTimeMs = ms;
    }
    if (typeof t.memory === 'number' && Number.isFinite(t.memory)) {
      hasMemory = true;
      const kb = Math.round(t.memory);
      if (kb > maxMemoryKb) maxMemoryKb = kb;
    }

    // Strict hidden-test sanitization: ONLY { testIndex, verdict, hidden: true }
    if (isHidden) {
      return {
        testIndex: idx,
        verdict: mappedVerdict,
        hidden: true
      };
    }

    return {
      testIndex: idx,
      verdict: mappedVerdict,
      hidden: false,
      timeMs: typeof t.time === 'number' ? Math.round(t.time * 1000) : null,
      memoryKb: typeof t.memory === 'number' ? Math.round(t.memory) : null,
      output: typeof t.output === 'string' ? t.output.slice(0, 4096) : '',
      error: typeof t.error === 'string' ? t.error.slice(0, 4096) : '',
      truncated: Boolean(t.truncated)
    };
  });

  let overallVerdict = 'WRONG_ANSWER';
  const compileErrorText =
    typeof body.compile_error === 'string' && body.compile_error.trim().length > 0
      ? body.compile_error.slice(0, 8192)
      : null;

  if (
    body.verdict === 'compile_error' ||
    compileErrorText ||
    rawTests.some((t) => t.verdict === 'compile_error')
  ) {
    overallVerdict = 'COMPILE_ERROR';
  } else if (
    body.verdict === 'internal_error' ||
    rawTests.some((t) => t.verdict === 'internal_error')
  ) {
    overallVerdict = 'INTERNAL_ERROR';
  } else if (body.verdict === 'incomplete') {
    overallVerdict = 'EXECUTION_INCOMPLETE';
  } else if (
    body.verdict === 'accepted' &&
    rawTests.length === expectedTestCount &&
    rawTests.every((t) => t.verdict === 'accepted')
  ) {
    overallVerdict = 'ACCEPTED';
  } else {
    const firstNonAccepted = rawTests.find((t) => t.verdict !== 'accepted');
    if (!firstNonAccepted) {
      overallVerdict = 'EXECUTION_INCOMPLETE';
    } else if (firstNonAccepted.verdict === 'skipped') {
      overallVerdict = 'EXECUTION_INCOMPLETE';
    } else {
      overallVerdict = mapTestVerdict(firstNonAccepted.verdict);
    }
  }

  const score = overallVerdict === 'ACCEPTED' ? 100 : 0;

  return {
    verdict: overallVerdict,
    passedCount,
    totalCount: expectedTestCount,
    score,
    executionTimeMs: hasTime ? maxTimeMs : null,
    memoryKb: hasMemory ? maxMemoryKb : null,
    compileError: compileErrorText,
    testResults: sanitizedResults
  };
};

const formatSingleRunDTO = (raw, classification) => {
  if (!classification || classification.kind !== 'VERIFIED' || !raw || !raw.body) {
    return null;
  }
  const b = raw.body;
  return {
    status: b.status,
    output: typeof b.output === 'string' ? b.output.slice(0, 16384) : '',
    error: typeof b.error === 'string' ? b.error.slice(0, 16384) : '',
    exitCode: b.exit_code,
    signal: b.signal ?? null,
    truncated: Boolean(b.truncated),
    executionTimeMs: typeof b.time === 'number' ? Math.round(b.time * 1000) : null,
    memoryKb: typeof b.memory === 'number' ? Math.round(b.memory) : null
  };
};

/**
 * Public allowlist DTO for coding problems — NEVER reads or returns problem.testCases.
 */
const formatPublicProblemDTO = (problem, { solvedByMe = undefined } = {}) => {
  if (!problem) return null;
  const totalSubs = problem.stats?.totalSubmissions || 0;
  const acceptedSubs = problem.stats?.acceptedSubmissions || 0;
  const acceptanceRate =
    totalSubs > 0 ? Number(((acceptedSubs / totalSubs) * 100).toFixed(1)) : 0;

  const instObj =
    problem.institutionId && typeof problem.institutionId === 'object' && problem.institutionId._id
      ? {
          id: String(problem.institutionId._id),
          name: problem.institutionId.name,
          slug: problem.institutionId.slug
        }
      : problem.institutionId
      ? String(problem.institutionId)
      : null;

  const creatorObj =
    problem.createdBy && typeof problem.createdBy === 'object' && problem.createdBy._id
      ? {
          id: String(problem.createdBy._id),
          name: problem.createdBy.name
        }
      : problem.createdBy
      ? String(problem.createdBy)
      : null;

  const dto = {
    id: String(problem._id),
    title: problem.title,
    slug: problem.slug,
    description: problem.description || '',
    inputFormat: problem.inputFormat || '',
    outputFormat: problem.outputFormat || '',
    constraints: problem.constraints || '',
    difficulty: problem.difficulty,
    tags: Array.isArray(problem.tags) ? problem.tags : [],
    scope: problem.scope,
    institutionId: instObj,
    status: problem.status,
    checker: problem.checker,
    timeLimitSeconds: problem.timeLimitSeconds,
    memoryLimitMb: problem.memoryLimitMb,
    supportedLanguages: Array.isArray(problem.supportedLanguages)
      ? problem.supportedLanguages
      : [],
    starterCode: problem.starterCode || {},
    sampleCases: Array.isArray(problem.sampleCases)
      ? problem.sampleCases.map((sc) => ({
          input: sc.input || '',
          expectedOutput: sc.expectedOutput || '',
          explanation: sc.explanation || ''
        }))
      : [],
    stats: {
      totalSubmissions: totalSubs,
      acceptedSubmissions: acceptedSubs,
      acceptanceRate
    },
    createdBy: creatorObj,
    publishedAt: problem.publishedAt || null,
    createdAt: problem.createdAt,
    updatedAt: problem.updatedAt
  };

  if (solvedByMe !== undefined) {
    dto.solvedByMe = Boolean(solvedByMe);
  }

  return dto;
};

/**
 * Author/Admin allowlist DTO (used ONLY on authorized manage endpoints).
 */
const formatAuthorProblemDTO = (problem) => {
  const base = formatPublicProblemDTO(problem);
  if (!base) return null;
  return {
    ...base,
    sourceAttribution: problem.sourceAttribution || '',
    referenceSolutions:
      problem.referenceSolutions && typeof problem.referenceSolutions === 'object'
        ? { ...problem.referenceSolutions }
        : {},
    testCases: Array.isArray(problem.testCases)
      ? problem.testCases.map((tc) => ({
          input: tc.input || '',
          expectedOutput: tc.expectedOutput || '',
          hidden: Boolean(tc.hidden),
          weight: tc.weight || 1
        }))
      : []
  };
};

/**
 * Public/Learner allowlist DTO for submissions — enforces hidden-test strip even if raw doc passed.
 */
const formatSubmissionDTO = (submission, { includeCode = true } = {}) => {
  if (!submission) return null;

  const probObj =
    submission.problemId && typeof submission.problemId === 'object' && submission.problemId._id
      ? {
          id: String(submission.problemId._id),
          title: submission.problemId.title,
          slug: submission.problemId.slug,
          difficulty: submission.problemId.difficulty
        }
      : submission.problemId
      ? String(submission.problemId)
      : null;

  const dto = {
    id: String(submission._id),
    userId: String(submission.userId?._id || submission.userId),
    problem: probObj,
    problemId:
      submission.problemId && typeof submission.problemId === 'object' && submission.problemId._id
        ? String(submission.problemId._id)
        : String(submission.problemId),
    institutionId: submission.institutionId ? String(submission.institutionId) : null,
    language: submission.language,
    compiler: submission.compiler,
    verdict: submission.verdict,
    passedCount: submission.passedCount,
    totalCount: submission.totalCount,
    score: submission.score,
    executionTimeMs: submission.executionTimeMs,
    memoryKb: submission.memoryKb,
    compileError: submission.compileError || null,
    testResults: Array.isArray(submission.testResults)
      ? submission.testResults.map((tr, idx) =>
          tr.hidden
            ? {
                testIndex: tr.testIndex ?? idx,
                verdict: tr.verdict,
                hidden: true
              }
            : {
                testIndex: tr.testIndex ?? idx,
                verdict: tr.verdict,
                hidden: false,
                timeMs: tr.timeMs ?? null,
                memoryKb: tr.memoryKb ?? null,
                output: tr.output || '',
                error: tr.error || '',
                truncated: Boolean(tr.truncated)
              }
        )
      : [],
    createdAt: submission.createdAt
  };

  if (includeCode) {
    dto.code = submission.code;
  }

  return dto;
};

module.exports = {
  mapTestVerdict,
  evaluateSubmissionOutcome,
  formatSingleRunDTO,
  formatPublicProblemDTO,
  formatAuthorProblemDTO,
  formatSubmissionDTO
};
