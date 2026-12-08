/**
 * AI-Powered Skill Intelligence & Personalized Roadmap Service
 *
 * Strictly separates deterministic fact/metric calculation from centralized AI interpretation:
 * - Deterministic layer computes unique solved problems per platform (never summing incomparable counts),
 *   contest history, GitHub repository metadata, course completion, exam averages, and SkillEvidence.
 * - Centralized AI layer (`aiGateway` + `aiOrchestrator`) interprets only verified facts and must not
 *   invent metrics, verification statuses, courses, or URLs.
 * - Keeps historical SkillAnalysis records to surface progress over time.
 */

const crypto = require('crypto');
const mongoose = require('mongoose');
const { SkillAnalysis, SkillEvidence, LearningRoadmap } = require('../models');
const { loadStudentCareerContext } = require('../../ai/services/contextService');
const { computeStudentSkillIntelligence, rankCatalogCourses } = require('../../ai/services/recommendationService');
const { matchVerifiedExternalResources } = require('../../ai/data/verifiedExternalResources');
const { runThroughGateway } = require('../../ai/services/aiGateway');
const { orchestrateStructuredAi } = require('../../ai/services/aiOrchestrator');
const { skillAnalysisPrompt, roadmapGenerationPrompt } = require('../../ai/prompts/careerCoachPrompts');
const { extractSkillEvidenceRecords } = require('./normalizationService');
const { matchTaxonomySkill } = require('./skillTaxonomy');
const { markAnalysisCompleted } = require('./continuousImprovementService');
const { PROVIDERS, PROVENANCE, createHttpError } = require('../utils/provenance');
const { buildSpaceOneCalendarFromSubmissions } = require('../utils/activityCalendarBuilder');

const computeComprehensiveSkillAnalysis = (ctx) => {
  const userId = ctx?.user?.id || null;
  const arenaIntel = computeStudentSkillIntelligence(ctx);
  const snapshotsByProvider = ctx?.latestSnapshotByProvider instanceof Map ? ctx.latestSnapshotByProvider : new Map();
  const connections = Array.isArray(ctx?.profileConnections) ? ctx.profileConnections : [];
  const cp = ctx?.user?.careerProfile || {};
  const catalogProblems = Array.isArray(ctx?.catalogProblems) ? ctx.catalogProblems : [];

  const ghSnap = snapshotsByProvider.get(PROVIDERS.GITHUB);
  const cfSnap = snapshotsByProvider.get(PROVIDERS.CODEFORCES);
  const evidenceRecords = extractSkillEvidenceRecords({ userId, ctx });

  // Track analyzed sources with explicit provenance
  const analyzedSources = [
    {
      source: 'spaceone_coding',
      label: 'SpaceOne Coding Arena',
      provenance: PROVENANCE.SPACEONE_INTERNAL,
      hasData: arenaIntel.totalSubmissions > 0
    },
    {
      source: 'spaceone_learning',
      label: 'SpaceOne Courses & Assessments',
      provenance: PROVENANCE.SPACEONE_INTERNAL,
      hasData: arenaIntel.enrolledCourseCount > 0 || (ctx?.examEvals || []).length > 0
    },
    {
      source: 'professional_profile',
      label: 'Career Passport Professional Profile',
      provenance: PROVENANCE.USER_PROVIDED,
      hasData: Boolean(cp.headline || (cp.skills || []).length > 0 || (cp.projects || []).length > 0 || (cp.experience || []).length > 0)
    }
  ];

  for (const conn of connections) {
    analyzedSources.push({
      source: conn.provider,
      label: conn.provider.charAt(0).toUpperCase() + conn.provider.slice(1),
      provenance:
        conn.connectionMethod === 'MANUAL_URL'
          ? conn.manualStats?.reportedSolvedCount != null || conn.manualStats?.reportedRating != null
            ? PROVENANCE.USER_REPORTED
            : PROVENANCE.USER_PROVIDED
          : conn.provider === PROVIDERS.LINKEDIN
            ? PROVENANCE.OAUTH_PROFILE
            : PROVENANCE.OFFICIAL_API,
      ownershipStatus: conn.ownershipStatus,
      hasData: conn.connectionMethod !== 'MANUAL_URL' || Boolean(conn.profileUrl)
    });
  }

  // Group extracted evidence by canonical skill name
  const skillBuckets = new Map();
  for (const ev of evidenceRecords) {
    if (!skillBuckets.has(ev.skill)) {
      skillBuckets.set(ev.skill, {
        skill: ev.skill,
        category: ev.category,
        sources: new Set(),
        evidences: [],
        highestConfidence: 'LOW',
        verifiedApiOrInternalCount: 0
      });
    }
    const bucket = skillBuckets.get(ev.skill);
    bucket.sources.add(ev.sourceProvider);
    bucket.evidences.push(ev.evidenceDescription);
    if ([PROVENANCE.OFFICIAL_API, PROVENANCE.SPACEONE_INTERNAL].includes(ev.provenance)) {
      bucket.verifiedApiOrInternalCount += 1;
    }
    if (ev.confidence === 'HIGH' || (ev.confidence === 'MEDIUM' && bucket.highestConfidence === 'LOW')) {
      bucket.highestConfidence = ev.confidence;
    }
  }

  const skillAssessments = [];
  const strengths = [];

  for (const bucket of skillBuckets.values()) {
    const isDemonstrated = bucket.verifiedApiOrInternalCount > 0 && bucket.highestConfidence !== 'LOW';
    const status = isDemonstrated ? 'DEMONSTRATED' : 'EMERGING';
    const sourcesList = Array.from(bucket.sources);
    const assessment = {
      skill: bucket.skill,
      category: bucket.category,
      status,
      confidence: bucket.highestConfidence,
      sources: sourcesList,
      evidenceSummary: bucket.evidences[0] || ''
    };
    skillAssessments.push(assessment);

    if (isDemonstrated || (bucket.verifiedApiOrInternalCount > 0 && bucket.sources.size >= 2)) {
      strengths.push({
        skill: bucket.skill,
        category: bucket.category,
        evidence: bucket.evidences.slice(0, 2).join(' '),
        sources: sourcesList,
        confidence: bucket.highestConfidence
      });
    }
  }

  // Deterministic DSA & Development gap detection with explicit evidence & confidence
  const improvementAreas = [];
  const insufficientEvidence = [];
  const limitations = [
    'Metrics from SpaceOne Coding Arena, Codeforces, GitHub, and user-reported profiles are kept separate and never added together.'
  ];

  const cfUniqueSolved = Number(cfSnap?.metrics?.uniqueSolvedCount) || 0;
  const cfTagCounts = cfSnap?.metrics?.tagSolvedCounts || {};
  const cfGraphSolved = Number(cfTagCounts.graphs) || Number(cfTagCounts['dfs and similar']) || 0;
  const cfDpSolved = Number(cfTagCounts.dp) || 0;
  const arenaGraphSolved = (arenaIntel.codingStrengths || []).find((s) => s.topic.includes('graph'))?.accepted || 0;
  const arenaDpSolved = (arenaIntel.codingStrengths || []).find((s) => s.topic.includes('dp') || s.topic.includes('dynamic'))?.accepted || 0;

  if (arenaIntel.solvedCount < 3 && cfUniqueSolved < 10) {
    insufficientEvidence.push({
      skill: 'Competitive & Algorithmic Problem Solving',
      category: 'DSA',
      reason: 'Limited accepted problem submissions recorded across Codeforces and SpaceOne Coding Arena.',
      sourcesChecked: ['spaceone_coding', ...(cfSnap ? ['codeforces'] : [])]
    });
    improvementAreas.push({
      skill: 'Problem Solving & Core DSA',
      category: 'DSA',
      observation: 'Insufficient solved problem volume to establish strong DSA proficiency.',
      evidence: `SpaceOne Arena shows ${arenaIntel.solvedCount} unique solved problem(s); Codeforces snapshot shows ${cfUniqueSolved} unique solved problem(s).`,
      sourcePlatform: cfSnap ? 'SpaceOne Coding Arena & Codeforces' : 'SpaceOne Coding Arena',
      confidence: 'LOW',
      recommendedAction: 'Solve 5–8 foundational problems covering Arrays, Strings, Sorting, and Hashing in SpaceOne Coding Arena.'
    });
  }

  if (cfGraphSolved < 3 && arenaGraphSolved < 2) {
    improvementAreas.push({
      skill: 'Graphs',
      category: 'DSA',
      observation: 'Limited evidence of graph traversal and shortest-path problem solving.',
      evidence: `Only ${arenaGraphSolved} accepted graph problem(s) in SpaceOne Arena and ${cfGraphSolved} unique solved graph problem(s) on Codeforces.`,
      sourcePlatform: cfSnap ? 'Codeforces & SpaceOne Coding Arena' : 'SpaceOne Coding Arena',
      confidence: cfUniqueSolved + arenaIntel.solvedCount >= 5 ? 'MEDIUM' : 'LOW',
      recommendedAction: 'Study BFS, DFS, connected components, and shortest paths (Dijkstra / Bellman-Ford) and practice 3 medium graph tasks.'
    });
  }

  if (cfDpSolved < 3 && arenaDpSolved < 2 && (cfUniqueSolved + arenaIntel.solvedCount >= 3)) {
    improvementAreas.push({
      skill: 'Dynamic Programming',
      category: 'DSA',
      observation: 'Low demonstrated coverage of state-transition and memoization problems.',
      evidence: `Codeforces shows ${cfDpSolved} DP problem(s) and SpaceOne Arena shows ${arenaDpSolved} accepted DP problem(s).`,
      sourcePlatform: cfSnap ? 'Codeforces & SpaceOne Coding Arena' : 'SpaceOne Coding Arena',
      confidence: cfUniqueSolved >= 10 ? 'MEDIUM' : 'LOW',
      recommendedAction: 'Practice 1D/2D knapsack, longest common subsequence, and state recurrence formulations.'
    });
  }

  for (const weakTopic of arenaIntel.codingWeaknesses || []) {
    const mapped = matchTaxonomySkill(weakTopic.topic);
    const label = mapped?.skill || weakTopic.topic;
    if (!improvementAreas.some((area) => area.skill.toLowerCase() === label.toLowerCase())) {
      improvementAreas.push({
        skill: label,
        category: mapped?.category || 'DSA',
        observation: `Higher non-accepted ratio observed on "${weakTopic.topic}".`,
        evidence: `${weakTopic.failed} non-accepted attempt(s) across ${weakTopic.attempts} submission(s) in SpaceOne Coding Arena.`,
        sourcePlatform: 'SpaceOne Coding Arena',
        confidence: weakTopic.attempts >= 4 ? 'MEDIUM' : 'LOW',
        recommendedAction: `Review edge cases and complexity constraints for ${label} before re-attempting.`
      });
    }
  }

  const ghReposCount = Number(ghSnap?.metrics?.nonForkRepoCount ?? ghSnap?.repositories?.length) || 0;
  const passportProjectsCount = Array.isArray(cp.projects) ? cp.projects.length : 0;
  if (ghReposCount === 0 && passportProjectsCount === 0) {
    insufficientEvidence.push({
      skill: 'Applied Software Engineering & Portfolio Projects',
      category: 'DEVELOPMENT',
      reason: 'No public GitHub repositories synced and no projects added in Career Passport.',
      sourcesChecked: ['github', 'professional_profile']
    });
    improvementAreas.push({
      skill: 'Project Development & Version Control',
      category: 'PROFESSIONAL',
      observation: 'No verifiable full-stack or backend project artifacts detected.',
      evidence: `GitHub shows ${ghReposCount} sampled non-fork repo(s); Career Passport lists ${passportProjectsCount} project(s).`,
      sourcePlatform: ghSnap ? 'GitHub & Career Passport' : 'Career Passport',
      confidence: 'LOW',
      recommendedAction: 'Build an end-to-end project with automated tests, README documentation, and clear commit history.'
    });
  } else if (ghSnap && cfUniqueSolved === 0 && arenaIntel.solvedCount === 0) {
    limitations.push('Conflicting/skewed signal: GitHub repositories are present, while algorithmic judge submissions are minimal.');
  }

  if (ghSnap) {
    limitations.push('GitHub analysis inspects public repositories only; language byte totals do not prove depth or code quality.');
  }
  const hasManual = connections.some((c) => c.connectionMethod === 'MANUAL_URL');
  if (hasManual) {
    limitations.push('Manually linked coding profiles (LeetCode/CodeChef/HackerRank) are self-reported links without automated API verification.');
  }

  // Prioritize SpaceOne catalog courses & SpaceOne Coding Arena problems
  const gapKeywords = improvementAreas.map((g) => g.skill.toLowerCase());
  const rankedCourses = rankCatalogCourses(ctx, {
    goal: `${cp.careerGoals || ''} ${gapKeywords.join(' ')}`,
    limit: 4
  });

  const enrolledOrAttemptedSet = new Set(
    (ctx?.submissions || [])
      .filter((s) => s.verdict === 'ACCEPTED')
      .map((s) => String(s.problemId))
  );

  const recommendedChallenges = catalogProblems
    .filter((p) => !enrolledOrAttemptedSet.has(String(p._id)))
    .map((p) => {
      const tagsLower = (p.tags || []).map((t) => String(t).toLowerCase());
      const matchedGap = gapKeywords.find((gk) =>
        tagsLower.some((tl) => gk.includes(tl) || tl.includes(gk.split(' ')[0]))
      );
      return {
        problemId: String(p._id),
        title: p.title,
        slug: p.slug,
        difficulty: p.difficulty,
        tags: p.tags || [],
        url: `/coding/${p.slug || p._id}`,
        reason: matchedGap
          ? `Targets your identified gap in ${matchedGap}.`
          : `Builds ${p.difficulty?.toLowerCase() || 'core'} SpaceOne Coding Arena problem-solving fluency.`,
        score: matchedGap ? 20 : 5
      };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, 5);

  const verifiedExternalResources = matchVerifiedExternalResources({
    query: `${cp.careerGoals || ''} ${gapKeywords.join(' ')}`,
    skills: strengths.map((s) => s.skill),
    gaps: gapKeywords,
    limit: 4
  });

  const projectSuggestions = [];
  if (improvementAreas.some((a) => a.category === 'DEVELOPMENT' || a.category === 'PROFESSIONAL')) {
    projectSuggestions.push(
      'Build a REST API service with JWT auth, MongoDB/PostgreSQL indexing, and integration tests.',
      'Document architecture, local setup, and benchmark trade-offs in repository README files.'
    );
  }
  if (improvementAreas.some((a) => a.category === 'DSA')) {
    projectSuggestions.push(
      'Implement a Graph Route & Shortest-Path Visualizer demonstrating BFS, DFS, and Dijkstra step-by-step.'
    );
  }
  if (projectSuggestions.length === 0) {
    projectSuggestions.push('Extend an existing flagship project with automated CI tests, caching, and load profiling.');
  }

  const verifiedSignalCount =
    strengths.filter((s) => s.confidence !== 'LOW').length +
    (ghSnap ? 1 : 0) +
    (cfUniqueSolved >= 10 ? 2 : cfUniqueSolved > 0 ? 1 : 0) +
    (arenaIntel.solvedCount >= 5 ? 2 : arenaIntel.solvedCount > 0 ? 1 : 0);

  const overallConfidence = verifiedSignalCount >= 5 ? 'HIGH' : verifiedSignalCount >= 2 ? 'MEDIUM' : 'LOW';

  const summary =
    strengths.length > 0
      ? `Identified ${strengths.length} evidence-backed skill strength(s) and ${improvementAreas.length} priority growth area(s) across ${analyzedSources.filter((s) => s.hasData).length} active data source(s). Overall evidence confidence is ${overallConfidence}.`
      : `Collected baseline data across ${analyzedSources.filter((s) => s.hasData).length} source(s). Connect GitHub or Codeforces and complete Coding Arena exercises to unlock higher-confidence assessments.`;

  const deterministicMetrics = {
    spaceoneArena: {
      uniqueSolvedCount: arenaIntel.solvedCount,
      totalSubmissions: arenaIntel.totalSubmissions,
      difficultyDistribution: arenaIntel.difficultyDistribution,
      provenance: PROVENANCE.SPACEONE_INTERNAL
    },
    spaceoneLearning: {
      enrolledCourseCount: arenaIntel.enrolledCourseCount,
      averageCourseCompletionPercent: arenaIntel.averageCourseCompletionPercent,
      provenance: PROVENANCE.SPACEONE_INTERNAL
    },
    github: ghSnap
      ? {
          username: ghSnap.metrics?.username || ghSnap.repositories?.[0]?.fullName?.split('/')[0] || '',
          publicRepoCount: ghSnap.metrics?.publicRepoCount ?? 0,
          totalStars: ghSnap.metrics?.totalStars ?? 0,
          languageRepoCounts: ghSnap.metrics?.languageRepoCounts || {},
          contributionCalendar: ghSnap.metrics?.contributionCalendar?.status === 'AVAILABLE'
            ? {
                totalContributions: ghSnap.metrics.contributionCalendar.totalContributions,
                categories: ghSnap.metrics.contributionCalendar.categories,
                hasAnyContributions: ghSnap.metrics.contributionCalendar.hasAnyContributions
              }
            : null,
          lastSyncedAt: ghSnap.capturedAt,
          provenance: PROVENANCE.OFFICIAL_API
        }
      : null,
    codeforces: cfSnap
      ? {
          currentRating: cfSnap.metrics?.currentRating ?? null,
          maxRating: cfSnap.metrics?.maxRating ?? null,
          uniqueSolvedCount: cfSnap.metrics?.uniqueSolvedCount ?? 0,
          acceptedSubmissionCount: cfSnap.metrics?.acceptedSubmissionCount ?? 0,
          contestCount: cfSnap.metrics?.contestCount ?? 0,
          submissionCalendarSummary: cfSnap.metrics?.submissionCalendarSummary || null,
          lastSyncedAt: cfSnap.capturedAt,
          provenance: PROVENANCE.OFFICIAL_API
        }
      : null,
    practiceActivity: (() => {
      const arenaCalendar = buildSpaceOneCalendarFromSubmissions({
        submissions: ctx?.submissions || [],
        problemsById: ctx?.problemsById instanceof Map ? ctx.problemsById : new Map(),
        year: null,
        timeZone: 'UTC'
      });
      return {
        spaceone: {
          activeDaysLastYear: arenaCalendar.consistency.activeDays,
          longestStreakDays: arenaCalendar.consistency.longestStreakDays,
          recent30DaySubmissions: arenaCalendar.consistency.recent30DaySubmissions,
          recent30DayAccepted: arenaCalendar.consistency.recent30DayAccepted,
          prior30DaySubmissions: arenaCalendar.consistency.prior30DaySubmissions,
          acceptanceRatePercent: arenaCalendar.consistency.acceptanceRatePercent,
          topTopics: (arenaCalendar.summary.topicActivity || []).slice(0, 6)
        },
        codeforces: cfSnap?.metrics?.submissionCalendarSummary
          ? {
              historyComplete: cfSnap.metrics.submissionCalendarSummary.historyComplete,
              sampledSubmissionCount: cfSnap.metrics.submissionCalendarSummary.sampledSubmissionCount,
              ...(cfSnap.metrics.submissionCalendarSummary.consistency || {})
            }
          : null,
        github: ghSnap?.metrics?.contributionCalendar?.status === 'AVAILABLE'
          ? {
              totalContributionsLastYear: ghSnap.metrics.contributionCalendar.totalContributions,
              categories: ghSnap.metrics.contributionCalendar.categories
            }
          : null,
        provenanceNote: 'Practice activity and submission volume measure frequency/consistency, not standalone skill proficiency.'
      };
    })()
  };

  limitations.push(
    'Submission volume and activity streaks indicate practice frequency and consistency, not standalone programming proficiency.'
  );

  return {
    analyzedSources,
    summary,
    strengths,
    improvementAreas,
    insufficientEvidence,
    skillAssessments,
    recommendations: {
      topics: [...new Set(improvementAreas.map((a) => a.skill))].slice(0, 6),
      projects: projectSuggestions,
      spaceoneCourses: rankedCourses,
      codingChallenges: recommendedChallenges,
      externalResources: verifiedExternalResources,
      nextSteps: improvementAreas.map((a) => a.recommendedAction).filter(Boolean).slice(0, 5)
    },
    deterministicMetrics,
    confidence: overallConfidence,
    limitations,
    evidenceRecords
  };
};

const buildProgressComparison = (prevAnalysis, current) => {
  if (!prevAnalysis) return null;
  const prevStrengthSet = new Set((prevAnalysis.strengths || []).map((s) => s.skill));
  const curStrengthSet = new Set((current.strengths || []).map((s) => s.skill));
  const prevGapSet = new Set((prevAnalysis.improvementAreas || []).map((g) => g.skill));
  const curGapSet = new Set((current.improvementAreas || []).map((g) => g.skill));

  return {
    comparedAgainstVersion: prevAnalysis.analysisVersion,
    comparedAgainstDate: prevAnalysis.createdAt,
    previousStrengths: Array.from(prevStrengthSet),
    newlyDemonstratedSkills: Array.from(curStrengthSet).filter((s) => !prevStrengthSet.has(s)),
    resolvedGaps: Array.from(prevGapSet).filter((g) => !curGapSet.has(g)),
    remainingGaps: Array.from(curGapSet)
  };
};

const generateSkillAnalysis = async ({ req, userId, triggerReason = 'MANUAL_REQUEST', trackProviderResult = null }) => {
  const ctx = await loadStudentCareerContext(userId);
  const deterministic = computeComprehensiveSkillAnalysis(ctx);

  const prevAnalysis = await SkillAnalysis.findOne({ userId }).sort({ analysisVersion: -1 }).lean();
  const nextVersion = (prevAnalysis?.analysisVersion || 0) + 1;
  const progressComparison = buildProgressComparison(prevAnalysis, deterministic);

  const promptFacts = {
    summary: deterministic.summary,
    confidence: deterministic.confidence,
    analyzedSources: deterministic.analyzedSources.filter((s) => s.hasData),
    strengths: deterministic.strengths.slice(0, 6),
    improvementAreas: deterministic.improvementAreas.slice(0, 6),
    insufficientEvidence: deterministic.insufficientEvidence.slice(0, 4),
    deterministicMetrics: deterministic.deterministicMetrics,
    availableCourses: deterministic.recommendations.spaceoneCourses.map((c) => c.title),
    availableCodingChallenges: deterministic.recommendations.codingChallenges.map((c) => c.title),
    availableExternalResources: deterministic.recommendations.externalResources.map((r) => `${r.title} (${r.platform})`)
  };

  let aiSummary = deterministic.summary;
  let aiSource = 'DETERMINISTIC_ONLY';
  let aiStatus = 'NOT_CONFIGURED';

  const gatewayRunner = async ({ trackProviderResult: gatewayTrack }) => {
    const { envelope } = await orchestrateStructuredAi({
      feature: 'SKILL_ANALYSIS',
      verifiedData: promptFacts,
      promptSpec: skillAnalysisPrompt(promptFacts),
      useCache: false,
      cacheScopeKey: String(userId),
      trackProviderResult: gatewayTrack
    });
    return envelope;
  };

  let envelope;
  if (req && req.user) {
    envelope = await runThroughGateway({
      req,
      feature: 'SKILL_ANALYSIS',
      handler: gatewayRunner
    });
  } else {
    envelope = await gatewayRunner({ trackProviderResult });
  }

  aiSource = envelope?.aiMeta?.source || 'DETERMINISTIC_ONLY';
  aiStatus = envelope?.aiMeta?.status || 'NOT_CONFIGURED';

  const finalImprovementAreas = deterministic.improvementAreas.map((area) => ({ ...area }));
  let finalProjects = [...deterministic.recommendations.projects];
  let finalNextSteps = [...deterministic.recommendations.nextSteps];

  if (envelope?.aiInsights) {
    if (envelope.aiInsights.summary) aiSummary = envelope.aiInsights.summary;
    const explainMap = new Map(
      (envelope.aiInsights.improvementExplanations || []).map((e) => [String(e.skill).toLowerCase(), e])
    );
    for (const area of finalImprovementAreas) {
      const match = explainMap.get(area.skill.toLowerCase());
      if (match?.explanation) area.observation = match.explanation;
      if (match?.nextAction) area.recommendedAction = match.nextAction;
    }
    if (Array.isArray(envelope.aiInsights.projectIdeas) && envelope.aiInsights.projectIdeas.length > 0) {
      finalProjects = envelope.aiInsights.projectIdeas;
    }
    if (Array.isArray(envelope.aiInsights.nextSteps) && envelope.aiInsights.nextSteps.length > 0) {
      finalNextSteps = envelope.aiInsights.nextSteps;
    }
  }

  // Persist refreshed SkillEvidence snapshot cleanly
  await SkillEvidence.deleteMany({ userId });
  if (deterministic.evidenceRecords.length > 0) {
    await SkillEvidence.insertMany(deterministic.evidenceRecords);
  }

  const saved = await SkillAnalysis.create({
    userId,
    analysisVersion: nextVersion,
    triggerReason,
    analyzedSources: deterministic.analyzedSources,
    summary: aiSummary,
    strengths: deterministic.strengths,
    improvementAreas: finalImprovementAreas,
    insufficientEvidence: deterministic.insufficientEvidence,
    skillAssessments: deterministic.skillAssessments,
    recommendations: {
      ...deterministic.recommendations,
      projects: finalProjects,
      nextSteps: finalNextSteps
    },
    deterministicMetrics: deterministic.deterministicMetrics,
    progressComparison,
    confidence: deterministic.confidence,
    limitations: deterministic.limitations,
    aiSource,
    aiStatus
  });

  markAnalysisCompleted(userId);

  return {
    analysis: saved.toObject(),
    aiMeta: envelope?.aiMeta || null
  };
};

const getLatestSkillAnalysis = async (userId) =>
  SkillAnalysis.findOne({ userId }).sort({ analysisVersion: -1 }).lean();

const getSkillAnalysisHistory = async (userId, { page = 1, limit = 10 } = {}) => {
  const cleanPage = Math.max(1, Number(page) || 1);
  const cleanLimit = Math.min(25, Math.max(1, Number(limit) || 10));
  const skip = (cleanPage - 1) * cleanLimit;

  const [analyses, total] = await Promise.all([
    SkillAnalysis.find({ userId })
      .sort({ analysisVersion: -1 })
      .skip(skip)
      .limit(cleanLimit)
      .lean(),
    SkillAnalysis.countDocuments({ userId })
  ]);

  return {
    analyses,
    meta: {
      page: cleanPage,
      limit: cleanLimit,
      total,
      pages: Math.ceil(total / cleanLimit) || 1
    }
  };
};

const computeRoadmapProgress = (phases = []) => {
  const totalPhases = phases.length;
  let completedPhases = 0;
  let totalTasks = 0;
  let completedTasks = 0;

  for (const phase of phases) {
    if (Array.isArray(phase.tasks) && phase.tasks.length > 0) {
      totalTasks += phase.tasks.length;
      const doneInPhase = phase.tasks.filter((t) => t.completed).length;
      completedTasks += doneInPhase;
      phase.completed = doneInPhase === phase.tasks.length;
    }
    if (phase.completed) completedPhases += 1;
  }

  const denominator = totalTasks > 0 ? totalTasks : totalPhases;
  const numerator = totalTasks > 0 ? completedTasks : completedPhases;

  return {
    completedPhases,
    totalPhases,
    completedTasks,
    totalTasks,
    percent: denominator > 0 ? Math.round((numerator / denominator) * 100) : 0
  };
};

const generatePersonalizedRoadmap = async ({ req, userId, objective = '', regenerateId = null }) => {
  const ctx = await loadStudentCareerContext(userId);
  let latestAnalysis = await getLatestSkillAnalysis(userId);
  if (!latestAnalysis) {
    const generated = await generateSkillAnalysis({
      req,
      userId,
      triggerReason: 'ROADMAP_PREREQUISITE'
    });
    latestAnalysis = generated.analysis;
  }

  const gaps = (latestAnalysis.improvementAreas || []).map((g) => g.skill);
  const resolvedObjective =
    String(objective || '').trim().slice(0, 280) ||
    ctx.user?.careerProfile?.careerGoals ||
    (gaps.length > 0 ? `Strengthen ${gaps.slice(0, 3).join(', ')}` : 'Core Engineering & Problem Solving');

  const courses = latestAnalysis.recommendations?.spaceoneCourses || [];
  const challenges = latestAnalysis.recommendations?.codingChallenges || [];
  const extResources = latestAnalysis.recommendations?.externalResources || [];
  const projects = latestAnalysis.recommendations?.projects || [];

  const focusAreas = gaps.length > 0 ? gaps.slice(0, 4) : ['Data Structures & Algorithms', 'Backend Engineering', 'Portfolio Testing'];
  const phases = focusAreas.map((focus, idx) => {
    const course = courses[idx % Math.max(1, courses.length)] || null;
    const challenge = challenges[idx % Math.max(1, challenges.length)] || null;
    const ext = extResources[idx % Math.max(1, extResources.length)] || null;
    const matchedGap = (latestAnalysis.improvementAreas || []).find((g) => g.skill === focus);

    const tasks = [
      {
        id: crypto.randomUUID(),
        title: matchedGap?.recommendedAction || `Review foundational concepts in ${focus}`,
        type: 'TOPIC',
        resourceUrl: '',
        completed: false,
        completedAt: null
      }
    ];
    if (course) {
      tasks.push({
        id: crypto.randomUUID(),
        title: `Complete SpaceOne course modules in "${course.title}"`,
        type: 'COURSE',
        resourceUrl: `/courses/${course.courseId}`,
        completed: false,
        completedAt: null
      });
    }
    if (challenge) {
      tasks.push({
        id: crypto.randomUUID(),
        title: `Solve "${challenge.title}" (${challenge.difficulty || 'Practice'}) in Coding Arena`,
        type: 'CODING_CHALLENGE',
        resourceUrl: challenge.url || `/coding/${challenge.slug || challenge.problemId}`,
        completed: false,
        completedAt: null
      });
    }
    if (ext) {
      tasks.push({
        id: crypto.randomUUID(),
        title: `Study ${ext.title} (${ext.platform})`,
        type: 'EXTERNAL_RESOURCE',
        resourceUrl: ext.url,
        completed: false,
        completedAt: null
      });
    }

    return {
      id: crypto.randomUUID(),
      phaseNumber: idx + 1,
      title: `Phase ${idx + 1}: ${focus}`,
      focusArea: focus,
      topics: [focus, ...(matchedGap?.category ? [matchedGap.category] : [])],
      tasks,
      projectIdea: projects[idx] || projects[0] || '',
      recommendedCourses: course ? [course] : [],
      codingChallenges: challenge ? [challenge] : [],
      externalResources: ext ? [ext] : [],
      completed: false,
      completedAt: null
    };
  });

  const progress = computeRoadmapProgress(phases);
  let generatedSource = 'DETERMINISTIC_ONLY';
  let aiMeta = null;

  if (req && req.user) {
    const promptSpec = roadmapGenerationPrompt({
      topic: focusAreas[0],
      goal: resolvedObjective,
      proficiency: latestAnalysis.confidence === 'HIGH' ? 'INTERMEDIATE' : 'BEGINNER',
      objective: resolvedObjective,
      studyTimePerWeek: '6-8 hrs/week',
      durationWeeks: phases.length,
      existingSkills: (latestAnalysis.strengths || []).map((s) => s.skill),
      baseMilestones: phases.map((p) => ({ week: p.phaseNumber, title: p.title, topics: p.topics })),
      availableCourses: courses.map((c) => ({ courseId: c.courseId, title: c.title })),
      availableExternalResources: extResources.map((e) => ({ title: e.title, platform: e.platform }))
    });

    const envelope = await runThroughGateway({
      req,
      feature: 'LEARNING_ROADMAP',
      handler: async ({ trackProviderResult }) => {
        const res = await orchestrateStructuredAi({
          feature: 'LEARNING_ROADMAP',
          verifiedData: { objective: resolvedObjective, gaps: focusAreas },
          promptSpec,
          trackProviderResult
        });
        return res.envelope;
      }
    });

    aiMeta = envelope?.aiMeta || null;
    if (envelope?.aiInsights?.milestones?.length) {
      generatedSource = 'GEMINI_HYBRID';
      const byPhase = new Map(envelope.aiInsights.milestones.map((m) => [m.week, m]));
      for (const p of phases) {
        const aiPhase = byPhase.get(p.phaseNumber);
        if (aiPhase?.title) p.title = aiPhase.title;
        if (aiPhase?.projectIdea) p.projectIdea = aiPhase.projectIdea;
      }
    }
  }

  let doc;
  if (regenerateId && mongoose.isValidObjectId(regenerateId)) {
    doc = await LearningRoadmap.findOneAndUpdate(
      { _id: regenerateId, userId },
      {
        $set: {
          skillAnalysisId: latestAnalysis._id,
          roadmapTitle: `Personalized Plan: ${resolvedObjective.slice(0, 120)}`,
          objective: resolvedObjective,
          skillGaps: focusAreas,
          phases,
          recommendedResources: [...courses, ...extResources].slice(0, 8),
          completionStatus: 'ACTIVE',
          progress,
          generatedSource,
          generatedAt: new Date()
        }
      },
      { returnDocument: 'after' }
    ).lean();
    if (!doc) throw createHttpError('Learning roadmap not found', 404, 'ROADMAP_NOT_FOUND');
  } else {
    const created = await LearningRoadmap.create({
      userId,
      skillAnalysisId: latestAnalysis._id,
      roadmapTitle: `Personalized Plan: ${resolvedObjective.slice(0, 120)}`,
      objective: resolvedObjective,
      skillGaps: focusAreas,
      phases,
      recommendedResources: [...courses, ...extResources].slice(0, 8),
      completionStatus: 'ACTIVE',
      progress,
      generatedSource,
      generatedAt: new Date()
    });
    doc = created.toObject();
  }

  return { roadmap: doc, aiMeta };
};

const listPersonalizedRoadmaps = async (userId) =>
  LearningRoadmap.find({ userId, completionStatus: { $ne: 'ARCHIVED' } })
    .sort({ updatedAt: -1 })
    .limit(10)
    .lean();

const updateRoadmapProgress = async ({ userId, roadmapId, taskId = null, phaseId = null, completed }) => {
  if (!mongoose.isValidObjectId(roadmapId)) {
    throw createHttpError('Invalid roadmap ID', 400, 'INVALID_ID');
  }
  const roadmap = await LearningRoadmap.findOne({ _id: roadmapId, userId });
  if (!roadmap) {
    throw createHttpError('Learning roadmap not found', 404, 'ROADMAP_NOT_FOUND');
  }

  const nextState = Boolean(completed);
  let matched = false;

  for (const phase of roadmap.phases) {
    if (taskId) {
      const task = (phase.tasks || []).find((t) => t.id === taskId);
      if (task) {
        task.completed = nextState;
        task.completedAt = nextState ? new Date() : null;
        matched = true;
      }
    } else if (phaseId && phase.id === phaseId) {
      phase.completed = nextState;
      phase.completedAt = nextState ? new Date() : null;
      for (const task of phase.tasks || []) {
        task.completed = nextState;
        task.completedAt = nextState ? new Date() : null;
      }
      matched = true;
    }
  }

  if (!matched) {
    throw createHttpError('Target phase or task not found on roadmap', 404, 'ROADMAP_ITEM_NOT_FOUND');
  }

  roadmap.progress = computeRoadmapProgress(roadmap.phases);
  roadmap.completionStatus = roadmap.progress.percent >= 100 ? 'COMPLETED' : 'ACTIVE';
  await roadmap.save();
  return roadmap.toObject();
};

module.exports = {
  computeComprehensiveSkillAnalysis,
  generateSkillAnalysis,
  getLatestSkillAnalysis,
  getSkillAnalysisHistory,
  generatePersonalizedRoadmap,
  listPersonalizedRoadmaps,
  updateRoadmapProgress
};
