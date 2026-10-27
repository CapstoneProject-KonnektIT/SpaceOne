const SUPPORTED_LANGUAGES = Object.freeze({
  python: {
    key: 'python',
    label: 'Python 3.14',
    compiler: 'python-3.14',
    monacoLanguage: 'python',
    defaultStarter: 'import sys\n\ndef solve():\n    data = sys.stdin.read().strip()\n    # Write your solution here\n    print(data)\n\nif __name__ == "__main__":\n    solve()\n'
  },
  javascript: {
    key: 'javascript',
    label: 'JavaScript (Node.js 24)',
    compiler: 'javascript-node-24',
    monacoLanguage: 'javascript',
    defaultStarter: 'const fs = require("fs");\n\nfunction solve() {\n  const input = fs.readFileSync(0, "utf8").trim();\n  // Write your solution here\n  console.log(input);\n}\n\nsolve();\n'
  },
  cpp: {
    key: 'cpp',
    label: 'C++ (GCC 15)',
    compiler: 'g++-15',
    monacoLanguage: 'cpp',
    defaultStarter: '#include <bits/stdc++.h>\nusing namespace std;\n\nint main() {\n    ios::sync_with_stdio(false);\n    cin.tie(nullptr);\n    // Write your solution here\n    return 0;\n}\n'
  },
  c: {
    key: 'c',
    label: 'C (GCC 15)',
    compiler: 'gcc-15',
    monacoLanguage: 'c',
    defaultStarter: '#include <stdio.h>\n\nint main(void) {\n    // Write your solution here\n    return 0;\n}\n'
  },
  java: {
    key: 'java',
    label: 'Java (OpenJDK 25)',
    compiler: 'openjdk-25',
    monacoLanguage: 'java',
    defaultStarter: 'import java.io.*;\nimport java.util.*;\n\npublic class Main {\n    public static void main(String[] args) throws Exception {\n        BufferedReader br = new BufferedReader(new InputStreamReader(System.in));\n        // Write your solution here\n    }\n}\n'
  },
  go: {
    key: 'go',
    label: 'Go 1.26',
    compiler: 'go-1.26',
    monacoLanguage: 'go',
    defaultStarter: 'package main\n\nimport (\n\t"bufio"\n\t"fmt"\n\t"os"\n)\n\nfunc main() {\n\tin := bufio.NewReader(os.Stdin)\n\t_ = in\n\tfmt.Println()\n}\n'
  },
  rust: {
    key: 'rust',
    label: 'Rust 1.93',
    compiler: 'rust-1.93',
    monacoLanguage: 'rust',
    defaultStarter: 'use std::io::{self, Read};\n\nfn main() {\n    let mut input = String::new();\n    io::stdin().read_to_string(&mut input).unwrap();\n    // Write your solution here\n}\n'
  }
});

const COMPILER_TO_LANGUAGE = Object.freeze(
  Object.values(SUPPORTED_LANGUAGES).reduce((acc, item) => {
    acc[item.compiler] = item;
    return acc;
  }, {})
);

const ONLINECOMPILER_ENV_KEYS = Object.freeze([
  'ONLINECOMPILER_API_URL',
  'ONLINECOMPILER_API_KEY',
  'ONLINECOMPILER_REQUEST_TIMEOUT_MS',
  'ONLINECOMPILER_MONTHLY_QUOTA',
  'ONLINECOMPILER_DAILY_LIMIT',
  'ONLINECOMPILER_QUOTA_TIMEZONE',
  'ONLINECOMPILER_QUOTA_STALE_MS',
  'ONLINECOMPILER_MAX_OPEN_RESERVATIONS',
  'ONLINECOMPILER_MAX_LEDGER_ENTRIES',
  'ONLINECOMPILER_EVIDENCE_LOOKBACK_MS',
  'ONLINECOMPILER_UNCERTAIN_GRACE_MS',
  'ONLINECOMPILER_UNCERTAIN_AUTO_SETTLE',
  'ONLINECOMPILER_BILLING_SEMANTICS_VERIFIED',
  'ONLINECOMPILER_VERIFIED_4XX_ZERO_BILL',
  'ONLINECOMPILER_VERIFIED_SKIPPED_ZERO_BILL'
]);

const createHttpError = (statusCode, message, code = null, details = undefined) => {
  const err = new Error(message);
  err.statusCode = statusCode;
  if (code) err.code = code;
  if (details !== undefined) err.details = details;
  return err;
};

class CodingConfigError extends Error {
  constructor(message) {
    super(message);
    this.name = 'CodingConfigError';
    this.statusCode = 500;
    this.code = 'CODING_CONFIG_ERROR';
  }
}

const parseStrictInt = (rawEnv, key, { min = null, max = null } = {}) => {
  const raw = rawEnv[key];
  if (raw === undefined || raw === null || String(raw).trim() === '') {
    throw new CodingConfigError(`Missing required integer configuration: ${key}`);
  }
  const trimmed = String(raw).trim();
  if (!/^\d+$/.test(trimmed)) {
    throw new CodingConfigError(`Invalid integer configuration for ${key}: "${trimmed}"`);
  }
  const value = Number(trimmed);
  if (!Number.isSafeInteger(value)) {
    throw new CodingConfigError(`Out-of-range safe integer for ${key}: "${trimmed}"`);
  }
  if (min !== null && value < min) {
    throw new CodingConfigError(`${key} must be >= ${min} (got ${value})`);
  }
  if (max !== null && value > max) {
    throw new CodingConfigError(`${key} must be <= ${max} (got ${value})`);
  }
  return value;
};

const parseStrictBoolean = (rawEnv, key, { required = false, defaultValue = false } = {}) => {
  const raw = rawEnv[key];
  if (raw === undefined || raw === null || String(raw).trim() === '') {
    if (required) {
      throw new CodingConfigError(`Missing required boolean configuration: ${key}`);
    }
    return defaultValue;
  }
  const normalized = String(raw).trim().toLowerCase();
  if (normalized === 'true') return true;
  if (normalized === 'false') return false;
  throw new CodingConfigError(`${key} must be strictly "true" or "false" (got "${raw}")`);
};

const hasAnyOnlineCompilerEnv = (rawEnv) => {
  return ONLINECOMPILER_ENV_KEYS.some((key) => {
    const val = rawEnv[key];
    return val !== undefined && val !== null && String(val).trim() !== '';
  });
};

/**
 * Validates all OnlineCompiler.io and quota ledger settings with zero silent defaults.
 * In non-production when no ONLINECOMPILER_* variables are present and strict !== true,
 * returns configured=false so read-only / unrelated module routes can boot cleanly while
 * execution routes fail closed with 503 SERVICE_UNAVAILABLE.
 */
const validateCodingConfig = (rawEnv = process.env, options = {}) => {
  const nodeEnv = rawEnv.NODE_ENV || 'development';
  const isProd = nodeEnv === 'production';
  const anyPresent = hasAnyOnlineCompilerEnv(rawEnv);
  const mustValidate = Boolean(options.strict || isProd || anyPresent);

  if (!mustValidate) {
    return Object.freeze({
      nodeEnv,
      configured: false,
      apiKeyConfigured: false,
      executionEnabled: false,
      reason: 'ONLINECOMPILER_ENV_NOT_CONFIGURED'
    });
  }

  // 1. API URL
  const rawUrl = rawEnv.ONLINECOMPILER_API_URL ? String(rawEnv.ONLINECOMPILER_API_URL).trim() : '';
  if (!rawUrl) {
    throw new CodingConfigError('Missing required configuration: ONLINECOMPILER_API_URL');
  }
  let parsedUrl;
  try {
    parsedUrl = new URL(rawUrl);
  } catch {
    throw new CodingConfigError(`Invalid URL in ONLINECOMPILER_API_URL: "${rawUrl}"`);
  }
  if (parsedUrl.protocol !== 'https:' && parsedUrl.protocol !== 'http:') {
    throw new CodingConfigError(`ONLINECOMPILER_API_URL must use http or https protocol`);
  }
  if (isProd && parsedUrl.protocol !== 'https:') {
    throw new CodingConfigError('ONLINECOMPILER_API_URL must use https: in production');
  }
  const apiUrl = parsedUrl.origin + parsedUrl.pathname.replace(/\/+$/, '');

  // 2. API Key (never logged in error messages)
  const apiKey = rawEnv.ONLINECOMPILER_API_KEY ? String(rawEnv.ONLINECOMPILER_API_KEY).trim() : '';
  const apiKeyConfigured = apiKey.length > 0;
  if ((isProd || options.requireApiKey) && !apiKeyConfigured) {
    throw new CodingConfigError('Missing required configuration: ONLINECOMPILER_API_KEY');
  }

  // 3. Quota limits & timezone
  const monthlyQuota = parseStrictInt(rawEnv, 'ONLINECOMPILER_MONTHLY_QUOTA', { min: 1 });
  const dailyLimit = parseStrictInt(rawEnv, 'ONLINECOMPILER_DAILY_LIMIT', {
    min: 1,
    max: monthlyQuota
  });

  const timeZone = rawEnv.ONLINECOMPILER_QUOTA_TIMEZONE
    ? String(rawEnv.ONLINECOMPILER_QUOTA_TIMEZONE).trim()
    : '';
  if (!timeZone) {
    throw new CodingConfigError('Missing required configuration: ONLINECOMPILER_QUOTA_TIMEZONE');
  }
  try {
    new Intl.DateTimeFormat('en-CA', { timeZone }).format(new Date());
  } catch {
    throw new CodingConfigError(`Invalid IANA timezone in ONLINECOMPILER_QUOTA_TIMEZONE: "${timeZone}"`);
  }

  // 4. Timeouts & sweeper windows
  const requestTimeoutMs = parseStrictInt(rawEnv, 'ONLINECOMPILER_REQUEST_TIMEOUT_MS', {
    min: 1000,
    max: 60000
  });
  const staleMs = parseStrictInt(rawEnv, 'ONLINECOMPILER_QUOTA_STALE_MS', {
    min: 4 * requestTimeoutMs
  });

  // 5. Dual capacity caps (inFlightCount and ledgerEntryCount)
  const maxOpenReservations = parseStrictInt(rawEnv, 'ONLINECOMPILER_MAX_OPEN_RESERVATIONS', {
    min: 1,
    max: 2000
  });
  const maxLedgerEntries = parseStrictInt(rawEnv, 'ONLINECOMPILER_MAX_LEDGER_ENTRIES', {
    min: maxOpenReservations,
    max: 5000
  });

  const evidenceLookbackMs = parseStrictInt(rawEnv, 'ONLINECOMPILER_EVIDENCE_LOOKBACK_MS', {
    min: staleMs
  });
  const uncertainGraceMs = parseStrictInt(rawEnv, 'ONLINECOMPILER_UNCERTAIN_GRACE_MS', {
    min: 3600000
  });

  // 6. Conservative billing locks
  const uncertainAutoSettle = parseStrictBoolean(rawEnv, 'ONLINECOMPILER_UNCERTAIN_AUTO_SETTLE', {
    required: true
  });
  const billingSemanticsVerified = parseStrictBoolean(
    rawEnv,
    'ONLINECOMPILER_BILLING_SEMANTICS_VERIFIED',
    { required: false, defaultValue: false }
  );
  const verified4xxZeroBill = parseStrictBoolean(rawEnv, 'ONLINECOMPILER_VERIFIED_4XX_ZERO_BILL', {
    required: false,
    defaultValue: false
  });
  const verifiedSkippedZeroBill = parseStrictBoolean(
    rawEnv,
    'ONLINECOMPILER_VERIFIED_SKIPPED_ZERO_BILL',
    { required: false, defaultValue: false }
  );

  if (
    (uncertainAutoSettle || verified4xxZeroBill || verifiedSkippedZeroBill) &&
    !billingSemanticsVerified
  ) {
    throw new CodingConfigError(
      'ONLINECOMPILER_BILLING_SEMANTICS_VERIFIED=true is required before enabling ONLINECOMPILER_UNCERTAIN_AUTO_SETTLE, ONLINECOMPILER_VERIFIED_4XX_ZERO_BILL, or ONLINECOMPILER_VERIFIED_SKIPPED_ZERO_BILL'
    );
  }

  return Object.freeze({
    nodeEnv,
    configured: true,
    apiKeyConfigured,
    executionEnabled: apiKeyConfigured,
    reason: apiKeyConfigured ? null : 'MISSING_ONLINECOMPILER_API_KEY',
    apiUrl,
    apiKey,
    monthlyQuota,
    dailyLimit,
    timeZone,
    requestTimeoutMs,
    staleMs,
    maxOpenReservations,
    maxLedgerEntries,
    evidenceLookbackMs,
    uncertainGraceMs,
    uncertainAutoSettle,
    billingSemanticsVerified,
    verified4xxZeroBill,
    verifiedSkippedZeroBill
  });
};

let configOverride = null;

const setCodingConfigOverride = (overrideEnvOrNull) => {
  if (overrideEnvOrNull === null) {
    configOverride = null;
    return null;
  }
  configOverride = validateCodingConfig(overrideEnvOrNull, { strict: true });
  return configOverride;
};

const getCodingConfig = (options = {}) => {
  if (configOverride) {
    if (options.requireApiKey && !configOverride.apiKeyConfigured) {
      throw createHttpError(
        503,
        'Code execution service is not configured (missing API key)',
        'EXECUTION_NOT_CONFIGURED'
      );
    }
    return configOverride;
  }
  const cfg = validateCodingConfig(process.env, options);
  if (options.requireConfigured && !cfg.configured) {
    throw createHttpError(
      503,
      'Code execution quota configuration is not initialized',
      'EXECUTION_NOT_CONFIGURED'
    );
  }
  if (options.requireApiKey && !cfg.apiKeyConfigured) {
    throw createHttpError(
      503,
      'Code execution service is temporarily unavailable (API key not configured)',
      'EXECUTION_NOT_CONFIGURED'
    );
  }
  return cfg;
};

const resolveLanguage = (langOrCompiler) => {
  if (!langOrCompiler || typeof langOrCompiler !== 'string') return null;
  const trimmed = langOrCompiler.trim().toLowerCase();
  if (SUPPORTED_LANGUAGES[trimmed]) return SUPPORTED_LANGUAGES[trimmed];
  if (COMPILER_TO_LANGUAGE[trimmed]) return COMPILER_TO_LANGUAGE[trimmed];
  return null;
};

module.exports = {
  SUPPORTED_LANGUAGES,
  COMPILER_TO_LANGUAGE,
  ONLINECOMPILER_ENV_KEYS,
  CodingConfigError,
  createHttpError,
  validateCodingConfig,
  setCodingConfigOverride,
  getCodingConfig,
  resolveLanguage
};
