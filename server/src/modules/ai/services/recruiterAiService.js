/**
 * Centralized Recruiter Intelligence Service (SpaceOne AI Platform)
 *
 * Powers Natural-Language Candidate Search + Conversational Refinement,
 * Opportunity-to-Candidate Matching, and Multi-Candidate Evidence Comparison.
 *
 * Security & Ethics Guarantees:
 * - Enforces VERIFIED RecruiterOrganization + scoped RecruiterMembership.
 * - Queries ONLY CandidateVisibility.discoverability === 'RECRUITER_DISCOVERABLE'
 *   with revokedOrganizationIds excluding the querying org.
 * - Never grants Gemini direct DB access or exposes private contact details (email/phone).
 * - Uses deterministic scoring exclusively over disclosed technical evidence (no protected traits).
 * - Writes audit logs for all recruiter AI executions.
 */

const mongoose = require('mongoose');
const InstitutionMembership = require('../../identity/models/InstitutionMembership');
const User = require('../../identity/models/User');
const { CandidateVisibility, CandidateShortlist, JobOpportunity } = require('../../recruitment/models');
const candidateDiscoveryService = require('../../recruitment/services/candidateDiscoveryService');
const adminSettingsService = require('../../rbac/services/adminSettingsService');
const auditService = require('../../rbac/auditService');
const { AIConversation, AIMessage } = require('../models');
const {
  parseRecruiterQueryPrompt,
  explainCandidatesPrompt,
  compareCandidatesPrompt
} = require('../prompts/recruiterPrompts');
const { orchestrateStructuredAi } = require('./aiOrchestrator');
const { compareAuthorizedCandidates } = require('./recommendationService');
const { createHttpError } = require('./aiPermissionService');
const { getAiProviderStatus } = require('../providers/geminiProvider');

const KNOWN_SKILL_LEXICON = [
  'javascript',
  'typescript',
  'react',
  'node.js',
  'nodejs',
  'express',
  'mongodb',
  'postgresql',
  'sql',
  'mysql',
  'python',
  'django',
  'flask',
  'fastapi',
  'java',
  'spring boot',
  'spring',
  'c++',
  'c',
  'go',
  'rust',
  'docker',
  'kubernetes',
  'aws',
  'gcp',
  'azure',
  'graphql',
  'redis',
  'next.js',
  'tailwind',
  'git',
  'linux',
  'machine learning',
  'data structures',
  'algorithms'
];

const RECRUITER_REVIEW_NOTICE =
  'AI Talent Intelligence summarizes disclosed Career Passport evidence only. Missing optional sections are never penalized, private contacts remain hidden without candidate consent, and final hiring decisions require human review.';

const parsePromptDeterministically = (rawPrompt) => {
  const text = String(rawPrompt || '').trim();
  const lower = text.toLowerCase();

  const skills = [];
  for (const skill of KNOWN_SKILL_LEXICON) {
    const escaped = skill.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(`(^|[^a-z0-9])${escaped}([^a-z0-9]|$)`, 'i');
    if (regex.test(lower)) {
      const normalized = skill === 'nodejs' ? 'node.js' : skill;
      if (!skills.includes(normalized)) skills.push(normalized);
    }
  }

  let minProjects = 0;
  const projMatch = lower.match(/(?:at least\s+|min(?:imum)?\s+)?(\d+|one|two|three|four)\s+(?:relevant\s+)?projects?/i);
  if (projMatch) {
    const wordMap = { one: 1, two: 2, three: 3, four: 4 };
    const n = Number(projMatch[1]) || wordMap[projMatch[1].toLowerCase()] || 0;
    if (n > 0) minProjects = Math.min(n, 10);
  }

  let graduationYear = null;
  const yearMatch = lower.match(/\b(202[4-9]|203[0-5])\b/);
  if (yearMatch) graduationYear = Number(yearMatch[1]);

  let minExperienceYears = 0;
  const expMatch = lower.match(/(\d+)\+?\s*(?:years?|yrs?)\s+(?:of\s+)?experience/i);
  if (expMatch) minExperienceYears = Math.min(Number(expMatch[1]) || 0, 20);

  const wantsStrongCoding =
    /coding\s+activity|problem\s+solving|competitive\s+coding|dsa|algorithms|leetcode/i.test(lower);
  const minCodingSolved = wantsStrongCoding ? 1 : 0;
  const hasAchievements = /achievement|award|hackathon|winner|rank|finalist/i.test(lower);
  const finalYearHint = /final[-\s]?year|senior|graduating/i.test(lower);

  const educationKeywords = [];
  if (/computer\s+science|\bcs\b|\bcse\b/i.test(lower)) educationKeywords.push('computer science');
  if (/engineering|b\.?tech|b\.?e\b|bachelor|master/i.test(lower)) educationKeywords.push('engineering');

  return {
    skills,
    minProjects,
    graduationYear,
    minExperienceYears,
    minCodingSolved,
    hasAchievements,
    finalYearHint,
    educationKeywords
  };
};

const mergeCriteriaWithRefinement = (base = {}, delta = {}) => ({
  skills: [
    ...new Set([
      ...(Array.isArray(base.skills) ? base.skills : []),
      ...(Array.isArray(delta.skills) ? delta.skills : [])
    ])
  ].slice(0, 15),
  minProjects: Math.max(Number(base.minProjects) || 0, Number(delta.minProjects) || 0),
  graduationYear: delta.graduationYear || base.graduationYear || null,
  minExperienceYears: Math.max(Number(base.minExperienceYears) || 0, Number(delta.minExperienceYears) || 0),
  minCodingSolved: Math.max(Number(base.minCodingSolved) || 0, Number(delta.minCodingSolved) || 0),
  hasAchievements: Boolean(base.hasAchievements || delta.hasAchievements),
  finalYearHint: Boolean(base.finalYearHint || delta.finalYearHint),
  educationKeywords: [
    ...new Set([
      ...(Array.isArray(base.educationKeywords) ? base.educationKeywords : []),
      ...(Array.isArray(delta.educationKeywords) ? delta.educationKeywords : [])
    ])
  ].slice(0, 5)
});

const sanitizeCriteria = (raw = {}, fallback = {}) => ({
  skills: Array.isArray(raw.skills)
    ? [...new Set(raw.skills.map((s) => String(s || '').trim().toLowerCase()).filter(Boolean))].slice(0, 15)
    : fallback.skills || [],
  minProjects:
    Number.isFinite(Number(raw.minProjects)) && Number(raw.minProjects) > 0
      ? Math.min(Number(raw.minProjects), 10)
      : fallback.minProjects || 0,
  graduationYear:
    Number.isInteger(Number(raw.graduationYear)) && Number(raw.graduationYear) >= 2000
      ? Number(raw.graduationYear)
      : fallback.graduationYear || null,
  minExperienceYears:
    Number.isFinite(Number(raw.minExperienceYears)) && Number(raw.minExperienceYears) > 0
      ? Math.min(Number(raw.minExperienceYears), 20)
      : fallback.minExperienceYears || 0,
  minCodingSolved:
    Number.isFinite(Number(raw.minCodingSolved)) && Number(raw.minCodingSolved) > 0
      ? Math.min(Number(raw.minCodingSolved), 200)
      : fallback.minCodingSolved || 0,
  hasAchievements:
    raw.hasAchievements !== undefined ? Boolean(raw.hasAchievements) : Boolean(fallback.hasAchievements),
  finalYearHint:
    raw.finalYearHint !== undefined ? Boolean(raw.finalYearHint) : Boolean(fallback.finalYearHint),
  educationKeywords: Array.isArray(raw.educationKeywords)
    ? raw.educationKeywords.map((s) => String(s || '').trim().toLowerCase()).filter(Boolean).slice(0, 5)
    : fallback.educationKeywords || []
});

const scoreAuthorizedCandidate = ({
  user,
  visibility,
  codingStats,
  institutions,
  criteria,
  savedSet
}) => {
  const sharing = visibility.sharing || {};
  const cp = user.careerProfile || {};

  // Hard deterministic eligibility checks strictly over disclosed sections
  if (criteria.graduationYear && sharing.education !== false) {
    if (cp.graduationYear && cp.graduationYear !== criteria.graduationYear) {
      return null;
    }
  }
  if (criteria.minExperienceYears > 0 && sharing.basicProfile !== false) {
    if ((cp.experienceYears || 0) < criteria.minExperienceYears) {
      return null;
    }
  }
  if (criteria.minProjects > 0 && sharing.projects !== false) {
    if ((cp.projects || []).length < criteria.minProjects) {
      return null;
    }
  }

  const candidateSkills = sharing.skills !== false ? cp.skills || [] : [];
  const candidateSkillsLower = candidateSkills.map((s) => s.toLowerCase());
  const projectTechsLower =
    sharing.projects !== false
      ? (cp.projects || []).flatMap((p) => (p.techStack || []).map((t) => t.toLowerCase()))
      : [];
  const combinedTechSet = new Set([...candidateSkillsLower, ...projectTechsLower]);

  const matchingSkills = [];
  const missingRequiredSkills = [];

  for (const reqSkill of criteria.skills || []) {
    const matched = Array.from(combinedTechSet).some(
      (s) => s.includes(reqSkill) || reqSkill.includes(s)
    );
    if (matched) matchingSkills.push(reqSkill);
    else missingRequiredSkills.push(reqSkill);
  }

  let skillScore = 50;
  if ((criteria.skills || []).length > 0) {
    skillScore = Math.round((matchingSkills.length / criteria.skills.length) * 55);
  } else {
    skillScore = candidateSkills.length > 0 ? 45 : 30;
  }

  const disclosedProjects = sharing.projects !== false ? cp.projects || [] : [];
  const relevantProjects = disclosedProjects.filter((proj) => {
    if ((criteria.skills || []).length === 0) return true;
    const text = `${proj.title} ${proj.description} ${(proj.techStack || []).join(' ')}`.toLowerCase();
    return criteria.skills.some((reqSkill) => text.includes(reqSkill));
  });
  const projectScore =
    disclosedProjects.length > 0
      ? Math.min(20, relevantProjects.length * 8 + disclosedProjects.length * 3)
      : 8;

  const solvedCount = sharing.codingActivity !== false ? codingStats?.totalSolved || 0 : 0;
  const codingScore = Math.min(15, solvedCount * 3 + (solvedCount > 0 ? 4 : 3));

  const disclosedAchievements = sharing.achievements !== false ? cp.achievements || [] : [];
  const achievementScore = disclosedAchievements.length > 0 ? Math.min(10, disclosedAchievements.length * 4 + 2) : 4;

  const totalScore = Math.min(99, Math.max(15, skillScore + projectScore + codingScore + achievementScore));

  const evidence = [];
  if (matchingSkills.length > 0) {
    evidence.push(`Disclosed matching skills: ${matchingSkills.join(', ')}`);
  }
  if (relevantProjects.length > 0) {
    evidence.push(`Relevant projects: ${relevantProjects.slice(0, 3).map((p) => p.title).join(', ')}`);
  }
  if (sharing.codingActivity !== false && solvedCount > 0) {
    evidence.push(`SpaceOne Coding Arena: ${solvedCount} accepted problem(s)`);
  }
  if (disclosedAchievements.length > 0) {
    evidence.push(`Achievements: ${disclosedAchievements.slice(0, 2).map((a) => a.title).join(', ')}`);
  }
  if (criteria.educationKeywords?.length > 0 && sharing.education !== false) {
    const eduText = (cp.education || [])
      .map((e) => `${e.degree} ${e.fieldOfStudy} ${e.institution}`)
      .join(' ')
      .trim();
    if (eduText) evidence.push(`Education: ${eduText.slice(0, 140)}`);
  }

  const explanationParts = [];
  if (matchingSkills.length > 0) {
    explanationParts.push(`Matches ${matchingSkills.length}/${criteria.skills.length || matchingSkills.length} target skills (${matchingSkills.join(', ')}).`);
  } else if ((criteria.skills || []).length > 0) {
    explanationParts.push(`Missing specified skills (${missingRequiredSkills.join(', ')}) in currently disclosed sections.`);
  }
  if (relevantProjects.length > 0) {
    explanationParts.push(`Demonstrates hands-on implementation across ${relevantProjects.length} disclosed project(s).`);
  }
  if (sharing.codingActivity !== false && solvedCount > 0) {
    explanationParts.push(`Verified ${solvedCount} Coding Arena solution(s).`);
  }

  const card = candidateDiscoveryService.projectCandidateCard({
    user,
    visibility,
    codingStats,
    institutions,
    savedSet
  });

  return {
    candidate: card,
    matchPercentage: totalScore,
    matchingSkills,
    missingRequiredSkills,
    relevantProjects: relevantProjects.slice(0, 3).map((p) => ({
      title: p.title,
      techStack: p.techStack || []
    })),
    relevantAchievements: disclosedAchievements.slice(0, 3).map((a) => ({
      title: a.title,
      issuer: a.issuer || ''
    })),
    evidence,
    explanation: explanationParts.join(' ') || 'Matches general discoverable talent pool criteria.',
    scoreBreakdown: {
      skills: skillScore,
      projects: projectScore,
      codingActivity: codingScore,
      achievements: achievementScore
    }
  };
};

const fetchAuthorizedDiscoverableCandidates = async ({
  recruitmentScope = null,
  organizationId = null,
  candidateIdsFilter = null
}) => {
  const effectiveOrgId = recruitmentScope?.organizationId || organizationId || null;
  const visQuery = {
    discoverability: 'RECRUITER_DISCOVERABLE',
    ...(effectiveOrgId ? { revokedOrganizationIds: { $ne: effectiveOrgId } } : {}),
    ...(Array.isArray(candidateIdsFilter) ? { userId: { $in: candidateIdsFilter } } : {})
  };

  if (recruitmentScope?.mode === 'INSTITUTION_SCOPED') {
    const authInstIds = (recruitmentScope.authorizedInstitutionIds || []).filter((id) =>
      mongoose.isValidObjectId(id)
    );
    if (authInstIds.length === 0) {
      return { visMap: new Map(), users: [], savedSet: new Set(), statsMaps: { codingMap: new Map(), institutionMap: new Map() } };
    }
    const instStudents = await InstitutionMembership.find({
      institutionId: { $in: authInstIds },
      role: 'STUDENT',
      status: 'ACTIVE'
    })
      .select('userId')
      .lean();
    const allowedIds = instStudents.map((s) => s.userId);
    if (allowedIds.length === 0) {
      return { visMap: new Map(), users: [], savedSet: new Set(), statsMaps: { codingMap: new Map(), institutionMap: new Map() } };
    }
    visQuery.userId = Array.isArray(candidateIdsFilter)
      ? { $in: allowedIds.filter((id) => candidateIdsFilter.some((f) => String(f) === String(id))) }
      : { $in: allowedIds };
    visQuery.discoverability = { $in: ['RECRUITER_DISCOVERABLE', 'INSTITUTION_ONLY'] };
  }

  const visibilities = await CandidateVisibility.find(visQuery).lean();
  if (visibilities.length === 0) {
    return { visMap: new Map(), users: [], savedSet: new Set(), statsMaps: { codingMap: new Map(), institutionMap: new Map() } };
  }

  const visMap = new Map(visibilities.map((v) => [v.userId.toString(), v]));
  const candidateIds = visibilities.map((v) => v.userId);

  // Strictly project non-contact fields (NEVER email or phone)
  const [users, savedDocs, statsMaps] = await Promise.all([
    User.find({ _id: { $in: candidateIds }, status: 'ACTIVE' })
      .select('name avatarUrl bio careerProfile.headline careerProfile.location careerProfile.graduationYear careerProfile.experienceYears careerProfile.skills careerProfile.education careerProfile.projects careerProfile.achievements')
      .lean(),
    effectiveOrgId
      ? CandidateShortlist.find({ organizationId: effectiveOrgId, candidateId: { $in: candidateIds } })
          .select('candidateId')
          .lean()
      : Promise.resolve([]),
    candidateDiscoveryService.buildCandidateStatsMaps(candidateIds)
  ]);

  const savedSet = new Set(savedDocs.map((s) => s.candidateId.toString()));
  return { visMap, users, savedSet, statsMaps };
};

const searchTalentWithAi = async ({
  recruitmentScope = null,
  organizationId = null,
  prompt,
  previousCriteria = null,
  conversationId = null,
  limit = 10,
  actor,
  ipAddress = '',
  trackProviderResult = null
}) => {
  const cleanPrompt = typeof prompt === 'string' ? prompt.trim() : '';
  if (cleanPrompt.length < 5 || cleanPrompt.length > 800) {
    throw createHttpError('Please enter a search requirement between 5 and 800 characters', 400);
  }

  const settings = await adminSettingsService.getOrCreateSettings();
  if (settings?.recruitmentSettings?.aiTalentSearchEnabled === false) {
    throw createHttpError('AI Talent Intelligence is currently disabled by platform administrators', 403);
  }

  const geminiStatus = getAiProviderStatus();
  const baseDeterministic = parsePromptDeterministically(cleanPrompt);
  const combinedFallback = previousCriteria
    ? mergeCriteriaWithRefinement(sanitizeCriteria(previousCriteria, {}), baseDeterministic)
    : baseDeterministic;

  let parsedCriteria = combinedFallback;
  let aiMode = 'DETERMINISTIC';

  if (geminiStatus.ready) {
    const parsePrompt = parseRecruiterQueryPrompt({ prompt: cleanPrompt, previousCriteria });
    const parseRes = await orchestrateStructuredAi({
      feature: 'RECRUITER_SEARCH',
      verifiedData: { query: cleanPrompt },
      promptSpec: parsePrompt,
      timeoutMs: 6500,
      trackProviderResult
    });
    if (parseRes.envelope.aiInsights) {
      parsedCriteria = sanitizeCriteria(parseRes.envelope.aiInsights, combinedFallback);
      if (previousCriteria) {
        parsedCriteria = mergeCriteriaWithRefinement(sanitizeCriteria(previousCriteria, {}), parsedCriteria);
      }
      aiMode = 'GEMINI_HYBRID';
    }
  }

  const effectiveOrgId = recruitmentScope?.organizationId || organizationId || null;
  const { visMap, users, savedSet, statsMaps } = await fetchAuthorizedDiscoverableCandidates({
    recruitmentScope,
    organizationId: effectiveOrgId
  });
  const scored = [];

  for (const user of users) {
    const uid = user._id.toString();
    const vis = visMap.get(uid);
    if (!vis) continue;
    const item = scoreAuthorizedCandidate({
      user,
      visibility: vis,
      codingStats: statsMaps.codingMap.get(uid) || { totalSolved: 0 },
      institutions: statsMaps.institutionMap.get(uid) || [],
      criteria: parsedCriteria,
      savedSet
    });
    if (item) scored.push(item);
  }

  scored.sort((a, b) => b.matchPercentage - a.matchPercentage);
  const topResults = scored.slice(0, Math.min(Math.max(Number(limit) || 10, 1), 25));

  if (geminiStatus.ready && topResults.length > 0) {
    const summaryInput = topResults.slice(0, 6).map((r) => ({
      candidateId: r.candidate.id,
      matchPercentage: r.matchPercentage,
      matchingSkills: r.matchingSkills,
      missingRequiredSkills: r.missingRequiredSkills,
      evidence: r.evidence
    }));

    const explainRes = await orchestrateStructuredAi({
      feature: 'RECRUITER_SEARCH',
      verifiedData: { query: cleanPrompt, resultCount: topResults.length },
      promptSpec: explainCandidatesPrompt({ query: cleanPrompt, candidates: summaryInput }),
      timeoutMs: 7000,
      trackProviderResult
    });

    if (explainRes.envelope.aiInsights?.explanations) {
      for (const item of topResults) {
        const aiText = explainRes.envelope.aiInsights.explanations[item.candidate.id];
        if (typeof aiText === 'string' && aiText.trim()) {
          item.explanation = aiText.trim().slice(0, 500);
        }
      }
      aiMode = 'GEMINI_HYBRID';
    }
  }

  let activeConvId = conversationId || null;
  if (actor?._id) {
    const expiresAt = new Date(Date.now() + 90 * 24 * 60 * 60 * 1000);
    if (activeConvId && mongoose.isValidObjectId(activeConvId)) {
      const conv = await AIConversation.findOne({ _id: activeConvId, userId: actor._id, organizationId: effectiveOrgId });
      if (!conv) activeConvId = null;
    } else {
      activeConvId = null;
    }
    if (!activeConvId) {
      const created = await AIConversation.create({
        userId: actor._id,
        organizationId: effectiveOrgId,
        feature: 'RECRUITER_SEARCH',
        title: cleanPrompt.slice(0, 100),
        expiresAt
      });
      activeConvId = created._id;
    }
    await AIMessage.create({
      conversationId: activeConvId,
      userId: actor._id,
      role: 'user',
      content: cleanPrompt,
      structuredData: parsedCriteria,
      expiresAt
    });
  }

  await auditService.recordAuditEvent({
    actorId: actor._id,
    action: 'recruitment.ai_search.executed',
    ipAddress,
    status: 'SUCCESS',
    metadata: {
      organizationId: effectiveOrgId ? String(effectiveOrgId) : null,
      aiMode,
      resultCount: topResults.length
    }
  });

  return {
    conversationId: activeConvId ? String(activeConvId) : null,
    query: cleanPrompt,
    parsedCriteria,
    aiMode,
    geminiStatus,
    humanReviewNotice: RECRUITER_REVIEW_NOTICE,
    results: topResults
  };
};

const matchCandidatesForOpportunity = async ({
  recruitmentScope = null,
  organizationId = null,
  opportunityId,
  limit = 12,
  actor,
  ipAddress = '',
  trackProviderResult = null
}) => {
  if (!opportunityId || !mongoose.isValidObjectId(opportunityId)) {
    throw createHttpError('Valid opportunityId is required', 400);
  }
  const effectiveOrgId = recruitmentScope?.organizationId || organizationId || null;
  const oppFilter = { _id: opportunityId };
  if (recruitmentScope?.mode === 'INSTITUTION_SCOPED') {
    oppFilter.ownerInstitutionId = { $in: recruitmentScope.authorizedInstitutionIds || [] };
  } else if (!recruitmentScope || recruitmentScope.mode === 'RECRUITER_ORG_SCOPED' || effectiveOrgId) {
    oppFilter.organizationId = effectiveOrgId;
  }
  const opportunity = await JobOpportunity.findOne(oppFilter).lean();
  if (!opportunity) {
    throw createHttpError('Opportunity not found inside your authorized scope', 404);
  }

  const criteria = sanitizeCriteria(
    {
      skills: [
        ...(opportunity.requiredSkills || []),
        ...(opportunity.preferredSkills || [])
      ],
      graduationYear: opportunity.minGraduationYear || null
    },
    {}
  );

  const { visMap, users, savedSet, statsMaps } = await fetchAuthorizedDiscoverableCandidates({
    recruitmentScope,
    organizationId: effectiveOrgId
  });
  const scored = [];
  for (const user of users) {
    const uid = user._id.toString();
    const vis = visMap.get(uid);
    if (!vis) continue;
    const item = scoreAuthorizedCandidate({
      user,
      visibility: vis,
      codingStats: statsMaps.codingMap.get(uid) || { totalSolved: 0 },
      institutions: statsMaps.institutionMap.get(uid) || [],
      criteria,
      savedSet
    });
    if (item) scored.push(item);
  }

  scored.sort((a, b) => b.matchPercentage - a.matchPercentage);
  const topResults = scored.slice(0, Math.min(Math.max(Number(limit) || 12, 1), 25));

  const verifiedData = {
    opportunity: {
      id: String(opportunity._id),
      title: opportunity.title,
      opportunityType: opportunity.opportunityType,
      requiredSkills: opportunity.requiredSkills || [],
      preferredSkills: opportunity.preferredSkills || []
    },
    criteria,
    matches: topResults
  };

  let envelope = null;
  if (topResults.length > 0) {
    const promptSpec = explainCandidatesPrompt({
      query: `Opportunity: ${opportunity.title}. Required skills: ${(opportunity.requiredSkills || []).join(', ')}`,
      candidates: topResults.slice(0, 6).map((r) => ({
        candidateId: r.candidate.id,
        matchPercentage: r.matchPercentage,
        matchingSkills: r.matchingSkills,
        missingRequiredSkills: r.missingRequiredSkills,
        evidence: r.evidence
      }))
    });
    const res = await orchestrateStructuredAi({
      feature: 'RECRUITER_MATCH',
      verifiedData,
      promptSpec,
      disclaimer: RECRUITER_REVIEW_NOTICE,
      trackProviderResult
    });
    envelope = res.envelope;
    if (envelope.aiInsights?.explanations) {
      for (const item of topResults) {
        const aiText = envelope.aiInsights.explanations[item.candidate.id];
        if (typeof aiText === 'string' && aiText.trim()) item.explanation = aiText.trim().slice(0, 500);
      }
    }
  } else {
    envelope = {
      verifiedData,
      aiInsights: null,
      aiMeta: {
        provider: 'gemini',
        model: getAiProviderStatus().model,
        source: 'DETERMINISTIC_ONLY',
        status: 'OK',
        generatedAt: new Date().toISOString(),
        disclaimer: RECRUITER_REVIEW_NOTICE,
        notice: 'No discoverable candidates currently match this opportunity.'
      }
    };
  }

  await auditService.recordAuditEvent({
    actorId: actor._id,
    action: 'recruitment.ai_opportunity_match.executed',
    ipAddress,
    status: 'SUCCESS',
    metadata: {
      organizationId: String(organizationId),
      opportunityId: String(opportunity._id),
      resultCount: topResults.length
    }
  });

  return envelope;
};

const compareCandidatesForRecruiter = async ({
  recruitmentScope = null,
  organizationId = null,
  candidateIds = [],
  opportunityId = null,
  requiredSkills = [],
  actor,
  ipAddress = '',
  trackProviderResult = null
}) => {
  const validIds = [...new Set((candidateIds || []).filter((id) => mongoose.isValidObjectId(id)))];
  if (validIds.length < 2 || validIds.length > 5) {
    throw createHttpError('Please select between 2 and 5 valid candidate IDs to compare.', 400);
  }

  let criteriaSkills = Array.isArray(requiredSkills)
    ? requiredSkills.map((s) => String(s || '').trim().toLowerCase()).filter(Boolean)
    : [];
  let targetTitle = 'Custom Candidate Comparison';
  const effectiveOrgId = recruitmentScope?.organizationId || organizationId || null;

  if (opportunityId) {
    if (!mongoose.isValidObjectId(opportunityId)) {
      throw createHttpError('Invalid opportunityId', 400);
    }
    const oppFilter = { _id: opportunityId };
    if (recruitmentScope?.mode === 'INSTITUTION_SCOPED') {
      oppFilter.ownerInstitutionId = { $in: recruitmentScope.authorizedInstitutionIds || [] };
    } else if (!recruitmentScope || recruitmentScope.mode === 'RECRUITER_ORG_SCOPED' || effectiveOrgId) {
      oppFilter.organizationId = effectiveOrgId;
    }
    const opp = await JobOpportunity.findOne(oppFilter).lean();
    if (!opp) {
      throw createHttpError('Opportunity not found inside your authorized scope', 404);
    }
    targetTitle = opp.title;
    criteriaSkills = [...new Set([...criteriaSkills, ...(opp.requiredSkills || []).map((s) => s.toLowerCase())])];
  }

  const { visMap, users, savedSet, statsMaps } = await fetchAuthorizedDiscoverableCandidates({
    recruitmentScope,
    organizationId: effectiveOrgId,
    candidateIdsFilter: validIds
  });

  if (users.length < 2) {
    throw createHttpError(
      'Fewer than 2 selected candidates are discoverable or have active consent for your organization.',
      403
    );
  }

  const criteria = sanitizeCriteria({ skills: criteriaSkills }, {});
  const scored = [];
  for (const user of users) {
    const uid = user._id.toString();
    const vis = visMap.get(uid);
    if (!vis) continue;
    const item = scoreAuthorizedCandidate({
      user,
      visibility: vis,
      codingStats: statsMaps.codingMap.get(uid) || { totalSolved: 0 },
      institutions: statsMaps.institutionMap.get(uid) || [],
      criteria,
      savedSet
    });
    if (item) scored.push(item);
  }

  const matrix = compareAuthorizedCandidates(scored, criteria.skills);
  const verifiedData = {
    title: targetTitle,
    ...matrix
  };

  const promptSpec = compareCandidatesPrompt({
    criteriaSummary: { targetTitle, requiredSkills: criteria.skills },
    candidateRows: matrix.candidates.map((c) => ({
      candidateId: c.candidateId,
      name: c.name,
      matchPercentage: c.matchPercentage,
      matchingSkills: c.matchingSkills,
      missingRequiredSkills: c.missingRequiredSkills,
      codingSolved: c.codingSolved,
      projectsCount: c.projectsCount,
      evidence: c.evidence
    }))
  });

  const { envelope } = await orchestrateStructuredAi({
    feature: 'RECRUITER_COMPARE',
    verifiedData,
    promptSpec,
    disclaimer: RECRUITER_REVIEW_NOTICE,
    trackProviderResult
  });

  await auditService.recordAuditEvent({
    actorId: actor._id,
    action: 'recruitment.ai_compare.executed',
    ipAddress,
    status: 'SUCCESS',
    metadata: {
      organizationId: String(organizationId),
      candidateCount: scored.length
    }
  });

  return envelope;
};

module.exports = {
  RECRUITER_REVIEW_NOTICE,
  parsePromptDeterministically,
  searchTalentWithAi,
  matchCandidatesForOpportunity,
  compareCandidatesForRecruiter
};
