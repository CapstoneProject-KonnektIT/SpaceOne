const {
  SUPPORTED_LANGUAGES,
  resolveLanguage,
  getCodingConfig,
  createHttpError
} = require('../config/codingConfig');

const MAX_CODE_BYTES = 100 * 1024; // 100 KB documented OnlineCompiler.io cap
const MAX_INPUT_BYTES = 100 * 1024; // 100 KB documented OnlineCompiler.io cap
const MIN_TIME_LIMIT_SECONDS = 1;
const MAX_TIME_LIMIT_SECONDS = 30;
const MIN_SUBMISSION_TESTS = 2;
const MAX_SUBMISSION_TESTS = 8;

const EXECUTED_TEST_VERDICTS = new Set([
  'accepted',
  'wrong_answer',
  'runtime_error',
  'time_limit_exceeded',
  'memory_limit_exceeded',
  'output_limit_exceeded',
  'internal_error'
]);

const KNOWN_TEST_VERDICTS = new Set([
  ...EXECUTED_TEST_VERDICTS,
  'compile_error',
  'skipped'
]);

const PRE_CONNECT_CODES = new Set(['ENOTFOUND', 'EAI_AGAIN', 'ECONNREFUSED']);

const validateRunCount = (type, reservedRuns) => {
  if (type !== 'RUN' && type !== 'SUBMISSION') {
    throw createHttpError(400, `Invalid execution type "${type}"; expected RUN or SUBMISSION`, 'INVALID_EXECUTION_TYPE');
  }
  if (!Number.isInteger(reservedRuns)) {
    throw createHttpError(400, 'reservedRuns must be an integer', 'INVALID_RUN_COUNT');
  }
  if (type === 'RUN' && reservedRuns !== 1) {
    throw createHttpError(400, 'RUN execution must reserve exactly 1 run', 'INVALID_RUN_COUNT');
  }
  if (
    type === 'SUBMISSION' &&
    (reservedRuns < MIN_SUBMISSION_TESTS || reservedRuns > MAX_SUBMISSION_TESTS)
  ) {
    throw createHttpError(
      400,
      `SUBMISSION execution must reserve an integer from ${MIN_SUBMISSION_TESTS} through ${MAX_SUBMISSION_TESTS} runs`,
      'INVALID_RUN_COUNT'
    );
  }
};

const validateCodeAndTimeLimit = ({ language, code, timeLimitSeconds = 2 }) => {
  const resolved = resolveLanguage(language);
  if (!resolved) {
    throw createHttpError(
      400,
      `Unsupported language "${language}". Supported: ${Object.keys(SUPPORTED_LANGUAGES).join(', ')}`,
      'UNSUPPORTED_LANGUAGE'
    );
  }
  if (typeof code !== 'string' || code.trim().length === 0) {
    throw createHttpError(400, 'Source code must be a non-empty string', 'INVALID_CODE');
  }
  if (Buffer.byteLength(code, 'utf8') > MAX_CODE_BYTES) {
    throw createHttpError(400, 'Source code exceeds maximum size of 100 KB', 'CODE_TOO_LARGE');
  }
  if (
    !Number.isInteger(timeLimitSeconds) ||
    timeLimitSeconds < MIN_TIME_LIMIT_SECONDS ||
    timeLimitSeconds > MAX_TIME_LIMIT_SECONDS
  ) {
    throw createHttpError(
      400,
      `timeLimitSeconds must be an integer between ${MIN_TIME_LIMIT_SECONDS} and ${MAX_TIME_LIMIT_SECONDS}`,
      'INVALID_TIME_LIMIT'
    );
  }
  return resolved;
};

const validateSingleRunPayload = ({ language, code, input = '', timeLimitSeconds = 2 }) => {
  const resolved = validateCodeAndTimeLimit({ language, code, timeLimitSeconds });
  if (typeof input !== 'string') {
    throw createHttpError(400, 'Custom stdin input must be a string', 'INVALID_INPUT');
  }
  if (Buffer.byteLength(input, 'utf8') > MAX_INPUT_BYTES) {
    throw createHttpError(400, 'Custom stdin input exceeds maximum size of 100 KB', 'INPUT_TOO_LARGE');
  }
  return {
    language: resolved.key,
    compiler: resolved.compiler,
    payload: {
      compiler: resolved.compiler,
      code,
      input,
      time_limit: timeLimitSeconds
    }
  };
};

const validateRunTestsPayload = ({
  language,
  code,
  timeLimitSeconds = 2,
  checker = 'trim',
  tests
}) => {
  const resolved = validateCodeAndTimeLimit({ language, code, timeLimitSeconds });
  if (checker !== 'trim' && checker !== 'exact') {
    throw createHttpError(400, 'checker must be "trim" or "exact"', 'INVALID_CHECKER');
  }
  if (
    !Array.isArray(tests) ||
    tests.length < MIN_SUBMISSION_TESTS ||
    tests.length > MAX_SUBMISSION_TESTS
  ) {
    throw createHttpError(
      400,
      `Test suite must contain between ${MIN_SUBMISSION_TESTS} and ${MAX_SUBMISSION_TESTS} test cases`,
      'INVALID_TEST_SUITE'
    );
  }

  const formattedTests = tests.map((t, idx) => {
    if (!t || typeof t !== 'object') {
      throw createHttpError(400, `Test case at index ${idx} must be an object`, 'INVALID_TEST_CASE');
    }
    const input = typeof t.input === 'string' ? t.input : '';
    const expectedOutput = t.expectedOutput ?? t.expected_output;
    if (typeof expectedOutput !== 'string') {
      throw createHttpError(
        400,
        `Test case at index ${idx} is missing expectedOutput`,
        'INVALID_TEST_CASE'
      );
    }
    if (
      Buffer.byteLength(input, 'utf8') > MAX_INPUT_BYTES ||
      Buffer.byteLength(expectedOutput, 'utf8') > MAX_INPUT_BYTES
    ) {
      throw createHttpError(
        400,
        `Test case at index ${idx} exceeds 100 KB input/output limit`,
        'TEST_CASE_TOO_LARGE'
      );
    }
    return {
      input,
      expected_output: expectedOutput,
      hidden: typeof t.hidden === 'boolean' ? t.hidden : true,
      weight: Number.isInteger(t.weight) && t.weight >= 1 ? t.weight : 1
    };
  });

  return {
    language: resolved.key,
    compiler: resolved.compiler,
    payload: {
      compiler: resolved.compiler,
      code,
      time_limit: timeLimitSeconds,
      checker,
      scoring: 'all_or_nothing',
      tests: formattedTests
    }
  };
};

/**
 * Classifies an OnlineCompiler.io execution outcome conservatively:
 * - HTTP 400/401/403/429 are UNCERTAIN (0 refund) unless verified4xxZeroBill & billingSemanticsVerified are both true.
 * - Compile errors and skipped tests are UNCERTAIN (0 refund) unless verifiedSkippedZeroBill & billingSemanticsVerified are both true.
 * - Malformed JSON, non-200 HTTP, timeouts, resets, test count mismatches, and unknown verdicts are UNCERTAIN (0 refund).
 */
const classifyOutcome = (type, reservedRuns, raw, cfg = {}) => {
  validateRunCount(type, reservedRuns);

  if (!raw || typeof raw !== 'object') {
    return {
      kind: 'UNCERTAIN',
      reason: 'EMPTY_RAW_OUTCOME',
      httpStatus: null,
      judgeable: false
    };
  }

  if (raw.error) {
    const code = raw.error?.cause?.code || raw.error?.code;
    if (typeof code === 'string' && PRE_CONNECT_CODES.has(code)) {
      return {
        kind: 'NOT_SENT',
        reason: code,
        httpStatus: null,
        judgeable: false
      };
    }
    return {
      kind: 'UNCERTAIN',
      reason: code || raw.error?.name || 'FETCH_ERROR',
      httpStatus: null,
      judgeable: false
    };
  }

  const { status, body } = raw;

  if (status === 400 || status === 401 || status === 403 || status === 429) {
    if (cfg.verified4xxZeroBill === true && cfg.billingSemanticsVerified === true) {
      return {
        kind: 'PROVIDER_REJECTED',
        httpStatus: status,
        judgeable: false
      };
    }
    return {
      kind: 'UNCERTAIN',
      reason: `UNVERIFIED_HTTP_${status}`,
      httpStatus: status,
      judgeable: false
    };
  }

  if (status !== 200 || !body || typeof body !== 'object' || Array.isArray(body)) {
    return {
      kind: 'UNCERTAIN',
      reason: `HTTP_${status ?? 'INVALID'}`,
      httpStatus: status ?? null,
      judgeable: false
    };
  }

  if (type === 'RUN') {
    const ok =
      typeof body.output === 'string' &&
      typeof body.error === 'string' &&
      typeof body.status === 'string' &&
      (body.exit_code === null || Number.isInteger(body.exit_code));
    if (!ok) {
      return {
        kind: 'UNCERTAIN',
        reason: 'MALFORMED_RUN_BODY',
        httpStatus: 200,
        judgeable: false
      };
    }
    return {
      kind: 'VERIFIED',
      billedRuns: 1,
      providerTestCount: 1,
      httpStatus: 200,
      judgeable: true
    };
  }

  // SUBMISSION (/api/run-tests/)
  const isBareCompileError =
    body.verdict === 'compile_error' &&
    typeof body.compile_error === 'string' &&
    Array.isArray(body.tests) &&
    body.tests.length === 0;

  if (!Array.isArray(body.tests) || body.tests.length !== reservedRuns) {
    return {
      kind: 'UNCERTAIN',
      reason: isBareCompileError ? 'COMPILE_ERROR_WITHOUT_FULL_TESTS' : 'TEST_COUNT_MISMATCH',
      httpStatus: 200,
      judgeable: isBareCompileError
    };
  }

  const allTestsWellFormed = body.tests.every(
    (t) =>
      t &&
      typeof t === 'object' &&
      KNOWN_TEST_VERDICTS.has(t.verdict) &&
      typeof t.hidden === 'boolean'
  );
  if (!allTestsWellFormed) {
    return {
      kind: 'UNCERTAIN',
      reason: 'UNKNOWN_TEST_VERDICT',
      httpStatus: 200,
      judgeable: false
    };
  }

  const skippedCount = body.tests.filter((t) => t.verdict === 'skipped').length;
  const hasCompileError =
    body.verdict === 'compile_error' ||
    Boolean(body.compile_error) ||
    body.tests.some((t) => t.verdict === 'compile_error');

  if (skippedCount > 0 || hasCompileError) {
    const canZeroBillSkipped =
      cfg.verifiedSkippedZeroBill === true && cfg.billingSemanticsVerified === true;
    if (!canZeroBillSkipped) {
      return {
        kind: 'UNCERTAIN',
        reason: hasCompileError
          ? 'UNVERIFIED_COMPILE_ERROR_BILLING'
          : 'UNVERIFIED_SKIPPED_TEST_BILLING',
        httpStatus: 200,
        judgeable: true
      };
    }

    const billedRuns = reservedRuns - skippedCount;
    return {
      kind: 'VERIFIED',
      billedRuns,
      providerTestCount: body.tests.length,
      httpStatus: 200,
      judgeable: true
    };
  }

  // Every single test in 0..R-1 executed with a verified executed verdict
  return {
    kind: 'VERIFIED',
    billedRuns: reservedRuns,
    providerTestCount: body.tests.length,
    httpStatus: 200,
    judgeable: true
  };
};

// Optional transport override for unit/integration tests so real HTTP calls are never made in tests
let customTransport = null;

const setProviderTransport = (fnOrNull) => {
  if (fnOrNull !== null && process.env.NODE_ENV !== 'test') {
    throw new Error('Custom provider transport is restricted to NODE_ENV=test');
  }
  customTransport = fnOrNull;
};

const invokeOnlineCompiler = async (endpointPath, payload, cfgOverride = null) => {
  const cfg = cfgOverride || getCodingConfig({ requireConfigured: true, requireApiKey: true });

  if (customTransport) {
    return customTransport({
      endpointPath,
      payload,
      timeoutMs: cfg.requestTimeoutMs
    });
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), cfg.requestTimeoutMs);

  try {
    const response = await fetch(`${cfg.apiUrl}${endpointPath}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: cfg.apiKey
      },
      body: JSON.stringify(payload),
      signal: controller.signal
    });

    const rawText = await response.text();
    let parsedBody = null;
    try {
      parsedBody = rawText ? JSON.parse(rawText) : null;
    } catch {
      parsedBody = null;
    }

    return {
      status: response.status,
      body: parsedBody
    };
  } catch (err) {
    // Strip any accidental headers/request refs; expose only safe error code & name
    const safeError = new Error(err?.name === 'AbortError' ? 'Provider request timed out' : 'Provider network error');
    safeError.name = err?.name || 'FetchError';
    if (err?.cause?.code || err?.code) {
      safeError.cause = { code: err?.cause?.code || err?.code };
    }
    return { error: safeError };
  } finally {
    clearTimeout(timer);
  }
};

const runCodeSync = async (params, cfgOverride = null) => {
  const validated = validateSingleRunPayload(params);
  const raw = await invokeOnlineCompiler('/api/run-code-sync/', validated.payload, cfgOverride);
  return { ...validated, raw };
};

const runTests = async (params, cfgOverride = null) => {
  const validated = validateRunTestsPayload(params);
  const raw = await invokeOnlineCompiler('/api/run-tests/', validated.payload, cfgOverride);
  return { ...validated, raw };
};

const listSupportedLanguages = () =>
  Object.values(SUPPORTED_LANGUAGES).map(({ key, label, compiler, monacoLanguage, defaultStarter }) => ({
    key,
    label,
    compiler,
    monacoLanguage,
    defaultStarter
  }));

module.exports = {
  MAX_CODE_BYTES,
  MAX_INPUT_BYTES,
  MIN_SUBMISSION_TESTS,
  MAX_SUBMISSION_TESTS,
  EXECUTED_TEST_VERDICTS,
  KNOWN_TEST_VERDICTS,
  PRE_CONNECT_CODES,
  validateRunCount,
  validateSingleRunPayload,
  validateRunTestsPayload,
  classifyOutcome,
  setProviderTransport,
  invokeOnlineCompiler,
  runCodeSync,
  runTests,
  listSupportedLanguages
};
