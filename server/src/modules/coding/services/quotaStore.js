const mongoose = require('mongoose');
const {
  ProviderUsage,
  ExecutionReservation,
  QuotaDiscrepancy,
  Problem,
  Submission
} = require('../models');

class TopologyError extends Error {
  constructor(message) {
    super(message);
    this.name = 'TopologyError';
    this.statusCode = 500;
    this.code = 'STANDALONE_MONGODB_BLOCKED_IN_PROD';
  }
}

class IndexVerificationError extends Error {
  constructor(message) {
    super(message);
    this.name = 'IndexVerificationError';
    this.statusCode = 500;
    this.code = 'CODING_INDEX_VERIFICATION_FAILED';
  }
}

let activeProfile = {
  topology: 'STANDALONE',
  nodeEnv: process.env.NODE_ENV || 'development',
  writeOpts: { writeConcern: { w: 1, j: true, wtimeoutMS: 5000 } },
  readOpts: { readPreference: 'primary' }
};

const detectMongoTopology = (helloResult = {}) => {
  if (helloResult && helloResult.msg === 'isdbgrid') {
    return 'SHARDED';
  }
  if (helloResult && helloResult.setName) {
    return 'REPLICA_SET';
  }
  return 'STANDALONE';
};

const computePersistenceProfile = (topology, rawEnv = process.env) => {
  const nodeEnv = rawEnv.NODE_ENV || 'development';
  const isProd = nodeEnv === 'production';

  if (isProd) {
    if (topology === 'STANDALONE') {
      const allowStandalone =
        String(rawEnv.ALLOW_STANDALONE_MONGODB_IN_PROD || '')
          .trim()
          .toLowerCase() === 'true';
      if (!allowStandalone) {
        throw new TopologyError(
          'Production environment requires a MongoDB Replica Set or Sharded Cluster; standalone mongod is blocked unless ALLOW_STANDALONE_MONGODB_IN_PROD=true'
        );
      }
      console.warn(
        '[SpaceOne Coding Warning] ALLOW_STANDALONE_MONGODB_IN_PROD=true enabled; falling back to single-node journaled writeConcern { w: 1, j: true }'
      );
      return {
        topology,
        nodeEnv,
        writeOpts: { writeConcern: { w: 1, j: true, wtimeoutMS: 5000 } },
        readOpts: { readPreference: 'primary' }
      };
    }

    return {
      topology,
      nodeEnv,
      writeOpts: { writeConcern: { w: 'majority', j: true, wtimeoutMS: 10000 } },
      readOpts: { readConcern: { level: 'majority' }, readPreference: 'primary' }
    };
  }

  return {
    topology,
    nodeEnv,
    writeOpts: { writeConcern: { w: 1, j: true, wtimeoutMS: 5000 } },
    readOpts: { readPreference: 'primary' }
  };
};

const probeAndConfigureTopology = async (rawEnv = process.env, helloOverride = null) => {
  let hello = helloOverride;
  if (!hello) {
    if (mongoose.connection.readyState !== 1 || !mongoose.connection.db) {
      throw new TopologyError('MongoDB connection must be established before probing topology');
    }
    hello = await mongoose.connection.db.admin().command({ hello: 1 });
  }
  const topology = detectMongoTopology(hello);
  const profile = computePersistenceProfile(topology, rawEnv);
  activeProfile = profile;
  return profile;
};

const getPersistenceOptions = () => activeProfile;

const matchesKeySpec = (indexKey, expectedKey) => {
  const actualEntries = Object.entries(indexKey || {});
  const expectedEntries = Object.entries(expectedKey);
  if (actualEntries.length !== expectedEntries.length) return false;
  for (let i = 0; i < expectedEntries.length; i += 1) {
    if (actualEntries[i][0] !== expectedEntries[i][0]) return false;
    if (actualEntries[i][1] !== expectedEntries[i][1]) return false;
  }
  return true;
};

const REQUIRED_MODEL_INDEXES = [
  {
    name: 'Problem',
    model: Problem,
    required: [
      { key: { slug: 1 }, unique: true },
      { key: { scope: 1, institutionId: 1, status: 1 } }
    ]
  },
  {
    name: 'Submission',
    model: Submission,
    required: [
      { key: { reservationId: 1 }, unique: true, sparse: true },
      { key: { userId: 1, problemId: 1, createdAt: -1 } },
      { key: { reservationId: 1, createdAt: 1 } }
    ]
  },
  {
    name: 'ProviderUsage',
    model: ProviderUsage,
    required: [{ key: { _id: 1 } }, { key: { month: 1 } }]
  },
  {
    name: 'ExecutionReservation',
    model: ExecutionReservation,
    required: [
      { key: { _id: 1 } },
      { key: { month: 1, createdAt: -1 } },
      { key: { userId: 1, createdAt: -1 } }
    ]
  },
  {
    name: 'QuotaDiscrepancy',
    model: QuotaDiscrepancy,
    required: [
      { key: { _id: 1 } },
      { key: { status: 1, createdAt: 1 } },
      { key: { reservationId: 1 } }
    ]
  }
];

const ensureAndVerifyCodingIndexes = async () => {
  const verifiedSummary = {};

  for (const item of REQUIRED_MODEL_INDEXES) {
    await item.model.createIndexes();
    const existing = await item.model.collection.indexes();

    for (const reqIdx of item.required) {
      const found = existing.find((idx) => matchesKeySpec(idx.key, reqIdx.key));
      if (!found) {
        throw new IndexVerificationError(
          `Missing required index ${JSON.stringify(reqIdx.key)} on ${item.name}`
        );
      }
      if (reqIdx.unique && !found.unique) {
        throw new IndexVerificationError(
          `Index ${JSON.stringify(reqIdx.key)} on ${item.name} must be unique`
        );
      }
      if (reqIdx.sparse && !found.sparse) {
        throw new IndexVerificationError(
          `Index ${JSON.stringify(reqIdx.key)} on ${item.name} must be sparse`
        );
      }
    }

    verifiedSummary[item.name] = existing.length;
  }

  return verifiedSummary;
};

// ---------------------------------------------------------------------------
// Test-Only Fault-Injection Hooks (no-op outside NODE_ENV === 'test')
// ---------------------------------------------------------------------------
const faultHooks = new Map();

const setFaultHook = (boundary, spec) => {
  if (process.env.NODE_ENV !== 'test') {
    throw new Error('Fault-injection hooks are strictly restricted to NODE_ENV=test');
  }
  if (!spec) {
    faultHooks.delete(boundary);
    return;
  }
  faultHooks.set(boundary, spec);
};

const clearFaultHooks = () => {
  faultHooks.clear();
};

const runBoundary = async (boundary, context, operation) => {
  const hook = process.env.NODE_ENV === 'test' ? faultHooks.get(boundary) : null;
  if (!hook) {
    return operation();
  }

  if (typeof hook === 'function') {
    await hook('before', context);
    const result = await operation();
    await hook('after', context, result);
    return result;
  }

  const remaining = hook.times === undefined ? 1 : hook.times;
  if (remaining <= 0) {
    return operation();
  }

  if (hook.phase === 'before') {
    hook.times = remaining - 1;
    if (hook.times <= 0) faultHooks.delete(boundary);
    const err = hook.error || new Error(`Injected fault before ${boundary}`);
    err.injectedBoundary = boundary;
    err.injectedPhase = 'before';
    throw err;
  }

  const result = await operation();

  if (hook.phase === 'after') {
    hook.times = remaining - 1;
    if (hook.times <= 0) faultHooks.delete(boundary);
    const err = hook.error || new Error(`Injected fault after ${boundary}`);
    err.injectedBoundary = boundary;
    err.injectedPhase = 'after';
    throw err;
  }

  return result;
};

// ---------------------------------------------------------------------------
// Instrumented Persistence Operations
// ---------------------------------------------------------------------------
const ensureMonthDoc = async (month) => {
  const { writeOpts } = getPersistenceOptions();
  return runBoundary('ensureMonth', { month }, async () => {
    try {
      await ProviderUsage.updateOne(
        { _id: month },
        {
          $setOnInsert: {
            month,
            monthlyRuns: 0,
            monthlySingleRuns: 0,
            monthlyTestRuns: 0,
            monthlySubmissionsCount: 0,
            monthlyRunRequestsCount: 0,
            inFlightCount: 0,
            ledgerEntryCount: 0,
            days: {},
            activeReservations: {}
          }
        },
        { ...writeOpts, upsert: true }
      );
    } catch (err) {
      if (err && err.code !== 11000) throw err;
    }
  });
};

const ensureDayBucket = async (month, date) => {
  const { writeOpts } = getPersistenceOptions();
  return runBoundary('ensureDay', { month, date }, async () => {
    await ProviderUsage.updateOne(
      { _id: month, [`days.${date}`]: { $exists: false } },
      {
        $set: {
          [`days.${date}`]: {
            dailyRuns: 0,
            dailySingleRuns: 0,
            dailyTestRuns: 0,
            dailySubmissionsCount: 0,
            dailyRunRequestsCount: 0
          }
        }
      },
      writeOpts
    );
  });
};

const reserveEntryUpdate = async (filter, update, meta) => {
  const { writeOpts } = getPersistenceOptions();
  return runBoundary('reserve', meta, () => ProviderUsage.updateOne(filter, update, writeOpts));
};

const readLedgerEntry = async (month, reservationId) => {
  const { readOpts } = getPersistenceOptions();
  return runBoundary('readEntry', { month, reservationId }, async () => {
    const doc = await ProviderUsage.findById(
      month,
      { [`activeReservations.${reservationId}`]: 1 },
      readOpts
    ).lean();
    return doc?.activeReservations?.[reservationId] || null;
  });
};

const findLedgerEntryAnyMonth = async (reservationId) => {
  const { readOpts } = getPersistenceOptions();
  const doc = await ProviderUsage.findOne(
    { [`activeReservations.${reservationId}.reservationId`]: reservationId },
    { _id: 1, month: 1, [`activeReservations.${reservationId}`]: 1 },
    readOpts
  ).lean();
  if (!doc) return null;
  return {
    month: doc._id,
    entry: doc.activeReservations?.[reservationId] || null
  };
};

const markDispatchedUpdate = async (filter, update, meta) => {
  const { writeOpts } = getPersistenceOptions();
  return runBoundary('markDispatched', meta, () =>
    ProviderUsage.updateOne(filter, update, writeOpts)
  );
};

const transitionUncertainUpdate = async (filter, update, meta) => {
  const { writeOpts } = getPersistenceOptions();
  return runBoundary('transitionUncertain', meta, () =>
    ProviderUsage.updateOne(filter, update, writeOpts)
  );
};

const settleEntryUpdate = async (filter, update, meta) => {
  const { writeOpts } = getPersistenceOptions();
  return runBoundary('settle', meta, () => ProviderUsage.updateOne(filter, update, writeOpts));
};

const insertHistoryProjection = async (doc, meta) => {
  const { writeOpts } = getPersistenceOptions();
  return runBoundary('projectionInsert', meta, async () => {
    await ExecutionReservation.create([doc], writeOpts);
  });
};

const readHistoryProjection = async (reservationId) => {
  const { readOpts } = getPersistenceOptions();
  return ExecutionReservation.findById(reservationId, null, readOpts).lean();
};

const purgeSettledEntryUpdate = async (filter, update, meta) => {
  const { writeOpts } = getPersistenceOptions();
  return runBoundary('purge', meta, () => ProviderUsage.updateOne(filter, update, writeOpts));
};

const flagLedgerEntryUpdate = async (filter, update, meta) => {
  const { writeOpts } = getPersistenceOptions();
  return runBoundary('flag', meta, () => ProviderUsage.updateOne(filter, update, writeOpts));
};

const insertDiscrepancyDoc = async (doc, meta) => {
  const { writeOpts } = getPersistenceOptions();
  return runBoundary('discrepancyInsert', meta, async () => {
    await QuotaDiscrepancy.create([doc], writeOpts);
  });
};

const createSubmissionWithHook = async (doc, meta) => {
  const { writeOpts } = getPersistenceOptions();
  return runBoundary('submissionInsert', meta, async () => {
    const created = await Submission.create([doc], writeOpts);
    return created[0];
  });
};

module.exports = {
  TopologyError,
  IndexVerificationError,
  detectMongoTopology,
  computePersistenceProfile,
  probeAndConfigureTopology,
  getPersistenceOptions,
  ensureAndVerifyCodingIndexes,
  setFaultHook,
  clearFaultHooks,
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
  insertDiscrepancyDoc,
  createSubmissionWithHook
};
