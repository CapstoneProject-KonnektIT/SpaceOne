const recruiterOrgService = require('../services/recruiterOrgService');
const candidateDiscoveryService = require('../services/candidateDiscoveryService');
const opportunityService = require('../services/opportunityService');
const applicationService = require('../services/applicationService');
const shortlistPipelineService = require('../services/shortlistPipelineService');
const aiTalentService = require('../services/aiTalentService');
const employerOnboardingService = require('../services/employerOnboardingService');

const getIp = (req) => req.ip || req.socket?.remoteAddress || '';

const registerOrganization = async (req, res, next) => {
  try {
    const result = await recruiterOrgService.registerOrganization({
      actor: req.user,
      payload: req.body,
      ipAddress: getIp(req)
    });
    res.status(201).json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
};

const listMyOrganizations = async (req, res, next) => {
  try {
    const organizations = await recruiterOrgService.listMyOrganizations(req.user._id);
    res.json({ success: true, data: { organizations } });
  } catch (err) {
    next(err);
  }
};

const getOverview = async (req, res, next) => {
  try {
    const data = await recruiterOrgService.getRecruiterOverview(
      req.recruitmentScope || req.recruiterOrganizationId,
      req.user
    );
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
};

const getOrganizationDetail = async (req, res, next) => {
  try {
    const data = await recruiterOrgService.getOrganizationDetail(req.recruiterOrganizationId);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
};

const updateOrganization = async (req, res, next) => {
  try {
    const organization = await recruiterOrgService.updateOrganization({
      orgId: req.recruiterOrganizationId,
      actor: req.user,
      updates: req.body,
      ipAddress: getIp(req)
    });
    res.json({ success: true, data: { organization } });
  } catch (err) {
    next(err);
  }
};

const submitVerification = async (req, res, next) => {
  try {
    const verification = await recruiterOrgService.submitVerification({
      orgId: req.recruiterOrganizationId,
      actor: req.user,
      payload: req.body,
      ipAddress: getIp(req)
    });
    res.status(201).json({ success: true, data: { verification } });
  } catch (err) {
    next(err);
  }
};

const getVerificationStatus = async (req, res, next) => {
  try {
    const data = await recruiterOrgService.getVerificationStatus(req.recruiterOrganizationId);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
};

const listMembers = async (req, res, next) => {
  try {
    const members = await recruiterOrgService.listMembers(req.recruiterOrganizationId);
    res.json({ success: true, data: { members } });
  } catch (err) {
    next(err);
  }
};

const addMember = async (req, res, next) => {
  try {
    const member = await recruiterOrgService.addOrInviteMember({
      orgId: req.recruiterOrganizationId,
      actor: req.user,
      payload: req.body,
      ipAddress: getIp(req)
    });
    res.status(201).json({ success: true, data: { member } });
  } catch (err) {
    next(err);
  }
};

const updateMember = async (req, res, next) => {
  try {
    const member = await recruiterOrgService.updateMember({
      orgId: req.recruiterOrganizationId,
      memberId: req.params.memberId,
      actor: req.user,
      updates: req.body,
      ipAddress: getIp(req)
    });
    res.json({ success: true, data: { member } });
  } catch (err) {
    next(err);
  }
};

const removeMember = async (req, res, next) => {
  try {
    const result = await recruiterOrgService.removeMember({
      orgId: req.recruiterOrganizationId,
      memberId: req.params.memberId,
      actor: req.user,
      ipAddress: getIp(req)
    });
    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
};

const searchCandidates = async (req, res, next) => {
  try {
    const data = await candidateDiscoveryService.searchCandidates({
      organizationId: req.recruiterOrganizationId,
      query: req.query,
      actor: req.user
    });
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
};

const getCandidateProfile = async (req, res, next) => {
  try {
    const candidate = await candidateDiscoveryService.getAuthorizedCandidateProfile({
      organizationId: req.recruiterOrganizationId,
      candidateId: req.params.candidateId,
      actor: req.user,
      ipAddress: getIp(req)
    });
    res.json({ success: true, data: { candidate } });
  } catch (err) {
    next(err);
  }
};

const requestCandidateContact = async (req, res, next) => {
  try {
    const contactRequest = await candidateDiscoveryService.createContactRequest({
      organizationId: req.recruiterOrganizationId,
      candidateId: req.params.candidateId,
      payload: req.body,
      actor: req.user,
      ipAddress: getIp(req)
    });
    res.status(201).json({ success: true, data: { contactRequest } });
  } catch (err) {
    next(err);
  }
};

const listShortlists = async (req, res, next) => {
  try {
    const shortlists = await shortlistPipelineService.listShortlists(
      req.recruiterOrganizationId,
      req.query
    );
    res.json({ success: true, data: { shortlists } });
  } catch (err) {
    next(err);
  }
};

const saveCandidate = async (req, res, next) => {
  try {
    const shortlist = await shortlistPipelineService.saveCandidate({
      organizationId: req.recruiterOrganizationId,
      actor: req.user,
      payload: req.body,
      ipAddress: getIp(req)
    });
    res.status(201).json({ success: true, data: { shortlist } });
  } catch (err) {
    next(err);
  }
};

const removeShortlist = async (req, res, next) => {
  try {
    const result = await shortlistPipelineService.removeShortlist({
      organizationId: req.recruiterOrganizationId,
      candidateId: req.params.candidateId
    });
    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
};

const createOpportunity = async (req, res, next) => {
  try {
    const opportunity = await opportunityService.createOpportunity({
      recruitmentScope: req.recruitmentScope,
      organizationId: req.recruiterOrganizationId,
      actor: req.user,
      payload: req.body,
      ipAddress: getIp(req)
    });
    res.status(201).json({ success: true, data: { opportunity } });
  } catch (err) {
    next(err);
  }
};

const listOrgOpportunities = async (req, res, next) => {
  try {
    const data = await opportunityService.listOrgOpportunities(
      req.recruitmentScope || req.recruiterOrganizationId,
      req.query,
      req.user
    );
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
};

const getOrgOpportunityDetail = async (req, res, next) => {
  try {
    const opportunity = await opportunityService.getOrgOpportunityDetail({
      recruitmentScope: req.recruitmentScope,
      organizationId: req.recruiterOrganizationId,
      opportunityId: req.params.opportunityId,
      actor: req.user
    });
    res.json({ success: true, data: { opportunity } });
  } catch (err) {
    next(err);
  }
};

const updateOpportunity = async (req, res, next) => {
  try {
    const opportunity = await opportunityService.updateOpportunity({
      recruitmentScope: req.recruitmentScope,
      organizationId: req.recruiterOrganizationId,
      opportunityId: req.params.opportunityId,
      actor: req.user,
      payload: req.body,
      ipAddress: getIp(req)
    });
    res.json({ success: true, data: { opportunity } });
  } catch (err) {
    next(err);
  }
};

const transitionOpportunity = (targetStatus) => async (req, res, next) => {
  try {
    const opportunity = await opportunityService.transitionOpportunityStatus({
      recruitmentScope: req.recruitmentScope,
      organizationId: req.recruiterOrganizationId,
      opportunityId: req.params.opportunityId,
      targetStatus,
      actor: req.user,
      ipAddress: getIp(req)
    });
    res.json({ success: true, data: { opportunity } });
  } catch (err) {
    next(err);
  }
};

const assignOpportunity = async (req, res, next) => {
  try {
    const opportunity = await opportunityService.assignOpportunityRecruiters({
      recruitmentScope: req.recruitmentScope,
      organizationId: req.recruiterOrganizationId,
      opportunityId: req.params.opportunityId,
      assignedUserIds: req.body?.assignedRecruiters || req.body?.userIds || [],
      actor: req.user,
      ipAddress: getIp(req)
    });
    res.json({ success: true, data: { opportunity } });
  } catch (err) {
    next(err);
  }
};

const listOpportunityApplicants = async (req, res, next) => {
  try {
    const data = await applicationService.listOrganizationApplications({
      recruitmentScope: req.recruitmentScope,
      organizationId: req.recruiterOrganizationId,
      query: { ...req.query, opportunityId: req.params.opportunityId },
      actor: req.user
    });
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
};

const getAnalytics = async (req, res, next) => {
  try {
    const analytics = await opportunityService.getRecruitmentAnalytics({
      recruitmentScope: req.recruitmentScope,
      organizationId: req.recruiterOrganizationId,
      actor: req.user
    });
    res.json({ success: true, data: { analytics } });
  } catch (err) {
    next(err);
  }
};

const listOrgApplications = async (req, res, next) => {
  try {
    const data = await applicationService.listOrganizationApplications({
      recruitmentScope: req.recruitmentScope,
      organizationId: req.recruiterOrganizationId,
      query: req.query,
      actor: req.user
    });
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
};

const updateApplicationStatus = async (req, res, next) => {
  try {
    const application = await applicationService.updateApplicationStatus({
      recruitmentScope: req.recruitmentScope,
      organizationId: req.recruiterOrganizationId,
      applicationId: req.params.applicationId,
      payload: req.body,
      actor: req.user,
      ipAddress: getIp(req)
    });
    res.json({ success: true, data: { application } });
  } catch (err) {
    next(err);
  }
};

const sendInvitation = async (req, res, next) => {
  try {
    const invitation = await shortlistPipelineService.sendInvitation({
      organizationId: req.recruiterOrganizationId,
      actor: req.user,
      payload: req.body,
      ipAddress: getIp(req)
    });
    res.status(201).json({ success: true, data: { invitation } });
  } catch (err) {
    next(err);
  }
};

const listOrgInvitations = async (req, res, next) => {
  try {
    const invitations = await shortlistPipelineService.listOrgInvitations(
      req.recruiterOrganizationId
    );
    res.json({ success: true, data: { invitations } });
  } catch (err) {
    next(err);
  }
};

const listPipeline = async (req, res, next) => {
  try {
    const entries = await shortlistPipelineService.listPipeline({
      organizationId: req.recruiterOrganizationId,
      query: req.query
    });
    res.json({ success: true, data: { entries } });
  } catch (err) {
    next(err);
  }
};

const addCandidateToPipeline = async (req, res, next) => {
  try {
    const entry = await shortlistPipelineService.addCandidateToPipeline({
      organizationId: req.recruiterOrganizationId,
      actor: req.user,
      payload: req.body,
      ipAddress: getIp(req)
    });
    res.status(201).json({ success: true, data: { entry } });
  } catch (err) {
    next(err);
  }
};

const updatePipelineEntry = async (req, res, next) => {
  try {
    const entry = await shortlistPipelineService.updatePipelineStage({
      organizationId: req.recruiterOrganizationId,
      entryId: req.params.entryId,
      actor: req.user,
      payload: req.body,
      ipAddress: getIp(req)
    });
    res.json({ success: true, data: { entry } });
  } catch (err) {
    next(err);
  }
};

const addPipelineNote = async (req, res, next) => {
  try {
    const entry = await shortlistPipelineService.addPrivateNote({
      organizationId: req.recruiterOrganizationId,
      entryId: req.params.entryId,
      actor: req.user,
      content: req.body?.content,
      ipAddress: getIp(req)
    });
    res.status(201).json({ success: true, data: { entry } });
  } catch (err) {
    next(err);
  }
};

const listOrgActivity = async (req, res, next) => {
  try {
    const activity = await shortlistPipelineService.listOrganizationActivity(
      req.recruiterOrganizationId,
      req.query
    );
    res.json({ success: true, data: { activity } });
  } catch (err) {
    next(err);
  }
};

const aiSearchTalent = async (req, res, next) => {
  try {
    const data = await aiTalentService.searchTalentWithAi({
      organizationId: req.recruiterOrganizationId,
      prompt: req.body?.prompt,
      limit: req.body?.limit,
      actor: req.user,
      ipAddress: getIp(req)
    });
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
};

const sendEmployerOtp = async (req, res, next) => {
  try {
    const data = await employerOnboardingService.sendEmployerVerificationOtp({
      officialEmail: req.body?.officialEmail,
      companyName: req.body?.companyName,
      ipAddress: getIp(req)
    });
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
};

const verifyEmployerOtp = async (req, res, next) => {
  try {
    const data = await employerOnboardingService.verifyEmployerEmailOtp({
      officialEmail: req.body?.officialEmail,
      otp: req.body?.otp,
      ipAddress: getIp(req)
    });
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
};

const submitEmployerApplication = async (req, res, next) => {
  try {
    const application = await employerOnboardingService.submitEmployerApplication(
      req.body,
      getIp(req)
    );
    res.status(201).json({ success: true, data: { application } });
  } catch (err) {
    next(err);
  }
};

const getEmployerApplicationStatus = async (req, res, next) => {
  try {
    const application = await employerOnboardingService.getEmployerApplicationStatus({
      applicationId: req.query?.applicationId,
      email: req.query?.email
    });
    res.json({ success: true, data: { application } });
  } catch (err) {
    next(err);
  }
};

const inviteTeamMember = async (req, res, next) => {
  try {
    const data = await recruiterOrgService.inviteTeamMember({
      orgId: req.recruiterOrganizationId,
      actor: req.user,
      payload: req.body,
      ipAddress: getIp(req)
    });
    res.status(201).json({ success: true, data });
  } catch (err) {
    next(err);
  }
};

const listTeamInvitations = async (req, res, next) => {
  try {
    const invitations = await recruiterOrgService.listTeamInvitations(req.recruiterOrganizationId);
    res.json({ success: true, data: { invitations } });
  } catch (err) {
    next(err);
  }
};

const revokeTeamInvitation = async (req, res, next) => {
  try {
    const invitation = await recruiterOrgService.revokeTeamInvitation({
      orgId: req.recruiterOrganizationId,
      invitationId: req.params.invitationId,
      actor: req.user,
      ipAddress: getIp(req)
    });
    res.json({ success: true, data: { invitation } });
  } catch (err) {
    next(err);
  }
};

const acceptTeamInvitation = async (req, res, next) => {
  try {
    const data = await recruiterOrgService.acceptTeamInvitation({
      rawToken: req.body?.token,
      actor: req.user,
      ipAddress: getIp(req)
    });
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
};

const addApplicationNote = async (req, res, next) => {
  try {
    const data = await applicationService.addApplicationPrivateNote({
      recruitmentScope: req.recruitmentScope,
      organizationId: req.recruiterOrganizationId,
      applicationId: req.params.applicationId,
      note: req.body?.note,
      actor: req.user,
      ipAddress: getIp(req)
    });
    res.status(201).json({ success: true, data });
  } catch (err) {
    next(err);
  }
};

module.exports = {
  registerOrganization,
  listMyOrganizations,
  getOverview,
  getOrganizationDetail,
  updateOrganization,
  submitVerification,
  getVerificationStatus,
  listMembers,
  addMember,
  updateMember,
  removeMember,
  searchCandidates,
  getCandidateProfile,
  requestCandidateContact,
  listShortlists,
  saveCandidate,
  removeShortlist,
  createOpportunity,
  listOrgOpportunities,
  getOrgOpportunityDetail,
  updateOpportunity,
  transitionOpportunity,
  assignOpportunity,
  listOpportunityApplicants,
  getAnalytics,
  listOrgApplications,
  updateApplicationStatus,
  sendInvitation,
  listOrgInvitations,
  listPipeline,
  addCandidateToPipeline,
  updatePipelineEntry,
  addPipelineNote,
  listOrgActivity,
  aiSearchTalent,
  sendEmployerOtp,
  verifyEmployerOtp,
  submitEmployerApplication,
  getEmployerApplicationStatus,
  inviteTeamMember,
  listTeamInvitations,
  revokeTeamInvitation,
  acceptTeamInvitation,
  addApplicationNote
};
