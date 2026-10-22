const assignmentService = require('../services/assignmentService');

const createAssignment = async (req, res, next) => {
  try {
    const assignment = await assignmentService.createAssignment(
      req.params.courseId,
      req.body,
      req.user
    );
    res.status(201).json({
      success: true,
      data: assignment
    });
  } catch (err) {
    next(err);
  }
};

const listAssignments = async (req, res, next) => {
  try {
    const assignments = await assignmentService.listAssignments(req.params.courseId);
    res.status(200).json({
      success: true,
      data: assignments
    });
  } catch (err) {
    next(err);
  }
};

const submitAssignment = async (req, res, next) => {
  try {
    const submission = await assignmentService.submitAssignment(
      req.params.assignmentId,
      req.body,
      req.user
    );
    res.status(201).json({
      success: true,
      data: submission
    });
  } catch (err) {
    next(err);
  }
};

const listSubmissions = async (req, res, next) => {
  try {
    const submissions = await assignmentService.listSubmissions(req.params.assignmentId, req.user);
    res.status(200).json({
      success: true,
      data: submissions
    });
  } catch (err) {
    next(err);
  }
};

const gradeSubmission = async (req, res, next) => {
  try {
    const submission = await assignmentService.gradeSubmission(
      req.params.id,
      req.body,
      req.user
    );
    res.status(200).json({
      success: true,
      data: submission
    });
  } catch (err) {
    next(err);
  }
};

module.exports = {
  createAssignment,
  listAssignments,
  submitAssignment,
  listSubmissions,
  gradeSubmission
};
