/**
 * Admin Module Oversight Service (Learning, Assessments, Coding)
 *
 * Reuses existing Learning, Assessment, and Coding MongoDB models.
 * Strictly strips hidden tests, reference solutions, and exam answer keys.
 */

const mongoose = require('mongoose');
const {
  Course,
  CourseModule,
  Lesson,
  Enrollment,
  Assignment,
  AssignmentSubmission,
  CourseReview,
  Exam,
  ExamAttempt,
  ExamEvaluation,
  QuestionBank,
  Question
} = require('../../learning/models');
const {
  Problem: CodingProblem,
  Submission: CodingSubmission
} = require('../../coding/models');
const auditService = require('../auditService');
const { isSuperAdminRole } = require('../roles');

const createHttpError = (message, statusCode) => {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
};

const getLearningOverview = async (query = {}) => {
  const { q, status, scope, institutionId } = query;
  const filter = {};
  if (q && typeof q === 'string' && q.trim()) {
    const escaped = q.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    filter.title = new RegExp(escaped, 'i');
  }
  if (status && ['draft', 'published', 'archived'].includes(status)) {
    filter.status = status;
  }
  if (scope && ['global', 'institution'].includes(scope)) {
    filter.scope = scope;
  }
  if (institutionId && mongoose.isValidObjectId(institutionId)) {
    filter.institutionId = institutionId;
  }

  const page = Math.max(parseInt(query.page, 10) || 1, 1);
  const limit = Math.min(Math.max(parseInt(query.limit, 10) || 20, 1), 100);
  const skip = (page - 1) * limit;

  const [courses, total, summaryAgg, assignmentCount, submissionCount, reviewCount] = await Promise.all([
    Course.find(filter)
      .populate('ownerId', 'name email platformRole')
      .populate('institutionId', 'name slug')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Course.countDocuments(filter),
    Course.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
    Assignment.countDocuments({}),
    AssignmentSubmission.countDocuments({}),
    CourseReview.countDocuments({})
  ]);

  const courseIds = courses.map((c) => c._id);
  const [enrollCounts, assignCounts] =
    courseIds.length > 0
      ? await Promise.all([
          Enrollment.aggregate([
            { $match: { courseId: { $in: courseIds } } },
            { $group: { _id: '$courseId', count: { $sum: 1 } } }
          ]),
          Assignment.aggregate([
            { $match: { courseId: { $in: courseIds } } },
            { $group: { _id: '$courseId', count: { $sum: 1 } } }
          ])
        ])
      : [[], []];

  const enrollMap = new Map(enrollCounts.map((r) => [String(r._id), r.count]));
  const assignMap = new Map(assignCounts.map((r) => [String(r._id), r.count]));

  const statusTotals = { draft: 0, published: 0, archived: 0 };
  for (const row of summaryAgg) {
    if (Object.prototype.hasOwnProperty.call(statusTotals, row._id)) {
      statusTotals[row._id] = row.count;
    }
  }

  const totalEnrollments = await Enrollment.countDocuments({});

  return {
    summary: {
      totalCourses: statusTotals.draft + statusTotals.published + statusTotals.archived,
      ...statusTotals,
      totalEnrollments,
      totalAssignments: assignmentCount,
      totalAssignmentSubmissions: submissionCount,
      totalReviews: reviewCount
    },
    courses: courses.map((c) => ({
      ...c,
      enrollmentCount: enrollMap.get(String(c._id)) || 0,
      assignmentCount: assignMap.get(String(c._id)) || 0
    })),
    meta: { page, limit, total, pages: Math.ceil(total / limit) || 1 }
  };
};

const updateCourseStatus = async ({ courseId, status, reason = '', actor, ipAddress = '' }) => {
  if (!['draft', 'published', 'archived'].includes(status)) {
    throw createHttpError("status must be 'draft', 'published', or 'archived'", 400);
  }
  const course = await Course.findById(courseId);
  if (!course) {
    throw createHttpError('Course not found', 404);
  }
  const previousStatus = course.status;
  course.status = status;
  await course.save();

  await auditService.recordAuditEvent({
    actorId: actor._id,
    institutionId: course.institutionId || null,
    action: 'learning.course.status_updated',
    ipAddress,
    status: 'SUCCESS',
    metadata: {
      courseId: course._id.toString(),
      title: course.title,
      previousStatus,
      newStatus: status,
      ...(reason ? { reason: String(reason).trim().slice(0, 500) } : {})
    }
  });

  return course;
};

const getAssessmentsOverview = async (query = {}) => {
  const { q, status, scope, institutionId } = query;
  const filter = {};
  if (q && typeof q === 'string' && q.trim()) {
    const escaped = q.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    filter.title = new RegExp(escaped, 'i');
  }
  if (status && ['draft', 'published', 'closed', 'archived'].includes(status)) {
    filter.status = status;
  }
  if (scope && ['global', 'institution'].includes(scope)) {
    filter.scope = scope;
  }
  if (institutionId && mongoose.isValidObjectId(institutionId)) {
    filter.institutionId = institutionId;
  }

  const page = Math.max(parseInt(query.page, 10) || 1, 1);
  const limit = Math.min(Math.max(parseInt(query.limit, 10) || 20, 1), 100);
  const skip = (page - 1) * limit;

  const [exams, total, statusAgg, attemptAgg, questionBankCount, questionCount] = await Promise.all([
    Exam.find(filter)
      .select('-questions.correctAnswer -questions.answerKey')
      .populate('ownerId', 'name email')
      .populate('institutionId', 'name slug')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Exam.countDocuments(filter),
    Exam.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
    ExamAttempt.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
    QuestionBank.countDocuments({}),
    Question.countDocuments({})
  ]);

  const examIds = exams.map((e) => e._id);
  const [attemptsByExam, evaluationsByExam] =
    examIds.length > 0
      ? await Promise.all([
          ExamAttempt.aggregate([
            { $match: { examId: { $in: examIds } } },
            {
              $group: {
                _id: '$examId',
                totalAttempts: { $sum: 1 },
                submitted: {
                  $sum: { $cond: [{ $in: ['$status', ['submitted', 'timed_out']] }, 1, 0] }
                }
              }
            }
          ]),
          ExamEvaluation.aggregate([
            { $match: { examId: { $in: examIds } } },
            {
              $group: {
                _id: '$examId',
                graded: { $sum: 1 }
              }
            }
          ])
        ])
      : [[], []];

  const attemptMap = new Map(attemptsByExam.map((r) => [String(r._id), r]));
  const evalMap = new Map(evaluationsByExam.map((r) => [String(r._id), r.graded]));

  const examStatusMap = {};
  for (const row of statusAgg) examStatusMap[row._id || 'unknown'] = row.count;
  const attemptStatusMap = {};
  let totalAttempts = 0;
  for (const row of attemptAgg) {
    attemptStatusMap[row._id || 'unknown'] = row.count;
    totalAttempts += row.count;
  }

  return {
    summary: {
      totalExams: Object.values(examStatusMap).reduce((a, b) => a + b, 0),
      byStatus: examStatusMap,
      questionBanks: questionBankCount,
      questions: questionCount,
      totalAttempts,
      attemptsByStatus: attemptStatusMap
    },
    exams: exams.map((exam) => {
      const stats = attemptMap.get(String(exam._id)) || {
        totalAttempts: 0,
        submitted: 0
      };
      const sections = Array.isArray(exam.sections) ? exam.sections : [];
      const questionCountForExam = sections.reduce(
        (sum, s) => sum + (Array.isArray(s.questionRefs) ? s.questionRefs.length : 0),
        0
      );
      const computedTotalMarks =
        sections.reduce((sum, s) => sum + (Number(s.marks) || 0), 0) || exam.totalMarks || 0;
      return {
        _id: exam._id,
        title: exam.title,
        status: exam.status,
        scope: exam.scope,
        durationMinutes: exam.durationMinutes,
        totalMarks: computedTotalMarks,
        questionCount: questionCountForExam,
        ownerId: exam.ownerId,
        institutionId: exam.institutionId,
        createdAt: exam.createdAt,
        attemptStats: {
          ...stats,
          graded: evalMap.get(String(exam._id)) || 0
        }
      };
    }),
    meta: { page, limit, total, pages: Math.ceil(total / limit) || 1 }
  };
};

const getCodingOverview = async (query = {}) => {
  const { q, status, difficulty, scope } = query;
  const filter = {};
  if (q && typeof q === 'string' && q.trim()) {
    const escaped = q.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(escaped, 'i');
    filter.$or = [{ title: regex }, { slug: regex }, { tags: regex }];
  }
  if (status && ['DRAFT', 'PUBLISHED', 'ARCHIVED'].includes(String(status).toUpperCase())) {
    filter.status = String(status).toUpperCase();
  }
  if (difficulty && ['EASY', 'MEDIUM', 'HARD'].includes(String(difficulty).toUpperCase())) {
    filter.difficulty = String(difficulty).toUpperCase();
  }
  if (scope && ['GLOBAL', 'INSTITUTION'].includes(String(scope).toUpperCase())) {
    filter.scope = String(scope).toUpperCase();
  }

  const page = Math.max(parseInt(query.page, 10) || 1, 1);
  const limit = Math.min(Math.max(parseInt(query.limit, 10) || 20, 1), 100);
  const skip = (page - 1) * limit;

  // Strictly project OUT hidden test cases and reference solutions!
  const [problems, total, statusAgg, verdictAgg] = await Promise.all([
    CodingProblem.find(filter)
      .select('title slug difficulty status scope tags allowedLanguages createdBy institutionId createdAt updatedAt')
      .populate('createdBy', 'name email platformRole')
      .populate('institutionId', 'name slug')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    CodingProblem.countDocuments(filter),
    CodingProblem.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
    CodingSubmission.aggregate([{ $group: { _id: '$verdict', count: { $sum: 1 } } }])
  ]);

  const problemIds = problems.map((p) => p._id);
  const subByProblem =
    problemIds.length > 0
      ? await CodingSubmission.aggregate([
          { $match: { problemId: { $in: problemIds } } },
          {
            $group: {
              _id: '$problemId',
              totalSubmissions: { $sum: 1 },
              acceptedSubmissions: {
                $sum: { $cond: [{ $eq: ['$verdict', 'ACCEPTED'] }, 1, 0] }
              }
            }
          }
        ])
      : [];

  const subMap = new Map(subByProblem.map((r) => [String(r._id), r]));

  const statusTotals = { DRAFT: 0, PUBLISHED: 0, ARCHIVED: 0 };
  for (const row of statusAgg) {
    if (Object.prototype.hasOwnProperty.call(statusTotals, row._id)) {
      statusTotals[row._id] = row.count;
    }
  }

  const verdicts = {};
  let totalSubmissions = 0;
  for (const row of verdictAgg) {
    verdicts[row._id || 'UNKNOWN'] = row.count;
    totalSubmissions += row.count;
  }

  return {
    summary: {
      totalProblems: statusTotals.DRAFT + statusTotals.PUBLISHED + statusTotals.ARCHIVED,
      ...statusTotals,
      totalSubmissions,
      verdicts
    },
    problems: problems.map((p) => {
      const s = subMap.get(String(p._id)) || { totalSubmissions: 0, acceptedSubmissions: 0 };
      return {
        ...p,
        submissionStats: s
      };
    }),
    meta: { page, limit, total, pages: Math.ceil(total / limit) || 1 }
  };
};

const deleteCourse = async ({ courseId, reason, actor, ipAddress = '' }) => {
  if (!reason || typeof reason !== 'string' || reason.trim().length < 3) {
    throw createHttpError('A deletion reason (at least 3 characters) is required', 400);
  }
  if (!isSuperAdminRole(actor.platformRole)) {
    throw createHttpError('Forbidden: only PLATFORM_SUPER_ADMIN may delete courses here', 403);
  }
  const course = await Course.findById(courseId);
  if (!course) throw createHttpError('Course not found', 404);

  const [enrollments, assignments, reviews] = await Promise.all([
    Enrollment.countDocuments({ courseId: course._id }),
    Assignment.countDocuments({ courseId: course._id }),
    CourseReview.countDocuments({ courseId: course._id })
  ]);

  let deletionMode = 'soft';
  if (enrollments + assignments + reviews === 0) {
    const moduleIds = await CourseModule.distinct('_id', { courseId: course._id });
    if (moduleIds.length > 0) {
      await Lesson.deleteMany({ moduleId: { $in: moduleIds } });
    }
    await CourseModule.deleteMany({ courseId: course._id });
    await Course.deleteOne({ _id: course._id });
    deletionMode = 'hard';
  } else {
    course.status = 'archived';
    await course.save();
  }

  await auditService.recordAuditEvent({
    actorId: actor._id,
    institutionId: course.institutionId || null,
    action: 'learning.course.deleted',
    ipAddress,
    status: 'SUCCESS',
    metadata: { courseId: String(course._id), title: course.title, deletionMode, reason: reason.trim() }
  });

  return { courseId: String(course._id), deletionMode };
};

const updateExamStatus = async ({ examId, status, reason = '', actor, ipAddress = '' }) => {
  if (!['draft', 'published', 'archived'].includes(status)) {
    throw createHttpError("status must be 'draft', 'published', or 'archived'", 400);
  }
  const exam = await Exam.findById(examId);
  if (!exam) throw createHttpError('Exam not found', 404);
  const previousStatus = exam.status;
  exam.status = status;
  await exam.save();

  await auditService.recordAuditEvent({
    actorId: actor._id,
    institutionId: exam.institutionId || null,
    action: 'assessments.exam.status_updated',
    ipAddress,
    status: 'SUCCESS',
    metadata: { examId: String(exam._id), title: exam.title, previousStatus, newStatus: status, reason }
  });
  return exam;
};

const deleteExam = async ({ examId, reason, actor, ipAddress = '' }) => {
  if (!reason || typeof reason !== 'string' || reason.trim().length < 3) {
    throw createHttpError('A deletion reason (at least 3 characters) is required', 400);
  }
  if (!isSuperAdminRole(actor.platformRole)) {
    throw createHttpError('Forbidden: only PLATFORM_SUPER_ADMIN may delete exams here', 403);
  }
  const exam = await Exam.findById(examId);
  if (!exam) throw createHttpError('Exam not found', 404);

  const attempts = await ExamAttempt.countDocuments({ examId: exam._id });
  let deletionMode = 'soft';
  if (attempts === 0) {
    await Exam.deleteOne({ _id: exam._id });
    deletionMode = 'hard';
  } else {
    exam.status = 'archived';
    await exam.save();
  }

  await auditService.recordAuditEvent({
    actorId: actor._id,
    institutionId: exam.institutionId || null,
    action: 'assessments.exam.deleted',
    ipAddress,
    status: 'SUCCESS',
    metadata: { examId: String(exam._id), title: exam.title, deletionMode, reason: reason.trim() }
  });
  return { examId: String(exam._id), deletionMode };
};

const updateCodingProblemStatus = async ({ problemId, status, reason = '', actor, ipAddress = '' }) => {
  const normalized = String(status || '').toUpperCase();
  if (!['DRAFT', 'PUBLISHED', 'ARCHIVED'].includes(normalized)) {
    throw createHttpError("status must be 'DRAFT', 'PUBLISHED', or 'ARCHIVED'", 400);
  }
  const problem = await CodingProblem.findById(problemId);
  if (!problem) throw createHttpError('Coding problem not found', 404);
  const previousStatus = problem.status;
  problem.status = normalized;
  await problem.save();

  await auditService.recordAuditEvent({
    actorId: actor._id,
    institutionId: problem.institutionId || null,
    action: 'coding.problem.status_updated',
    ipAddress,
    status: 'SUCCESS',
    metadata: { problemId: String(problem._id), slug: problem.slug, previousStatus, newStatus: normalized, reason }
  });
  return problem;
};

const deleteCodingProblem = async ({ problemId, reason, actor, ipAddress = '' }) => {
  if (!reason || typeof reason !== 'string' || reason.trim().length < 3) {
    throw createHttpError('A deletion reason (at least 3 characters) is required', 400);
  }
  if (!isSuperAdminRole(actor.platformRole)) {
    throw createHttpError('Forbidden: only PLATFORM_SUPER_ADMIN may delete coding problems here', 403);
  }
  const problem = await CodingProblem.findById(problemId);
  if (!problem) throw createHttpError('Coding problem not found', 404);

  const submissions = await CodingSubmission.countDocuments({ problemId: problem._id });
  let deletionMode = 'soft';
  if (submissions === 0) {
    await CodingProblem.deleteOne({ _id: problem._id });
    deletionMode = 'hard';
  } else {
    problem.status = 'ARCHIVED';
    await problem.save();
  }

  await auditService.recordAuditEvent({
    actorId: actor._id,
    institutionId: problem.institutionId || null,
    action: 'coding.problem.deleted',
    ipAddress,
    status: 'SUCCESS',
    metadata: { problemId: String(problem._id), slug: problem.slug, deletionMode, reason: reason.trim() }
  });
  return { problemId: String(problem._id), deletionMode };
};

module.exports = {
  getLearningOverview,
  updateCourseStatus,
  deleteCourse,
  getAssessmentsOverview,
  updateExamStatus,
  deleteExam,
  getCodingOverview,
  updateCodingProblemStatus,
  deleteCodingProblem
};
