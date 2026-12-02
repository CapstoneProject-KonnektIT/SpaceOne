const adminRecruitmentService = require('../services/adminRecruitmentService');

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

module.exports = {
  getOverview,
  listOrganizations,
  reviewOrganizationVerification,
  listOpportunities,
  moderateOpportunity,
  listAuditLogs,
  getSettings,
  updateSettings
};
