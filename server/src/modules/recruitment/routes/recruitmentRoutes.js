const express = require('express');
const rateLimit = require('express-rate-limit');
const router = express.Router();
const authenticate = require('../../../middleware/authMiddleware');
const {
  requirePermission,
  requireRecruiterAccess,
  requireRecruitmentAccess
} = require('../../../middleware/rbacMiddleware');
const { validateObjectId } = require('../../../middleware/validateObjectId');
const { authRateLimiter, otpRequestIpLimiter } = require('../../../middleware/rateLimiter');
const {
  RECRUITER_ROLES,
  INSTITUTION_ROLES,
  normalizeInstitutionRole,
  normalizeRecruiterRole,
  isSuperAdminRole
} = require('../../rbac/roles');
const rbacService = require('../../rbac/rbacService');
const InstitutionMembership = require('../../identity/models/InstitutionMembership');
const RecruiterMembership = require('../models/RecruiterMembership');
const { PERMISSIONS } = require('../../rbac/permissions');

const requireAuthorizedRecruiterOnboarding = async (req, res, next) => {
  try {
    if (!req.user) {
      return res.status(401).json({ success: false, message: 'Authentication required' });
    }
    if (isSuperAdminRole(req.user.platformRole)) {
      return next();
    }
    const platformPerms = new Set(rbacService.getPlatformPermissions(req.user));
    if (
      platformPerms.has(PERMISSIONS.RECRUITMENT_ACCESS) ||
      platformPerms.has(PERMISSIONS.RECRUITMENT_MANAGE_ALL)
    ) {
      return next();
    }
    const userId = req.user._id;
    const [instMemberships, recMemberships] = await Promise.all([
      rbacService.listActiveInstitutionMemberships(userId),
      RecruiterMembership.find({ userId, status: 'ACTIVE' }).select('role').lean()
    ]);
    const hasPlacementHead = instMemberships.some(
      (m) => normalizeInstitutionRole(m.role) === INSTITUTION_ROLES.PLACEMENT_HEAD
    );
    const hasRecruiter = recMemberships.some((m) => normalizeRecruiterRole(m.role) !== null);
    if (hasPlacementHead || hasRecruiter) {
      return next();
    }
    return res.status(403).json({
      success: false,
      message: 'Forbidden: authorized recruitment role or permission required for recruiter onboarding'
    });
  } catch (err) {
    return next(err);
  }
};
const recruiterController = require('../controllers/recruiterController');
const studentController = require('../controllers/studentRecruitmentController');

const searchLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: process.env.NODE_ENV === 'test' ? 2000 : 45,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: 'Too many candidate search requests. Please wait a moment and try again.'
  }
});

const invitationLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: process.env.NODE_ENV === 'test' ? 2000 : 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: 'Hourly invitation/contact limit reached. Please try again later.'
  }
});

// ============================================================================
// PUBLIC DIRECT EMPLOYER ONBOARDING & APPLICATION STATUS ENDPOINTS
// ============================================================================

router.post(
  '/employer/applications/send-otp',
  otpRequestIpLimiter,
  recruiterController.sendEmployerOtp
);

router.post(
  '/employer/applications/verify-otp',
  authRateLimiter,
  recruiterController.verifyEmployerOtp
);

router.post(
  '/employer/applications',
  authRateLimiter,
  recruiterController.submitEmployerApplication
);

router.get(
  '/employer/applications/status',
  authRateLimiter,
  recruiterController.getEmployerApplicationStatus
);

router.post(
  '/employer/invitations/accept',
  authenticate,
  authRateLimiter,
  recruiterController.acceptTeamInvitation
);

// ============================================================================
// STUDENT & LEARNER MARKETPLACE ENDPOINTS
// ============================================================================

router.get(
  '/opportunities',
  authenticate,
  requirePermission(PERMISSIONS.RECRUITMENT_OPPORTUNITIES_READ),
  studentController.listOpportunities
);

router.get(
  '/opportunities/:opportunityId',
  authenticate,
  validateObjectId('opportunityId'),
  requirePermission(PERMISSIONS.RECRUITMENT_OPPORTUNITIES_READ),
  studentController.getOpportunityDetail
);

router.get(
  '/opportunities/:opportunityId/eligibility',
  authenticate,
  validateObjectId('opportunityId'),
  requirePermission(PERMISSIONS.RECRUITMENT_OPPORTUNITIES_READ),
  studentController.checkOpportunityEligibility
);

router.post(
  '/opportunities/:opportunityId/save',
  authenticate,
  validateObjectId('opportunityId'),
  requirePermission(PERMISSIONS.RECRUITMENT_OPPORTUNITIES_READ),
  studentController.saveOpportunity
);

router.delete(
  '/opportunities/:opportunityId/save',
  authenticate,
  validateObjectId('opportunityId'),
  requirePermission(PERMISSIONS.RECRUITMENT_OPPORTUNITIES_READ),
  studentController.unsaveOpportunity
);

router.post(
  '/opportunities/:opportunityId/report',
  authenticate,
  validateObjectId('opportunityId'),
  requirePermission(PERMISSIONS.RECRUITMENT_OPPORTUNITIES_READ),
  studentController.reportOpportunity
);

router.post(
  '/opportunities/:opportunityId/apply',
  authenticate,
  validateObjectId('opportunityId'),
  requirePermission(PERMISSIONS.RECRUITMENT_APPLICATIONS_CREATE),
  studentController.applyToOpportunity
);

router.post(
  '/resumes/upload',
  authenticate,
  requirePermission(PERMISSIONS.RECRUITMENT_APPLICATIONS_CREATE),
  studentController.uploadResume
);

router.get('/resumes/me', authenticate, studentController.getMyResume);

router.delete(
  '/resumes/me',
  authenticate,
  requirePermission(PERMISSIONS.RECRUITMENT_APPLICATIONS_CREATE),
  studentController.deleteMyResume
);

router.get('/resumes/:resumeId', authenticate, studentController.downloadResume);

router.get(
  '/applications/me',
  authenticate,
  requirePermission(PERMISSIONS.RECRUITMENT_APPLICATIONS_READ_OWN),
  studentController.listMyApplications
);

router.post(
  '/applications/:applicationId/withdraw',
  authenticate,
  validateObjectId('applicationId'),
  requirePermission(PERMISSIONS.RECRUITMENT_APPLICATIONS_WITHDRAW),
  studentController.withdrawApplication
);

router.get(
  '/invitations/me',
  authenticate,
  requirePermission(PERMISSIONS.RECRUITMENT_INVITATIONS_READ_OWN),
  studentController.listMyInvitations
);

router.post(
  '/invitations/:invitationId/respond',
  authenticate,
  validateObjectId('invitationId'),
  requirePermission(PERMISSIONS.RECRUITMENT_INVITATIONS_RESPOND),
  studentController.respondToInvitation
);

router.get(
  '/contact-requests/me',
  authenticate,
  requirePermission(PERMISSIONS.RECRUITMENT_INVITATIONS_READ_OWN),
  studentController.listMyContactRequests
);

router.post(
  '/contact-requests/:requestId/respond',
  authenticate,
  validateObjectId('requestId'),
  requirePermission(PERMISSIONS.RECRUITMENT_INVITATIONS_RESPOND),
  studentController.respondToContactRequest
);

router.get(
  '/visibility/me',
  authenticate,
  requirePermission(PERMISSIONS.RECRUITMENT_VISIBILITY_READ_OWN),
  studentController.getMyVisibility
);

router.patch(
  '/visibility/me',
  authenticate,
  requirePermission(PERMISSIONS.RECRUITMENT_VISIBILITY_MANAGE_OWN),
  studentController.updateMyVisibility
);

router.post(
  '/visibility/me/revoke-org',
  authenticate,
  requirePermission(PERMISSIONS.RECRUITMENT_VISIBILITY_MANAGE_OWN),
  studentController.revokeOrganizationConsent
);

router.post(
  '/visibility/me/restore-org',
  authenticate,
  requirePermission(PERMISSIONS.RECRUITMENT_VISIBILITY_MANAGE_OWN),
  studentController.restoreOrganizationConsent
);

router.get(
  '/visibility/me/access-history',
  authenticate,
  requirePermission(PERMISSIONS.RECRUITMENT_VISIBILITY_READ_OWN),
  studentController.listMyAccessHistory
);

// ============================================================================
// RECRUITER ORGANIZATION ONBOARDING & MANAGEMENT
// ============================================================================

router.post('/recruiter/organizations', authenticate, requireAuthorizedRecruiterOnboarding, recruiterController.registerOrganization);
router.get('/recruiter/organizations/mine', authenticate, requireAuthorizedRecruiterOnboarding, recruiterController.listMyOrganizations);

router.get(
  '/recruiter/overview',
  authenticate,
  requireRecruitmentAccess({
    permissions: [
      PERMISSIONS.RECRUITMENT_ACCESS,
      PERMISSIONS.RECRUITER_ORGANIZATION_READ,
      PERMISSIONS.EMPLOYER_ORGANIZATION_VIEW
    ]
  }),
  recruiterController.getOverview
);

router.get(
  '/recruiter/analytics',
  authenticate,
  requireRecruitmentAccess({ permissions: [PERMISSIONS.RECRUITMENT_VIEW_ANALYTICS] }),
  recruiterController.getAnalytics
);

router.get(
  '/recruiter/organization',
  authenticate,
  requireRecruiterAccess({
    allowPlatformAdmin: true,
    requireOrgContext: true,
    permissions: [PERMISSIONS.RECRUITER_ORGANIZATION_READ, PERMISSIONS.EMPLOYER_ORGANIZATION_VIEW]
  }),
  recruiterController.getOrganizationDetail
);

router.patch(
  '/recruiter/organization',
  authenticate,
  requireRecruiterAccess({
    allowPlatformAdmin: true,
    requireOrgContext: true,
    roles: [RECRUITER_ROLES.RECRUITER_ADMIN, RECRUITER_ROLES.EMPLOYER_ADMIN],
    permissions: [PERMISSIONS.RECRUITER_ORGANIZATION_UPDATE, PERMISSIONS.EMPLOYER_ORGANIZATION_UPDATE]
  }),
  recruiterController.updateOrganization
);

router.get(
  '/recruiter/verification',
  authenticate,
  requireRecruiterAccess({
    allowPlatformAdmin: true,
    requireOrgContext: true,
    permissions: [PERMISSIONS.RECRUITER_ORGANIZATION_READ, PERMISSIONS.EMPLOYER_ORGANIZATION_VIEW]
  }),
  recruiterController.getVerificationStatus
);

router.post(
  '/recruiter/verification',
  authenticate,
  requireRecruiterAccess({
    allowPlatformAdmin: true,
    requireOrgContext: true,
    roles: [RECRUITER_ROLES.RECRUITER_ADMIN, RECRUITER_ROLES.EMPLOYER_ADMIN],
    permissions: [PERMISSIONS.RECRUITER_ORGANIZATION_UPDATE, PERMISSIONS.EMPLOYER_ORGANIZATION_UPDATE]
  }),
  recruiterController.submitVerification
);

router.get(
  '/recruiter/members',
  authenticate,
  requireRecruiterAccess({
    allowPlatformAdmin: true,
    requireOrgContext: true,
    permissions: [PERMISSIONS.RECRUITER_MEMBERS_READ, PERMISSIONS.EMPLOYER_TEAM_VIEW]
  }),
  recruiterController.listMembers
);

router.post(
  '/recruiter/members',
  authenticate,
  requireRecruiterAccess({
    allowPlatformAdmin: true,
    requireOrgContext: true,
    roles: [RECRUITER_ROLES.RECRUITER_ADMIN, RECRUITER_ROLES.EMPLOYER_ADMIN],
    permissions: [PERMISSIONS.RECRUITER_MEMBERS_MANAGE, PERMISSIONS.EMPLOYER_TEAM_MANAGE]
  }),
  recruiterController.addMember
);

router.patch(
  '/recruiter/members/:memberId',
  authenticate,
  validateObjectId('memberId'),
  requireRecruiterAccess({
    allowPlatformAdmin: true,
    requireOrgContext: true,
    roles: [RECRUITER_ROLES.RECRUITER_ADMIN, RECRUITER_ROLES.EMPLOYER_ADMIN],
    permissions: [
      PERMISSIONS.RECRUITER_MEMBERS_MANAGE,
      PERMISSIONS.EMPLOYER_TEAM_MANAGE,
      PERMISSIONS.EMPLOYER_MEMBERSHIP_ASSIGN_ROLES
    ]
  }),
  recruiterController.updateMember
);

router.delete(
  '/recruiter/members/:memberId',
  authenticate,
  validateObjectId('memberId'),
  requireRecruiterAccess({
    allowPlatformAdmin: true,
    requireOrgContext: true,
    roles: [RECRUITER_ROLES.RECRUITER_ADMIN, RECRUITER_ROLES.EMPLOYER_ADMIN],
    permissions: [
      PERMISSIONS.RECRUITER_MEMBERS_MANAGE,
      PERMISSIONS.EMPLOYER_TEAM_MANAGE,
      PERMISSIONS.EMPLOYER_TEAM_REMOVE
    ]
  }),
  recruiterController.removeMember
);

router.post(
  '/recruiter/invitations/team',
  authenticate,
  requireRecruiterAccess({
    allowPlatformAdmin: true,
    requireOrgContext: true,
    roles: [RECRUITER_ROLES.RECRUITER_ADMIN, RECRUITER_ROLES.EMPLOYER_ADMIN],
    permissions: [PERMISSIONS.EMPLOYER_TEAM_INVITE, PERMISSIONS.RECRUITER_MEMBERS_MANAGE]
  }),
  recruiterController.inviteTeamMember
);

router.get(
  '/recruiter/invitations/team',
  authenticate,
  requireRecruiterAccess({
    allowPlatformAdmin: true,
    requireOrgContext: true,
    permissions: [
      PERMISSIONS.EMPLOYER_TEAM_VIEW,
      PERMISSIONS.EMPLOYER_TEAM_INVITE,
      PERMISSIONS.RECRUITER_MEMBERS_READ
    ]
  }),
  recruiterController.listTeamInvitations
);

router.delete(
  '/recruiter/invitations/team/:invitationId',
  authenticate,
  validateObjectId('invitationId'),
  requireRecruiterAccess({
    allowPlatformAdmin: true,
    requireOrgContext: true,
    roles: [RECRUITER_ROLES.RECRUITER_ADMIN, RECRUITER_ROLES.EMPLOYER_ADMIN],
    permissions: [PERMISSIONS.EMPLOYER_TEAM_MANAGE, PERMISSIONS.RECRUITER_MEMBERS_MANAGE]
  }),
  recruiterController.revokeTeamInvitation
);

// ============================================================================
// CANDIDATE DISCOVERY, CONSENT-FILTERED PROFILES & CONTACT REQUESTS
// ============================================================================

router.get(
  '/recruiter/candidates',
  authenticate,
  searchLimiter,
  requireRecruitmentAccess({
    permissions: [PERMISSIONS.RECRUITER_CANDIDATES_SEARCH, PERMISSIONS.CAREER_VIEW_TALENT_POOL],
    requireVerifiedRecruiterOrg: true
  }),
  recruiterController.searchCandidates
);

router.get(
  '/recruiter/candidates/:candidateId',
  authenticate,
  validateObjectId('candidateId'),
  requireRecruitmentAccess({
    permissions: [PERMISSIONS.RECRUITER_CANDIDATES_VIEW, PERMISSIONS.CAREER_VIEW_TALENT_POOL],
    requireVerifiedRecruiterOrg: true
  }),
  recruiterController.getCandidateProfile
);

router.post(
  '/recruiter/candidates/:candidateId/contact-requests',
  authenticate,
  invitationLimiter,
  validateObjectId('candidateId'),
  requireRecruiterAccess({
    allowPlatformAdmin: true,
    requireOrgContext: true,
    permissions: [PERMISSIONS.RECRUITER_CANDIDATES_CONTACT],
    requireVerifiedOrg: true
  }),
  recruiterController.requestCandidateContact
);

// ============================================================================
// SHORTLISTS, INVITATIONS, PIPELINE & AI TALENT INTELLIGENCE
// ============================================================================

router.get(
  '/recruiter/shortlists',
  authenticate,
  requireRecruiterAccess({
    allowPlatformAdmin: true,
    permissions: [PERMISSIONS.RECRUITER_CANDIDATES_SAVE]
  }),
  recruiterController.listShortlists
);

router.post(
  '/recruiter/shortlists',
  authenticate,
  requireRecruiterAccess({
    allowPlatformAdmin: true,
    requireOrgContext: true,
    permissions: [PERMISSIONS.RECRUITER_CANDIDATES_SAVE],
    requireVerifiedOrg: true
  }),
  recruiterController.saveCandidate
);

router.delete(
  '/recruiter/shortlists/:candidateId',
  authenticate,
  validateObjectId('candidateId'),
  requireRecruiterAccess({
    allowPlatformAdmin: true,
    requireOrgContext: true,
    permissions: [PERMISSIONS.RECRUITER_CANDIDATES_SAVE]
  }),
  recruiterController.removeShortlist
);

router.get(
  '/recruiter/invitations',
  authenticate,
  requireRecruiterAccess({
    allowPlatformAdmin: true,
    permissions: [PERMISSIONS.RECRUITER_INVITATIONS_CREATE]
  }),
  recruiterController.listOrgInvitations
);

router.post(
  '/recruiter/invitations',
  authenticate,
  invitationLimiter,
  requireRecruiterAccess({
    allowPlatformAdmin: true,
    requireOrgContext: true,
    permissions: [PERMISSIONS.RECRUITER_INVITATIONS_CREATE],
    requireVerifiedOrg: true
  }),
  recruiterController.sendInvitation
);

router.get(
  '/recruiter/pipeline',
  authenticate,
  requireRecruitmentAccess({
    permissions: [PERMISSIONS.RECRUITER_PIPELINE_MANAGE, PERMISSIONS.RECRUITMENT_MANAGE_APPLICATIONS]
  }),
  recruiterController.listPipeline
);

router.post(
  '/recruiter/pipeline',
  authenticate,
  requireRecruitmentAccess({
    permissions: [PERMISSIONS.RECRUITER_PIPELINE_MANAGE, PERMISSIONS.RECRUITMENT_MANAGE_APPLICATIONS],
    requireVerifiedRecruiterOrg: true
  }),
  recruiterController.addCandidateToPipeline
);

router.patch(
  '/recruiter/pipeline/:entryId',
  authenticate,
  validateObjectId('entryId'),
  requireRecruitmentAccess({
    permissions: [PERMISSIONS.RECRUITER_PIPELINE_MANAGE, PERMISSIONS.RECRUITMENT_MANAGE_APPLICATIONS]
  }),
  recruiterController.updatePipelineEntry
);

router.post(
  '/recruiter/pipeline/:entryId/notes',
  authenticate,
  validateObjectId('entryId'),
  requireRecruitmentAccess({
    permissions: [PERMISSIONS.RECRUITER_PIPELINE_MANAGE, PERMISSIONS.RECRUITMENT_MANAGE_APPLICATIONS]
  }),
  recruiterController.addPipelineNote
);

router.get(
  '/recruiter/activity',
  authenticate,
  requireRecruiterAccess({
    allowPlatformAdmin: true,
    requireOrgContext: true,
    permissions: [PERMISSIONS.RECRUITER_ORGANIZATION_READ, PERMISSIONS.EMPLOYER_ORGANIZATION_VIEW]
  }),
  recruiterController.listOrgActivity
);

router.post(
  '/recruiter/ai/search',
  authenticate,
  searchLimiter,
  requireRecruitmentAccess({
    permissions: [PERMISSIONS.RECRUITER_AI_SEARCH, PERMISSIONS.AI_RECRUITER_INTELLIGENCE],
    requireVerifiedRecruiterOrg: true
  }),
  recruiterController.aiSearchTalent
);

// ============================================================================
// RECRUITER & PLACEMENT OPPORTUNITY & APPLICATION MANAGEMENT
// ============================================================================

router.get(
  '/recruiter/opportunities',
  authenticate,
  requireRecruitmentAccess({ permissions: [PERMISSIONS.RECRUITMENT_VIEW] }),
  recruiterController.listOrgOpportunities
);

router.post(
  '/recruiter/opportunities',
  authenticate,
  requireRecruitmentAccess({ permissions: [PERMISSIONS.RECRUITMENT_CREATE] }),
  recruiterController.createOpportunity
);

router.get(
  '/recruiter/opportunities/:opportunityId',
  authenticate,
  validateObjectId('opportunityId'),
  requireRecruitmentAccess({ permissions: [PERMISSIONS.RECRUITMENT_VIEW] }),
  recruiterController.getOrgOpportunityDetail
);

router.patch(
  '/recruiter/opportunities/:opportunityId',
  authenticate,
  validateObjectId('opportunityId'),
  requireRecruitmentAccess({ permissions: [PERMISSIONS.RECRUITMENT_EDIT] }),
  recruiterController.updateOpportunity
);

router.post(
  '/recruiter/opportunities/:opportunityId/publish',
  authenticate,
  validateObjectId('opportunityId'),
  requireRecruitmentAccess({
    permissions: [PERMISSIONS.RECRUITMENT_PUBLISH],
    requireVerifiedRecruiterOrg: true
  }),
  recruiterController.transitionOpportunity('PUBLISHED')
);

router.post(
  '/recruiter/opportunities/:opportunityId/unpublish',
  authenticate,
  validateObjectId('opportunityId'),
  requireRecruitmentAccess({
    permissions: [PERMISSIONS.RECRUITMENT_UNPUBLISH, PERMISSIONS.RECRUITMENT_PUBLISH]
  }),
  recruiterController.transitionOpportunity('DRAFT')
);

router.post(
  '/recruiter/opportunities/:opportunityId/close',
  authenticate,
  validateObjectId('opportunityId'),
  requireRecruitmentAccess({ permissions: [PERMISSIONS.RECRUITMENT_CLOSE] }),
  recruiterController.transitionOpportunity('CLOSED')
);

router.post(
  '/recruiter/opportunities/:opportunityId/archive',
  authenticate,
  validateObjectId('opportunityId'),
  requireRecruitmentAccess({ permissions: [PERMISSIONS.RECRUITMENT_ARCHIVE] }),
  recruiterController.transitionOpportunity('ARCHIVED')
);

router.post(
  '/recruiter/opportunities/:opportunityId/assign',
  authenticate,
  validateObjectId('opportunityId'),
  requireRecruitmentAccess({ permissions: [PERMISSIONS.RECRUITMENT_ASSIGN] }),
  recruiterController.assignOpportunity
);

router.get(
  '/recruiter/opportunities/:opportunityId/applicants',
  authenticate,
  validateObjectId('opportunityId'),
  requireRecruitmentAccess({ permissions: [PERMISSIONS.RECRUITMENT_VIEW_APPLICANTS] }),
  recruiterController.listOpportunityApplicants
);

router.get(
  '/recruiter/applications',
  authenticate,
  requireRecruitmentAccess({ permissions: [PERMISSIONS.RECRUITMENT_VIEW_APPLICANTS] }),
  recruiterController.listOrgApplications
);

router.patch(
  '/recruiter/applications/:applicationId/status',
  authenticate,
  validateObjectId('applicationId'),
  requireRecruitmentAccess({ permissions: [PERMISSIONS.RECRUITMENT_MANAGE_APPLICATIONS] }),
  recruiterController.updateApplicationStatus
);

router.post(
  '/recruiter/applications/:applicationId/notes',
  authenticate,
  validateObjectId('applicationId'),
  requireRecruitmentAccess({ permissions: [PERMISSIONS.RECRUITMENT_MANAGE_APPLICATIONS] }),
  recruiterController.addApplicationNote
);

router.get(
  '/recruiter/placement/students',
  authenticate,
  requireRecruitmentAccess({
    permissions: [
      PERMISSIONS.RECRUITMENT_VIEW_APPLICANTS,
      PERMISSIONS.RECRUITER_CANDIDATES_SEARCH,
      PERMISSIONS.RECRUITMENT_MANAGE_ALL
    ]
  }),
  recruiterController.getCampusStudentDirectory
);

router.get(
  '/recruiter/placement/analytics',
  authenticate,
  requireRecruitmentAccess({
    permissions: [
      PERMISSIONS.RECRUITMENT_VIEW,
      PERMISSIONS.RECRUITMENT_VIEW_APPLICANTS,
      PERMISSIONS.RECRUITMENT_MANAGE_ALL
    ]
  }),
  recruiterController.getPlacementAnalytics
);

router.get(
  '/recruiter/assessments/catalog',
  authenticate,
  requireRecruitmentAccess({
    permissions: [
      PERMISSIONS.RECRUITMENT_CREATE,
      PERMISSIONS.RECRUITMENT_EDIT,
      PERMISSIONS.RECRUITMENT_VIEW,
      PERMISSIONS.RECRUITMENT_MANAGE_ALL
    ]
  }),
  recruiterController.getAssessmentCatalog
);

router.get(
  '/recruiter/applications/:applicationId/assessments',
  authenticate,
  validateObjectId('applicationId'),
  requireRecruitmentAccess({
    permissions: [
      PERMISSIONS.RECRUITMENT_VIEW_APPLICANTS,
      PERMISSIONS.RECRUITMENT_MANAGE_APPLICATIONS,
      PERMISSIONS.RECRUITMENT_MANAGE_ALL
    ]
  }),
  recruiterController.getApplicationAssessments
);

router.post(
  '/recruiter/applications/:applicationId/interviews',
  authenticate,
  validateObjectId('applicationId'),
  requireRecruitmentAccess({
    permissions: [
      PERMISSIONS.RECRUITMENT_MANAGE_APPLICATIONS,
      PERMISSIONS.RECRUITER_PIPELINE_MANAGE,
      PERMISSIONS.RECRUITMENT_MANAGE_ALL
    ]
  }),
  recruiterController.scheduleInterview
);

router.patch(
  '/recruiter/applications/:applicationId/interviews/:interviewId',
  authenticate,
  validateObjectId('applicationId', 'interviewId'),
  requireRecruitmentAccess({
    permissions: [
      PERMISSIONS.RECRUITMENT_MANAGE_APPLICATIONS,
      PERMISSIONS.RECRUITER_PIPELINE_MANAGE,
      PERMISSIONS.RECRUITMENT_MANAGE_ALL
    ]
  }),
  recruiterController.rescheduleInterview
);

router.post(
  '/recruiter/applications/:applicationId/interviews/:interviewId/cancel',
  authenticate,
  validateObjectId('applicationId', 'interviewId'),
  requireRecruitmentAccess({
    permissions: [
      PERMISSIONS.RECRUITMENT_MANAGE_APPLICATIONS,
      PERMISSIONS.RECRUITER_PIPELINE_MANAGE,
      PERMISSIONS.RECRUITMENT_MANAGE_ALL
    ]
  }),
  recruiterController.cancelInterview
);

router.post(
  '/recruiter/applications/:applicationId/interviews/:interviewId/complete',
  authenticate,
  validateObjectId('applicationId', 'interviewId'),
  requireRecruitmentAccess({
    permissions: [
      PERMISSIONS.RECRUITMENT_MANAGE_APPLICATIONS,
      PERMISSIONS.RECRUITER_PIPELINE_MANAGE,
      PERMISSIONS.RECRUITMENT_MANAGE_ALL
    ]
  }),
  recruiterController.completeInterview
);

module.exports = router;
