/**
 * Official Codeforces Public API Provider
 *
 * Uses official documented Codeforces endpoints:
 *  - user.info
 *  - user.rating
 *  - user.status (bounded pagination)
 *
 * Guarantees:
 * - No API secret required.
 * - Distinct calculation of `acceptedSubmissionCount` vs `uniqueSolvedCount` using canonical
 *   `(contestId|problemsetName, index, name)` problem identifiers so repeat OK submissions never inflate solved totals.
 * - Verification challenge token avoids claiming verified ownership simply because a handle exists.
 */

const crypto = require('crypto');
const BaseProvider = require('../BaseProvider');
const {
  PROVIDERS,
  PROVENANCE,
  CONNECTION_METHODS,
  OWNERSHIP_STATUS,
  createHttpError
} = require('../../utils/provenance');
const { normalizeUsernameInput } = require('../../utils/urlValidator');
const { performRequest, getCached, setCached } = require('../../utils/httpClient');
const {
  buildCodeforcesCalendarFromSubmissions,
  normalizeTimeZone
} = require('../../utils/activityCalendarBuilder');

const CODEFORCES_API_BASE = 'https://codeforces.com/api';
const CF_HOST_SPACING_MS = 2000;
const CF_MAX_STATUS_COUNT = 2000;

const getCodeforcesAuthConfig = () => {
  const apiKey = (process.env.CODEFORCES_API_KEY || '').trim();
  const apiSecret = (process.env.CODEFORCES_API_SECRET || '').trim();
  return {
    apiKey,
    apiSecret,
    authenticated: Boolean(apiKey && apiSecret)
  };
};

/**
 * Builds query string for Codeforces API requests. When CODEFORCES_API_KEY and
 * CODEFORCES_API_SECRET are configured, signs requests using Codeforces' official
 * SHA-512 `apiSig` specification (`<6-char rand><sha512(rand/method?sortedParams#secret)>`).
 */
const buildSignedQueryParams = (
  methodName,
  params = {},
  { apiKey = '', apiSecret = '', rand = null, time = null } = {}
) => {
  const baseEntries = Object.entries(params)
    .filter(([, v]) => v !== undefined && v !== null && String(v) !== '')
    .map(([k, v]) => [String(k), String(v)]);

  if (!apiKey || !apiSecret) {
    return new URLSearchParams(baseEntries).toString();
  }

  const timestamp = String(time ?? Math.floor(Date.now() / 1000));
  const entries = [...baseEntries, ['apiKey', String(apiKey)], ['time', timestamp]].sort((a, b) => {
    if (a[0] === b[0]) {
      return a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : 0;
    }
    return a[0] < b[0] ? -1 : 1;
  });

  const randStr = String(rand || crypto.randomBytes(3).toString('hex')).slice(0, 6);
  const sortedParams = entries.map(([k, v]) => `${k}=${v}`).join('&');
  const hash = crypto
    .createHash('sha512')
    .update(`${randStr}/${methodName}?${sortedParams}#${apiSecret}`)
    .digest('hex');

  const query = new URLSearchParams(entries);
  query.set('apiSig', `${randStr}${hash}`);
  return query.toString();
};

class CodeforcesProvider extends BaseProvider {
  constructor() {
    super({
      id: PROVIDERS.CODEFORCES,
      displayName: 'Codeforces',
      connectionMethod: CONNECTION_METHODS.PUBLIC_API,
      defaultProvenance: PROVENANCE.OFFICIAL_API,
      supportsAutoSync: true
    });
  }

  getAvailability() {
    return {
      ...super.getAvailability(),
      configured: true,
      status: 'READY',
      limitations: [
        'Public Codeforces API allows up to 1 request per 2 seconds and covers public profiles only.',
        'Ownership starts UNVERIFIED until the temporary Codeforces profile token challenge passes.'
      ]
    };
  }

  async cfGet(methodName, params = {}, { cacheKey = '', ttlMs = 5 * 60 * 1000, bypassCache = false } = {}) {
    if (cacheKey && !bypassCache) {
      const cached = getCached(cacheKey);
      if (cached) return cached;
    }

    const { apiKey, apiSecret } = getCodeforcesAuthConfig();
    const qs = buildSignedQueryParams(methodName, params, { apiKey, apiSecret });
    const url = `${CODEFORCES_API_BASE}/${methodName}${qs ? `?${qs}` : ''}`;

    const res = await performRequest({
      url,
      method: 'GET',
      minHostIntervalMs: CF_HOST_SPACING_MS
    });

    if (res.status === 429 || res.status === 503) {
      throw createHttpError(
        'Codeforces API rate limit or service window reached. Please wait briefly and try again.',
        429,
        'PROVIDER_RATE_LIMITED',
        { retryAfterSeconds: 15 }
      );
    }

    const payload = res.data;
    if (!payload || payload.status !== 'OK') {
      const comment = String(payload?.comment || `Codeforces ${methodName} error`);
      if (/not found/i.test(comment)) {
        throw createHttpError(`Codeforces handle not found (${comment})`, 404, 'CODEFORCES_HANDLE_NOT_FOUND');
      }
      if (/limit exceeded/i.test(comment)) {
        throw createHttpError('Codeforces API rate limit exceeded', 429, 'PROVIDER_RATE_LIMITED', {
          retryAfterSeconds: 15
        });
      }
      throw createHttpError(comment, 400, 'CODEFORCES_API_ERROR');
    }

    if (cacheKey) setCached(cacheKey, payload.result, ttlMs);
    return payload.result;
  }

  async fetchProfile({ username, bypassCache = false }) {
    const cleanHandle = normalizeUsernameInput(username);
    const result = await this.cfGet(
      'user.info',
      { handles: cleanHandle },
      { cacheKey: `cf_info_${cleanHandle.toLowerCase()}`, bypassCache }
    );
    const profile = Array.isArray(result) ? result[0] : null;
    if (!profile || !profile.handle) {
      throw createHttpError('Codeforces user profile could not be retrieved', 404, 'CODEFORCES_HANDLE_NOT_FOUND');
    }
    return profile;
  }

  async fetchStats({ username, bypassCache = false }) {
    const cleanHandle = normalizeUsernameInput(username);
    const lower = cleanHandle.toLowerCase();

    // Execute sequentially so CF_HOST_SPACING_MS (2s) is honored cleanly without triggering Codeforces rate limits
    const ratingHistory = await this.cfGet(
      'user.rating',
      { handle: cleanHandle },
      { cacheKey: `cf_rating_${lower}`, bypassCache }
    );
    const submissions = await this.cfGet(
      'user.status',
      { handle: cleanHandle, from: 1, count: CF_MAX_STATUS_COUNT },
      { cacheKey: `cf_status_${lower}`, ttlMs: 15 * 60 * 1000, bypassCache }
    );

    return {
      ratingHistory: Array.isArray(ratingHistory) ? ratingHistory : [],
      submissions: Array.isArray(submissions) ? submissions : []
    };
  }

  async fetchSubmissionCalendar({ username, year = null, timeZone = 'UTC', bypassCache = false } = {}) {
    const cleanHandle = normalizeUsernameInput(username);
    const lower = cleanHandle.toLowerCase();
    const tz = normalizeTimeZone(timeZone);

    const submissions = await this.cfGet(
      'user.status',
      { handle: cleanHandle, from: 1, count: CF_MAX_STATUS_COUNT },
      { cacheKey: `cf_status_${lower}`, ttlMs: 15 * 60 * 1000, bypassCache }
    );

    return buildCodeforcesCalendarFromSubmissions({
      handle: cleanHandle,
      submissions: Array.isArray(submissions) ? submissions : [],
      year,
      timeZone: tz,
      maxSampleSize: CF_MAX_STATUS_COUNT
    });
  }

  async connect({ username }) {
    const cleanHandle = normalizeUsernameInput(username);
    const rawProfile = await this.fetchProfile({ username: cleanHandle });
    const rawStats = await this.fetchStats({ username: rawProfile.handle });
    const normalized = this.normalizeData({ rawProfile, rawStats });

    return {
      externalUserId: rawProfile.handle,
      username: rawProfile.handle,
      profileUrl: `https://codeforces.com/profile/${encodeURIComponent(rawProfile.handle)}`,
      ownershipStatus: OWNERSHIP_STATUS.UNVERIFIED,
      rawProfile,
      normalized
    };
  }

  createOwnershipChallenge(handle) {
    const token = `spaceone-verify-${crypto.randomBytes(6).toString('hex')}`;
    const expiresAt = new Date(Date.now() + 30 * 60 * 1000);
    return {
      token,
      targetField: 'Codeforces First Name or Organization',
      instructions: `Temporarily place "${token}" in your Codeforces profile First Name (or Organization) at https://codeforces.com/settings/social, then click Verify Ownership. You may remove it after verification.`,
      expiresAt,
      handle
    };
  }

  async verifyOwnership({ connection }) {
    const challenge = connection?.verificationChallenge;
    if (!challenge?.token) {
      throw createHttpError(
        'Start an ownership verification challenge before verifying.',
        400,
        'VERIFICATION_CHALLENGE_MISSING'
      );
    }
    if (challenge.expiresAt && new Date(challenge.expiresAt).getTime() <= Date.now()) {
      throw createHttpError(
        'Verification challenge token has expired. Generate a fresh challenge token.',
        400,
        'VERIFICATION_CHALLENGE_EXPIRED'
      );
    }

    const freshProfile = await this.fetchProfile({
      username: connection.username,
      bypassCache: true
    });

    const searchableText = [
      freshProfile.firstName,
      freshProfile.lastName,
      freshProfile.organization
    ]
      .filter(Boolean)
      .join(' ');

    if (!searchableText.includes(challenge.token)) {
      return {
        verified: false,
        ownershipStatus: OWNERSHIP_STATUS.PENDING_VERIFICATION,
        message: 'Verification token was not found yet in your Codeforces First Name or Organization field.'
      };
    }

    return {
      verified: true,
      ownershipStatus: OWNERSHIP_STATUS.VERIFIED_CHALLENGE,
      message: 'Codeforces handle ownership verified via profile token challenge.'
    };
  }

  normalizeData({ connection, rawProfile, rawStats }) {
    const ratingHistory = Array.isArray(rawStats?.ratingHistory) ? rawStats.ratingHistory : [];
    const submissions = Array.isArray(rawStats?.submissions) ? rawStats.submissions : [];

    const uniqueSolvedKeys = new Set();
    const acceptedSubmissionsList = [];
    const tagSolvedCounts = {};
    const difficultyBuckets = {
      under1200: 0,
      r1200to1599: 0,
      r1600to1999: 0,
      r2000plus: 0,
      unrated: 0
    };
    const languageSubmissionCounts = {};

    for (const sub of submissions) {
      if (!sub || !sub.problem) continue;
      if (sub.programmingLanguage) {
        languageSubmissionCounts[sub.programmingLanguage] =
          (languageSubmissionCounts[sub.programmingLanguage] || 0) + 1;
      }

      if (sub.verdict !== 'OK') continue;
      acceptedSubmissionsList.push(sub);

      // Canonical unique problem identifier prevents duplicate AC counting
      const problemKey = `${sub.problem.contestId || sub.problem.problemsetName || 'ps'}-${sub.problem.index || '0'}-${sub.problem.name || ''}`;
      if (uniqueSolvedKeys.has(problemKey)) continue;

      uniqueSolvedKeys.add(problemKey);
      const rating = Number(sub.problem.rating);
      if (!Number.isFinite(rating) || rating <= 0) difficultyBuckets.unrated += 1;
      else if (rating < 1200) difficultyBuckets.under1200 += 1;
      else if (rating < 1600) difficultyBuckets.r1200to1599 += 1;
      else if (rating < 2000) difficultyBuckets.r1600to1999 += 1;
      else difficultyBuckets.r2000plus += 1;

      const tags = Array.isArray(sub.problem.tags) ? sub.problem.tags : [];
      for (const tag of tags) {
        const cleanTag = String(tag || '').trim().toLowerCase();
        if (cleanTag) {
          tagSolvedCounts[cleanTag] = (tagSolvedCounts[cleanTag] || 0) + 1;
        }
      }
    }

    const recentContests = ratingHistory.slice(-10).map((r) => ({
      contestId: r.contestId,
      contestName: r.contestName || '',
      rank: r.rank ?? null,
      oldRating: r.oldRating ?? null,
      newRating: r.newRating ?? null,
      ratingUpdatedAt: r.ratingUpdateTimeSeconds ? new Date(r.ratingUpdateTimeSeconds * 1000).toISOString() : null
    }));

    const topTags = Object.entries(tagSolvedCounts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 12);

    const calendarMeta = buildCodeforcesCalendarFromSubmissions({
      handle: rawProfile?.handle || connection?.username || '',
      submissions,
      year: null,
      timeZone: 'UTC',
      maxSampleSize: CF_MAX_STATUS_COUNT
    });

    const skills = topTags.map(([tag, count]) => ({
      name: tag,
      category: 'DSA',
      evidenceSummary: `${count} unique Codeforces accepted problem(s) tagged "${tag}".`,
      confidence: count >= 10 ? 'HIGH' : count >= 4 ? 'MEDIUM' : 'LOW'
    }));

    return {
      provider: PROVIDERS.CODEFORCES,
      username: rawProfile?.handle || connection?.username || '',
      profileUrl: `https://codeforces.com/profile/${encodeURIComponent(rawProfile?.handle || connection?.username || '')}`,
      metrics: {
        currentRating: Number.isFinite(Number(rawProfile?.rating)) ? Number(rawProfile.rating) : null,
        maxRating: Number.isFinite(Number(rawProfile?.maxRating)) ? Number(rawProfile.maxRating) : null,
        currentRank: rawProfile?.rank || 'unrated',
        maxRank: rawProfile?.maxRank || 'unrated',
        contestCount: ratingHistory.length,
        recentContests,
        sampledSubmissionCount: submissions.length,
        acceptedSubmissionCount: acceptedSubmissionsList.length,
        uniqueSolvedCount: uniqueSolvedKeys.size,
        difficultyDistribution: difficultyBuckets,
        tagSolvedCounts,
        languageSubmissionCounts,
        submissionCalendarSummary: {
          availableYears: calendarMeta.availableYears,
          historyComplete: calendarMeta.historyComplete,
          sampledSubmissionCount: calendarMeta.sampledSubmissionCount,
          summary: calendarMeta.summary,
          consistency: calendarMeta.consistency,
          fetchedAt: calendarMeta.fetchedAt
        },
        provenance: PROVENANCE.OFFICIAL_API
      },
      skills,
      repositories: [],
      source: 'Codeforces Public API',
      collectionMethod: PROVENANCE.OFFICIAL_API,
      capturedAt: new Date()
    };
  }

  async syncProfile({ connection }) {
    const cleanHandle = normalizeUsernameInput(connection.username);
    const rawProfile = await this.fetchProfile({ username: cleanHandle, bypassCache: true });
    const rawStats = await this.fetchStats({ username: rawProfile.handle, bypassCache: true });
    return {
      rawProfile,
      normalized: this.normalizeData({ connection, rawProfile, rawStats })
    };
  }
}

module.exports = new CodeforcesProvider();
module.exports.CodeforcesProvider = CodeforcesProvider;
module.exports.buildSignedQueryParams = buildSignedQueryParams;
module.exports.getCodeforcesAuthConfig = getCodeforcesAuthConfig;
