/**
 * Pure Deterministic Intelligence & Calculation Engine
 *
 * Computes verifiable metrics, skill gaps, 7-dimension career readiness,
 * real SpaceOne course rankings, roadmap skeletons, cohort analytics
 * (with privacy minimum-cohort suppression), and candidate comparisons.
 * Never depends on Gemini to invent numbers.
 */

const crypto = require('crypto');

const CAREER_READINESS_WEIGHTS = Object.freeze({
  technicalSkills: 20,
  codingProficiency: 22,
  projects: 18,
  practicalExperience: 10,
  assessments: 12,
  careerPassportCompleteness: 10,
  learningConsistency: 8
});

const INTERNAL_READINESS_DISCLAIMER =
  'Internal guidance indicator calculated strictly from your verified SpaceOne records. Not an employer ranking or hiring guarantee.';

const normalizeToken = (val) => String(val || '').trim().toLowerCase();

const computeStudentSkillIntelligence = (ctx) => {
  const submissions = Array.isArray(ctx?.submissions) ? ctx.submissions : [];
  const problemsById = ctx?.problemsById instanceof Map ? ctx.problemsById : new Map();
  const cp = ctx?.user?.careerProfile || {};
  const enrollments = Array.isArray(ctx?.enrollments) ? ctx.enrollments : [];
  const progresses = ctx?.progressesByCourseId instanceof Map ? ctx.progressesByCourseId : new Map();

  const solvedProblemIds = new Set();
  const difficultyCounts = { EASY: 0, MEDIUM: 0, HARD: 0 };
  const languageStats = {};
  const tagPerformance = {};
  const activeDates = new Set();

  for (const sub of submissions) {
    const lang = normalizeToken(sub.language) || 'unknown';
    if (!languageStats[lang]) languageStats[lang] = { total: 0, accepted: 0 };
    languageStats[lang].total += 1;

    if (sub.createdAt) {
      activeDates.add(new Date(sub.createdAt).toISOString().slice(0, 10));
    }

    const problem = problemsById.get(String(sub.problemId));
    const tags = Array.isArray(problem?.tags) ? problem.tags : [];
    const isAccepted = sub.verdict === 'ACCEPTED';

    if (isAccepted) {
      languageStats[lang].accepted += 1;
    }

    for (const rawTag of tags) {
      const tag = normalizeToken(rawTag);
      if (!tag) continue;
      if (!tagPerformance[tag]) tagPerformance[tag] = { attempts: 0, accepted: 0, failed: 0 };
      tagPerformance[tag].attempts += 1;
      if (isAccepted) tagPerformance[tag].accepted += 1;
      else tagPerformance[tag].failed += 1;
    }

    if (isAccepted && !solvedProblemIds.has(String(sub.problemId))) {
      solvedProblemIds.add(String(sub.problemId));
      const diff = String(problem?.difficulty || 'EASY').toUpperCase();
      if (difficultyCounts[diff] !== undefined) difficultyCounts[diff] += 1;
    }
  }

  const tagEntries = Object.entries(tagPerformance);
  const strongestCodingTopics = tagEntries
    .filter(([, st]) => st.accepted > 0)
    .sort((a, b) => b[1].accepted - a[1].accepted)
    .slice(0, 5)
    .map(([topic, st]) => ({ topic, ...st }));

  const weakCodingTopics = tagEntries
    .filter(([, st]) => st.failed > st.accepted)
    .sort((a, b) => b[1].failed - b[1].accepted - (a[1].failed - a[1].accepted))
    .slice(0, 5)
    .map(([topic, st]) => ({ topic, ...st }));

  const declaredSkills = Array.isArray(cp.skills) ? cp.skills.filter(Boolean) : [];
  const projectTechs = (cp.projects || []).flatMap((p) => (Array.isArray(p.techStack) ? p.techStack : []));
  const strongestSkills = [...new Set([...declaredSkills, ...Object.keys(languageStats)])].slice(0, 10);

  const avgCourseCompletion =
    enrollments.length > 0
      ? Math.round(
          enrollments.reduce((sum, e) => sum + (progresses.get(String(e.courseId))?.percent || 0), 0) /
            enrollments.length
        )
      : 0;

  const evidence = [];
  if (solvedProblemIds.size > 0) {
    evidence.push(
      `Coding Arena: ${solvedProblemIds.size} solved problem(s) across ${submissions.length} total submission(s) (Easy ${difficultyCounts.EASY}, Medium ${difficultyCounts.MEDIUM}, Hard ${difficultyCounts.HARD}).`
    );
  } else {
    evidence.push('Coding Arena: No accepted coding solutions recorded yet.');
  }
  if (weakCodingTopics.length > 0) {
    evidence.push(
      `Recurring challenge topics observed in submissions: ${weakCodingTopics
        .map((t) => `${t.topic} (${t.failed} non-accepted / ${t.attempts} attempts)`)
        .join(', ')}.`
    );
  }
  if (enrollments.length > 0) {
    evidence.push(`Learning: ${enrollments.length} enrolled course(s) at ${avgCourseCompletion}% average completion.`);
  }
  evidence.push(`Career Passport: ${declaredSkills.length} listed skill(s), ${(cp.projects || []).length} project(s), ${(cp.achievements || []).length} achievement(s).`);

  const skillsNeedingImprovement = [
    ...weakCodingTopics.map((w) => w.topic),
    ...(cp.projects?.length ? [] : ['portfolio projects']),
    ...(solvedProblemIds.size < 3 ? ['algorithmic problem solving'] : [])
  ].slice(0, 6);

  return {
    strongestSkills,
    skillsNeedingImprovement: [...new Set(skillsNeedingImprovement)],
    codingStrengths: strongestCodingTopics,
    codingWeaknesses: weakCodingTopics,
    solvedCount: solvedProblemIds.size,
    totalSubmissions: submissions.length,
    difficultyDistribution: difficultyCounts,
    languageStats,
    activeCodingDaysCount: activeDates.size,
    enrolledCourseCount: enrollments.length,
    averageCourseCompletionPercent: avgCourseCompletion,
    projectsCount: (cp.projects || []).length,
    achievementsCount: (cp.achievements || []).length,
    evidence
  };
};

const computeCareerReadiness = (ctx) => {
  const skillIntel = computeStudentSkillIntelligence(ctx);
  const cp = ctx?.user?.careerProfile || {};
  const examEvals = Array.isArray(ctx?.examEvals) ? ctx.examEvals : [];
  const assignmentSubs = Array.isArray(ctx?.assignmentSubs) ? ctx.assignmentSubs : [];
  const externalCount = Array.isArray(ctx?.externalPlatforms) ? ctx.externalPlatforms.length : 0;

  // 1. Technical skills (0..100)
  const skillCount = (cp.skills || []).length + Object.keys(skillIntel.languageStats).length;
  const technicalSkillsScore = Math.min(100, skillCount * 14);

  // 2. Coding proficiency (0..100)
  const weightedSolved =
    skillIntel.difficultyDistribution.EASY * 10 +
    skillIntel.difficultyDistribution.MEDIUM * 18 +
    skillIntel.difficultyDistribution.HARD * 28;
  const codingProficiencyScore = Math.min(
    100,
    weightedSolved + Math.min(20, skillIntel.totalSubmissions * 2)
  );

  // 3. Projects (0..100)
  const projectsCount = (cp.projects || []).length;
  const projectsWithRepo = (cp.projects || []).filter((p) => p.repoUrl || p.liveUrl).length;
  const projectsScore = Math.min(100, projectsCount * 32 + projectsWithRepo * 10);

  // 4. Practical experience (0..100)
  const expEntries = (cp.experience || []).length;
  const expYears = Number(cp.experienceYears) || 0;
  const practicalExperienceScore = Math.min(
    100,
    Math.round(expYears * 35 + expEntries * 30 + (cp.certifications || []).length * 15)
  );

  // 5. Assessments (0..100)
  const avgExamPct =
    examEvals.length > 0
      ? examEvals.reduce((s, e) => s + (Number(e.percentage) || 0), 0) / examEvals.length
      : 0;
  const gradedAssignments = assignmentSubs.filter((a) => a.grade && typeof a.grade.score === 'number').length;
  const assessmentsScore =
    examEvals.length > 0
      ? Math.min(100, Math.round(avgExamPct * 0.85 + gradedAssignments * 8))
      : Math.min(65, gradedAssignments * 20);

  // 6. Career Passport completeness (0..100)
  const checks = [
    Boolean(cp.headline),
    Boolean(ctx?.user?.bio),
    (cp.skills || []).length >= 3,
    (cp.education || []).length >= 1,
    (cp.projects || []).length >= 1,
    externalCount >= 1
  ];
  const careerPassportCompletenessScore = Math.round((checks.filter(Boolean).length / checks.length) * 100);

  // 7. Learning consistency (0..100)
  const learningConsistencyScore = Math.min(
    100,
    Math.round(
      skillIntel.averageCourseCompletionPercent * 0.55 +
        Math.min(45, skillIntel.activeCodingDaysCount * 9 + skillIntel.enrolledCourseCount * 8)
    )
  );

  const dimensions = [
    { key: 'technicalSkills', label: 'Technical Skills', score: technicalSkillsScore, weight: CAREER_READINESS_WEIGHTS.technicalSkills },
    { key: 'codingProficiency', label: 'Coding Proficiency', score: codingProficiencyScore, weight: CAREER_READINESS_WEIGHTS.codingProficiency },
    { key: 'projects', label: 'Portfolio Projects', score: projectsScore, weight: CAREER_READINESS_WEIGHTS.projects },
    { key: 'practicalExperience', label: 'Practical Experience', score: practicalExperienceScore, weight: CAREER_READINESS_WEIGHTS.practicalExperience },
    { key: 'assessments', label: 'Assessments & Exams', score: assessmentsScore, weight: CAREER_READINESS_WEIGHTS.assessments },
    { key: 'careerPassportCompleteness', label: 'Career Passport Completeness', score: careerPassportCompletenessScore, weight: CAREER_READINESS_WEIGHTS.careerPassportCompleteness },
    { key: 'learningConsistency', label: 'Learning Consistency', score: learningConsistencyScore, weight: CAREER_READINESS_WEIGHTS.learningConsistency }
  ];

  const overallScore = Math.round(
    dimensions.reduce((sum, d) => sum + (d.score * d.weight) / 100, 0)
  );

  let tier = 'Foundational';
  if (overallScore >= 80) tier = 'Strong Readiness';
  else if (overallScore >= 55) tier = 'Developing Readiness';
  else if (overallScore >= 30) tier = 'Early Progress';

  return {
    overallScore,
    tier,
    disclaimer: INTERNAL_READINESS_DISCLAIMER,
    dimensions,
    evidence: skillIntel.evidence
  };
};

const rankCatalogCourses = (ctx, { goal = '', limit = 6 } = {}) => {
  const catalog = Array.isArray(ctx?.catalogCourses) ? ctx.catalogCourses : [];
  const enrolledSet = new Set((ctx?.enrollments || []).map((e) => String(e.courseId)));
  const skillIntel = computeStudentSkillIntelligence(ctx);
  const existingSkillsLower = new Set(skillIntel.strongestSkills.map(normalizeToken));
  const weakTopicsLower = skillIntel.codingWeaknesses.map((w) => normalizeToken(w.topic));
  const goalTerms = normalizeToken(goal)
    .split(/[^a-z0-9.+#]+/)
    .filter((w) => w.length >= 2);

  const scored = catalog
    .filter((course) => !enrolledSet.has(String(course._id)))
    .map((course) => {
      const courseTags = Array.isArray(course.tags) ? course.tags.map(normalizeToken) : [];
      const text = normalizeToken(`${course.title} ${course.category} ${course.description} ${courseTags.join(' ')}`);

      let score = 15;
      const reasons = [];

      const goalMatches = goalTerms.filter((term) => text.includes(term));
      if (goalMatches.length > 0) {
        score += Math.min(40, goalMatches.length * 14);
        reasons.push(`Aligns with your stated goal (${goalMatches.slice(0, 3).join(', ')}).`);
      }

      const gapMatches = weakTopicsLower.filter((t) => text.includes(t));
      if (gapMatches.length > 0) {
        score += Math.min(30, gapMatches.length * 15);
        reasons.push(`Addresses observed coding challenge area(s): ${gapMatches.join(', ')}.`);
      }

      const newSkillTags = courseTags.filter((t) => t && !existingSkillsLower.has(t));
      if (newSkillTags.length > 0) {
        score += Math.min(15, newSkillTags.length * 5);
        reasons.push(`Introduces new skills: ${newSkillTags.slice(0, 3).join(', ')}.`);
      }

      if (skillIntel.solvedCount < 3 && course.level === 'BEGINNER') {
        score += 10;
      } else if (skillIntel.solvedCount >= 5 && course.level === 'INTERMEDIATE') {
        score += 10;
      }

      if (reasons.length === 0) {
        reasons.push(`${course.level || 'Structured'} SpaceOne catalog course in ${course.category || 'General'}.`);
      }

      return {
        courseId: String(course._id),
        title: course.title,
        slug: course.slug,
        category: course.category,
        level: course.level,
        scope: course.scope,
        tags: course.tags || [],
        relevanceScore: Math.min(99, score),
        deterministicReason: reasons.join(' '),
        aiReason: ''
      };
    });

  scored.sort((a, b) => b.relevanceScore - a.relevanceScore);
  return scored.slice(0, Math.min(12, Math.max(1, Number(limit) || 6)));
};

const buildDeterministicRoadmapStructure = ({
  topic = '',
  goal = '',
  proficiency = 'BEGINNER',
  objective = '',
  studyTimePerWeek = '',
  durationWeeks = 6,
  skillIntel,
  recommendedCourses = [],
  externalResources = []
}) => {
  const cleanTopic = String(topic || goal || 'Software Engineering').trim();
  const displayGoal = String(goal || cleanTopic).trim();
  const level = ['BEGINNER', 'INTERMEDIATE', 'ADVANCED'].includes(String(proficiency).toUpperCase())
    ? String(proficiency).toUpperCase()
    : 'BEGINNER';
  const weeks = Math.min(12, Math.max(2, Number(durationWeeks) || 6));

  const stageArcs =
    level === 'ADVANCED'
      ? [
          `${cleanTopic} Architecture & Internals`,
          `Performance Tuning & Concurrency in ${cleanTopic}`,
          `Production Security & Reliability Patterns`,
          `Testing Strategies & Observability`,
          `Scalability & System Trade-offs`,
          `Capstone: Production ${cleanTopic} Delivery`
        ]
      : level === 'INTERMEDIATE'
        ? [
            `Core Patterns & Idioms in ${cleanTopic}`,
            `Data Persistence & State Management`,
            `APIs, Integration & Error Handling`,
            `Security, Validation & Automated Testing`,
            `Performance Optimization & Deployment`,
            `Capstone Project using ${cleanTopic}`
          ]
        : [
            `Foundations & Mental Model of ${cleanTopic}`,
            `Core Syntax, Building Blocks & Workflows`,
            `Practical Problem Solving with ${cleanTopic}`,
            `Integrating Real Data & Tools`,
            `Debugging, Edge Cases & Clean Code`,
            `Guided Mini-Project in ${cleanTopic}`
          ];

  const milestones = [];
  for (let w = 1; w <= weeks; w += 1) {
    const course = recommendedCourses.length > 0 ? recommendedCourses[(w - 1) % recommendedCourses.length] : null;
    const extRes = externalResources.length > 0 ? externalResources[(w - 1) % externalResources.length] : null;
    const stageTitle = stageArcs[(w - 1) % stageArcs.length];

    const stageResources = [];
    if (course) {
      stageResources.push({
        title: course.title,
        sourceType: 'SPACEONE',
        platform: 'SpaceOne',
        url: `/courses/${course.courseId}`,
        courseId: course.courseId
      });
    }
    if (extRes) {
      stageResources.push({
        title: extRes.title,
        sourceType: 'EXTERNAL',
        platform: extRes.platform,
        url: extRes.url,
        courseId: null
      });
    }

    milestones.push({
      id: crypto.randomUUID(),
      stageNumber: w,
      week: w,
      title: `Stage ${w}: ${stageTitle}`,
      objectives: [
        `Master ${stageTitle.toLowerCase()} aligned with ${level.toLowerCase()} pace`,
        ...(objective ? [`Connect milestones directly to: ${objective}`] : []),
        ...(course ? [`Work through relevant lessons in "${course.title}"`] : [])
      ],
      topics: [cleanTopic, ...(course?.tags?.slice(0, 2) || [])],
      codingTasks: [
        `Complete 2–3 hands-on exercises applying ${stageTitle.toLowerCase()}`,
        ...(skillIntel?.codingWeaknesses?.[0] && w === 1
          ? [`Reinforce fundamental problem solving (${skillIntel.codingWeaknesses[0].topic})`]
          : [])
      ],
      courseId: course?.courseId || null,
      courseTitle: course?.title || '',
      projectIdea:
        w === weeks || w === Math.ceil(weeks / 2)
          ? `Build and document a working ${cleanTopic} milestone project demonstrating Stage ${w} concepts.`
          : '',
      expectedOutcome: `Confidently explain and implement ${stageTitle.toLowerCase()} in small practical tasks.`,
      resources: stageResources,
      completed: false,
      completedAt: null
    });
  }

  return {
    topic: cleanTopic,
    goal: displayGoal,
    proficiency: level,
    objective: String(objective || '').trim(),
    studyTimePerWeek: String(studyTimePerWeek || '').trim(),
    durationWeeks: weeks,
    summary: `Tailored ${weeks}-stage ${level.toLowerCase()} learning plan for "${cleanTopic}".`,
    milestones
  };
};

const MIN_COHORT_SIZE = 5;

const computeCohortAnalytics = (cohortCtx, { minCohortSize = MIN_COHORT_SIZE } = {}) => {
  const studentCount = Number(cohortCtx?.studentCount) || 0;
  const privacySuppressed = studentCount > 0 && studentCount < minCohortSize;

  const skillCounts = {};
  const gradYears = {};
  let studentsWithProjects = 0;
  for (const s of cohortCtx?.students || []) {
    const cp = s.careerProfile || {};
    if (Array.isArray(cp.projects) && cp.projects.length > 0) studentsWithProjects += 1;
    if (cp.graduationYear) {
      gradYears[cp.graduationYear] = (gradYears[cp.graduationYear] || 0) + 1;
    }
    for (const sk of cp.skills || []) {
      const k = normalizeToken(sk);
      if (k) skillCounts[k] = (skillCounts[k] || 0) + 1;
    }
  }

  const totalSubmissions = (cohortCtx?.submissions || []).length;
  const acceptedSubmissions = (cohortCtx?.submissions || []).filter((s) => s.verdict === 'ACCEPTED').length;
  const avgProgress =
    (cohortCtx?.progresses || []).length > 0
      ? Math.round(
          cohortCtx.progresses.reduce((sum, p) => sum + (Number(p.percent) || 0), 0) /
            cohortCtx.progresses.length
        )
      : 0;
  const examPassRate =
    (cohortCtx?.examEvaluations || []).length > 0
      ? Math.round(
          (cohortCtx.examEvaluations.filter((e) => e.passed).length / cohortCtx.examEvaluations.length) * 100
        )
      : 0;

  const topSkills = privacySuppressed
    ? []
    : Object.entries(skillCounts)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 10)
        .map(([skill, count]) => ({ skill, count }));

  return {
    institution: cohortCtx.institution,
    studentCount,
    minCohortSize,
    privacySuppressed,
    privacyNotice: privacySuppressed
      ? `Cohort breakdowns are suppressed because active student count (${studentCount}) is below the privacy threshold (${minCohortSize}).`
      : `Aggregated strictly over ${studentCount} active student(s) in this institution; minimum cohort size ${minCohortSize} enforced.`,
    methodology:
      'Metrics aggregate verified InstitutionMembership (ACTIVE STUDENTS), CodingSubmission verdicts, LearningProgress percentages, ExamEvaluation pass rates, and disclosed Career Passport skills/projects.',
    aggregates: {
      coursesCount: (cohortCtx?.courses || []).length,
      enrollmentsCount: (cohortCtx?.enrollments || []).length,
      averageCourseCompletionPercent: avgProgress,
      totalCodingSubmissions: totalSubmissions,
      codingAcceptanceRatePercent:
        totalSubmissions > 0 ? Math.round((acceptedSubmissions / totalSubmissions) * 100) : 0,
      examPassRatePercent: examPassRate,
      studentsWithProjectsCount: privacySuppressed ? null : studentsWithProjects
    },
    topSkills,
    graduationCohorts: privacySuppressed ? {} : gradYears
  };
};

const compareAuthorizedCandidates = (scoredCandidates = [], requiredSkills = []) => {
  const rows = scoredCandidates.map((item) => ({
    candidateId: item.candidate.id,
    name: item.candidate.name,
    matchPercentage: item.matchPercentage,
    matchingSkills: item.matchingSkills,
    missingRequiredSkills: item.missingRequiredSkills,
    projectsCount: item.candidate.projectCount ?? item.candidate.projectsCount ?? 0,
    codingSolved: item.candidate.codingSolvedCount ?? item.candidate.codingStats?.totalSolved ?? 0,
    achievementsCount: item.relevantAchievements?.length ?? item.candidate.achievementCount ?? 0,
    experienceYears: item.candidate.experienceYears || 0,
    graduationYear: item.candidate.graduationYear || null,
    evidence: item.evidence
  }));

  const sortedByScore = [...rows].sort((a, b) => b.matchPercentage - a.matchPercentage);

  return {
    requiredSkills,
    candidateCount: rows.length,
    candidates: sortedByScore,
    comparisonMatrix: rows.map((r) => ({
      candidateId: r.candidateId,
      name: r.name,
      score: r.matchPercentage,
      skillCoverageRatio:
        requiredSkills.length > 0 ? `${r.matchingSkills.length}/${requiredSkills.length}` : `${r.matchingSkills.length} listed`,
      codingSolved: r.codingSolved,
      projectsCount: r.projectsCount,
      experienceYears: r.experienceYears
    }))
  };
};

module.exports = {
  MIN_COHORT_SIZE,
  CAREER_READINESS_WEIGHTS,
  INTERNAL_READINESS_DISCLAIMER,
  computeStudentSkillIntelligence,
  computeCareerReadiness,
  rankCatalogCourses,
  buildDeterministicRoadmapStructure,
  computeCohortAnalytics,
  compareAuthorizedCandidates
};
