const assignmentService = require('../services/assignmentService');

const getClientIp = (req) => req.ip || req.connection?.remoteAddress || '';

const createAssignment = async (req, res, next) => {
  try {
    const assignment = await assignmentService.createAssignment(
      req.params.courseId,
      req.body,
      req.user,
      { defaultStatus: 'published', ipAddress: getClientIp(req) }
    );
    return res.status(201).json({
      success: true,
      data: assignment
    });
  } catch (err) {
    return next(err);
  }
};

const createAssignmentStandalone = async (req, res, next) => {
  try {
    const assignment = await assignmentService.createAssignment(
      req.body.courseId,
      req.body,
      req.user,
      { defaultStatus: 'draft', ipAddress: getClientIp(req) }
    );
    return res.status(201).json({
      success: true,
      data: assignment
    });
  } catch (err) {
    return next(err);
  }
};

const getCreateContext = async (req, res, next) => {
  try {
    const data = await assignmentService.getAssignmentCreateContext(req.user);
    return res.status(200).json({
      success: true,
      data
    });
  } catch (err) {
    return next(err);
  }
};

const listMyAssignments = async (req, res, next) => {
  try {
    const assignments = await assignmentService.listMyAssignments(req.user);
    return res.status(200).json({
      success: true,
      data: assignments
    });
  } catch (err) {
    return next(err);
  }
};

const listManagedAssignments = async (req, res, next) => {
  try {
    const assignments = await assignmentService.listManagedAssignments(req.user, req.query);
    return res.status(200).json({
      success: true,
      data: assignments
    });
  } catch (err) {
    return next(err);
  }
};

const getAssignment = async (req, res, next) => {
  try {
    const assignment = await assignmentService.getAssignmentById(
      req.params.assignmentId,
      req.user
    );
    return res.status(200).json({
      success: true,
      data: assignment
    });
  } catch (err) {
    return next(err);
  }
};

const updateAssignment = async (req, res, next) => {
  try {
    const assignment = await assignmentService.updateAssignment(
      req.params.assignmentId,
      req.body,
      req.user,
      { ipAddress: getClientIp(req) }
    );
    return res.status(200).json({
      success: true,
      data: assignment
    });
  } catch (err) {
    return next(err);
  }
};

const publishAssignment = async (req, res, next) => {
  try {
    const result = await assignmentService.publishAssignment(
      req.params.assignmentId,
      req.user,
      { ipAddress: getClientIp(req) }
    );
    return res.status(200).json({
      success: true,
      data: result.assignment,
      meta: { notificationSummary: result.notificationSummary }
    });
  } catch (err) {
    return next(err);
  }
};

const retryNotifications = async (req, res, next) => {
  try {
    const result = await assignmentService.retryAssignmentNotifications(
      req.params.assignmentId,
      req.user,
      { ipAddress: getClientIp(req) }
    );
    return res.status(200).json({
      success: true,
      data: result
    });
  } catch (err) {
    return next(err);
  }
};

const deleteAssignment = async (req, res, next) => {
  try {
    const result = await assignmentService.deleteAssignment(
      req.params.assignmentId,
      req.user,
      { reason: req.body?.reason || '', ipAddress: getClientIp(req) }
    );
    return res.status(200).json({
      success: true,
      data: result
    });
  } catch (err) {
    return next(err);
  }
};

const listAssignments = async (req, res, next) => {
  try {
    const assignments = await assignmentService.listAssignments(req.params.courseId, req.user);
    return res.status(200).json({
      success: true,
      data: assignments
    });
  } catch (err) {
    return next(err);
  }
};

const submitAssignment = async (req, res, next) => {
  try {
    const submission = await assignmentService.submitAssignment(
      req.params.assignmentId,
      req.body,
      req.user
    );
    return res.status(201).json({
      success: true,
      data: submission
    });
  } catch (err) {
    return next(err);
  }
};

const listSubmissions = async (req, res, next) => {
  try {
    const submissions = await assignmentService.listSubmissions(req.params.assignmentId, req.user);
    return res.status(200).json({
      success: true,
      data: submissions
    });
  } catch (err) {
    return next(err);
  }
};

const gradeSubmission = async (req, res, next) => {
  try {
    const submission = await assignmentService.gradeSubmission(
      req.params.id,
      req.body,
      req.user
    );
    return res.status(200).json({
      success: true,
      data: submission
    });
  } catch (err) {
    return next(err);
  }
};

module.exports = {
  createAssignment,
  createAssignmentStandalone,
  getCreateContext,
  listMyAssignments,
  listManagedAssignments,
  getAssignment,
  updateAssignment,
  publishAssignment,
  retryNotifications,
  deleteAssignment,
  listAssignments,
  submitAssignment,
  listSubmissions,
  gradeSubmission
};
