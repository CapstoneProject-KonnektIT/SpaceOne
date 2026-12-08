/**
 * Student Intelligence & AI Career Coach Service
 *
 * Implements Personal Skill Intelligence, Career Readiness Intelligence,
 * Real SpaceOne Catalog Course Recommendations, Persistent Adaptive Roadmaps,
 * and Active-Exam-Guarded Study Assistant.
 */

const mongoose = require('mongoose');
const { AIConversation, AIMessage, AIRoadmap, AICourseRecommendation } = require('../models');
const { loadStudentCareerContext, loadAuthorizedCourseContext } = require('./contextService');
const { matchVerifiedExternalResources } = require('../data/verifiedExternalResources');
const {
  computeStudentSkillIntelligence,
  computeCareerReadiness,
  rankCatalogCourses,
  buildDeterministicRoadmapStructure,
  INTERNAL_READINESS_DISCLAIMER
} = require('./recommendationService');
const {
  careerInsightsPrompt,
  careerReadinessPrompt,
  courseRecommendationPrompt,
  roadmapGenerationPrompt,
  studyAssistantPrompt
} = require('../prompts/careerCoachPrompts');
const { orchestrateStructuredAi } = require('./aiOrchestrator');
const { assertNoActiveExamRestriction, createHttpError } = require('./aiPermissionService');
const { sanitizeText } = require('./responseValidator');

const getCareerInsights = async ({ userId, trackProviderResult }) => {
  const ctx = await loadStudentCareerContext(userId);
  const skillIntel = computeStudentSkillIntelligence(ctx);

  const promptSpec = careerInsightsPrompt({
    strongestSkills: skillIntel.strongestSkills,
    skillsNeedingImprovement: skillIntel.skillsNeedingImprovement,
    codingStrengths: skillIntel.codingStrengths,
    codingWeaknesses: skillIntel.codingWeaknesses,
    difficultyDistribution: skillIntel.difficultyDistribution,
    languageStats: skillIntel.languageStats,
    enrolledCourseCount: skillIntel.enrolledCourseCount,
    averageCourseCompletionPercent: skillIntel.averageCourseCompletionPercent,
    projectsCount: skillIntel.projectsCount,
    achievementsCount: skillIntel.achievementsCount,
    evidence: skillIntel.evidence
  });

  const { envelope } = await orchestrateStructuredAi({
    feature: 'CAREER_INSIGHTS',
    verifiedData: skillIntel,
    promptSpec,
    useCache: true,
    cacheScopeKey: String(userId),
    trackProviderResult
  });

  return envelope;
};

const getCareerReadiness = async ({ userId, trackProviderResult }) => {
  const ctx = await loadStudentCareerContext(userId);
  const readiness = computeCareerReadiness(ctx);
  const promptSpec = careerReadinessPrompt(readiness);

  const { envelope } = await orchestrateStructuredAi({
    feature: 'CAREER_READINESS',
    verifiedData: readiness,
    promptSpec,
    disclaimer: INTERNAL_READINESS_DISCLAIMER,
    useCache: true,
    cacheScopeKey: String(userId),
    trackProviderResult
  });

  return envelope;
};

const getSavedCourseRecommendations = async ({ userId }) => {
  const saved = await AICourseRecommendation.findOne({ userId }).lean();
  return saved || null;
};

const generateCourseRecommendations = async ({ userId, goal = '', limit = 6, trackProviderResult }) => {
  const ctx = await loadStudentCareerContext(userId);
  const cleanGoal = sanitizeText(goal || ctx.user?.careerProfile?.careerGoals || '', 160);
  const skillIntel = computeStudentSkillIntelligence(ctx);
  const rankedInternal = rankCatalogCourses(ctx, { goal: cleanGoal, limit: Math.max(4, Number(limit) || 6) });
  const externalMatches = matchVerifiedExternalResources({
    query: cleanGoal,
    skills: skillIntel.strongestSkills,
    gaps: skillIntel.skillsNeedingImprovement,
    limit: 4
  });

  const unifiedList = [
    ...rankedInternal.map((c) => ({
      id: `sp_${c.courseId}`,
      sourceType: 'SPACEONE',
      courseId: c.courseId,
      title: c.title,
      platform: 'SpaceOne',
      url: `/courses/${c.courseId}`,
      level: c.level || '',
      duration: '',
      topic: c.category || (c.tags || [])[0] || '',
      reason: c.deterministicReason
    })),
    ...externalMatches.map((ext) => ({
      id: ext.id,
      sourceType: 'EXTERNAL',
      courseId: null,
      title: ext.title,
      platform: ext.platform,
      url: ext.url,
      level: ext.level || '',
      duration: '',
      topic: ext.topic || '',
      reason: ext.reason
    }))
  ];

  const verifiedData = {
    goal: cleanGoal || 'Personalized Skill Growth',
    observedGaps: skillIntel.skillsNeedingImprovement,
    recommendations: rankedInternal,
    unifiedRecommendations: unifiedList
  };

  if (unifiedList.length === 0) {
    return {
      saved: null,
      verifiedData,
      aiInsights: null,
      aiMeta: {
        provider: 'gemini',
        model: process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite',
        source: 'DETERMINISTIC_ONLY',
        status: 'OK',
        generatedAt: new Date().toISOString(),
        disclaimer: 'Recommendations combine published SpaceOne catalog courses and verified external learning resources.',
        notice: 'No additional courses currently match your criteria.'
      }
    };
  }

  const promptSpec = courseRecommendationPrompt({
    goal: verifiedData.goal,
    gaps: skillIntel.skillsNeedingImprovement,
    candidates: unifiedList.map((item) => ({
      id: item.id,
      sourceType: item.sourceType,
      title: item.title,
      platform: item.platform,
      topic: item.topic,
      level: item.level
    }))
  });

  const { envelope } = await orchestrateStructuredAi({
    feature: 'COURSE_RECOMMENDATIONS',
    verifiedData,
    promptSpec,
    useCache: false,
    cacheScopeKey: `${userId}:${cleanGoal}`,
    trackProviderResult
  });

  if (envelope.aiInsights?.courseReasons) {
    for (const item of unifiedList) {
      const reason = envelope.aiInsights.courseReasons[item.id] || envelope.aiInsights.courseReasons[String(item.courseId || '')];
      if (typeof reason === 'string' && reason.trim()) {
        item.reason = reason.trim();
      }
    }
    for (const rec of envelope.verifiedData.recommendations) {
      const reason =
        envelope.aiInsights.courseReasons[`sp_${rec.courseId}`] ||
        envelope.aiInsights.courseReasons[rec.courseId];
      if (typeof reason === 'string' && reason.trim()) {
        rec.aiReason = reason.trim();
      }
    }
  }

  const savedDoc = await AICourseRecommendation.findOneAndUpdate(
    { userId },
    {
      $set: {
        goal: verifiedData.goal,
        overview: envelope.aiInsights?.overview || '',
        recommendations: unifiedList,
        generatedAt: new Date()
      }
    },
    { upsert: true, returnDocument: 'after' }
  ).lean();

  return {
    saved: savedDoc,
    ...envelope
  };
};

const getCourseRecommendations = async (params) => generateCourseRecommendations(params);

const computeNextMilestone = (roadmap) => {
  if (!roadmap || !Array.isArray(roadmap.milestones)) return null;
  return roadmap.milestones.find((m) => !m.completed) || null;
};

const listMyRoadmaps = async ({ userId }) => {
  const roadmaps = await AIRoadmap.find({ userId, status: { $ne: 'ARCHIVED' } })
    .sort({ updatedAt: -1 })
    .limit(12)
    .lean();
  return roadmaps.map((rm) => ({
    ...rm,
    nextRecommendedMilestone: computeNextMilestone(rm)
  }));
};

const buildAndPersistRoadmap = async ({
  userId,
  topic = '',
  goal = '',
  proficiency = 'BEGINNER',
  objective = '',
  studyTimePerWeek = '',
  durationWeeks = 6,
  existingRoadmapDoc = null,
  trackProviderResult
}) => {
  const cleanTopic = sanitizeText(topic || goal, 180);
  const cleanGoal = sanitizeText(goal || cleanTopic, 180);
  if (cleanTopic.length < 2) {
    throw createHttpError('Please enter a valid topic or skill (at least 2 characters).', 400, 'INVALID_GOAL');
  }

  const normalizedProficiency = ['BEGINNER', 'INTERMEDIATE', 'ADVANCED'].includes(
    String(proficiency || '').toUpperCase()
  )
    ? String(proficiency).toUpperCase()
    : 'BEGINNER';

  const ctx = await loadStudentCareerContext(userId);
  const skillIntel = computeStudentSkillIntelligence(ctx);
  const rankedCourses = rankCatalogCourses(ctx, { goal: `${cleanTopic} ${objective}`, limit: 6 });
  const externalResources = matchVerifiedExternalResources({
    query: `${cleanTopic} ${objective}`,
    skills: skillIntel.strongestSkills,
    gaps: skillIntel.skillsNeedingImprovement,
    limit: 6
  });

  const baseRoadmap = buildDeterministicRoadmapStructure({
    topic: cleanTopic,
    goal: cleanGoal,
    proficiency: normalizedProficiency,
    objective: sanitizeText(objective, 280),
    studyTimePerWeek: sanitizeText(studyTimePerWeek, 60),
    durationWeeks,
    skillIntel,
    recommendedCourses: rankedCourses,
    externalResources
  });

  const promptSpec = roadmapGenerationPrompt({
    topic: cleanTopic,
    goal: cleanGoal,
    proficiency: normalizedProficiency,
    objective: baseRoadmap.objective,
    studyTimePerWeek: baseRoadmap.studyTimePerWeek,
    durationWeeks: baseRoadmap.durationWeeks,
    existingSkills: skillIntel.strongestSkills,
    baseMilestones: baseRoadmap.milestones.map((m) => ({
      week: m.week,
      title: m.title,
      courseTitle: m.courseTitle,
      topics: m.topics
    })),
    availableCourses: rankedCourses.map((c) => ({ courseId: c.courseId, title: c.title, level: c.level })),
    availableExternalResources: externalResources.map((e) => ({ title: e.title, platform: e.platform }))
  });

  const { envelope } = await orchestrateStructuredAi({
    feature: 'LEARNING_ROADMAP',
    verifiedData: baseRoadmap,
    promptSpec,
    trackProviderResult
  });

  let finalSummary = baseRoadmap.summary;
  const finalMilestones = baseRoadmap.milestones.map((m) => ({ ...m }));
  let generatedSource = 'DETERMINISTIC_ONLY';

  if (envelope.aiInsights) {
    generatedSource = 'GEMINI_HYBRID';
    if (envelope.aiInsights.summary) finalSummary = envelope.aiInsights.summary;
    const aiByWeek = new Map((envelope.aiInsights.milestones || []).map((am) => [am.week, am]));
    for (const m of finalMilestones) {
      const aiM = aiByWeek.get(m.week);
      if (aiM) {
        if (aiM.title) m.title = aiM.title;
        if (Array.isArray(aiM.topics) && aiM.topics.length > 0) m.topics = aiM.topics;
        if (Array.isArray(aiM.objectives) && aiM.objectives.length > 0) m.objectives = aiM.objectives;
        if (Array.isArray(aiM.codingTasks) && aiM.codingTasks.length > 0) m.codingTasks = aiM.codingTasks;
        if (aiM.projectIdea) m.projectIdea = aiM.projectIdea;
        if (aiM.expectedOutcome) m.expectedOutcome = aiM.expectedOutcome;
      }
    }
  }

  let savedDoc;
  if (existingRoadmapDoc) {
    existingRoadmapDoc.topic = cleanTopic;
    existingRoadmapDoc.goal = cleanGoal;
    existingRoadmapDoc.proficiency = normalizedProficiency;
    existingRoadmapDoc.objective = baseRoadmap.objective;
    existingRoadmapDoc.studyTimePerWeek = baseRoadmap.studyTimePerWeek;
    existingRoadmapDoc.durationWeeks = baseRoadmap.durationWeeks;
    existingRoadmapDoc.summary = finalSummary;
    existingRoadmapDoc.generatedSource = generatedSource;
    existingRoadmapDoc.recommendedCourseIds = rankedCourses
      .map((c) => c.courseId)
      .filter((id) => mongoose.isValidObjectId(id));
    existingRoadmapDoc.milestones = finalMilestones;
    existingRoadmapDoc.progressPercent = 0;
    existingRoadmapDoc.status = 'ACTIVE';
    await existingRoadmapDoc.save();
    savedDoc = existingRoadmapDoc.toObject();
  } else {
    const created = await AIRoadmap.create({
      userId,
      topic: cleanTopic,
      goal: cleanGoal,
      proficiency: normalizedProficiency,
      objective: baseRoadmap.objective,
      studyTimePerWeek: baseRoadmap.studyTimePerWeek,
      targetTrack: 'CUSTOM_TOPIC',
      durationWeeks: baseRoadmap.durationWeeks,
      summary: finalSummary,
      generatedSource,
      recommendedCourseIds: rankedCourses.map((c) => c.courseId).filter((id) => mongoose.isValidObjectId(id)),
      milestones: finalMilestones,
      progressPercent: 0,
      status: 'ACTIVE'
    });
    savedDoc = created.toObject();
  }

  savedDoc.nextRecommendedMilestone = computeNextMilestone(savedDoc);

  return {
    roadmap: savedDoc,
    aiMeta: envelope.aiMeta
  };
};

const createRoadmap = (params) => buildAndPersistRoadmap(params);

const regenerateRoadmap = async ({
  userId,
  roadmapId,
  proficiency,
  objective,
  studyTimePerWeek,
  durationWeeks,
  trackProviderResult
}) => {
  if (!mongoose.isValidObjectId(roadmapId)) {
    throw createHttpError('Invalid roadmap ID', 400, 'INVALID_ID');
  }
  const existing = await AIRoadmap.findOne({ _id: roadmapId, userId, status: { $ne: 'ARCHIVED' } });
  if (!existing) {
    throw createHttpError('Learning roadmap not found', 404, 'ROADMAP_NOT_FOUND');
  }

  return buildAndPersistRoadmap({
    userId,
    topic: existing.topic || existing.goal,
    goal: existing.goal,
    proficiency: proficiency || existing.proficiency || 'BEGINNER',
    objective: objective !== undefined ? objective : existing.objective,
    studyTimePerWeek: studyTimePerWeek !== undefined ? studyTimePerWeek : existing.studyTimePerWeek,
    durationWeeks: durationWeeks || existing.durationWeeks,
    existingRoadmapDoc: existing,
    trackProviderResult
  });
};

const updateRoadmapMilestone = async ({ userId, roadmapId, milestoneId, completed }) => {
  if (!mongoose.isValidObjectId(roadmapId)) {
    throw createHttpError('Invalid roadmap ID', 400, 'INVALID_ID');
  }
  const roadmap = await AIRoadmap.findOne({ _id: roadmapId, userId });
  if (!roadmap) {
    throw createHttpError('Learning roadmap not found', 404, 'ROADMAP_NOT_FOUND');
  }

  const milestone = roadmap.milestones.find((m) => m.id === milestoneId);
  if (!milestone) {
    throw createHttpError('Milestone not found on roadmap', 404, 'MILESTONE_NOT_FOUND');
  }

  milestone.completed = Boolean(completed);
  milestone.completedAt = milestone.completed ? new Date() : null;

  const doneCount = roadmap.milestones.filter((m) => m.completed).length;
  roadmap.progressPercent =
    roadmap.milestones.length > 0 ? Math.round((doneCount / roadmap.milestones.length) * 100) : 0;
  roadmap.status = roadmap.progressPercent >= 100 ? 'COMPLETED' : 'ACTIVE';

  await roadmap.save();
  const obj = roadmap.toObject();
  obj.nextRecommendedMilestone = computeNextMilestone(obj);
  return obj;
};

const archiveRoadmap = async ({ userId, roadmapId }) => {
  if (!mongoose.isValidObjectId(roadmapId)) {
    throw createHttpError('Invalid roadmap ID', 400, 'INVALID_ID');
  }
  const roadmap = await AIRoadmap.findOneAndUpdate(
    { _id: roadmapId, userId },
    { $set: { status: 'ARCHIVED' } },
    { returnDocument: 'after' }
  ).lean();
  if (!roadmap) {
    throw createHttpError('Learning roadmap not found', 404, 'ROADMAP_NOT_FOUND');
  }
  return roadmap;
};

const runStudyAssistant = async ({
  user,
  question,
  mode = 'explain',
  courseId = null,
  lessonId = null,
  conversationId = null,
  retentionDays = 90,
  trackProviderResult
}) => {
  await assertNoActiveExamRestriction(user._id);

  const cleanQuestion = sanitizeText(question, 2500);
  if (cleanQuestion.length < 3) {
    throw createHttpError('Please enter a study question (at least 3 characters).', 400, 'INVALID_QUESTION');
  }

  const validMode = ['explain', 'simplify', 'practice', 'summarize'].includes(mode) ? mode : 'explain';

  let courseContext = null;
  let tenantId = null;
  if (courseId) {
    const loaded = await loadAuthorizedCourseContext(user, courseId, { requireInstructor: false });
    tenantId = loaded.course.institutionId || null;
    const selectedLesson = lessonId
      ? loaded.lessons.find((l) => l.id === String(lessonId)) || null
      : null;
    courseContext = {
      courseTitle: loaded.course.title,
      category: loaded.course.category,
      level: loaded.course.level,
      modules: loaded.modules.slice(0, 8),
      lesson: selectedLesson
    };
  }

  let conversation = null;
  let recentHistory = [];
  const expiresAt = new Date(Date.now() + retentionDays * 24 * 60 * 60 * 1000);

  if (conversationId) {
    if (!mongoose.isValidObjectId(conversationId)) {
      throw createHttpError('Invalid conversation ID', 400, 'INVALID_CONVERSATION_ID');
    }
    conversation = await AIConversation.findOne({ _id: conversationId, userId: user._id });
    if (!conversation) {
      throw createHttpError('Conversation not found', 404, 'CONVERSATION_NOT_FOUND');
    }
    const prevMsgs = await AIMessage.find({ conversationId: conversation._id })
      .sort({ createdAt: -1 })
      .limit(6)
      .lean();
    recentHistory = prevMsgs.reverse().map((m) => ({ role: m.role, content: m.content.slice(0, 600) }));
  } else {
    conversation = await AIConversation.create({
      userId: user._id,
      tenantId,
      feature: 'STUDY_ASSISTANT',
      title: cleanQuestion.slice(0, 100),
      contextRef: courseId ? { entityType: 'Course', entityId: String(courseId) } : { entityType: '', entityId: '' },
      expiresAt
    });
  }

  const verifiedData = {
    mode: validMode,
    question: cleanQuestion,
    groundedCourse: courseContext ? { title: courseContext.courseTitle, level: courseContext.level } : null,
    activeExamRestricted: false
  };

  const promptSpec = studyAssistantPrompt({
    mode: validMode,
    question: cleanQuestion,
    courseContext,
    history: recentHistory
  });

  const { envelope, providerResult } = await orchestrateStructuredAi({
    feature: 'STUDY_ASSISTANT',
    verifiedData,
    promptSpec,
    disclaimer:
      'Study Assistant provides conceptual educational explanations only and is automatically disabled during active assessments.',
    trackProviderResult
  });

  await AIMessage.create({
    conversationId: conversation._id,
    userId: user._id,
    role: 'user',
    content: cleanQuestion,
    expiresAt
  });

  const assistantText = envelope.aiInsights?.answer || envelope.aiMeta.notice;
  const assistantMsg = await AIMessage.create({
    conversationId: conversation._id,
    userId: user._id,
    role: 'assistant',
    content: assistantText,
    structuredData: envelope.aiInsights,
    metadata: {
      source: envelope.aiMeta.source,
      model: envelope.aiMeta.model,
      aiStatus: envelope.aiMeta.status,
      latencyMs: providerResult?.latencyMs || 0
    },
    expiresAt
  });

  return {
    conversationId: String(conversation._id),
    messageId: String(assistantMsg._id),
    ...envelope
  };
};

module.exports = {
  getCareerInsights,
  getCareerReadiness,
  getSavedCourseRecommendations,
  generateCourseRecommendations,
  getCourseRecommendations,
  listMyRoadmaps,
  createRoadmap,
  regenerateRoadmap,
  updateRoadmapMilestone,
  archiveRoadmap,
  runStudyAssistant
};
