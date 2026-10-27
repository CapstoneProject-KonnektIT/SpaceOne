const crypto = require('crypto');
const mongoose = require('mongoose');
const {
  ProviderUsage,
  ExecutionReservation,
  QuotaDiscrepancy,
  Submission
} = require('../models');
const {
  validateCodingConfig,
  getCodingConfig,
  createHttpError
} = require('../config/codingConfig');
const { validateRunCount, classifyOutcome } = require('./codeExecutionService');
const {
  probeAndConfigureTopology,
  getPersistenceOptions,
  ensureAndVerifyCodingIndexes,
  ensureMonthDoc,
  ensureDayBucket,
  reserveEntryUpdate,
  readLedgerEntry,
  findLedgerEntryAnyMonth,
  markDispatchedUpdate,
  transitionUncertainUpdate,
  settleEntryUpdate,
  insertHistoryProjection,
  readHistoryProjection,
  purgeSettledEntryUpdate,
  flagLedgerEntryUpdate,
  insertDiscrepancyDoc
} = require('./quotaStore');

const OPEN_STATUSES = new Set(['RESERVED', 'DISPATCHED', 'UNCERTAIN']);
const ALL_LEDGER_STATUSES = new Set(['RESERVED', 'DISPATCHED', 'UNCERTAIN', 'SETTLED']);

const p = (id, field) => (field ? `activeReservations.${id}.${field}` : `activeReservations.${id}`);

// Clock override restricted to NODE_ENV === 'test' for deterministic rollover/sweeper testing
let clockOverride = null;
const setClockOverride = (fnOrNull) => {
  if (fnOrNull !== null && process.env.NODE_ENV !== 'test') {
    throw new Error('Clock override is restricted to NODE_ENV=test');
  }
  clockOverride = fnOrNull;
};
const nowDate = () => (clockOverride ? clockOverride() : new Date());

// Module initialization state
let moduleState = {
  initialized: false,
  executionReady: false,
  topology: null,
  persistenceProfile: null,
  reason: 'NOT_INITIALIZED'
};

/**
 * Formats a Date into { month: 'YYYY-MM', date: 'YYYY-MM-DD' } in the configured IANA timezone.
 */
const getQuotaWindow = (dateInput = nowDate(), timeZone = 'Asia/Kolkata') => {
  const dateObj = dateInput instanceof Date ? dateInput : new Date(dateInput);
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).formatToParts(dateObj);

  const year = parts.find((pt) => pt.type === 'year')?.value;
  const monthNum = parts.find((pt) => pt.type === 'month')?.value;
  const dayNum = parts.find((pt) => pt.type === 'day')?.value;

  if (!year || !monthNum || !dayNum) {
    throw new Error(`Failed to compute quota window for timezone "${timeZone}"`);
  }

  return {
    month: `${year}-${monthNum}`,
    date: `${year}-${monthNum}-${dayNum}`
  };
};

/**
 * Canonical JSON serialization for deterministic SHA-256 discrepancy IDs.
 */
const stableJson = (val) => {
  if (val === null || val === undefined) return 'null';
  if (val instanceof Date) return JSON.stringify(val.toISOString());
  if (val instanceof mongoose.Types.ObjectId) return JSON.stringify(val.toString());
  if (typeof val !== 'object') return JSON.stringify(val);
  if (Array.isArray(val)) {
    return `[${val.map((item) => stableJson(item)).join(',')}]`;
  }
  const keys = Object.keys(val).sort();
  return `{${keys
    .filter((k) => val[k] !== undefined)
    .map((k) => `${JSON.stringify(k)}:${stableJson(val[k])}`)
    .join(',')}}`;
};

const validateSettlement = (reservedRuns, { billedRuns, refundedRuns, basis, dispatched }) => {
  if (!Number.isInteger(reservedRuns) || reservedRuns < 1 || reservedRuns > 8) {
    throw createHttpError(500, `Invalid reservedRuns=${reservedRuns} in settlement`, 'QUOTA_INVARIANT');
  }
  if (!Number.isInteger(billedRuns) || billedRuns < 0 || billedRuns > reservedRuns) {
    throw createHttpError(
      400,
      `billedRuns (${billedRuns}) must be an integer between 0 and reservedRuns (${reservedRuns})`,
      'INVALID_BILLED_RUNS'
    );
  }
  if (!Number.isInteger(refundedRuns) || refundedRuns !== reservedRuns - billedRuns) {
    throw createHttpError(
      500,
      `Refund arithmetic violation: expected ${reservedRuns - billedRuns}, got ${refundedRuns}`,
      'QUOTA_INVARIANT'
    );
  }
  if (typeof dispatched !== 'boolean') {
    throw createHttpError(400, 'dispatched must be a boolean', 'INVALID_SETTLEMENT');
  }

  switch (basis) {
    case 'NOT_DISPATCHED':
      if (billedRuns !== 0 || dispatched !== false) {
        throw createHttpError(
          500,
          'NOT_DISPATCHED requires billedRuns=0 and dispatched=false',
          'QUOTA_INVARIANT'
        );
      }
      break;
    case 'PROVIDER_REJECTED':
      if (billedRuns !== 0 || dispatched !== true) {
        throw createHttpError(
          500,
          'PROVIDER_REJECTED requires billedRuns=0 and dispatched=true',
          'QUOTA_INVARIANT'
        );
      }
      break;
    case 'PROVIDER_VERIFIED':
      if (dispatched !== true) {
        throw createHttpError(500, 'PROVIDER_VERIFIED requires dispatched=true', 'QUOTA_INVARIANT');
      }
      break;
    case 'CONSERVATIVE_UNVERIFIED':
      if (billedRuns !== reservedRuns || dispatched !== true) {
        throw createHttpError(
          500,
          'CONSERVATIVE_UNVERIFIED requires billedRuns=reservedRuns and dispatched=true',
          'QUOTA_INVARIANT'
        );
      }
      break;
    case 'ADMIN_VERIFIED':
      if (!dispatched && billedRuns !== 0) {
        throw createHttpError(
          400,
          'Undispatched ADMIN_VERIFIED settlement must have billedRuns=0',
          'INVALID_ADMIN_SETTLEMENT'
        );
      }
      break;
    default:
      throw createHttpError(500, `Unknown settlement basis "${basis}"`, 'QUOTA_INVARIANT');
  }
};

const sameTerminal = (a, b) => {
  if (!a || !b) return false;
  return (
    a.billedRuns === b.billedRuns &&
    a.refundedRuns === b.refundedRuns &&
    a.basis === b.basis &&
    a.dispatched === b.dispatched
  );
};

const entryMatchesProjection = (proj, entry) => {
  if (!proj || !entry) return false;
  const projUser = String(proj.userId);
  const entryUser = String(entry.userId);
  const projProb = proj.problemId ? String(proj.problemId) : null;
  const entryProb = entry.problemId ? String(entry.problemId) : null;
  return (
    String(proj._id) === String(entry.reservationId) &&
    projUser === entryUser &&
    projProb === entryProb &&
    proj.type === entry.type &&
    proj.reservedRuns === entry.reservedRuns &&
    proj.month === entry.month &&
    proj.date === entry.date
  );
};

/**
 * Append-only, idempotent discrepancy recorder.
 */
const recordDiscrepancy = async ({ reservationId, month }, code, details = {}) => {
  const digest = crypto
    .createHash('sha256')
    .update(stableJson(details))
    .digest('hex')
    .slice(0, 24);
  const id = `${reservationId}:${code}:${digest}`;

  try {
    await insertDiscrepancyDoc(
      {
        _id: id,
        reservationId: String(reservationId),
        month: String(month),
        code,
        details,
        status: 'OPEN'
      },
      { reservationId, month, code }
    );
  } catch (err) {
    if (!err || err.code !== 11000) throw err;
  }
  return id;
};

/**
 * Quarantines an authoritative ledger entry without altering any counters.
 */
const flagEntry = async (ctx, expectedStatus, code, details = {}) => {
  const discrepancyId = await recordDiscrepancy(ctx, code, details);
  const flaggedAt = nowDate();
  const filter = {
    _id: ctx.month,
    [p(ctx.reservationId, 'reservationId')]: ctx.reservationId,
    [p(ctx.reservationId, 'conflict')]: null
  };
  if (expectedStatus) {
    filter[p(ctx.reservationId, 'status')] = expectedStatus;
  }

  await flagLedgerEntryUpdate(
    filter,
    {
      $set: {
        [p(ctx.reservationId, 'conflict')]: {
          discrepancyId,
          code,
          flaggedAt
        }
      }
    },
    { reservationId: ctx.reservationId, month: ctx.month, code }
  );

  return discrepancyId;
};

/**
 * Atomically reserves quota and enforces BOTH capacity limits:
 *   1. inFlightCount < ONLINECOMPILER_MAX_OPEN_RESERVATIONS
 *   2. ledgerEntryCount < ONLINECOMPILER_MAX_LEDGER_ENTRIES
 *   3. monthlyRuns + R <= ONLINECOMPILER_MONTHLY_QUOTA
 *   4. days[date].dailyRuns + R <= ONLINECOMPILER_DAILY_LIMIT
 * Increments inFlightCount, ledgerEntryCount, and all 4 run counters in the same atomic write.
 */
const reserveQuota = async ({ userId, problemId = null, type, reservedRuns }) => {
  if (!userId) {
    throw createHttpError(400, 'userId is required to reserve execution quota', 'INVALID_USER');
  }
  validateRunCount(type, reservedRuns);

  const cfg = getCodingConfig({ requireConfigured: true });
  const createdAt = nowDate();
  const { month, date } = getQuotaWindow(createdAt, cfg.timeZone);
  const reservationId = crypto.randomUUID();
  const cat = type === 'SUBMISSION' ? 'TestRuns' : 'SingleRuns';

  await ensureMonthDoc(month);
  await ensureDayBucket(month, date);

  const userObjId =
    userId instanceof mongoose.Types.ObjectId ? userId : new mongoose.Types.ObjectId(String(userId));
  const problemObjId = problemId
    ? problemId instanceof mongoose.Types.ObjectId
      ? problemId
      : new mongoose.Types.ObjectId(String(problemId))
    : null;

  const entry = {
    reservationId,
    userId: userObjId,
    problemId: problemObjId,
    type,
    reservedRuns,
    month,
    date,
    status: 'RESERVED',
    dispatchToken: null,
    createdAt,
    dispatchedAt: null,
    uncertainAt: null,
    uncertainMeta: null,
    terminal: null,
    conflict: null
  };

  const filter = {
    _id: month,
    [`days.${date}`]: { $exists: true },
    [p(reservationId)]: { $exists: false },
    inFlightCount: { $lt: cfg.maxOpenReservations },
    ledgerEntryCount: { $lt: cfg.maxLedgerEntries },
    monthlyRuns: { $lte: cfg.monthlyQuota - reservedRuns },
    [`days.${date}.dailyRuns`]: { $lte: cfg.dailyLimit - reservedRuns }
  };

  const update = {
    $set: {
      [p(reservationId)]: entry
    },
    $inc: {
      inFlightCount: 1,
      ledgerEntryCount: 1,
      monthlyRuns: reservedRuns,
      [`monthly${cat}`]: reservedRuns,
      [`days.${date}.dailyRuns`]: reservedRuns,
      [`days.${date}.daily${cat}`]: reservedRuns
    }
  };

  const res = await reserveEntryUpdate(filter, update, {
    reservationId,
    month,
    date,
    type,
    reservedRuns
  });

  if (res.modifiedCount !== 1) {
    const { readOpts } = getPersistenceOptions();
    const doc = await ProviderUsage.findById(
      month,
      {
        monthlyRuns: 1,
        inFlightCount: 1,
        ledgerEntryCount: 1,
        [`days.${date}.dailyRuns`]: 1
      },
      readOpts
    ).lean();

    if (doc) {
      if (doc.inFlightCount >= cfg.maxOpenReservations) {
        throw createHttpError(
          503,
          'Maximum concurrent open reservations reached. Please retry shortly.',
          'QUOTA_OPEN_CAP_EXCEEDED'
        );
      }
      if (doc.ledgerEntryCount >= cfg.maxLedgerEntries) {
        throw createHttpError(
          503,
          'Execution quota ledger capacity reached. Please retry after background cleanup.',
          'QUOTA_LEDGER_CAP_EXCEEDED'
        );
      }
      const currentDaily = doc.days?.[date]?.dailyRuns || 0;
      if (currentDaily + reservedRuns > cfg.dailyLimit) {
        throw createHttpError(
          503,
          'Daily code execution quota limit reached. Please try again tomorrow.',
          'DAILY_QUOTA_EXCEEDED'
        );
      }
      if (doc.monthlyRuns + reservedRuns > cfg.monthlyQuota) {
        throw createHttpError(
          503,
          'Monthly code execution quota limit reached.',
          'MONTHLY_QUOTA_EXCEEDED'
        );
      }
    }

    throw createHttpError(503, 'Execution quota reservation unavailable', 'QUOTA_EXCEEDED');
  }

  // Authoritative read-back check
  const committed = await readLedgerEntry(month, reservationId);
  if (
    !committed ||
    committed.reservationId !== reservationId ||
    String(committed.userId) !== String(userObjId) ||
    committed.type !== type ||
    committed.reservedRuns !== reservedRuns ||
    committed.status !== 'RESERVED'
  ) {
    await recordDiscrepancy({ reservationId, month }, 'RESERVE_READBACK_MISMATCH', {
      expected: entry,
      committed
    });
    throw createHttpError(500, 'Quota reservation verification failed', 'RESERVE_VERIFICATION_FAILED');
  }

  return {
    reservationId,
    userId: userObjId,
    problemId: problemObjId,
    type,
    reservedRuns,
    month,
    date,
    createdAt,
    createdAtMs: createdAt.getTime()
  };
};

/**
 * Atomically transitions RESERVED -> DISPATCHED before calling the external provider.
 */
const markDispatched = async (ctx, dispatchToken) => {
  if (!dispatchToken || typeof dispatchToken !== 'string') {
    throw new Error('dispatchToken is required for markDispatched');
  }
  const dispatchedAt = nowDate();
  const filter = {
    _id: ctx.month,
    [p(ctx.reservationId, 'reservationId')]: ctx.reservationId,
    [p(ctx.reservationId, 'status')]: 'RESERVED',
    [p(ctx.reservationId, 'conflict')]: null
  };
  const update = {
    $set: {
      [p(ctx.reservationId, 'status')]: 'DISPATCHED',
      [p(ctx.reservationId, 'dispatchToken')]: dispatchToken,
      [p(ctx.reservationId, 'dispatchedAt')]: dispatchedAt
    }
  };

  const res = await markDispatchedUpdate(filter, update, {
    reservationId: ctx.reservationId,
    month: ctx.month,
    dispatchToken
  });
  return res.modifiedCount === 1;
};

/**
 * Exact atomic single-document settlement.
 * Guards OPEN status, metadata, non-negative counters, and conflict state together,
 * commits status='SETTLED' + terminal + counter refunds + inFlightCount=-1 in one write,
 * and resolves concurrent races or ambiguous errors via read-back of settlementId.
 */
const settle = async (
  ctx,
  { billedRuns, basis, dispatched, committedBy, guards, allowQuarantined = false }
) => {
  const id = ctx.reservationId;
  const R = ctx.reservedRuns;
  const refundedRuns = R - billedRuns;
  validateSettlement(R, { billedRuns, refundedRuns, basis, dispatched });

  if (!Array.isArray(guards) || guards.length === 0) {
    throw createHttpError(500, 'settle() requires a non-empty guards array', 'QUOTA_INVARIANT');
  }
  for (const g of guards) {
    if (!g || !OPEN_STATUSES.has(g.status)) {
      throw createHttpError(
        500,
        `settle() guard status must be OPEN, got "${g?.status}"`,
        'QUOTA_INVARIANT'
      );
    }
  }

  const settlementId = crypto.randomUUID();
  const terminal = {
    settlementId,
    billedRuns,
    refundedRuns,
    basis,
    dispatched,
    committedBy,
    committedAt: nowDate()
  };

  const cat = ctx.type === 'SUBMISSION' ? 'TestRuns' : 'SingleRuns';
  const reqCounter = ctx.type === 'SUBMISSION' ? 'SubmissionsCount' : 'RunRequestsCount';

  const filter = {
    _id: ctx.month,
    [p(id, 'reservationId')]: id,
    [p(id, 'reservedRuns')]: R,
    [p(id, 'type')]: ctx.type,
    [p(id, 'month')]: ctx.month,
    [p(id, 'date')]: ctx.date,
    inFlightCount: { $gte: 1 },
    monthlyRuns: { $gte: refundedRuns },
    [`monthly${cat}`]: { $gte: refundedRuns },
    [`days.${ctx.date}.dailyRuns`]: { $gte: refundedRuns },
    [`days.${ctx.date}.daily${cat}`]: { $gte: refundedRuns },
    $or: guards.map((g) => {
      const clause = { [p(id, 'status')]: g.status };
      if (g.dispatchToken !== undefined) {
        clause[p(id, 'dispatchToken')] = g.dispatchToken;
      }
      return clause;
    })
  };

  if (!allowQuarantined) {
    filter[p(id, 'conflict')] = null;
  }

  const inc = { inFlightCount: -1 };
  if (refundedRuns > 0) {
    inc.monthlyRuns = -refundedRuns;
    inc[`monthly${cat}`] = -refundedRuns;
    inc[`days.${ctx.date}.dailyRuns`] = -refundedRuns;
    inc[`days.${ctx.date}.daily${cat}`] = -refundedRuns;
  }
  if (dispatched) {
    inc[`monthly${reqCounter}`] = 1;
    inc[`days.${ctx.date}.daily${reqCounter}`] = 1;
  }

  const setFields = {
    [p(id, 'status')]: 'SETTLED',
    [p(id, 'terminal')]: terminal
  };
  if (allowQuarantined) {
    setFields[p(id, 'conflict')] = null;
  }

  const update = {
    $set: setFields,
    $inc: inc
  };

  let modified = false;
  let writeErr = null;
  try {
    const res = await settleEntryUpdate(filter, update, {
      reservationId: id,
      month: ctx.month,
      settlementId,
      basis,
      billedRuns
    });
    modified = res.modifiedCount === 1;
  } catch (err) {
    writeErr = err;
  }

  // Authoritative read-back resolves concurrent races and ambiguous write outcomes
  const committed = await readLedgerEntry(ctx.month, id);

  if (committed?.status === 'SETTLED') {
    const appliedByThisCall = committed.terminal?.settlementId === settlementId;
    if (sameTerminal(committed.terminal, terminal)) {
      return {
        outcome: 'SETTLED',
        terminal: committed.terminal,
        applied: modified || appliedByThisCall
      };
    }
    await recordDiscrepancy(ctx, 'TERMINAL_MISMATCH', {
      committed: committed.terminal,
      proposed: terminal
    });
    return {
      outcome: 'ALREADY_SETTLED_DIFFERENT',
      terminal: committed.terminal,
      applied: false
    };
  }

  if (!committed) {
    const proj = await readHistoryProjection(id);
    if (proj) {
      if (!sameTerminal(proj.terminal, terminal)) {
        await recordDiscrepancy(ctx, 'TERMINAL_MISMATCH_POST_PURGE', {
          committed: proj.terminal,
          proposed: terminal
        });
        return {
          outcome: 'ALREADY_SETTLED_DIFFERENT',
          terminal: proj.terminal,
          applied: false
        };
      }
      return {
        outcome: 'SETTLED',
        terminal: proj.terminal,
        applied: false
      };
    }
    await recordDiscrepancy(ctx, 'SETTLE_MISSING_ENTRY_AND_HISTORY', { proposed: terminal });
    throw createHttpError(
      500,
      `Reservation ${id} missing from both activeReservations and ExecutionReservation`,
      'QUOTA_INVARIANT'
    );
  }

  if (committed.conflict && !allowQuarantined) {
    return {
      outcome: 'BLOCKED_BY_CONFLICT',
      conflict: committed.conflict,
      applied: false
    };
  }

  // Entry is still OPEN -> single-document update definitely did NOT commit
  if (writeErr) {
    throw writeErr;
  }

  if (
    committed.reservedRuns !== R ||
    committed.type !== ctx.type ||
    committed.date !== ctx.date ||
    committed.month !== ctx.month
  ) {
    await flagEntry(ctx, committed.status, 'SETTLE_METADATA_MISMATCH', {
      stored: committed,
      expected: ctx
    });
    return {
      outcome: 'BLOCKED_BY_CONFLICT',
      applied: false
    };
  }

  // Check if a counter non-negativity guard rejected the update
  if (refundedRuns > 0) {
    const { readOpts } = getPersistenceOptions();
    const doc = await ProviderUsage.findById(ctx.month, null, readOpts).lean();
    const dayObj = doc?.days?.[ctx.date];
    if (
      !doc ||
      doc.inFlightCount < 1 ||
      doc.monthlyRuns < refundedRuns ||
      doc[`monthly${cat}`] < refundedRuns ||
      (dayObj?.dailyRuns ?? 0) < refundedRuns ||
      (dayObj?.[`daily${cat}`] ?? 0) < refundedRuns
    ) {
      await flagEntry(ctx, committed.status, 'COUNTER_UNDERFLOW_GUARD_TRIPPED', {
        refundedRuns,
        monthlyRuns: doc?.monthlyRuns,
        dailyRuns: dayObj?.dailyRuns,
        inFlightCount: doc?.inFlightCount
      });
      return {
        outcome: 'COUNTER_GUARD_REJECTED',
        applied: false
      };
    }
  }

  return {
    outcome: 'GUARD_NOT_MATCHED',
    status: committed.status,
    applied: false
  };
};

/**
 * Inserts the immutable ExecutionReservation history copy (ignoring E11000 duplicates),
 * verifies every field against the authoritative settled ledger entry, and only then
 * atomically $unsets activeReservations[id] and decrements ledgerEntryCount by 1.
 */
const projectAndPurge = async (month, reservationId) => {
  const e = await readLedgerEntry(month, reservationId);
  if (!e) {
    return { done: true, purged: false, conflict: false };
  }
  if (e.status !== 'SETTLED' || e.conflict) {
    return { done: false, purged: false, conflict: Boolean(e.conflict) };
  }

  const expected = {
    _id: reservationId,
    userId: e.userId,
    problemId: e.problemId ?? null,
    type: e.type,
    reservedRuns: e.reservedRuns,
    month: e.month,
    date: e.date,
    createdAt: e.createdAt,
    dispatchedAt: e.dispatchedAt ?? null,
    terminal: e.terminal
  };

  try {
    await insertHistoryProjection(expected, { reservationId, month });
  } catch (err) {
    if (!err || err.code !== 11000) throw err;
  }

  const stored = await readHistoryProjection(reservationId);
  if (!stored) {
    throw new Error(`ExecutionReservation ${reservationId} not confirmed after insert`);
  }

  if (!entryMatchesProjection(stored, e) || !sameTerminal(stored.terminal, e.terminal)) {
    await flagEntry({ reservationId, month }, 'SETTLED', 'PROJECTION_MISMATCH', {
      stored,
      expected
    });
    return { done: false, purged: false, conflict: true };
  }

  const res = await purgeSettledEntryUpdate(
    {
      _id: month,
      [p(reservationId, 'status')]: 'SETTLED',
      [p(reservationId, 'conflict')]: null,
      ledgerEntryCount: { $gte: 1 }
    },
    {
      $unset: { [p(reservationId)]: '' },
      $inc: { ledgerEntryCount: -1 }
    },
    { reservationId, month }
  );

  return { done: true, purged: res.modifiedCount === 1, conflict: false };
};

const inspectSubmissionEvidence = (entryLike, sub) => {
  if (!sub) return { state: 'NONE', ev: null };
  if (entryLike && entryLike.type === 'RUN') {
    return { state: 'INVALID', reason: 'SUBMISSION_FOR_RUN', ev: sub.billingEvidence };
  }
  const ev = sub.billingEvidence;
  if (ev === null || ev === undefined) {
    return { state: 'UNVERIFIED', ev: null };
  }
  const ok =
    typeof ev === 'object' &&
    ev.basis === 'PROVIDER_VERIFIED' &&
    Number.isInteger(ev.reservedRuns) &&
    (!entryLike || ev.reservedRuns === entryLike.reservedRuns) &&
    Number.isInteger(ev.billedRuns) &&
    ev.billedRuns >= 0 &&
    ev.billedRuns <= ev.reservedRuns;

  if (!ok) {
    return { state: 'INVALID', reason: 'MALFORMED_BILLING_EVIDENCE', ev };
  }
  return { state: 'VALID', ev };
};

/**
 * Sweeps a single activeReservations entry across Rows 5..19 of the 19-row recovery table.
 */
const sweepEntry = async (month, e, now, cfg, report) => {
  const { readOpts } = getPersistenceOptions();
  const ctx = {
    reservationId: e.reservationId,
    month,
    date: e.date,
    type: e.type,
    reservedRuns: e.reservedRuns
  };

  // Row 5: Quarantined entry -> skip without touching counters
  if (e.conflict) {
    report.skipped += 1;
    return;
  }

  const [proj, sub] = await Promise.all([
    readHistoryProjection(e.reservationId),
    Submission.findOne({ reservationId: e.reservationId }, null, readOpts).lean()
  ]);
  const sInfo = inspectSubmissionEvidence(e, sub);

  // Rows 16, 17, 18, 19: SETTLED entry awaiting projection and/or purge
  if (e.status === 'SETTLED') {
    const sConflicts =
      sInfo.state === 'INVALID' ||
      (sInfo.state === 'VALID' && sInfo.ev.billedRuns !== e.terminal?.billedRuns);

    if (sConflicts) {
      // Rows 17 & 19 (S conflict)
      await flagEntry(ctx, 'SETTLED', 'EVIDENCE_TERMINAL_MISMATCH', {
        submissionEvidence: sInfo.ev,
        reason: sInfo.reason || 'BILLED_RUNS_MISMATCH',
        terminal: e.terminal
      });
      report.flagged += 1;
      return;
    }

    // Rows 16, 18, and 19 (P conflict checked inside projectAndPurge)
    const r = await projectAndPurge(month, e.reservationId);
    if (r.conflict) report.flagged += 1;
    else if (r.purged) report.purged += 1;
    return;
  }

  // Row 6: OPEN entry with premature ExecutionReservation projection
  if (proj) {
    await flagEntry(ctx, e.status, 'PROJECTION_WITHOUT_SETTLEMENT', { projection: proj });
    report.flagged += 1;
    return;
  }

  const ageMs = now.getTime() - new Date(e.createdAt).getTime();
  const isStale = ageMs >= cfg.staleMs;

  // Rows 7, 8, 9: RESERVED entry
  if (e.status === 'RESERVED') {
    if (sub) {
      // Row 7: Submission exists while status is still RESERVED
      await flagEntry(ctx, 'RESERVED', 'SUBMISSION_WITHOUT_DISPATCH', {
        submissionId: sub._id
      });
      report.flagged += 1;
      return;
    }
    if (!isStale) {
      // Row 8: Fresh RESERVED -> leave alone
      return;
    }
    // Row 9: Stale RESERVED -> provably never dispatched
    const s = await settle(ctx, {
      billedRuns: 0,
      basis: 'NOT_DISPATCHED',
      dispatched: false,
      committedBy: 'SWEEPER',
      guards: [{ status: 'RESERVED' }]
    });
    if (s.outcome === 'SETTLED') {
      if (s.applied) report.settled += 1;
      const r = await projectAndPurge(month, e.reservationId);
      if (r.conflict) report.flagged += 1;
      else if (r.purged) report.purged += 1;
    }
    return;
  }

  // Rows 10..15: DISPATCHED or UNCERTAIN
  if (sInfo.state === 'INVALID') {
    // Row 10: Invalid submission evidence
    await flagEntry(ctx, e.status, 'INVALID_EVIDENCE', {
      reason: sInfo.reason,
      evidence: sInfo.ev
    });
    report.flagged += 1;
    return;
  }

  if (!isStale) {
    // Row 11: Fresh DISPATCHED / UNCERTAIN -> leave alone
    return;
  }

  if (sInfo.state === 'VALID') {
    // Row 12: Stale OPEN entry + verified Submission.billingEvidence
    const s = await settle(ctx, {
      billedRuns: sInfo.ev.billedRuns,
      basis: 'PROVIDER_VERIFIED',
      dispatched: true,
      committedBy: 'SWEEPER',
      guards: [{ status: 'DISPATCHED' }, { status: 'UNCERTAIN' }]
    });
    if (s.outcome === 'SETTLED') {
      if (s.applied) report.settled += 1;
      const r = await projectAndPurge(month, e.reservationId);
      if (r.conflict) report.flagged += 1;
      else if (r.purged) report.purged += 1;
    }
    return;
  }

  // S is NONE or UNVERIFIED
  if (e.status === 'DISPATCHED') {
    // Row 13: Transition stale DISPATCHED -> UNCERTAIN (0 refund; all R runs stay held)
    const res = await transitionUncertainUpdate(
      {
        _id: month,
        [p(e.reservationId, 'status')]: 'DISPATCHED',
        [p(e.reservationId, 'conflict')]: null
      },
      {
        $set: {
          [p(e.reservationId, 'status')]: 'UNCERTAIN',
          [p(e.reservationId, 'uncertainAt')]: now,
          [p(e.reservationId, 'uncertainMeta')]: {
            reason: 'STALE_DISPATCHED',
            at: now
          }
        }
      },
      { reservationId: e.reservationId, month }
    );
    if (res.modifiedCount === 1) {
      report.uncertain += 1;
    }
    return;
  }

  // e.status === 'UNCERTAIN' -> Rows 14 & 15
  const sinceMs = new Date(e.uncertainAt ?? e.dispatchedAt ?? e.createdAt).getTime();
  const canAutoSettle =
    cfg.uncertainAutoSettle === true &&
    cfg.billingSemanticsVerified === true &&
    now.getTime() - sinceMs >= cfg.uncertainGraceMs;

  if (canAutoSettle) {
    // Row 15: Conservative auto-settle after grace (billedRuns = R, refundedRuns = 0)
    const s = await settle(ctx, {
      billedRuns: e.reservedRuns,
      basis: 'CONSERVATIVE_UNVERIFIED',
      dispatched: true,
      committedBy: 'SWEEPER',
      guards: [{ status: 'UNCERTAIN' }]
    });
    if (s.outcome === 'SETTLED') {
      if (s.applied) report.settled += 1;
      const r = await projectAndPurge(month, e.reservationId);
      if (r.conflict) report.flagged += 1;
      else if (r.purged) report.purged += 1;
    }
  }
  // Row 14 (default): Hold UNCERTAIN with all R runs held and 0 counter mutations
};

/**
 * Sweeps orphan/purged Submission evidence (Rows 1, 2, 3, 4).
 */
const sweepOrphanEvidence = async (now, cfg, report) => {
  const { readOpts } = getPersistenceOptions();
  const subs = await Submission.find(
    {
      reservationId: { $exists: true, $ne: null },
      createdAt: {
        $gte: new Date(now.getTime() - cfg.evidenceLookbackMs),
        $lte: new Date(now.getTime() - cfg.staleMs)
      }
    },
    { reservationId: 1, billingEvidence: 1, createdAt: 1 },
    readOpts
  ).lean();

  for (const s of subs) {
    // If activeReservations still contains this reservationId in ANY month, sweepEntry owns it
    const activeMatch = await findLedgerEntryAnyMonth(s.reservationId);
    if (activeMatch) {
      continue;
    }

    const proj = await readHistoryProjection(s.reservationId);
    if (proj) {
      // Rows 3 & 4
      const sInfo = inspectSubmissionEvidence(
        { type: proj.type, reservedRuns: proj.reservedRuns },
        s
      );
      const conflicts =
        sInfo.state === 'INVALID' ||
        (sInfo.state === 'VALID' && sInfo.ev.billedRuns !== proj.terminal?.billedRuns);

      if (conflicts) {
        // Row 4
        await recordDiscrepancy(
          { reservationId: s.reservationId, month: proj.month },
          'EVIDENCE_PROJECTION_MISMATCH',
          {
            submissionId: s._id,
            evidence: s.billingEvidence,
            terminal: proj.terminal
          }
        );
        report.flagged += 1;
      }
      // Row 3: steady state -> no-op
      continue;
    }

    // Row 2: Submission references a reservationId missing from both ProviderUsage and ExecutionReservation
    const refDate = s.billingEvidence?.capturedAt
      ? new Date(s.billingEvidence.capturedAt)
      : new Date(s.createdAt);
    const { month } = getQuotaWindow(refDate, cfg.timeZone);
    await recordDiscrepancy(
      { reservationId: s.reservationId, month },
      'EVIDENCE_WITHOUT_RESERVATION',
      {
        submissionId: s._id,
        evidence: s.billingEvidence
      }
    );
    report.flagged += 1;
  }
};

/**
 * Full idempotent recovery sweep across ProviderUsage activeReservations and Submission evidence.
 */
const sweepQuota = async ({ months = null } = {}) => {
  const cfg = getCodingConfig({ requireConfigured: true });
  const now = nowDate();
  const { readOpts } = getPersistenceOptions();

  const report = {
    scannedEntries: 0,
    settled: 0,
    purged: 0,
    uncertain: 0,
    flagged: 0,
    skipped: 0
  };

  const monthFilter = Array.isArray(months) && months.length > 0 ? { _id: { $in: months } } : {};
  const usageDocs = await ProviderUsage.find(monthFilter, null, readOpts).lean();

  for (const doc of usageDocs) {
    const entries = Object.values(doc.activeReservations || {});
    for (const entry of entries) {
      if (!entry || !entry.reservationId) continue;
      report.scannedEntries += 1;
      await sweepEntry(doc._id, entry, now, cfg, report);
    }
  }

  await sweepOrphanEvidence(now, cfg, report);
  return report;
};

/**
 * Crash-safe execution pipeline (CP1 through CP12).
 * Unknown external outcomes NEVER trigger an automatic refund.
 */
const executeWithQuota = async ({ userId, problem = null, type, callProvider, saveSubmission }) => {
  const cfg = getCodingConfig({ requireConfigured: true, requireApiKey: true });
  const reservedRuns = type === 'RUN' ? 1 : problem?.testCases?.length;
  validateRunCount(type, reservedRuns);

  // Boundary 1 (CP1 / CP2): Atomic quota reservation
  const ctx = await reserveQuota({
    userId,
    problemId: problem?._id ?? null,
    type,
    reservedRuns
  });

  const dispatchToken = crypto.randomUUID();
  const preSendGuards = [
    { status: 'RESERVED' },
    { status: 'DISPATCHED', dispatchToken }
  ];

  const logSweepDeferral = (stage) => (err) => {
    if (process.env.NODE_ENV !== 'test') {
      console.warn(
        `[SpaceOne Quota] Deferred ${stage} for reservation ${ctx.reservationId} to sweeper: ${err.message}`
      );
    }
  };

  // Boundary 1b (CP3): Pre-dispatch scheduling deadline check (prevents race with Sweeper Row 9)
  if (nowDate().getTime() - ctx.createdAtMs >= Math.floor(cfg.staleMs / 2)) {
    await settle(ctx, {
      billedRuns: 0,
      basis: 'NOT_DISPATCHED',
      dispatched: false,
      committedBy: 'HANDLER_PRE_SEND_DEADLINE',
      guards: [{ status: 'RESERVED' }]
    });
    await projectAndPurge(ctx.month, ctx.reservationId).catch(logSweepDeferral('projectAndPurge'));
    throw createHttpError(
      503,
      'Execution aborted before dispatch due to server scheduling delay',
      'DISPATCH_DEADLINE_EXCEEDED'
    );
  }

  // Boundary 2 (CP4 / CP5a / CP5b): Atomic RESERVED -> DISPATCHED transition BEFORE calling provider
  let marked = false;
  try {
    marked = await markDispatched(ctx, dispatchToken);
  } catch {
    marked = false;
  }

  if (!marked) {
    // Provider was NOT called by this handler, and dispatchToken belongs exclusively to this handler
    await settle(ctx, {
      billedRuns: 0,
      basis: 'NOT_DISPATCHED',
      dispatched: false,
      committedBy: 'HANDLER_DISPATCH_ABORT',
      guards: preSendGuards
    });
    await projectAndPurge(ctx.month, ctx.reservationId).catch(logSweepDeferral('projectAndPurge'));
    throw createHttpError(
      503,
      'Execution could not be marked as dispatched; quota reservation safely released',
      'DISPATCH_TRANSITION_FAILED'
    );
  }

  // Boundary 3 (CP6a / CP6b): External OnlineCompiler.io invocation
  let raw;
  try {
    raw = await callProvider();
  } catch (error) {
    raw = { error };
  }

  const classification = classifyOutcome(type, reservedRuns, raw, cfg);
  const openGuards = [{ status: 'DISPATCHED' }, { status: 'UNCERTAIN' }];

  if (classification.kind === 'NOT_SENT') {
    // CP6a: Pre-connection DNS / ECONNREFUSED failure -> TCP socket never connected
    await settle(ctx, {
      billedRuns: 0,
      basis: 'NOT_DISPATCHED',
      dispatched: false,
      committedBy: 'HANDLER',
      guards: [{ status: 'DISPATCHED', dispatchToken }]
    });
    await projectAndPurge(ctx.month, ctx.reservationId).catch(logSweepDeferral('projectAndPurge'));
    return { ctx, classification, raw, submission: null };
  }

  if (classification.kind === 'PROVIDER_REJECTED') {
    // Reachable ONLY when ONLINECOMPILER_VERIFIED_4XX_ZERO_BILL=true & ONLINECOMPILER_BILLING_SEMANTICS_VERIFIED=true
    await settle(ctx, {
      billedRuns: 0,
      basis: 'PROVIDER_REJECTED',
      dispatched: true,
      committedBy: 'HANDLER',
      guards: openGuards
    });
    await projectAndPurge(ctx.month, ctx.reservationId).catch(logSweepDeferral('projectAndPurge'));
    return { ctx, classification, raw, submission: null };
  }

  if (classification.kind === 'VERIFIED') {
    // Boundary 4 (CP7a / CP7b / CP8): Persist Submission evidence BEFORE settle()
    let savedSubmission = null;
    let submissionErr = null;
    if (type === 'SUBMISSION' && typeof saveSubmission === 'function') {
      try {
        savedSubmission = await saveSubmission({
          reservationId: ctx.reservationId,
          raw,
          classification,
          billingEvidence: {
            basis: 'PROVIDER_VERIFIED',
            reservedRuns,
            billedRuns: classification.billedRuns,
            providerTestCount: classification.providerTestCount,
            capturedAt: nowDate()
          }
        });
      } catch (err) {
        submissionErr = err;
      }
    }

    // Boundary 5 (CP9): Atomic settlement using verified provider outcome
    await settle(ctx, {
      billedRuns: classification.billedRuns,
      basis: 'PROVIDER_VERIFIED',
      dispatched: true,
      committedBy: 'HANDLER',
      guards: openGuards
    });

    // Boundary 6 & 7 (CP10 / CP11 / CP12): Read-only history projection + ledger purge
    await projectAndPurge(ctx.month, ctx.reservationId).catch(logSweepDeferral('projectAndPurge'));

    if (submissionErr) {
      throw submissionErr;
    }

    return { ctx, classification, raw, submission: savedSubmission };
  }

  // classification.kind === 'UNCERTAIN' -> ZERO automatic refund; hold all R reserved runs
  const uncertainAt = nowDate();
  await transitionUncertainUpdate(
    {
      _id: ctx.month,
      [p(ctx.reservationId, 'status')]: 'DISPATCHED',
      [p(ctx.reservationId, 'conflict')]: null
    },
    {
      $set: {
        [p(ctx.reservationId, 'status')]: 'UNCERTAIN',
        [p(ctx.reservationId, 'uncertainAt')]: uncertainAt,
        [p(ctx.reservationId, 'uncertainMeta')]: {
          reason: classification.reason,
          httpStatus: classification.httpStatus,
          at: uncertainAt
        }
      }
    },
    { reservationId: ctx.reservationId, month: ctx.month }
  ).catch(logSweepDeferral('transitionUncertain'));

  let savedSubmission = null;
  if (type === 'SUBMISSION' && typeof saveSubmission === 'function') {
    try {
      savedSubmission = await saveSubmission({
        reservationId: ctx.reservationId,
        raw,
        classification,
        billingEvidence: null
      });
    } catch (err) {
      logSweepDeferral('saveUncertainSubmission')(err);
    }
  }

  return { ctx, classification, raw, submission: savedSubmission };
};

/**
 * PLATFORM_ADMIN resolution for an OPEN (typically UNCERTAIN or quarantined OPEN) reservation.
 * Never overwrites an already-SETTLED outcome.
 */
const adminSettleReservation = async ({
  reservationId,
  month = null,
  billedRuns,
  dispatched,
  adminUserId,
  note = '',
  resolveConflict = false
}) => {
  let targetMonth = month;
  let entry = null;

  if (targetMonth) {
    entry = await readLedgerEntry(targetMonth, reservationId);
  } else {
    const found = await findLedgerEntryAnyMonth(reservationId);
    if (found) {
      targetMonth = found.month;
      entry = found.entry;
    }
  }

  if (!entry) {
    const proj = await readHistoryProjection(reservationId);
    if (proj) {
      throw createHttpError(
        409,
        `Reservation ${reservationId} is already settled and archived`,
        'RESERVATION_ALREADY_SETTLED'
      );
    }
    throw createHttpError(404, `Reservation ${reservationId} not found`, 'RESERVATION_NOT_FOUND');
  }

  if (entry.status === 'SETTLED') {
    if (resolveConflict && entry.conflict) {
      const { writeOpts } = getPersistenceOptions();
      await ProviderUsage.updateOne(
        { _id: targetMonth, [p(reservationId, 'status')]: 'SETTLED' },
        { $set: { [p(reservationId, 'conflict')]: null } },
        writeOpts
      );
      await QuotaDiscrepancy.updateMany(
        { reservationId, status: 'OPEN' },
        {
          $set: {
            status: 'RESOLVED',
            resolvedBy: adminUserId,
            resolvedAt: nowDate(),
            resolutionNote: note || 'Resolved by PLATFORM_ADMIN'
          }
        },
        writeOpts
      );
      const purgeResult = await projectAndPurge(targetMonth, reservationId);
      return {
        outcome: 'SETTLED',
        terminal: entry.terminal,
        purged: purgeResult.purged
      };
    }

    throw createHttpError(
      409,
      `Reservation ${reservationId} is already settled and cannot be overwritten`,
      'RESERVATION_ALREADY_SETTLED'
    );
  }

  if (entry.conflict && !resolveConflict) {
    throw createHttpError(
      409,
      `Reservation ${reservationId} is quarantined (${entry.conflict.code}); set resolveConflict=true after verifying discrepancy`,
      'RESERVATION_QUARANTINED'
    );
  }

  const ctx = {
    reservationId: entry.reservationId,
    month: targetMonth,
    date: entry.date,
    type: entry.type,
    reservedRuns: entry.reservedRuns
  };

  const settleResult = await settle(ctx, {
    billedRuns,
    basis: 'ADMIN_VERIFIED',
    dispatched,
    committedBy: `ADMIN:${adminUserId}`,
    guards: [{ status: 'RESERVED' }, { status: 'DISPATCHED' }, { status: 'UNCERTAIN' }],
    allowQuarantined: Boolean(resolveConflict)
  });

  if (settleResult.outcome !== 'SETTLED') {
    throw createHttpError(
      409,
      `Reservation ${reservationId} could not be settled (${settleResult.outcome})`,
      settleResult.outcome
    );
  }

  if (resolveConflict) {
    const { writeOpts } = getPersistenceOptions();
    await QuotaDiscrepancy.updateMany(
      { reservationId, status: 'OPEN' },
      {
        $set: {
          status: 'RESOLVED',
          resolvedBy: adminUserId,
          resolvedAt: nowDate(),
          resolutionNote: note || 'Settled and resolved by PLATFORM_ADMIN'
        }
      },
      writeOpts
    );
  }

  const purgeResult = await projectAndPurge(targetMonth, reservationId);
  return {
    outcome: settleResult.outcome,
    terminal: settleResult.terminal,
    applied: settleResult.applied,
    purged: purgeResult.purged,
    conflict: purgeResult.conflict
  };
};

/**
 * Exact conservation invariant verifier (Mandatory Correction #1):
 * - While a reservation exists in ProviderUsage.activeReservations, its accounting contribution
 *   is counted ONLY from activeReservations[id].
 * - Once purged from activeReservations, its contribution is counted from ExecutionReservation.
 * - Never counts activeReservations[id] and ExecutionReservation[id] twice, even during the
 *   post-insert / pre-purge window (CP11 / Row 18).
 */
const verifyLedgerConservation = async (month) => {
  const { readOpts } = getPersistenceOptions();
  const [usage, historyDocs] = await Promise.all([
    ProviderUsage.findById(month, null, readOpts).lean(),
    ExecutionReservation.find({ month }, null, readOpts).lean()
  ]);

  if (!usage) {
    return {
      valid: historyDocs.length === 0,
      violations:
        historyDocs.length === 0
          ? []
          : [`Found ${historyDocs.length} ExecutionReservation docs for missing ProviderUsage ${month}`]
    };
  }

  const violations = [];
  const activeMap = usage.activeReservations || {};
  const activeIds = new Set(Object.keys(activeMap));

  let expInFlight = 0;
  const expLedgerEntries = activeIds.size;
  let expMonthlySingle = 0;
  let expMonthlyTest = 0;
  let expMonthlySubReq = 0;
  let expMonthlyRunReq = 0;

  const dailyExpected = {};
  const ensureDayExp = (d) => {
    if (!dailyExpected[d]) {
      dailyExpected[d] = {
        single: 0,
        test: 0,
        subReq: 0,
        runReq: 0
      };
    }
    return dailyExpected[d];
  };

  for (const d of Object.keys(usage.days || {})) {
    ensureDayExp(d);
  }

  // 1. Count authoritative activeReservations entries ONLY while present in activeReservations
  for (const [id, e] of Object.entries(activeMap)) {
    if (!e || !ALL_LEDGER_STATUSES.has(e.status)) {
      violations.push(`Invalid ledger entry status on ${id}: ${e?.status}`);
      continue;
    }
    const dayExp = ensureDayExp(e.date);
    if (OPEN_STATUSES.has(e.status)) {
      expInFlight += 1;
      if (e.type === 'SUBMISSION') {
        expMonthlyTest += e.reservedRuns;
        dayExp.test += e.reservedRuns;
      } else {
        expMonthlySingle += e.reservedRuns;
        dayExp.single += e.reservedRuns;
      }
    } else if (e.status === 'SETTLED') {
      const billed = e.terminal?.billedRuns ?? 0;
      if (e.type === 'SUBMISSION') {
        expMonthlyTest += billed;
        dayExp.test += billed;
        if (e.terminal?.dispatched) {
          expMonthlySubReq += 1;
          dayExp.subReq += 1;
        }
      } else {
        expMonthlySingle += billed;
        dayExp.single += billed;
        if (e.terminal?.dispatched) {
          expMonthlyRunReq += 1;
          dayExp.runReq += 1;
        }
      }
    }
  }

  // 2. Count ExecutionReservation history ONLY for entries already purged from activeReservations
  for (const h of historyDocs) {
    if (activeIds.has(String(h._id))) {
      // Unpurged history copy (CP11 / Row 18 window): do NOT double-count!
      continue;
    }
    const dayExp = ensureDayExp(h.date);
    const billed = h.terminal?.billedRuns ?? 0;
    if (h.type === 'SUBMISSION') {
      expMonthlyTest += billed;
      dayExp.test += billed;
      if (h.terminal?.dispatched) {
        expMonthlySubReq += 1;
        dayExp.subReq += 1;
      }
    } else {
      expMonthlySingle += billed;
      dayExp.single += billed;
      if (h.terminal?.dispatched) {
        expMonthlyRunReq += 1;
        dayExp.runReq += 1;
      }
    }
  }

  const expMonthlyRuns = expMonthlySingle + expMonthlyTest;

  if (usage.inFlightCount !== expInFlight) {
    violations.push(`inFlightCount=${usage.inFlightCount} !== expected=${expInFlight}`);
  }
  if (usage.ledgerEntryCount !== expLedgerEntries) {
    violations.push(`ledgerEntryCount=${usage.ledgerEntryCount} !== expected=${expLedgerEntries}`);
  }
  if (usage.monthlyRuns !== expMonthlyRuns) {
    violations.push(`monthlyRuns=${usage.monthlyRuns} !== expected=${expMonthlyRuns}`);
  }
  if (usage.monthlySingleRuns !== expMonthlySingle) {
    violations.push(`monthlySingleRuns=${usage.monthlySingleRuns} !== expected=${expMonthlySingle}`);
  }
  if (usage.monthlyTestRuns !== expMonthlyTest) {
    violations.push(`monthlyTestRuns=${usage.monthlyTestRuns} !== expected=${expMonthlyTest}`);
  }
  if (usage.monthlySubmissionsCount !== expMonthlySubReq) {
    violations.push(
      `monthlySubmissionsCount=${usage.monthlySubmissionsCount} !== expected=${expMonthlySubReq}`
    );
  }
  if (usage.monthlyRunRequestsCount !== expMonthlyRunReq) {
    violations.push(
      `monthlyRunRequestsCount=${usage.monthlyRunRequestsCount} !== expected=${expMonthlyRunReq}`
    );
  }

  for (const [d, exp] of Object.entries(dailyExpected)) {
    const actualDay = usage.days?.[d];
    if (!actualDay) {
      if (exp.single + exp.test + exp.subReq + exp.runReq > 0) {
        violations.push(`Missing days.${d} bucket for non-zero expected usage`);
      }
      continue;
    }
    const expDailyRuns = exp.single + exp.test;
    if (actualDay.dailyRuns !== expDailyRuns) {
      violations.push(`days.${d}.dailyRuns=${actualDay.dailyRuns} !== expected=${expDailyRuns}`);
    }
    if (actualDay.dailySingleRuns !== exp.single) {
      violations.push(
        `days.${d}.dailySingleRuns=${actualDay.dailySingleRuns} !== expected=${exp.single}`
      );
    }
    if (actualDay.dailyTestRuns !== exp.test) {
      violations.push(
        `days.${d}.dailyTestRuns=${actualDay.dailyTestRuns} !== expected=${exp.test}`
      );
    }
    if (actualDay.dailySubmissionsCount !== exp.subReq) {
      violations.push(
        `days.${d}.dailySubmissionsCount=${actualDay.dailySubmissionsCount} !== expected=${exp.subReq}`
      );
    }
    if (actualDay.dailyRunRequestsCount !== exp.runReq) {
      violations.push(
        `days.${d}.dailyRunRequestsCount=${actualDay.dailyRunRequestsCount} !== expected=${exp.runReq}`
      );
    }
  }

  return {
    valid: violations.length === 0,
    violations,
    snapshot: {
      month,
      monthlyRuns: usage.monthlyRuns,
      monthlySingleRuns: usage.monthlySingleRuns,
      monthlyTestRuns: usage.monthlyTestRuns,
      monthlySubmissionsCount: usage.monthlySubmissionsCount,
      monthlyRunRequestsCount: usage.monthlyRunRequestsCount,
      inFlightCount: usage.inFlightCount,
      ledgerEntryCount: usage.ledgerEntryCount
    }
  };
};

/**
 * Startup verification checks (Fix #5):
 * 1. Strict configuration validation (zero silent defaults when configured or in production)
 * 2. MongoDB topology detection & write/read concern profile enforcement
 * 3. Required index creation & verification on all 5 coding models
 * 4. Open-reservation & ledger BSON headroom check + boot ledger count integrity verification
 */
const initializeCodingModule = async ({ rawEnv = process.env, strictConfig = false, helloOverride = null } = {}) => {
  const cfg = validateCodingConfig(rawEnv, { strict: strictConfig });
  const profile = await probeAndConfigureTopology(rawEnv, helloOverride);
  const indexes = await ensureAndVerifyCodingIndexes();

  if (cfg.configured) {
    if (cfg.maxOpenReservations > cfg.maxLedgerEntries || cfg.maxLedgerEntries > 5000) {
      throw new Error('Invalid reservation ledger capacity bounds');
    }

    const { month } = getQuotaWindow(nowDate(), cfg.timeZone);
    const { readOpts } = getPersistenceOptions();
    const activeDoc = await ProviderUsage.findById(month, null, readOpts).lean();

    if (activeDoc) {
      const entries = Object.values(activeDoc.activeReservations || {});
      const actualLedgerEntries = entries.length;
      const actualInFlight = entries.filter((e) => e && OPEN_STATUSES.has(e.status)).length;

      if (
        activeDoc.ledgerEntryCount !== actualLedgerEntries ||
        activeDoc.inFlightCount !== actualInFlight
      ) {
        await recordDiscrepancy({ reservationId: 'BOOT_CHECK', month }, 'BOOT_LEDGER_COUNT_MISMATCH', {
          storedLedgerEntryCount: activeDoc.ledgerEntryCount,
          actualLedgerEntries,
          storedInFlightCount: activeDoc.inFlightCount,
          actualInFlight
        });
        moduleState = {
          initialized: false,
          executionReady: false,
          topology: profile.topology,
          persistenceProfile: profile,
          reason: 'BOOT_LEDGER_COUNT_MISMATCH'
        };
        throw createHttpError(
          500,
          `ProviderUsage(${month}) entry counts mismatch activeReservations on startup`,
          'BOOT_LEDGER_COUNT_MISMATCH'
        );
      }
    }
  }

  moduleState = {
    initialized: true,
    executionReady: Boolean(cfg.configured && cfg.apiKeyConfigured),
    topology: profile.topology,
    persistenceProfile: profile,
    indexes,
    reason: !cfg.configured
      ? cfg.reason
      : !cfg.apiKeyConfigured
      ? 'MISSING_ONLINECOMPILER_API_KEY'
      : null
  };

  return moduleState;
};

const getModuleReadiness = () => moduleState;

const getQuotaStatusSummary = async () => {
  const cfg = getCodingConfig();
  const timeZone = cfg.configured ? cfg.timeZone : 'Asia/Kolkata';
  const { month, date } = getQuotaWindow(nowDate(), timeZone);
  const { readOpts } = getPersistenceOptions();

  const [usage, openDiscrepanciesCount] = await Promise.all([
    ProviderUsage.findById(month, null, readOpts).lean(),
    QuotaDiscrepancy.countDocuments({ status: 'OPEN' })
  ]);

  const activeEntries = Object.values(usage?.activeReservations || {});
  const uncertainCount = activeEntries.filter((e) => e?.status === 'UNCERTAIN').length;
  const quarantinedCount = activeEntries.filter((e) => Boolean(e?.conflict)).length;

  return {
    configured: cfg.configured,
    executionEnabled: Boolean(cfg.configured && cfg.apiKeyConfigured),
    month,
    date,
    timeZone,
    limits: cfg.configured
      ? {
          monthlyQuota: cfg.monthlyQuota,
          dailyLimit: cfg.dailyLimit,
          maxOpenReservations: cfg.maxOpenReservations,
          maxLedgerEntries: cfg.maxLedgerEntries,
          uncertainAutoSettle: cfg.uncertainAutoSettle,
          billingSemanticsVerified: cfg.billingSemanticsVerified,
          verified4xxZeroBill: cfg.verified4xxZeroBill,
          verifiedSkippedZeroBill: cfg.verifiedSkippedZeroBill
        }
      : null,
    usage: {
      monthlyRuns: usage?.monthlyRuns || 0,
      monthlySingleRuns: usage?.monthlySingleRuns || 0,
      monthlyTestRuns: usage?.monthlyTestRuns || 0,
      monthlySubmissionsCount: usage?.monthlySubmissionsCount || 0,
      monthlyRunRequestsCount: usage?.monthlyRunRequestsCount || 0,
      dailyRuns: usage?.days?.[date]?.dailyRuns || 0,
      dailySingleRuns: usage?.days?.[date]?.dailySingleRuns || 0,
      dailyTestRuns: usage?.days?.[date]?.dailyTestRuns || 0,
      inFlightCount: usage?.inFlightCount || 0,
      ledgerEntryCount: usage?.ledgerEntryCount || 0,
      uncertainCount,
      quarantinedCount,
      openDiscrepanciesCount
    }
  };
};

const listAdminDiscrepancies = async ({ status = 'OPEN', limit = 50 } = {}) => {
  const { readOpts } = getPersistenceOptions();
  const filter = status ? { status } : {};
  const safeLimit = Math.min(Math.max(parseInt(limit, 10) || 50, 1), 200);
  return QuotaDiscrepancy.find(filter, null, readOpts).sort({ createdAt: -1 }).limit(safeLimit).lean();
};

const listOpenReservations = async ({ month = null, status = null } = {}) => {
  const cfg = getCodingConfig();
  const targetMonth = month || getQuotaWindow(nowDate(), cfg.configured ? cfg.timeZone : 'Asia/Kolkata').month;
  const { readOpts } = getPersistenceOptions();
  const doc = await ProviderUsage.findById(targetMonth, null, readOpts).lean();
  const entries = Object.values(doc?.activeReservations || {});
  return entries.filter((e) => (!status ? true : e?.status === status));
};

module.exports = {
  OPEN_STATUSES,
  setClockOverride,
  getQuotaWindow,
  validateSettlement,
  sameTerminal,
  recordDiscrepancy,
  flagEntry,
  reserveQuota,
  markDispatched,
  settle,
  projectAndPurge,
  inspectSubmissionEvidence,
  sweepEntry,
  sweepOrphanEvidence,
  sweepQuota,
  executeWithQuota,
  adminSettleReservation,
  verifyLedgerConservation,
  initializeCodingModule,
  getModuleReadiness,
  getQuotaStatusSummary,
  listAdminDiscrepancies,
  listOpenReservations
};
