/**
 * Institution, Community/Hackathon & Platform Admin Intelligence Service
 *
 * - Institution Insights & Reports: Strictly tenant-isolated, minimum cohort size (>= 5) enforced.
 * - Community / Hackathon Assistant: Grounded in user skills & team inputs (no fabricated events);
 *   Moderation Triage strictly advisory (`autonomousActionAllowed: false`).
 * - Platform Admin Operational Insights: Read-only operational & AI usage intelligence
 *   (`autonomousActionAllowed: false`).
 */

const User = require('../../identity/models/User');
const InstitutionMembership = require('../../identity/models/InstitutionMembership');
const { INSTITUTION_ROLES } = require('../../rbac/roles');
const auditService = require('../../rbac/auditService');
const { loadInstitutionCohortContext, loadPlatformAdminContext } = require('./contextService');
const { computeCohortAnalytics } = require('./recommendationService');
const { getUsageSummary } = require('./aiUsageService');
const { institutionInsightsPrompt } = require('../prompts/institutionInsightsPrompts');
const {
  hackathonAssistantPrompt,
  moderationTriagePrompt,
  adminInsightsPrompt
} = require('../prompts/platformCommunityPrompts');
const { orchestrateStructuredAi } = require('./aiOrchestrator');
const { createHttpError } = require('./aiPermissionService');
const { sanitizeText } = require('./responseValidator');

const resolveInstitutionIdForUser = async (user, requestedId = null) => {
  if (requestedId) return requestedId;
  const mem = await InstitutionMembership.findOne({
    userId: user._id,
    status: 'ACTIVE',
    role: INSTITUTION_ROLES.INSTITUTION_ADMIN
  })
    .select('institutionId')
    .lean();
  if (!mem?.institutionId) {
    throw createHttpError('Please specify a valid institutionId.', 400);
  }
  return String(mem.institutionId);
};

const getInstitutionInsights = async ({
  user,
  institutionId = null,
  trackProviderResult
}) => {
  const targetInstId = await resolveInstitutionIdForUser(user, institutionId);
  const cohortCtx = await loadInstitutionCohortContext({ user, institutionId: targetInstId });
  const analytics = computeCohortAnalytics(cohortCtx);

  if (analytics.privacySuppressed) {
    return {
      verifiedData: analytics,
      aiInsights: null,
      aiMeta: {
        provider: 'gemini',
        model: process.env.GEMINI_MODEL || 'gemini-2.5-flash',
        source: 'DETERMINISTIC_ONLY',
        status: 'OK',
        generatedAt: new Date().toISOString(),
        disclaimer:
          'Cohort analytics are aggregated strictly within your institution tenant and suppress small cohorts to protect student privacy.',
        notice: analytics.privacyNotice
      }
    };
  }

  const promptSpec = institutionInsightsPrompt(analytics);
  const { envelope } = await orchestrateStructuredAi({
    feature: 'INSTITUTION_INSIGHTS',
    verifiedData: analytics,
    promptSpec,
    disclaimer:
      'Institutional insights aggregate verified cohort data strictly inside tenant boundaries and never expose individual student identities.',
    useCache: true,
    cacheScopeKey: String(targetInstId),
    trackProviderResult
  });

  return envelope;
};

const generateInstitutionReport = async ({
  user,
  institutionId = null,
  focusArea = 'overall placement and skill readiness',
  ipAddress = '',
  trackProviderResult
}) => {
  const targetInstId = await resolveInstitutionIdForUser(user, institutionId);
  const cohortCtx = await loadInstitutionCohortContext({ user, institutionId: targetInstId });
  const analytics = computeCohortAnalytics(cohortCtx);
  const cleanFocus = sanitizeText(focusArea, 180);

  const promptSpec = institutionInsightsPrompt({
    focusArea: cleanFocus,
    ...analytics
  });

  const { envelope } = await orchestrateStructuredAi({
    feature: 'INSTITUTION_REPORT',
    verifiedData: {
      focusArea: cleanFocus,
      generatedAt: new Date().toISOString(),
      ...analytics
    },
    promptSpec,
    disclaimer:
      'Institutional report is an advisory summary grounded in verified cohort aggregates; minimum cohort threshold applies.',
    trackProviderResult
  });

  await auditService.recordAuditEvent({
    actorId: user._id,
    action: 'institution.ai_report.generated',
    ipAddress,
    status: 'SUCCESS',
    metadata: {
      institutionId: String(targetInstId),
      studentCount: analytics.studentCount,
      privacySuppressed: analytics.privacySuppressed
    }
  });

  return envelope;
};

const runHackathonAssistant = async ({
  user,
  mode = 'project_ideas',
  theme = '',
  teamSkills = [],
  teamSize = 3,
  trackProviderResult
}) => {
  const userDoc = await User.findById(user._id).select('careerProfile.skills').lean();
  const userSkills = Array.isArray(userDoc?.careerProfile?.skills) ? userDoc.careerProfile.skills : [];
  const normalizedTeamSkills = Array.isArray(teamSkills)
    ? teamSkills.map((s) => sanitizeText(String(s), 60)).filter(Boolean).slice(0, 15)
    : [];

  const combinedSkills = [...new Set([...userSkills, ...normalizedTeamSkills])];
  const recommendedGapAreas = ['UI/UX Prototyping', 'Backend API', 'Automated Testing', 'Deployment']
    .filter((area) => !combinedSkills.some((s) => area.toLowerCase().includes(s.toLowerCase())));

  const cleanTheme = sanitizeText(theme || 'Campus Developer Productivity & Education', 180);
  const validMode = ['project_ideas', 'team_formation', 'problem_statement'].includes(mode)
    ? mode
    : 'project_ideas';

  const verifiedData = {
    mode: validMode,
    theme: cleanTheme,
    teamSize: Math.min(8, Math.max(1, Number(teamSize) || 3)),
    userSkills,
    combinedTeamSkills: combinedSkills,
    deterministicSkillGapHints: recommendedGapAreas,
    moduleNote: 'Generated from your actual Career Passport skills and team inputs (SpaceOne Hackathon events backend is currently in preview).'
  };

  const promptSpec = hackathonAssistantPrompt({
    mode: validMode,
    theme: cleanTheme,
    userSkills,
    teamSkills: normalizedTeamSkills,
    teamSize: verifiedData.teamSize
  });

  const { envelope } = await orchestrateStructuredAi({
    feature: 'COMMUNITY_HACKATHON',
    verifiedData,
    promptSpec,
    disclaimer: 'Hackathon planner uses your declared skills and team preferences; no live event availability is fabricated.',
    trackProviderResult
  });

  return envelope;
};

const runModerationTriage = async ({
  user,
  content,
  contextType = 'community_post',
  ipAddress = '',
  trackProviderResult
}) => {
  const cleanContent = sanitizeText(content, 4000);
  if (cleanContent.length < 5) {
    throw createHttpError('Please enter at least 5 characters of content to evaluate.', 400);
  }

  // Deterministic basic triage heuristics paired with Gemini context analysis
  const hasSuspiciousLinks = /(http:\/\/|bit\.ly|tinyurl\.com)/i.test(cleanContent);
  const verifiedData = {
    contextType: sanitizeText(contextType, 60),
    contentLength: cleanContent.length,
    containsUnverifiedShortOrHttpLink: hasSuspiciousLinks,
    autonomousActionAllowed: false,
    humanReviewRequired: true
  };

  const promptSpec = moderationTriagePrompt({
    content: cleanContent,
    contextType: verifiedData.contextType
  });

  const { envelope } = await orchestrateStructuredAi({
    feature: 'COMMUNITY_MODERATION',
    verifiedData,
    promptSpec,
    disclaimer:
      'AI moderation triage assists human moderators only. SpaceOne never automatically bans or suspends accounts based solely on AI output.',
    trackProviderResult
  });

  await auditService.recordAuditEvent({
    actorId: user._id,
    action: 'community.ai_moderation_triage.executed',
    ipAddress,
    status: 'SUCCESS',
    metadata: {
      contextType: verifiedData.contextType,
      aiRiskLevel: envelope.aiInsights?.riskLevel || 'DETERMINISTIC'
    }
  });

  return envelope;
};

const getPlatformAdminOperationalInsights = async ({
  days = 7,
  trackProviderResult
}) => {
  const [platformSnapshot, usageSummary] = await Promise.all([
    loadPlatformAdminContext(),
    getUsageSummary({ days })
  ]);

  const verifiedData = {
    platformSnapshot,
    aiTelemetry: {
      windowDays: usageSummary.windowDays,
      totals: usageSummary.totals,
      anomalies: usageSummary.anomalies,
      byFeature: usageSummary.byFeature.slice(0, 8)
    },
    autonomousActionAllowed: false,
    humanGovernanceNotice:
      'Operational anomaly alerts are strictly advisory. Account suspensions, institution removals, and moderation actions require explicit administrator action.'
  };

  const promptSpec = adminInsightsPrompt(verifiedData);
  const { envelope } = await orchestrateStructuredAi({
    feature: 'ADMIN_INSIGHTS',
    verifiedData,
    promptSpec,
    disclaimer: verifiedData.humanGovernanceNotice,
    useCache: true,
    cacheScopeKey: `admin:${days}`,
    trackProviderResult
  });

  return envelope;
};

module.exports = {
  getInstitutionInsights,
  generateInstitutionReport,
  runHackathonAssistant,
  runModerationTriage,
  getPlatformAdminOperationalInsights
};
