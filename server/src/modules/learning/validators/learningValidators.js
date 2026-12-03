/**
 * Learning Module Request Validators
 */

const validateCreateCourse = (req, res, next) => {
  const { title, scope, level, category } = req.body;

  if (!title || typeof title !== 'string' || title.trim().length === 0) {
    return res.status(400).json({
      success: false,
      message: 'Course title is required'
    });
  }

  if (scope && !['institution', 'global'].includes(scope)) {
    return res.status(400).json({
      success: false,
      message: 'Scope must be either "institution" or "global"'
    });
  }

  if (level && !['BEGINNER', 'INTERMEDIATE', 'ADVANCED'].includes(level)) {
    return res.status(400).json({
      success: false,
      message: 'Level must be BEGINNER, INTERMEDIATE, or ADVANCED'
    });
  }

  next();
};

const validateCreateModule = (req, res, next) => {
  const { title } = req.body;
  if (!title || typeof title !== 'string' || title.trim().length === 0) {
    return res.status(400).json({
      success: false,
      message: 'Module title is required'
    });
  }
  next();
};

const validateCreateLesson = (req, res, next) => {
  const { title, type } = req.body;
  if (!title || typeof title !== 'string' || title.trim().length === 0) {
    return res.status(400).json({
      success: false,
      message: 'Lesson title is required'
    });
  }

  if (type && !['video', 'text', 'file', 'link'].includes(type)) {
    return res.status(400).json({
      success: false,
      message: 'Lesson type must be one of: video, text, file, link'
    });
  }
  next();
};

const validateCreateReview = (req, res, next) => {
  const { rating } = req.body;
  if (rating === undefined || typeof rating !== 'number' || rating < 1 || rating > 5) {
    return res.status(400).json({
      success: false,
      message: 'Rating is required and must be an integer between 1 and 5'
    });
  }
  next();
};

const validateCreateAssignment = (req, res, next) => {
  const { title, instructions, dueAt, maxScore, passingScore, status } = req.body;
  if (!title || typeof title !== 'string' || title.trim().length === 0) {
    return res.status(400).json({
      success: false,
      message: 'Assignment title is required'
    });
  }
  if (!instructions || typeof instructions !== 'string' || instructions.trim().length === 0) {
    return res.status(400).json({
      success: false,
      message: 'Assignment instructions are required'
    });
  }
  if (!dueAt || isNaN(Date.parse(dueAt))) {
    return res.status(400).json({
      success: false,
      message: 'A valid due date (dueAt) is required'
    });
  }
  if (maxScore !== undefined && maxScore !== null && maxScore !== '') {
    const parsedMax = Number(maxScore);
    if (!Number.isFinite(parsedMax) || parsedMax < 1) {
      return res.status(400).json({
        success: false,
        message: 'Maximum marks (maxScore) must be a positive number'
      });
    }
  }
  if (passingScore !== undefined && passingScore !== null && passingScore !== '') {
    const parsedPass = Number(passingScore);
    const effectiveMax = maxScore !== undefined && maxScore !== '' ? Number(maxScore) : 100;
    if (!Number.isFinite(parsedPass) || parsedPass < 0 || parsedPass > effectiveMax) {
      return res.status(400).json({
        success: false,
        message: 'Passing marks must be between 0 and maximum marks'
      });
    }
  }
  if (status && !['draft', 'published'].includes(String(status).toLowerCase())) {
    return res.status(400).json({
      success: false,
      message: "Status must be 'draft' or 'published'"
    });
  }
  next();
};

const validateSubmitAssignment = (req, res, next) => {
  const { content, fileUrl } = req.body;
  if ((!content || content.trim().length === 0) && (!fileUrl || fileUrl.trim().length === 0)) {
    return res.status(400).json({
      success: false,
      message: 'Submission must include either text content or a file URL'
    });
  }
  next();
};

const validateGradeSubmission = (req, res, next) => {
  const { score } = req.body;
  if (score === undefined || typeof score !== 'number' || score < 0) {
    return res.status(400).json({
      success: false,
      message: 'A non-negative numerical score is required'
    });
  }
  next();
};

const validateCreateQuestionBank = (req, res, next) => {
  const { title, subject } = req.body;
  if (!title || typeof title !== 'string' || title.trim().length === 0) {
    return res.status(400).json({
      success: false,
      message: 'Question bank title is required'
    });
  }
  if (!subject || typeof subject !== 'string' || subject.trim().length === 0) {
    return res.status(400).json({
      success: false,
      message: 'Subject is required'
    });
  }
  next();
};

const validateCreateQuestion = (req, res, next) => {
  const { text, type, correctAnswer } = req.body;
  if (!text || typeof text !== 'string' || text.trim().length === 0) {
    return res.status(400).json({
      success: false,
      message: 'Question text is required'
    });
  }
  if (type && !['MCQ', 'SHORT_ANSWER', 'TRUE_FALSE'].includes(type)) {
    return res.status(400).json({
      success: false,
      message: 'Type must be MCQ, SHORT_ANSWER, or TRUE_FALSE'
    });
  }
  if (!correctAnswer || typeof correctAnswer !== 'string') {
    return res.status(400).json({
      success: false,
      message: 'Correct answer is required'
    });
  }
  next();
};

const validateCreateExam = (req, res, next) => {
  const { title, durationMinutes } = req.body;
  if (!title || typeof title !== 'string' || title.trim().length === 0) {
    return res.status(400).json({
      success: false,
      message: 'Exam title is required'
    });
  }
  if (!durationMinutes || typeof durationMinutes !== 'number' || durationMinutes <= 0) {
    return res.status(400).json({
      success: false,
      message: 'durationMinutes must be a positive number'
    });
  }
  next();
};

module.exports = {
  validateCreateCourse,
  validateCreateModule,
  validateCreateLesson,
  validateCreateReview,
  validateCreateAssignment,
  validateSubmitAssignment,
  validateGradeSubmission,
  validateCreateQuestionBank,
  validateCreateQuestion,
  validateCreateExam
};
