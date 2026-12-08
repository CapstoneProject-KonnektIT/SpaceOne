const express = require('express');
const { authenticate } = require('../../../middleware/authMiddleware');
const { validateObjectId } = require('../../../middleware/validateObjectId');
const {
  requireRole,
  requirePermission,
  requirePlatformRole,
  requireRecruitmentAccess
} = require('../../../middleware/rbacMiddleware');
const { PERMISSIONS } = require('../../rbac/permissions');
const { PLATFORM_ROLES, INSTITUTION_ROLES } = require('../../rbac/roles');
const { defaultAiRateLimiter } = require('../services/aiGateway');
const aiController = require('../controllers/aiController');

const router = express.Router();

// All AI endpoints require valid authentication & active account + per-user rate limit
router.use(authenticate, defaultAiRateLimiter);

router.get('/status', aiController.getAiStatus);

// Conversations & Feedback (Owner-only)
router.get('/conversations', aiController.listConversations);
router.get('/conversations/:conversationId', validateObjectId('conversationId'), aiController.getConversationDetail);
router.delete('/conversations/:conversationId', validateObjectId('conversationId'), aiController.deleteConversation);
router.post('/feedback', aiController.submitFeedback);

// Student AI — AI Career Coach & Study Assistant
router.get(
  '/career/insights',
  requirePermission(PERMISSIONS.AI_CAREER_COACH),
  aiController.getCareerInsights
);
router.get(
  '/career/readiness',
  requirePermission(PERMISSIONS.AI_CAREER_COACH),
  aiController.getCareerReadiness
);
router.get(
  '/career/recommendations',
  requirePermission(PERMISSIONS.AI_CAREER_COACH),
  aiController.getCourseRecommendations
);
router.post(
  '/career/recommendations',
  requirePermission(PERMISSIONS.AI_CAREER_COACH),
  aiController.postCourseRecommendations
);
router.get(
  '/career/roadmaps',
  requirePermission(PERMISSIONS.AI_CAREER_COACH),
  aiController.listRoadmaps
);
router.post(
  '/career/roadmap',
  requirePermission(PERMISSIONS.AI_CAREER_COACH),
  aiController.createRoadmap
);
router.post(
  '/career/roadmaps',
  requirePermission(PERMISSIONS.AI_CAREER_COACH),
  aiController.createRoadmap
);
router.post(
  '/career/roadmaps/:roadmapId/regenerate',
  requirePermission(PERMISSIONS.AI_CAREER_COACH),
  aiController.regenerateRoadmap
);
router.patch(
  '/career/roadmaps/:roadmapId/progress',
  requirePermission(PERMISSIONS.AI_CAREER_COACH),
  aiController.updateRoadmapMilestone
);
router.patch(
  '/career/roadmaps/:roadmapId/milestones/:milestoneId',
  requirePermission(PERMISSIONS.AI_CAREER_COACH),
  aiController.updateRoadmapMilestone
);
router.delete(
  '/career/roadmaps/:roadmapId',
  requirePermission(PERMISSIONS.AI_CAREER_COACH),
  aiController.deleteRoadmap
);
router.post(
  '/study/assist',
  requirePermission(PERMISSIONS.AI_STUDY_ASSISTANT),
  aiController.postStudyAssist
);

// Coding Arena AI Assistant
router.post(
  '/coding/hint',
  requirePermission([PERMISSIONS.AI_CODING_ASSISTANT, PERMISSIONS.CODING_READ], { requireAll: true }),
  aiController.postCodingHint
);
router.post(
  '/coding/explain-error',
  requirePermission([PERMISSIONS.AI_CODING_ASSISTANT, PERMISSIONS.CODING_READ], { requireAll: true }),
  aiController.postCodingExplainError
);
router.post(
  '/coding/review',
  requirePermission([PERMISSIONS.AI_CODING_ASSISTANT, PERMISSIONS.CODING_READ], { requireAll: true }),
  aiController.postCodingReview
);
router.post(
  '/coding/improve',
  requirePermission([PERMISSIONS.AI_CODING_ASSISTANT, PERMISSIONS.CODING_READ], { requireAll: true }),
  aiController.postCodingImprove
);

// Recruiter AI Intelligence (strict verified org / scoped institution / platform permissions)
router.post(
  '/recruiter/search',
  requireRecruitmentAccess({
    requireVerifiedRecruiterOrg: true,
    permissions: [PERMISSIONS.AI_RECRUITER_INTELLIGENCE, PERMISSIONS.RECRUITER_AI_SEARCH]
  }),
  aiController.postRecruiterSearch
);
router.post(
  '/recruiter/match',
  requireRecruitmentAccess({
    requireVerifiedRecruiterOrg: true,
    permissions: [PERMISSIONS.AI_RECRUITER_INTELLIGENCE, PERMISSIONS.RECRUITER_OPPORTUNITIES_READ, PERMISSIONS.RECRUITMENT_VIEW]
  }),
  aiController.postRecruiterMatch
);
router.post(
  '/recruiter/compare',
  requireRecruitmentAccess({
    requireVerifiedRecruiterOrg: true,
    permissions: [PERMISSIONS.AI_RECRUITER_INTELLIGENCE, PERMISSIONS.RECRUITER_CANDIDATES_VIEW, PERMISSIONS.CAREER_VIEW_TALENT_POOL]
  }),
  aiController.postRecruiterCompare
);

// Teacher AI Academic Assistant (course & tenant isolation enforced inside teacherAiService + contextService)
router.post(
  '/teacher/generate-assessment',
  requireRole([PLATFORM_ROLES.PLATFORM_ADMIN, INSTITUTION_ROLES.INSTITUTION_TEACHER, INSTITUTION_ROLES.INSTITUTION_ADMIN]),
  aiController.postTeacherGenerateAssessment
);
router.get(
  '/teacher/performance',
  requireRole([PLATFORM_ROLES.PLATFORM_ADMIN, INSTITUTION_ROLES.INSTITUTION_TEACHER, INSTITUTION_ROLES.INSTITUTION_ADMIN]),
  aiController.getTeacherPerformance
);
router.post(
  '/teacher/assignment-feedback',
  requireRole([PLATFORM_ROLES.PLATFORM_ADMIN, INSTITUTION_ROLES.INSTITUTION_TEACHER, INSTITUTION_ROLES.INSTITUTION_ADMIN]),
  aiController.postTeacherAssignmentFeedback
);
router.post(
  '/teacher/course-assistant',
  requireRole([PLATFORM_ROLES.PLATFORM_ADMIN, INSTITUTION_ROLES.INSTITUTION_TEACHER, INSTITUTION_ROLES.INSTITUTION_ADMIN]),
  aiController.postTeacherCourseAssistant
);

// Institution AI Insights (tenant membership strictly verified inside contextService.loadInstitutionCohortContext)
router.get(
  '/institution/insights',
  requireRole([PLATFORM_ROLES.PLATFORM_ADMIN, INSTITUTION_ROLES.INSTITUTION_ADMIN]),
  aiController.getInstitutionInsights
);
router.post(
  '/institution/reports',
  requireRole([PLATFORM_ROLES.PLATFORM_ADMIN, INSTITUTION_ROLES.INSTITUTION_ADMIN]),
  aiController.postInstitutionReport
);

// Community & Hackathon AI
router.post(
  '/community/hackathon-assistant',
  requirePermission(PERMISSIONS.AI_COMMUNITY_ASSISTANT),
  aiController.postCommunityHackathonAssistant
);
router.post(
  '/community/moderation-triage',
  requireRole([
    PLATFORM_ROLES.PLATFORM_SUPPORT,
    PLATFORM_ROLES.PLATFORM_ADMIN,
    INSTITUTION_ROLES.INSTITUTION_MODERATOR,
    INSTITUTION_ROLES.INSTITUTION_ADMIN
  ]),
  aiController.postCommunityModerationTriage
);

// Platform Admin Usage Telemetry & Insights
router.get(
  '/usage',
  requirePlatformRole(PLATFORM_ROLES.PLATFORM_SUPPORT),
  requirePermission(PERMISSIONS.AI_USAGE_READ),
  aiController.getAdminAiUsage
);
router.get(
  '/admin/insights',
  requirePlatformRole(PLATFORM_ROLES.PLATFORM_SUPPORT),
  requirePermission(PERMISSIONS.AI_ADMIN_INSIGHTS),
  aiController.getAdminAiInsights
);

module.exports = router;
