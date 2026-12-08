/**
 * Centralized Data Normalization & Granular SkillEvidence Builder
 *
 * Normalizes disparate external platform records (GitHub, Codeforces, LinkedIn,
 * Manual URLs) plus internal SpaceOne telemetry into one strictly provenanced schema
 * without combining incomparable statistics across platforms.
 */

const { PROVENANCE, PROVIDERS } = require('../utils/provenance');
const { matchTaxonomySkill } = require('./skillTaxonomy');

const buildNormalizedCodingProfileEntry = (connection, snapshot = null) => {
  const metrics = snapshot?.metrics || {};
  const isManual = connection.connectionMethod === 'MANUAL_URL';
  const provenance =
    snapshot?.collectionMethod ||
    (isManual
      ? connection.manualStats?.reportedSolvedCount != null || connection.manualStats?.reportedRating != null
        ? PROVENANCE.USER_REPORTED
        : PROVENANCE.USER_PROVIDED
      : connection.provider === PROVIDERS.LINKEDIN
        ? PROVENANCE.OAUTH_PROFILE
        : PROVENANCE.OFFICIAL_API);

  return {
    id: connection._id ? String(connection._id) : undefined,
    provider: connection.provider,
    username: connection.username || '',
    profileUrl: connection.profileUrl || '',
    connectionMethod: connection.connectionMethod,
    ownershipStatus: connection.ownershipStatus,
    connectionStatus: connection.connectionStatus,
    syncStatus: connection.syncStatus,
    visibility: connection.visibility,
    lastSyncedAt: connection.lastSyncedAt || null,
    nextSyncAt: connection.nextSyncAt || null,
    selectedRepositories: Array.isArray(connection.selectedRepositories) ? connection.selectedRepositories : [],
    manualStats: connection.manualStats || null,
    metrics,
    repositories: Array.isArray(snapshot?.repositories) ? snapshot.repositories : [],
    provenance
  };
};

const normalizeUserProfileBundle = ({
  userId,
  connections = [],
  snapshotsByProvider = new Map(),
  professionalProfile = null,
  spaceoneInternal = null
}) => {
  const codingProfiles = connections.map((conn) =>
    buildNormalizedCodingProfileEntry(conn, snapshotsByProvider.get(conn.provider) || null)
  );

  return {
    userId: String(userId),
    codingProfiles,
    professionalProfile: {
      headline: professionalProfile?.headline || '',
      summary: professionalProfile?.summary || '',
      location: professionalProfile?.location || '',
      careerGoals: professionalProfile?.careerGoals || '',
      graduationYear: professionalProfile?.graduationYear ?? null,
      experienceYears: Number(professionalProfile?.experienceYears) || 0,
      experience: Array.isArray(professionalProfile?.experience) ? professionalProfile.experience : [],
      education: Array.isArray(professionalProfile?.education) ? professionalProfile.education : [],
      skills: Array.isArray(professionalProfile?.skills) ? professionalProfile.skills : [],
      certifications: Array.isArray(professionalProfile?.certifications) ? professionalProfile.certifications : [],
      projects: Array.isArray(professionalProfile?.projects) ? professionalProfile.projects : [],
      achievements: Array.isArray(professionalProfile?.achievements) ? professionalProfile.achievements : [],
      linkedinBasics: professionalProfile?.linkedinBasics || null,
      provenance: PROVENANCE.USER_PROVIDED
    },
    spaceoneInternal: spaceoneInternal || null
  };
};

/**
 * Derive deduplicated SkillEvidence documents with explicit provenance and confidence.
 */
const extractSkillEvidenceRecords = ({ userId, ctx }) => {
  const evidenceMap = new Map();
  const addEvidence = (item) => {
    const key = `${item.skill}::${item.sourceProvider}::${item.evidenceType}`;
    if (!evidenceMap.has(key)) {
      evidenceMap.set(key, { userId, ...item, collectedAt: new Date() });
    }
  };

  const snapshotsByProvider = ctx?.latestSnapshotByProvider instanceof Map ? ctx.latestSnapshotByProvider : new Map();

  // 1. GitHub snapshot evidence (repository languages & selected/public projects)
  const ghSnap = snapshotsByProvider.get(PROVIDERS.GITHUB);
  if (ghSnap) {
    const langRepoCounts = ghSnap.metrics?.languageRepoCounts || {};
    for (const [rawLang, repoCount] of Object.entries(langRepoCounts)) {
      const matched = matchTaxonomySkill(rawLang);
      if (!matched) continue;
      addEvidence({
        skill: matched.skill,
        category: matched.category,
        evidenceType: 'github_repo_language',
        sourceProvider: 'github',
        provenance: PROVENANCE.OFFICIAL_API,
        sourceReference: ghSnap.metrics?.profileUrl || 'GitHub Public API',
        evidenceDescription: `Used in ${repoCount} public GitHub repo(s). Repository metadata alone does not confirm coding mastery.`,
        confidence: Number(repoCount) >= 3 ? 'MEDIUM' : 'LOW'
      });
    }
    if ((ghSnap.repositories || []).length > 0) {
      addEvidence({
        skill: 'Git and Version Control',
        category: 'DEVELOPMENT',
        evidenceType: 'github_public_repositories',
        sourceProvider: 'github',
        provenance: PROVENANCE.OFFICIAL_API,
        sourceReference: 'GitHub Public API',
        evidenceDescription: `${ghSnap.repositories.length} public GitHub repository(ies) inspected.`,
        confidence: ghSnap.repositories.length >= 3 ? 'MEDIUM' : 'LOW'
      });
      addEvidence({
        skill: 'Project Development',
        category: 'PROFESSIONAL',
        evidenceType: 'github_public_repositories',
        sourceProvider: 'github',
        provenance: PROVENANCE.OFFICIAL_API,
        sourceReference: 'GitHub Public API',
        evidenceDescription: `${ghSnap.metrics?.nonForkRepoCount ?? ghSnap.repositories.length} non-fork public GitHub repository(ies).`,
        confidence: (ghSnap.metrics?.nonForkRepoCount || 0) >= 2 ? 'MEDIUM' : 'LOW'
      });
    }
  }

  // 2. Codeforces snapshot evidence (unique accepted problems & tags)
  const cfSnap = snapshotsByProvider.get(PROVIDERS.CODEFORCES);
  if (cfSnap) {
    const tagCounts = cfSnap.metrics?.tagSolvedCounts || {};
    for (const [rawTag, solvedCount] of Object.entries(tagCounts)) {
      const matched = matchTaxonomySkill(rawTag);
      if (!matched) continue;
      addEvidence({
        skill: matched.skill,
        category: matched.category,
        evidenceType: 'codeforces_unique_solved',
        sourceProvider: 'codeforces',
        provenance: PROVENANCE.OFFICIAL_API,
        sourceReference: 'Codeforces Public API',
        evidenceDescription: `${solvedCount} unique accepted Codeforces problem(s) tagged "${rawTag}".`,
        confidence: Number(solvedCount) >= 8 ? 'HIGH' : Number(solvedCount) >= 3 ? 'MEDIUM' : 'LOW'
      });
    }
    if ((cfSnap.metrics?.uniqueSolvedCount || 0) > 0) {
      addEvidence({
        skill: 'Problem Solving',
        category: 'PROFESSIONAL',
        evidenceType: 'codeforces_problem_solving',
        sourceProvider: 'codeforces',
        provenance: PROVENANCE.OFFICIAL_API,
        sourceReference: 'Codeforces Public API',
        evidenceDescription: `${cfSnap.metrics.uniqueSolvedCount} unique problems solved (${cfSnap.metrics.contestCount || 0} contest(s)).`,
        confidence: cfSnap.metrics.uniqueSolvedCount >= 15 ? 'HIGH' : 'MEDIUM'
      });
    }
  }

  // 3. SpaceOne Coding Arena evidence
  const submissions = Array.isArray(ctx?.submissions) ? ctx.submissions : [];
  const problemsById = ctx?.problemsById instanceof Map ? ctx.problemsById : new Map();
  const arenaSolvedKeys = new Set();
  const arenaTagCounts = {};
  const arenaLangCounts = {};

  for (const sub of submissions) {
    if (sub.verdict !== 'ACCEPTED') continue;
    const pid = String(sub.problemId);
    if (!arenaSolvedKeys.has(pid)) {
      arenaSolvedKeys.add(pid);
      const prob = problemsById.get(pid);
      for (const tag of prob?.tags || []) {
        const clean = String(tag || '').trim().toLowerCase();
        if (clean) arenaTagCounts[clean] = (arenaTagCounts[clean] || 0) + 1;
      }
    }
    if (sub.language) {
      const lang = String(sub.language).trim().toLowerCase();
      arenaLangCounts[lang] = (arenaLangCounts[lang] || 0) + 1;
    }
  }

  for (const [lang, cnt] of Object.entries(arenaLangCounts)) {
    const matched = matchTaxonomySkill(lang);
    if (!matched) continue;
    addEvidence({
      skill: matched.skill,
      category: matched.category,
      evidenceType: 'spaceone_arena_accepted_lang',
      sourceProvider: 'spaceone_coding',
      provenance: PROVENANCE.SPACEONE_INTERNAL,
      sourceReference: 'SpaceOne Coding Arena',
      evidenceDescription: `${cnt} accepted SpaceOne Coding Arena submission(s) in ${matched.skill}.`,
      confidence: cnt >= 5 ? 'HIGH' : cnt >= 2 ? 'MEDIUM' : 'LOW'
    });
  }

  for (const [tag, cnt] of Object.entries(arenaTagCounts)) {
    const matched = matchTaxonomySkill(tag);
    if (!matched) continue;
    addEvidence({
      skill: matched.skill,
      category: matched.category,
      evidenceType: 'spaceone_arena_topic_solved',
      sourceProvider: 'spaceone_coding',
      provenance: PROVENANCE.SPACEONE_INTERNAL,
      sourceReference: 'SpaceOne Coding Arena',
      evidenceDescription: `${cnt} unique solved SpaceOne Coding Arena problem(s) in "${tag}".`,
      confidence: cnt >= 5 ? 'HIGH' : cnt >= 2 ? 'MEDIUM' : 'LOW'
    });
  }

  // 4. SpaceOne Learning & Assessments
  const enrolledCourses = Array.isArray(ctx?.enrolledCourses) ? ctx.enrolledCourses : [];
  const progresses = ctx?.progressesByCourseId instanceof Map ? ctx.progressesByCourseId : new Map();
  for (const course of enrolledCourses) {
    const prog = progresses.get(String(course._id));
    const pct = Number(prog?.percent) || 0;
    const tokens = [...(course.tags || []), course.category].filter(Boolean);
    for (const token of tokens) {
      const matched = matchTaxonomySkill(token);
      if (!matched) continue;
      addEvidence({
        skill: matched.skill,
        category: matched.category,
        evidenceType: 'spaceone_course_progress',
        sourceProvider: 'spaceone_learning',
        provenance: PROVENANCE.SPACEONE_INTERNAL,
        sourceReference: course.title,
        evidenceDescription: `${pct}% completed in SpaceOne course "${course.title}".`,
        confidence: pct >= 80 ? 'HIGH' : pct >= 35 ? 'MEDIUM' : 'LOW'
      });
    }
  }

  // 5. User-provided Career Passport / Professional Profile
  const cp = ctx?.user?.careerProfile || {};
  for (const rawSkill of cp.skills || []) {
    const matched = matchTaxonomySkill(rawSkill);
    if (!matched) continue;
    addEvidence({
      skill: matched.skill,
      category: matched.category,
      evidenceType: 'user_declared_skill',
      sourceProvider: 'professional_profile',
      provenance: PROVENANCE.USER_PROVIDED,
      sourceReference: 'Career Passport Professional Profile',
      evidenceDescription: `Listed by user in Career Passport skills ("${rawSkill}").`,
      confidence: 'LOW'
    });
  }

  for (const proj of cp.projects || []) {
    for (const tech of proj.techStack || []) {
      const matched = matchTaxonomySkill(tech);
      if (!matched) continue;
      addEvidence({
        skill: matched.skill,
        category: matched.category,
        evidenceType: 'user_project_tech',
        sourceProvider: 'professional_profile',
        provenance: PROVENANCE.USER_PROVIDED,
        sourceReference: proj.title || 'Project',
        evidenceDescription: `Referenced in user project "${proj.title || 'Untitled'}".`,
        confidence: proj.repoUrl ? 'MEDIUM' : 'LOW'
      });
    }
  }

  return Array.from(evidenceMap.values());
};

module.exports = {
  buildNormalizedCodingProfileEntry,
  normalizeUserProfileBundle,
  extractSkillEvidenceRecords
};
