/**
 * Official GitHub OAuth & Public REST API Provider
 *
 * Scopes: `read:user` (minimum public read access; private repositories are never requested or exposed).
 * Limitations: Repository language bytes and commit/event counts reflect public activity only and
 * do not measure actual programming proficiency.
 */

const BaseProvider = require('../BaseProvider');
const {
  PROVIDERS,
  PROVENANCE,
  CONNECTION_METHODS,
  createHttpError
} = require('../../utils/provenance');
const { createIntegrationOAuthState, verifyAndConsumeIntegrationOAuthState } = require('../../utils/oauthState');
const { encryptSecret, decryptSecret } = require('../../utils/tokenCrypto');
const { performRequest, getCached, setCached } = require('../../utils/httpClient');
const { validateOAuthCallbackUrl, resolveBackendBaseUrl } = require('../../../identity/services/oauthService');

const GITHUB_API_BASE = 'https://api.github.com';
const GITHUB_GRAPHQL_URL = 'https://api.github.com/graphql';
const PUBLIC_SCOPE = 'read:user';

const CONTRIBUTION_LEVEL_MAP = Object.freeze({
  NONE: 0,
  FIRST_QUARTILE: 1,
  SECOND_QUARTILE: 2,
  THIRD_QUARTILE: 3,
  FOURTH_QUARTILE: 4
});

const normalizeContributionLevel = (rawLevel, count = 0) => {
  if (Number(count) <= 0) return 0;
  const key = String(rawLevel || '').trim().toUpperCase();
  if (Object.prototype.hasOwnProperty.call(CONTRIBUTION_LEVEL_MAP, key)) {
    return CONTRIBUTION_LEVEL_MAP[key];
  }
  return 1;
};

const CONTRIBUTION_CALENDAR_QUERY = `
  query SpaceOneGitHubContributions($login: String!, $from: DateTime, $to: DateTime) {
    user(login: $login) {
      login
      createdAt
      contributionsCollection(from: $from, to: $to) {
        contributionYears
        totalCommitContributions
        totalPullRequestContributions
        totalIssueContributions
        totalPullRequestReviewContributions
        restrictedContributionsCount
        hasAnyContributions
        hasActivityInThePast
        contributionCalendar {
          totalContributions
          weeks {
            firstDay
            contributionDays {
              date
              contributionCount
              contributionLevel
              weekday
            }
          }
        }
      }
    }
  }
`.trim();

/**
 * Reuses the registered GitHub OAuth App (`GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`,
 * `GITHUB_CALLBACK_URL`) so a single GitHub OAuth App supports both login and
 * Career Passport profile integration without `redirect_uri_mismatch`, unless
 * `GITHUB_INTEGRATION_CALLBACK_URL` is explicitly configured as an override.
 */
const getGitHubIntegrationConfig = () => {
  const clientId = (process.env.GITHUB_CLIENT_ID || '').trim();
  const clientSecret = (process.env.GITHUB_CLIENT_SECRET || '').trim();
  const backendBase = resolveBackendBaseUrl();
  const redirectUri = (
    process.env.GITHUB_INTEGRATION_CALLBACK_URL ||
    process.env.GITHUB_CALLBACK_URL ||
    (backendBase ? `${backendBase}/api/v1/auth/github/callback` : '')
  ).trim();

  let validCallback = false;
  if (redirectUri) {
    try {
      validateOAuthCallbackUrl(redirectUri, 'GitHub integration');
      validCallback = true;
    } catch {
      validCallback = false;
    }
  }

  return {
    clientId,
    clientSecret,
    redirectUri,
    hasCredentials: Boolean(clientId && clientSecret),
    configured: Boolean(clientId && clientSecret && validCallback)
  };
};

class GitHubProvider extends BaseProvider {
  constructor() {
    super({
      id: PROVIDERS.GITHUB,
      displayName: 'GitHub',
      connectionMethod: CONNECTION_METHODS.OAUTH,
      defaultProvenance: PROVENANCE.OFFICIAL_API,
      supportsAutoSync: true
    });
    this.getGitHubIntegrationConfig = getGitHubIntegrationConfig;
  }

  getAvailability() {
    const cfg = getGitHubIntegrationConfig();
    return {
      ...super.getAvailability(),
      configured: cfg.configured,
      status: cfg.configured ? 'READY' : 'AWAITING_CREDENTIALS',
      scopes: [PUBLIC_SCOPE],
      limitations: [
        'Requests public read:user scope only; private repositories are never accessed.',
        'Repository languages and public activity timestamps do not prove coding mastery.'
      ]
    };
  }

  async connect({ userId }) {
    const cfg = getGitHubIntegrationConfig();
    if (!cfg.hasCredentials) {
      throw createHttpError(
        'GitHub integration requires GITHUB_CLIENT_ID and GITHUB_CLIENT_SECRET configuration.',
        503,
        'INTEGRATION_NOT_CONFIGURED'
      );
    }
    validateOAuthCallbackUrl(cfg.redirectUri, 'GitHub integration');

    const { state } = createIntegrationOAuthState({ provider: PROVIDERS.GITHUB, userId });
    const authUrl = new URL('https://github.com/login/oauth/authorize');
    authUrl.searchParams.set('client_id', cfg.clientId);
    authUrl.searchParams.set('redirect_uri', cfg.redirectUri);
    authUrl.searchParams.set('scope', PUBLIC_SCOPE);
    authUrl.searchParams.set('state', state);

    return {
      provider: PROVIDERS.GITHUB,
      authUrl: authUrl.toString(),
      state,
      scopes: [PUBLIC_SCOPE]
    };
  }

  async handleCallback({ code, state, cookieState = null, requireCookieState = false }) {
    const statePayload = verifyAndConsumeIntegrationOAuthState({
      state,
      expectedProvider: PROVIDERS.GITHUB,
      cookieState,
      requireCookieState
    });

    const cfg = getGitHubIntegrationConfig();
    if (!cfg.hasCredentials) {
      throw createHttpError(
        'GitHub OAuth credentials are not configured on the server.',
        503,
        'INTEGRATION_NOT_CONFIGURED'
      );
    }
    validateOAuthCallbackUrl(cfg.redirectUri, 'GitHub integration');
    if (!code || typeof code !== 'string') {
      throw createHttpError('GitHub authorization code is required', 400, 'OAUTH_CODE_REQUIRED');
    }

    const tokenResp = await performRequest({
      url: 'https://github.com/login/oauth/access_token',
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        client_id: cfg.clientId,
        client_secret: cfg.clientSecret,
        code,
        redirect_uri: cfg.redirectUri
      })
    });

    const accessToken = tokenResp.data?.access_token;
    if (!tokenResp.ok || !accessToken || tokenResp.data?.error) {
      throw createHttpError(
        `GitHub token exchange failed: ${tokenResp.data?.error_description || tokenResp.data?.error || tokenResp.status}`,
        401,
        'GITHUB_OAUTH_EXCHANGE_FAILED'
      );
    }

    const scopesRaw = tokenResp.data?.scope || PUBLIC_SCOPE;
    const scopes = String(scopesRaw)
      .split(/[\s,]+/)
      .map((s) => s.trim())
      .filter(Boolean);

    const { rawProfile, rawStats } = await this.fetchProfileAndStatsWithToken(accessToken, { bypassCache: true });

    return {
      userId: statePayload.userId,
      externalUserId: String(rawProfile.id),
      username: rawProfile.login,
      profileUrl: rawProfile.html_url || `https://github.com/${rawProfile.login}`,
      oauthCredentials: {
        encryptedAccessToken: encryptSecret(accessToken),
        encryptedRefreshToken: tokenResp.data?.refresh_token ? encryptSecret(tokenResp.data.refresh_token) : '',
        tokenExpiresAt: tokenResp.data?.expires_in
          ? new Date(Date.now() + Number(tokenResp.data.expires_in) * 1000)
          : null,
        scopes
      },
      rawProfile,
      rawStats
    };
  }

  async githubApiGet(endpoint, accessToken, { cacheKey = '', ttlMs = 5 * 60 * 1000, bypassCache = false } = {}) {
    if (cacheKey && !bypassCache) {
      const cached = getCached(cacheKey);
      if (cached) return cached;
    }

    const res = await performRequest({
      url: `${GITHUB_API_BASE}${endpoint}`,
      method: 'GET',
      headers: {
        ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
        Accept: 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28'
      }
    });

    if (res.status === 401) {
      throw createHttpError(
        'GitHub OAuth token expired or was revoked. Please reconnect your GitHub account.',
        401,
        'PROVIDER_TOKEN_EXPIRED'
      );
    }

    if (res.status === 403 || res.status === 404) {
      throw createHttpError(
        res.data?.message || `GitHub API returned status ${res.status}`,
        res.status,
        'GITHUB_API_ERROR'
      );
    }

    if (!res.ok) {
      throw createHttpError(
        `GitHub API request failed with status ${res.status}`,
        502,
        'GITHUB_API_ERROR'
      );
    }

    if (cacheKey) setCached(cacheKey, res.data, ttlMs);
    return res.data;
  }

  async fetchProfile({ accessToken, username, bypassCache = false }) {
    const endpoint = accessToken ? '/user' : `/users/${encodeURIComponent(username)}`;
    const user = await this.githubApiGet(endpoint, accessToken, {
      cacheKey: username ? `gh_user_${username}` : '',
      bypassCache
    });
    if (!user || !user.login) {
      throw createHttpError('Invalid GitHub profile payload received', 502, 'GITHUB_INVALID_RESPONSE');
    }
    return user;
  }

  async fetchStats({ accessToken, username, bypassCache = false }) {
    const cleanUser = encodeURIComponent(username);
    const reposRaw = await this.githubApiGet(
      `/users/${cleanUser}/repos?type=owner&sort=updated&per_page=30`,
      accessToken,
      { cacheKey: `gh_repos_${username}`, bypassCache }
    );

    const publicRepos = (Array.isArray(reposRaw) ? reposRaw : []).filter((r) => r && r.private !== true);

    // Fetch exact repository language byte breakdowns only for top 5 non-fork repositories
    const nonForkTop = publicRepos.filter((r) => !r.fork).slice(0, 5);
    const languageBytes = {};
    const languageRepoCounts = {};

    for (const repo of publicRepos) {
      if (repo.language) {
        languageRepoCounts[repo.language] = (languageRepoCounts[repo.language] || 0) + 1;
      }
    }

    await Promise.allSettled(
      nonForkTop.map(async (repo) => {
        if (!repo.full_name) return;
        const langMap = await this.githubApiGet(
          `/repos/${repo.full_name}/languages`,
          accessToken,
          { cacheKey: `gh_lang_${repo.full_name}`, ttlMs: 10 * 60 * 1000, bypassCache }
        );
        if (langMap && typeof langMap === 'object' && !Array.isArray(langMap)) {
          for (const [lang, bytes] of Object.entries(langMap)) {
            languageBytes[lang] = (languageBytes[lang] || 0) + (Number(bytes) || 0);
          }
        }
      })
    );

    let publicEventsCount = 0;
    let lastPublicActivityAt = null;
    try {
      const events = await this.githubApiGet(
        `/users/${cleanUser}/events/public?per_page=15`,
        accessToken,
        { cacheKey: `gh_events_${username}`, ttlMs: 5 * 60 * 1000, bypassCache }
      );
      if (Array.isArray(events) && events.length > 0) {
        publicEventsCount = events.length;
        lastPublicActivityAt = events[0]?.created_at || null;
      }
    } catch {
      // Optional public event stream; non-fatal if unavailable
    }

    let contributionCalendar = null;
    try {
      contributionCalendar = await this.fetchContributionCalendar({
        accessToken,
        username,
        year: null,
        bypassCache
      });
    } catch (err) {
      contributionCalendar = {
        status: 'UNAVAILABLE',
        error: err.message || 'GitHub contribution calendar unavailable',
        source: 'GitHub GraphQL API',
        provenance: PROVENANCE.OFFICIAL_API,
        fetchedAt: new Date().toISOString()
      };
    }

    return {
      publicRepos,
      languageBytes,
      languageRepoCounts,
      publicEventsCount,
      lastPublicActivityAt,
      contributionCalendar
    };
  }

  async githubGraphQL(query, variables = {}, accessToken = '', { cacheKey = '', ttlMs = 15 * 60 * 1000, bypassCache = false } = {}) {
    if (!accessToken) {
      throw createHttpError(
        'GitHub OAuth credential is missing or expired. Reconnect GitHub to load contribution history.',
        401,
        'PROVIDER_TOKEN_EXPIRED'
      );
    }

    if (cacheKey && !bypassCache) {
      const cached = getCached(cacheKey);
      if (cached) return cached;
    }

    const res = await performRequest({
      url: GITHUB_GRAPHQL_URL,
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'X-GitHub-Api-Version': '2022-11-28'
      },
      body: JSON.stringify({ query, variables })
    });

    if (res.status === 401) {
      throw createHttpError(
        'GitHub OAuth token expired or was revoked. Please reconnect your GitHub account.',
        401,
        'PROVIDER_TOKEN_EXPIRED'
      );
    }

    if (res.status === 403) {
      throw createHttpError(
        res.data?.message || 'GitHub GraphQL API access forbidden or insufficient permissions.',
        403,
        'GITHUB_GRAPHQL_FORBIDDEN'
      );
    }

    if (!res.ok) {
      throw createHttpError(
        `GitHub GraphQL API request failed with status ${res.status}`,
        502,
        'GITHUB_GRAPHQL_ERROR'
      );
    }

    const gqlErrors = Array.isArray(res.data?.errors) ? res.data.errors : [];
    if (gqlErrors.length > 0 && !res.data?.data?.user) {
      const firstErr = gqlErrors[0] || {};
      const errType = String(firstErr.type || '').toUpperCase();
      const errMsg = String(firstErr.message || 'GitHub GraphQL query error');
      if (errType === 'RATE_LIMITED' || /rate limit/i.test(errMsg)) {
        throw createHttpError('GitHub GraphQL API rate limit exceeded', 429, 'PROVIDER_RATE_LIMITED');
      }
      if (errType === 'NOT_FOUND') {
        throw createHttpError(errMsg, 404, 'GITHUB_USER_NOT_FOUND');
      }
      throw createHttpError(errMsg, 502, 'GITHUB_GRAPHQL_ERROR');
    }

    const data = res.data?.data;
    if (!data?.user) {
      throw createHttpError('GitHub user not found for contribution calendar query', 404, 'GITHUB_USER_NOT_FOUND');
    }

    if (cacheKey) setCached(cacheKey, data, ttlMs);
    return data;
  }

  async fetchContributionCalendar({ accessToken, username, year = null, bypassCache = false } = {}) {
    if (!username) {
      throw createHttpError('GitHub username is required for contribution calendar lookup', 400, 'GITHUB_USERNAME_REQUIRED');
    }

    const numericYear =
      year !== null && year !== undefined && String(year).trim() !== '' && String(year).toLowerCase() !== 'last'
        ? Number(year)
        : null;
    const yearKey = numericYear ? String(numericYear) : 'last';

    const variables = {
      login: username,
      ...(numericYear
        ? {
            from: `${numericYear}-01-01T00:00:00Z`,
            to: `${numericYear}-12-31T23:59:59Z`
          }
        : {})
    };

    const gqlData = await this.githubGraphQL(CONTRIBUTION_CALENDAR_QUERY, variables, accessToken, {
      cacheKey: `gh_contrib_${String(username).toLowerCase()}_${yearKey}`,
      ttlMs: 15 * 60 * 1000,
      bypassCache
    });

    const userNode = gqlData.user;
    const collection = userNode.contributionsCollection || {};
    const cal = collection.contributionCalendar || {};
    const currentYear = new Date().getUTCFullYear();
    const rawYears = Array.isArray(collection.contributionYears)
      ? collection.contributionYears.map((y) => Number(y)).filter((y) => Number.isInteger(y) && y >= 2008 && y <= currentYear)
      : [];
    const availableYears = Array.from(new Set(rawYears)).sort((a, b) => b - a);
    if (availableYears.length === 0) {
      const createdYear = userNode.createdAt ? new Date(userNode.createdAt).getUTCFullYear() : currentYear;
      availableYears.push(Math.min(currentYear, Math.max(2008, createdYear)));
    }

    const weeks = (Array.isArray(cal.weeks) ? cal.weeks : []).map((week) => ({
      firstDay: week?.firstDay || '',
      contributionDays: (Array.isArray(week?.contributionDays) ? week.contributionDays : []).map((day) => {
        const count = Number(day?.contributionCount) || 0;
        const rawLevel = String(day?.contributionLevel || (count > 0 ? 'FIRST_QUARTILE' : 'NONE')).toUpperCase();
        return {
          date: day?.date || '',
          count,
          level: normalizeContributionLevel(rawLevel, count),
          rawLevel,
          weekday: Number.isInteger(day?.weekday) ? day.weekday : 0
        };
      })
    }));

    return {
      status: 'AVAILABLE',
      username: userNode.login || username,
      selectedYear: numericYear || 'last',
      availableYears,
      totalContributions: Number(cal.totalContributions) || 0,
      categories: {
        commits: Number(collection.totalCommitContributions) || 0,
        pullRequests: Number(collection.totalPullRequestContributions) || 0,
        issues: Number(collection.totalIssueContributions) || 0,
        reviews: Number(collection.totalPullRequestReviewContributions) || 0,
        restricted: Number(collection.restrictedContributionsCount) || 0
      },
      hasAnyContributions: Boolean(collection.hasAnyContributions),
      hasActivityInThePast: Boolean(collection.hasActivityInThePast),
      weeks,
      source: 'GitHub GraphQL API',
      provenance: PROVENANCE.OFFICIAL_API,
      fetchedAt: new Date().toISOString()
    };
  }

  async fetchProfileAndStatsWithToken(accessToken, { bypassCache = false } = {}) {
    const rawProfile = await this.fetchProfile({ accessToken, bypassCache });
    const rawStats = await this.fetchStats({
      accessToken,
      username: rawProfile.login,
      bypassCache
    });
    return { rawProfile, rawStats };
  }

  normalizeData({ connection, rawProfile, rawStats }) {
    const repos = Array.isArray(rawStats?.publicRepos) ? rawStats.publicRepos : [];
    const totalStars = repos.reduce((sum, r) => sum + (Number(r.stargazers_count) || 0), 0);
    const totalForks = repos.reduce((sum, r) => sum + (Number(r.forks_count) || 0), 0);
    const nonForkRepoCount = repos.filter((r) => !r.fork).length;

    const normalizedRepos = repos.map((r) => ({
      repoId: String(r.id),
      name: r.name || '',
      fullName: r.full_name || '',
      htmlUrl: r.html_url || '',
      description: String(r.description || '').slice(0, 600),
      language: r.language || '',
      stargazersCount: Number(r.stargazers_count) || 0,
      forksCount: Number(r.forks_count) || 0,
      isFork: Boolean(r.fork),
      topics: Array.isArray(r.topics) ? r.topics.slice(0, 10) : [],
      updatedAt: r.pushed_at || r.updated_at || null
    }));

    const languageRepoCounts = rawStats?.languageRepoCounts || {};
    const skills = Object.entries(languageRepoCounts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 12)
      .map(([lang, count]) => ({
        name: lang,
        category: 'PROGRAMMING',
        evidenceSummary: `Observed as primary language in ${count} public repository(ies) (repo metadata only).`,
        confidence: count >= 3 ? 'MEDIUM' : 'LOW'
      }));

    return {
      provider: PROVIDERS.GITHUB,
      username: rawProfile?.login || connection?.username || '',
      profileUrl: rawProfile?.html_url || connection?.profileUrl || '',
      metrics: {
        avatarUrl: rawProfile?.avatar_url || '',
        bio: String(rawProfile?.bio || '').slice(0, 400),
        publicRepoCount: Number(rawProfile?.public_repos ?? repos.length) || 0,
        sampledRepoCount: repos.length,
        nonForkRepoCount,
        followers: Number(rawProfile?.followers) || 0,
        following: Number(rawProfile?.following) || 0,
        totalStars,
        totalForks,
        languageBytes: rawStats?.languageBytes || {},
        languageRepoCounts,
        recentPublicEventsCount: Number(rawStats?.publicEventsCount) || 0,
        lastPublicActivityAt: rawStats?.lastPublicActivityAt || normalizedRepos[0]?.updatedAt || null,
        contributionCalendar: rawStats?.contributionCalendar || null,
        limitations: [
          'Only public GitHub repositories are sampled.',
          'Language distribution and public activity events do not measure code quality or algorithmic skill.'
        ],
        provenance: PROVENANCE.OFFICIAL_API
      },
      skills,
      repositories: normalizedRepos,
      source: 'GitHub REST API v3',
      collectionMethod: PROVENANCE.OFFICIAL_API,
      capturedAt: new Date()
    };
  }

  async syncProfile({ connection }) {
    const encryptedToken = connection?.oauthCredentials?.encryptedAccessToken || '';
    const accessToken = encryptedToken ? decryptSecret(encryptedToken) : '';
    if (!accessToken) {
      throw createHttpError(
        'GitHub OAuth credential is missing or expired. Reconnect GitHub to refresh.',
        401,
        'PROVIDER_TOKEN_EXPIRED'
      );
    }

    const rawProfile = await this.fetchProfile({ accessToken, username: connection.username, bypassCache: true });
    const rawStats = await this.fetchStats({
      accessToken,
      username: rawProfile.login,
      bypassCache: true
    });

    return {
      rawProfile,
      normalized: this.normalizeData({ connection, rawProfile, rawStats })
    };
  }
}

module.exports = new GitHubProvider();
module.exports.GitHubProvider = GitHubProvider;
module.exports.getGitHubIntegrationConfig = getGitHubIntegrationConfig;
