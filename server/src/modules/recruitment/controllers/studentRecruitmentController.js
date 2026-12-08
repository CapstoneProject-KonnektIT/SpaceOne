const opportunityService = require('../services/opportunityService');
const applicationService = require('../services/applicationService');
const visibilityService = require('../services/visibilityService');
const shortlistPipelineService = require('../services/shortlistPipelineService');
const resumeService = require('../services/resumeService');

const getIp = (req) => req.ip || req.socket?.remoteAddress || '';

const listOpportunities = async (req, res, next) => {
  try {
    const data = await opportunityService.listPublicOpportunities({
      userId: req.user?._id,
      query: req.query
    });
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
};

const getOpportunityDetail = async (req, res, next) => {
  try {
    const opportunity = await opportunityService.getPublicOpportunityDetail({
      opportunityId: req.params.opportunityId,
      userId: req.user?._id
    });
    res.json({ success: true, data: { opportunity } });
  } catch (err) {
    next(err);
  }
};

const saveOpportunity = async (req, res, next) => {
  try {
    const result = await opportunityService.saveOpportunity({
      userId: req.user._id,
      opportunityId: req.params.opportunityId
    });
    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
};

const unsaveOpportunity = async (req, res, next) => {
  try {
    const result = await opportunityService.unsaveOpportunity({
      userId: req.user._id,
      opportunityId: req.params.opportunityId
    });
    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
};

const reportOpportunity = async (req, res, next) => {
  try {
    const result = await opportunityService.reportOpportunity({
      userId: req.user._id,
      opportunityId: req.params.opportunityId,
      payload: req.body,
      ipAddress: getIp(req)
    });
    res.status(201).json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
};

const applyToOpportunity = async (req, res, next) => {
  try {
    const application = await applicationService.applyToOpportunity({
      opportunityId: req.params.opportunityId,
      candidate: req.user,
      payload: req.body,
      ipAddress: getIp(req)
    });
    res.status(201).json({ success: true, data: { application } });
  } catch (err) {
    next(err);
  }
};

const listMyApplications = async (req, res, next) => {
  try {
    const data = await applicationService.listMyApplications(req.user._id, req.query);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
};

const withdrawApplication = async (req, res, next) => {
  try {
    const application = await applicationService.withdrawApplication({
      applicationId: req.params.applicationId,
      userId: req.user._id,
      ipAddress: getIp(req)
    });
    res.json({ success: true, data: { application } });
  } catch (err) {
    next(err);
  }
};

const listMyInvitations = async (req, res, next) => {
  try {
    const invitations = await shortlistPipelineService.listMyInvitations(req.user._id);
    res.json({ success: true, data: { invitations } });
  } catch (err) {
    next(err);
  }
};

const respondToInvitation = async (req, res, next) => {
  try {
    const invitation = await shortlistPipelineService.respondToInvitation({
      invitationId: req.params.invitationId,
      userId: req.user._id,
      action: req.body?.action,
      responseNote: req.body?.responseNote,
      ipAddress: getIp(req)
    });
    res.json({ success: true, data: { invitation } });
  } catch (err) {
    next(err);
  }
};

const listMyContactRequests = async (req, res, next) => {
  try {
    const requests = await visibilityService.listMyContactRequests(req.user._id);
    res.json({ success: true, data: { requests } });
  } catch (err) {
    next(err);
  }
};

const respondToContactRequest = async (req, res, next) => {
  try {
    const request = await visibilityService.respondToContactRequest({
      requestId: req.params.requestId,
      userId: req.user._id,
      action: req.body?.action,
      ipAddress: getIp(req)
    });
    res.json({ success: true, data: { request } });
  } catch (err) {
    next(err);
  }
};

const getMyVisibility = async (req, res, next) => {
  try {
    const visibility = await visibilityService.getOrCreateVisibility(req.user._id);
    await visibility.populate('revokedOrganizationIds', 'companyName slug');
    res.json({ success: true, data: { visibility } });
  } catch (err) {
    next(err);
  }
};

const updateMyVisibility = async (req, res, next) => {
  try {
    const visibility = await visibilityService.updateMyVisibility({
      userId: req.user._id,
      updates: req.body,
      ipAddress: getIp(req)
    });
    res.json({ success: true, data: { visibility } });
  } catch (err) {
    next(err);
  }
};

const revokeOrganizationConsent = async (req, res, next) => {
  try {
    const visibility = await visibilityService.revokeOrganizationConsent({
      userId: req.user._id,
      organizationId: req.body?.organizationId,
      ipAddress: getIp(req)
    });
    res.json({ success: true, data: { visibility } });
  } catch (err) {
    next(err);
  }
};

const restoreOrganizationConsent = async (req, res, next) => {
  try {
    const visibility = await visibilityService.restoreOrganizationConsent({
      userId: req.user._id,
      organizationId: req.body?.organizationId,
      ipAddress: getIp(req)
    });
    res.json({ success: true, data: { visibility } });
  } catch (err) {
    next(err);
  }
};

const listMyAccessHistory = async (req, res, next) => {
  try {
    const data = await visibilityService.listMyAccessHistory(req.user._id, req.query);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
};

const checkOpportunityEligibility = async (req, res, next) => {
  try {
    const data = await opportunityService.checkOpportunityEligibility({
      opportunityId: req.params.opportunityId,
      userId: req.user._id
    });
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
};

const uploadResume = async (req, res, next) => {
  try {
    const resume = await resumeService.uploadResume({
      userId: req.user._id,
      fileName: req.body?.fileName,
      mimeType: req.body?.mimeType,
      contentBase64: req.body?.contentBase64,
      ipAddress: getIp(req)
    });
    res.status(201).json({ success: true, data: { resume } });
  } catch (err) {
    next(err);
  }
};

const getMyResume = async (req, res, next) => {
  try {
    const resume = await resumeService.getMyResume(req.user._id);
    res.json({ success: true, data: { resume } });
  } catch (err) {
    next(err);
  }
};

const deleteMyResume = async (req, res, next) => {
  try {
    const data = await resumeService.deleteMyResume({
      userId: req.user._id,
      ipAddress: getIp(req)
    });
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
};

const downloadResume = async (req, res, next) => {
  try {
    const file = await resumeService.getAuthorizedResumeFile({
      resumeId: req.params.resumeId,
      actor: req.user
    });
    res.setHeader('Content-Type', file.mimeType);
    res.setHeader('Content-Length', String(file.sizeBytes));
    res.setHeader('Content-Disposition', `inline; filename="${file.fileName}"`);
    res.send(file.buffer);
  } catch (err) {
    next(err);
  }
};

module.exports = {
  listOpportunities,
  getOpportunityDetail,
  checkOpportunityEligibility,
  uploadResume,
  getMyResume,
  deleteMyResume,
  downloadResume,
  saveOpportunity,
  unsaveOpportunity,
  reportOpportunity,
  applyToOpportunity,
  listMyApplications,
  withdrawApplication,
  listMyInvitations,
  respondToInvitation,
  listMyContactRequests,
  respondToContactRequest,
  getMyVisibility,
  updateMyVisibility,
  revokeOrganizationConsent,
  restoreOrganizationConsent,
  listMyAccessHistory
};
