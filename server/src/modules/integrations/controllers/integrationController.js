/**
 * Integration & Skill Intelligence Controller (Strict Provider-Agnostic HTTP Layer)
 *
 * Delegates all external API calls, OAuth exchanges, normalization, and AI analysis
 * to centralized services. Never contains provider-specific HTTP calls directly.
 */

const integrationService = require('../services/integrationService');
const professionalProfileService = require('../services/professionalProfileService');
const skillIntelligenceService = require('../services/skillIntelligenceService');
const continuousImprovementService = require('../services/continuousImprovementService');
const {
  validateProviderParam,
  validateVisibilityBody,
  validateCodeforcesConnectBody,
  validateSelectedReposBody,
  validateCalendarQuery,
  validateGitHubContributionsQuery
} = require('../validators/integrationValidators');
const { setOAuthStateCookie, clearOAuthStateCookie } = require('../../../utils/tokenUtils');

const getClientIp = (req) =>
  req.headers['x-forwarded-for']?.split(',')[0]?.trim() || req.ip || req.socket?.remoteAddress || '';

const resolveFrontendRedirectBase = () => {
  const raw = [process.env.FRONTEND_URL, process.env.CLIENT_URL]
    .filter(Boolean)
    .flatMap((v) => String(v).split(','))
    .map((s) => s.trim().replace(/\/+$/, ''))
    .find(Boolean);
  return raw || (process.env.NODE_ENV === 'production' ? '' : 'http://localhost:5173');
};

const listProvidersCatalog = async (req, res, next) => {
  try {
    const providers = await integrationService.listProvidersWithUserState(req.user._id);
    res.status(200).json({ success: true, data: { providers } });
  } catch (err) {
    next(err);
  }
};

const listConnections = async (req, res, next) => {
  try {
    const [connections, normalized] = await Promise.all([
      integrationService.listUserConnections(req.user._id),
      integrationService.getNormalizedProfile(req.user._id)
    ]);
    res.status(200).json({
      success: true,
      data: { connections, normalized }
    });
  } catch (err) {
    next(err);
  }
};

const initiateOAuth = async (req, res, next) => {
  try {
    const providerId = validateProviderParam(req.params.provider);
    const data = await integrationService.initiateOAuthConnection({
      providerId,
      userId: req.user._id
    });
    if (data?.state) {
      setOAuthStateCookie(res, data.state);
    }
    res.status(200).json({ success: true, data });
  } catch (err) {
    next(err);
  }
};

const handleOAuthCallbackForProvider = async (req, res, rawProviderId) => {
  const providerId = String(rawProviderId || req.params?.provider || '').trim().toLowerCase();
  const frontendBase = resolveFrontendRedirectBase();
  const redirectOnSuccess = `${frontendBase}/passport?tab=connections&integration=${encodeURIComponent(providerId)}&status=connected`;
  const cookieState = req.cookies?.oauth_state || null;

  clearOAuthStateCookie(res);

  const wantsJson =
    String(req.query.format || '').toLowerCase() === 'json' ||
    String(req.headers.accept || '').includes('application/json');
  const isBrowserRedirect =
    req.method === 'GET' &&
    !wantsJson &&
    (req.query?.format === 'redirect' ||
      Boolean(req.headers.accept && req.headers.accept.includes('text/html')));

  try {
    const normalizedProvider = validateProviderParam(providerId);

    if (req.query.error) {
      const msg = String(req.query.error_description || req.query.error || 'OAuth authorization cancelled');
      if (wantsJson || !frontendBase) {
        return res.status(400).json({ success: false, code: 'OAUTH_PROVIDER_ERROR', message: msg });
      }
      return res.redirect(
        `${frontendBase}/passport?tab=connections&integration=${encodeURIComponent(normalizedProvider)}&status=error&message=${encodeURIComponent(msg)}`
      );
    }

    const result = await integrationService.completeOAuthCallback({
      providerId: normalizedProvider,
      code: req.query.code,
      state: req.query.state,
      cookieState,
      requireCookieState: isBrowserRedirect,
      ipAddress: getClientIp(req)
    });

    if (wantsJson || !frontendBase) {
      return res.status(200).json({ success: true, data: result });
    }
    return res.redirect(redirectOnSuccess);
  } catch (err) {
    const msg = err.message || 'OAuth callback failed';
    if (wantsJson || !frontendBase) {
      return res.status(err.statusCode || 400).json({
        success: false,
        code: err.code || 'OAUTH_CALLBACK_FAILED',
        message: msg
      });
    }
    return res.redirect(
      `${frontendBase}/passport?tab=connections&integration=${encodeURIComponent(providerId)}&status=error&message=${encodeURIComponent(msg)}`
    );
  }
};

const handleOAuthCallback = async (req, res) =>
  handleOAuthCallbackForProvider(req, res, req.params.provider);

const connectCodeforces = async (req, res, next) => {
  try {
    const username = validateCodeforcesConnectBody(req.body);
    const data = await integrationService.connectCodeforces({
      userId: req.user._id,
      username,
      ipAddress: getClientIp(req)
    });
    res.status(200).json({ success: true, data });
  } catch (err) {
    next(err);
  }
};

const startCodeforcesChallenge = async (req, res, next) => {
  try {
    const data = await integrationService.startCodeforcesChallenge({ userId: req.user._id });
    res.status(200).json({ success: true, data });
  } catch (err) {
    next(err);
  }
};

const verifyCodeforcesOwnership = async (req, res, next) => {
  try {
    const data = await integrationService.verifyCodeforcesOwnership({
      userId: req.user._id,
      ipAddress: getClientIp(req)
    });
    res.status(200).json({ success: true, data });
  } catch (err) {
    next(err);
  }
};

const upsertManualProfile = async (req, res, next) => {
  try {
    const providerId = validateProviderParam(req.params.provider);
    const data = await integrationService.upsertManualConnection({
      userId: req.user._id,
      providerId,
      username: req.body?.username || '',
      profileUrl: req.body?.profileUrl || '',
      visibility: req.body?.visibility || null,
      manualStats: req.body?.manualStats || null
    });
    res.status(200).json({ success: true, data });
  } catch (err) {
    next(err);
  }
};

const updateGitHubRepositories = async (req, res, next) => {
  try {
    const repoIds = validateSelectedReposBody(req.body);
    const connection = await integrationService.updateSelectedGitHubRepos({
      userId: req.user._id,
      repoIds
    });
    res.status(200).json({ success: true, data: { connection } });
  } catch (err) {
    next(err);
  }
};

const getGitHubContributions = async (req, res, next) => {
  try {
    const { year, refresh } = validateGitHubContributionsQuery(req.query);
    const data = await integrationService.getGitHubContributionCalendar({
      userId: req.user._id,
      year,
      refresh,
      ipAddress: getClientIp(req)
    });
    res.status(200).json({ success: true, data });
  } catch (err) {
    next(err);
  }
};

const getCodeforcesCalendar = async (req, res, next) => {
  try {
    const { year, refresh, timeZone } = validateCalendarQuery(req.query, { minYear: 2008 });
    const data = await integrationService.getCodeforcesSubmissionCalendar({
      userId: req.user._id,
      year,
      timeZone,
      refresh,
      ipAddress: getClientIp(req)
    });
    res.status(200).json({ success: true, data });
  } catch (err) {
    next(err);
  }
};

const getSpaceOneCalendar = async (req, res, next) => {
  try {
    const { year, timeZone } = validateCalendarQuery(req.query, { minYear: 2020 });
    const data = await integrationService.getSpaceOneActivityCalendar({
      userId: req.user._id,
      userRole: req.user.platformRole,
      year,
      timeZone
    });
    res.status(200).json({ success: true, data });
  } catch (err) {
    next(err);
  }
};

const updateVisibility = async (req, res, next) => {
  try {
    const providerId = validateProviderParam(req.params.provider);
    const visibility = validateVisibilityBody(req.body);
    const connection = await integrationService.updateConnectionVisibility({
      userId: req.user._id,
      providerId,
      visibility,
      ipAddress: getClientIp(req)
    });
    res.status(200).json({ success: true, data: { connection } });
  } catch (err) {
    next(err);
  }
};

const syncProvider = async (req, res, next) => {
  try {
    const providerId = validateProviderParam(req.params.provider);
    const data = await integrationService.syncConnection({
      userId: req.user._id,
      providerId,
      ipAddress: getClientIp(req)
    });
    res.status(200).json({ success: true, data });
  } catch (err) {
    next(err);
  }
};

const disconnectProvider = async (req, res, next) => {
  try {
    const providerId = validateProviderParam(req.params.provider);
    const data = await integrationService.disconnectProvider({
      userId: req.user._id,
      providerId,
      ipAddress: getClientIp(req)
    });
    res.status(200).json({ success: true, data });
  } catch (err) {
    next(err);
  }
};

const getNormalizedProfile = async (req, res, next) => {
  try {
    const normalized = await integrationService.getNormalizedProfile(req.user._id);
    res.status(200).json({ success: true, data: { normalized } });
  } catch (err) {
    next(err);
  }
};

const getProfessionalProfile = async (req, res, next) => {
  try {
    const profile = await professionalProfileService.getProfessionalProfile(req.user._id);
    res.status(200).json({ success: true, data: { profile } });
  } catch (err) {
    next(err);
  }
};

const updateProfessionalProfile = async (req, res, next) => {
  try {
    const profile = await professionalProfileService.updateProfessionalProfile({
      userId: req.user._id,
      payload: req.body || {}
    });
    res.status(200).json({ success: true, data: { profile } });
  } catch (err) {
    next(err);
  }
};

const generateSkillAnalysis = async (req, res, next) => {
  try {
    const data = await skillIntelligenceService.generateSkillAnalysis({
      req,
      userId: req.user._id,
      triggerReason: req.body?.triggerReason || 'MANUAL_REQUEST'
    });
    res.status(200).json({
      success: true,
      data: {
        ...data,
        reanalysisStatus: continuousImprovementService.getReanalysisStatus(req.user._id)
      }
    });
  } catch (err) {
    next(err);
  }
};

const getLatestSkillAnalysis = async (req, res, next) => {
  try {
    const analysis = await skillIntelligenceService.getLatestSkillAnalysis(req.user._id);
    res.status(200).json({
      success: true,
      data: {
        analysis,
        reanalysisStatus: continuousImprovementService.getReanalysisStatus(req.user._id)
      }
    });
  } catch (err) {
    next(err);
  }
};

const getSkillAnalysisHistory = async (req, res, next) => {
  try {
    const data = await skillIntelligenceService.getSkillAnalysisHistory(req.user._id, {
      page: req.query.page,
      limit: req.query.limit
    });
    res.status(200).json({ success: true, data });
  } catch (err) {
    next(err);
  }
};

const listPersonalizedRoadmaps = async (req, res, next) => {
  try {
    const roadmaps = await skillIntelligenceService.listPersonalizedRoadmaps(req.user._id);
    res.status(200).json({ success: true, data: { roadmaps } });
  } catch (err) {
    next(err);
  }
};

const createPersonalizedRoadmap = async (req, res, next) => {
  try {
    const data = await skillIntelligenceService.generatePersonalizedRoadmap({
      req,
      userId: req.user._id,
      objective: req.body?.objective || '',
      regenerateId: req.body?.regenerateId || null
    });
    res.status(201).json({ success: true, data });
  } catch (err) {
    next(err);
  }
};

const updateRoadmapProgress = async (req, res, next) => {
  try {
    const roadmap = await skillIntelligenceService.updateRoadmapProgress({
      userId: req.user._id,
      roadmapId: req.params.roadmapId,
      taskId: req.body?.taskId || null,
      phaseId: req.body?.phaseId || null,
      completed: Boolean(req.body?.completed)
    });
    res.status(200).json({ success: true, data: { roadmap } });
  } catch (err) {
    next(err);
  }
};

module.exports = {
  listProvidersCatalog,
  listConnections,
  initiateOAuth,
  handleOAuthCallback,
  handleOAuthCallbackForProvider,
  connectCodeforces,
  startCodeforcesChallenge,
  verifyCodeforcesOwnership,
  upsertManualProfile,
  updateGitHubRepositories,
  getGitHubContributions,
  getCodeforcesCalendar,
  getSpaceOneCalendar,
  updateVisibility,
  syncProvider,
  disconnectProvider,
  getNormalizedProfile,
  getProfessionalProfile,
  updateProfessionalProfile,
  generateSkillAnalysis,
  getLatestSkillAnalysis,
  getSkillAnalysisHistory,
  listPersonalizedRoadmaps,
  createPersonalizedRoadmap,
  updateRoadmapProgress
};
