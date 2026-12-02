/**
 * Teacher AI Academic Assistant Service
 *
 * Implements Draft Assessment Generator (always DRAFT, duplicate-checked, never auto-published),
 * Scoped Student Performance Intelligence, Advisory Assignment Feedback (read-only on grades),
 * and Draft Course Content Assistant.
 */

const mongoose = require('mongoose');
const Course = require('../../learning/models/Course');
const QuestionBank = require('../../learning/models/QuestionBank');
const Question = require('../../learning/models/Question');
const Exam = require('../../learning/models/Exam');
const Assignment = require('../../learning/models/Assignment');
const AssignmentSubmission = require('../../learning/models/AssignmentSubmission');
const { loadAuthorizedCourseContext, loadTeacherPerformanceContext } = require('./contextService');
const {
  assessmentGeneratorPrompt,
  teacherPerformancePrompt,
  assignmentFeedbackPrompt,
  courseAssistantPrompt
} = require('../prompts/teacherAssistantPrompts');
const { orchestrateStructuredAi } = require('./aiOrchestrator');
const { createHttpError } = require('./aiPermissionService');
const { sanitizeText } = require('./responseValidator');
const { isPlatformAdminRole, INSTITUTION_ROLES } = require('../../rbac/roles');
const InstitutionMembership = require('../../identity/models/InstitutionMembership');

const buildDeterministicDraftQuestions = ({ subject, topic, difficulty, count, questionTypes }) => {
  const cleanSubject = subject || 'Computer Science';
  const cleanTopic = topic || 'Core Concepts';
  const targetDiff = ['EASY', 'MEDIUM', 'HARD'].includes(String(difficulty || '').toUpperCase())
    ? String(difficulty).toUpperCase()
    : 'MEDIUM';
  const types = Array.isArray(questionTypes) && questionTypes.length > 0 ? questionTypes : ['MCQ'];
  const total = Math.min(10, Math.max(1, Number(count) || 3));

  const questions = [];
  for (let i = 1; i <= total; i += 1) {
    const qType = types[(i - 1) % types.length];
    if (qType === 'TRUE_FALSE') {
      questions.push({
        type: 'TRUE_FALSE',
        text: `[Draft #${i}] Evaluate this ${cleanSubject} (${cleanTopic}) principle carefully: instructor review required before publishing.`,
        options: [
          { id: 'T', text: 'True' },
          { id: 'F', text: 'False' }
        ],
        correctAnswer: 'T',
        explanation: `Verify the statement against your ${cleanTopic} lecture notes.`,
        rubric: '100% for accurate classification with brief justification.',
        marks: 1,
        difficulty: targetDiff,
        tags: [cleanSubject, cleanTopic]
      });
    } else if (qType === 'SHORT_ANSWER' || qType === 'LONG_ANSWER' || qType === 'CODING') {
      questions.push({
        type: qType,
        text: `[Draft #${i}] Explain or implement the key workflow for ${cleanTopic} in ${cleanSubject}.`,
        options: [],
        correctAnswer: `Expected reference solution covering core ${cleanTopic} trade-offs and edge cases.`,
        explanation: 'Use instructor-verified rubric points during review.',
        rubric: '50% correctness, 30% edge cases/complexity, 20% clarity.',
        marks: qType === 'LONG_ANSWER' || qType === 'CODING' ? 10 : 5,
        difficulty: targetDiff,
        tags: [cleanSubject, cleanTopic]
      });
    } else {
      questions.push({
        type: 'MCQ',
        text: `[Draft #${i}] Which statement best describes a core property of ${cleanTopic} in ${cleanSubject}?`,
        options: [
          { id: 'A', text: `Primary principle of ${cleanTopic}` },
          { id: 'B', text: 'Unrelated fallback statement' },
          { id: 'C', text: 'Over-generalized constraint' },
          { id: 'D', text: 'None of the above' }
        ],
        correctAnswer: 'A',
        explanation: `Review option A against the ${cleanTopic} syllabus before publishing.`,
        rubric: 'Exact single-choice selection.',
        marks: 2,
        difficulty: targetDiff,
        tags: [cleanSubject, cleanTopic]
      });
    }
  }

  return {
    titleSuggestion: `${cleanSubject}: ${cleanTopic} (Draft Assessment)`,
    questions,
    overallRubricNotes: 'All generated questions start in DRAFT status and require instructor approval prior to student release.'
  };
};

const normalizeQuestionTextKey = (text) =>
  String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

const generateDraftAssessment = async ({
  user,
  subject,
  topic,
  difficulty = 'MEDIUM',
  count = 5,
  questionTypes = ['MCQ'],
  learningOutcomes = [],
  courseId = null,
  questionBankId = null,
  saveAsDraft = false,
  trackProviderResult
}) => {
  const cleanSubject = sanitizeText(subject, 120);
  const cleanTopic = sanitizeText(topic, 160);
  if (!cleanSubject || !cleanTopic) {
    throw createHttpError('Both subject and topic are required to generate a draft assessment.', 400);
  }

  let courseContext = null;
  let scopedInstitutionId = null;
  if (courseId) {
    courseContext = await loadAuthorizedCourseContext(user, courseId, { requireInstructor: true });
    scopedInstitutionId = courseContext.course.institutionId || null;
  }

  // Optional duplicate baseline from teacher's existing bank
  let existingBank = null;
  const existingTextKeys = new Set();
  if (questionBankId) {
    if (!mongoose.isValidObjectId(questionBankId)) {
      throw createHttpError('Invalid questionBankId', 400);
    }
    existingBank = await QuestionBank.findById(questionBankId).lean();
    if (!existingBank) {
      throw createHttpError('Question bank not found', 404);
    }
    if (!isPlatformAdminRole(user.platformRole) && String(existingBank.ownerId) !== String(user._id)) {
      throw createHttpError('You do not own the target question bank', 403);
    }
    const existingQs = await Question.find({ bankId: existingBank._id }).select('text').lean();
    for (const q of existingQs) {
      existingTextKeys.add(normalizeQuestionTextKey(q.text));
    }
  }

  const clampedCount = Math.min(10, Math.max(1, Number(count) || 5));
  const fallbackDraft = buildDeterministicDraftQuestions({
    subject: cleanSubject,
    topic: cleanTopic,
    difficulty,
    count: clampedCount,
    questionTypes
  });

  const promptSpec = assessmentGeneratorPrompt({
    subject: cleanSubject,
    topic: cleanTopic,
    difficulty,
    count: clampedCount,
    questionTypes,
    learningOutcomes,
    courseContext
  });

  const { envelope } = await orchestrateStructuredAi({
    feature: 'TEACHER_ASSESSMENT_GEN',
    verifiedData: {
      subject: cleanSubject,
      topic: cleanTopic,
      difficulty,
      status: 'draft',
      autoPublished: false,
      requiresTeacherApproval: true,
      draftPreview: fallbackDraft
    },
    promptSpec,
    disclaimer:
      'Generated questions are strictly DRAFT proposals for instructor review. They are never published automatically.',
    trackProviderResult
  });

  const chosenQuestions =
    envelope.aiInsights?.questions?.length > 0 ? envelope.aiInsights.questions : fallbackDraft.questions;

  const deduplicatedQuestions = [];
  let duplicateSkippedCount = 0;
  for (const q of chosenQuestions) {
    const key = normalizeQuestionTextKey(q.text);
    if (existingTextKeys.has(key)) {
      duplicateSkippedCount += 1;
      continue;
    }
    existingTextKeys.add(key);
    deduplicatedQuestions.push(q);
  }

  const titleSuggestion = envelope.aiInsights?.titleSuggestion || fallbackDraft.titleSuggestion;
  const overallRubricNotes = envelope.aiInsights?.overallRubricNotes || fallbackDraft.overallRubricNotes;

  let persistedDraft = null;
  if (saveAsDraft && deduplicatedQuestions.length > 0) {
    let bankId = existingBank?._id || null;
    if (!bankId) {
      const createdBank = await QuestionBank.create({
        title: `${cleanSubject} - ${cleanTopic} (AI Draft Bank)`.slice(0, 200),
        subject: cleanSubject,
        description: 'Auto-created bank for teacher-reviewed AI draft questions.',
        ownerId: user._id,
        institutionId: scopedInstitutionId
      });
      bankId = createdBank._id;
    }

    const persistableTypes = new Set(['MCQ', 'SHORT_ANSWER', 'TRUE_FALSE']);
    const savedQuestionIds = [];
    let totalMarks = 0;

    for (const q of deduplicatedQuestions) {
      const mappedType = persistableTypes.has(q.type) ? q.type : 'SHORT_ANSWER';
      const createdQ = await Question.create({
        bankId,
        type: mappedType,
        text: q.text,
        options: Array.isArray(q.options) ? q.options : [],
        correctAnswer: q.correctAnswer || 'Instructor answer key pending review',
        marks: Number(q.marks) || 2,
        explanation: [q.explanation, q.rubric ? `Rubric: ${q.rubric}` : ''].filter(Boolean).join('\n'),
        difficulty: ['EASY', 'MEDIUM', 'HARD'].includes(q.difficulty) ? q.difficulty : 'MEDIUM',
        tags: Array.isArray(q.tags) ? q.tags : [cleanSubject]
      });
      savedQuestionIds.push(createdQ._id);
      totalMarks += createdQ.marks;
    }

    // Always saved strictly with status: 'draft'
    const draftExam = await Exam.create({
      courseId: courseContext?.course?.id || null,
      title: titleSuggestion.slice(0, 200),
      description: overallRubricNotes,
      durationMinutes: Math.max(15, savedQuestionIds.length * 5),
      sections: [
        {
          title: `${cleanTopic} Draft Section`,
          questionRefs: savedQuestionIds,
          marks: totalMarks
        }
      ],
      status: 'draft',
      scope: scopedInstitutionId ? 'institution' : 'global',
      institutionId: scopedInstitutionId,
      ownerId: user._id
    });

    persistedDraft = {
      examId: String(draftExam._id),
      questionBankId: String(bankId),
      status: draftExam.status,
      savedQuestionCount: savedQuestionIds.length
    };
  }

  return {
    verifiedData: {
      subject: cleanSubject,
      topic: cleanTopic,
      status: 'draft',
      autoPublished: false,
      requiresTeacherApproval: true,
      duplicateSkippedCount,
      titleSuggestion,
      overallRubricNotes,
      questions: deduplicatedQuestions,
      persistedDraft
    },
    aiInsights: envelope.aiInsights,
    aiMeta: envelope.aiMeta
  };
};

const getTeacherStudentPerformanceInsights = async ({
  user,
  courseId = null,
  institutionId = null,
  trackProviderResult
}) => {
  const perf = await loadTeacherPerformanceContext({ user, courseId, institutionId });

  const enrollmentCount = perf.enrollments.length;
  const avgProgressPercent =
    perf.progresses.length > 0
      ? Math.round(perf.progresses.reduce((s, p) => s + (Number(p.percent) || 0), 0) / perf.progresses.length)
      : 0;
  const avgExamScorePercent =
    perf.examEvaluations.length > 0
      ? Math.round(
          perf.examEvaluations.reduce((s, e) => s + (Number(e.percentage) || 0), 0) /
            perf.examEvaluations.length
        )
      : 0;
  const examPassRatePercent =
    perf.examEvaluations.length > 0
      ? Math.round(
          (perf.examEvaluations.filter((e) => e.passed).length / perf.examEvaluations.length) * 100
        )
      : 0;

  // Identify students inside authorized courses needing extra support (low completion < 35% or failed exam)
  const supportCandidateMap = new Map();
  for (const prog of perf.progresses) {
    if ((Number(prog.percent) || 0) < 35) {
      const uid = String(prog.userId);
      const entry = supportCandidateMap.get(uid) || {
        studentId: uid,
        name: perf.studentNamesById?.get(uid) || 'Student',
        reasons: []
      };
      entry.reasons.push(`Course progress at ${prog.percent}%`);
      supportCandidateMap.set(uid, entry);
    }
  }
  for (const ev of perf.examEvaluations) {
    if (!ev.passed) {
      const uid = String(ev.userId);
      const entry = supportCandidateMap.get(uid) || {
        studentId: uid,
        name: perf.studentNamesById?.get(uid) || 'Student',
        reasons: []
      };
      entry.reasons.push(`Exam score ${ev.percentage}%`);
      supportCandidateMap.set(uid, entry);
    }
  }

  const verifiedData = {
    courseCount: perf.courses.length,
    courses: perf.courses.map((c) => ({ id: c.id, title: c.title })),
    metrics: {
      enrollmentCount,
      averageCourseProgressPercent: avgProgressPercent,
      gradedExamAttemptsCount: perf.examEvaluations.length,
      averageExamScorePercent: avgExamScorePercent,
      examPassRatePercent,
      assignmentSubmissionsCount: perf.assignmentSubmissions.length
    },
    studentsNeedingSupport: Array.from(supportCandidateMap.values()).slice(0, 12)
  };

  const promptSpec = teacherPerformancePrompt(verifiedData);
  const { envelope } = await orchestrateStructuredAi({
    feature: 'TEACHER_PERFORMANCE',
    verifiedData,
    promptSpec,
    disclaimer: 'Performance insights summarize only courses/institutions you are authorized to instruct or administer.',
    trackProviderResult
  });

  return envelope;
};

const generateAdvisoryAssignmentFeedback = async ({
  user,
  submissionId,
  trackProviderResult
}) => {
  if (!submissionId || !mongoose.isValidObjectId(submissionId)) {
    throw createHttpError('Valid assignment submissionId is required', 400);
  }

  const submission = await AssignmentSubmission.findById(submissionId)
    .select('assignmentId userId content fileUrl grade')
    .lean();
  if (!submission) {
    throw createHttpError('Assignment submission not found', 404);
  }

  const assignment = await Assignment.findById(submission.assignmentId)
    .select('title instructions maxScore courseId institutionId createdBy')
    .lean();
  if (!assignment) {
    throw createHttpError('Parent assignment not found', 404);
  }

  // Verify instructor authorization via course or institution scope
  const isAdmin = isPlatformAdminRole(user.platformRole);
  if (!isAdmin) {
    if (assignment.courseId) {
      await loadAuthorizedCourseContext(user, assignment.courseId, { requireInstructor: true });
    } else if (assignment.institutionId) {
      const hasStaff = await InstitutionMembership.exists({
        userId: user._id,
        institutionId: assignment.institutionId,
        status: 'ACTIVE',
        role: { $in: [INSTITUTION_ROLES.INSTITUTION_TEACHER, INSTITUTION_ROLES.INSTITUTION_ADMIN] }
      });
      if (!hasStaff && String(assignment.createdBy) !== String(user._id)) {
        throw createHttpError('Forbidden: you cannot access this assignment submission', 403);
      }
    } else if (String(assignment.createdBy) !== String(user._id)) {
      throw createHttpError('Forbidden: you cannot access this assignment submission', 403);
    }
  }

  const verifiedData = {
    submissionId: String(submission._id),
    assignmentId: String(assignment._id),
    assignmentTitle: assignment.title,
    maxScore: assignment.maxScore,
    officialGradePreserved: true,
    currentOfficialScore: submission.grade?.score ?? null
  };

  const promptSpec = assignmentFeedbackPrompt({
    assignment,
    submissionContent: submission.content || submission.fileUrl || '(no text content submitted)'
  });

  const { envelope } = await orchestrateStructuredAi({
    feature: 'TEACHER_ASSIGNMENT_FEEDBACK',
    verifiedData,
    promptSpec,
    disclaimer:
      'Advisory feedback draft only. Official grades remain strictly controlled by the grading instructor.',
    trackProviderResult
  });

  return envelope;
};

const runCourseAssistant = async ({
  user,
  courseId = null,
  courseTitle = '',
  topic = '',
  mode = 'outline',
  trackProviderResult
}) => {
  let courseCtx = null;
  if (courseId) {
    courseCtx = await loadAuthorizedCourseContext(user, courseId, { requireInstructor: true });
  }

  const effectiveTitle = sanitizeText(courseCtx?.course?.title || courseTitle, 180);
  const effectiveTopic = sanitizeText(topic || effectiveTitle, 180);
  if (!effectiveTitle && !effectiveTopic) {
    throw createHttpError('Please provide a courseId, courseTitle, or topic.', 400);
  }

  const validMode = ['outline', 'lesson_summary', 'objectives', 'revision_notes', 'description'].includes(mode)
    ? mode
    : 'outline';

  const verifiedData = {
    mode: validMode,
    courseTitle: effectiveTitle || effectiveTopic,
    topic: effectiveTopic,
    status: 'DRAFT_PREVIEW',
    requiresTeacherApproval: true
  };

  const promptSpec = courseAssistantPrompt({
    mode: validMode,
    courseTitle: verifiedData.courseTitle,
    topic: effectiveTopic,
    currentDescription: courseCtx?.course?.description || '',
    modules: courseCtx?.modules || []
  });

  const { envelope } = await orchestrateStructuredAi({
    feature: 'TEACHER_COURSE_ASSISTANT',
    verifiedData,
    promptSpec,
    disclaimer: 'Course assistant generates reviewable draft materials; instructor approval is required before saving or publishing.',
    trackProviderResult
  });

  return envelope;
};

module.exports = {
  generateDraftAssessment,
  getTeacherStudentPerformanceInsights,
  generateAdvisoryAssignmentFeedback,
  runCourseAssistant
};
