const adminRecruitmentService = require('../services/adminRecruitmentService');
const employerOnboardingService = require('../services/employerOnboardingService');

const getIp = (req) => req.ip || req.socket?.remoteAddress || '';

const getOverview = async (req, res, next) => {
  try {
    const data = await adminRecruitmentService.getAdminRecruitmentOverview();
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
};

const listOrganizations = async (req, res, next) => {
  try {
    const data = await adminRecruitmentService.listOrganizations(req.query);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
};

const reviewOrganizationVerification = async (req, res, next) => {
  try {
    const organization = await adminRecruitmentService.reviewOrganizationVerification({
      orgId: req.params.orgId,
      status: req.body?.status,
      reviewComment: req.body?.reviewComment,
      actor: req.user,
      ipAddress: getIp(req)
    });
    res.json({ success: true, data: { organization } });
  } catch (err) {
    next(err);
  }
};

const listOpportunities = async (req, res, next) => {
  try {
    const data = await adminRecruitmentService.listAdminOpportunities(req.query);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
};

const moderateOpportunity = async (req, res, next) => {
  try {
    const opportunity = await adminRecruitmentService.moderateOpportunity({
      opportunityId: req.params.opportunityId,
      action: req.body?.action,
      note: req.body?.note,
      actor: req.user,
      ipAddress: getIp(req)
    });
    res.json({ success: true, data: { opportunity } });
  } catch (err) {
    next(err);
  }
};

const listAuditLogs = async (req, res, next) => {
  try {
    const data = await adminRecruitmentService.listRecruitmentAuditLogs(req.query);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
};

const getSettings = async (req, res, next) => {
  try {
    const data = await adminRecruitmentService.getRecruitmentSettings();
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
};

const updateSettings = async (req, res, next) => {
  try {
    const data = await adminRecruitmentService.updateRecruitmentSettings({
      updates: req.body,
      actor: req.user,
      ipAddress: getIp(req)
    });
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
};

const listEmployerApplications = async (req, res, next) => {
  try {
    const data = await employerOnboardingService.listEmployerApplications(req.query);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
};

const startReviewEmployerApplication = async (req, res, next) => {
  try {
    const application = await employerOnboardingService.startReviewEmployerApplication({
      applicationId: req.params.applicationId,
      actor: req.user,
      ipAddress: getIp(req)
    });
    res.json({ success: true, data: { application } });
  } catch (err) {
    next(err);
  }
};

const requestAdditionalInfo = async (req, res, next) => {
  try {
    const application = await employerOnboardingService.requestAdditionalInfo({
      applicationId: req.params.applicationId,
      note: req.body?.note,
      actor: req.user,
      ipAddress: getIp(req)
    });
    res.json({ success: true, data: { application } });
  } catch (err) {
    next(err);
  }
};

const approveEmployerApplication = async (req, res, next) => {
  try {
    const data = await employerOnboardingService.approveEmployerApplication({
      applicationId: req.params.applicationId,
      internalNote: req.body?.internalNote,
      actor: req.user,
      ipAddress: getIp(req)
    });
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
};

const rejectEmployerApplication = async (req, res, next) => {
  try {
    const application = await employerOnboardingService.rejectEmployerApplication({
      applicationId: req.params.applicationId,
      reason: req.body?.reason,
      internalNote: req.body?.internalNote,
      actor: req.user,
      ipAddress: getIp(req)
    });
    res.json({ success: true, data: { application } });
  } catch (err) {
    next(err);
  }
};

const createEmployerDirectly = async (req, res, next) => {
  try {
    const data = await employerOnboardingService.createEmployerDirectly({
      payload: req.body,
      actor: req.user,
      ipAddress: getIp(req)
    });
    res.status(201).json({ success: true, data });
  } catch (err) {
    next(err);
  }
};

const setEmployerOrganizationStatus = async (req, res, next) => {
  try {
    const organization = await employerOnboardingService.setEmployerOrganizationStatus({
      orgId: req.params.orgId,
      organizationStatus: req.body?.organizationStatus,
      reason: req.body?.reason,
      actor: req.user,
      ipAddress: getIp(req)
    });
    res.json({ success: true, data: { organization } });
  } catch (err) {
    next(err);
  }
};

module.exports = {
  getOverview,
  listOrganizations,
  reviewOrganizationVerification,
  listOpportunities,
  moderateOpportunity,
  listAuditLogs,
  getSettings,
  updateSettings,
  listEmployerApplications,
  startReviewEmployerApplication,
  requestAdditionalInfo,
  approveEmployerApplication,
  rejectEmployerApplication,
  createEmployerDirectly,
  setEmployerOrganizationStatus
};
