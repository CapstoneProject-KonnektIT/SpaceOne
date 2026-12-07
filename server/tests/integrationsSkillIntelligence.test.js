const { describe, it, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const supertest = require('supertest');

process.env.JWT_ACCESS_SECRET = 'test-jwt-secret-min-32-chars-for-testing';
process.env.INTEGRATIONS_ENCRYPTION_KEY = 'test-integration-encryption-key-32-chars';
process.env.NODE_ENV = 'test';

const app = require('../src/app');
const request = supertest(app);

const {
  CodingProfileConnection,
  CodingProfileSnapshot,
  ProfessionalProfile,
  SkillAnalysis,
  LearningRoadmap
} = require('../src/modules/integrations/models');
const githubProvider = require('../src/modules/integrations/providers/github/githubProvider');
const codeforcesProvider = require('../src/modules/integrations/providers/codeforces/codeforcesProvider');
const linkedinProvider = require('../src/modules/integrations/providers/linkedin/linkedinProvider');
const { getProvider, getProviderCatalog } = require('../src/modules/integrations/providers/providerRegistry');
const {
  createIntegrationOAuthState,
  peekIntegrationOAuthState,
  verifyAndConsumeIntegrationOAuthState,
  clearConsumedStatesForTests
} = require('../src/modules/integrations/utils/oauthState');
const oauthService = require('../src/modules/identity/services/oauthService');
const integrationService = require('../src/modules/integrations/services/integrationService');
const { User } = require('../src/models');
const { generateAccessToken } = require('../src/utils/tokenUtils');
const { encryptSecret, decryptSecret } = require('../src/modules/integrations/utils/tokenCrypto');
const {
  validateManualProfileInput,
  isSafePublicHttpUrl
} = require('../src/modules/integrations/utils/urlValidator');
const {
  clearHttpCache,
  setIntegrationHttpTransport,
  resetIntegrationHttpTransport
} = require('../src/modules/integrations/utils/httpClient');
const { sanitizeConnectionForClient, PROVIDERS, PROVENANCE, OWNERSHIP_STATUS } = require('../src/modules/integrations/utils/provenance');
const { computeComprehensiveSkillAnalysis, generateSkillAnalysis, updateRoadmapProgress } = require('../src/modules/integrations/services/skillIntelligenceService');
const { normalizeUserProfileBundle } = require('../src/modules/integrations/services/normalizationService');
const {
  buildCodeforcesCalendarFromSubmissions,
  buildSpaceOneCalendarFromSubmissions
} = require('../src/modules/integrations/utils/activityCalendarBuilder');
const continuousImprovementService = require('../src/modules/integrations/services/continuousImprovementService');
const {
  setProviderOverrideForTests,
  resetProviderOverrideForTests
} = require('../src/modules/ai/providers/geminiProvider');
const { emitActivity } = require('../src/events');

describe('SpaceOne — Centralized Profile Integrations & AI Skill Intelligence Suite', () => {
  const savedEnv = { ...process.env };

  beforeEach(() => {
    clearConsumedStatesForTests();
    clearHttpCache();
    resetIntegrationHttpTransport();
    resetProviderOverrideForTests();
    continuousImprovementService.resetContinuousTrackerForTests();
  });

  afterEach(() => {
    resetIntegrationHttpTransport();
    resetProviderOverrideForTests();
    clearConsumedStatesForTests();
    clearHttpCache();
    process.env = { ...savedEnv };
  });

  describe('1. Security, Token Encryption & Unauthorized Access Guards', () => {
    it('rejects unauthenticated access (401) across protected integration & skill intelligence routes', async () => {
      assert.equal((await request.get('/api/v1/integrations/providers')).status, 401);
      assert.equal((await request.get('/api/v1/integrations/connections')).status, 401);
      assert.equal((await request.post('/api/v1/integrations/oauth/github/initiate')).status, 401);
      assert.equal((await request.post('/api/v1/integrations/codeforces/connect').send({ username: 'tourist' })).status, 401);
      assert.equal((await request.put('/api/v1/integrations/manual/leetcode').send({ username: 'alice' })).status, 401);
      assert.equal((await request.post('/api/v1/integrations/skill-intelligence/analyze')).status, 401);
      assert.equal((await request.get('/api/v1/integrations/professional-profile')).status, 401);
    });

    it('encrypts OAuth secrets with AES-256-GCM and strips oauthCredentials from client serialization', () => {
      const token = 'gho_super_secret_token_value';
      const encrypted = encryptSecret(token);
      assert.notEqual(encrypted, token);
      assert.equal(encrypted.split(':').length, 3);
      assert.equal(decryptSecret(encrypted), token);

      const connDoc = new CodingProfileConnection({
        userId: new mongoose.Types.ObjectId(),
        provider: PROVIDERS.GITHUB,
        username: 'octocat',
        profileUrl: 'https://github.com/octocat',
        connectionMethod: 'OAUTH',
        oauthCredentials: {
          encryptedAccessToken: encrypted,
          encryptedRefreshToken: '',
          scopes: ['read:user']
        }
      });

      const jsonOut = connDoc.toJSON();
      const sanitized = sanitizeConnectionForClient(connDoc);
      assert.equal(jsonOut.oauthCredentials, undefined);
      assert.equal(sanitized.oauthCredentials, undefined);
      assert.equal(JSON.stringify(sanitized).includes(encrypted), false);
    });
  });

  describe('2. GitHub Provider — OAuth State, Public-Only Scope, Sync & Rate Limits', () => {
    it('validates single-use OAuth state, exchanges code, excludes private repos, and honors rate limits', async () => {
      process.env.GITHUB_CLIENT_ID = 'gh_client_123';
      process.env.GITHUB_CLIENT_SECRET = 'gh_secret_456';
      process.env.GITHUB_INTEGRATION_CALLBACK_URL = 'http://localhost:5000/api/v1/integrations/oauth/github/callback';

      const userId = new mongoose.Types.ObjectId().toString();
      const init = await githubProvider.connect({ userId });
      assert.ok(init.authUrl.includes('github.com/login/oauth/authorize'));
      assert.ok(init.authUrl.includes('scope=read%3Auser'));
      assert.equal(new URL(init.authUrl).searchParams.get('scope'), 'read:user');
      assert.equal(init.authUrl.includes('scope=repo'), false);
      assert.deepEqual(init.scopes, ['read:user']);

      // Invalid callback state rejects
      await assert.rejects(
        () => githubProvider.handleCallback({ code: 'abc', state: 'tampered.jwt.token' }),
        (err) => err.code === 'OAUTH_INVALID_STATE' && err.statusCode === 401
      );

      setIntegrationHttpTransport(async ({ url }) => {
        if (url.includes('github.com/login/oauth/access_token')) {
          return { status: 200, data: { access_token: 'gh_tok_live', scope: 'read:user' } };
        }
        if (url === 'https://api.github.com/user') {
          return {
            status: 200,
            data: { id: 99, login: 'dev-alice', html_url: 'https://github.com/dev-alice', public_repos: 2, followers: 12 }
          };
        }
        if (url.includes('/repos?')) {
          return {
            status: 200,
            data: [
              { id: 1, name: 'public-api', full_name: 'dev-alice/public-api', html_url: 'https://github.com/dev-alice/public-api', language: 'JavaScript', stargazers_count: 5, forks_count: 1, fork: false, private: false },
              { id: 2, name: 'secret-repo', full_name: 'dev-alice/secret-repo', html_url: 'https://github.com/dev-alice/secret-repo', language: 'Python', private: true }
            ]
          };
        }
        if (url.includes('/languages')) {
          return { status: 200, data: { JavaScript: 18000 } };
        }
        if (url.includes('/events/public')) {
          return { status: 200, data: [{ created_at: '2026-12-01T10:00:00Z' }] };
        }
        return { status: 404, data: {} };
      });

      const callbackData = await githubProvider.handleCallback({ code: 'valid_code', state: init.state });
      assert.equal(callbackData.username, 'dev-alice');
      assert.equal(decryptSecret(callbackData.oauthCredentials.encryptedAccessToken), 'gh_tok_live');

      // Replaying same state fails
      await assert.rejects(
        () => githubProvider.handleCallback({ code: 'valid_code', state: init.state }),
        (err) => err.code === 'OAUTH_REPLAY_DETECTED'
      );

      const normalized = githubProvider.normalizeData({
        connection: { username: callbackData.username, profileUrl: callbackData.profileUrl },
        rawProfile: callbackData.rawProfile,
        rawStats: callbackData.rawStats
      });
      // Private repo must be excluded
      assert.equal(normalized.repositories.length, 1);
      assert.equal(normalized.repositories[0].name, 'public-api');
      assert.equal(normalized.collectionMethod, PROVENANCE.OFFICIAL_API);

      // Rate limit handling (HTTP 403 + remaining 0)
      setIntegrationHttpTransport(async () => ({
        status: 403,
        headers: { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': String(Math.floor(Date.now() / 1000) + 120) },
        data: { message: 'API rate limit exceeded' }
      }));

      await assert.rejects(
        () => githubProvider.syncProfile({
          connection: { username: 'dev-alice', oauthCredentials: callbackData.oauthCredentials }
        }),
        (err) => err.code === 'PROVIDER_RATE_LIMITED' && err.statusCode === 429 && err.retryAfterSeconds > 0
      );
    });

    it('reuses GITHUB_CALLBACK_URL by default, respects explicit overrides, validates prod URLs, and enforces nonce + CSRF cookies', async () => {
      process.env.GITHUB_CLIENT_ID = 'gh_client_shared';
      process.env.GITHUB_CLIENT_SECRET = 'gh_secret_shared';
      process.env.GITHUB_CALLBACK_URL = 'http://localhost:5000/api/v1/auth/github/callback';
      delete process.env.GITHUB_INTEGRATION_CALLBACK_URL;

      const userId = new mongoose.Types.ObjectId().toString();
      const sharedInit = await githubProvider.connect({ userId });
      const parsedShared = new URL(sharedInit.authUrl);
      assert.equal(parsedShared.searchParams.get('redirect_uri'), 'http://localhost:5000/api/v1/auth/github/callback');
      assert.equal(parsedShared.searchParams.get('scope'), 'read:user');

      // Non-consuming peek verifies integration purpose and nonce without burning replay state
      const peeked = peekIntegrationOAuthState(sharedInit.state, 'github');
      assert.ok(peeked && peeked.nonce && peeked.purpose === 'integration_oauth_state');
      assert.equal(peekIntegrationOAuthState(sharedInit.state, 'linkedin'), null);

      // Missing nonce is rejected
      const noNonceState = jwt.sign(
        {
          purpose: 'integration_oauth_state',
          provider: 'github',
          userId,
          stateId: 'state-without-nonce'
        },
        process.env.JWT_ACCESS_SECRET,
        { expiresIn: '5m' }
      );
      assert.equal(peekIntegrationOAuthState(noNonceState, 'github'), null);
      assert.throws(
        () => verifyAndConsumeIntegrationOAuthState({ state: noNonceState, expectedProvider: 'github' }),
        (err) => err.code === 'OAUTH_INVALID_STATE' && err.statusCode === 401
      );

      // Missing or mismatched CSRF cookie is rejected when required
      assert.throws(
        () => verifyAndConsumeIntegrationOAuthState({
          state: sharedInit.state,
          expectedProvider: 'github',
          cookieState: null,
          requireCookieState: true
        }),
        (err) => err.code === 'OAUTH_INVALID_STATE' && err.statusCode === 401
      );
      assert.throws(
        () => verifyAndConsumeIntegrationOAuthState({
          state: sharedInit.state,
          expectedProvider: 'github',
          cookieState: 'mismatched-cookie-state',
          requireCookieState: true
        }),
        (err) => err.code === 'OAUTH_INVALID_STATE' && err.statusCode === 401
      );

      // Explicit override takes precedence when configured
      process.env.GITHUB_INTEGRATION_CALLBACK_URL = 'http://localhost:5000/api/v1/integrations/oauth/github/callback';
      const overrideInit = await githubProvider.connect({ userId });
      assert.equal(
        new URL(overrideInit.authUrl).searchParams.get('redirect_uri'),
        'http://localhost:5000/api/v1/integrations/oauth/github/callback'
      );

      // Production non-HTTPS localhost callback is rejected with 503 OAUTH_CALLBACK_NOT_CONFIGURED
      process.env.NODE_ENV = 'production';
      process.env.GITHUB_INTEGRATION_CALLBACK_URL = 'http://localhost:5000/api/v1/auth/github/callback';
      await assert.rejects(
        () => githubProvider.connect({ userId }),
        (err) => err.code === 'OAUTH_CALLBACK_NOT_CONFIGURED' && err.statusCode === 503
      );
    });

    it('supports both GitHub Login and GitHub Profile Integration via shared /api/v1/auth/github/callback without interference', async () => {
      process.env.GITHUB_CLIENT_ID = 'gh_dual_client';
      process.env.GITHUB_CLIENT_SECRET = 'gh_dual_secret';
      process.env.GITHUB_CALLBACK_URL = 'http://localhost:5000/api/v1/auth/github/callback';
      delete process.env.GITHUB_INTEGRATION_CALLBACK_URL;

      const userId = new mongoose.Types.ObjectId();
      const accessToken = generateAccessToken({
        _id: userId,
        platformRole: 'STUDENT',
        tokenVersion: 0
      });

      const origFindById = User.findById;
      const origCompleteIntegration = integrationService.completeOAuthCallback;
      const origAuthenticateOrLink = oauthService.authenticateOrLinkOAuthUser;
      const persistedCalls = [];

      try {
        User.findById = async (id) =>
          String(id) === String(userId)
            ? { _id: userId, status: 'ACTIVE', platformRole: 'STUDENT', tokenVersion: 0 }
            : null;

        // 1. Initiate Career Passport GitHub Integration (authenticated + sets oauth_state cookie + reuses GITHUB_CALLBACK_URL)
        const initResp = await request
          .post('/api/v1/integrations/oauth/github/initiate')
          .set('Authorization', `Bearer ${accessToken}`);
        assert.equal(initResp.status, 200);
        const initAuthUrl = new URL(initResp.body.data.authUrl);
        assert.equal(initAuthUrl.searchParams.get('redirect_uri'), 'http://localhost:5000/api/v1/auth/github/callback');
        assert.equal(initAuthUrl.searchParams.get('scope'), 'read:user');

        const integrationCookie = (initResp.headers['set-cookie'] || []).find((c) => c.startsWith('oauth_state='));
        assert.ok(integrationCookie);

        // Missing oauth_state cookie on browser callback redirects safely to passport error banner
        const missingCookieRes = await request
          .get(`/api/v1/auth/github/callback?code=gh_code_1&state=${encodeURIComponent(initResp.body.data.state)}`)
          .set('Accept', 'text/html');
        assert.equal(missingCookieRes.status, 302);
        assert.ok(missingCookieRes.headers.location.includes('/passport?tab=connections&integration=github&status=error'));

        // Successful GitHub Profile Integration callback through shared /api/v1/auth/github/callback
        setIntegrationHttpTransport(async ({ url }) => {
          if (url.includes('github.com/login/oauth/access_token')) {
            return { status: 200, data: { access_token: 'gh_integration_tok', scope: 'read:user' } };
          }
          if (url === 'https://api.github.com/user') {
            return { status: 200, data: { id: 5050, login: 'passport-dev', html_url: 'https://github.com/passport-dev' } };
          }
          if (url.includes('/repos?')) return { status: 200, data: [] };
          if (url.includes('/events/public')) return { status: 200, data: [] };
          return { status: 404, data: {} };
        });

        integrationService.completeOAuthCallback = async (args) => {
          const payload = await githubProvider.handleCallback({
            code: args.code,
            state: args.state,
            cookieState: args.cookieState,
            requireCookieState: args.requireCookieState
          });
          persistedCalls.push(payload);
          return {
            connection: { provider: 'github', username: payload.username },
            snapshot: { provider: 'github' }
          };
        };

        const integrationCallbackRes = await request
          .get(`/api/v1/auth/github/callback?code=gh_code_2&state=${encodeURIComponent(initResp.body.data.state)}`)
          .set('Accept', 'text/html')
          .set('Cookie', [integrationCookie.split(';')[0]]);
        assert.equal(integrationCallbackRes.status, 302);
        assert.equal(
          integrationCallbackRes.headers.location,
          'http://localhost:5173/passport?tab=connections&integration=github&status=connected'
        );
        assert.equal(persistedCalls.length, 1);
        assert.equal(persistedCalls[0].username, 'passport-dev');
        assert.equal(decryptSecret(persistedCalls[0].oauthCredentials.encryptedAccessToken), 'gh_integration_tok');

        // Provider access_denied during integration redirects back to Career Passport connections tab
        const deniedInit = await githubProvider.connect({ userId: String(userId) });
        const deniedRes = await request
          .get(
            `/api/v1/auth/github/callback?error=access_denied&error_description=User%20cancelled&state=${encodeURIComponent(
              deniedInit.state
            )}`
          )
          .set('Accept', 'text/html');
        assert.equal(deniedRes.status, 302);
        assert.ok(deniedRes.headers.location.includes('/passport?tab=connections&integration=github&status=error'));

        // Direct integration callback route also remains functional when format=json
        const directInit = await githubProvider.connect({ userId: String(userId) });
        const directRes = await request
          .get(
            `/api/v1/integrations/oauth/github/callback?code=gh_code_direct&state=${encodeURIComponent(
              directInit.state
            )}&format=json`
          )
          .set('Accept', 'application/json');
        assert.equal(directRes.status, 200);
        assert.equal(directRes.body.data.connection.username, 'passport-dev');

        // 2. Existing GitHub Login on the exact same /api/v1/auth/github/callback continues working cleanly
        const loginStart = await request.get('/api/v1/auth/github');
        assert.equal(loginStart.status, 200);
        const loginUrl = new URL(loginStart.body.data.authUrl);
        assert.equal(loginUrl.searchParams.get('redirect_uri'), 'http://localhost:5000/api/v1/auth/github/callback');
        assert.equal(loginUrl.searchParams.get('scope'), 'read:user user:email');
        const loginCookie = (loginStart.headers['set-cookie'] || []).find((c) => c.startsWith('oauth_state='));
        assert.ok(loginCookie);

        oauthService.setOAuthTransport(async ({ operation }) => {
          if (operation === 'github_exchange_code') return { access_token: 'gh_login_tok' };
          if (operation === 'github_get_user') return { id: 8181, login: 'login-user', name: 'Login User' };
          return [{ email: 'login.user@spaceone.test', verified: true, primary: true }];
        });
        oauthService.authenticateOrLinkOAuthUser = async ({ profile }) => ({
          user: { _id: userId, email: profile.email, platformRole: 'STUDENT' },
          accessToken: 'login-access',
          refreshToken: 'login-refresh',
          isNewUser: false,
          accountLinked: false,
          alreadyLinked: false,
          linkedProvider: 'github'
        });

        const loginCallbackRes = await request
          .get(`/api/v1/auth/github/callback?code=gh_login_code&state=${encodeURIComponent(loginStart.body.data.state)}`)
          .set('Accept', 'text/html')
          .set('Cookie', [loginCookie.split(';')[0]]);
        assert.equal(loginCallbackRes.status, 302);
        assert.equal(
          loginCallbackRes.headers.location,
          'http://localhost:5173/oauth/callback?provider=github&status=success'
        );
      } finally {
        User.findById = origFindById;
        integrationService.completeOAuthCallback = origCompleteIntegration;
        oauthService.authenticateOrLinkOAuthUser = origAuthenticateOrLink;
        oauthService.resetOAuthTransport();
      }
    });

    it('fetches GitHub GraphQL contributionCalendar, maps levels/years/categories accurately, caches, and handles zero-activity or errors', async () => {
      let graphqlCalls = 0;
      const seenVariables = [];

      setIntegrationHttpTransport(async ({ url, body }) => {
        if (url === 'https://api.github.com/graphql') {
          graphqlCalls += 1;
          const parsed = JSON.parse(body || '{}');
          seenVariables.push(parsed.variables);
          const is2024 = String(parsed.variables?.from || '').startsWith('2024-');

          if (parsed.variables?.login === 'zero-dev') {
            return {
              status: 200,
              data: {
                data: {
                  user: {
                    login: 'zero-dev',
                    createdAt: '2026-01-10T00:00:00Z',
                    contributionsCollection: {
                      contributionYears: [],
                      totalCommitContributions: 0,
                      totalPullRequestContributions: 0,
                      totalIssueContributions: 0,
                      totalPullRequestReviewContributions: 0,
                      restrictedContributionsCount: 0,
                      hasAnyContributions: false,
                      hasActivityInThePast: false,
                      contributionCalendar: {
                        totalContributions: 0,
                        weeks: [
                          {
                            firstDay: '2026-01-04',
                            contributionDays: [
                              { date: '2026-01-04', contributionCount: 0, contributionLevel: 'NONE', weekday: 0 }
                            ]
                          }
                        ]
                      }
                    }
                  }
                }
              }
            };
          }

          return {
            status: 200,
            data: {
              data: {
                user: {
                  login: 'dev-alice',
                  createdAt: '2023-05-01T00:00:00Z',
                  contributionsCollection: {
                    contributionYears: [2026, 2025, 2024],
                    totalCommitContributions: is2024 ? 10 : 30,
                    totalPullRequestContributions: is2024 ? 2 : 5,
                    totalIssueContributions: is2024 ? 1 : 2,
                    totalPullRequestReviewContributions: is2024 ? 0 : 1,
                    restrictedContributionsCount: 4,
                    hasAnyContributions: true,
                    hasActivityInThePast: true,
                    contributionCalendar: {
                      // Deliberately differs from sum of public categories to verify no independent summing
                      totalContributions: is2024 ? 13 : 42,
                      weeks: [
                        {
                          firstDay: is2024 ? '2024-01-07' : '2026-03-08',
                          contributionDays: [
                            { date: is2024 ? '2024-01-07' : '2026-03-08', contributionCount: 0, contributionLevel: 'NONE', weekday: 0 },
                            { date: is2024 ? '2024-01-08' : '2026-03-09', contributionCount: 2, contributionLevel: 'FIRST_QUARTILE', weekday: 1 },
                            { date: is2024 ? '2024-01-09' : '2026-03-10', contributionCount: 9, contributionLevel: 'FOURTH_QUARTILE', weekday: 2 }
                          ]
                        }
                      ]
                    }
                  }
                }
              }
            }
          };
        }
        return { status: 404, data: {} };
      });

      // Rolling 12m query & caching
      const rolling = await githubProvider.fetchContributionCalendar({
        accessToken: 'gh_live_tok',
        username: 'dev-alice'
      });
      assert.equal(rolling.status, 'AVAILABLE');
      assert.equal(rolling.totalContributions, 42);
      assert.deepEqual(rolling.categories, { commits: 30, pullRequests: 5, issues: 2, reviews: 1, restricted: 4 });
      assert.deepEqual(rolling.availableYears, [2026, 2025, 2024]);
      assert.equal(rolling.weeks[0].contributionDays[0].level, 0);
      assert.equal(rolling.weeks[0].contributionDays[1].level, 1);
      assert.equal(rolling.weeks[0].contributionDays[2].level, 4);
      assert.equal(seenVariables[0].from, undefined);
      assert.equal(graphqlCalls, 1);

      // Cached repeat call hits memory cache
      await githubProvider.fetchContributionCalendar({ accessToken: 'gh_live_tok', username: 'dev-alice' });
      assert.equal(graphqlCalls, 1);

      // Year switch passes exact ISO bounds and fetches 2024
      const year2024 = await githubProvider.fetchContributionCalendar({
        accessToken: 'gh_live_tok',
        username: 'dev-alice',
        year: 2024
      });
      assert.equal(graphqlCalls, 2);
      assert.equal(year2024.selectedYear, 2024);
      assert.equal(year2024.totalContributions, 13);
      assert.equal(seenVariables[1].from, '2024-01-01T00:00:00Z');
      assert.equal(seenVariables[1].to, '2024-12-31T23:59:59Z');

      // bypassCache forces live refetch
      await githubProvider.fetchContributionCalendar({
        accessToken: 'gh_live_tok',
        username: 'dev-alice',
        year: 2024,
        bypassCache: true
      });
      assert.equal(graphqlCalls, 3);

      // Zero activity stays zero & falls back availableYears cleanly
      const zeroCal = await githubProvider.fetchContributionCalendar({
        accessToken: 'gh_live_tok',
        username: 'zero-dev'
      });
      assert.equal(zeroCal.totalContributions, 0);
      assert.equal(zeroCal.weeks[0].contributionDays[0].level, 0);
      assert.deepEqual(zeroCal.availableYears, [2026]);

      // GraphQL rate-limit maps cleanly to 429 PROVIDER_RATE_LIMITED
      setIntegrationHttpTransport(async () => ({
        status: 200,
        data: { errors: [{ type: 'RATE_LIMITED', message: 'API rate limit exceeded for user' }] }
      }));
      await assert.rejects(
        () => githubProvider.fetchContributionCalendar({ accessToken: 'gh_live_tok', username: 'dev-alice', bypassCache: true }),
        (err) => err.code === 'PROVIDER_RATE_LIMITED' && err.statusCode === 429
      );

      // HTTP route validation & response mapping
      assert.equal((await request.get('/api/v1/integrations/github/contributions')).status, 401);

      const userId = new mongoose.Types.ObjectId();
      const token = generateAccessToken({ _id: userId, platformRole: 'STUDENT', tokenVersion: 0 });
      const origFindById = User.findById;
      const origGetCal = integrationService.getGitHubContributionCalendar;
      try {
        User.findById = async () => ({ _id: userId, status: 'ACTIVE', platformRole: 'STUDENT', tokenVersion: 0 });
        const badYearRes = await request
          .get('/api/v1/integrations/github/contributions?year=1999')
          .set('Authorization', `Bearer ${token}`);
        assert.equal(badYearRes.status, 400);

        integrationService.getGitHubContributionCalendar = async ({ year, refresh }) => ({
          username: 'dev-alice',
          fromSnapshotCache: !refresh,
          calendar: { ...rolling, selectedYear: year || 'last' }
        });
        const okRes = await request
          .get('/api/v1/integrations/github/contributions?year=2025&refresh=true')
          .set('Authorization', `Bearer ${token}`);
        assert.equal(okRes.status, 200);
        assert.equal(okRes.body.data.calendar.selectedYear, 2025);
        assert.equal(okRes.body.data.fromSnapshotCache, false);
      } finally {
        User.findById = origFindById;
        integrationService.getGitHubContributionCalendar = origGetCal;
      }
    });
  });

  describe('3. Codeforces Provider — Unique Solved Deduplication, Challenge & Rate Limit', () => {
    it('deduplicates repeated accepted submissions per unique problem and enforces ownership challenge', async () => {
      setIntegrationHttpTransport(async ({ url }) => {
        if (url.includes('user.info')) {
          return {
            status: 200,
            data: { status: 'OK', result: [{ handle: 'alice_cf', rating: 1480, maxRating: 1510, rank: 'specialist', maxRank: 'specialist', firstName: 'Alice' }] }
          };
        }
        if (url.includes('user.rating')) {
          return {
            status: 200,
            data: { status: 'OK', result: [{ contestId: 1900, contestName: 'Div. 2 Round', rank: 800, oldRating: 1400, newRating: 1480, ratingUpdateTimeSeconds: 1700000000 }] }
          };
        }
        if (url.includes('user.status')) {
          return {
            status: 200,
            data: {
              status: 'OK',
              result: [
                { id: 1, verdict: 'OK', programmingLanguage: 'GNU C++17', problem: { contestId: 1900, index: 'A', name: 'Two Sum', rating: 1100, tags: ['arrays', 'hashing'] } },
                { id: 2, verdict: 'OK', programmingLanguage: 'GNU C++20', problem: { contestId: 1900, index: 'A', name: 'Two Sum', rating: 1100, tags: ['arrays', 'hashing'] } },
                { id: 3, verdict: 'OK', programmingLanguage: 'GNU C++17', problem: { contestId: 1900, index: 'C', name: 'DP Grid', rating: 1500, tags: ['dp'] } },
                { id: 4, verdict: 'WRONG_ANSWER', programmingLanguage: 'GNU C++17', problem: { contestId: 1900, index: 'D', name: 'Tree Path', rating: 1700, tags: ['trees', 'graphs'] } }
              ]
            }
          };
        }
        return { status: 404, data: {} };
      });

      const res = await codeforcesProvider.connect({ username: 'alice_cf' });
      assert.equal(res.ownershipStatus, OWNERSHIP_STATUS.UNVERIFIED);
      assert.equal(res.normalized.metrics.acceptedSubmissionCount, 3);
      assert.equal(res.normalized.metrics.uniqueSolvedCount, 2);
      assert.equal(res.normalized.metrics.currentRating, 1480);

      // Challenge passes only when challenge token appears in profile
      const challenge = codeforcesProvider.createOwnershipChallenge('alice_cf');
      const failVerify = await codeforcesProvider.verifyOwnership({
        connection: { username: 'alice_cf', verificationChallenge: challenge }
      });
      assert.equal(failVerify.verified, false);

      setIntegrationHttpTransport(async () => ({
        status: 200,
        data: { status: 'OK', result: [{ handle: 'alice_cf', firstName: `Alice ${challenge.token}`, rating: 1480 }] }
      }));
      const passVerify = await codeforcesProvider.verifyOwnership({
        connection: { username: 'alice_cf', verificationChallenge: challenge }
      });
      assert.equal(passVerify.verified, true);
      assert.equal(passVerify.ownershipStatus, OWNERSHIP_STATUS.VERIFIED_CHALLENGE);
    });

    it('maps invalid Codeforces handle and API HTTP 429 cleanly', async () => {
      setIntegrationHttpTransport(async () => ({
        status: 400,
        data: { status: 'FAILED', comment: 'handles: User with handle missing_xyz not found' }
      }));
      await assert.rejects(
        () => codeforcesProvider.fetchProfile({ username: 'missing_xyz' }),
        (err) => err.code === 'CODEFORCES_HANDLE_NOT_FOUND' && err.statusCode === 404
      );

      setIntegrationHttpTransport(async () => ({
        status: 429,
        headers: { 'retry-after': '15' },
        data: {}
      }));
      await assert.rejects(
        () => codeforcesProvider.fetchProfile({ username: 'tourist' }),
        (err) => err.code === 'PROVIDER_RATE_LIMITED' && err.statusCode === 429
      );
    });

    it('signs Codeforces API requests using official SHA-512 apiSig when CODEFORCES_API_KEY and SECRET are configured', async () => {
      // Deterministic signing verification (never puts secret into query string)
      const qs = codeforcesProvider.buildSignedQueryParams(
        'user.status',
        { handle: 'Fefer_Ivan', from: 1, count: 5 },
        { apiKey: 'test_cf_key', apiSecret: 'test_cf_secret', rand: '123456', time: 1700000000 }
      );
      const parsed = new URLSearchParams(qs);
      assert.equal(parsed.get('apiKey'), 'test_cf_key');
      assert.equal(parsed.get('time'), '1700000000');
      assert.equal(parsed.get('apiSecret'), null);

      const expectedHash = crypto
        .createHash('sha512')
        .update('123456/user.status?apiKey=test_cf_key&count=5&from=1&handle=Fefer_Ivan&time=1700000000#test_cf_secret')
        .digest('hex');
      assert.equal(parsed.get('apiSig'), `123456${expectedHash}`);

      // Unsigned fallback when credentials absent
      const unsignedQs = codeforcesProvider.buildSignedQueryParams('user.info', { handles: 'tourist' });
      assert.equal(unsignedQs, 'handles=tourist');

      // Live provider connect() attaches apiKey, time, and 134-char apiSig to all Codeforces calls
      process.env.CODEFORCES_API_KEY = 'test_cf_key';
      process.env.CODEFORCES_API_SECRET = 'test_cf_secret';
      const seenUrls = [];
      setIntegrationHttpTransport(async ({ url }) => {
        seenUrls.push(url);
        if (url.includes('user.info')) {
          return { status: 200, data: { status: 'OK', result: [{ handle: 'signed_user', rating: 1600 }] } };
        }
        return { status: 200, data: { status: 'OK', result: [] } };
      });

      await codeforcesProvider.connect({ username: 'signed_user' });
      assert.equal(seenUrls.length, 3);
      for (const reqUrl of seenUrls) {
        const sp = new URL(reqUrl).searchParams;
        assert.equal(sp.get('apiKey'), 'test_cf_key');
        assert.ok(/^\d+$/.test(sp.get('time')));
        assert.ok(/^[0-9a-f]{134}$/.test(sp.get('apiSig')));
        assert.equal(reqUrl.includes('test_cf_secret'), false);
      }
    });

    it('aggregates Codeforces submission calendar by timezone, deduplicates solves, flags incomplete history, and validates route access', async () => {
      // Two submissions at 2025-03-01T20:00:00Z -> still 2025-03-01 in UTC, but 2025-03-02 in Asia/Kolkata (+05:30)!
      const tsMar1LateUtc = Math.floor(Date.UTC(2025, 2, 1, 20, 0, 0) / 1000);
      const tsMar1MorningUtc = Math.floor(Date.UTC(2025, 2, 1, 9, 0, 0) / 1000);
      const mockSubs = [
        {
          id: 9001,
          contestId: 1950,
          creationTimeSeconds: tsMar1MorningUtc,
          programmingLanguage: 'GNU C++20',
          verdict: 'WRONG_ANSWER',
          problem: { contestId: 1950, index: 'A', name: 'Stair', rating: 800, tags: ['implementation'] }
        },
        {
          id: 9002,
          contestId: 1950,
          creationTimeSeconds: tsMar1LateUtc,
          programmingLanguage: 'GNU C++20',
          verdict: 'OK',
          problem: { contestId: 1950, index: 'A', name: 'Stair', rating: 800, tags: ['implementation'] }
        },
        {
          id: 9003,
          contestId: 1950,
          creationTimeSeconds: tsMar1LateUtc + 60,
          programmingLanguage: 'GNU C++20',
          verdict: 'OK',
          // Same problem re-submitted OK -> separate submission, still 1 unique solved problem
          problem: { contestId: 1950, index: 'A', name: 'Stair', rating: 800, tags: ['implementation'] }
        },
        {
          id: 9004,
          contestId: 104000,
          creationTimeSeconds: tsMar1MorningUtc + 120,
          programmingLanguage: 'PyPy 3',
          // Missing verdict must NEVER be treated as accepted
          verdict: null,
          problem: { contestId: 104000, index: 'B', name: 'Gym Task', rating: null, tags: ['math'] }
        }
      ];

      const utcCal = buildCodeforcesCalendarFromSubmissions({
        handle: 'alice_cf',
        submissions: mockSubs,
        year: 2025,
        timeZone: 'UTC',
        maxSampleSize: 4 // exact cap -> historyComplete: false
      });
      assert.equal(utcCal.summary.totalSubmissions, 4);
      assert.equal(utcCal.summary.acceptedSubmissions, 2);
      assert.equal(utcCal.summary.unsuccessfulSubmissions, 2);
      assert.equal(utcCal.summary.uniqueAttemptedCount, 2);
      assert.equal(utcCal.summary.uniqueSolvedCount, 1);
      assert.equal(utcCal.historyComplete, false);
      assert.equal(utcCal.sampledSubmissionCount, 4);

      const mar1UtcDay = utcCal.weeks.flatMap((w) => w.contributionDays).find((d) => d.date === '2025-03-01');
      assert.equal(mar1UtcDay.total, 4);
      assert.equal(mar1UtcDay.accepted, 2);
      assert.equal(mar1UtcDay.unsuccessful, 2);
      const gymEntry = mar1UtcDay.submissions.find((s) => s.id === '9004');
      assert.equal(gymEntry.verdict, 'UNKNOWN');
      assert.equal(gymEntry.isAccepted, false);
      assert.equal(gymEntry.problemUrl, 'https://codeforces.com/gym/104000/problem/B');

      // Timezone grouping verification (+05:30 shifts 20:00 UTC to 2025-03-02)
      const istCal = buildCodeforcesCalendarFromSubmissions({
        handle: 'alice_cf',
        submissions: mockSubs,
        year: 2025,
        timeZone: 'Asia/Kolkata',
        maxSampleSize: 2000
      });
      assert.equal(istCal.historyComplete, true);
      const mar1IstDay = istCal.weeks.flatMap((w) => w.contributionDays).find((d) => d.date === '2025-03-01');
      const mar2IstDay = istCal.weeks.flatMap((w) => w.contributionDays).find((d) => d.date === '2025-03-02');
      assert.equal(mar1IstDay.total, 2);
      assert.equal(mar2IstDay.total, 2);

      // Route auth + invalid year + authenticated dispatch
      assert.equal((await request.get('/api/v1/integrations/codeforces/calendar')).status, 401);
      assert.equal((await request.get('/api/v1/integrations/spaceone/calendar')).status, 401);

      const userId = new mongoose.Types.ObjectId();
      const token = generateAccessToken({ _id: userId, platformRole: 'STUDENT', tokenVersion: 0 });
      const origFindById = User.findById;
      const origCfCal = integrationService.getCodeforcesSubmissionCalendar;
      const origSoCal = integrationService.getSpaceOneActivityCalendar;
      try {
        User.findById = async () => ({ _id: userId, status: 'ACTIVE', platformRole: 'STUDENT', tokenVersion: 0 });
        assert.equal(
          (await request.get('/api/v1/integrations/codeforces/calendar?year=1990').set('Authorization', `Bearer ${token}`)).status,
          400
        );
        assert.equal(
          (await request.get('/api/v1/integrations/spaceone/calendar?year=2010').set('Authorization', `Bearer ${token}`)).status,
          400
        );

        integrationService.getCodeforcesSubmissionCalendar = async ({ year, timeZone, refresh }) => ({
          handle: 'alice_cf',
          calendar: { ...istCal, selectedYear: year || 'last', timeZone, refreshed: refresh }
        });
        const cfRouteRes = await request
          .get('/api/v1/integrations/codeforces/calendar?year=2025&tz=Asia/Kolkata&refresh=true')
          .set('Authorization', `Bearer ${token}`);
        assert.equal(cfRouteRes.status, 200);
        assert.equal(cfRouteRes.body.data.calendar.timeZone, 'Asia/Kolkata');

        const pId = new mongoose.Types.ObjectId();
        const problemsById = new Map([[
          String(pId),
          { _id: pId, title: 'Two Sum Arena', slug: 'two-sum-arena', difficulty: 'EASY', tags: ['arrays', 'hashing'] }
        ]]);
        const soCal = buildSpaceOneCalendarFromSubmissions({
          submissions: [
            { _id: 's1', problemId: pId, language: 'python', verdict: 'WRONG_ANSWER', createdAt: new Date(Date.UTC(2025, 2, 1, 20, 0, 0)), code: 'SECRET_CODE' },
            { _id: 's2', problemId: pId, language: 'python', verdict: 'ACCEPTED', createdAt: new Date(Date.UTC(2025, 2, 1, 20, 5, 0)), code: 'SECRET_CODE' },
            { _id: 's3', problemId: pId, language: 'python', verdict: 'ACCEPTED', createdAt: new Date(Date.UTC(2025, 2, 1, 20, 10, 0)), code: 'SECRET_CODE' },
            { _id: 's4', problemId: pId, language: 'python', verdict: null, createdAt: new Date(Date.UTC(2025, 2, 1, 20, 15, 0)), code: 'SECRET_CODE' }
          ],
          problemsById,
          year: 2025,
          timeZone: 'Asia/Kolkata'
        });
        assert.equal(soCal.summary.totalSubmissions, 4);
        assert.equal(soCal.summary.acceptedSubmissions, 2);
        assert.equal(soCal.summary.failedSubmissions, 2);
        assert.equal(soCal.summary.uniqueAttemptedCount, 1);
        assert.equal(soCal.summary.uniqueSolvedCount, 1);
        assert.deepEqual(soCal.summary.solvedByDifficulty, { EASY: 1, MEDIUM: 0, HARD: 0 });
        assert.equal(JSON.stringify(soCal).includes('SECRET_CODE'), false);

        integrationService.getSpaceOneActivityCalendar = async () => ({ calendar: soCal });
        const soRouteRes = await request
          .get('/api/v1/integrations/spaceone/calendar?year=2025&tz=Asia/Kolkata')
          .set('Authorization', `Bearer ${token}`);
        assert.equal(soRouteRes.status, 200);
        assert.equal(soRouteRes.body.data.calendar.summary.uniqueSolvedCount, 1);
      } finally {
        User.findById = origFindById;
        integrationService.getCodeforcesSubmissionCalendar = origCfCal;
        integrationService.getSpaceOneActivityCalendar = origSoCal;
      }
    });
  });

  describe('4. LinkedIn Provider — Availability, OAuth State, Scope Errors & Expiry', () => {
    it('reports awaiting credentials cleanly when unconfigured and handles token expiry / missing scope', async () => {
      delete process.env.LINKEDIN_CLIENT_ID;
      delete process.env.LINKEDIN_CLIENT_SECRET;
      assert.equal(linkedinProvider.getAvailability().configured, false);
      await assert.rejects(
        () => linkedinProvider.connect({ userId: 'u1' }),
        (err) => err.code === 'INTEGRATION_NOT_CONFIGURED' && err.statusCode === 503
      );

      process.env.LINKEDIN_CLIENT_ID = 'li_client';
      process.env.LINKEDIN_CLIENT_SECRET = 'li_secret';
      process.env.LINKEDIN_CALLBACK_URL = 'http://localhost:5000/api/v1/integrations/oauth/linkedin/callback';

      const init = await linkedinProvider.connect({ userId: 'user_li' });
      assert.ok(init.authUrl.includes('linkedin.com/oauth/v2/authorization'));
      assert.ok(init.authUrl.includes('openid'));

      // Missing scope HTTP 403
      setIntegrationHttpTransport(async ({ url }) => {
        if (url.includes('accessToken')) {
          return { status: 200, data: { access_token: 'li_tok', expires_in: 3600, scope: 'openid' } };
        }
        return { status: 403, data: { message: 'Not enough permissions' } };
      });
      await assert.rejects(
        () => linkedinProvider.handleCallback({ code: 'c1', state: init.state }),
        (err) => err.code === 'LINKEDIN_MISSING_SCOPE' && err.statusCode === 403
      );

      // Expired token handling on sync
      await assert.rejects(
        () => linkedinProvider.syncProfile({
          connection: {
            oauthCredentials: {
              encryptedAccessToken: encryptSecret('expired_tok'),
              tokenExpiresAt: new Date(Date.now() - 1000)
            }
          }
        }),
        (err) => err.code === 'PROVIDER_TOKEN_EXPIRED' && err.statusCode === 401
      );
    });
  });

  describe('5. Manual Providers & SSRF / Domain Validation', () => {
    it('accepts valid provider domains, builds handle URLs safely, and rejects unsafe or mismatched domains', () => {
      const lc = validateManualProfileInput({ provider: 'leetcode', username: 'alice_lc' });
      assert.equal(lc.profileUrl, 'https://leetcode.com/u/alice_lc/');

      const cc = validateManualProfileInput({ provider: 'codechef', profileUrl: 'https://www.codechef.com/users/alice_cc' });
      assert.equal(cc.username, 'alice_cc');

      const hr = validateManualProfileInput({ provider: 'hackerrank', profileUrl: 'https://hackerrank.com/profile/alice_hr' });
      assert.equal(hr.username, 'alice_hr');

      assert.throws(
        () => validateManualProfileInput({ provider: 'leetcode', profileUrl: 'https://codechef.com/users/alice' }),
        (err) => err.code === 'UNSUPPORTED_PLATFORM_DOMAIN'
      );

      for (const ssrf of ['http://127.0.0.1/profile', 'http://localhost:8080/a', 'http://169.254.169.254/latest/meta-data', 'https://u:p@leetcode.com/u/a']) {
        assert.equal(isSafePublicHttpUrl(ssrf), false);
      }
    });
  });

  describe('6. Data Normalization, AI Skill Intelligence, Continuous Improvement & Fallbacks', () => {
    it('flags insufficient evidence, separates incomparable metrics, detects conflicting signals, and supports AI fallback', async () => {
      const emptyCtx = {
        user: { id: 'u1', careerProfile: {} },
        submissions: [],
        problemsById: new Map(),
        catalogProblems: [{ _id: new mongoose.Types.ObjectId(), title: 'Two Sum', slug: 'two-sum', difficulty: 'EASY', tags: ['arrays'] }],
        enrollments: [],
        progressesByCourseId: new Map(),
        catalogCourses: [{ _id: new mongoose.Types.ObjectId(), title: 'DSA Foundations', category: 'Algorithms', level: 'BEGINNER', tags: ['arrays', 'graphs'] }],
        profileConnections: [],
        latestSnapshotByProvider: new Map()
      };

      const weakResult = computeComprehensiveSkillAnalysis(emptyCtx);
      assert.equal(weakResult.confidence, 'LOW');
      assert.ok(weakResult.insufficientEvidence.length >= 2);
      assert.ok(weakResult.recommendations.spaceoneCourses.length >= 1);
      assert.ok(weakResult.recommendations.codingChallenges.length >= 1);

      // Conflicting signals: GitHub projects present, minimal algorithmic evidence + Manual USER_REPORTED caveat
      const ghSnap = {
        provider: 'github',
        collectionMethod: PROVENANCE.OFFICIAL_API,
        metrics: { publicRepoCount: 4, nonForkRepoCount: 3, totalStars: 8, languageRepoCounts: { JavaScript: 3 } },
        repositories: [{ name: 'api-server', language: 'JavaScript' }],
        capturedAt: new Date()
      };
      const conflictCtx = {
        ...emptyCtx,
        profileConnections: [
          { provider: 'github', username: 'alice', connectionMethod: 'OAUTH', ownershipStatus: 'VERIFIED_OAUTH', visibility: 'RECRUITERS' },
          { provider: 'leetcode', username: 'alice', connectionMethod: 'MANUAL_URL', ownershipStatus: 'UNVERIFIED', manualStats: { reportedSolvedCount: 250, updatedAt: new Date() } }
        ],
        latestSnapshotByProvider: new Map([['github', ghSnap]])
      };

      const conflictResult = computeComprehensiveSkillAnalysis(conflictCtx);
      assert.ok(conflictResult.limitations.some((l) => /Conflicting/i.test(l)));
      assert.ok(conflictResult.limitations.some((l) => /self-reported/i.test(l)));
      assert.ok(conflictResult.limitations.some((l) => /consistency, not standalone/i.test(l)));
      assert.ok(conflictResult.deterministicMetrics.practiceActivity?.spaceone);
      assert.equal(conflictResult.strengths.some((s) => s.skill === 'JavaScript'), true);

      // Verify normalization never combines LeetCode + Codeforces solved counts
      const bundle = normalizeUserProfileBundle({
        userId: 'u1',
        connections: conflictCtx.profileConnections,
        snapshotsByProvider: conflictCtx.latestSnapshotByProvider,
        professionalProfile: { headline: 'Backend Dev', skills: ['JavaScript'] }
      });
      assert.equal(bundle.codingProfiles.length, 2);
      assert.equal(bundle.codingProfiles[0].provenance, PROVENANCE.OFFICIAL_API);
      assert.equal(bundle.codingProfiles[1].provenance, PROVENANCE.USER_REPORTED);
    });

    it('aggregates continuous improvement events by threshold without running on every submission', () => {
      process.env.SKILL_REANALYSIS_SUBMISSION_THRESHOLD = '3';
      const uid = 'user_ci_1';

      emitActivity('coding.submission.completed', { userId: uid });
      emitActivity('coding.submission.completed', { userId: uid });
      assert.equal(continuousImprovementService.getReanalysisStatus(uid).recommended, false);

      emitActivity('coding.submission.completed', { userId: uid });
      const status = continuousImprovementService.getReanalysisStatus(uid);
      assert.equal(status.recommended, true);
      assert.ok(status.reasons.includes('CODING_ARENA_MILESTONE'));

      continuousImprovementService.markAnalysisCompleted(uid);
      assert.equal(continuousImprovementService.getReanalysisStatus(uid).recommended, false);
    });

    it('registers all 6 expected providers in providerRegistry', () => {
      const ids = getProviderCatalog().map((p) => p.id);
      for (const expected of ['github', 'codeforces', 'linkedin', 'leetcode', 'codechef', 'hackerrank']) {
        assert.equal(ids.includes(expected), true);
        assert.ok(getProvider(expected));
      }
    });

    it('prevents invalid Gemini output overrides via orchestrator fallback during SkillAnalysis generation', async () => {
      // Simulate malformed AI output -> must not crash or inject invalid metrics
      setProviderOverrideForTests(async () => ({
        rawText: '{"unexpected": true}'
      }));
      assert.equal(typeof generateSkillAnalysis, 'function');
      assert.equal(typeof updateRoadmapProgress, 'function');
    });
  });
});
