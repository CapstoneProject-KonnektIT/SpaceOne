const examService = require('../services/examService');

const resolveInstHeaderId = (req) =>
  (req.institution && req.institution.id) || req.headers['x-institution-id'] || null;

const createExam = async (req, res, next) => {
  try {
    const exam = await examService.createExam(
      req.body,
      req.user,
      resolveInstHeaderId(req)
    );
    res.status(201).json({
      success: true,
      data: exam
    });
  } catch (err) {
    next(err);
  }
};

const listExams = async (req, res, next) => {
  try {
    const exams = await examService.listExams(
      req.query,
      req.user,
      resolveInstHeaderId(req)
    );
    res.status(200).json({
      success: true,
      data: exams
    });
  } catch (err) {
    next(err);
  }
};

const getExam = async (req, res, next) => {
  try {
    const exam = await examService.getExamById(req.params.examId, req.user);
    res.status(200).json({
      success: true,
      data: exam
    });
  } catch (err) {
    next(err);
  }
};

const updateExam = async (req, res, next) => {
  try {
    const result = await examService.updateExam(req.params.examId, req.body, req.user);
    res.status(200).json({
      success: true,
      data: result.exam,
      notificationSummary: result.notificationSummary
    });
  } catch (err) {
    next(err);
  }
};

const publishExam = async (req, res, next) => {
  try {
    const result = await examService.publishExam(req.params.examId, req.user);
    res.status(200).json({
      success: true,
      data: result
    });
  } catch (err) {
    next(err);
  }
};

const startAttempt = async (req, res, next) => {
  try {
    const attempt = await examService.startAttempt(req.params.examId, req.user);
    res.status(201).json({
      success: true,
      data: attempt
    });
  } catch (err) {
    next(err);
  }
};

const saveDraftAnswers = async (req, res, next) => {
  try {
    const attempt = await examService.saveDraftAnswers(
      req.params.attemptId,
      req.body.answers,
      req.user
    );
    res.status(200).json({
      success: true,
      data: attempt
    });
  } catch (err) {
    next(err);
  }
};

const submitAttempt = async (req, res, next) => {
  try {
    const result = await examService.submitAttempt(
      req.params.attemptId,
      req.body.answers,
      req.user
    );
    res.status(200).json({
      success: true,
      data: result
    });
  } catch (err) {
    next(err);
  }
};

const getAttemptResult = async (req, res, next) => {
  try {
    const result = await examService.getAttemptResult(req.params.attemptId, req.user);
    res.status(200).json({
      success: true,
      data: result
    });
  } catch (err) {
    next(err);
  }
};

module.exports = {
  createExam,
  updateExam,
  publishExam,
  listExams,
  getExam,
  startAttempt,
  saveDraftAnswers,
  submitAttempt,
  getAttemptResult
};
