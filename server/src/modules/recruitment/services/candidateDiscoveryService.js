const mongoose = require('mongoose');
const User = require('../../identity/models/User');
const InstitutionMembership = require('../../identity/models/InstitutionMembership');
const ExternalCodingPlatform = require('../../identity/models/ExternalCodingPlatform');
const CodingSubmission = require('../../coding/models/Submission');
const Enrollment = require('../../learning/models/Enrollment');
const CodingProfileConnection = require('../../integrations/models/CodingProfileConnection');
const CodingProfileSnapshot = require('../../integrations/models/CodingProfileSnapshot');
const SkillAnalysis = require('../../integrations/models/SkillAnalysis');
const {
  CandidateVisibility,
  CandidateContactRequest,
  CandidateShortlist,
  JobApplication,
  RecruiterOrganization,
  RecruitmentActivity
} = require('../models');
const auditService = require('../../rbac/auditService');
const notificationService = require('../../notifications/services/notificationService');
const { createHttpError } = require('./txHelper');

const buildCandidateStatsMaps = async (userIds = []) => {
  if (userIds.length === 0) {
    return {
      codingMap: new Map(),
      externalLinksMap: new Map(),
      learningMap: new Map(),
      institutionMap: new Map(),
      connectedProfilesMap: new Map(),
      skillAnalysisMap: new Map()
    };
  }

  const objectIds = userIds.map((id) => new mongoose.Types.ObjectId(id));

  const [solvedAgg, extLinks, enrollments, instMemberships, connectedConns, connSnapshots, skillAnalyses] = await Promise.all([
    CodingSubmission.aggregate([
      { $match: { userId: { $in: objectIds }, verdict: 'ACCEPTED' } },
      { $group: { _id: { userId: '$userId', problemId: '$problemId' } } },
      { $group: { _id: '$_id.userId', totalSolved: { $sum: 1 } } }
    ]),
    ExternalCodingPlatform.find({ userId: { $in: objectIds } })
      .select('userId platformName profileUrl createdAt')
      .lean(),
    Enrollment.find({ userId: { $in: objectIds }, status: { $in: ['active', 'completed'] } })
      .populate('courseId', 'title category level')
      .lean(),
    InstitutionMembership.find({ userId: { $in: objectIds }, status: 'ACTIVE' })
      .populate('institutionId', 'name slug institutionType')
      .lean(),
    CodingProfileConnection.find({
      userId: { $in: objectIds },
      connectionStatus: 'CONNECTED',
      visibility: { $in: ['RECRUITERS', 'PUBLIC'] }
    })
      .select('userId provider username profileUrl connectionMethod ownershipStatus selectedRepositories lastSyncedAt manualStats visibility')
      .lean(),
    CodingProfileSnapshot.find({ userId: { $in: objectIds } })
      .select('userId provider metrics source collectionMethod capturedAt')
      .sort({ capturedAt: -1 })
      .limit(150)
      .lean(),
    SkillAnalysis.find({ userId: { $in: objectIds } })
      .select('userId strengths improvementAreas confidence limitations analyzedSources createdAt')
      .sort({ analysisVersion: -1 })
      .limit(80)
      .lean()
  ]);

  const codingMap = new Map(solvedAgg.map((row) => [row._id.toString(), { totalSolved: row.totalSolved }]));

  const externalLinksMap = new Map();
  for (const link of extLinks) {
    const key = link.userId.toString();
    if (!externalLinksMap.has(key)) externalLinksMap.set(key, []);
    externalLinksMap.get(key).push({
      id: link._id,
      platformName: link.platformName,
      profileUrl: link.profileUrl
    });
  }

  const learningMap = new Map();
  for (const enr of enrollments) {
    if (!enr.courseId) continue;
    const key = enr.userId.toString();
    if (!learningMap.has(key)) learningMap.set(key, []);
    learningMap.get(key).push({
      courseTitle: enr.courseId.title,
      category: enr.courseId.category || '',
      level: enr.courseId.level || '',
      status: enr.status,
      completedAt: enr.completedAt || null
    });
  }

  const institutionMap = new Map();
  for (const mem of instMemberships) {
    if (!mem.institutionId) continue;
    const key = mem.userId.toString();
    if (!institutionMap.has(key)) institutionMap.set(key, []);
    const instObjId = mem.institutionId._id || mem.institutionId;
    institutionMap.get(key).push({
      institutionId: instObjId.toString(),
      name: mem.institutionId.name || '',
      institutionType: mem.institutionId.institutionType || '',
      role: mem.role
    });
  }

  const snapByUserProvider = new Map();
  for (const snap of connSnapshots) {
    const k = `${snap.userId.toString()}:${snap.provider}`;
    if (!snapByUserProvider.has(k)) {
      snapByUserProvider.set(k, snap);
    }
  }

  const connectedProfilesMap = new Map();
  for (const conn of connectedConns) {
    const uid = conn.userId.toString();
    const snap = snapByUserProvider.get(`${uid}:${conn.provider}`) || null;
    if (!connectedProfilesMap.has(uid)) connectedProfilesMap.set(uid, []);
    connectedProfilesMap.get(uid).push({
      provider: conn.provider,
      username: conn.username || '',
      profileUrl: conn.profileUrl || '',
      connectionMethod: conn.connectionMethod,
      ownershipStatus: conn.ownershipStatus,
      lastSyncedAt: conn.lastSyncedAt || null,
      provenance: snap?.collectionMethod || (conn.connectionMethod === 'MANUAL_URL' ? 'USER_PROVIDED' : 'OFFICIAL_API'),
      selectedRepositories: Array.isArray(conn.selectedRepositories) ? conn.selectedRepositories : [],
      manualStats: conn.manualStats || null,
      metricsSummary: snap?.metrics
        ? {
            publicRepoCount: snap.metrics.publicRepoCount ?? null,
            totalStars: snap.metrics.totalStars ?? null,
            languageRepoCounts: snap.metrics.languageRepoCounts || null,
            currentRating: snap.metrics.currentRating ?? null,
            maxRating: snap.metrics.maxRating ?? null,
            currentRank: snap.metrics.currentRank || null,
            uniqueSolvedCount: snap.metrics.uniqueSolvedCount ?? null,
            contestCount: snap.metrics.contestCount ?? null
          }
        : null
    });
  }

  const skillAnalysisMap = new Map();
  for (const sa of skillAnalyses) {
    const uid = sa.userId.toString();
    if (!skillAnalysisMap.has(uid)) {
      skillAnalysisMap.set(uid, {
        strengths: (sa.strengths || []).slice(0, 6),
        improvementAreasCount: (sa.improvementAreas || []).length,
        confidence: sa.confidence || 'LOW',
        limitations: sa.limitations || [],
        analyzedAt: sa.createdAt || null,
        advisoryNote: 'Normalized skill evidence only. Requires human review; missing external profiles are not penalized.'
      });
    }
  }

  return { codingMap, externalLinksMap, learningMap, institutionMap, connectedProfilesMap, skillAnalysisMap };
};

const projectCandidateCard = ({
  user,
  visibility,
  codingStats,
  institutions = [],
  savedSet = new Set()
}) => {
  const sharing = visibility?.sharing || {};
  const cp = user.careerProfile || {};
  const allowBasic = sharing.basicProfile !== false;

  return {
    id: user._id.toString(),
    name: allowBasic ? user.name : 'Discoverable Candidate',
    avatarUrl: allowBasic ? user.avatarUrl || '' : '',
    headline: allowBasic ? cp.headline || '' : '',
    bio: allowBasic ? user.bio || '' : '',
    location: allowBasic ? cp.location || '' : '',
    experienceYears: allowBasic ? cp.experienceYears || 0 : null,
    discoverability: visibility?.discoverability || 'RECRUITER_DISCOVERABLE',
    graduationYear: sharing.education !== false ? cp.graduationYear || null : null,
    educationSummary:
      sharing.education !== false && Array.isArray(cp.education) && cp.education.length > 0
        ? cp.education[0]
        : null,
    institutions: sharing.education !== false ? institutions.map((i) => i.name) : [],
    skills: sharing.skills !== false ? cp.skills || [] : [],
    projectCount: sharing.projects !== false && Array.isArray(cp.projects) ? cp.projects.length : 0,
    relevantProjects:
      sharing.projects !== false && Array.isArray(cp.projects)
        ? cp.projects.slice(0, 2).map((p) => ({ title: p.title, techStack: p.techStack || [] }))
        : [],
    achievementCount:
      sharing.achievements !== false && Array.isArray(cp.achievements)
        ? cp.achievements.length
        : 0,
    highlights:
      sharing.achievements !== false && Array.isArray(cp.achievements)
        ? cp.achievements.slice(0, 2).map((a) => a.title)
        : [],
    codingSolvedCount:
      sharing.codingActivity !== false ? codingStats?.totalSolved || 0 : null,
    isSaved: savedSet.has(user._id.toString())
  };
};

const searchCandidates = async ({ recruitmentScope = null, organizationId = null, query = {} }) => {
  const page = Math.max(parseInt(query.page, 10) || 1, 1);
  const limit = Math.min(Math.max(parseInt(query.limit, 10) || 12, 1), 50);
  const effectiveOrgId = recruitmentScope?.organizationId || organizationId || null;

  let institutionStudentIds = null;
  const visQuery = {
    discoverability: 'RECRUITER_DISCOVERABLE'
  };

  if (recruitmentScope?.mode === 'INSTITUTION_SCOPED') {
    const authInstIds = (recruitmentScope.authorizedInstitutionIds || []).filter((id) =>
      mongoose.isValidObjectId(id)
    );
    if (authInstIds.length === 0) {
      return { candidates: [], meta: { page, limit, total: 0, pages: 1 } };
    }
    const instStudents = await InstitutionMembership.find({
      institutionId: { $in: authInstIds },
      role: 'STUDENT',
      status: 'ACTIVE'
    })
      .select('userId')
      .lean();
    institutionStudentIds = [...new Set(instStudents.map((s) => s.userId))];
    if (institutionStudentIds.length === 0) {
      return { candidates: [], meta: { page, limit, total: 0, pages: 1 } };
    }
    visQuery.userId = { $in: institutionStudentIds };
    visQuery.discoverability = { $in: ['RECRUITER_DISCOVERABLE', 'INSTITUTION_ONLY'] };
  } else if (effectiveOrgId) {
    visQuery.revokedOrganizationIds = { $ne: effectiveOrgId };
  }

  const visibilities = await CandidateVisibility.find(visQuery).lean();

  if (visibilities.length === 0) {
    return { candidates: [], meta: { page, limit, total: 0, pages: 1 } };
  }

  const visMap = new Map(visibilities.map((v) => [v.userId.toString(), v]));
  const candidateIds = visibilities.map((v) => v.userId);

  const [users, savedDocs, statsMaps] = await Promise.all([
    User.find({ _id: { $in: candidateIds }, status: 'ACTIVE' })
      .select('name avatarUrl bio careerProfile createdAt')
      .lean(),
    effectiveOrgId
      ? CandidateShortlist.find({ organizationId: effectiveOrgId, candidateId: { $in: candidateIds } })
          .select('candidateId')
          .lean()
      : Promise.resolve([]),
    buildCandidateStatsMaps(candidateIds)
  ]);

  const savedSet = new Set(savedDocs.map((s) => s.candidateId.toString()));

  const searchText = typeof query.q === 'string' ? query.q.trim().toLowerCase() : '';
  const skillFilters = typeof query.skills === 'string'
    ? query.skills.split(',').map((s) => s.trim().toLowerCase()).filter(Boolean)
    : [];
  const educationFilter =
    typeof query.education === 'string' ? query.education.trim().toLowerCase() : '';
  const locationFilter =
    typeof query.location === 'string' ? query.location.trim().toLowerCase() : '';
  const institutionFilter =
    typeof query.institutionId === 'string' && mongoose.isValidObjectId(query.institutionId)
      ? query.institutionId.trim()
      : '';
  const gradYearFilter = query.graduationYear ? Number(query.graduationYear) : null;
  const minExperience = query.minExperience !== undefined && query.minExperience !== '' ? Number(query.minExperience) : null;
  const minProjects = query.minProjects !== undefined && query.minProjects !== '' ? Number(query.minProjects) : null;
  const hasAchievements = query.hasAchievements === 'true' || query.hasAchievements === true;
  const minCodingSolved =
    query.minCodingSolved !== undefined && query.minCodingSolved !== ''
      ? Number(query.minCodingSolved)
      : null;

  const filtered = [];
  for (const user of users) {
    const uid = user._id.toString();
    const vis = visMap.get(uid);
    if (!vis) continue;
    const sharing = vis.sharing || {};
    const cp = user.careerProfile || {};
    const institutions = statsMaps.institutionMap.get(uid) || [];
    const codingStats = statsMaps.codingMap.get(uid) || { totalSolved: 0 };

    if (skillFilters.length > 0) {
      if (sharing.skills === false) continue;
      const connectedConns = sharing.connectedProfiles !== false ? statsMaps.connectedProfilesMap.get(uid) || [] : [];
      const skillIntel = sharing.skillIntelligence !== false ? statsMaps.skillAnalysisMap.get(uid) : null;
      const candidateSkills = [
        ...(cp.skills || []),
        ...((skillIntel?.strengths || []).map((s) => s.skill)),
        ...connectedConns.flatMap((c) => [
          ...Object.keys(c.metricsSummary?.languageRepoCounts || {}),
          ...(c.selectedRepositories || []).map((r) => r.language).filter(Boolean)
        ])
      ].map((s) => String(s).toLowerCase());
      const matchesAll = skillFilters.every((reqSkill) =>
        candidateSkills.some((cs) => cs.includes(reqSkill))
      );
      if (!matchesAll) continue;
    }

    if (educationFilter) {
      if (sharing.education === false) continue;
      const eduText = (cp.education || [])
        .map((e) => `${e.institution} ${e.degree} ${e.fieldOfStudy}`.toLowerCase())
        .join(' ');
      if (!eduText.includes(educationFilter)) continue;
    }

    if (institutionFilter) {
      if (sharing.education === false) continue;
      if (!institutions.some((i) => i.institutionId === institutionFilter)) continue;
    }

    if (gradYearFilter && Number.isInteger(gradYearFilter)) {
      if (sharing.education === false) continue;
      if (cp.graduationYear !== gradYearFilter) continue;
    }

    if (minExperience !== null && Number.isFinite(minExperience)) {
      if (sharing.basicProfile === false) continue;
      if ((cp.experienceYears || 0) < minExperience) continue;
    }

    if (minProjects !== null && Number.isFinite(minProjects)) {
      if (sharing.projects === false) continue;
      if ((cp.projects || []).length < minProjects) continue;
    }

    if (hasAchievements) {
      if (sharing.achievements === false) continue;
      if (!Array.isArray(cp.achievements) || cp.achievements.length === 0) continue;
    }

    if (minCodingSolved !== null && Number.isFinite(minCodingSolved)) {
      if (sharing.codingActivity === false) continue;
      if ((codingStats.totalSolved || 0) < minCodingSolved) continue;
    }

    if (locationFilter) {
      if (sharing.basicProfile === false) continue;
      if (!(cp.location || '').toLowerCase().includes(locationFilter)) continue;
    }

    if (searchText) {
      const searchableParts = [];
      if (sharing.basicProfile !== false) {
        searchableParts.push(user.name, cp.headline, user.bio, cp.location);
      }
      if (sharing.skills !== false) {
        searchableParts.push(...(cp.skills || []));
      }
      if (sharing.projects !== false) {
        searchableParts.push(...(cp.projects || []).map((p) => `${p.title} ${(p.techStack || []).join(' ')}`));
      }
      if (sharing.education !== false) {
        searchableParts.push(...(cp.education || []).map((e) => `${e.institution} ${e.degree}`));
      }
      if (sharing.connectedProfiles !== false) {
        const conns = statsMaps.connectedProfilesMap.get(uid) || [];
        searchableParts.push(
          ...conns.flatMap((c) => [
            c.provider,
            c.username,
            ...Object.keys(c.metricsSummary?.languageRepoCounts || {}),
            ...(c.selectedRepositories || []).map((r) => `${r.name} ${r.language}`)
          ])
        );
      }
      if (sharing.skillIntelligence !== false) {
        const si = statsMaps.skillAnalysisMap.get(uid);
        if (si?.strengths) searchableParts.push(...si.strengths.map((s) => s.skill));
      }
      const haystack = searchableParts.filter(Boolean).join(' ').toLowerCase();
      if (!haystack.includes(searchText)) continue;
    }

    filtered.push(
      projectCandidateCard({
        user,
        visibility: vis,
        codingStats,
        institutions,
        savedSet
      })
    );
  }

  const sortBy = typeof query.sort === 'string' ? query.sort : 'codingActivity';
  filtered.sort((a, b) => {
    if (sortBy === 'experience') {
      return (b.experienceYears || 0) - (a.experienceYears || 0);
    }
    if (sortBy === 'projects') {
      return (b.projectCount || 0) - (a.projectCount || 0);
    }
    if (sortBy === 'name') {
      return (a.name || '').localeCompare(b.name || '');
    }
    return (b.codingSolvedCount || 0) - (a.codingSolvedCount || 0);
  });

  const total = filtered.length;
  const skip = (page - 1) * limit;
  const paginated = filtered.slice(skip, skip + limit);

  return {
    candidates: paginated,
    meta: {
      page,
      limit,
      total,
      pages: Math.ceil(total / limit) || 1
    }
  };
};

const buildAuthorizedProfilePayload = ({
  user,
  visibility,
  contactRequest,
  codingStats,
  externalLinks,
  connectedProfiles = [],
  skillIntelligence = null,
  learningAchievements,
  institutions,
  isSaved
}) => {
  const sharing = visibility.sharing || {};
  const cp = user.careerProfile || {};
  const allowBasic = sharing.basicProfile !== false;
  const allowContact =
    sharing.contactInfo === true &&
    contactRequest &&
    contactRequest.status === 'ACCEPTED';

  return {
    id: user._id.toString(),
    discoverability: visibility.discoverability,
    name: allowBasic ? user.name : 'Discoverable Candidate',
    avatarUrl: allowBasic ? user.avatarUrl || '' : '',
    bio: allowBasic ? user.bio || '' : '',
    headline: allowBasic ? cp.headline || '' : '',
    location: allowBasic ? cp.location || '' : '',
    experienceYears: allowBasic ? cp.experienceYears || 0 : null,
    experience: allowBasic ? cp.experience || [] : [],
    graduationYear: sharing.education !== false ? cp.graduationYear || null : null,
    education: sharing.education !== false ? cp.education || [] : [],
    institutions: sharing.education !== false ? institutions : [],
    skills: sharing.skills !== false ? cp.skills || [] : [],
    projects: sharing.projects !== false ? cp.projects || [] : [],
    achievements: sharing.achievements !== false ? cp.achievements || [] : [],
    certifications: sharing.certifications !== false ? cp.certifications || [] : [],
    codingActivity: sharing.codingActivity !== false ? codingStats : null,
    externalCodingLinks: sharing.externalCodingLinks !== false ? externalLinks : [],
    connectedProfiles: sharing.connectedProfiles !== false ? connectedProfiles : [],
    skillIntelligence: sharing.skillIntelligence !== false ? skillIntelligence : null,
    learningAchievements: sharing.learningAchievements !== false ? learningAchievements : [],
    contact: allowContact
      ? {
          email: user.email,
          phone: cp.phone || '',
          authorized: true
        }
      : {
          authorized: false,
          requestStatus: contactRequest?.status || null
        },
    permittedSections: {
      basicProfile: sharing.basicProfile !== false,
      education: sharing.education !== false,
      skills: sharing.skills !== false,
      projects: sharing.projects !== false,
      achievements: sharing.achievements !== false,
      certifications: sharing.certifications !== false,
      codingActivity: sharing.codingActivity !== false,
      externalCodingLinks: sharing.externalCodingLinks !== false,
      connectedProfiles: sharing.connectedProfiles !== false,
      skillIntelligence: sharing.skillIntelligence !== false,
      learningAchievements: sharing.learningAchievements !== false,
      contactInfo: allowContact
    },
    isSaved
  };
};

const getAuthorizedCandidateProfile = async ({
  recruitmentScope = null,
  organizationId = null,
  candidateId,
  actor,
  ipAddress = ''
}) => {
  if (!mongoose.isValidObjectId(candidateId)) {
    throw createHttpError('Invalid candidate ID', 400);
  }

  const user = await User.findById(candidateId)
    .select('name email avatarUrl bio status careerProfile')
    .lean();
  if (!user || user.status !== 'ACTIVE') {
    throw createHttpError('Candidate not found', 404);
  }

  const effectiveOrgId = recruitmentScope?.organizationId || organizationId || null;
  const isInstitutionScoped = recruitmentScope?.mode === 'INSTITUTION_SCOPED';
  const authInstIds = isInstitutionScoped ? recruitmentScope.authorizedInstitutionIds || [] : [];

  let isInstStudent = false;
  if (isInstitutionScoped) {
    if (authInstIds.length === 0) {
      throw createHttpError('Forbidden: no authorized placement institution scope', 403);
    }
    const instMembership = await InstitutionMembership.exists({
      userId: candidateId,
      institutionId: { $in: authInstIds },
      status: 'ACTIVE'
    });
    const appliedToInst = await JobApplication.exists({
      ownerInstitutionId: { $in: authInstIds },
      candidateId,
      status: { $ne: 'WITHDRAWN' }
    });
    if (!instMembership && !appliedToInst) {
      throw createHttpError('Forbidden: candidate does not belong to your authorized institution', 403);
    }
    isInstStudent = Boolean(instMembership);
  }

  const [visibility, hasAppliedToOrg, contactRequest, shortlistEntry, statsMaps, org] =
    await Promise.all([
      CandidateVisibility.findOne({ userId: candidateId }).lean(),
      effectiveOrgId
        ? JobApplication.exists({
            organizationId: effectiveOrgId,
            candidateId,
            status: { $ne: 'WITHDRAWN' }
          })
        : Promise.resolve(false),
      effectiveOrgId
        ? CandidateContactRequest.findOne({ organizationId: effectiveOrgId, candidateId })
            .sort({ createdAt: -1 })
            .lean()
        : Promise.resolve(null),
      effectiveOrgId
        ? CandidateShortlist.exists({ organizationId: effectiveOrgId, candidateId })
        : Promise.resolve(false),
      buildCandidateStatsMaps([candidateId]),
      effectiveOrgId
        ? RecruiterOrganization.findById(effectiveOrgId).select('companyName').lean()
        : Promise.resolve(null)
    ]);

  const isRevoked =
    effectiveOrgId &&
    visibility &&
    Array.isArray(visibility.revokedOrganizationIds) &&
    visibility.revokedOrganizationIds.some((id) => id.toString() === String(effectiveOrgId));

  if (isRevoked) {
    throw createHttpError('This candidate has revoked access for your organization', 403);
  }

  const isPubliclyDiscoverable = visibility?.discoverability === 'RECRUITER_DISCOVERABLE';
  const isInstitutionDiscoverable =
    isInstitutionScoped &&
    isInstStudent &&
    visibility?.discoverability === 'INSTITUTION_ONLY';
  const isPlatformAdminReader =
    recruitmentScope?.mode === 'PLATFORM_ALL' || recruitmentScope?.mode === 'PLATFORM_SCOPED';

  if (!isPubliclyDiscoverable && !isInstitutionDiscoverable && !hasAppliedToOrg && !isPlatformAdminReader) {
    throw createHttpError('Candidate profile is not discoverable', 403);
  }

  const effectiveVisibility = visibility || {
    discoverability: 'PRIVATE',
    sharing: {
      basicProfile: true,
      education: true,
      skills: true,
      projects: true,
      achievements: true,
      certifications: true,
      codingActivity: true,
      externalCodingLinks: true,
      learningAchievements: true,
      contactInfo: false
    }
  };

  const uid = user._id.toString();
  const profile = buildAuthorizedProfilePayload({
    user,
    visibility: effectiveVisibility,
    contactRequest,
    codingStats: statsMaps.codingMap.get(uid) || { totalSolved: 0 },
    externalLinks: statsMaps.externalLinksMap.get(uid) || [],
    connectedProfiles: statsMaps.connectedProfilesMap.get(uid) || [],
    skillIntelligence: statsMaps.skillAnalysisMap.get(uid) || null,
    learningAchievements: statsMaps.learningMap.get(uid) || [],
    institutions: statsMaps.institutionMap.get(uid) || [],
    isSaved: Boolean(shortlistEntry)
  });

  await Promise.all([
    auditService.recordAuditEvent({
      actorId: actor._id,
      targetUserId: user._id,
      action: 'recruitment.candidate_profile.viewed',
      ipAddress,
      status: 'SUCCESS',
      metadata: {
        organizationId: effectiveOrgId ? String(effectiveOrgId) : null,
        scopeMode: recruitmentScope?.mode || 'RECRUITER_ORG_SCOPED',
        companyName: org?.companyName || '',
        contactAuthorized: Boolean(profile.contact?.authorized)
      }
    }),
    effectiveOrgId
      ? RecruitmentActivity.create({
          organizationId: effectiveOrgId,
          actorId: actor._id,
          candidateId: user._id,
          action: 'candidate_profile.viewed',
          visibilityScope: 'CANDIDATE_AUDIT',
          summary: `${org?.companyName || 'Recruiter'} viewed your Career Passport profile`
        })
      : Promise.resolve()
  ]);

  return profile;
};

const createContactRequest = async ({
  organizationId,
  candidateId,
  payload = {},
  actor,
  ipAddress = ''
}) => {
  if (!mongoose.isValidObjectId(candidateId)) {
    throw createHttpError('Invalid candidate ID', 400);
  }

  const user = await User.findById(candidateId).select('_id name status').lean();
  if (!user || user.status !== 'ACTIVE') {
    throw createHttpError('Candidate not found', 404);
  }

  const [visibility, hasAppliedToOrg, org] = await Promise.all([
    CandidateVisibility.findOne({ userId: candidateId }).lean(),
    JobApplication.exists({ organizationId, candidateId, status: { $ne: 'WITHDRAWN' } }),
    RecruiterOrganization.findById(organizationId).select('companyName').lean()
  ]);

  const isRevoked =
    visibility &&
    Array.isArray(visibility.revokedOrganizationIds) &&
    visibility.revokedOrganizationIds.some((id) => id.toString() === String(organizationId));

  if (isRevoked) {
    throw createHttpError('Candidate has revoked access for your organization', 403);
  }

  if (visibility?.discoverability !== 'RECRUITER_DISCOVERABLE' && !hasAppliedToOrg) {
    throw createHttpError('Candidate is not discoverable for contact requests', 403);
  }

  const existingActive = await CandidateContactRequest.findOne({
    organizationId,
    candidateId,
    status: { $in: ['PENDING', 'ACCEPTED'] }
  }).lean();

  if (existingActive) {
    throw createHttpError(
      existingActive.status === 'ACCEPTED'
        ? 'Contact access has already been granted by this candidate'
        : 'A contact request is already pending for this candidate',
      409
    );
  }

  const opportunityId =
    payload.opportunityId && mongoose.isValidObjectId(payload.opportunityId)
      ? payload.opportunityId
      : null;

  const requestDoc = await CandidateContactRequest.create({
    organizationId,
    candidateId,
    requestedBy: actor._id,
    opportunityId,
    message: String(payload.message || '').trim().slice(0, 1000),
    status: 'PENDING'
  });

  await Promise.all([
    auditService.recordAuditEvent({
      actorId: actor._id,
      targetUserId: candidateId,
      action: 'recruitment.contact_request.created',
      ipAddress,
      status: 'SUCCESS',
      metadata: {
        organizationId: String(organizationId),
        requestId: requestDoc._id.toString()
      }
    }),
    RecruitmentActivity.create({
      organizationId,
      actorId: actor._id,
      candidateId,
      opportunityId,
      action: 'contact_request.sent',
      visibilityScope: 'CANDIDATE_AUDIT',
      summary: `${org?.companyName || 'A recruiter organization'} requested contact information access`
    }),
    notificationService.createBulkNotifications({
      recipientIds: [candidateId],
      senderId: actor._id,
      type: 'RECRUITMENT_CONTACT_REQUESTED',
      title: `Contact request from ${org?.companyName || 'Recruiter'}`,
      message: `${org?.companyName || 'A verified recruiter'} would like permission to view your contact details.`,
      resourceType: 'contact_request',
      resourceId: requestDoc._id,
      actionUrl: '/careers/invitations',
      dedupeKey: `contact-req:${requestDoc._id}`
    })
  ]);

  return requestDoc.toObject();
};

const buildConsentedPassportSnapshot = async (userId) => {
  const [user, vis, statsMaps] = await Promise.all([
    User.findById(userId).select('name email avatarUrl bio careerProfile').lean(),
    CandidateVisibility.findOne({ userId }).lean(),
    buildCandidateStatsMaps([userId])
  ]);
  if (!user) return {};

  const sharing = vis?.sharing || {};
  const cp = user.careerProfile || {};
  const uid = user._id.toString();

  return {
    name: user.name,
    headline: sharing.basicProfile !== false ? cp.headline || '' : '',
    bio: sharing.basicProfile !== false ? user.bio || '' : '',
    location: sharing.basicProfile !== false ? cp.location || '' : '',
    experienceYears: sharing.basicProfile !== false ? cp.experienceYears || 0 : 0,
    graduationYear: sharing.education !== false ? cp.graduationYear || null : null,
    education: sharing.education !== false ? cp.education || [] : [],
    skills: sharing.skills !== false ? cp.skills || [] : [],
    projects: sharing.projects !== false ? cp.projects || [] : [],
    achievements: sharing.achievements !== false ? cp.achievements || [] : [],
    certifications: sharing.certifications !== false ? cp.certifications || [] : [],
    codingActivity:
      sharing.codingActivity !== false ? statsMaps.codingMap.get(uid) || { totalSolved: 0 } : null,
    externalCodingLinks:
      sharing.externalCodingLinks !== false ? statsMaps.externalLinksMap.get(uid) || [] : [],
    learningAchievements:
      sharing.learningAchievements !== false ? statsMaps.learningMap.get(uid) || [] : []
  };
};

module.exports = {
  buildCandidateStatsMaps,
  projectCandidateCard,
  searchCandidates,
  getAuthorizedCandidateProfile,
  createContactRequest,
  buildConsentedPassportSnapshot
};
