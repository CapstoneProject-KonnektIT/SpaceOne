/**
 * Centralized Integration Lifecycle Service
 *
 * Orchestrates provider-independent connection lifecycle, OAuth initiation/callback,
 * Codeforces challenge verification, manual link upserts, snapshot capture, visibility
 * controls, synchronization, and complete disconnection/retention cleanup.
 */

const mongoose = require('mongoose');
const {
  CodingProfileConnection,
  CodingProfileSnapshot,
  ProfessionalProfile,
  SkillEvidence
} = require('../models');
const CodingSubmission = require('../../coding/models/Submission');
const CodingProblem = require('../../coding/models/Problem');
const InstitutionMembership = require('../../identity/models/InstitutionMembership');
const { isPlatformAdminRole } = require('../../rbac/roles');
const {
  resolveCalendarWindow,
  buildSpaceOneCalendarFromSubmissions,
  normalizeTimeZone
} = require('../utils/activityCalendarBuilder');
const { getProvider, getProviderCatalog } = require('../providers/providerRegistry');
const {
  PROVIDERS,
  CONNECTION_METHODS,
  OWNERSHIP_STATUS,
  CONNECTION_STATUS,
  SYNC_STATUS,
  VISIBILITY_VALUES,
  PROVENANCE,
  createHttpError,
  sanitizeConnectionForClient
} = require('../utils/provenance');
const { normalizeUserProfileBundle } = require('./normalizationService');
const { getProfessionalProfile } = require('./professionalProfileService');
const { decryptSecret } = require('../utils/tokenCrypto');
const { emitActivity } = require('../../../events');
const auditService = require('../../rbac/auditService');

const listProvidersWithUserState = async (userId) => {
  const catalog = getProviderCatalog();
  const [connections, snapshots] = await Promise.all([
    CodingProfileConnection.find({ userId }).select('-oauthCredentials').lean(),
    CodingProfileSnapshot.find({ userId }).sort({ capturedAt: -1 }).limit(30).lean()
  ]);

  const connMap = new Map(connections.map((c) => [c.provider, sanitizeConnectionForClient(c)]));
  const snapMap = new Map();
  for (const snap of snapshots) {
    if (!snapMap.has(snap.provider)) {
      snapMap.set(snap.provider, snap);
    }
  }

  return catalog.map((item) => {
    const connection = connMap.get(item.id) || null;
    const latestSnapshot = snapMap.get(item.id) || null;
    return {
      ...item,
      connection: connection && connection.connectionStatus !== CONNECTION_STATUS.DISCONNECTED ? connection : null,
      latestSnapshot
    };
  });
};

const listUserConnections = async (userId) => {
  const docs = await CodingProfileConnection.find({
    userId,
    connectionStatus: { $ne: CONNECTION_STATUS.DISCONNECTED }
  })
    .select('-oauthCredentials')
    .sort({ updatedAt: -1 })
    .lean();
  return docs.map(sanitizeConnectionForClient);
};

const saveSnapshot = async ({ userId, connection, normalized }) => {
  if (!normalized) return null;
  return CodingProfileSnapshot.create({
    userId,
    connectionId: connection._id,
    provider: connection.provider,
    metrics: normalized.metrics || {},
    skills: normalized.skills || [],
    repositories: normalized.repositories || [],
    source: normalized.source || connection.provider,
    collectionMethod: normalized.collectionMethod || PROVENANCE.OFFICIAL_API,
    capturedAt: normalized.capturedAt || new Date()
  });
};

const initiateOAuthConnection = async ({ providerId, userId }) => {
  const adapter = getProvider(providerId);
  if (adapter.connectionMethod !== CONNECTION_METHODS.OAUTH) {
    throw createHttpError(`Provider ${providerId} does not use OAuth`, 400, 'OAUTH_UNSUPPORTED_PROVIDER');
  }
  return adapter.connect({ userId });
};

const completeOAuthCallback = async ({
  providerId,
  code,
  state,
  cookieState = null,
  requireCookieState = false,
  ipAddress = ''
}) => {
  const adapter = getProvider(providerId);
  if (typeof adapter.handleCallback !== 'function') {
    throw createHttpError(`OAuth callback unsupported for ${providerId}`, 400, 'OAUTH_UNSUPPORTED_PROVIDER');
  }

  const payload = await adapter.handleCallback({ code, state, cookieState, requireCookieState });
  const now = new Date();

  const existing = await CodingProfileConnection.findOne({
    userId: payload.userId,
    provider: providerId
  });

  const conn = existing || new CodingProfileConnection({ userId: payload.userId, provider: providerId });
  conn.externalUserId = payload.externalUserId || '';
  conn.username = payload.username || '';
  conn.profileUrl = payload.profileUrl || '';
  conn.connectionMethod = CONNECTION_METHODS.OAUTH;
  conn.ownershipStatus = OWNERSHIP_STATUS.VERIFIED_OAUTH;
  conn.connectionStatus = CONNECTION_STATUS.CONNECTED;
  conn.syncStatus = SYNC_STATUS.SUCCESS;
  conn.oauthCredentials = payload.oauthCredentials;
  conn.lastError = '';
  conn.connectedAt = conn.connectedAt || now;
  conn.lastSyncedAt = now;
  await conn.save();

  const normalized = adapter.normalizeData({
    connection: conn,
    rawProfile: payload.rawProfile,
    rawStats: payload.rawStats
  });
  const snapshot = await saveSnapshot({ userId: payload.userId, connection: conn, normalized });

  if (providerId === PROVIDERS.LINKEDIN) {
    await ProfessionalProfile.findOneAndUpdate(
      { userId: payload.userId },
      {
        $set: {
          linkedinBasics: {
            connected: true,
            sub: normalized.metrics?.sub || '',
            name: normalized.metrics?.name || '',
            email: normalized.metrics?.email || '',
            avatarUrl: normalized.metrics?.avatarUrl || '',
            syncedAt: now,
            provenance: PROVENANCE.OAUTH_PROFILE
          }
        }
      },
      { upsert: true, setDefaultsOnInsert: true }
    );
  }

  emitActivity('integrations.profile.synced', {
    userId: String(payload.userId),
    provider: providerId,
    ownershipStatus: OWNERSHIP_STATUS.VERIFIED_OAUTH
  });

  await auditService.recordAuditEvent({
    actorId: payload.userId,
    targetUserId: payload.userId,
    action: 'integrations.connected',
    ipAddress,
    status: 'SUCCESS',
    metadata: { provider: providerId, ownershipStatus: OWNERSHIP_STATUS.VERIFIED_OAUTH }
  });

  return {
    connection: sanitizeConnectionForClient(conn),
    snapshot
  };
};

const connectCodeforces = async ({ userId, username, ipAddress = '' }) => {
  const adapter = getProvider(PROVIDERS.CODEFORCES);
  const result = await adapter.connect({ username });
  const now = new Date();

  const conn =
    (await CodingProfileConnection.findOne({ userId, provider: PROVIDERS.CODEFORCES })) ||
    new CodingProfileConnection({ userId, provider: PROVIDERS.CODEFORCES });

  const handleChanged = conn.username && conn.username.toLowerCase() !== result.username.toLowerCase();
  conn.externalUserId = result.externalUserId;
  conn.username = result.username;
  conn.profileUrl = result.profileUrl;
  conn.connectionMethod = CONNECTION_METHODS.PUBLIC_API;
  conn.ownershipStatus =
    conn.ownershipStatus === OWNERSHIP_STATUS.VERIFIED_CHALLENGE && !handleChanged
      ? OWNERSHIP_STATUS.VERIFIED_CHALLENGE
      : OWNERSHIP_STATUS.UNVERIFIED;
  conn.connectionStatus = CONNECTION_STATUS.CONNECTED;
  conn.syncStatus = SYNC_STATUS.SUCCESS;
  conn.lastError = '';
  conn.connectedAt = conn.connectedAt || now;
  conn.lastSyncedAt = now;
  if (handleChanged) {
    conn.verificationChallenge = { token: '', targetField: '', instructions: '', expiresAt: null };
  }
  await conn.save();

  const snapshot = await saveSnapshot({
    userId,
    connection: conn,
    normalized: result.normalized
  });

  emitActivity('integrations.profile.synced', {
    userId: String(userId),
    provider: PROVIDERS.CODEFORCES,
    ownershipStatus: conn.ownershipStatus
  });

  await auditService.recordAuditEvent({
    actorId: userId,
    targetUserId: userId,
    action: 'integrations.connected',
    ipAddress,
    status: 'SUCCESS',
    metadata: {
      provider: PROVIDERS.CODEFORCES,
      username: conn.username,
      ownershipStatus: conn.ownershipStatus
    }
  });

  return {
    connection: sanitizeConnectionForClient(conn),
    snapshot
  };
};

const startCodeforcesChallenge = async ({ userId }) => {
  const conn = await CodingProfileConnection.findOne({
    userId,
    provider: PROVIDERS.CODEFORCES,
    connectionStatus: CONNECTION_STATUS.CONNECTED
  });
  if (!conn) {
    throw createHttpError('Connect your Codeforces handle first before starting verification.', 404, 'CONNECTION_NOT_FOUND');
  }
  const adapter = getProvider(PROVIDERS.CODEFORCES);
  const challenge = adapter.createOwnershipChallenge(conn.username);
  conn.ownershipStatus = OWNERSHIP_STATUS.PENDING_VERIFICATION;
  conn.verificationChallenge = {
    token: challenge.token,
    targetField: challenge.targetField,
    instructions: challenge.instructions,
    expiresAt: challenge.expiresAt
  };
  await conn.save();

  return {
    challenge: conn.verificationChallenge,
    connection: sanitizeConnectionForClient(conn)
  };
};

const verifyCodeforcesOwnership = async ({ userId, ipAddress = '' }) => {
  const conn = await CodingProfileConnection.findOne({
    userId,
    provider: PROVIDERS.CODEFORCES,
    connectionStatus: CONNECTION_STATUS.CONNECTED
  });
  if (!conn) {
    throw createHttpError('Codeforces connection not found', 404, 'CONNECTION_NOT_FOUND');
  }

  const adapter = getProvider(PROVIDERS.CODEFORCES);
  const result = await adapter.verifyOwnership({ connection: conn });

  conn.ownershipStatus = result.ownershipStatus;
  if (result.verified) {
    conn.verificationChallenge = { token: '', targetField: '', instructions: '', expiresAt: null };
  }
  await conn.save();

  await auditService.recordAuditEvent({
    actorId: userId,
    targetUserId: userId,
    action: 'integrations.ownership_verified',
    ipAddress,
    status: result.verified ? 'SUCCESS' : 'FAILURE',
    metadata: { provider: PROVIDERS.CODEFORCES, verified: result.verified }
  });

  return {
    verified: result.verified,
    message: result.message,
    connection: sanitizeConnectionForClient(conn)
  };
};

const upsertManualConnection = async ({ userId, providerId, username = '', profileUrl = '', visibility = null, manualStats = null }) => {
  const adapter = getProvider(providerId);
  if (adapter.connectionMethod !== CONNECTION_METHODS.MANUAL_URL) {
    throw createHttpError(`Provider ${providerId} is not a manual profile link provider`, 400, 'INVALID_MANUAL_PROVIDER');
  }

  const result = await adapter.connect({ username, profileUrl, manualStats });
  const now = new Date();

  const conn =
    (await CodingProfileConnection.findOne({ userId, provider: providerId })) ||
    new CodingProfileConnection({ userId, provider: providerId });

  conn.username = result.username;
  conn.profileUrl = result.profileUrl;
  conn.connectionMethod = CONNECTION_METHODS.MANUAL_URL;
  conn.ownershipStatus = OWNERSHIP_STATUS.UNVERIFIED;
  conn.connectionStatus = CONNECTION_STATUS.CONNECTED;
  conn.syncStatus = SYNC_STATUS.MANUAL_ONLY;
  conn.manualStats = result.manualStats;
  conn.lastError = '';
  conn.connectedAt = conn.connectedAt || now;
  if (visibility && VISIBILITY_VALUES.includes(visibility)) {
    conn.visibility = visibility;
  }
  await conn.save();

  const normalized = adapter.normalizeData({ connection: conn });
  const snapshot = await saveSnapshot({ userId, connection: conn, normalized });

  emitActivity('integrations.profile.synced', {
    userId: String(userId),
    provider: providerId,
    manual: true
  });

  return {
    connection: sanitizeConnectionForClient(conn),
    snapshot
  };
};

const updateSelectedGitHubRepos = async ({ userId, repoIds = [] }) => {
  const conn = await CodingProfileConnection.findOne({
    userId,
    provider: PROVIDERS.GITHUB,
    connectionStatus: CONNECTION_STATUS.CONNECTED
  });
  if (!conn) {
    throw createHttpError('GitHub account must be connected to select featured repositories', 404, 'CONNECTION_NOT_FOUND');
  }

  const latestSnap = await CodingProfileSnapshot.findOne({ userId, provider: PROVIDERS.GITHUB })
    .sort({ capturedAt: -1 })
    .lean();
  const availableRepos = Array.isArray(latestSnap?.repositories) ? latestSnap.repositories : [];
  const wantedSet = new Set(Array.isArray(repoIds) ? repoIds.map(String) : []);

  conn.selectedRepositories = availableRepos
    .filter((r) => wantedSet.has(String(r.repoId || r.name)))
    .slice(0, 6)
    .map((r) => ({
      repoId: String(r.repoId),
      name: r.name,
      fullName: r.fullName || '',
      htmlUrl: r.htmlUrl || '',
      description: r.description || '',
      language: r.language || '',
      stargazersCount: Number(r.stargazersCount) || 0,
      forksCount: Number(r.forksCount) || 0,
      topics: Array.isArray(r.topics) ? r.topics : [],
      updatedAt: r.updatedAt || null
    }));

  await conn.save();
  return sanitizeConnectionForClient(conn);
};

const updateConnectionVisibility = async ({ userId, providerId, visibility, ipAddress = '' }) => {
  if (!VISIBILITY_VALUES.includes(visibility)) {
    throw createHttpError(`Invalid visibility scope: ${visibility}`, 400, 'INVALID_VISIBILITY');
  }

  const conn = await CodingProfileConnection.findOneAndUpdate(
    { userId, provider: String(providerId).toLowerCase(), connectionStatus: { $ne: CONNECTION_STATUS.DISCONNECTED } },
    { $set: { visibility } },
    { returnDocument: 'after' }
  ).select('-oauthCredentials');

  if (!conn) {
    throw createHttpError('Connected profile not found', 404, 'CONNECTION_NOT_FOUND');
  }

  await auditService.recordAuditEvent({
    actorId: userId,
    targetUserId: userId,
    action: 'integrations.visibility_updated',
    ipAddress,
    status: 'SUCCESS',
    metadata: { provider: providerId, visibility }
  });

  return sanitizeConnectionForClient(conn);
};

const syncConnection = async ({ userId, providerId, ipAddress = '' }) => {
  const adapter = getProvider(providerId);
  const conn = await CodingProfileConnection.findOne({
    userId,
    provider: adapter.id,
    connectionStatus: { $ne: CONNECTION_STATUS.DISCONNECTED }
  }).select('+oauthCredentials');

  if (!conn) {
    throw createHttpError(`${adapter.displayName} is not currently connected`, 404, 'CONNECTION_NOT_FOUND');
  }

  try {
    const { normalized } = await adapter.syncProfile({ connection: conn });
    conn.connectionStatus = CONNECTION_STATUS.CONNECTED;
    conn.syncStatus = SYNC_STATUS.SUCCESS;
    conn.lastError = '';
    conn.lastSyncedAt = new Date();
    conn.nextSyncAt = null;
    await conn.save();

    const snapshot = await saveSnapshot({ userId, connection: conn, normalized });

    emitActivity('integrations.profile.synced', {
      userId: String(userId),
      provider: adapter.id
    });

    await auditService.recordAuditEvent({
      actorId: userId,
      targetUserId: userId,
      action: 'integrations.synced',
      ipAddress,
      status: 'SUCCESS',
      metadata: { provider: adapter.id }
    });

    return {
      connection: sanitizeConnectionForClient(conn),
      snapshot
    };
  } catch (err) {
    if (err.code === 'PROVIDER_RATE_LIMITED') {
      conn.syncStatus = SYNC_STATUS.RATE_LIMITED;
      conn.nextSyncAt = new Date(Date.now() + (Number(err.retryAfterSeconds) || 60) * 1000);
      conn.lastError = err.message;
      await conn.save();
    } else if (err.code === 'PROVIDER_TOKEN_EXPIRED' || err.code === 'LINKEDIN_MISSING_SCOPE') {
      conn.connectionStatus = CONNECTION_STATUS.NEEDS_REAUTH;
      conn.syncStatus = SYNC_STATUS.FAILED;
      conn.lastError = err.message;
      await conn.save();
    } else {
      conn.syncStatus = SYNC_STATUS.FAILED;
      conn.lastError = err.message;
      await conn.save();
    }
    throw err;
  }
};

const disconnectProvider = async ({ userId, providerId, ipAddress = '' }) => {
  const adapter = getProvider(providerId);
  const existing = await CodingProfileConnection.findOne({ userId, provider: adapter.id });

  if (!existing) {
    throw createHttpError(`${adapter.displayName} connection not found`, 404, 'CONNECTION_NOT_FOUND');
  }

  await Promise.all([
    CodingProfileSnapshot.deleteMany({ userId, provider: adapter.id }),
    SkillEvidence.deleteMany({ userId, sourceProvider: adapter.id }),
    CodingProfileConnection.deleteOne({ _id: existing._id }),
    adapter.id === PROVIDERS.LINKEDIN
      ? ProfessionalProfile.updateOne(
          { userId },
          {
            $set: {
              linkedinBasics: {
                connected: false,
                sub: '',
                name: '',
                email: '',
                avatarUrl: '',
                syncedAt: null,
                provenance: PROVENANCE.OAUTH_PROFILE
              }
            }
          }
        )
      : Promise.resolve()
  ]);

  await auditService.recordAuditEvent({
    actorId: userId,
    targetUserId: userId,
    action: 'integrations.disconnected',
    ipAddress,
    status: 'SUCCESS',
    metadata: { provider: adapter.id }
  });

  return { disconnected: true, provider: adapter.id };
};

const CALENDAR_SNAPSHOT_FRESH_MS = 60 * 60 * 1000;

const getGitHubContributionCalendar = async ({ userId, year = null, refresh = false, ipAddress = '' }) => {
  const adapter = getProvider(PROVIDERS.GITHUB);
  const conn = await CodingProfileConnection.findOne({
    userId,
    provider: PROVIDERS.GITHUB,
    connectionStatus: { $ne: CONNECTION_STATUS.DISCONNECTED }
  }).select('+oauthCredentials');

  if (!conn) {
    throw createHttpError('GitHub is not currently connected', 404, 'CONNECTION_NOT_FOUND');
  }

  const latestSnap = await CodingProfileSnapshot.findOne({ userId, provider: PROVIDERS.GITHUB })
    .sort({ capturedAt: -1 })
    .lean();

  const snapCalendar = latestSnap?.metrics?.contributionCalendar;
  const fetchedAtMs = snapCalendar?.fetchedAt ? new Date(snapCalendar.fetchedAt).getTime() : 0;
  const isFreshSnapshot =
    !refresh &&
    year === null &&
    snapCalendar?.status === 'AVAILABLE' &&
    Number.isFinite(fetchedAtMs) &&
    Date.now() - fetchedAtMs < CALENDAR_SNAPSHOT_FRESH_MS;

  if (isFreshSnapshot) {
    return {
      username: conn.username,
      lastSyncedAt: conn.lastSyncedAt,
      fromSnapshotCache: true,
      calendar: snapCalendar
    };
  }

  const encryptedToken = conn.oauthCredentials?.encryptedAccessToken || '';
  const accessToken = encryptedToken ? decryptSecret(encryptedToken) : '';
  if (!accessToken) {
    throw createHttpError(
      'GitHub OAuth credential is missing or expired. Reconnect GitHub to load contribution history.',
      401,
      'PROVIDER_TOKEN_EXPIRED'
    );
  }

  try {
    const calendar = await adapter.fetchContributionCalendar({
      accessToken,
      username: conn.username,
      year,
      bypassCache: Boolean(refresh)
    });

    if (year === null && latestSnap?._id) {
      await CodingProfileSnapshot.updateOne(
        { _id: latestSnap._id },
        { $set: { 'metrics.contributionCalendar': calendar } }
      );
    }

    if (refresh) {
      conn.connectionStatus = CONNECTION_STATUS.CONNECTED;
      conn.syncStatus = SYNC_STATUS.SUCCESS;
      conn.lastError = '';
      conn.lastSyncedAt = new Date();
      conn.nextSyncAt = null;
      await conn.save();

      await auditService.recordAuditEvent({
        actorId: userId,
        targetUserId: userId,
        action: 'integrations.github_calendar_refreshed',
        ipAddress,
        status: 'SUCCESS',
        metadata: { year: year || 'last' }
      });
    }

    return {
      username: conn.username,
      lastSyncedAt: conn.lastSyncedAt,
      fromSnapshotCache: false,
      calendar
    };
  } catch (err) {
    if (err.code === 'PROVIDER_RATE_LIMITED') {
      conn.syncStatus = SYNC_STATUS.RATE_LIMITED;
      conn.nextSyncAt = new Date(Date.now() + (Number(err.retryAfterSeconds) || 60) * 1000);
      conn.lastError = err.message;
      await conn.save();
    } else if (err.code === 'PROVIDER_TOKEN_EXPIRED') {
      conn.connectionStatus = CONNECTION_STATUS.NEEDS_REAUTH;
      conn.syncStatus = SYNC_STATUS.FAILED;
      conn.lastError = err.message;
      await conn.save();
    }
    throw err;
  }
};

const getCodeforcesSubmissionCalendar = async ({
  userId,
  year = null,
  timeZone = 'UTC',
  refresh = false,
  ipAddress = ''
}) => {
  const adapter = getProvider(PROVIDERS.CODEFORCES);
  const conn = await CodingProfileConnection.findOne({
    userId,
    provider: PROVIDERS.CODEFORCES,
    connectionStatus: { $ne: CONNECTION_STATUS.DISCONNECTED }
  }).select('-oauthCredentials');

  if (!conn) {
    throw createHttpError('Codeforces is not currently connected', 404, 'CONNECTION_NOT_FOUND');
  }

  try {
    const calendar = await adapter.fetchSubmissionCalendar({
      username: conn.username,
      year,
      timeZone: normalizeTimeZone(timeZone),
      bypassCache: Boolean(refresh)
    });

    if (year === null) {
      const latestSnap = await CodingProfileSnapshot.findOne({ userId, provider: PROVIDERS.CODEFORCES })
        .sort({ capturedAt: -1 })
        .select('_id')
        .lean();
      if (latestSnap?._id) {
        await CodingProfileSnapshot.updateOne(
          { _id: latestSnap._id },
          {
            $set: {
              'metrics.submissionCalendarSummary': {
                availableYears: calendar.availableYears,
                historyComplete: calendar.historyComplete,
                sampledSubmissionCount: calendar.sampledSubmissionCount,
                summary: calendar.summary,
                consistency: calendar.consistency,
                fetchedAt: calendar.fetchedAt
              }
            }
          }
        );
      }
    }

    if (refresh) {
      conn.syncStatus = SYNC_STATUS.SUCCESS;
      conn.lastError = '';
      conn.lastSyncedAt = new Date();
      conn.nextSyncAt = null;
      await conn.save();

      await auditService.recordAuditEvent({
        actorId: userId,
        targetUserId: userId,
        action: 'integrations.codeforces_calendar_refreshed',
        ipAddress,
        status: 'SUCCESS',
        metadata: { year: year || 'last' }
      });
    }

    return {
      handle: conn.username,
      ownershipStatus: conn.ownershipStatus,
      lastSyncedAt: conn.lastSyncedAt,
      calendar
    };
  } catch (err) {
    if (err.code === 'PROVIDER_RATE_LIMITED') {
      conn.syncStatus = SYNC_STATUS.RATE_LIMITED;
      conn.nextSyncAt = new Date(Date.now() + (Number(err.retryAfterSeconds) || 15) * 1000);
      conn.lastError = err.message;
      await conn.save();
    }
    throw err;
  }
};

const getSpaceOneActivityCalendar = async ({
  userId,
  userRole = 'STUDENT',
  year = null,
  timeZone = 'UTC'
}) => {
  const tz = normalizeTimeZone(timeZone);
  const window = resolveCalendarWindow(year, tz);
  const userObjId =
    userId instanceof mongoose.Types.ObjectId ? userId : new mongoose.Types.ObjectId(String(userId));
  const isAdmin = isPlatformAdminRole(userRole);

  const [memberships, yearAgg, rawSubmissions] = await Promise.all([
    isAdmin
      ? []
      : InstitutionMembership.find({ userId: userObjId, status: 'ACTIVE' })
          .select('institutionId')
          .lean(),
    CodingSubmission.aggregate([
      { $match: { userId: userObjId } },
      {
        $group: {
          _id: {
            $year: {
              date: '$createdAt',
              timezone: tz
            }
          }
        }
      },
      { $sort: { _id: -1 } }
    ]),
    CodingSubmission.find({
      userId: userObjId,
      createdAt: { $gte: window.queryStartUtc, $lte: window.queryEndUtc }
    })
      .select('_id problemId institutionId language verdict createdAt')
      .sort({ createdAt: -1 })
      .lean()
  ]);

  const allowedInstIds = new Set(memberships.map((m) => String(m.institutionId)).filter(Boolean));
  const problemIds = Array.from(
    new Set(rawSubmissions.map((s) => String(s.problemId || '')).filter((id) => mongoose.isValidObjectId(id)))
  );

  // Never select +testCases or +referenceSolutions
  const problems =
    problemIds.length > 0
      ? await CodingProblem.find({ _id: { $in: problemIds } })
          .select('_id title slug difficulty tags scope institutionId status')
          .lean()
      : [];

  const problemsById = new Map();
  for (const p of problems) {
    const isAccessible =
      isAdmin ||
      p.scope === 'GLOBAL' ||
      (p.scope === 'INSTITUTION' && p.institutionId && allowedInstIds.has(String(p.institutionId)));
    if (isAccessible) {
      problemsById.set(String(p._id), p);
    }
  }

  // Filter out submissions whose institutional problem belongs to a revoked/unaffiliated tenant
  const tenantScopedSubmissions = rawSubmissions.filter((sub) => {
    const pid = String(sub.problemId || '');
    if (!problemsById.has(pid)) {
      if (!isAdmin && sub.institutionId && !allowedInstIds.has(String(sub.institutionId))) {
        return false;
      }
      // If problem doc exists as restricted INSTITUTION tenant, exclude; otherwise keep minimal fallback only when tenant allows
      const rawMatched = problems.find((p) => String(p._id) === pid);
      if (rawMatched) return false;
    }
    return true;
  });

  const availableYears = yearAgg.map((y) => Number(y._id)).filter(Number.isInteger);
  const calendar = buildSpaceOneCalendarFromSubmissions({
    submissions: tenantScopedSubmissions,
    problemsById,
    year,
    timeZone: tz,
    availableYears
  });

  return { calendar };
};

const getNormalizedProfile = async (userId) => {
  const [connections, snapshots, professionalProfile] = await Promise.all([
    CodingProfileConnection.find({
      userId,
      connectionStatus: { $ne: CONNECTION_STATUS.DISCONNECTED }
    })
      .select('-oauthCredentials')
      .lean(),
    CodingProfileSnapshot.find({ userId }).sort({ capturedAt: -1 }).limit(30).lean(),
    getProfessionalProfile(userId)
  ]);

  const snapMap = new Map();
  for (const snap of snapshots) {
    if (!snapMap.has(snap.provider)) {
      snapMap.set(snap.provider, snap);
    }
  }

  return normalizeUserProfileBundle({
    userId,
    connections,
    snapshotsByProvider: snapMap,
    professionalProfile
  });
};

module.exports = {
  listProvidersWithUserState,
  listUserConnections,
  initiateOAuthConnection,
  completeOAuthCallback,
  connectCodeforces,
  startCodeforcesChallenge,
  verifyCodeforcesOwnership,
  upsertManualConnection,
  updateSelectedGitHubRepos,
  updateConnectionVisibility,
  syncConnection,
  getGitHubContributionCalendar,
  getCodeforcesSubmissionCalendar,
  getSpaceOneActivityCalendar,
  disconnectProvider,
  getNormalizedProfile
};
