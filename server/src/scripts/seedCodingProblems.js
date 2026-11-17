const crypto = require('crypto');
const mongoose = require('mongoose');
const dotenv = require('dotenv');
const path = require('path');

const User = require('../models/User');
const { Problem } = require('../modules/coding/models');
const { SUPPORTED_LANGUAGES } = require('../modules/coding/config/codingConfig');
const {
  MIN_SUBMISSION_TESTS,
  MAX_SUBMISSION_TESTS,
  MAX_CODE_BYTES,
  MAX_INPUT_BYTES
} = require('../modules/coding/services/codeExecutionService');
const { CODING_PROBLEM_BANK } = require('../modules/coding/data/codingProblemBank');

const ALLOWED_DEFAULT_ENVS = new Set(['development', 'test']);

/**
 * Enforces explicit environment selection before seeding:
 * - Allows 'development' and 'test' when explicitly set.
 * - Rejects missing/unknown NODE_ENV values.
 * - Blocks 'production' unless BOTH allowProduction=true AND ALLOW_CODING_SEED_IN_PRODUCTION='true'.
 */
const assertSafeSeedEnvironment = (rawEnv = process.env, options = {}) => {
  const nodeEnv = String(rawEnv.NODE_ENV || '').trim().toLowerCase();

  if (!nodeEnv) {
    const err = new Error(
      'Refusing to seed coding problems: NODE_ENV must be explicitly set to "development" or "test".'
    );
    err.code = 'SEED_ENV_REQUIRED';
    throw err;
  }

  if (nodeEnv === 'production') {
    const envOptIn = String(rawEnv.ALLOW_CODING_SEED_IN_PRODUCTION || '').trim().toLowerCase() === 'true';
    if (!options.allowProduction || !envOptIn) {
      const err = new Error(
        'Refusing to seed coding problems in production without explicit opt-in (--allow-production and ALLOW_CODING_SEED_IN_PRODUCTION=true).'
      );
      err.code = 'SEED_PRODUCTION_BLOCKED';
      throw err;
    }
    return nodeEnv;
  }

  if (!ALLOWED_DEFAULT_ENVS.has(nodeEnv)) {
    const err = new Error(
      `Refusing to seed coding problems in unrecognized NODE_ENV="${nodeEnv}". Expected "development" or "test".`
    );
    err.code = 'SEED_ENV_UNSUPPORTED';
    throw err;
  }

  return nodeEnv;
};

const validateSeedProblemDefinition = (def) => {
  if (!def.title || !def.slug || !def.description || !def.inputFormat || !def.outputFormat || !def.constraints) {
    throw new Error(`Seed problem "${def.slug || def.title}" is missing required statement metadata`);
  }
  if (!['EASY', 'MEDIUM', 'HARD'].includes(def.difficulty)) {
    throw new Error(`Seed problem "${def.slug}" has invalid difficulty "${def.difficulty}"`);
  }
  if (!Array.isArray(def.sampleCases) || def.sampleCases.length < 2 || def.sampleCases.length > 3) {
    throw new Error(`Seed problem "${def.slug}" must define 2 to 3 sampleCases`);
  }
  if (
    !Array.isArray(def.testCases) ||
    def.testCases.length < MIN_SUBMISSION_TESTS ||
    def.testCases.length > MAX_SUBMISSION_TESTS
  ) {
    throw new Error(
      `Seed problem "${def.slug}" must define ${MIN_SUBMISSION_TESTS}..${MAX_SUBMISSION_TESTS} testCases`
    );
  }
  if (!def.testCases.some((tc) => tc.hidden === true)) {
    throw new Error(`Seed problem "${def.slug}" must include hidden judge testCases`);
  }
  for (const tc of def.testCases) {
    if (
      Buffer.byteLength(tc.input || '', 'utf8') > MAX_INPUT_BYTES ||
      Buffer.byteLength(tc.expectedOutput || '', 'utf8') > MAX_INPUT_BYTES
    ) {
      throw new Error(`Seed problem "${def.slug}" has a testCase exceeding 100 KB`);
    }
  }
  for (const lang of def.supportedLanguages) {
    if (!SUPPORTED_LANGUAGES[lang]) {
      throw new Error(`Seed problem "${def.slug}" references unsupported language "${lang}"`);
    }
    if (!def.starterCode || typeof def.starterCode[lang] !== 'string' || !def.starterCode[lang].trim()) {
      throw new Error(`Seed problem "${def.slug}" is missing starterCode for "${lang}"`);
    }
  }
  const refEntries = Object.entries(def.referenceSolutions || {});
  if (refEntries.length === 0) {
    throw new Error(`Seed problem "${def.slug}" must define at least one trusted reference solution`);
  }
  for (const [lang, code] of refEntries) {
    if (!SUPPORTED_LANGUAGES[lang]) {
      throw new Error(`Seed problem "${def.slug}" referenceSolutions uses unsupported language "${lang}"`);
    }
    if (typeof code !== 'string' || !code.trim() || Buffer.byteLength(code, 'utf8') > MAX_CODE_BYTES) {
      throw new Error(`Seed problem "${def.slug}" has invalid referenceSolutions.${lang}`);
    }
  }
};

const canonicalizeProblemFields = (docOrDef) =>
  JSON.stringify({
    title: docOrDef.title,
    slug: docOrDef.slug,
    description: docOrDef.description || '',
    inputFormat: docOrDef.inputFormat || '',
    outputFormat: docOrDef.outputFormat || '',
    constraints: docOrDef.constraints || '',
    difficulty: docOrDef.difficulty,
    tags: Array.isArray(docOrDef.tags) ? [...docOrDef.tags] : [],
    scope: docOrDef.scope || 'GLOBAL',
    institutionId: docOrDef.institutionId ? String(docOrDef.institutionId) : null,
    status: docOrDef.status || 'PUBLISHED',
    checker: docOrDef.checker || 'trim',
    timeLimitSeconds: docOrDef.timeLimitSeconds ?? 2,
    memoryLimitMb: docOrDef.memoryLimitMb ?? 256,
    supportedLanguages: Array.isArray(docOrDef.supportedLanguages)
      ? [...docOrDef.supportedLanguages]
      : [],
    starterCode: Object.keys(docOrDef.starterCode || {})
      .sort()
      .reduce((acc, k) => {
        acc[k] = docOrDef.starterCode[k];
        return acc;
      }, {}),
    sampleCases: Array.isArray(docOrDef.sampleCases)
      ? docOrDef.sampleCases.map((sc) => ({
          input: sc.input || '',
          expectedOutput: sc.expectedOutput,
          explanation: sc.explanation || ''
        }))
      : [],
    testCases: Array.isArray(docOrDef.testCases)
      ? docOrDef.testCases.map((tc) => ({
          input: tc.input || '',
          expectedOutput: tc.expectedOutput,
          hidden: Boolean(tc.hidden),
          weight: tc.weight ?? 1
        }))
      : [],
    referenceSolutions: Object.keys(docOrDef.referenceSolutions || {})
      .sort()
      .reduce((acc, k) => {
        acc[k] = docOrDef.referenceSolutions[k];
        return acc;
      }, {}),
    sourceAttribution: docOrDef.sourceAttribution || ''
  });

const resolveSeedOwnerId = async (ownerUserId = null) => {
  if (ownerUserId) return ownerUserId;

  const existingAdmin = await User.findOne({ platformRole: 'PLATFORM_ADMIN', status: 'ACTIVE' })
    .select('_id')
    .lean();
  if (existingAdmin) return existingAdmin._id;

  let curator = await User.findOne({ email: 'coding-curator@spaceone.edu' }).select('_id').lean();
  if (!curator) {
    const randomSecret = crypto.randomBytes(24).toString('hex');
    const created = await User.create({
      name: 'SpaceOne Problem Curator',
      email: 'coding-curator@spaceone.edu',
      passwordHash: await User.hashPassword(randomSecret),
      platformRole: 'PLATFORM_ADMIN',
      status: 'ACTIVE',
      bio: 'System author account for curated global coding challenges'
    });
    curator = { _id: created._id };
  }
  return curator._id;
};

/**
 * Idempotently seeds or updates the 20-problem Module 3 Coding Bank without deleting
 * unrelated problems, user-authored drafts, or learner submissions.
 */
const seedCodingProblems = async (options = {}) => {
  const {
    rawEnv = process.env,
    allowProduction = false,
    ownerUserId = null,
    problems = CODING_PROBLEM_BANK,
    logger = console
  } = options;

  assertSafeSeedEnvironment(rawEnv, { allowProduction });

  for (const def of problems) {
    validateSeedProblemDefinition(def);
  }

  const authorId = await resolveSeedOwnerId(ownerUserId);

  let created = 0;
  let updated = 0;
  let unchanged = 0;
  const now = new Date();

  for (const def of problems) {
    const desired = {
      title: def.title,
      slug: def.slug,
      description: def.description,
      inputFormat: def.inputFormat,
      outputFormat: def.outputFormat,
      constraints: def.constraints,
      difficulty: def.difficulty,
      tags: [...def.tags],
      scope: 'GLOBAL',
      institutionId: null,
      status: def.status || 'PUBLISHED',
      checker: def.checker || 'trim',
      timeLimitSeconds: def.timeLimitSeconds ?? 2,
      memoryLimitMb: def.memoryLimitMb ?? 256,
      supportedLanguages: [...def.supportedLanguages],
      starterCode: { ...def.starterCode },
      sampleCases: def.sampleCases.map((sc) => ({ ...sc })),
      testCases: def.testCases.map((tc) => ({ ...tc })),
      referenceSolutions: { ...def.referenceSolutions },
      sourceAttribution: def.sourceAttribution || ''
    };

    const existing = await Problem.findOne({ slug: desired.slug }).select(
      '+testCases +referenceSolutions'
    );

    if (!existing) {
      await Problem.create({
        ...desired,
        createdBy: authorId,
        publishedBy: desired.status === 'PUBLISHED' ? authorId : null,
        publishedAt: desired.status === 'PUBLISHED' ? now : null
      });
      created += 1;
      continue;
    }

    if (canonicalizeProblemFields(existing) === canonicalizeProblemFields(desired)) {
      unchanged += 1;
      continue;
    }

    existing.title = desired.title;
    existing.description = desired.description;
    existing.inputFormat = desired.inputFormat;
    existing.outputFormat = desired.outputFormat;
    existing.constraints = desired.constraints;
    existing.difficulty = desired.difficulty;
    existing.tags = desired.tags;
    existing.scope = desired.scope;
    existing.institutionId = desired.institutionId;
    existing.status = desired.status;
    existing.checker = desired.checker;
    existing.timeLimitSeconds = desired.timeLimitSeconds;
    existing.memoryLimitMb = desired.memoryLimitMb;
    existing.supportedLanguages = desired.supportedLanguages;
    existing.starterCode = desired.starterCode;
    existing.markModified('starterCode');
    existing.sampleCases = desired.sampleCases;
    existing.testCases = desired.testCases;
    existing.referenceSolutions = desired.referenceSolutions;
    existing.markModified('referenceSolutions');
    existing.sourceAttribution = desired.sourceAttribution;
    if (desired.status === 'PUBLISHED' && !existing.publishedAt) {
      existing.publishedBy = authorId;
      existing.publishedAt = now;
    }

    await existing.save();
    updated += 1;
  }

  const summary = {
    created,
    updated,
    unchanged,
    total: problems.length
  };

  if (logger && typeof logger.log === 'function') {
    logger.log(
      `[CodingSeed] 20-problem bank summary — created: ${created}, updated: ${updated}, unchanged: ${unchanged} (total managed: ${problems.length})`
    );
  }

  return summary;
};

const runCli = async () => {
  dotenv.config({ path: path.resolve(__dirname, '../../../.env') });
  dotenv.config();

  const allowProduction = process.argv.includes('--allow-production');
  let exitCode = 0;

  try {
    const nodeEnv = assertSafeSeedEnvironment(process.env, { allowProduction });
    const mongoUri =
      nodeEnv === 'test'
        ? process.env.TEST_MONGODB_URI || process.env.MONGODB_URI
        : process.env.MONGODB_URI;

    if (!mongoUri) {
      throw new Error('Missing MONGODB_URI (or TEST_MONGODB_URI) for coding problem seed.');
    }

    console.log(`[CodingSeed] Environment="${nodeEnv}". Connecting to MongoDB...`);
    await mongoose.connect(mongoUri, { serverSelectionTimeoutMS: 10000 });
    await seedCodingProblems({
      rawEnv: process.env,
      allowProduction,
      logger: console
    });
  } catch (err) {
    console.error(`[CodingSeed Error] ${err.message}`);
    exitCode = 1;
  } finally {
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }
    process.exit(exitCode);
  }
};

if (require.main === module) {
  runCli();
}

module.exports = {
  assertSafeSeedEnvironment,
  validateSeedProblemDefinition,
  seedCodingProblems
};
