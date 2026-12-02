const express = require('express');
const rateLimit = require('express-rate-limit');
const router = express.Router();
const authenticate = require('../../../middleware/authMiddleware');
const { requirePermission, requireRecruiterAccess } = require('../../../middleware/rbacMiddleware');
const { validateObjectId } = require('../../../middleware/validateObjectId');
const { RECRUITER_ROLES } = require('../../rbac/roles');
const { PERMISSIONS } = require('../../rbac/permissions');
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

router.post('/recruiter/organizations', authenticate, recruiterController.registerOrganization);
router.get('/recruiter/organizations/mine', authenticate, recruiterController.listMyOrganizations);

router.get(
  '/recruiter/overview',
  authenticate,
  requireRecruiterAccess({ permissions: [PERMISSIONS.RECRUITER_ORGANIZATION_READ] }),
  recruiterController.getOverview
);

router.get(
  '/recruiter/organization',
  authenticate,
  requireRecruiterAccess({ permissions: [PERMISSIONS.RECRUITER_ORGANIZATION_READ] }),
  recruiterController.getOrganizationDetail
);

router.patch(
  '/recruiter/organization',
  authenticate,
  requireRecruiterAccess({
    roles: [RECRUITER_ROLES.RECRUITER_ADMIN],
    permissions: [PERMISSIONS.RECRUITER_ORGANIZATION_UPDATE]
  }),
  recruiterController.updateOrganization
);

router.get(
  '/recruiter/verification',
  authenticate,
  requireRecruiterAccess({ permissions: [PERMISSIONS.RECRUITER_ORGANIZATION_READ] }),
  recruiterController.getVerificationStatus
);

router.post(
  '/recruiter/verification',
  authenticate,
  requireRecruiterAccess({
    roles: [RECRUITER_ROLES.RECRUITER_ADMIN],
    permissions: [PERMISSIONS.RECRUITER_ORGANIZATION_UPDATE]
  }),
  recruiterController.submitVerification
);

router.get(
  '/recruiter/members',
  authenticate,
  requireRecruiterAccess({ permissions: [PERMISSIONS.RECRUITER_MEMBERS_READ] }),
  recruiterController.listMembers
);

router.post(
  '/recruiter/members',
  authenticate,
  requireRecruiterAccess({
    roles: [RECRUITER_ROLES.RECRUITER_ADMIN],
    permissions: [PERMISSIONS.RECRUITER_MEMBERS_MANAGE]
  }),
  recruiterController.addMember
);

router.patch(
  '/recruiter/members/:memberId',
  authenticate,
  validateObjectId('memberId'),
  requireRecruiterAccess({
    roles: [RECRUITER_ROLES.RECRUITER_ADMIN],
    permissions: [PERMISSIONS.RECRUITER_MEMBERS_MANAGE]
  }),
  recruiterController.updateMember
);

router.delete(
  '/recruiter/members/:memberId',
  authenticate,
  validateObjectId('memberId'),
  requireRecruiterAccess({
    roles: [RECRUITER_ROLES.RECRUITER_ADMIN],
    permissions: [PERMISSIONS.RECRUITER_MEMBERS_MANAGE]
  }),
  recruiterController.removeMember
);

// ============================================================================
// CANDIDATE DISCOVERY, CONSENT-FILTERED PROFILES & CONTACT REQUESTS
// ============================================================================

router.get(
  '/recruiter/candidates',
  authenticate,
  searchLimiter,
  requireRecruiterAccess({
    permissions: [PERMISSIONS.RECRUITER_CANDIDATES_SEARCH],
    requireVerifiedOrg: true
  }),
  recruiterController.searchCandidates
);

router.get(
  '/recruiter/candidates/:candidateId',
  authenticate,
  validateObjectId('candidateId'),
  requireRecruiterAccess({
    permissions: [PERMISSIONS.RECRUITER_CANDIDATES_VIEW],
    requireVerifiedOrg: true
  }),
  recruiterController.getCandidateProfile
);

router.post(
  '/recruiter/candidates/:candidateId/contact-requests',
  authenticate,
  invitationLimiter,
  validateObjectId('candidateId'),
  requireRecruiterAccess({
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
  requireRecruiterAccess({ permissions: [PERMISSIONS.RECRUITER_CANDIDATES_SAVE] }),
  recruiterController.listShortlists
);

router.post(
  '/recruiter/shortlists',
  authenticate,
  requireRecruiterAccess({
    permissions: [PERMISSIONS.RECRUITER_CANDIDATES_SAVE],
    requireVerifiedOrg: true
  }),
  recruiterController.saveCandidate
);

router.delete(
  '/recruiter/shortlists/:candidateId',
  authenticate,
  validateObjectId('candidateId'),
  requireRecruiterAccess({ permissions: [PERMISSIONS.RECRUITER_CANDIDATES_SAVE] }),
  recruiterController.removeShortlist
);

router.get(
  '/recruiter/invitations',
  authenticate,
  requireRecruiterAccess({ permissions: [PERMISSIONS.RECRUITER_INVITATIONS_CREATE] }),
  recruiterController.listOrgInvitations
);

router.post(
  '/recruiter/invitations',
  authenticate,
  invitationLimiter,
  requireRecruiterAccess({
    permissions: [PERMISSIONS.RECRUITER_INVITATIONS_CREATE],
    requireVerifiedOrg: true
  }),
  recruiterController.sendInvitation
);

router.get(
  '/recruiter/pipeline',
  authenticate,
  requireRecruiterAccess({ permissions: [PERMISSIONS.RECRUITER_PIPELINE_MANAGE] }),
  recruiterController.listPipeline
);

router.post(
  '/recruiter/pipeline',
  authenticate,
  requireRecruiterAccess({
    permissions: [PERMISSIONS.RECRUITER_PIPELINE_MANAGE],
    requireVerifiedOrg: true
  }),
  recruiterController.addCandidateToPipeline
);

router.patch(
  '/recruiter/pipeline/:entryId',
  authenticate,
  validateObjectId('entryId'),
  requireRecruiterAccess({ permissions: [PERMISSIONS.RECRUITER_PIPELINE_MANAGE] }),
  recruiterController.updatePipelineEntry
);

router.post(
  '/recruiter/pipeline/:entryId/notes',
  authenticate,
  validateObjectId('entryId'),
  requireRecruiterAccess({ permissions: [PERMISSIONS.RECRUITER_PIPELINE_MANAGE] }),
  recruiterController.addPipelineNote
);

router.get(
  '/recruiter/activity',
  authenticate,
  requireRecruiterAccess({ permissions: [PERMISSIONS.RECRUITER_ORGANIZATION_READ] }),
  recruiterController.listOrgActivity
);

router.post(
  '/recruiter/ai/search',
  authenticate,
  searchLimiter,
  requireRecruiterAccess({
    permissions: [PERMISSIONS.RECRUITER_AI_SEARCH],
    requireVerifiedOrg: true
  }),
  recruiterController.aiSearchTalent
);

// ============================================================================
// RECRUITER OPPORTUNITY & APPLICATION MANAGEMENT
// ============================================================================

router.get(
  '/recruiter/opportunities',
  authenticate,
  requireRecruiterAccess({ permissions: [PERMISSIONS.RECRUITER_OPPORTUNITIES_READ] }),
  recruiterController.listOrgOpportunities
);

router.post(
  '/recruiter/opportunities',
  authenticate,
  requireRecruiterAccess({ permissions: [PERMISSIONS.RECRUITER_OPPORTUNITIES_CREATE] }),
  recruiterController.createOpportunity
);

router.get(
  '/recruiter/opportunities/:opportunityId',
  authenticate,
  validateObjectId('opportunityId'),
  requireRecruiterAccess({ permissions: [PERMISSIONS.RECRUITER_OPPORTUNITIES_READ] }),
  recruiterController.getOrgOpportunityDetail
);

router.patch(
  '/recruiter/opportunities/:opportunityId',
  authenticate,
  validateObjectId('opportunityId'),
  requireRecruiterAccess({ permissions: [PERMISSIONS.RECRUITER_OPPORTUNITIES_UPDATE] }),
  recruiterController.updateOpportunity
);

router.post(
  '/recruiter/opportunities/:opportunityId/publish',
  authenticate,
  validateObjectId('opportunityId'),
  requireRecruiterAccess({
    permissions: [PERMISSIONS.RECRUITER_OPPORTUNITIES_PUBLISH],
    requireVerifiedOrg: true
  }),
  recruiterController.transitionOpportunity('PUBLISHED')
);

router.post(
  '/recruiter/opportunities/:opportunityId/close',
  authenticate,
  validateObjectId('opportunityId'),
  requireRecruiterAccess({ permissions: [PERMISSIONS.RECRUITER_OPPORTUNITIES_UPDATE] }),
  recruiterController.transitionOpportunity('CLOSED')
);

router.post(
  '/recruiter/opportunities/:opportunityId/archive',
  authenticate,
  validateObjectId('opportunityId'),
  requireRecruiterAccess({ permissions: [PERMISSIONS.RECRUITER_OPPORTUNITIES_UPDATE] }),
  recruiterController.transitionOpportunity('ARCHIVED')
);

router.get(
  '/recruiter/applications',
  authenticate,
  requireRecruiterAccess({ permissions: [PERMISSIONS.RECRUITER_APPLICATIONS_READ] }),
  recruiterController.listOrgApplications
);

router.patch(
  '/recruiter/applications/:applicationId/status',
  authenticate,
  validateObjectId('applicationId'),
  requireRecruiterAccess({ permissions: [PERMISSIONS.RECRUITER_APPLICATIONS_MANAGE] }),
  recruiterController.updateApplicationStatus
);

module.exports = router;
