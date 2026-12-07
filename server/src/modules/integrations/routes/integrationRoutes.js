const express = require('express');
const rateLimit = require('express-rate-limit');
const { authenticate } = require('../../../middleware/authMiddleware');
const { requirePermission } = require('../../../middleware/rbacMiddleware');
const { PERMISSIONS } = require('../../rbac/permissions');
const controller = require('../controllers/integrationController');

const router = express.Router();

const integrationLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 40,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => (req.user?._id ? `int_${req.user._id}` : 'int_anon'),
  skip: () => process.env.NODE_ENV === 'test',
  handler: (req, res) => {
    res.status(429).json({
      success: false,
      code: 'INTEGRATION_RATE_LIMITED',
      message: 'Too many integration requests. Please pause briefly and try again.'
    });
  }
});

// Browser OAuth redirect callbacks validate signed single-use JWT state containing userId
router.get('/oauth/:provider/callback', controller.handleOAuthCallback);

// All remaining integration & skill intelligence endpoints require active authentication
router.use(authenticate, integrationLimiter);

router.get('/providers', controller.listProvidersCatalog);
router.get('/connections', controller.listConnections);
router.get('/normalized-profile', controller.getNormalizedProfile);

// OAuth initiation & provider-specific actions
router.post('/oauth/:provider/initiate', controller.initiateOAuth);
router.post('/codeforces/connect', controller.connectCodeforces);
router.post('/codeforces/challenge', controller.startCodeforcesChallenge);
router.post('/codeforces/verify', controller.verifyCodeforcesOwnership);
router.put('/github/repositories', controller.updateGitHubRepositories);
router.get('/github/contributions', controller.getGitHubContributions);
router.get('/codeforces/calendar', controller.getCodeforcesCalendar);
router.get('/spaceone/calendar', controller.getSpaceOneCalendar);

// Manual provider links (LeetCode, CodeChef, HackerRank)
router.put('/manual/:provider', controller.upsertManualProfile);

// Lifecycle controls
router.patch('/:provider/visibility', controller.updateVisibility);
router.post('/:provider/sync', controller.syncProvider);
router.delete('/:provider', controller.disconnectProvider);

// Professional Profile (Career Passport USER_PROVIDED + LinkedIn OAuth basics)
router.get('/professional-profile', controller.getProfessionalProfile);
router.put('/professional-profile', controller.updateProfessionalProfile);

// AI Skill Intelligence & Personalized Roadmaps (centralized AI gateway + permission checks)
router.get(
  '/skill-intelligence/latest',
  requirePermission(PERMISSIONS.AI_CAREER_COACH),
  controller.getLatestSkillAnalysis
);
router.get(
  '/skill-intelligence/history',
  requirePermission(PERMISSIONS.AI_CAREER_COACH),
  controller.getSkillAnalysisHistory
);
router.post(
  '/skill-intelligence/analyze',
  requirePermission(PERMISSIONS.AI_CAREER_COACH),
  controller.generateSkillAnalysis
);

router.get(
  '/roadmaps',
  requirePermission(PERMISSIONS.AI_CAREER_COACH),
  controller.listPersonalizedRoadmaps
);
router.post(
  '/roadmaps/generate',
  requirePermission(PERMISSIONS.AI_CAREER_COACH),
  controller.createPersonalizedRoadmap
);
router.patch(
  '/roadmaps/:roadmapId/progress',
  requirePermission(PERMISSIONS.AI_CAREER_COACH),
  controller.updateRoadmapProgress
);

module.exports = router;
