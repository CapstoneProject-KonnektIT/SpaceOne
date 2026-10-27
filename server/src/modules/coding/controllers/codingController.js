const problemService = require('../services/problemService');
const submissionService = require('../services/submissionService');
const { listSupportedLanguages } = require('../services/codeExecutionService');
const {
  adminSettleReservation,
  sweepQuota,
  getQuotaStatusSummary,
  listAdminDiscrepancies,
  listOpenReservations
} = require('../services/quotaService');

const getInstitutionHeaderId = (req) =>
  req.institution?.id || req.headers['x-institution-id'] || null;

const getLanguages = async (req, res) => {
  res.status(200).json({
    success: true,
    data: {
      languages: listSupportedLanguages()
    }
  });
};

const createProblem = async (req, res) => {
  const problem = await problemService.createProblem(
    req.body,
    req.user,
    getInstitutionHeaderId(req)
  );
  res.status(201).json({
    success: true,
    message: 'Coding problem created in DRAFT state',
    data: { problem }
  });
};

const listProblems = async (req, res) => {
  const result = await problemService.listProblems(
    req.query,
    req.user || null,
    getInstitutionHeaderId(req)
  );
  res.status(200).json({
    success: true,
    data: result
  });
};

const getProblem = async (req, res) => {
  const problem = await problemService.getProblemPublicDetail(
    req.params.idOrSlug,
    req.user || null
  );
  res.status(200).json({
    success: true,
    data: { problem }
  });
};

const getProblemManage = async (req, res) => {
  const problem = await problemService.getProblemAuthorDetail(req.params.idOrSlug, req.user);
  res.status(200).json({
    success: true,
    data: { problem }
  });
};

const updateProblem = async (req, res) => {
  const problem = await problemService.updateProblem(
    req.params.idOrSlug,
    req.body || {},
    req.user
  );
  res.status(200).json({
    success: true,
    message: 'Coding problem updated',
    data: { problem }
  });
};

const publishProblem = async (req, res) => {
  const problem = await problemService.publishProblem(req.params.idOrSlug, req.user);
  res.status(200).json({
    success: true,
    message: 'Coding problem published',
    data: { problem }
  });
};

const archiveProblem = async (req, res) => {
  const problem = await problemService.archiveProblem(req.params.idOrSlug, req.user);
  res.status(200).json({
    success: true,
    message: 'Coding problem archived',
    data: { problem }
  });
};

const runCode = async (req, res) => {
  const data = await submissionService.runCustomCode({
    user: req.user,
    problemId: req.body.problemId || null,
    language: req.body.language,
    code: req.body.code,
    input: req.body.input || '',
    timeLimitSeconds: req.body.timeLimitSeconds
  });
  res.status(200).json({
    success: true,
    data
  });
};

const submitSolution = async (req, res) => {
  const submission = await submissionService.submitSolution({
    user: req.user,
    problemId: req.body.problemId,
    language: req.body.language,
    code: req.body.code
  });
  res.status(201).json({
    success: true,
    data: { submission }
  });
};

const listMySubmissions = async (req, res) => {
  const result = await submissionService.listMySubmissions({
    user: req.user,
    query: req.query
  });
  res.status(200).json({
    success: true,
    data: result
  });
};

const getSubmission = async (req, res) => {
  const submission = await submissionService.getSubmissionById({
    submissionId: req.params.submissionId,
    user: req.user
  });
  res.status(200).json({
    success: true,
    data: { submission }
  });
};

const getMyProgress = async (req, res) => {
  const stats = await submissionService.getUserCodingStats(req.user._id);
  res.status(200).json({
    success: true,
    data: stats
  });
};

// PLATFORM_ADMIN Quota & Recovery Controllers
const getQuotaStatus = async (req, res) => {
  const status = await getQuotaStatusSummary();
  res.status(200).json({
    success: true,
    data: status
  });
};

const getOpenReservations = async (req, res) => {
  const reservations = await listOpenReservations({
    month: req.query.month || null,
    status: req.query.status ? String(req.query.status).trim().toUpperCase() : null
  });
  res.status(200).json({
    success: true,
    data: { reservations }
  });
};

const settleReservationByAdmin = async (req, res) => {
  const result = await adminSettleReservation({
    reservationId: req.params.reservationId,
    month: req.body.month || null,
    billedRuns: req.body.billedRuns,
    dispatched: req.body.dispatched,
    adminUserId: req.user._id,
    note: req.body.note || '',
    resolveConflict: Boolean(req.body.resolveConflict)
  });
  res.status(200).json({
    success: true,
    message: 'Reservation settled by administrator',
    data: result
  });
};

const triggerQuotaSweep = async (req, res) => {
  const months = Array.isArray(req.body?.months) ? req.body.months : null;
  const report = await sweepQuota({ months });
  res.status(200).json({
    success: true,
    data: { report }
  });
};

const getDiscrepancies = async (req, res) => {
  const discrepancies = await listAdminDiscrepancies({
    status: req.query.status ? String(req.query.status).trim().toUpperCase() : undefined,
    limit: req.query.limit
  });
  res.status(200).json({
    success: true,
    data: { discrepancies }
  });
};

module.exports = {
  getLanguages,
  createProblem,
  listProblems,
  getProblem,
  getProblemManage,
  updateProblem,
  publishProblem,
  archiveProblem,
  runCode,
  submitSolution,
  listMySubmissions,
  getSubmission,
  getMyProgress,
  getQuotaStatus,
  getOpenReservations,
  settleReservationByAdmin,
  triggerQuotaSweep,
  getDiscrepancies
};
