const Exam = require('../models/Exam');
const ExamAttempt = require('../models/ExamAttempt');
const ExamEvaluation = require('../models/ExamEvaluation');
const Question = require('../models/Question');
const Course = require('../models/Course');
const { emitActivity } = require('../../../events');
const {
  isPlatformAdmin,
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
    institutionId: bodyInstId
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
    { new: true, upsert: true, setDefaultsOnInsert: true }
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
  listExams,
  getExamById,
  startAttempt,
  saveDraftAnswers,
  submitAttempt,
  getAttemptResult
};
