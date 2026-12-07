/**
 * Centralized AI Permission, Feature Flag & Exam Integrity Guard Service
 *
 * Evaluates platform-wide AI enablement, module toggles, RBAC permissions,
 * institution/recruiter scope access, and active exam locks.
 */

const adminSettingsService = require('../../rbac/services/adminSettingsService');
const rbacService = require('../../rbac/rbacService');
const { PERMISSIONS } = require('../../rbac/permissions');
const { PLATFORM_ROLES, INSTITUTION_ROLES, normalizePlatformRole } = require('../../rbac/roles');
const ExamAttempt = require('../../learning/models/ExamAttempt');
const InstitutionMembership = require('../../identity/models/InstitutionMembership');

const createHttpError = (message, statusCode, code = null) => {
  const err = new Error(message);
  err.statusCode = statusCode;
  if (code) err.code = code;
  return err;
};

const resolveRoleCategory = async (user, { institutionId = null, recruiterOrganizationId = null } = {}) => {
  if (!user) return 'student';
  const platformRole = normalizePlatformRole(user.platformRole);
  if (
    platformRole === PLATFORM_ROLES.PLATFORM_SUPER_ADMIN ||
    platformRole === PLATFORM_ROLES.PLATFORM_ADMIN ||
    platformRole === PLATFORM_ROLES.PLATFORM_SUPPORT
  ) {
    return 'platformAdmin';
  }
  if (recruiterOrganizationId) {
    return 'recruiter';
  }
  if (institutionId) {
    const membership = await InstitutionMembership.findOne({
      userId: user._id,
      institutionId,
      status: 'ACTIVE'
    })
      .select('role')
      .lean();
    if (membership?.role === INSTITUTION_ROLES.INSTITUTION_ADMIN) return 'institutionAdmin';
    if (membership?.role === INSTITUTION_ROLES.INSTITUTION_TEACHER) return 'teacher';
  }
  const anyTeacher = await InstitutionMembership.exists({
    userId: user._id,
    status: 'ACTIVE',
    role: { $in: [INSTITUTION_ROLES.INSTITUTION_ADMIN, INSTITUTION_ROLES.INSTITUTION_TEACHER] }
  });
  if (anyTeacher) return 'teacher';
  return 'student';
};

const FEATURE_SETTING_KEYS = Object.freeze({
  CAREER_INSIGHTS: 'studentAiEnabled',
  CAREER_READINESS: 'studentAiEnabled',
  SKILL_ANALYSIS: 'studentAiEnabled',
  COURSE_RECOMMENDATIONS: 'studentAiEnabled',
  LEARNING_ROADMAP: 'studentAiEnabled',
  STUDY_ASSISTANT: 'studentAiEnabled',
  CODING_HINT: 'codingAiEnabled',
  CODING_EXPLAIN_ERROR: 'codingAiEnabled',
  CODING_REVIEW: 'codingAiEnabled',
  CODING_IMPROVE: 'codingAiEnabled',
  RECRUITER_SEARCH: 'recruiterAiEnabled',
  RECRUITER_MATCH: 'recruiterAiEnabled',
  RECRUITER_COMPARE: 'recruiterAiEnabled',
  TEACHER_ASSESSMENT_GEN: 'teacherAiEnabled',
  TEACHER_PERFORMANCE: 'teacherAiEnabled',
  TEACHER_ASSIGNMENT_FEEDBACK: 'teacherAiEnabled',
  TEACHER_COURSE_ASSISTANT: 'teacherAiEnabled',
  INSTITUTION_INSIGHTS: 'institutionAiEnabled',
  INSTITUTION_REPORT: 'institutionAiEnabled',
  COMMUNITY_HACKATHON: 'communityAiEnabled',
  COMMUNITY_MODERATION: 'communityAiEnabled',
  ADMIN_INSIGHTS: 'adminAiEnabled'
});

const getEffectiveAiFlags = async () => {
  const settings = await adminSettingsService.getOrCreateSettings();
  const envEnabled = !['false', '0', 'no', 'off'].includes(
    String(process.env.AI_ENABLED ?? 'true').trim().toLowerCase()
  );
  const platformEnabled =
    settings?.featureFlags?.aiEnabled !== false && settings?.aiSettings?.enabled !== false;

  return {
    envEnabled,
    platformEnabled,
    masterEnabled: envEnabled && platformEnabled,
    settings
  };
};

const assertAiFeatureEnabled = async (feature) => {
  const { envEnabled, platformEnabled, masterEnabled, settings } = await getEffectiveAiFlags();
  if (!masterEnabled) {
    throw createHttpError(
      !envEnabled
        ? 'AI Intelligence is disabled in server configuration.'
        : 'AI Intelligence is currently disabled by platform administrators.',
      403,
      'AI_DISABLED'
    );
  }
  const moduleFlag = FEATURE_SETTING_KEYS[feature];
  if (moduleFlag && settings?.aiSettings?.[moduleFlag] === false) {
    throw createHttpError(
      `This AI module (${feature}) is currently disabled by platform administrators.`,
      403,
      'AI_MODULE_DISABLED'
    );
  }
  return settings;
};

/**
 * Exam Integrity Guard:
 * Checks whether the user currently has an active in-progress exam attempt.
 */
const findActiveExamAttempt = async (userId) => {
  if (!userId) return null;
  const now = new Date();
  return ExamAttempt.findOne({
    userId,
    status: 'in_progress',
    endsAt: { $gt: now }
  })
    .select('examId endsAt startedAt')
    .lean();
};

const assertNoActiveExamRestriction = async (userId) => {
  const activeAttempt = await findActiveExamAttempt(userId);
  if (activeAttempt) {
    throw createHttpError(
      'AI assistance is locked while you have an active examination attempt in progress.',
      403,
      'ACTIVE_EXAM_AI_RESTRICTED'
    );
  }
};

/**
 * Resolve which AI workspace capabilities the authenticated user holds for UI navigation.
 */
const getUserAiCapabilities = async (req) => {
  const user = req.user;
  if (!user) return {};
  const ctx = await rbacService.getEffectiveAuthorizationContext(user);
  const instId = req.institution?.id || req.headers?.['x-institution-id'] || null;
  const recOrgId = req.headers?.['x-recruiter-org-id'] || null;

  const check = (perm) => {
    if (ctx.isPlatformSuperAdmin) return true;
    if (Array.isArray(ctx.platformPermissions) && ctx.platformPermissions.includes(perm)) return true;
    const instScopes = Array.isArray(ctx.institutionScopes) ? ctx.institutionScopes : [];
    const matchedInst = instId
      ? instScopes.find((s) => String(s.institutionId) === String(instId))?.permissions?.includes(perm)
      : instScopes.some((s) => Array.isArray(s.permissions) && s.permissions.includes(perm));
    if (matchedInst) return true;
    const recScopes = Array.isArray(ctx.recruiterScopes) ? ctx.recruiterScopes : [];
    return recOrgId
      ? Boolean(recScopes.find((s) => String(s.organizationId) === String(recOrgId))?.permissions?.includes(perm))
      : recScopes.some((s) => Array.isArray(s.permissions) && s.permissions.includes(perm));
  };

  return {
    careerCoach: check(PERMISSIONS.AI_CAREER_COACH),
    studyAssistant: check(PERMISSIONS.AI_STUDY_ASSISTANT),
    codingAssistant: check(PERMISSIONS.AI_CODING_ASSISTANT),
    recruiterIntelligence: check(PERMISSIONS.AI_RECRUITER_INTELLIGENCE) || check(PERMISSIONS.RECRUITER_AI_SEARCH),
    teacherAssistant: check(PERMISSIONS.AI_TEACHER_ASSISTANT),
    institutionInsights: check(PERMISSIONS.AI_INSTITUTION_INSIGHTS),
    communityAssistant: check(PERMISSIONS.AI_COMMUNITY_ASSISTANT),
    moderationTriage:
      check(PERMISSIONS.AI_COMMUNITY_ASSISTANT) &&
      (check(PERMISSIONS.COMMUNITY_MODERATE) || check(PERMISSIONS.COMMUNITY_MANAGE_REPORTS)),
    adminInsights: check(PERMISSIONS.AI_ADMIN_INSIGHTS),
    usageRead: check(PERMISSIONS.AI_USAGE_READ),
    settingsManage: check(PERMISSIONS.AI_SETTINGS_MANAGE)
  };
};

module.exports = {
  FEATURE_SETTING_KEYS,
  createHttpError,
  resolveRoleCategory,
  getEffectiveAiFlags,
  assertAiFeatureEnabled,
  findActiveExamAttempt,
  assertNoActiveExamRestriction,
  getUserAiCapabilities
};
