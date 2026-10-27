const { test, describe, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const mongoose = require('mongoose');

const TEST_DB_URI = process.env.TEST_MONGODB_URI
  ? `${process.env.TEST_MONGODB_URI}_coding_quota`
  : 'mongodb://localhost:27017/spaceone_coding_quota_test';

process.env.NODE_ENV = 'test';
process.env.JWT_ACCESS_SECRET = 'test-jwt-secret-min-32-chars-for-testing';

const {
  ProviderUsage,
  ExecutionReservation,
  QuotaDiscrepancy,
  Problem,
  Submission
} = require('../src/modules/coding/models');
const {
  CodingConfigError,
  validateCodingConfig,
  setCodingConfigOverride
} = require('../src/modules/coding/config/codingConfig');
const {
  TopologyError,
  computePersistenceProfile,
  getPersistenceOptions,
  ensureAndVerifyCodingIndexes,
  setFaultHook,
  clearFaultHooks,
  createSubmissionWithHook
} = require('../src/modules/coding/services/quotaStore');
const {
  setClockOverride,
  getQuotaWindow,
  reserveQuota,
  markDispatched,
  settle,
  projectAndPurge,
  sweepQuota,
  executeWithQuota,
  adminSettleReservation,
  verifyLedgerConservation,
  initializeCodingModule
} = require('../src/modules/coding/services/quotaService');

const BASE_TEST_ENV = Object.freeze({
  NODE_ENV: 'test',
  ONLINECOMPILER_API_URL: 'https://api.onlinecompiler.io',
  ONLINECOMPILER_API_KEY: 'mock-unit-test-key-never-called-live',
  ONLINECOMPILER_REQUEST_TIMEOUT_MS: '5000',
  ONLINECOMPILER_MONTHLY_QUOTA: '1000',
  ONLINECOMPILER_DAILY_LIMIT: '200',
  ONLINECOMPILER_QUOTA_TIMEZONE: 'Asia/Kolkata',
  ONLINECOMPILER_QUOTA_STALE_MS: '20000',
  ONLINECOMPILER_MAX_OPEN_RESERVATIONS: '25',
  ONLINECOMPILER_MAX_LEDGER_ENTRIES: '100',
  ONLINECOMPILER_EVIDENCE_LOOKBACK_MS: '604800000',
  ONLINECOMPILER_UNCERTAIN_GRACE_MS: '3600000',
  ONLINECOMPILER_UNCERTAIN_AUTO_SETTLE: 'false',
  ONLINECOMPILER_BILLING_SEMANTICS_VERIFIED: 'false',
  ONLINECOMPILER_VERIFIED_4XX_ZERO_BILL: 'false',
  ONLINECOMPILER_VERIFIED_SKIPPED_ZERO_BILL: 'false'
});

const applyTestConfig = (overrides = {}) =>
  setCodingConfigOverride({
    ...BASE_TEST_ENV,
    ...overrides
  });

const makeProblemStub = (id, numTests = 4) => ({
  _id: id || new mongoose.Types.ObjectId(),
  testCases: Array.from({ length: numTests }, (_, idx) => ({
    input: `${idx}\n`,
    expectedOutput: `${idx * 2}\n`,
    hidden: idx > 0,
    weight: 1
  }))
});

const makeVerifiedRunTestsBody = (numTests, verdict = 'accepted') => ({
  verdict: verdict === 'accepted' ? 'accepted' : 'wrong_answer',
  score: verdict === 'accepted' ? 100 : 0,
  passed: verdict === 'accepted' ? numTests : 0,
  total: numTests,
  time_limit: 2,
  compile_error: null,
  tests: Array.from({ length: numTests }, (_, idx) => ({
    verdict,
    hidden: idx > 0,
    time: 0.02,
    memory: 8192,
    exit_code: 0,
    signal: null,
    output: `${idx * 2}\n`,
    error: '',
    truncated: false
  }))
});

const makeVerifiedRunBody = () => ({
  output: '42\n',
  error: '',
  status: 'success',
  exit_code: 0,
  signal: null,
  truncated: false,
  time: 0.015,
  total: 0.05,
  memory: 4096
});

// Deterministic PRNG (Mulberry32)
const createPrng = (seed) => {
  let state = seed >>> 0;
  return () => {
    state |= 0;
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

describe('Module 3 Quota Foundation: Single Authoritative Ledger & Fault-Injection Suite', () => {
  const testUserId = new mongoose.Types.ObjectId();
  const adminUserId = new mongoose.Types.ObjectId();
  const sampleProblemId = new mongoose.Types.ObjectId();
  let currentClock = new Date('2026-10-15T10:00:00.000Z');

  before(async () => {
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }
    await mongoose.connect(TEST_DB_URI);
    await mongoose.connection.db.dropDatabase();
    applyTestConfig();
    await initializeCodingModule({ rawEnv: BASE_TEST_ENV, strictConfig: true });
  });

  beforeEach(async () => {
    clearFaultHooks();
    currentClock = new Date('2026-10-15T10:00:00.000Z');
    setClockOverride(() => new Date(currentClock.getTime()));
    applyTestConfig();
    await Promise.all([
      ProviderUsage.deleteMany({}),
      ExecutionReservation.deleteMany({}),
      QuotaDiscrepancy.deleteMany({}),
      Submission.deleteMany({}),
      Problem.deleteMany({})
    ]);
  });

  after(async () => {
    clearFaultHooks();
    setClockOverride(null);
    setCodingConfigOverride(null);
    await mongoose.connection.db.dropDatabase();
    await mongoose.disconnect();
  });

  // =========================================================================
  // PHASE 1 MANDATORY CORRECTION #1: Conservation Invariant (No Double Count)
  // =========================================================================
  test('Correction #1: Conservation invariant holds after ExecutionReservation insert BEFORE activeReservations purge', async () => {
    const problem = makeProblemStub(sampleProblemId, 5);

    // Block purge so ExecutionReservation is inserted on disk while activeReservations[id] stays SETTLED
    setFaultHook('purge', { phase: 'before', times: 1 });

    await executeWithQuota({
      userId: testUserId,
      problem,
      type: 'SUBMISSION',
      callProvider: async () => ({ status: 200, body: makeVerifiedRunTestsBody(5, 'accepted') }),
      saveSubmission: async ({ reservationId, billingEvidence }) =>
        createSubmissionWithHook(
          {
            userId: testUserId,
            problemId: problem._id,
            reservationId,
            language: 'python',
            compiler: 'python-3.14',
            code: 'print(1)',
            verdict: 'ACCEPTED',
            passedCount: 5,
            totalCount: 5,
            score: 100,
            billingEvidence
          },
          { reservationId }
        )
    });

    const month = '2026-10';
    const usageMid = await ProviderUsage.findById(month).lean();
    const historyMid = await ExecutionReservation.find({ month }).lean();

    // Both activeReservations[id] AND ExecutionReservation[id] exist simultaneously right now!
    assert.equal(Object.keys(usageMid.activeReservations).length, 1);
    assert.equal(usageMid.ledgerEntryCount, 1);
    assert.equal(usageMid.inFlightCount, 0);
    assert.equal(historyMid.length, 1);
    assert.equal(usageMid.monthlyRuns, 5);

    // Conservation check MUST count only from activeReservations while unpurged (never 5 + 5 = 10)
    const midCheck = await verifyLedgerConservation(month);
    assert.equal(midCheck.valid, true, `Violations: ${midCheck.violations.join('; ')}`);

    // Now run sweeper (Row 18): purges activeReservations[id] and decrements ledgerEntryCount
    clearFaultHooks();
    const sweepReport = await sweepQuota({ months: [month] });
    assert.equal(sweepReport.purged, 1);

    const usageAfter = await ProviderUsage.findById(month).lean();
    assert.equal(Object.keys(usageAfter.activeReservations).length, 0);
    assert.equal(usageAfter.ledgerEntryCount, 0);
    assert.equal(usageAfter.monthlyRuns, 5);

    // Conservation check now counts from ExecutionReservation history projection
    const postCheck = await verifyLedgerConservation(month);
    assert.equal(postCheck.valid, true, `Violations: ${postCheck.violations.join('; ')}`);
  });

  // =========================================================================
  // PHASE 1 MANDATORY CORRECTION #2: Dual Atomic Capacity Limits
  // =========================================================================
  test('Correction #2: reserveQuota enforces BOTH inFlightCount and ledgerEntryCount caps atomically under concurrency', async () => {
    // Part A: inFlightCount cap (maxOpenReservations = 3, maxLedgerEntries = 10)
    applyTestConfig({
      ONLINECOMPILER_MAX_OPEN_RESERVATIONS: '3',
      ONLINECOMPILER_MAX_LEDGER_ENTRIES: '10'
    });

    const openRace = await Promise.allSettled(
      Array.from({ length: 10 }, () =>
        reserveQuota({
          userId: testUserId,
          problemId: sampleProblemId,
          type: 'SUBMISSION',
          reservedRuns: 3
        })
      )
    );

    const openWinners = openRace.filter((r) => r.status === 'fulfilled');
    const openLosers = openRace.filter((r) => r.status === 'rejected');
    assert.equal(openWinners.length, 3);
    assert.equal(openLosers.length, 7);
    for (const loser of openLosers) {
      assert.equal(loser.reason.statusCode, 503);
      assert.equal(loser.reason.code, 'QUOTA_OPEN_CAP_EXCEEDED');
    }

    let usage = await ProviderUsage.findById('2026-10').lean();
    assert.equal(usage.inFlightCount, 3);
    assert.equal(usage.ledgerEntryCount, 3);
    assert.equal(usage.monthlyRuns, 9);
    assert.equal((await verifyLedgerConservation('2026-10')).valid, true);

    // Settle all 3 WITHOUT purging so inFlightCount drops to 0 while ledgerEntryCount stays 3
    for (const w of openWinners) {
      await settle(w.value, {
        billedRuns: 0,
        basis: 'NOT_DISPATCHED',
        dispatched: false,
        committedBy: 'TEST',
        guards: [{ status: 'RESERVED' }]
      });
    }

    // Part B: ledgerEntryCount cap (maxOpenReservations = 4, maxLedgerEntries = 4; 3 unpurged already exist)
    applyTestConfig({
      ONLINECOMPILER_MAX_OPEN_RESERVATIONS: '4',
      ONLINECOMPILER_MAX_LEDGER_ENTRIES: '4'
    });

    const ledgerRace = await Promise.allSettled(
      Array.from({ length: 6 }, () =>
        reserveQuota({
          userId: testUserId,
          type: 'RUN',
          reservedRuns: 1
        })
      )
    );

    const ledgerWinners = ledgerRace.filter((r) => r.status === 'fulfilled');
    const ledgerLosers = ledgerRace.filter((r) => r.status === 'rejected');
    // Only 1 ledger slot remained (4 - 3 = 1) even though inFlightCount was 0!
    assert.equal(ledgerWinners.length, 1);
    assert.equal(ledgerLosers.length, 5);
    for (const loser of ledgerLosers) {
      assert.equal(loser.reason.statusCode, 503);
      assert.equal(loser.reason.code, 'QUOTA_LEDGER_CAP_EXCEEDED');
    }

    usage = await ProviderUsage.findById('2026-10').lean();
    assert.equal(usage.inFlightCount, 1);
    assert.equal(usage.ledgerEntryCount, 4);
    assert.equal(usage.monthlyRuns, 1);
    assert.equal((await verifyLedgerConservation('2026-10')).valid, true);

    // Also verify strict run-count bounds (RUN=1, SUBMISSION=2..8)
    await assert.rejects(
      () => reserveQuota({ userId: testUserId, type: 'RUN', reservedRuns: 2 }),
      (err) => err.statusCode === 400
    );
    await assert.rejects(
      () => reserveQuota({ userId: testUserId, type: 'SUBMISSION', reservedRuns: 1 }),
      (err) => err.statusCode === 400
    );
    await assert.rejects(
      () => reserveQuota({ userId: testUserId, type: 'SUBMISSION', reservedRuns: 9 }),
      (err) => err.statusCode === 400
    );
    await assert.rejects(
      () => reserveQuota({ userId: testUserId, type: 'BATCH', reservedRuns: 2 }),
      (err) => err.statusCode === 400
    );
  });

  // =========================================================================
  // AT-1 & PHASE 1 MANDATORY CORRECTION #3: Conservative Provider Billing
  // =========================================================================
  test('AT-1 / Correction #3: HTTP 4xx, 5xx, malformed bodies, compile errors, and skipped tests issue ZERO unverified refunds', async () => {
    const problem = makeProblemStub(sampleProblemId, 4);

    const unverifiedScenarios = [
      { name: 'HTTP 400', raw: { status: 400, body: { error: 'Bad request' } } },
      { name: 'HTTP 401', raw: { status: 401, body: { detail: 'Unauthorized' } } },
      { name: 'HTTP 403', raw: { status: 403, body: { detail: 'Forbidden' } } },
      { name: 'HTTP 429', raw: { status: 429, body: { detail: 'Rate limit' } } },
      { name: 'HTTP 500', raw: { status: 500, body: { detail: 'Server error' } } },
      { name: 'HTTP 502', raw: { status: 502, body: null } },
      { name: 'HTTP 503', raw: { status: 503, body: null } },
      { name: 'Truncated JSON', raw: { status: 200, body: null } },
      {
        name: 'Test count mismatch (2 instead of 4)',
        raw: { status: 200, body: makeVerifiedRunTestsBody(2, 'accepted') }
      },
      {
        name: 'Compile error with empty tests[]',
        raw: {
          status: 200,
          body: { verdict: 'compile_error', compile_error: 'SyntaxError', tests: [] }
        }
      },
      {
        name: 'Compile error with 4 skipped entries (unverified skipped billing)',
        raw: {
          status: 200,
          body: {
            verdict: 'compile_error',
            compile_error: 'SyntaxError',
            tests: Array.from({ length: 4 }, (_, i) => ({
              verdict: 'skipped',
              hidden: i > 0
            }))
          }
        }
      },
      {
        name: 'Partial execution with 2 accepted + 2 skipped',
        raw: {
          status: 200,
          body: {
            verdict: 'incomplete',
            tests: [
              { verdict: 'accepted', hidden: false },
              { verdict: 'accepted', hidden: true },
              { verdict: 'skipped', hidden: true },
              { verdict: 'skipped', hidden: true }
            ]
          }
        }
      },
      {
        name: 'Unknown test verdict string',
        raw: {
          status: 200,
          body: {
            verdict: 'accepted',
            tests: Array.from({ length: 4 }, () => ({
              verdict: 'mystery_verdict',
              hidden: true
            }))
          }
        }
      }
    ];

    for (const scenario of unverifiedScenarios) {
      const result = await executeWithQuota({
        userId: testUserId,
        problem,
        type: 'SUBMISSION',
        callProvider: async () => scenario.raw,
        saveSubmission: async ({ reservationId, billingEvidence }) =>
          createSubmissionWithHook(
            {
              userId: testUserId,
              problemId: problem._id,
              reservationId,
              language: 'python',
              compiler: 'python-3.14',
              code: 'x = 1',
              verdict: 'EXECUTION_UNCERTAIN',
              billingEvidence
            },
            { reservationId }
          )
      });

      assert.equal(
        result.classification.kind,
        'UNCERTAIN',
        `Expected UNCERTAIN for ${scenario.name}`
      );
    }

    const expectedHeldRuns = unverifiedScenarios.length * 4;
    const usage = await ProviderUsage.findById('2026-10').lean();
    assert.equal(usage.monthlyRuns, expectedHeldRuns);
    assert.equal(usage.inFlightCount, unverifiedScenarios.length);
    assert.equal(usage.ledgerEntryCount, unverifiedScenarios.length);
    assert.equal((await verifyLedgerConservation('2026-10')).valid, true);

    // Verified execution where ALL 4 tests actually execute -> PROVIDER_VERIFIED (billedRuns=4, refund=0)
    const verifiedRes = await executeWithQuota({
      userId: testUserId,
      problem,
      type: 'SUBMISSION',
      callProvider: async () => ({ status: 200, body: makeVerifiedRunTestsBody(4, 'wrong_answer') }),
      saveSubmission: async ({ reservationId, billingEvidence }) =>
        createSubmissionWithHook(
          {
            userId: testUserId,
            problemId: problem._id,
            reservationId,
            language: 'python',
            compiler: 'python-3.14',
            code: 'print(0)',
            verdict: 'WRONG_ANSWER',
            passedCount: 0,
            totalCount: 4,
            billingEvidence
          },
          { reservationId }
        )
    });
    assert.equal(verifiedRes.classification.kind, 'VERIFIED');
    assert.equal(verifiedRes.classification.billedRuns, 4);
    assert.equal((await verifyLedgerConservation('2026-10')).valid, true);
  });

  // =========================================================================
  // AT-2: Atomic settle() Concurrency & Ambiguous Write Outcomes
  // =========================================================================
  test('AT-2: Concurrent settle() calls and ambiguous write faults never double-refund or overwrite terminal outcomes', async () => {
    const ctx = await reserveQuota({
      userId: testUserId,
      problemId: sampleProblemId,
      type: 'SUBMISSION',
      reservedRuns: 6
    });
    const token = crypto.randomUUID();
    await markDispatched(ctx, token);

    // 1. Race two conflicting settlements (B=6 vs B=2)
    const [s1, s2] = await Promise.all([
      settle(ctx, {
        billedRuns: 6,
        basis: 'PROVIDER_VERIFIED',
        dispatched: true,
        committedBy: 'CALLER_A',
        guards: [{ status: 'DISPATCHED' }]
      }),
      settle(ctx, {
        billedRuns: 2,
        basis: 'ADMIN_VERIFIED',
        dispatched: true,
        committedBy: 'CALLER_B',
        guards: [{ status: 'DISPATCHED' }]
      })
    ]);

    const outcomes = [s1.outcome, s2.outcome].sort();
    assert.deepEqual(outcomes, ['ALREADY_SETTLED_DIFFERENT', 'SETTLED']);

    const winner = s1.outcome === 'SETTLED' ? s1 : s2;
    const loser = s1.outcome === 'SETTLED' ? s2 : s1;
    assert.equal(winner.applied, true);
    assert.equal(loser.applied, false);
    assert.deepEqual(loser.terminal, winner.terminal);

    const usageAfterRace = await ProviderUsage.findById('2026-10').lean();
    assert.equal(usageAfterRace.inFlightCount, 0);
    assert.equal(usageAfterRace.monthlyRuns, winner.terminal.billedRuns);
    assert.equal(usageAfterRace.monthlySubmissionsCount, 1);

    const discrepancies = await QuotaDiscrepancy.find({
      reservationId: ctx.reservationId,
      code: 'TERMINAL_MISMATCH'
    }).lean();
    assert.equal(discrepancies.length, 1);
    assert.equal((await verifyLedgerConservation('2026-10')).valid, true);

    // 2. Ambiguous throw-after on settle(): commit happens on DB, error thrown, read-back resolves via settlementId
    const ctx2 = await reserveQuota({
      userId: testUserId,
      problemId: sampleProblemId,
      type: 'SUBMISSION',
      reservedRuns: 4
    });
    await markDispatched(ctx2, crypto.randomUUID());

    setFaultHook('settle', { phase: 'after', times: 1 });
    const postCommitRes = await settle(ctx2, {
      billedRuns: 1,
      basis: 'ADMIN_VERIFIED',
      dispatched: true,
      committedBy: 'ADMIN:TEST',
      guards: [{ status: 'DISPATCHED' }]
    });
    assert.equal(postCommitRes.outcome, 'SETTLED');
    assert.equal(postCommitRes.applied, true);
    assert.equal(postCommitRes.terminal.billedRuns, 1);

    // Retry with identical outcome is an idempotent no-op
    const retryRes = await settle(ctx2, {
      billedRuns: 1,
      basis: 'ADMIN_VERIFIED',
      dispatched: true,
      committedBy: 'ADMIN:TEST',
      guards: [{ status: 'DISPATCHED' }]
    });
    assert.equal(retryRes.outcome, 'SETTLED');
    assert.equal(retryRes.applied, false);
    assert.equal((await verifyLedgerConservation('2026-10')).valid, true);

    // 3. Throw-before on settle(): entry stays OPEN, retry applies once
    const ctx3 = await reserveQuota({
      userId: testUserId,
      type: 'RUN',
      reservedRuns: 1
    });
    setFaultHook('settle', { phase: 'before', times: 1 });
    await assert.rejects(() =>
      settle(ctx3, {
        billedRuns: 0,
        basis: 'NOT_DISPATCHED',
        dispatched: false,
        committedBy: 'HANDLER',
        guards: [{ status: 'RESERVED' }]
      })
    );
    const retryCtx3 = await settle(ctx3, {
      billedRuns: 0,
      basis: 'NOT_DISPATCHED',
      dispatched: false,
      committedBy: 'HANDLER',
      guards: [{ status: 'RESERVED' }]
    });
    assert.equal(retryCtx3.outcome, 'SETTLED');
    assert.equal(retryCtx3.applied, true);
    assert.equal((await verifyLedgerConservation('2026-10')).valid, true);

    // 4. Tampered counter lower than refundedRuns trips $gte non-negativity guard without going negative
    const ctx4 = await reserveQuota({
      userId: testUserId,
      problemId: sampleProblemId,
      type: 'SUBMISSION',
      reservedRuns: 4
    });
    // Artificially corrupt monthlyRuns below refund amount (4)
    await ProviderUsage.updateOne({ _id: '2026-10' }, { $set: { monthlyRuns: 1 } });
    const underflowRes = await settle(ctx4, {
      billedRuns: 0,
      basis: 'NOT_DISPATCHED',
      dispatched: false,
      committedBy: 'SWEEPER',
      guards: [{ status: 'RESERVED' }]
    });
    assert.equal(underflowRes.outcome, 'COUNTER_GUARD_REJECTED');
    const postTamperDoc = await ProviderUsage.findById('2026-10').lean();
    assert.equal(postTamperDoc.monthlyRuns, 1); // Never driven negative!
  });

  // =========================================================================
  // AT-3: Exhaustive 19-Row Recovery Table & 5x Sweep Idempotency
  // =========================================================================
  test('AT-3: Sweeper implements all 19 recovery table rows with 5x sweep idempotency', async () => {
    const month = '2026-10';
    const staleDate = new Date(currentClock.getTime() - 60000); // > staleMs (20000)
    const freshDate = new Date(currentClock.getTime() - 2000); // < staleMs

    // Row 01: E=NONE, P=NONE, S=NONE -> empty sweep
    const r1 = await sweepQuota({ months: [month] });
    assert.equal(r1.scannedEntries, 0);
    assert.equal(r1.flagged, 0);

    // Seed fixtures covering Rows 02..14 and 16..19 simultaneously
    // Row 02: E=NONE, P=NONE, S=VALID (stale)
    const idRow2 = crypto.randomUUID();
    await Submission.create({
      userId: testUserId,
      problemId: sampleProblemId,
      reservationId: idRow2,
      language: 'python',
      compiler: 'python-3.14',
      code: '1',
      verdict: 'ACCEPTED',
      createdAt: staleDate,
      billingEvidence: {
        basis: 'PROVIDER_VERIFIED',
        reservedRuns: 3,
        billedRuns: 3,
        providerTestCount: 3,
        capturedAt: staleDate
      }
    });

    // Row 03: E=NONE, P=PRESENT, S=VALID matching P
    const idRow3 = crypto.randomUUID();
    await ExecutionReservation.create({
      _id: idRow3,
      userId: testUserId,
      problemId: sampleProblemId,
      type: 'SUBMISSION',
      reservedRuns: 3,
      month,
      date: '2026-10-15',
      createdAt: staleDate,
      dispatchedAt: staleDate,
      terminal: {
        settlementId: crypto.randomUUID(),
        billedRuns: 3,
        refundedRuns: 0,
        basis: 'PROVIDER_VERIFIED',
        dispatched: true,
        committedBy: 'HANDLER',
        committedAt: staleDate
      }
    });
    await Submission.create({
      userId: testUserId,
      problemId: sampleProblemId,
      reservationId: idRow3,
      language: 'python',
      compiler: 'python-3.14',
      code: '3',
      verdict: 'ACCEPTED',
      createdAt: staleDate,
      billingEvidence: {
        basis: 'PROVIDER_VERIFIED',
        reservedRuns: 3,
        billedRuns: 3,
        providerTestCount: 3,
        capturedAt: staleDate
      }
    });

    // Row 04: E=NONE, P=PRESENT, S=VALID conflicting with P
    const idRow4 = crypto.randomUUID();
    await ExecutionReservation.create({
      _id: idRow4,
      userId: testUserId,
      problemId: sampleProblemId,
      type: 'SUBMISSION',
      reservedRuns: 4,
      month,
      date: '2026-10-15',
      createdAt: staleDate,
      dispatchedAt: staleDate,
      terminal: {
        settlementId: crypto.randomUUID(),
        billedRuns: 4,
        refundedRuns: 0,
        basis: 'PROVIDER_VERIFIED',
        dispatched: true,
        committedBy: 'HANDLER',
        committedAt: staleDate
      }
    });
    await Submission.create({
      userId: testUserId,
      problemId: sampleProblemId,
      reservationId: idRow4,
      language: 'python',
      compiler: 'python-3.14',
      code: '4',
      verdict: 'ACCEPTED',
      createdAt: staleDate,
      billingEvidence: {
        basis: 'PROVIDER_VERIFIED',
        reservedRuns: 4,
        billedRuns: 2, // Conflicts with P.terminal.billedRuns=4
        providerTestCount: 4,
        capturedAt: staleDate
      }
    });

    // Helper to create real ledger reservations via reserveQuota (advancing/setting clock)
    currentClock = staleDate;
    const ctxRow5 = await reserveQuota({ userId: testUserId, type: 'RUN', reservedRuns: 1 });
    const ctxRow6 = await reserveQuota({ userId: testUserId, type: 'RUN', reservedRuns: 1 });
    const ctxRow7 = await reserveQuota({
      userId: testUserId,
      problemId: sampleProblemId,
      type: 'SUBMISSION',
      reservedRuns: 2
    });
    const ctxRow9 = await reserveQuota({
      userId: testUserId,
      problemId: sampleProblemId,
      type: 'SUBMISSION',
      reservedRuns: 3
    });
    const ctxRow10 = await reserveQuota({
      userId: testUserId,
      problemId: sampleProblemId,
      type: 'SUBMISSION',
      reservedRuns: 2
    });
    const ctxRow12 = await reserveQuota({
      userId: testUserId,
      problemId: sampleProblemId,
      type: 'SUBMISSION',
      reservedRuns: 4
    });
    const ctxRow13 = await reserveQuota({ userId: testUserId, type: 'RUN', reservedRuns: 1 });
    const ctxRow14 = await reserveQuota({ userId: testUserId, type: 'RUN', reservedRuns: 1 });
    const ctxRow16 = await reserveQuota({ userId: testUserId, type: 'RUN', reservedRuns: 1 });
    const ctxRow17 = await reserveQuota({
      userId: testUserId,
      problemId: sampleProblemId,
      type: 'SUBMISSION',
      reservedRuns: 3
    });
    const ctxRow18 = await reserveQuota({ userId: testUserId, type: 'RUN', reservedRuns: 1 });
    const ctxRow19 = await reserveQuota({ userId: testUserId, type: 'RUN', reservedRuns: 1 });

    // Account for Row 3 (3 runs, 1 subReq) and Row 4 (4 runs, 1 subReq) already in ExecutionReservation
    await ProviderUsage.updateOne(
      { _id: month },
      {
        $inc: {
          monthlyRuns: 7,
          monthlyTestRuns: 7,
          monthlySubmissionsCount: 2,
          'days.2026-10-15.dailyRuns': 7,
          'days.2026-10-15.dailyTestRuns': 7,
          'days.2026-10-15.dailySubmissionsCount': 2
        }
      }
    );

    // Fresh entries (Rows 8 & 11)
    currentClock = freshDate;
    const ctxRow8 = await reserveQuota({ userId: testUserId, type: 'RUN', reservedRuns: 1 });
    const ctxRow11 = await reserveQuota({ userId: testUserId, type: 'RUN', reservedRuns: 1 });
    await markDispatched(ctxRow11, crypto.randomUUID());

    // Restore currentClock to evaluation time
    currentClock = new Date('2026-10-15T10:00:00.000Z');

    // Configure specific states for Rows 5, 6, 7, 10, 12, 13, 14, 16, 17, 18, 19:
    // Row 05: Quarantined entry
    await ProviderUsage.updateOne(
      { _id: month },
      {
        $set: {
          [`activeReservations.${ctxRow5.reservationId}.conflict`]: {
            discrepancyId: 'pre-existing',
            code: 'TEST_QUARANTINE',
            flaggedAt: staleDate
          }
        }
      }
    );

    // Row 06: OPEN entry + premature ExecutionReservation
    await ExecutionReservation.create({
      _id: ctxRow6.reservationId,
      userId: testUserId,
      problemId: null,
      type: 'RUN',
      reservedRuns: 1,
      month,
      date: ctxRow6.date,
      createdAt: staleDate,
      dispatchedAt: null,
      terminal: {
        settlementId: crypto.randomUUID(),
        billedRuns: 0,
        refundedRuns: 1,
        basis: 'NOT_DISPATCHED',
        dispatched: false,
        committedBy: 'ROGUE',
        committedAt: staleDate
      }
    });

    // Row 07: RESERVED + Submission exists without DISPATCHED
    await Submission.create({
      userId: testUserId,
      problemId: sampleProblemId,
      reservationId: ctxRow7.reservationId,
      language: 'python',
      compiler: 'python-3.14',
      code: '7',
      verdict: 'ACCEPTED',
      createdAt: staleDate,
      billingEvidence: null
    });

    // Row 10: DISPATCHED + INVALID evidence (billedRuns > reservedRuns)
    await markDispatched(ctxRow10, crypto.randomUUID());
    await Submission.create({
      userId: testUserId,
      problemId: sampleProblemId,
      reservationId: ctxRow10.reservationId,
      language: 'python',
      compiler: 'python-3.14',
      code: '10',
      verdict: 'ACCEPTED',
      createdAt: staleDate,
      billingEvidence: {
        basis: 'PROVIDER_VERIFIED',
        reservedRuns: 2,
        billedRuns: 99,
        providerTestCount: 2,
        capturedAt: staleDate
      }
    });

    // Row 12: Stale DISPATCHED + VALID Submission evidence (reserved=4, billed=3 -> refund 1)
    await markDispatched(ctxRow12, crypto.randomUUID());
    await Submission.create({
      userId: testUserId,
      problemId: sampleProblemId,
      reservationId: ctxRow12.reservationId,
      language: 'python',
      compiler: 'python-3.14',
      code: '12',
      verdict: 'ACCEPTED',
      createdAt: staleDate,
      billingEvidence: {
        basis: 'PROVIDER_VERIFIED',
        reservedRuns: 4,
        billedRuns: 3,
        providerTestCount: 4,
        capturedAt: staleDate
      }
    });

    // Row 13: Stale DISPATCHED + S=NONE -> transitions to UNCERTAIN
    await markDispatched(ctxRow13, crypto.randomUUID());

    // Row 14: Stale UNCERTAIN (past grace, but uncertainAutoSettle=false default) -> held in UNCERTAIN
    await markDispatched(ctxRow14, crypto.randomUUID());
    await ProviderUsage.updateOne(
      { _id: month },
      {
        $set: {
          [`activeReservations.${ctxRow14.reservationId}.status`]: 'UNCERTAIN',
          [`activeReservations.${ctxRow14.reservationId}.uncertainAt`]: new Date(
            currentClock.getTime() - 7200000
          )
        }
      }
    );

    // Row 16: SETTLED, P=NONE, S=NONE -> inserts P and purges E
    await settle(ctxRow16, {
      billedRuns: 0,
      basis: 'NOT_DISPATCHED',
      dispatched: false,
      committedBy: 'HANDLER',
      guards: [{ status: 'RESERVED' }]
    });

    // Row 17: SETTLED, P=NONE, S=VALID conflicting with E.terminal
    await markDispatched(ctxRow17, crypto.randomUUID());
    await settle(ctxRow17, {
      billedRuns: 3,
      basis: 'PROVIDER_VERIFIED',
      dispatched: true,
      committedBy: 'HANDLER',
      guards: [{ status: 'DISPATCHED' }]
    });
    await Submission.create({
      userId: testUserId,
      problemId: sampleProblemId,
      reservationId: ctxRow17.reservationId,
      language: 'python',
      compiler: 'python-3.14',
      code: '17',
      verdict: 'ACCEPTED',
      createdAt: staleDate,
      billingEvidence: {
        basis: 'PROVIDER_VERIFIED',
        reservedRuns: 3,
        billedRuns: 1, // Conflicts with E.terminal.billedRuns=3
        providerTestCount: 3,
        capturedAt: staleDate
      }
    });

    // Row 18: SETTLED, P=MATCHES E, S=NONE -> purges E
    const s18 = await settle(ctxRow18, {
      billedRuns: 0,
      basis: 'NOT_DISPATCHED',
      dispatched: false,
      committedBy: 'HANDLER',
      guards: [{ status: 'RESERVED' }]
    });
    await ExecutionReservation.create({
      _id: ctxRow18.reservationId,
      userId: testUserId,
      problemId: null,
      type: 'RUN',
      reservedRuns: 1,
      month,
      date: ctxRow18.date,
      createdAt: ctxRow18.createdAt,
      dispatchedAt: null,
      terminal: s18.terminal
    });

    // Row 19: SETTLED, P=CONFLICTS with E -> flags PROJECTION_MISMATCH without purging E
    await settle(ctxRow19, {
      billedRuns: 0,
      basis: 'NOT_DISPATCHED',
      dispatched: false,
      committedBy: 'HANDLER',
      guards: [{ status: 'RESERVED' }]
    });
    await ExecutionReservation.create({
      _id: ctxRow19.reservationId,
      userId: testUserId,
      problemId: null,
      type: 'RUN',
      reservedRuns: 1,
      month,
      date: ctxRow19.date,
      createdAt: ctxRow19.createdAt,
      dispatchedAt: staleDate,
      terminal: {
        settlementId: crypto.randomUUID(),
        billedRuns: 1, // Conflicts with E.terminal.billedRuns=0
        refundedRuns: 0,
        basis: 'PROVIDER_VERIFIED',
        dispatched: true,
        committedBy: 'CONFLICTING_COPY',
        committedAt: staleDate
      }
    });

    assert.equal((await verifyLedgerConservation(month)).valid, true);

    // Execute Sweep #1
    const sweep1 = await sweepQuota({ months: [month] });
    assert.equal(sweep1.skipped, 1); // Row 5
    assert.equal(sweep1.settled, 2); // Row 9 + Row 12
    assert.equal(sweep1.purged, 4); // Row 9 + Row 12 + Row 16 + Row 18
    assert.equal(sweep1.uncertain, 1); // Row 13

    // Verify Row 13 became UNCERTAIN, Row 14 stayed UNCERTAIN, Rows 8 & 11 stayed untouched
    const postSweep1Usage = await ProviderUsage.findById(month).lean();
    assert.equal(postSweep1Usage.activeReservations[ctxRow8.reservationId].status, 'RESERVED');
    assert.equal(postSweep1Usage.activeReservations[ctxRow11.reservationId].status, 'DISPATCHED');
    assert.equal(postSweep1Usage.activeReservations[ctxRow13.reservationId].status, 'UNCERTAIN');
    assert.equal(postSweep1Usage.activeReservations[ctxRow14.reservationId].status, 'UNCERTAIN');
    assert.equal(postSweep1Usage.activeReservations[ctxRow9.reservationId], undefined);
    assert.equal(postSweep1Usage.activeReservations[ctxRow12.reservationId], undefined);
    assert.equal(postSweep1Usage.activeReservations[ctxRow16.reservationId], undefined);
    assert.equal(postSweep1Usage.activeReservations[ctxRow18.reservationId], undefined);
    assert.ok(postSweep1Usage.activeReservations[ctxRow17.reservationId].conflict);
    assert.ok(postSweep1Usage.activeReservations[ctxRow19.reservationId].conflict);

    const discCodes = (await QuotaDiscrepancy.find({}).lean()).map((d) => d.code).sort();
    for (const expectedCode of [
      'EVIDENCE_WITHOUT_RESERVATION',
      'EVIDENCE_PROJECTION_MISMATCH',
      'PROJECTION_WITHOUT_SETTLEMENT',
      'SUBMISSION_WITHOUT_DISPATCH',
      'INVALID_EVIDENCE',
      'EVIDENCE_TERMINAL_MISMATCH',
      'PROJECTION_MISMATCH'
    ]) {
      assert.ok(discCodes.includes(expectedCode), `Missing discrepancy code ${expectedCode}`);
    }

    assert.equal((await verifyLedgerConservation(month)).valid, true);

    // Run 4 additional consecutive sweeps (total 5 sweeps): DB state must be identical across sweeps 1..5
    const snapshotAfter1 = {
      usage: await ProviderUsage.findById(month).lean(),
      history: await ExecutionReservation.find({}).sort({ _id: 1 }).lean(),
      discrepancies: await QuotaDiscrepancy.find({}).sort({ _id: 1 }).lean()
    };

    for (let i = 2; i <= 5; i += 1) {
      await sweepQuota({ months: [month] });
      const snap = {
        usage: await ProviderUsage.findById(month).lean(),
        history: await ExecutionReservation.find({}).sort({ _id: 1 }).lean(),
        discrepancies: await QuotaDiscrepancy.find({}).sort({ _id: 1 }).lean()
      };
      assert.deepEqual(snap.usage.monthlyRuns, snapshotAfter1.usage.monthlyRuns);
      assert.deepEqual(snap.usage.inFlightCount, snapshotAfter1.usage.inFlightCount);
      assert.deepEqual(snap.usage.ledgerEntryCount, snapshotAfter1.usage.ledgerEntryCount);
      assert.deepEqual(snap.history, snapshotAfter1.history);
      assert.deepEqual(snap.discrepancies, snapshotAfter1.discrepancies);
    }

    // Finally test Row 15 in isolated opt-in mode (uncertainAutoSettle=true + billingSemanticsVerified=true)
    applyTestConfig({
      ONLINECOMPILER_BILLING_SEMANTICS_VERIFIED: 'true',
      ONLINECOMPILER_UNCERTAIN_AUTO_SETTLE: 'true'
    });
    const row15Sweep = await sweepQuota({ months: [month] });
    assert.equal(row15Sweep.settled, 1); // ctxRow14 was past 1h grace -> CONSERVATIVE_UNVERIFIED (billedRuns=1, refund=0)
    const row14Proj = await ExecutionReservation.findById(ctxRow14.reservationId).lean();
    assert.equal(row14Proj.terminal.basis, 'CONSERVATIVE_UNVERIFIED');
    assert.equal(row14Proj.terminal.billedRuns, 1);
    assert.equal(row14Proj.terminal.refundedRuns, 0);
    assert.equal((await verifyLedgerConservation(month)).valid, true);
  });

  // =========================================================================
  // AT-4: Crash Points CP1 through CP12 End-to-End
  // =========================================================================
  test('AT-4: Crash points CP1 through CP12 maintain conservation and never issue unsupported refunds', async () => {
    const problem = makeProblemStub(sampleProblemId, 3);
    const month = '2026-10';

    const saveSubHelper = ({ reservationId, billingEvidence }) =>
      createSubmissionWithHook(
        {
          userId: testUserId,
          problemId: problem._id,
          reservationId,
          language: 'python',
          compiler: 'python-3.14',
          code: 'print(42)',
          verdict: billingEvidence ? 'ACCEPTED' : 'EXECUTION_UNCERTAIN',
          passedCount: billingEvidence ? 3 : 0,
          totalCount: 3,
          billingEvidence
        },
        { reservationId }
      );

    // CP1: Fault before reserve commits -> 0 runs held, provider never called
    let providerCalls = 0;
    setFaultHook('reserve', { phase: 'before', times: 1 });
    await assert.rejects(() =>
      executeWithQuota({
        userId: testUserId,
        problem,
        type: 'SUBMISSION',
        callProvider: async () => {
          providerCalls += 1;
          return { status: 200, body: makeVerifiedRunTestsBody(3) };
        },
        saveSubmission: saveSubHelper
      })
    );
    assert.equal(providerCalls, 0);
    assert.equal((await ProviderUsage.findById(month).lean()).monthlyRuns, 0);

    // CP2: Fault after reserve commits -> E=RESERVED on disk -> Sweeper Row 9 refunds R=3 after staleMs
    setFaultHook('reserve', { phase: 'after', times: 1 });
    await assert.rejects(() =>
      executeWithQuota({
        userId: testUserId,
        problem,
        type: 'SUBMISSION',
        callProvider: async () => {
          providerCalls += 1;
          return { status: 200, body: makeVerifiedRunTestsBody(3) };
        },
        saveSubmission: saveSubHelper
      })
    );
    assert.equal(providerCalls, 0);
    assert.equal((await ProviderUsage.findById(month).lean()).monthlyRuns, 3);
    currentClock = new Date(currentClock.getTime() + 25000);
    await sweepQuota({ months: [month] });
    assert.equal((await ProviderUsage.findById(month).lean()).monthlyRuns, 0);

    // CP3: Event-loop stall >= 0.5 * staleMs before markDispatched -> handler aborts & refunds safely
    setFaultHook('readEntry', async (phase) => {
      if (phase === 'after') {
        currentClock = new Date(currentClock.getTime() + 12000); // > 0.5 * 20000
      }
    });
    await assert.rejects(
      () =>
        executeWithQuota({
          userId: testUserId,
          problem,
          type: 'SUBMISSION',
          callProvider: async () => {
            providerCalls += 1;
            return { status: 200, body: makeVerifiedRunTestsBody(3) };
          },
          saveSubmission: saveSubHelper
        }),
      (err) => err.code === 'DISPATCH_DEADLINE_EXCEEDED'
    );
    clearFaultHooks();
    assert.equal(providerCalls, 0);
    assert.equal((await ProviderUsage.findById(month).lean()).monthlyRuns, 0);

    // CP4: markDispatched fails before committing -> handler refunds R=3 without calling provider
    setFaultHook('markDispatched', { phase: 'before', times: 1 });
    await assert.rejects(() =>
      executeWithQuota({
        userId: testUserId,
        problem,
        type: 'SUBMISSION',
        callProvider: async () => {
          providerCalls += 1;
          return { status: 200, body: makeVerifiedRunTestsBody(3) };
        },
        saveSubmission: saveSubHelper
      })
    );
    assert.equal(providerCalls, 0);
    assert.equal((await ProviderUsage.findById(month).lean()).monthlyRuns, 0);

    // CP5a: markDispatched commits on DB, throws socket error to live handler -> dispatchToken guard refunds R=3
    setFaultHook('markDispatched', { phase: 'after', times: 1 });
    await assert.rejects(() =>
      executeWithQuota({
        userId: testUserId,
        problem,
        type: 'SUBMISSION',
        callProvider: async () => {
          providerCalls += 1;
          return { status: 200, body: makeVerifiedRunTestsBody(3) };
        },
        saveSubmission: saveSubHelper
      })
    );
    assert.equal(providerCalls, 0);
    assert.equal((await ProviderUsage.findById(month).lean()).monthlyRuns, 0);

    // CP5b: Simulated SIGKILL right after markDispatched commits -> Sweeper marks UNCERTAIN (0 refund!)
    const cp5bCtx = await reserveQuota({
      userId: testUserId,
      problemId: problem._id,
      type: 'SUBMISSION',
      reservedRuns: 3
    });
    await markDispatched(cp5bCtx, crypto.randomUUID());
    currentClock = new Date(currentClock.getTime() + 25000);
    await sweepQuota({ months: [month] });
    let usage = await ProviderUsage.findById(month).lean();
    assert.equal(usage.activeReservations[cp5bCtx.reservationId].status, 'UNCERTAIN');
    assert.equal(usage.monthlyRuns, 3); // Held conservatively!
    await adminSettleReservation({
      reservationId: cp5bCtx.reservationId,
      month,
      billedRuns: 0,
      dispatched: false,
      adminUserId
    });
    assert.equal((await ProviderUsage.findById(month).lean()).monthlyRuns, 0);

    // CP6a: Pre-connect ECONNREFUSED -> NOT_DISPATCHED refund
    const cp6a = await executeWithQuota({
      userId: testUserId,
      problem,
      type: 'SUBMISSION',
      callProvider: async () => {
        const e = new Error('connect ECONNREFUSED');
        e.cause = { code: 'ECONNREFUSED' };
        throw e;
      },
      saveSubmission: saveSubHelper
    });
    assert.equal(cp6a.classification.kind, 'NOT_SENT');
    assert.equal((await ProviderUsage.findById(month).lean()).monthlyRuns, 0);

    // CP6b: Timeout / ECONNRESET during fetch -> UNCERTAIN (0 automatic refund)
    const cp6b = await executeWithQuota({
      userId: testUserId,
      problem,
      type: 'SUBMISSION',
      callProvider: async () => {
        const e = new Error('socket hang up');
        e.cause = { code: 'ECONNRESET' };
        throw e;
      },
      saveSubmission: saveSubHelper
    });
    assert.equal(cp6b.classification.kind, 'UNCERTAIN');
    assert.equal((await ProviderUsage.findById(month).lean()).monthlyRuns, 3);
    await adminSettleReservation({
      reservationId: cp6b.ctx.reservationId,
      month,
      billedRuns: 3,
      dispatched: true,
      adminUserId
    });

    // CP7a: Valid HTTP 200; saveSubmission throws in live handler -> quota STILL settles from memory (billedRuns=3)
    setFaultHook('submissionInsert', { phase: 'before', times: 1 });
    await assert.rejects(() =>
      executeWithQuota({
        userId: testUserId,
        problem,
        type: 'SUBMISSION',
        callProvider: async () => ({ status: 200, body: makeVerifiedRunTestsBody(3) }),
        saveSubmission: saveSubHelper
      })
    );
    usage = await ProviderUsage.findById(month).lean();
    assert.equal(usage.inFlightCount, 0);
    assert.equal(usage.monthlyRuns, 6); // 3 from CP6b admin + 3 from CP7a

    // CP7b: Hard SIGKILL after HTTP 200 before saveSubmission -> Sweeper holds UNCERTAIN (0 refund)
    const cp7bCtx = await reserveQuota({
      userId: testUserId,
      problemId: problem._id,
      type: 'SUBMISSION',
      reservedRuns: 3
    });
    await markDispatched(cp7bCtx, crypto.randomUUID());
    currentClock = new Date(currentClock.getTime() + 25000);
    await sweepQuota({ months: [month] });
    usage = await ProviderUsage.findById(month).lean();
    assert.equal(usage.activeReservations[cp7bCtx.reservationId].status, 'UNCERTAIN');
    await adminSettleReservation({
      reservationId: cp7bCtx.reservationId,
      month,
      billedRuns: 3,
      dispatched: true,
      adminUserId
    });

    // CP8: saveSubmission commits; settle throws before committing -> Sweeper Row 12 settles from Submission.billingEvidence
    setFaultHook('settle', { phase: 'before', times: 1 });
    await assert.rejects(() =>
      executeWithQuota({
        userId: testUserId,
        problem,
        type: 'SUBMISSION',
        callProvider: async () => ({ status: 200, body: makeVerifiedRunTestsBody(3) }),
        saveSubmission: saveSubHelper
      })
    );
    currentClock = new Date(currentClock.getTime() + 25000);
    const cp8Sweep = await sweepQuota({ months: [month] });
    assert.equal(cp8Sweep.settled, 1);
    assert.equal(cp8Sweep.purged, 1);

    // CP9, CP10, CP11, CP12: Faults at settle(after), projectionInsert(before), purge(before), purge(after)
    for (const [boundary, phase] of [
      ['settle', 'after'],
      ['projectionInsert', 'before'],
      ['purge', 'before'],
      ['purge', 'after']
    ]) {
      setFaultHook(boundary, { phase, times: 1 });
      await executeWithQuota({
        userId: testUserId,
        type: 'RUN',
        callProvider: async () => ({ status: 200, body: makeVerifiedRunBody() })
      });
      clearFaultHooks();
      await sweepQuota({ months: [month] });
      assert.equal((await verifyLedgerConservation(month)).valid, true);
    }

    usage = await ProviderUsage.findById(month).lean();
    assert.equal(usage.inFlightCount, 0);
    assert.equal(usage.ledgerEntryCount, 0);
    assert.equal((await verifyLedgerConservation(month)).valid, true);
  });

  // =========================================================================
  // AT-5: Startup Checks, Write Concerns, IST Rollover & Boundary Hammer
  // =========================================================================
  test('AT-5: Startup validation, dev/prod write concerns, IST rollover, and quota boundary hammer', async () => {
    // 1. Config validator rejects malformed / unsafe configurations
    assert.throws(
      () => validateCodingConfig({ ...BASE_TEST_ENV, ONLINECOMPILER_DAILY_LIMIT: '5000' }, { strict: true }),
      CodingConfigError
    );
    assert.throws(
      () =>
        validateCodingConfig(
          { ...BASE_TEST_ENV, ONLINECOMPILER_QUOTA_TIMEZONE: 'Mars/Olympus_Mons' },
          { strict: true }
        ),
      CodingConfigError
    );
    assert.throws(
      () =>
        validateCodingConfig(
          { ...BASE_TEST_ENV, ONLINECOMPILER_QUOTA_STALE_MS: '10000' }, // < 4 * 5000
          { strict: true }
        ),
      CodingConfigError
    );
    assert.throws(
      () =>
        validateCodingConfig(
          { ...BASE_TEST_ENV, ONLINECOMPILER_MAX_LEDGER_ENTRIES: '6000' }, // > 5000
          { strict: true }
        ),
      CodingConfigError
    );
    assert.throws(
      () =>
        validateCodingConfig(
          { ...BASE_TEST_ENV, ONLINECOMPILER_UNCERTAIN_AUTO_SETTLE: 'true' }, // missing billingSemanticsVerified
          { strict: true }
        ),
      CodingConfigError
    );
    assert.throws(
      () =>
        validateCodingConfig(
          { ...BASE_TEST_ENV, ONLINECOMPILER_VERIFIED_4XX_ZERO_BILL: 'true' },
          { strict: true }
        ),
      CodingConfigError
    );
    assert.throws(
      () =>
        validateCodingConfig(
          { ...BASE_TEST_ENV, ONLINECOMPILER_VERIFIED_SKIPPED_ZERO_BILL: 'true' },
          { strict: true }
        ),
      CodingConfigError
    );

    // 2. Topology & Write-Concern profiles
    const devStandalone = computePersistenceProfile('STANDALONE', { NODE_ENV: 'development' });
    assert.deepEqual(devStandalone.writeOpts, {
      writeConcern: { w: 1, j: true, wtimeoutMS: 5000 }
    });
    assert.deepEqual(devStandalone.readOpts, { readPreference: 'primary' });

    const prodReplica = computePersistenceProfile('REPLICA_SET', { NODE_ENV: 'production' });
    assert.deepEqual(prodReplica.writeOpts, {
      writeConcern: { w: 'majority', j: true, wtimeoutMS: 10000 }
    });
    assert.deepEqual(prodReplica.readOpts, {
      readConcern: { level: 'majority' },
      readPreference: 'primary'
    });

    assert.throws(
      () => computePersistenceProfile('STANDALONE', { NODE_ENV: 'production' }),
      TopologyError
    );

    const prodStandaloneOverride = computePersistenceProfile('STANDALONE', {
      NODE_ENV: 'production',
      ALLOW_STANDALONE_MONGODB_IN_PROD: 'true'
    });
    assert.equal(prodStandaloneOverride.writeOpts.writeConcern.w, 1);

    // 3. Index verification passes on live MongoDB
    const idxSummary = await ensureAndVerifyCodingIndexes();
    assert.ok(idxSummary.Problem >= 2);
    assert.ok(idxSummary.Submission >= 3);

    // 4. Asia/Kolkata rollover: 23:59:59 IST Oct 31 (18:29:59Z) -> 00:00:03 IST Nov 1 (18:30:03Z)
    currentClock = new Date('2026-10-31T18:29:59.000Z');
    const octWin = getQuotaWindow(currentClock, 'Asia/Kolkata');
    assert.equal(octWin.month, '2026-10');
    assert.equal(octWin.date, '2026-10-31');

    const rolloverCtx = await reserveQuota({
      userId: testUserId,
      problemId: sampleProblemId,
      type: 'SUBMISSION',
      reservedRuns: 4
    });
    await markDispatched(rolloverCtx, crypto.randomUUID());

    // Advance clock into November 1 IST before settling
    currentClock = new Date('2026-10-31T18:30:03.000Z');
    const novWin = getQuotaWindow(currentClock, 'Asia/Kolkata');
    assert.equal(novWin.month, '2026-11');
    assert.equal(novWin.date, '2026-11-01');

    await settle(rolloverCtx, {
      billedRuns: 2,
      basis: 'ADMIN_VERIFIED',
      dispatched: true,
      committedBy: 'ADMIN:ROLLOVER',
      guards: [{ status: 'DISPATCHED' }]
    });
    await projectAndPurge(rolloverCtx.month, rolloverCtx.reservationId);

    const octDoc = await ProviderUsage.findById('2026-10').lean();
    const novDoc = await ProviderUsage.findById('2026-11').lean();
    assert.equal(octDoc.monthlyRuns, 2);
    assert.equal(novDoc, null);
    assert.equal((await verifyLedgerConservation('2026-10')).valid, true);

    // 5. Quota boundary hammer: 15 concurrent 2-run submissions against 8 remaining runs
    currentClock = new Date('2026-11-02T06:00:00.000Z');
    applyTestConfig({
      ONLINECOMPILER_MONTHLY_QUOTA: '8',
      ONLINECOMPILER_DAILY_LIMIT: '8',
      ONLINECOMPILER_MAX_OPEN_RESERVATIONS: '50',
      ONLINECOMPILER_MAX_LEDGER_ENTRIES: '100'
    });

    const hammer = await Promise.allSettled(
      Array.from({ length: 15 }, () =>
        reserveQuota({
          userId: testUserId,
          problemId: sampleProblemId,
          type: 'SUBMISSION',
          reservedRuns: 2
        })
      )
    );
    const hammerSuccess = hammer.filter((r) => r.status === 'fulfilled');
    const hammerFail = hammer.filter((r) => r.status === 'rejected');
    assert.equal(hammerSuccess.length, 4);
    assert.equal(hammerFail.length, 11);

    const novHammerDoc = await ProviderUsage.findById('2026-11').lean();
    assert.equal(novHammerDoc.monthlyRuns, 8);
    assert.equal(novHammerDoc.inFlightCount, 4);
    assert.equal((await verifyLedgerConservation('2026-11')).valid, true);
  });

  // =========================================================================
  // AT-6: Seeded 300-Step Randomized Fault-Injection & Shadow Ledger Test
  // =========================================================================
  test('AT-6: 300-step seeded randomized fault-injection test preserves conservation & shadow ledger at every step', async () => {
    const rand = createPrng(20261028);
    const monthlyQuota = 120;
    const dailyLimit = 50;
    const maxOpen = 12;
    const maxLedger = 30;

    applyTestConfig({
      ONLINECOMPILER_MONTHLY_QUOTA: String(monthlyQuota),
      ONLINECOMPILER_DAILY_LIMIT: String(dailyLimit),
      ONLINECOMPILER_MAX_OPEN_RESERVATIONS: String(maxOpen),
      ONLINECOMPILER_MAX_LEDGER_ENTRIES: String(maxLedger)
    });

    currentClock = new Date('2026-10-29T10:00:00.000Z');
    const touchedMonths = new Set(['2026-10']);

    const boundaries = [
      'reserve',
      'markDispatched',
      'transitionUncertain',
      'submissionInsert',
      'settle',
      'projectionInsert',
      'purge'
    ];

    for (let step = 0; step < 300; step += 1) {
      clearFaultHooks();

      // Advance clock occasionally across hours/days/months
      const clockRoll = rand();
      if (clockRoll < 0.12) {
        currentClock = new Date(currentClock.getTime() + 30000); // +30s (> staleMs)
      } else if (clockRoll < 0.16) {
        currentClock = new Date(currentClock.getTime() + 12 * 3600 * 1000); // +12h (crosses days/months)
      } else {
        currentClock = new Date(currentClock.getTime() + 500);
      }
      touchedMonths.add(getQuotaWindow(currentClock, 'Asia/Kolkata').month);

      const actionRoll = rand();

      if (actionRoll < 0.62) {
        // Random execution with optional fault injection
        if (rand() < 0.35) {
          const b = boundaries[Math.floor(rand() * boundaries.length)];
          const phase = rand() < 0.5 ? 'before' : 'after';
          setFaultHook(b, { phase, times: 1 });
        }

        const isSub = rand() < 0.65;
        const numTests = isSub ? 2 + Math.floor(rand() * 5) : 1;
        const problem = isSub ? makeProblemStub(sampleProblemId, numTests) : null;
        const outcomeRoll = rand();

        try {
          await executeWithQuota({
            userId: testUserId,
            problem,
            type: isSub ? 'SUBMISSION' : 'RUN',
            callProvider: async () => {
              if (outcomeRoll < 0.55) {
                return {
                  status: 200,
                  body: isSub ? makeVerifiedRunTestsBody(numTests, 'accepted') : makeVerifiedRunBody()
                };
              }
              if (outcomeRoll < 0.7) {
                const err = new Error('DNS fail');
                err.cause = { code: 'ENOTFOUND' };
                throw err;
              }
              if (outcomeRoll < 0.85) {
                return { status: 429, body: { detail: 'rate limit' } };
              }
              return {
                status: 200,
                body: isSub
                  ? {
                      verdict: 'compile_error',
                      compile_error: 'SyntaxError',
                      tests: Array.from({ length: numTests }, (_, i) => ({
                        verdict: 'skipped',
                        hidden: i > 0
                      }))
                    }
                  : { output: 123 } // malformed RUN
              };
            },
            saveSubmission: isSub
              ? ({ reservationId, billingEvidence }) =>
                  createSubmissionWithHook(
                    {
                      userId: testUserId,
                      problemId: problem._id,
                      reservationId,
                      language: 'python',
                      compiler: 'python-3.14',
                      code: `step_${step}`,
                      verdict: billingEvidence ? 'ACCEPTED' : 'EXECUTION_UNCERTAIN',
                      passedCount: billingEvidence ? numTests : 0,
                      totalCount: numTests,
                      billingEvidence
                    },
                    { reservationId }
                  )
              : undefined
          });
        } catch {
          // Expected under injected faults / quota limits
        }
      } else if (actionRoll < 0.85) {
        // Recovery sweep (with occasional fault)
        if (rand() < 0.2) {
          const b = ['settle', 'projectionInsert', 'purge'][Math.floor(rand() * 3)];
          setFaultHook(b, { phase: rand() < 0.5 ? 'before' : 'after', times: 1 });
        }
        try {
          await sweepQuota({ months: Array.from(touchedMonths) });
        } catch {
          // Expected under injected sweep faults
        }
      } else {
        // Admin resolution of one UNCERTAIN entry if any exist
        clearFaultHooks();
        const { readOpts } = getPersistenceOptions();
        const docs = await ProviderUsage.find(
          { _id: { $in: Array.from(touchedMonths) } },
          null,
          readOpts
        ).lean();
        let target = null;
        let targetMonth = null;
        for (const d of docs) {
          const unc = Object.values(d.activeReservations || {}).find(
            (e) => e && e.status === 'UNCERTAIN' && !e.conflict
          );
          if (unc) {
            target = unc;
            targetMonth = d._id;
            break;
          }
        }
        if (target) {
          const billed = Math.floor(rand() * (target.reservedRuns + 1));
          await adminSettleReservation({
            reservationId: target.reservationId,
            month: targetMonth,
            billedRuns: billed,
            dispatched: billed > 0 ? true : rand() < 0.5,
            adminUserId
          });
        }
      }

      clearFaultHooks();

      // Assert ALL conservation & shadow-ledger invariants after EVERY SINGLE STEP
      for (const m of touchedMonths) {
        const check = await verifyLedgerConservation(m);
        assert.equal(
          check.valid,
          true,
          `Step ${step} (${m}) conservation violation: ${check.violations.join('; ')}`
        );

        const doc = await ProviderUsage.findById(m).lean();
        if (doc) {
          assert.ok(doc.monthlyRuns >= 0 && doc.monthlyRuns <= monthlyQuota);
          assert.ok(doc.inFlightCount >= 0 && doc.inFlightCount <= maxOpen);
          assert.ok(doc.ledgerEntryCount >= 0 && doc.ledgerEntryCount <= maxLedger);
          assert.equal(doc.monthlyRuns, doc.monthlySingleRuns + doc.monthlyTestRuns);

          for (const dayBucket of Object.values(doc.days || {})) {
            assert.ok(dayBucket.dailyRuns >= 0 && dayBucket.dailyRuns <= dailyLimit);
            assert.equal(dayBucket.dailyRuns, dayBucket.dailySingleRuns + dayBucket.dailyTestRuns);
          }

          // Independent test-side shadow computation
          const history = await ExecutionReservation.find({ month: m }).lean();
          const activeKeys = new Set(Object.keys(doc.activeReservations || {}));
          let shadowRuns = 0;
          for (const e of Object.values(doc.activeReservations || {})) {
            shadowRuns += e.status === 'SETTLED' ? e.terminal.billedRuns : e.reservedRuns;
          }
          for (const h of history) {
            if (!activeKeys.has(String(h._id))) {
              shadowRuns += h.terminal.billedRuns;
            }
          }
          assert.equal(doc.monthlyRuns, shadowRuns, `Step ${step} shadow ledger mismatch in ${m}`);
        }
      }
    }
  });
});
