const Exam = require('../models/Exam');
const ExamAttempt = require('../models/ExamAttempt');
const ExamEvaluation = require('../models/ExamEvaluation');
const Question = require('../models/Question');
const Course = require('../models/Course');
const Enrollment = require('../models/Enrollment');
const InstitutionMembership = require('../../identity/models/InstitutionMembership');
const departmentService = require('../../identity/services/departmentService');
const notificationService = require('../../notifications/services/notificationService');
const { INSTITUTION_ROLES } = require('../../rbac/roles');
const { emitActivity } = require('../../../events');
const {
  isPlatformAdmin,
  isResourceInstructorOrOwner,
  assertCreatorPrivilege,
  getUserActiveInstitutionIds,
  resolveAuthorizedInstitutionListFilter,
  resolveUnpublishedListFilter,
  assertCanReadLearningResource,
  assertInstitutionMembershipIfScoped
} = require('../utils/learningAuth');

/**
 * Create a new exam
 */
const createExam = async (data, user, institutionHeaderId = null) => {
  const {
    courseId,
    title,
    description,
    durationMinutes,
    window,
    attemptsAllowed = 1,
    passingPercentage = 50,
    sections = [],
    scope = 'global',
    institutionId: bodyInstId,
    departmentId = null
  } = data;

  let targetInstitutionId = null;

  if (scope === 'institution') {
    targetInstitutionId = bodyInstId || institutionHeaderId;
    if (!targetInstitutionId) {
      const error = new Error('Institution ID required for institution-scoped exams');
      error.statusCode = 400;
      throw error;
    }
  }

  await assertCreatorPrivilege(user, scope, targetInstitutionId, 'exams');

  let resolvedDepartmentId = null;
  if (departmentId) {
    await departmentService.assertDepartmentInInstitution(departmentId, targetInstitutionId);
    resolvedDepartmentId = departmentId;
  }

  const exam = await Exam.create({
    courseId: courseId || null,
    title,
    description: description || '',
    durationMinutes,
    window: {
      opensAt: window?.opensAt ? new Date(window.opensAt) : null,
      closesAt: window?.closesAt ? new Date(window.closesAt) : null
    },
    attemptsAllowed,
    passingPercentage,
    sections,
    scope,
    institutionId: targetInstitutionId,
    departmentId: resolvedDepartmentId,
    ownerId: user._id,
    status: 'draft'
  });

  return exam;
};

/**
 * List exams accessible to user
 */
const listExams = async (query = {}, user = null, institutionHeaderId = null) => {
  const filter = {};
  const andConditions = [];

  if (query.status !== undefined) {
    const unpublishedCondition = await resolveUnpublishedListFilter(user, query.status);
    filter.status = query.status;
    if (unpublishedCondition) {
      andConditions.push(unpublishedCondition);
    }
  } else if (!isPlatformAdmin(user)) {
    filter.status = 'published';
  }

  if (query.courseId) filter.courseId = query.courseId;

  if (query.scope === 'global') {
    filter.scope = 'global';
  } else if (query.scope === 'institution') {
    filter.scope = 'institution';
    const authorizedInst = await resolveAuthorizedInstitutionListFilter(
      user,
      query.institutionId || institutionHeaderId
    );
    if (Array.isArray(authorizedInst)) {
      filter.institutionId = { $in: authorizedInst };
    } else if (authorizedInst) {
      filter.institutionId = authorizedInst;
    }
  } else if (!query.scope && !isPlatformAdmin(user)) {
    const userInstitutionIds = await getUserActiveInstitutionIds(user);
    andConditions.push({
      $or: [
        { scope: 'global' },
        { scope: 'institution', institutionId: { $in: userInstitutionIds } }
      ]
    });
  }

  if (andConditions.length > 0) {
    filter.$and = andConditions;
  }

  const exams = await Exam.find(filter)
    .select('-sections.questionRefs') // Exclude question list in high-level summaries
    .sort({ createdAt: -1 });

  return exams;
};

/**
 * Get exam details (Safe projection: questions are returned WITHOUT correct answers)
 */
const getExamById = async (examId, user = null) => {
  const exam = await Exam.findById(examId)
    .populate({
      path: 'sections.questionRefs',
      select: 'type text options marks difficulty tags' // Explicitly excludes correctAnswer and explanation
    })
    .populate('ownerId', 'name email');

  if (!exam) {
    const error = new Error('Exam not found');
    error.statusCode = 404;
    throw error;
  }

  await assertCanReadLearningResource(exam, user, 'exam');

  return exam;
};

/**
 * Emit idempotent EXAM_PUBLISHED notifications to course enrollees or institution students.
 */
const notifyExamPublished = async (exam, user) => {
  let recipientIds = [];
  if (exam.courseId) {
    const enrollments = await Enrollment.find({
      courseId: exam.courseId,
      status: { $in: ['active', 'completed'] }
    })
      .select('userId')
      .lean();
    recipientIds = enrollments.map((e) => e.userId.toString());
  } else if (exam.scope === 'institution' && exam.institutionId) {
    const memberships = await InstitutionMembership.find({
      institutionId: exam.institutionId,
      status: 'ACTIVE',
      role: INSTITUTION_ROLES.STUDENT
    })
      .select('userId')
      .lean();
    recipientIds = memberships.map((m) => m.userId.toString());
  }

  const actorId = user?._id ? user._id.toString() : '';
  recipientIds = recipientIds.filter((id) => id !== actorId);

  if (recipientIds.length === 0) {
    return { recipientCount: 0, createdCount: 0, skippedCount: 0 };
  }

  try {
    return await notificationService.createBulkNotifications({
      recipientIds,
      senderId: user._id,
      institutionId: exam.institutionId || null,
      type: 'EXAM_PUBLISHED',
      title: `New Exam Published: ${exam.title}`,
      message: `Assessment "${exam.title}" (${exam.durationMinutes} min) is now published and ready.`,
      resourceType: 'exam',
      resourceId: exam._id,
      actionUrl: `/exams/${exam._id}`,
      dedupeKey: `exam:published:${exam._id.toString()}`
    });
  } catch {
    return { recipientCount: recipientIds.length, createdCount: 0, skippedCount: 0 };
  }
};

const assertExamManageAuthorization = async (exam, user) => {
  if (isPlatformAdmin(user)) return;
  if (exam.scope === 'institution' && exam.institutionId) {
    const instIds = await getUserActiveInstitutionIds(user, [
      INSTITUTION_ROLES.INSTITUTION_ADMIN,
      INSTITUTION_ROLES.INSTITUTION_TEACHER
    ]);
    if (instIds.includes(exam.institutionId.toString())) {
      return;
    }
    const error = new Error('Forbidden: you do not have permission to manage this exam');
    error.statusCode = 403;
    throw error;
  }
  if (!isResourceInstructorOrOwner(exam, user)) {
    const error = new Error('Forbidden: you do not have permission to manage this exam');
    error.statusCode = 403;
    throw error;
  }
};

/**
 * Publish a draft exam and notify enrolled learners or scoped institution students.
 */
const publishExam = async (examId, user) => {
  const exam = await Exam.findById(examId);
  if (!exam) {
    const error = new Error('Exam not found');
    error.statusCode = 404;
    throw error;
  }

  await assertExamManageAuthorization(exam, user);

  if (exam.status !== 'published') {
    exam.status = 'published';
    await exam.save();
  }

  const notificationSummary = await notifyExamPublished(exam, user);
  return { exam, notificationSummary };
};

/**
 * Update an exam's metadata, sections/questions, window, or lifecycle status.
 */
const updateExam = async (examId, updates = {}, user) => {
  const mongoose = require('mongoose');
  const exam = await Exam.findById(examId);
  if (!exam) {
    const error = new Error('Exam not found');
    error.statusCode = 404;
    throw error;
  }

  await assertExamManageAuthorization(exam, user);

  const wasPublished = exam.status === 'published';

  if (typeof updates.title === 'string') {
    const cleanTitle = updates.title.trim();
    if (cleanTitle.length < 2) {
      const error = new Error('Exam title must be at least 2 characters');
      error.statusCode = 400;
      throw error;
    }
    exam.title = cleanTitle.slice(0, 200);
  }

  if (typeof updates.description === 'string') {
    exam.description = updates.description.trim();
  }

  if (updates.durationMinutes !== undefined) {
    const mins = Number(updates.durationMinutes);
    if (!Number.isFinite(mins) || mins < 1) {
      const error = new Error('Duration must be at least 1 minute');
      error.statusCode = 400;
      throw error;
    }
    exam.durationMinutes = Math.round(mins);
  }

  if (updates.attemptsAllowed !== undefined) {
    const attempts = Number(updates.attemptsAllowed);
    if (!Number.isInteger(attempts) || attempts < 1) {
      const error = new Error('Attempts allowed must be a positive integer');
      error.statusCode = 400;
      throw error;
    }
    exam.attemptsAllowed = attempts;
  }

  if (updates.passingPercentage !== undefined) {
    const pct = Number(updates.passingPercentage);
    if (!Number.isFinite(pct) || pct < 0 || pct > 100) {
      const error = new Error('Passing percentage must be between 0 and 100');
      error.statusCode = 400;
      throw error;
    }
    exam.passingPercentage = pct;
  }

  if (updates.window !== undefined && updates.window && typeof updates.window === 'object') {
    const opensAt = updates.window.opensAt ? new Date(updates.window.opensAt) : null;
    const closesAt = updates.window.closesAt ? new Date(updates.window.closesAt) : null;
    if (opensAt && closesAt && closesAt <= opensAt) {
      const error = new Error('Closing time must be after opening time');
      error.statusCode = 400;
      throw error;
    }
    exam.window = { opensAt, closesAt };
  }

  if (updates.courseId !== undefined) {
    if (!updates.courseId) {
      exam.courseId = null;
    } else if (!mongoose.isValidObjectId(updates.courseId)) {
      const error = new Error('Invalid course ID');
      error.statusCode = 400;
      throw error;
    } else {
      const course = await Course.findById(updates.courseId).select('_id institutionId').lean();
      if (!course) {
        const error = new Error('Course not found');
        error.statusCode = 404;
        throw error;
      }
      exam.courseId = course._id;
    }
  }

  if (updates.departmentId !== undefined) {
    if (!updates.departmentId) {
      exam.departmentId = null;
    } else {
      await departmentService.assertDepartmentInInstitution(updates.departmentId, exam.institutionId);
      exam.departmentId = updates.departmentId;
    }
  }

  if (Array.isArray(updates.sections)) {
    const allQuestionIds = [];
    const normalizedSections = updates.sections.map((sec) => {
      const refs = (Array.isArray(sec?.questionRefs) ? sec.questionRefs : [])
        .map((id) => String(id || '').trim())
        .filter(Boolean);
      for (const id of refs) {
        if (!mongoose.isValidObjectId(id)) {
          const error = new Error('Invalid question ID in section');
          error.statusCode = 400;
          throw error;
        }
        allQuestionIds.push(id);
      }
      return {
        title: String(sec?.title || 'Section').trim() || 'Section',
        questionRefs: refs,
        marks: Math.max(0, Number(sec?.marks) || 0)
      };
    });

    const uniqueQIds = [...new Set(allQuestionIds)];
    if (uniqueQIds.length > 0) {
      const count = await Question.countDocuments({ _id: { $in: uniqueQIds } });
      if (count !== uniqueQIds.length) {
        const error = new Error('One or more referenced questions were not found');
        error.statusCode = 404;
        throw error;
      }
    }

    exam.sections = normalizedSections;
  }

  if (updates.status !== undefined) {
    if (!['draft', 'published', 'archived'].includes(updates.status)) {
      const error = new Error('Invalid exam status');
      error.statusCode = 400;
      throw error;
    }
    exam.status = updates.status;
  }

  await exam.save();

  let notificationSummary = null;
  if (!wasPublished && exam.status === 'published') {
    notificationSummary = await notifyExamPublished(exam, user);
  }

  return { exam, notificationSummary };
};

/**
 * Start an exam attempt with server-side timer calculation
 */
const startAttempt = async (examId, user) => {
  const exam = await Exam.findById(examId);
  if (!exam) {
    const error = new Error('Exam not found');
    error.statusCode = 404;
    throw error;
  }

  if (exam.status !== 'published') {
    const error = new Error('Cannot take an unpublished exam');
    error.statusCode = 400;
    throw error;
  }

  await assertInstitutionMembershipIfScoped(exam, user, 'attempt an institution exam');

  // Window validation
  const now = new Date();
  if (exam.window?.opensAt && now < exam.window.opensAt) {
    const error = new Error('Exam window has not opened yet');
    error.statusCode = 400;
    throw error;
  }
  if (exam.window?.closesAt && now > exam.window.closesAt) {
    const error = new Error('Exam window has already closed');
    error.statusCode = 400;
    throw error;
  }

  // Check attempt limit
  const pastAttempts = await ExamAttempt.countDocuments({ examId: exam._id, userId: user._id });
  if (pastAttempts >= exam.attemptsAllowed) {
    const error = new Error(`Maximum allowed attempts (${exam.attemptsAllowed}) reached`);
    error.statusCode = 400;
    throw error;
  }

  // Check for any ongoing attempt
  const existingActive = await ExamAttempt.findOne({
    examId: exam._id,
    userId: user._id,
    status: 'in_progress'
  });
  if (existingActive) {
    return existingActive;
  }

  // Server-side timer calculation
  const durationMs = exam.durationMinutes * 60 * 1000;
  let endsAt = new Date(now.getTime() + durationMs);

  if (exam.window?.closesAt && exam.window.closesAt < endsAt) {
    endsAt = exam.window.closesAt;
  }

  const attempt = await ExamAttempt.create({
    examId: exam._id,
    userId: user._id,
    attemptNumber: pastAttempts + 1,
    startedAt: now,
    endsAt,
    status: 'in_progress',
    answers: []
  });

  return attempt;
};

/**
 * Save draft answers while attempt is in progress
 */
const saveDraftAnswers = async (attemptId, answers = [], user) => {
  const attempt = await ExamAttempt.findById(attemptId);
  if (!attempt) {
    const error = new Error('Exam attempt not found');
    error.statusCode = 404;
    throw error;
  }

  if (attempt.userId.toString() !== user._id.toString()) {
    const error = new Error('Not authorized to access this exam attempt');
    error.statusCode = 403;
    throw error;
  }

  if (attempt.status !== 'in_progress') {
    const error = new Error(`Attempt cannot be modified (current status: ${attempt.status})`);
    error.statusCode = 400;
    throw error;
  }

  // Check server clock with 30s network grace period
  const now = new Date();
  if (now.getTime() > attempt.endsAt.getTime() + 30000) {
    attempt.status = 'timed_out';
    await attempt.save();
    const error = new Error('Exam time has expired');
    error.statusCode = 400;
    throw error;
  }

  if (Array.isArray(answers)) {
    attempt.answers = answers.map((a) => ({
      questionId: a.questionId,
      response: a.response || '',
      savedAt: new Date()
    }));
  }

  await attempt.save();
  return attempt;
};

/**
 * Submit exam attempt & execute automatic grading
 */
const submitAttempt = async (attemptId, finalAnswers = null, user) => {
  const attempt = await ExamAttempt.findById(attemptId);
  if (!attempt) {
    const error = new Error('Exam attempt not found');
    error.statusCode = 404;
    throw error;
  }

  if (attempt.userId.toString() !== user._id.toString()) {
    const error = new Error('Not authorized to submit this attempt');
    error.statusCode = 403;
    throw error;
  }

  if (attempt.status !== 'in_progress') {
    const error = new Error(`Cannot submit attempt with status ${attempt.status}`);
    error.statusCode = 400;
    throw error;
  }

  const now = new Date();
  // 60-second server clock grace period
  if (now.getTime() > attempt.endsAt.getTime() + 60000) {
    attempt.status = 'timed_out';
    await attempt.save();
    const error = new Error('Submission rejected: server-side time expired');
    error.statusCode = 400;
    throw error;
  }

  if (Array.isArray(finalAnswers)) {
    attempt.answers = finalAnswers.map((a) => ({
      questionId: a.questionId,
      response: a.response || '',
      savedAt: now
    }));
  }

  attempt.status = 'submitted';
  attempt.submittedAt = now;
  await attempt.save();

  // Automatic Grading Engine
  const exam = await Exam.findById(attempt.examId);
  await assertInstitutionMembershipIfScoped(exam, user, 'submit an institution exam');
  const questionIds = [];
  exam.sections.forEach((s) => {
    (s.questionRefs || []).forEach((qId) => questionIds.push(qId));
  });

  // Query questions WITH correctAnswer for server-side evaluation
  const questions = await Question.find({ _id: { $in: questionIds } }).select('+correctAnswer');
  const questionMap = new Map();
  questions.forEach((q) => questionMap.set(q._id.toString(), q));

  let autoScore = 0;
  let maxScore = 0;

  questions.forEach((q) => {
    maxScore += q.marks || 1;
  });

  attempt.answers.forEach((ans) => {
    const q = questionMap.get(ans.questionId.toString());
    if (q && q.correctAnswer) {
      const isMatch =
        String(ans.response).trim().toLowerCase() === String(q.correctAnswer).trim().toLowerCase();
      if (isMatch) {
        autoScore += q.marks || 1;
      }
    }
  });

  const percentage = maxScore > 0 ? Math.round((autoScore / maxScore) * 100) : 0;
  const passed = percentage >= exam.passingPercentage;

  const evaluation = await ExamEvaluation.findOneAndUpdate(
    { attemptId: attempt._id },
    {
      examId: exam._id,
      userId: user._id,
      autoScore,
      totalScore: autoScore,
      maxScore,
      percentage,
      passed,
      publishedAt: now
    },
    { returnDocument: 'after', upsert: true, setDefaultsOnInsert: true }
  );

  // Emit activities
  emitActivity('learning.exam.submitted', {
    userId: user._id.toString(),
    examId: exam._id.toString(),
    attemptId: attempt._id.toString(),
    score: autoScore,
    totalScore: maxScore
  });

  if (passed) {
    emitActivity('learning.exam.passed', {
      userId: user._id.toString(),
      examId: exam._id.toString(),
      score: autoScore,
      totalScore: maxScore,
      percentage
    });
  }

  return {
    attempt,
    evaluation
  };
};

/**
 * Get exam results for an attempt
 */
const getAttemptResult = async (attemptId, user) => {
  const attempt = await ExamAttempt.findById(attemptId);
  if (!attempt) {
    const error = new Error('Exam attempt not found');
    error.statusCode = 404;
    throw error;
  }

  const isOwner = attempt.userId.toString() === user._id.toString();

  if (!isOwner && !isPlatformAdmin(user)) {
    const error = new Error('Not authorized to view these results');
    error.statusCode = 403;
    throw error;
  }

  const evaluation = await ExamEvaluation.findOne({ attemptId: attempt._id });

  return {
    attempt,
    evaluation
  };
};

module.exports = {
  createExam,
  updateExam,
  publishExam,
  listExams,
  getExamById,
  startAttempt,
  saveDraftAnswers,
  submitAttempt,
  getAttemptResult
};
