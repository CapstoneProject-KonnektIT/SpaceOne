/**
 * Centralized Least-Privilege AI Context Service
 *
 * Retrieves strictly scoped, minimized facts from existing SpaceOne Mongoose models.
 * - Enforces user ownership, institution tenant isolation, and recruiter consent.
 * - Never selects passwords, refresh tokens, phone/email contact fields (unless self-owned study),
 *   hidden coding test cases, reference solutions, or active exam answers.
 */

const mongoose = require('mongoose');
const User = require('../../identity/models/User');
const Institution = require('../../identity/models/Institution');
const InstitutionMembership = require('../../identity/models/InstitutionMembership');
const ExternalCodingPlatform = require('../../identity/models/ExternalCodingPlatform');
const CodingProfileConnection = require('../../integrations/models/CodingProfileConnection');
const CodingProfileSnapshot = require('../../integrations/models/CodingProfileSnapshot');
const ProfessionalProfile = require('../../integrations/models/ProfessionalProfile');
const CodingProblem = require('../../coding/models/Problem');
const CodingSubmission = require('../../coding/models/Submission');
const Course = require('../../learning/models/Course');
const CourseModule = require('../../learning/models/CourseModule');
const Lesson = require('../../learning/models/Lesson');
const Enrollment = require('../../learning/models/Enrollment');
const LearningProgress = require('../../learning/models/LearningProgress');
const Assignment = require('../../learning/models/Assignment');
const AssignmentSubmission = require('../../learning/models/AssignmentSubmission');
const Exam = require('../../learning/models/Exam');
const ExamEvaluation = require('../../learning/models/ExamEvaluation');
const RecruiterOrganization = require('../../recruitment/models/RecruiterOrganization');
const JobOpportunity = require('../../recruitment/models/JobOpportunity');
const AIUsage = require('../models/AIUsage');
const { isPlatformAdminRole, INSTITUTION_ROLES } = require('../../rbac/roles');
const rbacService = require('../../rbac/rbacService');
const { createHttpError } = require('./aiPermissionService');

const loadStudentCareerContext = async (userId) => {
  const [user, memberships, submissions, enrollments, progresses, assignmentSubs, examEvals, externalPlatforms, profileConnections, professionalProfileDoc] =
    await Promise.all([
      User.findById(userId).select('name bio careerProfile isEmailVerified createdAt').lean(),
      rbacService.listActiveInstitutionMemberships(userId),
      CodingSubmission.find({ userId })
        .select('problemId language verdict passedCount totalCount createdAt')
        .sort({ createdAt: -1 })
        .limit(200)
        .lean(),
      Enrollment.find({ userId })
        .select('courseId status enrolledAt completedAt')
        .lean(),
      LearningProgress.find({ userId })
        .select('courseId completedLessonIds percent completedAt updatedAt')
        .lean(),
      AssignmentSubmission.find({ userId })
        .select('assignmentId submittedAt grade.score')
        .limit(50)
        .lean(),
      ExamEvaluation.find({ userId })
        .select('examId totalScore maxScore percentage passed publishedAt')
        .limit(50)
        .lean(),
      ExternalCodingPlatform.find({ userId }).select('platformName profileUrl').lean(),
      CodingProfileConnection.find({ userId, connectionStatus: { $ne: 'DISCONNECTED' } })
        .select('-oauthCredentials')
        .lean(),
      ProfessionalProfile.findOne({ userId }).lean()
    ]);

  if (!user) {
    throw createHttpError('User account not found', 404, 'USER_NOT_FOUND');
  }

  const instIds = memberships.map((m) => m.institutionId).filter(Boolean);
  const problemIds = [...new Set(submissions.map((s) => String(s.problemId)).filter(Boolean))];
  const enrolledCourseIds = [...new Set(enrollments.map((e) => String(e.courseId)).filter(Boolean))];

  const courseVisibilityFilter = {
    status: 'published',
    $or: [{ scope: 'global' }, ...(instIds.length > 0 ? [{ scope: 'institution', institutionId: { $in: instIds } }] : [])]
  };

  const problemVisibilityFilter = {
    status: 'PUBLISHED',
    $or: [{ scope: 'GLOBAL' }, ...(instIds.length > 0 ? [{ scope: 'INSTITUTION', institutionId: { $in: instIds } }] : [])]
  };

  const activeConnectionIds = profileConnections.map((c) => c._id);

  const [problems, catalogProblems, enrolledCourses, catalogCourses, profileSnapshots] = await Promise.all([
    problemIds.length > 0
      ? CodingProblem.find({ _id: { $in: problemIds } })
          .select('title slug difficulty tags supportedLanguages')
          .lean()
      : [],
    CodingProblem.find(problemVisibilityFilter)
      .select('title slug difficulty tags supportedLanguages scope')
      .limit(60)
      .lean(),
    enrolledCourseIds.length > 0
      ? Course.find({ _id: { $in: enrolledCourseIds } })
          .select('title slug category level tags status')
          .lean()
      : [],
    Course.find(courseVisibilityFilter)
      .select('title slug description category level tags scope averageRating ratingsCount')
      .limit(40)
      .lean(),
    activeConnectionIds.length > 0
      ? CodingProfileSnapshot.find({ userId, connectionId: { $in: activeConnectionIds } })
          .sort({ capturedAt: -1 })
          .limit(20)
          .lean()
      : []
  ]);

  const latestSnapshotByProvider = new Map();
  for (const snap of profileSnapshots) {
    if (!latestSnapshotByProvider.has(snap.provider)) {
      latestSnapshotByProvider.set(snap.provider, snap);
    }
  }

  const cp = user.careerProfile || {};
  const pp = professionalProfileDoc || {};
  // Strip private phone from context before downstream usage
  const sanitizedProfile = {
    headline: pp.headline || cp.headline || '',
    summary: pp.summary || '',
    location: pp.location || cp.location || '',
    graduationYear: pp.graduationYear ?? cp.graduationYear ?? null,
    experienceYears: Number(pp.experienceYears ?? cp.experienceYears) || 0,
    skills: Array.isArray(pp.skills) && pp.skills.length > 0 ? pp.skills : Array.isArray(cp.skills) ? cp.skills : [],
    education: Array.isArray(pp.education) && pp.education.length > 0 ? pp.education : Array.isArray(cp.education) ? cp.education : [],
    experience: Array.isArray(pp.experience) && pp.experience.length > 0 ? pp.experience : Array.isArray(cp.experience) ? cp.experience : [],
    projects: Array.isArray(pp.projects) && pp.projects.length > 0 ? pp.projects : Array.isArray(cp.projects) ? cp.projects : [],
    achievements: Array.isArray(pp.achievements) && pp.achievements.length > 0 ? pp.achievements : Array.isArray(cp.achievements) ? cp.achievements : [],
    certifications: Array.isArray(pp.certifications) && pp.certifications.length > 0 ? pp.certifications : Array.isArray(cp.certifications) ? cp.certifications : [],
    careerGoals: pp.careerGoals || cp.careerGoals || '',
    linkedinBasics: pp.linkedinBasics || null
  };

  return {
    user: {
      id: String(user._id),
      bio: user.bio || '',
      isEmailVerified: Boolean(user.isEmailVerified),
      careerProfile: sanitizedProfile
    },
    institutionIds: instIds.map((id) => String(id)),
    submissions,
    problemsById: new Map(problems.map((p) => [String(p._id), p])),
    catalogProblems,
    enrollments,
    progressesByCourseId: new Map(progresses.map((p) => [String(p.courseId), p])),
    enrolledCourses,
    catalogCourses,
    assignmentSubs,
    examEvals,
    externalPlatforms,
    profileConnections,
    latestSnapshotByProvider
  };
};

/**
 * Load ONLY public coding problem fields (explicitly strips hidden testCases & referenceSolutions).
 */
const loadCodingProblemContext = async (userId, problemIdOrSlug) => {
  const isObjectId = mongoose.isValidObjectId(problemIdOrSlug);
  const query = isObjectId ? { _id: problemIdOrSlug } : { slug: String(problemIdOrSlug || '').toLowerCase() };

  // Never select +testCases or +referenceSolutions
  const problem = await CodingProblem.findOne(query)
    .select('title slug description inputFormat outputFormat constraints difficulty tags supportedLanguages scope institutionId status sampleCases')
    .lean();

  if (!problem || problem.status !== 'PUBLISHED') {
    throw createHttpError('Coding problem not found or unavailable', 404, 'PROBLEM_NOT_FOUND');
  }

  if (problem.scope === 'INSTITUTION' && problem.institutionId) {
    const member = await InstitutionMembership.exists({
      userId,
      institutionId: problem.institutionId,
      status: 'ACTIVE'
    });
    if (!member) {
      throw createHttpError('You do not have access to this institution coding problem', 403, 'FORBIDDEN_PROBLEM');
    }
  }

  const recentSubmissions = await CodingSubmission.find({ userId, problemId: problem._id })
    .select('language verdict passedCount totalCount compileError createdAt')
    .sort({ createdAt: -1 })
    .limit(5)
    .lean();

  return {
    problem: {
      id: String(problem._id),
      title: problem.title,
      slug: problem.slug,
      description: String(problem.description || '').slice(0, 3500),
      inputFormat: String(problem.inputFormat || '').slice(0, 800),
      outputFormat: String(problem.outputFormat || '').slice(0, 800),
      constraints: String(problem.constraints || '').slice(0, 800),
      difficulty: problem.difficulty,
      tags: Array.isArray(problem.tags) ? problem.tags : [],
      supportedLanguages: Array.isArray(problem.supportedLanguages) ? problem.supportedLanguages : [],
      sampleCases: Array.isArray(problem.sampleCases) ? problem.sampleCases.slice(0, 4) : []
    },
    recentSubmissions
  };
};

const loadAuthorizedCourseContext = async (user, courseId, { requireInstructor = false } = {}) => {
  if (!courseId || !mongoose.isValidObjectId(courseId)) {
    throw createHttpError('Invalid course ID', 400, 'INVALID_COURSE_ID');
  }

  const course = await Course.findById(courseId)
    .select('title slug description category level tags scope institutionId ownerId instructors status')
    .lean();

  if (!course) {
    throw createHttpError('Course not found', 404, 'COURSE_NOT_FOUND');
  }

  const isAdmin = isPlatformAdminRole(user.platformRole);
  const uid = String(user._id);
  const isOwnerOrInstructor =
    String(course.ownerId) === uid || (course.instructors || []).some((id) => String(id) === uid);

  let hasInstStaff = false;
  let hasInstMember = false;
  if (course.institutionId) {
    const mem = await rbacService.getActiveInstitutionMembership(user._id, course.institutionId);
    hasInstMember = Boolean(mem);
    hasInstStaff = Boolean(
      mem && [INSTITUTION_ROLES.INSTITUTION_TEACHER, INSTITUTION_ROLES.INSTITUTION_ADMIN].includes(mem.role)
    );
  }

  if (!isAdmin && course.scope === 'institution' && !hasInstMember) {
    throw createHttpError(
      'Forbidden: active membership in an active institution is required for this course',
      403,
      'FORBIDDEN_COURSE'
    );
  }

  if (requireInstructor) {
    if (!isAdmin && !isOwnerOrInstructor && !hasInstStaff) {
      throw createHttpError('You are not authorized to manage or analyze this course', 403, 'FORBIDDEN_COURSE');
    }
  } else {
    const enrolled = await Enrollment.exists({ userId: user._id, courseId: course._id });
    if (course.status !== 'published' && !isAdmin && !isOwnerOrInstructor && !hasInstStaff) {
      throw createHttpError('Course is not published', 403, 'COURSE_UNPUBLISHED');
    }
    if (course.scope === 'institution' && !isAdmin && !isOwnerOrInstructor && !hasInstMember && !enrolled) {
      throw createHttpError('You do not have access to this institution course', 403, 'FORBIDDEN_COURSE');
    }
  }

  const [modules, lessons] = await Promise.all([
    CourseModule.find({ courseId: course._id }).select('title description order').sort({ order: 1 }).lean(),
    Lesson.find({ courseId: course._id }).select('moduleId title type content durationMins order').sort({ order: 1 }).lean()
  ]);

  return {
    course: {
      id: String(course._id),
      title: course.title,
      description: String(course.description || '').slice(0, 1500),
      category: course.category,
      level: course.level,
      tags: course.tags || [],
      scope: course.scope,
      institutionId: course.institutionId ? String(course.institutionId) : null,
      status: course.status
    },
    modules: modules.map((m) => ({
      id: String(m._id),
      title: m.title,
      description: String(m.description || '').slice(0, 300)
    })),
    lessons: lessons.slice(0, 25).map((l) => ({
      id: String(l._id),
      moduleId: String(l.moduleId),
      title: l.title,
      type: l.type,
      excerpt: String(l.content || '').slice(0, 350)
    }))
  };
};

const resolveAuthorizedInstitutionForTeacher = async (user, requestedInstitutionId = null) => {
  const isAdmin = isPlatformAdminRole(user.platformRole);
  if (requestedInstitutionId) {
    if (!mongoose.isValidObjectId(requestedInstitutionId)) {
      throw createHttpError('Invalid institution ID', 400, 'INVALID_INSTITUTION_ID');
    }
    if (!isAdmin) {
      const mem = await rbacService.getActiveInstitutionMembership(user._id, requestedInstitutionId);
      if (
        !mem ||
        ![INSTITUTION_ROLES.INSTITUTION_TEACHER, INSTITUTION_ROLES.INSTITUTION_ADMIN].includes(mem.role)
      ) {
        throw createHttpError('Forbidden: cross-institution academic analytics access denied', 403, 'FORBIDDEN_TENANT');
      }
    }
    return requestedInstitutionId;
  }

  const activeMemberships = await rbacService.listActiveInstitutionMemberships(user._id);
  const mem = activeMemberships.find((m) =>
    [INSTITUTION_ROLES.INSTITUTION_TEACHER, INSTITUTION_ROLES.INSTITUTION_ADMIN].includes(m.role)
  );
  return mem?.institutionId ? String(mem.institutionId) : null;
};

const loadTeacherPerformanceContext = async ({ user, courseId = null, institutionId = null }) => {
  let targetCourses = [];
  if (courseId) {
    const courseCtx = await loadAuthorizedCourseContext(user, courseId, { requireInstructor: true });
    targetCourses = [courseCtx.course];
  } else {
    const resolvedInstId = await resolveAuthorizedInstitutionForTeacher(user, institutionId);
    const isAdmin = isPlatformAdminRole(user.platformRole);
    const courseFilter = isAdmin && !resolvedInstId
      ? {}
      : {
          $or: [
            { ownerId: user._id },
            { instructors: user._id },
            ...(resolvedInstId ? [{ institutionId: resolvedInstId }] : [])
          ]
        };
    const docs = await Course.find(courseFilter).select('title category level status institutionId').limit(20).lean();
    targetCourses = docs.map((d) => ({
      id: String(d._id),
      title: d.title,
      category: d.category,
      level: d.level,
      status: d.status,
      institutionId: d.institutionId ? String(d.institutionId) : null
    }));
  }

  const courseIds = targetCourses.map((c) => c.id);
  if (courseIds.length === 0) {
    return {
      courses: [],
      enrollments: [],
      progresses: [],
      assignments: [],
      assignmentSubmissions: [],
      exams: [],
      examEvaluations: []
    };
  }

  const [enrollments, progresses, assignments, exams] = await Promise.all([
    Enrollment.find({ courseId: { $in: courseIds } }).select('userId courseId status').lean(),
    LearningProgress.find({ courseId: { $in: courseIds } }).select('userId courseId percent').lean(),
    Assignment.find({ courseId: { $in: courseIds } }).select('title courseId maxScore dueAt status').lean(),
    Exam.find({ courseId: { $in: courseIds } }).select('title courseId passingPercentage status').lean()
  ]);

  const assignmentIds = assignments.map((a) => a._id);
  const examIds = exams.map((e) => e._id);
  const studentIds = [...new Set(enrollments.map((e) => String(e.userId)))];

  const [assignmentSubmissions, examEvaluations, studentUsers] = await Promise.all([
    assignmentIds.length > 0
      ? AssignmentSubmission.find({ assignmentId: { $in: assignmentIds } })
          .select('assignmentId userId submittedAt grade.score')
          .lean()
      : [],
    examIds.length > 0
      ? ExamEvaluation.find({ examId: { $in: examIds } })
          .select('examId userId percentage passed totalScore maxScore')
          .lean()
      : [],
    studentIds.length > 0
      ? User.find({ _id: { $in: studentIds } }).select('name').lean()
      : []
  ]);

  return {
    courses: targetCourses,
    enrollments,
    progresses,
    assignments,
    assignmentSubmissions,
    exams,
    examEvaluations,
    studentNamesById: new Map(studentUsers.map((u) => [String(u._id), u.name]))
  };
};

const loadInstitutionCohortContext = async ({ user, institutionId }) => {
  const isAdmin = isPlatformAdminRole(user.platformRole);
  if (!institutionId || !mongoose.isValidObjectId(institutionId)) {
    throw createHttpError('Valid institutionId is required', 400, 'INVALID_INSTITUTION_ID');
  }

  const institution = await Institution.findById(institutionId).select('name institutionType status verificationStatus').lean();
  if (!institution) {
    throw createHttpError('Institution not found', 404, 'INSTITUTION_NOT_FOUND');
  }

  if (!isAdmin) {
    const membership = await rbacService.getActiveInstitutionMembership(user._id, institutionId);
    if (!membership || membership.role !== INSTITUTION_ROLES.INSTITUTION_ADMIN) {
      throw createHttpError('Forbidden: Institution Administrator role required for this active tenant', 403, 'FORBIDDEN_TENANT');
    }
  }

  const studentMemberships = await InstitutionMembership.find({
    institutionId,
    status: 'ACTIVE',
    role: INSTITUTION_ROLES.STUDENT
  })
    .select('userId')
    .lean();

  const studentIds = studentMemberships.map((m) => m.userId);
  const [students, submissions, courses, enrollments, progresses, examEvaluations] = await Promise.all([
    studentIds.length > 0
      ? User.find({ _id: { $in: studentIds }, status: 'ACTIVE' })
          .select('careerProfile.skills careerProfile.projects careerProfile.graduationYear careerProfile.experienceYears careerProfile.education')
          .lean()
      : [],
    studentIds.length > 0
      ? CodingSubmission.find({ userId: { $in: studentIds } })
          .select('userId problemId language verdict createdAt')
          .lean()
      : [],
    Course.find({ institutionId }).select('title category level status').lean(),
    studentIds.length > 0
      ? Enrollment.find({ userId: { $in: studentIds }, institutionId }).select('userId courseId status').lean()
      : [],
    studentIds.length > 0
      ? LearningProgress.find({ userId: { $in: studentIds } }).select('userId courseId percent').lean()
      : [],
    studentIds.length > 0
      ? ExamEvaluation.find({ userId: { $in: studentIds } }).select('userId percentage passed').lean()
      : []
  ]);

  return {
    institution: {
      id: String(institution._id),
      name: institution.name,
      type: institution.institutionType
    },
    studentCount: studentIds.length,
    students,
    submissions,
    courses,
    enrollments,
    progresses,
    examEvaluations
  };
};

const loadPlatformAdminContext = async () => {
  const since30d = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
  const [
    totalUsers,
    activeUsers,
    pendingInstitutions,
    totalInstitutions,
    pendingRecruiters,
    verifiedRecruiters,
    openOpportunities,
    recentCodingSubmissions,
    aiUsage30d
  ] = await Promise.all([
    User.countDocuments({}),
    User.countDocuments({ status: 'ACTIVE' }),
    Institution.countDocuments({ verificationStatus: 'PENDING_APPROVAL' }),
    Institution.countDocuments({}),
    RecruiterOrganization.countDocuments({ verificationStatus: { $in: ['PENDING', 'UNDER_REVIEW'] } }),
    RecruiterOrganization.countDocuments({ verificationStatus: 'VERIFIED' }),
    JobOpportunity.countDocuments({ status: 'PUBLISHED' }),
    CodingSubmission.countDocuments({ createdAt: { $gte: since30d } }),
    AIUsage.countDocuments({ createdAt: { $gte: since30d } })
  ]);

  return {
    users: { total: totalUsers, active: activeUsers },
    institutions: { total: totalInstitutions, pendingApproval: pendingInstitutions },
    recruitment: {
      pendingOrgVerifications: pendingRecruiters,
      verifiedOrganizations: verifiedRecruiters,
      publishedOpportunities: openOpportunities
    },
    activity30d: {
      codingSubmissions: recentCodingSubmissions,
      aiRequests: aiUsage30d
    }
  };
};

module.exports = {
  loadStudentCareerContext,
  loadCodingProblemContext,
  loadAuthorizedCourseContext,
  loadTeacherPerformanceContext,
  loadInstitutionCohortContext,
  loadPlatformAdminContext
};
