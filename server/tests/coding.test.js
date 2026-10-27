const { test, describe, before, after } = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const supertest = require('supertest');

const TEST_DB_URI = process.env.TEST_MONGODB_URI
  ? `${process.env.TEST_MONGODB_URI}_coding_api`
  : 'mongodb://localhost:27017/spaceone_coding_integration_test';

process.env.JWT_ACCESS_SECRET = 'test-jwt-secret-min-32-chars-for-testing';
process.env.NODE_ENV = 'test';

const app = require('../src/app');
const request = supertest(app);

const User = require('../src/models/User');
const Institution = require('../src/models/Institution');
const InstitutionMembership = require('../src/models/InstitutionMembership');
const {
  Problem,
  Submission,
  ProviderUsage,
  ExecutionReservation,
  QuotaDiscrepancy
} = require('../src/modules/coding/models');
const codingFacade = require('../src/modules/coding');
const { setCodingConfigOverride } = require('../src/modules/coding/config/codingConfig');
const { setProviderTransport } = require('../src/modules/coding/services/codeExecutionService');
const { clearSubmissionDebounceCache } = require('../src/modules/coding/services/submissionService');
const { onActivity } = require('../src/events');
const { generateAccessToken } = require('../src/utils/tokenUtils');

const TEST_CODING_ENV = Object.freeze({
  NODE_ENV: 'test',
  ONLINECOMPILER_API_URL: 'https://api.onlinecompiler.io',
  ONLINECOMPILER_API_KEY: 'super-secret-backend-only-key',
  ONLINECOMPILER_REQUEST_TIMEOUT_MS: '5000',
  ONLINECOMPILER_MONTHLY_QUOTA: '500',
  ONLINECOMPILER_DAILY_LIMIT: '100',
  ONLINECOMPILER_QUOTA_TIMEZONE: 'Asia/Kolkata',
  ONLINECOMPILER_QUOTA_STALE_MS: '20000',
  ONLINECOMPILER_MAX_OPEN_RESERVATIONS: '20',
  ONLINECOMPILER_MAX_LEDGER_ENTRIES: '100',
  ONLINECOMPILER_EVIDENCE_LOOKBACK_MS: '604800000',
  ONLINECOMPILER_UNCERTAIN_GRACE_MS: '3600000',
  ONLINECOMPILER_UNCERTAIN_AUTO_SETTLE: 'false',
  ONLINECOMPILER_BILLING_SEMANTICS_VERIFIED: 'false',
  ONLINECOMPILER_VERIFIED_4XX_ZERO_BILL: 'false',
  ONLINECOMPILER_VERIFIED_SKIPPED_ZERO_BILL: 'false'
});

describe('Module 3: Coding & Competitive Programming API & Security Integration Tests', () => {
  let platformAdmin;
  let instAdmin;
  let teacherUser;
  let studentUser;
  let outsiderUser;

  let platformAdminToken;
  let instAdminToken;
  let teacherToken;
  let studentToken;
  let outsiderToken;

  let institution;
  let globalProblemId;
  let instProblemId;

  const emittedEvents = [];

  before(async () => {
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }
    await mongoose.connect(TEST_DB_URI);
    await mongoose.connection.db.dropDatabase();

    setCodingConfigOverride(TEST_CODING_ENV);
    await codingFacade.initializeCodingModule({ rawEnv: TEST_CODING_ENV, strictConfig: true });

    onActivity('coding.code.executed', (ev) => emittedEvents.push(ev));
    onActivity('coding.submission.completed', (ev) => emittedEvents.push(ev));
    onActivity('coding.problem.solved', (ev) => emittedEvents.push(ev));

    [platformAdmin, instAdmin, teacherUser, studentUser, outsiderUser] = await User.create([
      {
        name: 'Platform Admin',
        email: 'padmin@coding.test',
        passwordHash: 'hash',
        platformRole: 'PLATFORM_ADMIN',
        status: 'ACTIVE'
      },
      {
        name: 'Inst Admin',
        email: 'iadmin@coding.test',
        passwordHash: 'hash',
        platformRole: 'USER',
        status: 'ACTIVE'
      },
      {
        name: 'CS Teacher',
        email: 'teacher@coding.test',
        passwordHash: 'hash',
        platformRole: 'USER',
        status: 'ACTIVE'
      },
      {
        name: 'Campus Student',
        email: 'student@coding.test',
        passwordHash: 'hash',
        platformRole: 'USER',
        status: 'ACTIVE'
      },
      {
        name: 'Outsider User',
        email: 'outsider@coding.test',
        passwordHash: 'hash',
        platformRole: 'USER',
        status: 'ACTIVE'
      }
    ]);

    institution = await Institution.create({
      name: 'Quantum Engineering University',
      slug: 'quantum-eng',
      institutionType: 'UNIVERSITY',
      status: 'ACTIVE'
    });

    await InstitutionMembership.create([
      {
        institutionId: institution._id,
        userId: instAdmin._id,
        role: 'INSTITUTION_ADMIN',
        status: 'ACTIVE'
      },
      {
        institutionId: institution._id,
        userId: teacherUser._id,
        role: 'TEACHER',
        status: 'ACTIVE'
      },
      {
        institutionId: institution._id,
        userId: studentUser._id,
        role: 'STUDENT',
        status: 'ACTIVE'
      }
    ]);

    platformAdminToken = generateAccessToken(platformAdmin);
    instAdminToken = generateAccessToken(instAdmin);
    teacherToken = generateAccessToken(teacherUser);
    studentToken = generateAccessToken(studentUser);
    outsiderToken = generateAccessToken(outsiderUser);
  });

  after(async () => {
    setProviderTransport(null);
    setCodingConfigOverride(null);
    clearSubmissionDebounceCache();
    await mongoose.connection.db.dropDatabase();
    await mongoose.disconnect();
  });

  test('1. GET /api/v1/coding/languages and /api/coding/languages expose verified OnlineCompiler.io IDs', async () => {
    const resV1 = await request.get('/api/v1/coding/languages');
    assert.equal(resV1.status, 200);
    assert.equal(resV1.body.success, true);
    const compilers = resV1.body.data.languages.map((l) => l.compiler);
    assert.ok(compilers.includes('python-3.14'));
    assert.ok(compilers.includes('javascript-node-24'));
    assert.ok(compilers.includes('g++-15'));
    assert.ok(compilers.includes('openjdk-25'));

    const resAlias = await request.get('/api/coding/languages');
    assert.equal(resAlias.status, 200);
    assert.equal(resAlias.body.data.languages.length, resV1.body.data.languages.length);
  });

  test('2. GLOBAL problem lifecycle: non-admin blocked, created as DRAFT, publish validation enforced', async () => {
    // Teacher cannot create GLOBAL problem
    const forbiddenRes = await request
      .post('/api/v1/coding/problems')
      .set('Authorization', `Bearer ${teacherToken}`)
      .send({
        title: 'Unauthorized Global Problem',
        scope: 'GLOBAL'
      });
    assert.equal(forbiddenRes.status, 403);

    // PLATFORM_ADMIN creates GLOBAL problem; status=PUBLISHED in body is ignored -> DRAFT
    const createRes = await request
      .post('/api/v1/coding/problems')
      .set('Authorization', `Bearer ${platformAdminToken}`)
      .send({
        title: 'Sum of Two Integers',
        scope: 'GLOBAL',
        status: 'PUBLISHED',
        difficulty: 'EASY',
        description: 'Compute a + b.',
        inputFormat: 'Two space-separated integers a and b.',
        outputFormat: 'Single integer a + b.',
        constraints: '-1000 <= a, b <= 1000',
        supportedLanguages: ['python', 'javascript'],
        sampleCases: [{ input: '2 3\n', expectedOutput: '5', explanation: '2 + 3 = 5' }],
        testCases: [{ input: '2 3\n', expectedOutput: '5\n', hidden: false }] // Only 1 test case!
      });
    assert.equal(createRes.status, 201);
    assert.equal(createRes.body.data.problem.status, 'DRAFT');
    globalProblemId = createRes.body.data.problem.id;

    // DRAFT problem is hidden from public list
    const publicListDraft = await request.get('/api/v1/coding/problems');
    assert.equal(publicListDraft.status, 200);
    assert.equal(publicListDraft.body.data.problems.length, 0);

    // Publish fails with < 2 judging testCases
    const badPublish = await request
      .post(`/api/v1/coding/problems/${globalProblemId}/publish`)
      .set('Authorization', `Bearer ${platformAdminToken}`);
    assert.equal(badPublish.status, 400);
    assert.equal(badPublish.body.code, 'PUBLISH_VALIDATION_FAILED');

    // Update with > 8 judging testCases is rejected (single-batch MVP cap = 8)
    const nineTests = Array.from({ length: 9 }, (_, idx) => ({
      input: `${idx} ${idx}\n`,
      expectedOutput: `${idx * 2}\n`,
      hidden: idx > 0
    }));
    const tooManyRes = await request
      .patch(`/api/v1/coding/problems/${globalProblemId}`)
      .set('Authorization', `Bearer ${platformAdminToken}`)
      .send({ testCases: nineTests });
    assert.equal(tooManyRes.status, 400);

    // Update with 3 valid test cases (1 visible + 2 hidden with secret sentinel values)
    const patchRes = await request
      .patch(`/api/v1/coding/problems/${globalProblemId}`)
      .set('Authorization', `Bearer ${platformAdminToken}`)
      .send({
        testCases: [
          { input: '2 3\n', expectedOutput: '5\n', hidden: false },
          { input: '991 9\n', expectedOutput: 'SECRET_EXPECTED_1000\n', hidden: true },
          { input: '-50 50\n', expectedOutput: 'SECRET_EXPECTED_ZERO\n', hidden: true }
        ]
      });
    assert.equal(patchRes.status, 200);

    // Publish now succeeds
    const pubRes = await request
      .post(`/api/v1/coding/problems/${globalProblemId}/publish`)
      .set('Authorization', `Bearer ${platformAdminToken}`);
    assert.equal(pubRes.status, 200);
    assert.equal(pubRes.body.data.problem.status, 'PUBLISHED');
  });

  test('3. INSTITUTION problem RBAC & multi-tenancy isolation', async () => {
    // Student cannot create institution problem
    const studentCreate = await request
      .post('/api/v1/coding/problems')
      .set('Authorization', `Bearer ${studentToken}`)
      .set('X-Institution-Id', String(institution._id))
      .send({
        title: 'Campus DP Challenge',
        scope: 'INSTITUTION'
      });
    assert.equal(studentCreate.status, 403);

    // Teacher creates institution DRAFT problem
    const teacherCreate = await request
      .post('/api/v1/coding/problems')
      .set('Authorization', `Bearer ${teacherToken}`)
      .set('X-Institution-Id', String(institution._id))
      .send({
        title: 'Quantum Lab Matrix Trace',
        scope: 'INSTITUTION',
        difficulty: 'MEDIUM',
        description: 'Compute trace of 2x2 matrix.',
        inputFormat: 'Four integers.',
        outputFormat: 'Trace integer.',
        constraints: '|x| <= 100',
        supportedLanguages: ['python'],
        sampleCases: [{ input: '1 2\n3 4\n', expectedOutput: '5', explanation: '1 + 4 = 5' }],
        testCases: [
          { input: '1 2\n3 4\n', expectedOutput: '5\n', hidden: false },
          { input: '10 0\n0 20\n', expectedOutput: '30\n', hidden: true }
        ]
      });
    assert.equal(teacherCreate.status, 201);
    assert.equal(teacherCreate.body.data.problem.status, 'DRAFT');
    instProblemId = teacherCreate.body.data.problem.id;

    // Teacher CANNOT publish institution problem (only INSTITUTION_ADMIN or PLATFORM_ADMIN)
    const teacherPub = await request
      .post(`/api/v1/coding/problems/${instProblemId}/publish`)
      .set('Authorization', `Bearer ${teacherToken}`);
    assert.equal(teacherPub.status, 403);

    // INSTITUTION_ADMIN publishes institution problem
    const instAdminPub = await request
      .post(`/api/v1/coding/problems/${instProblemId}/publish`)
      .set('Authorization', `Bearer ${instAdminToken}`);
    assert.equal(instAdminPub.status, 200);
    assert.equal(instAdminPub.body.data.problem.status, 'PUBLISHED');

    // Teacher can no longer edit once PUBLISHED
    const teacherEditPublished = await request
      .patch(`/api/v1/coding/problems/${instProblemId}`)
      .set('Authorization', `Bearer ${teacherToken}`)
      .send({ title: 'Edited After Publish' });
    assert.equal(teacherEditPublished.status, 403);

    // Outsider cannot view institution problem (403)
    const outsiderGet = await request
      .get(`/api/v1/coding/problems/${instProblemId}`)
      .set('Authorization', `Bearer ${outsiderToken}`);
    assert.equal(outsiderGet.status, 403);

    // Enrolled institution student CAN view institution problem
    const studentGet = await request
      .get(`/api/v1/coding/problems/${instProblemId}`)
      .set('Authorization', `Bearer ${studentToken}`);
    assert.equal(studentGet.status, 200);
    assert.equal(studentGet.body.data.problem.id, instProblemId);
  });

  test('4. Hidden-test & API key non-leak guarantees on public problem and submission DTOs', async () => {
    const detailRes = await request
      .get(`/api/v1/coding/problems/${globalProblemId}`)
      .set('Authorization', `Bearer ${studentToken}`);
    assert.equal(detailRes.status, 200);

    const rawJson = JSON.stringify(detailRes.body);
    assert.equal(detailRes.body.data.problem.testCases, undefined);
    assert.ok(!rawJson.includes('SECRET_EXPECTED_1000'));
    assert.ok(!rawJson.includes('SECRET_EXPECTED_ZERO'));
    assert.ok(!rawJson.includes('991 9'));
    assert.ok(!rawJson.includes('super-secret-backend-only-key'));
  });

  test('5. Missing API key returns 503 EXECUTION_NOT_CONFIGURED cleanly before reserving quota', async () => {
    setCodingConfigOverride({
      ...TEST_CODING_ENV,
      ONLINECOMPILER_API_KEY: ''
    });

    const noKeyRun = await request
      .post('/api/v1/coding/run')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({
        problemId: globalProblemId,
        language: 'python',
        code: 'print(5)',
        input: '2 3\n'
      });
    assert.equal(noKeyRun.status, 503);
    assert.equal(noKeyRun.body.code, 'EXECUTION_NOT_CONFIGURED');

    // Restore test config
    setCodingConfigOverride(TEST_CODING_ENV);
  });

  test('6. POST /run and POST /submissions: verdicts, hidden-test stripping, debounce, events & deduplicated progress', async () => {
    clearSubmissionDebounceCache();

    // 6a. Custom Run (/api/v1/coding/run)
    setProviderTransport(async ({ endpointPath, payload }) => {
      assert.equal(endpointPath, '/api/run-code-sync/');
      assert.equal(payload.compiler, 'python-3.14');
      return {
        status: 200,
        body: {
          output: '5\n',
          error: '',
          status: 'success',
          exit_code: 0,
          signal: null,
          truncated: false,
          time: 0.012,
          memory: 4200
        }
      };
    });

    const runRes = await request
      .post('/api/v1/coding/run')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({
        problemId: globalProblemId,
        language: 'python',
        code: 'a, b = map(int, input().split()); print(a + b)',
        input: '2 3\n'
      });
    assert.equal(runRes.status, 200);
    assert.equal(runRes.body.data.result.output, '5\n');

    // 6b. Submit WRONG_ANSWER with hidden test output in provider response -> must be stripped!
    setProviderTransport(async ({ endpointPath, payload }) => {
      assert.equal(endpointPath, '/api/run-tests/');
      assert.equal(payload.tests.length, 3);
      return {
        status: 200,
        body: {
          verdict: 'wrong_answer',
          score: 0,
          passed: 1,
          total: 3,
          compile_error: null,
          tests: [
            {
              verdict: 'accepted',
              hidden: false,
              time: 0.01,
              memory: 4000,
              exit_code: 0,
              output: '5\n',
              error: '',
              truncated: false
            },
            {
              verdict: 'wrong_answer',
              hidden: true,
              time: 0.02,
              memory: 4100,
              exit_code: 0,
              output: 'LEAKED_HIDDEN_STDOUT',
              error: 'LEAKED_HIDDEN_STDERR',
              truncated: false
            },
            {
              verdict: 'accepted',
              hidden: true,
              time: 0.01,
              memory: 4000,
              exit_code: 0,
              output: 'SECRET_EXPECTED_ZERO',
              error: '',
              truncated: false
            }
          ]
        }
      };
    });

    const waSub = await request
      .post('/api/v1/coding/submissions')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({
        problemId: globalProblemId,
        language: 'python',
        code: 'print(5)'
      });
    assert.equal(waSub.status, 201);
    assert.equal(waSub.body.data.submission.verdict, 'WRONG_ANSWER');
    assert.equal(waSub.body.data.submission.passedCount, 2);
    assert.equal(waSub.body.data.submission.totalCount, 3);

    // Verify hidden test results contain ONLY { testIndex, verdict, hidden: true }
    const hiddenTr = waSub.body.data.submission.testResults[1];
    assert.deepEqual(hiddenTr, {
      testIndex: 1,
      verdict: 'WRONG_ANSWER',
      hidden: true
    });
    const serializedSub = JSON.stringify(waSub.body);
    assert.ok(!serializedSub.includes('LEAKED_HIDDEN_STDOUT'));
    assert.ok(!serializedSub.includes('LEAKED_HIDDEN_STDERR'));
    assert.ok(!serializedSub.includes('SECRET_EXPECTED_ZERO'));

    // 6c. Rapid identical submission within debounce window rejected with 429 before provider call
    let extraCalls = 0;
    setProviderTransport(async () => {
      extraCalls += 1;
      return { status: 200, body: {} };
    });
    const dupRes = await request
      .post('/api/v1/coding/submissions')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({
        problemId: globalProblemId,
        language: 'python',
        code: 'print(5)'
      });
    assert.equal(dupRes.status, 429);
    assert.equal(dupRes.body.code, 'DUPLICATE_SUBMISSION');
    assert.equal(extraCalls, 0);

    // 6d. Incomplete / skipped tests NEVER marked ACCEPTED + conservative UNCERTAIN billing (0 refund)
    setProviderTransport(async () => ({
      status: 200,
      body: {
        verdict: 'incomplete',
        score: 0,
        passed: 2,
        total: 3,
        compile_error: null,
        tests: [
          { verdict: 'accepted', hidden: false, time: 0.02, memory: 4000, output: '5\n', error: '' },
          { verdict: 'accepted', hidden: true, time: 0.02, memory: 4000, output: 'x', error: '' },
          { verdict: 'skipped', hidden: true }
        ]
      }
    }));

    const incSub = await request
      .post('/api/v1/coding/submissions')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({
        problemId: globalProblemId,
        language: 'python',
        code: 'import time; print(sum(map(int, input().split())))'
      });
    assert.equal(incSub.status, 201);
    assert.equal(incSub.body.data.submission.verdict, 'EXECUTION_INCOMPLETE');
    assert.notEqual(incSub.body.data.submission.verdict, 'ACCEPTED');

    // 6e. Two ACCEPTED submissions with distinct code -> solved event fires ONCE, totalSolved === 1
    setProviderTransport(async () => ({
      status: 200,
      body: {
        verdict: 'accepted',
        score: 100,
        passed: 3,
        total: 3,
        compile_error: null,
        tests: [
          { verdict: 'accepted', hidden: false, time: 0.01, memory: 4000, output: '5\n', error: '' },
          { verdict: 'accepted', hidden: true, time: 0.01, memory: 4100, output: '1000\n', error: '' },
          { verdict: 'accepted', hidden: true, time: 0.01, memory: 4050, output: '0\n', error: '' }
        ]
      }
    }));

    const solvedBefore = emittedEvents.filter((e) => e.name === 'coding.problem.solved').length;

    const acc1 = await request
      .post('/api/v1/coding/submissions')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({
        problemId: globalProblemId,
        language: 'python',
        code: 'a, b = map(int, input().split())\nprint(a + b)\n# v1'
      });
    assert.equal(acc1.status, 201);
    assert.equal(acc1.body.data.submission.verdict, 'ACCEPTED');

    const acc2 = await request
      .post('/api/v1/coding/submissions')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({
        problemId: globalProblemId,
        language: 'javascript',
        code: 'const fs = require("fs"); const [a,b] = fs.readFileSync(0,"utf8").trim().split(/\\s+/).map(Number); console.log(a+b);'
      });
    assert.equal(acc2.status, 201);
    assert.equal(acc2.body.data.submission.verdict, 'ACCEPTED');

    const solvedAfter = emittedEvents.filter((e) => e.name === 'coding.problem.solved').length;
    assert.equal(solvedAfter - solvedBefore, 1, 'coding.problem.solved must fire only once per problem');

    // Deduplicated progress check
    const progRes = await request
      .get('/api/v1/coding/progress/me')
      .set('Authorization', `Bearer ${studentToken}`);
    assert.equal(progRes.status, 200);
    assert.equal(progRes.body.data.totalSolved, 1);
    assert.equal(progRes.body.data.solvedByDifficulty.EASY, 1);
    assert.equal(progRes.body.data.acceptedSubmissions, 2);

    // Other user cannot view student's submission code (403), owner and PLATFORM_ADMIN can
    const subId = acc1.body.data.submission.id;
    const outsiderSub = await request
      .get(`/api/v1/coding/submissions/${subId}`)
      .set('Authorization', `Bearer ${outsiderToken}`);
    assert.equal(outsiderSub.status, 403);

    const ownerSub = await request
      .get(`/api/v1/coding/submissions/${subId}`)
      .set('Authorization', `Bearer ${studentToken}`);
    assert.equal(ownerSub.status, 200);
    assert.ok(ownerSub.body.data.submission.code.includes('# v1'));
  });

  test('7. PLATFORM_ADMIN quota inspection, uncertain settlement, sweep & conservation check', async () => {
    // Non-admin blocked from /admin/quota
    const studentAdminTry = await request
      .get('/api/v1/coding/admin/quota')
      .set('Authorization', `Bearer ${studentToken}`);
    assert.equal(studentAdminTry.status, 403);

    // Admin inspects quota & finds the UNCERTAIN reservation from test 6d (incomplete/skipped)
    const quotaRes = await request
      .get('/api/v1/coding/admin/quota')
      .set('Authorization', `Bearer ${platformAdminToken}`);
    assert.equal(quotaRes.status, 200);
    assert.equal(quotaRes.body.data.usage.uncertainCount, 1);
    assert.equal(quotaRes.body.data.usage.inFlightCount, 1);

    const openListRes = await request
      .get('/api/v1/coding/admin/reservations?status=UNCERTAIN')
      .set('Authorization', `Bearer ${platformAdminToken}`);
    assert.equal(openListRes.status, 200);
    assert.equal(openListRes.body.data.reservations.length, 1);
    const uncertainReservationId = openListRes.body.data.reservations[0].reservationId;

    // Admin settles the UNCERTAIN reservation after dashboard check (2 executed tests billed out of 3)
    const adminSettleRes = await request
      .post(`/api/v1/coding/admin/reservations/${uncertainReservationId}/settle`)
      .set('Authorization', `Bearer ${platformAdminToken}`)
      .send({
        billedRuns: 2,
        dispatched: true,
        note: 'Verified 2 executed tests on provider dashboard'
      });
    assert.equal(adminSettleRes.status, 200);
    assert.equal(adminSettleRes.body.data.terminal.basis, 'ADMIN_VERIFIED');
    assert.equal(adminSettleRes.body.data.terminal.billedRuns, 2);
    assert.equal(adminSettleRes.body.data.terminal.refundedRuns, 1);

    // Trying to re-settle an already-settled reservation returns 409
    const duplicateAdminSettle = await request
      .post(`/api/v1/coding/admin/reservations/${uncertainReservationId}/settle`)
      .set('Authorization', `Bearer ${platformAdminToken}`)
      .send({
        billedRuns: 0,
        dispatched: true
      });
    assert.equal(duplicateAdminSettle.status, 409);

    // Sweep endpoint works and conservation holds across the active month
    const sweepRes = await request
      .post('/api/v1/coding/admin/quota/sweep')
      .set('Authorization', `Bearer ${platformAdminToken}`)
      .send({});
    assert.equal(sweepRes.status, 200);

    const activeMonth = quotaRes.body.data.month;
    const conservation = await codingFacade.verifyLedgerConservation(activeMonth);
    assert.equal(conservation.valid, true, conservation.violations.join('; '));

    const usageDoc = await ProviderUsage.findById(activeMonth).lean();
    // 1 custom RUN (1) + 1 WA sub (3) + 1 admin-settled incomplete sub (2) + 2 AC subs (3 + 3) = 12 runs!
    assert.equal(usageDoc.monthlyRuns, 12);
    assert.equal(usageDoc.monthlySingleRuns, 1);
    assert.equal(usageDoc.monthlyTestRuns, 11);
    assert.equal(usageDoc.inFlightCount, 0);
    assert.equal(usageDoc.ledgerEntryCount, 0);
    assert.equal(await ExecutionReservation.countDocuments({ month: activeMonth }), 5);
    assert.equal(await QuotaDiscrepancy.countDocuments({}), 0);
  });
});
