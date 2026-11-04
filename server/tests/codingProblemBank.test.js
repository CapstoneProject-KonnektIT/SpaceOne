const { test, describe, before, after } = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const supertest = require('supertest');

const TEST_DB_URI = process.env.TEST_MONGODB_URI
  ? `${process.env.TEST_MONGODB_URI}_coding_bank`
  : 'mongodb://localhost:27017/spaceone_coding_bank_test';

process.env.JWT_ACCESS_SECRET = 'test-jwt-secret-min-32-chars-for-testing';
process.env.NODE_ENV = 'test';

const app = require('../src/app');
const request = supertest(app);

const User = require('../src/models/User');
const {
  Problem,
  Submission,
  ProviderUsage
} = require('../src/modules/coding/models');
const codingFacade = require('../src/modules/coding');
const {
  SUPPORTED_LANGUAGES,
  setCodingConfigOverride
} = require('../src/modules/coding/config/codingConfig');
const { setProviderTransport } = require('../src/modules/coding/services/codeExecutionService');
const { clearSubmissionDebounceCache } = require('../src/modules/coding/services/submissionService');
const {
  CODING_PROBLEM_BANK,
  CODING_BANK_SLUGS
} = require('../src/modules/coding/data/codingProblemBank');
const {
  assertSafeSeedEnvironment,
  seedCodingProblems
} = require('../src/scripts/seedCodingProblems');
const { generateAccessToken } = require('../src/utils/tokenUtils');
const {
  runJavaScriptInVm,
  detectLocalPython,
  runPythonBatch,
  outputsMatch,
  createLocalJudgeTransport
} = require('./helpers/localCodeHarness');

const TEST_BANK_ENV = Object.freeze({
  NODE_ENV: 'test',
  ONLINECOMPILER_API_URL: 'https://api.onlinecompiler.io',
  ONLINECOMPILER_API_KEY: 'mock-test-only-api-key',
  ONLINECOMPILER_REQUEST_TIMEOUT_MS: '5000',
  ONLINECOMPILER_MONTHLY_QUOTA: '5000',
  ONLINECOMPILER_DAILY_LIMIT: '1000',
  ONLINECOMPILER_QUOTA_TIMEZONE: 'Asia/Kolkata',
  ONLINECOMPILER_QUOTA_STALE_MS: '20000',
  ONLINECOMPILER_MAX_OPEN_RESERVATIONS: '50',
  ONLINECOMPILER_MAX_LEDGER_ENTRIES: '200',
  ONLINECOMPILER_EVIDENCE_LOOKBACK_MS: '604800000',
  ONLINECOMPILER_UNCERTAIN_GRACE_MS: '3600000',
  ONLINECOMPILER_UNCERTAIN_AUTO_SETTLE: 'false',
  ONLINECOMPILER_BILLING_SEMANTICS_VERIFIED: 'false',
  ONLINECOMPILER_VERIFIED_4XX_ZERO_BILL: 'false',
  ONLINECOMPILER_VERIFIED_SKIPPED_ZERO_BILL: 'false'
});

const silentLogger = { log: () => {} };

describe('Module 3: 20-Question Coding Bank, Seeder & End-to-End Execution Suite', () => {
  let adminUser;
  let learnerUser;
  let adminToken;
  let learnerToken;

  before(async () => {
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }
    await mongoose.connect(TEST_DB_URI);
    await mongoose.connection.db.dropDatabase();

    setCodingConfigOverride(TEST_BANK_ENV);
    await codingFacade.initializeCodingModule({ rawEnv: TEST_BANK_ENV, strictConfig: true });

    [adminUser, learnerUser] = await User.create([
      {
        name: 'Bank Admin',
        email: 'bank-admin@coding.test',
        passwordHash: 'hash',
        platformRole: 'PLATFORM_ADMIN',
        status: 'ACTIVE'
      },
      {
        name: 'Bank Learner',
        email: 'bank-learner@coding.test',
        passwordHash: 'hash',
        platformRole: 'USER',
        status: 'ACTIVE'
      }
    ]);

    adminToken = generateAccessToken(adminUser);
    learnerToken = generateAccessToken(learnerUser);
  });

  after(async () => {
    setProviderTransport(null);
    setCodingConfigOverride(null);
    clearSubmissionDebounceCache();
    await mongoose.connection.db.dropDatabase();
    await mongoose.disconnect();
  });

  test('1. Seed environment guard enforces explicit development/test env and blocks production without opt-in', () => {
    assert.throws(
      () => assertSafeSeedEnvironment({}),
      (err) => err.code === 'SEED_ENV_REQUIRED'
    );
    assert.throws(
      () => assertSafeSeedEnvironment({ NODE_ENV: 'staging' }),
      (err) => err.code === 'SEED_ENV_UNSUPPORTED'
    );
    assert.throws(
      () => assertSafeSeedEnvironment({ NODE_ENV: 'production' }),
      (err) => err.code === 'SEED_PRODUCTION_BLOCKED'
    );
    assert.throws(
      () =>
        assertSafeSeedEnvironment(
          { NODE_ENV: 'production', ALLOW_CODING_SEED_IN_PRODUCTION: 'true' },
          { allowProduction: false }
        ),
      (err) => err.code === 'SEED_PRODUCTION_BLOCKED'
    );
    assert.equal(assertSafeSeedEnvironment({ NODE_ENV: 'development' }), 'development');
    assert.equal(assertSafeSeedEnvironment({ NODE_ENV: 'test' }), 'test');
    assert.equal(
      assertSafeSeedEnvironment(
        { NODE_ENV: 'production', ALLOW_CODING_SEED_IN_PRODUCTION: 'true' },
        { allowProduction: true }
      ),
      'production'
    );
  });

  test('2. Clean seed inserts exact 20 problems (10 Easy, 7 Medium, 3 Hard) and zero fake submissions', async () => {
    const firstRun = await seedCodingProblems({
      rawEnv: { NODE_ENV: 'test' },
      ownerUserId: adminUser._id,
      logger: silentLogger
    });

    assert.deepEqual(firstRun, {
      created: 20,
      updated: 0,
      unchanged: 0,
      total: 20
    });

    const totalProblems = await Problem.countDocuments({});
    assert.equal(totalProblems, 20);

    const easyCount = await Problem.countDocuments({ difficulty: 'EASY' });
    const mediumCount = await Problem.countDocuments({ difficulty: 'MEDIUM' });
    const hardCount = await Problem.countDocuments({ difficulty: 'HARD' });
    assert.equal(easyCount, 10);
    assert.equal(mediumCount, 7);
    assert.equal(hardCount, 3);

    // Never seed fake Accepted submissions or fabricated user progress
    assert.equal(await Submission.countDocuments({}), 0);
  });

  test('3. Repeated seed is idempotent, updates drifted fields cleanly, and preserves unrelated problems & submissions', async () => {
    // Immediate second run -> 0 created, 0 updated, 20 unchanged
    const secondRun = await seedCodingProblems({
      rawEnv: { NODE_ENV: 'test' },
      ownerUserId: adminUser._id,
      logger: silentLogger
    });
    assert.deepEqual(secondRun, {
      created: 0,
      updated: 0,
      unchanged: 20,
      total: 20
    });
    assert.equal(await Problem.countDocuments({}), 20);

    // Create an unrelated DRAFT problem and an unrelated PUBLISHED problem
    const customDraft = await Problem.create({
      title: 'Unrelated Instructor Draft Challenge',
      slug: 'unrelated-instructor-draft-challenge',
      description: 'Draft problem that must remain untouched by seeding.',
      inputFormat: 'One integer.',
      outputFormat: 'One integer.',
      constraints: '1 <= n <= 10',
      difficulty: 'EASY',
      tags: ['custom'],
      scope: 'GLOBAL',
      status: 'DRAFT',
      supportedLanguages: ['python'],
      starterCode: { python: SUPPORTED_LANGUAGES.python.defaultStarter },
      sampleCases: [{ input: '1\n', expectedOutput: '1', explanation: '' }],
      testCases: [
        { input: '1\n', expectedOutput: '1\n', hidden: false, weight: 1 },
        { input: '2\n', expectedOutput: '2\n', hidden: true, weight: 1 }
      ],
      createdBy: adminUser._id
    });

    // Drift 1 seeded problem's description and increment its stats to verify stats preservation
    await Problem.updateOne(
      { slug: 'sum-of-two-numbers' },
      {
        $set: { description: 'Temporarily modified description' },
        $inc: { 'stats.totalSubmissions': 3, 'stats.acceptedSubmissions': 2 }
      }
    );

    const thirdRun = await seedCodingProblems({
      rawEnv: { NODE_ENV: 'test' },
      ownerUserId: adminUser._id,
      logger: silentLogger
    });
    assert.deepEqual(thirdRun, {
      created: 0,
      updated: 1,
      unchanged: 19,
      total: 20
    });

    // Unrelated draft still exists untouched; total count is 21
    assert.equal(await Problem.countDocuments({}), 21);
    const preservedDraft = await Problem.findById(customDraft._id).lean();
    assert.ok(preservedDraft);
    assert.equal(preservedDraft.status, 'DRAFT');

    // Drifted problem description was restored while submission stats were preserved
    const restored = await Problem.findOne({ slug: 'sum-of-two-numbers' }).lean();
    assert.ok(restored.description.includes('Given two signed integers a and b'));
    assert.equal(restored.stats.totalSubmissions, 3);
    assert.equal(restored.stats.acceptedSubmissions, 2);

    // Reset stats on sum-of-two-numbers for clean downstream assertions
    await Problem.updateOne(
      { slug: 'sum-of-two-numbers' },
      { $set: { 'stats.totalSubmissions': 0, 'stats.acceptedSubmissions': 0 } }
    );
  });

  test('4. Every seeded problem has valid metadata, >=2 samples, 8 judge cases, boundary coverage, and canonical languages', async () => {
    const seededDocs = await Problem.find({ slug: { $in: CODING_BANK_SLUGS } })
      .select('+testCases +referenceSolutions')
      .lean();
    assert.equal(seededDocs.length, 20);

    const seenSlugs = new Set();
    for (const doc of seededDocs) {
      assert.ok(!seenSlugs.has(doc.slug), `Duplicate slug: ${doc.slug}`);
      seenSlugs.add(doc.slug);

      assert.ok(doc.title.length >= 3);
      assert.ok(doc.description.length >= 30);
      assert.ok(doc.inputFormat.length >= 10);
      assert.ok(doc.outputFormat.length >= 10);
      assert.ok(doc.constraints.length >= 5);
      assert.ok(Array.isArray(doc.tags) && doc.tags.length >= 2);
      assert.equal(doc.status, 'PUBLISHED');
      assert.equal(doc.scope, 'GLOBAL');
      assert.ok(doc.sourceAttribution.length > 0);

      // Samples: 2..3
      assert.ok(doc.sampleCases.length >= 2 && doc.sampleCases.length <= 3, doc.slug);
      // Judge cases: 8 meaningful cases (the documented schema maximum)
      assert.equal(doc.testCases.length, 8, `${doc.slug} must have 8 judge testCases`);
      assert.ok(doc.testCases.filter((tc) => tc.hidden).length >= 6, `${doc.slug} hidden cases`);
      assert.ok(doc.testCases.filter((tc) => !tc.hidden).length >= 2, `${doc.slug} visible cases`);

      // Supported languages must strictly match codingConfig.js keys
      for (const lang of doc.supportedLanguages) {
        assert.ok(SUPPORTED_LANGUAGES[lang], `Unknown language ${lang}`);
        assert.equal(typeof doc.starterCode[lang], 'string');
        assert.ok(doc.starterCode[lang].trim().length > 0);
      }

      // Trusted Python and JavaScript reference solutions exist & differ from starter templates
      assert.equal(typeof doc.referenceSolutions.python, 'string');
      assert.equal(typeof doc.referenceSolutions.javascript, 'string');
      assert.notEqual(doc.starterCode.python.trim(), doc.referenceSolutions.python.trim());
      assert.notEqual(doc.starterCode.javascript.trim(), doc.referenceSolutions.javascript.trim());
    }

    // Explicit boundary-case assertions on representative problems
    const bySlug = new Map(seededDocs.map((d) => [d.slug, d]));

    // Second Largest Distinct Element covers no-second-distinct -> NONE and negative values
    assert.ok(
      bySlug.get('second-largest-distinct-element').testCases.some((tc) => tc.expectedOutput.trim() === 'NONE')
    );
    // Coin change covers target = 0 -> 0, unreachable -> -1, and anti-greedy [1, 3, 4] -> 2
    const coinTests = bySlug.get('minimum-coins-to-reach-target').testCases;
    assert.ok(coinTests.some((tc) => tc.expectedOutput.trim() === '0'));
    assert.ok(coinTests.some((tc) => tc.expectedOutput.trim() === '-1'));
    assert.ok(coinTests.some((tc) => tc.input.startsWith('3 6') && tc.expectedOutput.trim() === '2'));
    // Graph BFS covers s == t -> 0 and disconnected unreachable -> -1
    const bfsTests = bySlug.get('shortest-path-unweighted-graph').testCases;
    assert.ok(bfsTests.some((tc) => tc.expectedOutput.trim() === '0'));
    assert.ok(bfsTests.some((tc) => tc.expectedOutput.trim() === '-1'));
  });

  test('5. Catalogue & detail APIs serve all 20 published problems, block DRAFT problems, and NEVER leak hidden tests or reference solutions', async () => {
    const listRes = await request
      .get('/api/v1/coding/problems?limit=50')
      .set('Authorization', `Bearer ${learnerToken}`);
    assert.equal(listRes.status, 200);

    const listedSlugs = new Set(listRes.body.data.problems.map((p) => p.slug));
    for (const slug of CODING_BANK_SLUGS) {
      assert.ok(listedSlugs.has(slug), `Published problem "${slug}" missing from catalogue`);
    }
    // Draft problem must NOT appear to ordinary learner
    assert.ok(!listedSlugs.has('unrelated-instructor-draft-challenge'));

    const listSerialized = JSON.stringify(listRes.body);
    assert.ok(!listSerialized.includes('referenceSolutions'));
    assert.ok(!listSerialized.includes('testCases'));

    // Ordinary user requesting DRAFT problem gets 404
    const draftDetailRes = await request
      .get('/api/v1/coding/problems/unrelated-instructor-draft-challenge')
      .set('Authorization', `Bearer ${learnerToken}`);
    assert.equal(draftDetailRes.status, 404);

    // Every single one of the 20 problems opens cleanly and leaks zero hidden cases or reference solutions
    for (const bankDef of CODING_PROBLEM_BANK) {
      const detailRes = await request
        .get(`/api/v1/coding/problems/${bankDef.slug}`)
        .set('Authorization', `Bearer ${learnerToken}`);
      assert.equal(detailRes.status, 200);

      const dto = detailRes.body.data.problem;
      assert.equal(dto.slug, bankDef.slug);
      assert.equal(dto.testCases, undefined);
      assert.equal(dto.referenceSolutions, undefined);
      assert.ok(dto.starterCode.python.length > 0);
      assert.ok(dto.starterCode.javascript.length > 0);
      assert.ok(dto.sampleCases.length >= 2);

      const rawJson = JSON.stringify(detailRes.body);
      assert.ok(!rawJson.includes(bankDef.referenceSolutions.javascript.trim()));
      assert.ok(!rawJson.includes(bankDef.referenceSolutions.python.trim()));
    }
  });

  test('6. All 20 JavaScript and Python reference solutions pass every sample and hidden test locally, while starter templates do not pass', () => {
    const hasPython = Boolean(detectLocalPython());

    for (const prob of CODING_PROBLEM_BANK) {
      const cases = [
        ...prob.sampleCases.map((sc, i) => ({
          label: `sample#${i}`,
          input: sc.input,
          expected: sc.expectedOutput
        })),
        ...prob.testCases.map((tc, i) => ({
          label: `test#${i}`,
          input: tc.input,
          expected: tc.expectedOutput
        }))
      ];

      // 1. JavaScript reference solution passes every sample & judge test
      for (const c of cases) {
        const jsRes = runJavaScriptInVm(prob.referenceSolutions.javascript, c.input);
        assert.equal(jsRes.kind, 'ok', `${prob.slug} JS reference failed on ${c.label}: ${jsRes.error}`);
        assert.ok(
          outputsMatch(jsRes.output, c.expected, prob.checker),
          `${prob.slug} JS output mismatch on ${c.label}: got ${JSON.stringify(jsRes.output)} vs ${JSON.stringify(c.expected)}`
        );
      }

      // 2. Unmodified JS starterCode must NOT pass all 8 judge tests
      const starterAllPass = prob.testCases.every((tc) => {
        const res = runJavaScriptInVm(prob.starterCode.javascript, tc.input);
        return res.kind === 'ok' && outputsMatch(res.output, tc.expectedOutput, prob.checker);
      });
      assert.equal(
        starterAllPass,
        false,
        `${prob.slug} starterCode must not already solve all judge testCases`
      );

      // 3. Python reference solution passes every sample & judge test when Python 3 is installed
      if (hasPython) {
        const pyBatch = runPythonBatch(
          prob.referenceSolutions.python,
          cases.map((c) => c.input)
        );
        assert.ok(!pyBatch.compileError, `${prob.slug} Python syntax error: ${pyBatch.compileError}`);
        for (let idx = 0; idx < cases.length; idx += 1) {
          const r = pyBatch.results[idx];
          assert.equal(r.kind, 'ok', `${prob.slug} Python runtime error on ${cases[idx].label}: ${r.error}`);
          assert.ok(
            outputsMatch(r.output, cases[idx].expected, prob.checker),
            `${prob.slug} Python output mismatch on ${cases[idx].label}`
          );
        }
      }
    }
  });

  test('7. End-to-end execution workflow: Run Code, Wrong Answer, Compile Error, Runtime Error, Provider Outage/Timeout, and All 20 Reference Submissions -> Progress', async () => {
    clearSubmissionDebounceCache();
    setProviderTransport(createLocalJudgeTransport());

    const seededDocs = await Problem.find({ slug: { $in: CODING_BANK_SLUGS } })
      .select('+referenceSolutions')
      .lean();
    const docBySlug = new Map(seededDocs.map((d) => [d.slug, d]));

    // 7a. Run Code against custom input on Sum of Two Numbers
    const sumProblem = docBySlug.get('sum-of-two-numbers');
    const customRunRes = await request
      .post('/api/v1/coding/run')
      .set('Authorization', `Bearer ${learnerToken}`)
      .send({
        problemId: String(sumProblem._id),
        language: 'javascript',
        code: sumProblem.referenceSolutions.javascript,
        input: '123 877\n'
      });
    assert.equal(customRunRes.status, 200);
    assert.equal(customRunRes.body.data.result.output.trim(), '1000');

    // 7b. Deliberately incorrect solution (starterCode) -> WRONG_ANSWER
    const waRes = await request
      .post('/api/v1/coding/submissions')
      .set('Authorization', `Bearer ${learnerToken}`)
      .send({
        problemId: String(sumProblem._id),
        language: 'javascript',
        code: sumProblem.starterCode.javascript
      });
    assert.equal(waRes.status, 201);
    assert.equal(waRes.body.data.submission.verdict, 'WRONG_ANSWER');
    assert.equal(waRes.body.data.submission.score, 0);

    // 7c. Invalid syntax -> COMPILE_ERROR (and conservative UNCERTAIN billing hold, 0 unverified refund)
    const ceRes = await request
      .post('/api/v1/coding/submissions')
      .set('Authorization', `Bearer ${learnerToken}`)
      .send({
        problemId: String(sumProblem._id),
        language: 'javascript',
        code: 'function broken( { console.log(1);'
      });
    assert.equal(ceRes.status, 201);
    assert.equal(ceRes.body.data.submission.verdict, 'COMPILE_ERROR');
    assert.ok(ceRes.body.data.submission.compileError.includes('SyntaxError'));

    // 7d. Runtime crash -> RUNTIME_ERROR
    const reRes = await request
      .post('/api/v1/coding/submissions')
      .set('Authorization', `Bearer ${learnerToken}`)
      .send({
        problemId: String(sumProblem._id),
        language: 'javascript',
        code: 'throw new Error("Simulated segmentation/runtime failure");'
      });
    assert.equal(reRes.status, 201);
    assert.equal(reRes.body.data.submission.verdict, 'RUNTIME_ERROR');

    // 7e. Provider timeout & HTTP 503 outage NEVER produce false ACCEPTED or WRONG_ANSWER, nor refund quota
    const activeMonthBefore = (await ProviderUsage.findOne({}).lean()).month;
    const runsBeforeTimeout = (await ProviderUsage.findById(activeMonthBefore).lean()).monthlyRuns;

    setProviderTransport(async () => {
      const timeoutErr = new Error('Provider request timed out');
      timeoutErr.name = 'AbortError';
      return { error: timeoutErr };
    });

    const timeoutSubRes = await request
      .post('/api/v1/coding/submissions')
      .set('Authorization', `Bearer ${learnerToken}`)
      .send({
        problemId: String(sumProblem._id),
        language: 'javascript',
        code: 'console.log("timeout check");'
      });
    assert.equal(timeoutSubRes.status, 201);
    assert.equal(timeoutSubRes.body.data.submission.verdict, 'EXECUTION_UNCERTAIN');
    assert.notEqual(timeoutSubRes.body.data.submission.verdict, 'ACCEPTED');
    assert.notEqual(timeoutSubRes.body.data.submission.verdict, 'WRONG_ANSWER');

    // Quota reserved all 8 runs conservatively with 0 refund on timeout
    const usageAfterTimeout = await ProviderUsage.findById(activeMonthBefore).lean();
    assert.equal(usageAfterTimeout.monthlyRuns - runsBeforeTimeout, 8);

    setProviderTransport(async () => ({
      status: 503,
      body: { error: 'Upstream gateway unavailable' }
    }));

    const outageRunRes = await request
      .post('/api/v1/coding/run')
      .set('Authorization', `Bearer ${learnerToken}`)
      .send({
        problemId: String(sumProblem._id),
        language: 'javascript',
        code: 'console.log(1);',
        input: '1 2\n'
      });
    assert.equal(outageRunRes.status, 503);
    assert.equal(outageRunRes.body.code, 'EXECUTION_PROVIDER_UNAVAILABLE');

    // 7f. Defense-in-depth: even if provider echoes hidden: false on a DB-hidden test, output is still stripped
    setProviderTransport(async ({ payload }) => ({
      status: 200,
      body: {
        verdict: 'wrong_answer',
        score: 0,
        passed: 0,
        total: payload.tests.length,
        compile_error: null,
        tests: payload.tests.map((_, idx) => ({
          verdict: 'wrong_answer',
          hidden: false, // Misbehaving provider echoing hidden=false on all 8 tests!
          time: 0.01,
          memory: 4000,
          exit_code: 0,
          output: `SECRET_STDOUT_TEST_${idx}`,
          error: `SECRET_STDERR_TEST_${idx}`,
          truncated: false
        }))
      }
    }));

    const defenseRes = await request
      .post('/api/v1/coding/submissions')
      .set('Authorization', `Bearer ${learnerToken}`)
      .send({
        problemId: String(sumProblem._id),
        language: 'javascript',
        code: 'console.log("defense check");'
      });
    assert.equal(defenseRes.status, 201);
    const defenseJson = JSON.stringify(defenseRes.body);
    // Tests 2..7 are hidden in DB -> must still be sanitized!
    assert.equal(defenseRes.body.data.submission.testResults[2].hidden, true);
    assert.equal(defenseRes.body.data.submission.testResults[2].output, undefined);
    assert.ok(!defenseJson.includes('SECRET_STDOUT_TEST_2'));
    assert.ok(!defenseJson.includes('SECRET_STDERR_TEST_2'));

    // 7g. Submit trusted reference solutions across ALL 20 problems through full API & Judge!
    setProviderTransport(createLocalJudgeTransport());
    const hasPython = Boolean(detectLocalPython());

    for (let i = 0; i < CODING_PROBLEM_BANK.length; i += 1) {
      const slug = CODING_PROBLEM_BANK[i].slug;
      const doc = docBySlug.get(slug);
      // Alternate Python and JavaScript when Python 3 is locally available so both compilers are exercised end-to-end
      const lang = hasPython && i % 2 === 0 ? 'python' : 'javascript';
      const code = doc.referenceSolutions[lang];

      const subRes = await request
        .post('/api/v1/coding/submissions')
        .set('Authorization', `Bearer ${learnerToken}`)
        .send({
          problemId: String(doc._id),
          language: lang,
          code
        });

      assert.equal(subRes.status, 201, `Submission HTTP failed on ${slug}`);
      assert.equal(
        subRes.body.data.submission.verdict,
        'ACCEPTED',
        `Expected ACCEPTED on ${slug} (${lang}), got ${subRes.body.data.submission.verdict}`
      );
      assert.equal(subRes.body.data.submission.passedCount, 8);
      assert.equal(subRes.body.data.submission.totalCount, 8);
      assert.equal(subRes.body.data.submission.score, 100);
    }

    // 7h. Submission history & progress tracking reflect all 20 solved problems (10 Easy, 7 Medium, 3 Hard)
    const historyRes = await request
      .get('/api/v1/coding/submissions/me?limit=50')
      .set('Authorization', `Bearer ${learnerToken}`);
    assert.equal(historyRes.status, 200);
    assert.equal(historyRes.body.data.meta.total, 25); // 5 negative/failure tests + 20 AC submissions

    const progressRes = await request
      .get('/api/v1/coding/progress/me')
      .set('Authorization', `Bearer ${learnerToken}`);
    assert.equal(progressRes.status, 200);
    assert.equal(progressRes.body.data.totalSolved, 20);
    assert.deepEqual(progressRes.body.data.solvedByDifficulty, {
      EASY: 10,
      MEDIUM: 7,
      HARD: 3
    });

    // Ledger conservation invariant holds after all runs, failures, and 20 full submissions
    const conservation = await codingFacade.verifyLedgerConservation(activeMonthBefore);
    assert.equal(conservation.valid, true, conservation.violations.join('; '));
  });
});
