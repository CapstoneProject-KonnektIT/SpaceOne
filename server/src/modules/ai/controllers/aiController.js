/**
 * Centralized AI HTTP Controller
 */

const mongoose = require('mongoose');
const { AIConversation, AIMessage, AIFeedback, AI_FEATURES } = require('../models');
const { getAiProviderStatus } = require('../providers/geminiProvider');
const { getEffectiveAiFlags, getUserAiCapabilities, resolveRoleCategory, createHttpError } = require('../services/aiPermissionService');
const { getDailyQuotaLimit, getUserDailyUsageCount, getUsageSummary } = require('../services/aiUsageService');
const { runThroughGateway } = require('../services/aiGateway');
const studentAiService = require('../services/studentAiService');
const codingAiService = require('../services/codingAiService');
const recruiterAiService = require('../services/recruiterAiService');
const teacherAiService = require('../services/teacherAiService');
const institutionPlatformAiService = require('../services/institutionPlatformAiService');
const { sanitizeText } = require('../services/responseValidator');
const { validateOptionalObjectId } = require('../validators/aiValidators');

const getClientIp = (req) =>
  req.headers['x-forwarded-for']?.split(',')[0]?.trim() || req.ip || req.socket?.remoteAddress || '';

const getAiStatus = async (req, res, next) => {
  try {
    const [{ masterEnabled, envEnabled, platformEnabled, settings }, capabilities, roleCategory, usedToday] =
      await Promise.all([
        getEffectiveAiFlags(),
        getUserAiCapabilities(req),
        resolveRoleCategory(req.user, {
          institutionId: req.institution?.id || req.headers['x-institution-id'] || null,
          recruiterOrganizationId: req.headers['x-recruiter-org-id'] || null
        }),
        getUserDailyUsageCount(req.user._id)
      ]);
    const dailyLimit = getDailyQuotaLimit(settings, roleCategory);

    res.status(200).json({
      success: true,
      data: {
        enabled: masterEnabled,
        envEnabled,
        platformEnabled,
        provider: getAiProviderStatus(),
        capabilities,
        quota: {
          roleCategory,
          usedToday,
          dailyLimit,
          remainingToday: Math.max(0, dailyLimit - usedToday)
        }
      }
    });
  } catch (err) {
    next(err);
  }
};

// --- Student Career Coach & Study Assistant ---
const getCareerInsights = async (req, res, next) => {
  try {
    const data = await runThroughGateway({
      req,
      feature: 'CAREER_INSIGHTS',
      handler: ({ trackProviderResult }) =>
        studentAiService.getCareerInsights({ userId: req.user._id, trackProviderResult })
    });
    res.status(200).json({ success: true, data });
  } catch (err) {
    next(err);
  }
};

const getCareerReadiness = async (req, res, next) => {
  try {
    const data = await runThroughGateway({
      req,
      feature: 'CAREER_READINESS',
      handler: ({ trackProviderResult }) =>
        studentAiService.getCareerReadiness({ userId: req.user._id, trackProviderResult })
    });
    res.status(200).json({ success: true, data });
  } catch (err) {
    next(err);
  }
};

const getCourseRecommendations = async (req, res, next) => {
  try {
    if (String(req.query.savedOnly || '').toLowerCase() === 'true') {
      const saved = await studentAiService.getSavedCourseRecommendations({ userId: req.user._id });
      return res.status(200).json({ success: true, data: { saved } });
    }
    const data = await runThroughGateway({
      req,
      feature: 'COURSE_RECOMMENDATIONS',
      handler: ({ trackProviderResult }) =>
        studentAiService.generateCourseRecommendations({
          userId: req.user._id,
          goal: req.query.goal || '',
          limit: req.query.limit || 6,
          trackProviderResult
        })
    });
    return res.status(200).json({ success: true, data });
  } catch (err) {
    return next(err);
  }
};

const postCourseRecommendations = async (req, res, next) => {
  try {
    const data = await runThroughGateway({
      req,
      feature: 'COURSE_RECOMMENDATIONS',
      handler: ({ trackProviderResult }) =>
        studentAiService.generateCourseRecommendations({
          userId: req.user._id,
          goal: req.body?.goal || '',
          limit: req.body?.limit || 6,
          trackProviderResult
        })
    });
    return res.status(200).json({ success: true, data });
  } catch (err) {
    return next(err);
  }
};

const listRoadmaps = async (req, res, next) => {
  try {
    const roadmaps = await studentAiService.listMyRoadmaps({ userId: req.user._id });
    res.status(200).json({ success: true, data: { roadmaps } });
  } catch (err) {
    next(err);
  }
};

const createRoadmap = async (req, res, next) => {
  try {
    const data = await runThroughGateway({
      req,
      feature: 'LEARNING_ROADMAP',
      handler: ({ trackProviderResult }) =>
        studentAiService.createRoadmap({
          userId: req.user._id,
          topic: req.body?.topic || req.body?.goal || '',
          goal: req.body?.goal || req.body?.topic || '',
          proficiency: req.body?.proficiency || 'BEGINNER',
          objective: req.body?.objective || '',
          studyTimePerWeek: req.body?.studyTimePerWeek || '',
          durationWeeks: req.body?.durationWeeks || 6,
          trackProviderResult
        })
    });
    res.status(201).json({ success: true, data });
  } catch (err) {
    next(err);
  }
};

const regenerateRoadmap = async (req, res, next) => {
  try {
    const data = await runThroughGateway({
      req,
      feature: 'LEARNING_ROADMAP',
      handler: ({ trackProviderResult }) =>
        studentAiService.regenerateRoadmap({
          userId: req.user._id,
          roadmapId: req.params.roadmapId,
          proficiency: req.body?.proficiency,
          objective: req.body?.objective,
          studyTimePerWeek: req.body?.studyTimePerWeek,
          durationWeeks: req.body?.durationWeeks,
          trackProviderResult
        })
    });
    res.status(200).json({ success: true, data });
  } catch (err) {
    next(err);
  }
};

const updateRoadmapMilestone = async (req, res, next) => {
  try {
    const roadmap = await studentAiService.updateRoadmapMilestone({
      userId: req.user._id,
      roadmapId: req.params.roadmapId,
      milestoneId: req.params.milestoneId || req.body?.milestoneId,
      completed: Boolean(req.body?.completed)
    });
    res.status(200).json({ success: true, data: { roadmap } });
  } catch (err) {
    next(err);
  }
};

const deleteRoadmap = async (req, res, next) => {
  try {
    const roadmap = await studentAiService.archiveRoadmap({
      userId: req.user._id,
      roadmapId: req.params.roadmapId
    });
    res.status(200).json({ success: true, data: { roadmap } });
  } catch (err) {
    next(err);
  }
};

const postStudyAssist = async (req, res, next) => {
  try {
    const data = await runThroughGateway({
      req,
      feature: 'STUDY_ASSISTANT',
      handler: ({ settings, trackProviderResult }) =>
        studentAiService.runStudyAssistant({
          user: req.user,
          question: req.body?.question || '',
          mode: req.body?.mode || 'explain',
          courseId: validateOptionalObjectId(req.body?.courseId, 'courseId'),
          lessonId: validateOptionalObjectId(req.body?.lessonId, 'lessonId'),
          conversationId: validateOptionalObjectId(req.body?.conversationId, 'conversationId'),
          retentionDays: settings?.aiSettings?.conversationRetentionDays || 90,
          trackProviderResult
        })
    });
    res.status(200).json({ success: true, data });
  } catch (err) {
    next(err);
  }
};

// --- Coding Arena AI Assistant ---
const postCodingHint = async (req, res, next) => {
  try {
    const data = await runThroughGateway({
      req,
      feature: 'CODING_HINT',
      handler: ({ trackProviderResult }) =>
        codingAiService.requestProgressiveHint({
          userId: req.user._id,
          problemIdOrSlug: req.body?.problemId || req.body?.problemSlug,
          language: req.body?.language || 'python',
          code: req.body?.code || '',
          level: req.body?.level || 1,
          trackProviderResult
        })
    });
    res.status(200).json({ success: true, data });
  } catch (err) {
    next(err);
  }
};

const postCodingExplainError = async (req, res, next) => {
  try {
    const data = await runThroughGateway({
      req,
      feature: 'CODING_EXPLAIN_ERROR',
      handler: ({ trackProviderResult }) =>
        codingAiService.explainCodingError({
          userId: req.user._id,
          problemIdOrSlug: req.body?.problemId || req.body?.problemSlug,
          language: req.body?.language || 'python',
          code: req.body?.code || '',
          compilerOutput: req.body?.compilerOutput || '',
          errorType: req.body?.errorType || 'RUNTIME_OR_COMPILE',
          trackProviderResult
        })
    });
    res.status(200).json({ success: true, data });
  } catch (err) {
    next(err);
  }
};

const postCodingReview = async (req, res, next) => {
  try {
    const data = await runThroughGateway({
      req,
      feature: 'CODING_REVIEW',
      handler: ({ trackProviderResult }) =>
        codingAiService.reviewSubmittedCode({
          userId: req.user._id,
          problemIdOrSlug: req.body?.problemId || req.body?.problemSlug,
          language: req.body?.language || 'python',
          code: req.body?.code || '',
          trackProviderResult
        })
    });
    res.status(200).json({ success: true, data });
  } catch (err) {
    next(err);
  }
};

const postCodingImprove = async (req, res, next) => {
  try {
    const data = await runThroughGateway({
      req,
      feature: 'CODING_IMPROVE',
      handler: ({ trackProviderResult }) =>
        codingAiService.suggestApproachImprovements({
          userId: req.user._id,
          problemIdOrSlug: req.body?.problemId || req.body?.problemSlug,
          language: req.body?.language || 'python',
          code: req.body?.code || '',
          trackProviderResult
        })
    });
    res.status(200).json({ success: true, data });
  } catch (err) {
    next(err);
  }
};

// --- Recruiter Intelligence ---
const postRecruiterSearch = async (req, res, next) => {
  try {
    const data = await runThroughGateway({
      req,
      feature: 'RECRUITER_SEARCH',
      organizationId: req.recruiterOrganizationId,
      handler: ({ trackProviderResult }) =>
        recruiterAiService.searchTalentWithAi({
          recruitmentScope: req.recruitmentScope,
          organizationId: req.recruiterOrganizationId,
          prompt: req.body?.prompt || '',
          previousCriteria: req.body?.previousCriteria || null,
          conversationId: validateOptionalObjectId(req.body?.conversationId, 'conversationId'),
          limit: req.body?.limit || 12,
          actor: req.user,
          ipAddress: getClientIp(req),
          trackProviderResult
        })
    });
    res.status(200).json({ success: true, data });
  } catch (err) {
    next(err);
  }
};

const postRecruiterMatch = async (req, res, next) => {
  try {
    const data = await runThroughGateway({
      req,
      feature: 'RECRUITER_MATCH',
      organizationId: req.recruiterOrganizationId,
      handler: ({ trackProviderResult }) =>
        recruiterAiService.matchCandidatesForOpportunity({
          recruitmentScope: req.recruitmentScope,
          organizationId: req.recruiterOrganizationId,
          opportunityId: req.body?.opportunityId,
          limit: req.body?.limit || 12,
          actor: req.user,
          ipAddress: getClientIp(req),
          trackProviderResult
        })
    });
    res.status(200).json({ success: true, data });
  } catch (err) {
    next(err);
  }
};

const postRecruiterCompare = async (req, res, next) => {
  try {
    const data = await runThroughGateway({
      req,
      feature: 'RECRUITER_COMPARE',
      organizationId: req.recruiterOrganizationId,
      handler: ({ trackProviderResult }) =>
        recruiterAiService.compareCandidatesForRecruiter({
          recruitmentScope: req.recruitmentScope,
          organizationId: req.recruiterOrganizationId,
          candidateIds: req.body?.candidateIds || [],
          opportunityId: validateOptionalObjectId(req.body?.opportunityId, 'opportunityId'),
          requiredSkills: req.body?.requiredSkills || [],
          actor: req.user,
          ipAddress: getClientIp(req),
          trackProviderResult
        })
    });
    res.status(200).json({ success: true, data });
  } catch (err) {
    next(err);
  }
};

// --- Teacher Academic Assistant ---
const postTeacherGenerateAssessment = async (req, res, next) => {
  try {
    const data = await runThroughGateway({
      req,
      feature: 'TEACHER_ASSESSMENT_GEN',
      handler: ({ trackProviderResult }) =>
        teacherAiService.generateDraftAssessment({
          user: req.user,
          subject: req.body?.subject || '',
          topic: req.body?.topic || '',
          difficulty: req.body?.difficulty || 'MEDIUM',
          count: req.body?.count || 5,
          questionTypes: req.body?.questionTypes || ['MCQ'],
          learningOutcomes: req.body?.learningOutcomes || [],
          courseId: validateOptionalObjectId(req.body?.courseId, 'courseId'),
          questionBankId: validateOptionalObjectId(req.body?.questionBankId, 'questionBankId'),
          saveAsDraft: Boolean(req.body?.saveAsDraft),
          trackProviderResult
        })
    });
    res.status(200).json({ success: true, data });
  } catch (err) {
    next(err);
  }
};

const getTeacherPerformance = async (req, res, next) => {
  try {
    const instId = req.query.institutionId || req.institution?.id || req.headers['x-institution-id'] || null;
    const data = await runThroughGateway({
      req,
      feature: 'TEACHER_PERFORMANCE',
      tenantId: validateOptionalObjectId(instId, 'institutionId'),
      handler: ({ trackProviderResult }) =>
        teacherAiService.getTeacherStudentPerformanceInsights({
          user: req.user,
          courseId: validateOptionalObjectId(req.query.courseId, 'courseId'),
          institutionId: validateOptionalObjectId(instId, 'institutionId'),
          trackProviderResult
        })
    });
    res.status(200).json({ success: true, data });
  } catch (err) {
    next(err);
  }
};

const postTeacherAssignmentFeedback = async (req, res, next) => {
  try {
    const data = await runThroughGateway({
      req,
      feature: 'TEACHER_ASSIGNMENT_FEEDBACK',
      handler: ({ trackProviderResult }) =>
        teacherAiService.generateAdvisoryAssignmentFeedback({
          user: req.user,
          submissionId: req.body?.submissionId,
          trackProviderResult
        })
    });
    res.status(200).json({ success: true, data });
  } catch (err) {
    next(err);
  }
};

const postTeacherCourseAssistant = async (req, res, next) => {
  try {
    const data = await runThroughGateway({
      req,
      feature: 'TEACHER_COURSE_ASSISTANT',
      handler: ({ trackProviderResult }) =>
        teacherAiService.runCourseAssistant({
          user: req.user,
          courseId: validateOptionalObjectId(req.body?.courseId, 'courseId'),
          courseTitle: req.body?.courseTitle || '',
          topic: req.body?.topic || '',
          mode: req.body?.mode || 'outline',
          trackProviderResult
        })
    });
    res.status(200).json({ success: true, data });
  } catch (err) {
    next(err);
  }
};

// --- Institution AI Insights ---
const getInstitutionInsights = async (req, res, next) => {
  try {
    const instId = validateOptionalObjectId(
      req.query.institutionId || req.institution?.id || req.headers['x-institution-id'],
      'institutionId'
    );
    const data = await runThroughGateway({
      req,
      feature: 'INSTITUTION_INSIGHTS',
      tenantId: instId,
      handler: ({ trackProviderResult }) =>
        institutionPlatformAiService.getInstitutionInsights({
          user: req.user,
          institutionId: instId,
          trackProviderResult
        })
    });
    res.status(200).json({ success: true, data });
  } catch (err) {
    next(err);
  }
};

const postInstitutionReport = async (req, res, next) => {
  try {
    const instId = validateOptionalObjectId(
      req.body?.institutionId || req.institution?.id || req.headers['x-institution-id'],
      'institutionId'
    );
    const data = await runThroughGateway({
      req,
      feature: 'INSTITUTION_REPORT',
      tenantId: instId,
      handler: ({ trackProviderResult }) =>
        institutionPlatformAiService.generateInstitutionReport({
          user: req.user,
          institutionId: instId,
          focusArea: req.body?.focusArea || 'overall placement and skill readiness',
          ipAddress: getClientIp(req),
          trackProviderResult
        })
    });
    res.status(200).json({ success: true, data });
  } catch (err) {
    next(err);
  }
};

// --- Community / Hackathon & Platform Admin AI ---
const postCommunityHackathonAssistant = async (req, res, next) => {
  try {
    const data = await runThroughGateway({
      req,
      feature: 'COMMUNITY_HACKATHON',
      handler: ({ trackProviderResult }) =>
        institutionPlatformAiService.runHackathonAssistant({
          user: req.user,
          mode: req.body?.mode || 'project_ideas',
          theme: req.body?.theme || '',
          teamSkills: req.body?.teamSkills || [],
          teamSize: req.body?.teamSize || 3,
          trackProviderResult
        })
    });
    res.status(200).json({ success: true, data });
  } catch (err) {
    next(err);
  }
};

const postCommunityModerationTriage = async (req, res, next) => {
  try {
    const data = await runThroughGateway({
      req,
      feature: 'COMMUNITY_MODERATION',
      handler: ({ trackProviderResult }) =>
        institutionPlatformAiService.runModerationTriage({
          user: req.user,
          content: req.body?.content || '',
          contextType: req.body?.contextType || 'community_post',
          ipAddress: getClientIp(req),
          trackProviderResult
        })
    });
    res.status(200).json({ success: true, data });
  } catch (err) {
    next(err);
  }
};

const getAdminAiUsage = async (req, res, next) => {
  try {
    const summary = await getUsageSummary({
      days: req.query.days || 7,
      tenantId: validateOptionalObjectId(req.query.institutionId, 'institutionId')
    });
    res.status(200).json({ success: true, data: summary });
  } catch (err) {
    next(err);
  }
};

const getAdminAiInsights = async (req, res, next) => {
  try {
    const data = await runThroughGateway({
      req,
      feature: 'ADMIN_INSIGHTS',
      handler: ({ trackProviderResult }) =>
        institutionPlatformAiService.getPlatformAdminOperationalInsights({
          days: req.query.days || 7,
          trackProviderResult
        })
    });
    res.status(200).json({ success: true, data });
  } catch (err) {
    next(err);
  }
};

// --- Conversations & Feedback ---
const listConversations = async (req, res, next) => {
  try {
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(30, Math.max(1, parseInt(req.query.limit, 10) || 10));
    const filter = { userId: req.user._id, status: 'ACTIVE' };
    if (req.query.feature && AI_FEATURES.includes(String(req.query.feature))) {
      filter.feature = String(req.query.feature);
    }

    const [conversations, total] = await Promise.all([
      AIConversation.find(filter)
        .sort({ updatedAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .select('feature title contextRef createdAt updatedAt')
        .lean(),
      AIConversation.countDocuments(filter)
    ]);

    res.status(200).json({
      success: true,
      data: {
        conversations,
        meta: { page, limit, total, pages: Math.ceil(total / limit) || 1 }
      }
    });
  } catch (err) {
    next(err);
  }
};

const getConversationDetail = async (req, res, next) => {
  try {
    const { conversationId } = req.params;
    if (!mongoose.isValidObjectId(conversationId)) {
      throw createHttpError('Invalid conversationId', 400);
    }
    const conversation = await AIConversation.findOne({ _id: conversationId, userId: req.user._id }).lean();
    if (!conversation) {
      throw createHttpError('Conversation not found', 404);
    }
    const messages = await AIMessage.find({ conversationId: conversation._id })
      .sort({ createdAt: 1 })
      .limit(50)
      .select('role content structuredData metadata createdAt')
      .lean();
    res.status(200).json({ success: true, data: { conversation, messages } });
  } catch (err) {
    next(err);
  }
};

const deleteConversation = async (req, res, next) => {
  try {
    const { conversationId } = req.params;
    if (!mongoose.isValidObjectId(conversationId)) {
      throw createHttpError('Invalid conversationId', 400);
    }
    const deleted = await AIConversation.findOneAndDelete({ _id: conversationId, userId: req.user._id }).lean();
    if (!deleted) {
      throw createHttpError('Conversation not found', 404);
    }
    await AIMessage.deleteMany({ conversationId: deleted._id });
    res.status(200).json({ success: true, message: 'Conversation deleted.' });
  } catch (err) {
    next(err);
  }
};

const submitFeedback = async (req, res, next) => {
  try {
    const feature = String(req.body?.feature || '').trim();
    const rating = String(req.body?.rating || '').trim();
    if (!AI_FEATURES.includes(feature)) {
      throw createHttpError('Invalid AI feature identifier', 400);
    }
    if (!['helpful', 'not_helpful', 'inaccurate'].includes(rating)) {
      throw createHttpError('Rating must be helpful, not_helpful, or inaccurate', 400);
    }
    const feedback = await AIFeedback.create({
      userId: req.user._id,
      feature,
      messageId: validateOptionalObjectId(req.body?.messageId, 'messageId'),
      responseId: sanitizeText(req.body?.responseId || '', 120),
      rating,
      comment: sanitizeText(req.body?.comment || '', 1000)
    });
    res.status(201).json({ success: true, data: { feedback } });
  } catch (err) {
    next(err);
  }
};

module.exports = {
  getAiStatus,
  getCareerInsights,
  getCareerReadiness,
  getCourseRecommendations,
  postCourseRecommendations,
  listRoadmaps,
  createRoadmap,
  regenerateRoadmap,
  updateRoadmapMilestone,
  deleteRoadmap,
  postStudyAssist,
  postCodingHint,
  postCodingExplainError,
  postCodingReview,
  postCodingImprove,
  postRecruiterSearch,
  postRecruiterMatch,
  postRecruiterCompare,
  postTeacherGenerateAssessment,
  getTeacherPerformance,
  postTeacherAssignmentFeedback,
  postTeacherCourseAssistant,
  getInstitutionInsights,
  postInstitutionReport,
  postCommunityHackathonAssistant,
  postCommunityModerationTriage,
  getAdminAiUsage,
  getAdminAiInsights,
  listConversations,
  getConversationDetail,
  deleteConversation,
  submitFeedback
};
