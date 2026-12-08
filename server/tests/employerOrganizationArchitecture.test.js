const { describe, it, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const supertest = require('supertest');
const mongoose = require('mongoose');

process.env.JWT_ACCESS_SECRET = 'test-jwt-secret-min-32-chars-for-testing';
process.env.NODE_ENV = 'test';

const app = require('../src/app');
const User = require('../src/modules/identity/models/User');
const RefreshSession = require('../src/modules/identity/models/RefreshSession');
const InstitutionMembership = require('../src/modules/identity/models/InstitutionMembership');
const OrganizationApplication = require('../src/modules/identity/models/OrganizationApplication');
const VerificationToken = require('../src/modules/identity/models/VerificationToken');
const ProfessionalProfile = require('../src/modules/integrations/models/ProfessionalProfile');
const RecruiterOrganization = require('../src/modules/recruitment/models/RecruiterOrganization');
const RecruiterMembership = require('../src/modules/recruitment/models/RecruiterMembership');
const EmployerInvitation = require('../src/modules/recruitment/models/EmployerInvitation');
const JobOpportunity = require('../src/modules/recruitment/models/JobOpportunity');
const JobApplication = require('../src/modules/recruitment/models/JobApplication');
const CandidateInvitation = require('../src/modules/recruitment/models/CandidateInvitation');
const RecruitmentActivity = require('../src/modules/recruitment/models/RecruitmentActivity');
const RecruitmentPipeline = require('../src/modules/recruitment/models/RecruitmentPipeline');
const PlatformSetting = require('../src/modules/rbac/models/PlatformSetting');
const Notification = require('../src/modules/notifications/models/Notification');
const AuditLog = require('../src/modules/rbac/models/AuditLog');

const employerOnboardingService = require('../src/modules/recruitment/services/employerOnboardingService');
const recruiterOrgService = require('../src/modules/recruitment/services/recruiterOrgService');
const opportunityService = require('../src/modules/recruitment/services/opportunityService');
const applicationService = require('../src/modules/recruitment/services/applicationService');
const { RECRUITER_ROLES } = require('../src/modules/rbac/roles');
const { PERMISSIONS, ROLE_PERMISSIONS } = require('../src/modules/rbac/permissions');
const { generateAccessToken } = require('../src/utils/tokenUtils');

const restorers = [];
const stubMethod = (obj, prop, impl) => {
  const original = obj[prop];
  obj[prop] = impl;
  restorers.push(() => {
    obj[prop] = original;
  });
};

const chain = (value) => {
  const obj = {
    select: () => obj,
    populate: () => obj,
    sort: () => obj,
    skip: () => obj,
    limit: () => obj,
    distinct: async () => (Array.isArray(value) ? value : []),
    lean: async () => value,
    then: (resolve, reject) => Promise.resolve(value).then(resolve, reject)
  };
  return obj;
};

describe('Direct Employer Organization Architecture & Recruitment Suite', () => {
  afterEach(() => {
    while (restorers.length > 0) {
      restorers.pop()();
    }
  });

  it('registers EMPLOYER_ADMIN, EMPLOYER_RECRUITER, EMPLOYER_VIEWER, and RECRUITMENT_UNPUBLISH in RBAC', () => {
    assert.equal(RECRUITER_ROLES.EMPLOYER_ADMIN, 'EMPLOYER_ADMIN');
    assert.equal(RECRUITER_ROLES.EMPLOYER_RECRUITER, 'EMPLOYER_RECRUITER');
    assert.equal(RECRUITER_ROLES.EMPLOYER_VIEWER, 'EMPLOYER_VIEWER');

    assert.ok(ROLE_PERMISSIONS.EMPLOYER_ADMIN.includes(PERMISSIONS.EMPLOYER_TEAM_INVITE));
    assert.ok(ROLE_PERMISSIONS.EMPLOYER_ADMIN.includes(PERMISSIONS.RECRUITMENT_UNPUBLISH));
    assert.ok(ROLE_PERMISSIONS.PLACEMENT_HEAD.includes(PERMISSIONS.RECRUITMENT_UNPUBLISH));

    // EMPLOYER_VIEWER must remain strictly read-only
    assert.ok(ROLE_PERMISSIONS.EMPLOYER_VIEWER.includes(PERMISSIONS.EMPLOYER_ORGANIZATION_VIEW));
    assert.ok(ROLE_PERMISSIONS.EMPLOYER_VIEWER.includes(PERMISSIONS.RECRUITER_OPPORTUNITIES_READ));
    assert.equal(ROLE_PERMISSIONS.EMPLOYER_VIEWER.includes(PERMISSIONS.RECRUITMENT_CREATE), false);
    assert.equal(ROLE_PERMISSIONS.EMPLOYER_VIEWER.includes(PERMISSIONS.RECRUITMENT_PUBLISH), false);
    assert.equal(ROLE_PERMISSIONS.EMPLOYER_VIEWER.includes(PERMISSIONS.RECRUITMENT_MANAGE_APPLICATIONS), false);
    assert.equal(ROLE_PERMISSIONS.EMPLOYER_VIEWER.includes(PERMISSIONS.EMPLOYER_TEAM_INVITE), false);
  });

  it('verifies company email OTP, enforces direct-employers-only, rejects duplicates, and never auto-approves', async () => {
    const tokenStore = [];
    const appStore = [];

    stubMethod(AuditLog, 'create', async (doc) => doc);
    stubMethod(VerificationToken, 'updateMany', async () => ({ modifiedCount: 0 }));
    stubMethod(VerificationToken, 'create', async (doc) => {
      const saved = {
        ...doc,
        _id: new mongoose.Types.ObjectId(),
        attempts: 0,
        usedAt: null,
        save: async function save() {
          return this;
        }
      };
      tokenStore.push(saved);
      return saved;
    });
    stubMethod(VerificationToken, 'findOne', (filter) => {
      const match = tokenStore
        .slice()
        .reverse()
        .find((t) => {
          if (filter.email && t.email !== filter.email) return false;
          if (filter.purpose && t.purpose !== filter.purpose) return false;
          if (filter.usedAt === null && t.usedAt !== null) return false;
          if (filter.usedAt && filter.usedAt.$ne === null && t.usedAt === null) return false;
          return true;
        });
      return chain(match || null);
    });

    // Reject third-party recruitment agency immediately
    await assert.rejects(
      () =>
        employerOnboardingService.submitEmployerApplication({
          organizationType: 'RECRUITMENT_AGENCY',
          organizationName: 'Staffing Agency Ltd',
          officialEmail: 'ops@agency.com',
          contactPersonName: 'Recruiter Broker'
        }),
      /direct employers only/i
    );

    // HTTP POST send-otp & verify-otp
    const otpRes = await supertest(app)
      .post('/api/v1/recruitment/employer/applications/send-otp')
      .send({ officialEmail: 'talent@acmesoft.com', companyName: 'Acme Soft' });
    assert.equal(otpRes.status, 200);
    assert.ok(otpRes.body.data.devOtp);

    const verifyRes = await supertest(app)
      .post('/api/v1/recruitment/employer/applications/verify-otp')
      .send({ officialEmail: 'talent@acmesoft.com', otp: otpRes.body.data.devOtp });
    assert.equal(verifyRes.status, 200);
    assert.equal(verifyRes.body.data.verified, true);

    stubMethod(OrganizationApplication, 'findOne', (filter) => {
      if (filter.$or) {
        const hit = appStore.find((a) =>
          filter.$or.some((cond) => cond.officialEmail && cond.officialEmail === a.officialEmail)
        );
        return chain(hit || null);
      }
      return chain(null);
    });
    stubMethod(RecruiterOrganization, 'findOne', () => chain(null));
    stubMethod(OrganizationApplication, 'create', async (doc) => {
      const created = { ...doc, _id: new mongoose.Types.ObjectId(), createdAt: new Date() };
      appStore.push(created);
      return created;
    });

    const submitRes = await supertest(app)
      .post('/api/v1/recruitment/employer/applications')
      .send({
        organizationType: 'EMPLOYER',
        organizationName: 'Acme Soft',
        officialEmail: 'talent@acmesoft.com',
        website: 'https://acmesoft.com',
        industry: 'Software Engineering',
        companySize: '51-200',
        headquarters: 'Bengaluru, India',
        contactPersonName: 'Meera Patel',
        contactEmail: 'meera@acmesoft.com'
      });

    assert.equal(submitRes.status, 201);
    assert.equal(submitRes.body.data.application.status, 'PENDING');
    assert.equal(submitRes.body.data.application.organizationType, 'EMPLOYER');
    assert.equal(submitRes.body.data.application.officialEmailVerified, true);

    // Duplicate company email must fail with 409
    const dupRes = await supertest(app)
      .post('/api/v1/recruitment/employer/applications')
      .send({
        organizationType: 'EMPLOYER',
        organizationName: 'Acme Soft Duplicate',
        officialEmail: 'talent@acmesoft.com',
        contactPersonName: 'Meera Patel'
      });
    assert.equal(dupRes.status, 409);
  });

  it('provisions employer admin idempotently on approval and blocks suspended employers across routes', async () => {
    const adminId = new mongoose.Types.ObjectId();
    const adminActor = {
      _id: adminId,
      name: 'Super Admin',
      email: 'super@spaceone.dev',
      platformRole: 'PLATFORM_SUPER_ADMIN',
      status: 'ACTIVE',
      tokenVersion: 0
    };
    const appId = new mongoose.Types.ObjectId();
    const orgId = new mongoose.Types.ObjectId();
    const empAdminUserId = new mongoose.Types.ObjectId();

    const appDoc = {
      _id: appId,
      organizationName: 'Nimbus Cloud Corp',
      organizationType: 'EMPLOYER',
      applicationCategory: 'EMPLOYER',
      officialEmail: 'hr@nimbuscloud.io',
      officialDomain: 'nimbuscloud.io',
      industry: 'Cloud Infrastructure',
      companySize: '201-1000',
      headquarters: 'Hyderabad',
      website: 'https://nimbuscloud.io',
      contactPersonName: 'Kiran Rao',
      contactEmail: 'kiran@nimbuscloud.io',
      status: 'PENDING',
      internalNotes: [],
      provisionedEmployerOrgId: null,
      save: async function save() {
        return this;
      }
    };

    let createdOrgCount = 0;
    const provisionedOrg = {
      _id: orgId,
      companyName: 'Nimbus Cloud Corp',
      slug: 'nimbus-cloud-corp',
      organizationType: 'EMPLOYER',
      officialEmail: 'hr@nimbuscloud.io',
      verifiedDomain: 'nimbuscloud.io',
      verificationStatus: 'VERIFIED',
      organizationStatus: 'ACTIVE',
      toObject: function toObject() {
        return { ...this };
      },
      save: async function save() {
        return this;
      }
    };

    stubMethod(AuditLog, 'create', async (doc) => doc);
    stubMethod(VerificationToken, 'create', async (doc) => doc);
    stubMethod(InstitutionMembership, 'find', () => chain([]));
    stubMethod(OrganizationApplication, 'findById', async () => appDoc);
    stubMethod(RecruiterOrganization, 'exists', async () => false);
    stubMethod(RecruiterOrganization, 'create', async () => {
      createdOrgCount += 1;
      return provisionedOrg;
    });
    stubMethod(RecruiterOrganization, 'findById', () => chain(provisionedOrg));
    stubMethod(User, 'findOne', async () => null);
    stubMethod(User, 'create', async (doc) => ({
      ...doc,
      _id: empAdminUserId,
      toJSON: function toJSON() {
        return { _id: empAdminUserId, name: doc.name, email: doc.email, platformRole: doc.platformRole };
      }
    }));
    stubMethod(User, 'findByIdAndUpdate', async () => ({}));
    stubMethod(User, 'findOneAndUpdate', async () => ({}));
    stubMethod(RefreshSession, 'updateMany', async () => ({ modifiedCount: 1 }));
    stubMethod(RecruiterMembership, 'findOneAndUpdate', async (query, update) => ({
      _id: new mongoose.Types.ObjectId(),
      organizationId: query.organizationId,
      userId: query.userId,
      role: update.$set.role,
      status: 'ACTIVE'
    }));

    const first = await employerOnboardingService.approveEmployerApplication({
      applicationId: appId.toString(),
      actor: adminActor
    });
    assert.equal(first.alreadyProvisioned, false);
    assert.equal(createdOrgCount, 1);
    assert.equal(appDoc.status, 'APPROVED');
    assert.equal(first.provisionedAdmin.membership.role, 'EMPLOYER_ADMIN');

    // Second approval call must be idempotent and never create a duplicate org
    const second = await employerOnboardingService.approveEmployerApplication({
      applicationId: appId.toString(),
      actor: adminActor
    });
    assert.equal(second.alreadyProvisioned, true);
    assert.equal(createdOrgCount, 1);

    // Suspending the employer organization blocks recruiter portal routes and publishing
    stubMethod(JobOpportunity, 'updateMany', async () => ({ modifiedCount: 1 }));
    stubMethod(RecruiterMembership, 'find', () =>
      chain([{ organizationId: orgId, userId: empAdminUserId, role: 'EMPLOYER_ADMIN', status: 'ACTIVE' }])
    );

    const suspendedOrg = await employerOnboardingService.setEmployerOrganizationStatus({
      orgId: orgId.toString(),
      organizationStatus: 'SUSPENDED',
      reason: 'Compliance check',
      actor: adminActor
    });
    assert.equal(suspendedOrg.organizationStatus, 'SUSPENDED');

    const empAdminUser = {
      _id: empAdminUserId,
      name: 'Kiran Rao',
      email: 'kiran@nimbuscloud.io',
      platformRole: 'USER',
      status: 'ACTIVE',
      tokenVersion: 0
    };
    stubMethod(User, 'findById', async () => empAdminUser);
    const empToken = generateAccessToken(empAdminUser);

    const blockedOverview = await supertest(app)
      .get('/api/v1/recruitment/recruiter/overview')
      .set('Authorization', `Bearer ${empToken}`);
    assert.equal(blockedOverview.status, 403);
    assert.match(blockedOverview.body.message, /suspended/i);

    // Direct publishing while suspended is also rejected (403)
    const draftOpp = {
      _id: new mongoose.Types.ObjectId(),
      organizationId: orgId,
      status: 'DRAFT',
      title: 'Backend Engineer',
      toObject: function toObject() {
        return { ...this };
      }
    };
    stubMethod(JobOpportunity, 'findById', async () => draftOpp);
    stubMethod(PlatformSetting, 'findOne', () => chain({ recruitmentSettings: {} }));

    await assert.rejects(
      () =>
        opportunityService.transitionOpportunityStatus({
          recruitmentScope: {
            mode: 'RECRUITER_ORG_SCOPED',
            role: 'EMPLOYER_ADMIN',
            organizationId: orgId.toString()
          },
          opportunityId: draftOpp._id.toString(),
          targetStatus: 'PUBLISHED',
          actor: empAdminUser
        }),
      /suspended or inactive/i
    );
  });

  it('invites team members and accepts invitations without duplicating User accounts + enforces cross-org isolation', async () => {
    const orgAId = new mongoose.Types.ObjectId();
    const orgBId = new mongoose.Types.ObjectId();
    const adminAId = new mongoose.Types.ObjectId();
    const existingMemberId = new mongoose.Types.ObjectId();

    const orgA = {
      _id: orgAId,
      companyName: 'Alpha Systems',
      organizationType: 'EMPLOYER',
      verificationStatus: 'VERIFIED',
      organizationStatus: 'ACTIVE'
    };
    const adminA = {
      _id: adminAId,
      name: 'Alpha Admin',
      email: 'admin@alpha.io',
      platformRole: 'USER',
      status: 'ACTIVE',
      tokenVersion: 0
    };
    const existingUser = {
      _id: existingMemberId,
      name: 'Sonia Dev',
      email: 'sonia@alpha.io',
      platformRole: 'USER',
      status: 'ACTIVE',
      tokenVersion: 0
    };

    const invites = [];
    let membershipUpserts = 0;

    stubMethod(AuditLog, 'create', async (doc) => doc);
    stubMethod(RecruitmentActivity, 'create', async (doc) => doc);
    stubMethod(User, 'findByIdAndUpdate', async () => ({}));
    stubMethod(User, 'findOneAndUpdate', async () => ({}));
    stubMethod(RefreshSession, 'updateMany', async () => ({ modifiedCount: 1 }));
    stubMethod(RecruiterOrganization, 'findById', () => chain(orgA));
    stubMethod(EmployerInvitation, 'updateMany', async () => ({ modifiedCount: 0 }));
    stubMethod(EmployerInvitation, 'create', async (doc) => {
      const inv = {
        ...doc,
        _id: new mongoose.Types.ObjectId(),
        expiresAt: doc.expiresAt,
        save: async function save() {
          return this;
        },
        toJSON: function toJSON() {
          return { _id: this._id, email: this.email, role: this.role, status: this.status };
        }
      };
      invites.push(inv);
      return inv;
    });
    stubMethod(EmployerInvitation, 'findOne', async (filter) =>
      invites.find((i) => i.tokenHash === filter.tokenHash) || null
    );
    stubMethod(RecruiterMembership, 'findOneAndUpdate', async (query, update) => {
      membershipUpserts += 1;
      return {
        _id: new mongoose.Types.ObjectId(),
        organizationId: query.organizationId,
        userId: query.userId,
        role: update.$set.role,
        assignedPermissions: update.$set.assignedPermissions,
        status: 'ACTIVE',
        toObject: function toObject() {
          return { ...this };
        }
      };
    });

    const issued = await recruiterOrgService.inviteTeamMember({
      orgId: orgAId.toString(),
      actor: adminA,
      payload: {
        email: 'sonia@alpha.io',
        role: 'EMPLOYER_RECRUITER',
        assignedPermissions: [PERMISSIONS.RECRUITMENT_CREATE]
      }
    });
    assert.ok(issued.devInviteToken);
    assert.equal(issued.invitation.role, 'EMPLOYER_RECRUITER');

    // Mismatched email user cannot accept invite
    stubMethod(User, 'findById', async () => ({
      _id: new mongoose.Types.ObjectId(),
      name: 'Wrong User',
      email: 'intruder@evil.com',
      platformRole: 'USER',
      status: 'ACTIVE',
      tokenVersion: 0
    }));
    const intruderRes = await supertest(app)
      .post('/api/v1/recruitment/employer/invitations/accept')
      .set('Authorization', `Bearer ${generateAccessToken({ _id: new mongoose.Types.ObjectId(), platformRole: 'USER', tokenVersion: 0 })}`)
      .send({ token: issued.devInviteToken });
    assert.equal(intruderRes.status, 403);

    // Matching existing user accepts without creating duplicate User
    stubMethod(User, 'findById', async () => existingUser);
    const acceptRes = await supertest(app)
      .post('/api/v1/recruitment/employer/invitations/accept')
      .set('Authorization', `Bearer ${generateAccessToken(existingUser)}`)
      .send({ token: issued.devInviteToken });
    assert.equal(acceptRes.status, 200);
    assert.equal(membershipUpserts, 1);
    assert.equal(invites[0].status, 'ACCEPTED');

    // Cross-org isolation: Org A recruiter cannot access Org B opportunity
    const orgBOpp = {
      _id: new mongoose.Types.ObjectId(),
      organizationId: orgBId,
      title: 'Org B Secret Role'
    };
    stubMethod(JobOpportunity, 'findById', async () => orgBOpp);
    assert.throws(
      () =>
        opportunityService.assertOpportunityScopeAccess({
          opp: orgBOpp,
          recruitmentScope: {
            mode: 'RECRUITER_ORG_SCOPED',
            role: 'EMPLOYER_ADMIN',
            organizationId: orgAId.toString()
          },
          actor: adminA,
          requireManage: false
        }),
      /not found in your organization/i
    );
  });

  it('enforces EMPLOYER_VIEWER read-only restrictions and denies STUDENT/INDIVIDUAL_USER recruiter endpoints', async () => {
    const orgId = new mongoose.Types.ObjectId();
    const viewerId = new mongoose.Types.ObjectId();
    const studentId = new mongoose.Types.ObjectId();

    const activeOrg = {
      _id: orgId,
      companyName: 'Viewer Test Corp',
      organizationType: 'EMPLOYER',
      verificationStatus: 'VERIFIED',
      organizationStatus: 'ACTIVE'
    };
    const viewerUser = {
      _id: viewerId,
      name: 'Org Viewer',
      email: 'viewer@corp.io',
      platformRole: 'USER',
      status: 'ACTIVE',
      tokenVersion: 0
    };

    stubMethod(RecruiterOrganization, 'findById', () => chain(activeOrg));
    stubMethod(RecruiterMembership, 'find', () =>
      chain([{ organizationId: orgId, userId: viewerId, role: 'EMPLOYER_VIEWER', status: 'ACTIVE' }])
    );
    stubMethod(InstitutionMembership, 'find', () => chain([]));
    stubMethod(JobOpportunity, 'find', () => chain([]));
    stubMethod(JobOpportunity, 'countDocuments', async () => 0);

    // EMPLOYER_VIEWER can GET recruiter overview/opportunities
    stubMethod(User, 'findById', async () => viewerUser);
    const viewerToken = generateAccessToken(viewerUser);
    const viewerGet = await supertest(app)
      .get('/api/v1/recruitment/recruiter/opportunities')
      .set('Authorization', `Bearer ${viewerToken}`);
    assert.equal(viewerGet.status, 200);

    // EMPLOYER_VIEWER is strictly blocked from creating opportunities (403)
    const viewerPost = await supertest(app)
      .post('/api/v1/recruitment/recruiter/opportunities')
      .set('Authorization', `Bearer ${viewerToken}`)
      .send({ title: 'Should Fail', description: 'Blocked for viewer' });
    assert.equal(viewerPost.status, 403);

    // STUDENT & INDIVIDUAL_USER denied recruiter endpoints (403)
    stubMethod(RecruiterMembership, 'find', () => chain([]));
    stubMethod(User, 'findById', async () => ({
      _id: studentId,
      name: 'Student',
      email: 'student@uni.edu',
      platformRole: 'STUDENT',
      status: 'ACTIVE',
      tokenVersion: 0
    }));
    const studentDenied = await supertest(app)
      .get('/api/v1/recruitment/recruiter/overview')
      .set('Authorization', `Bearer ${generateAccessToken({ _id: studentId, platformRole: 'STUDENT', tokenVersion: 0 })}`);
    assert.equal(studentDenied.status, 403);

    stubMethod(User, 'findById', async () => ({
      _id: studentId,
      name: 'Ind User',
      email: 'ind@dev.io',
      platformRole: 'INDIVIDUAL_USER',
      status: 'ACTIVE',
      tokenVersion: 0
    }));
    const indDenied = await supertest(app)
      .get('/api/v1/recruitment/recruiter/overview')
      .set('Authorization', `Bearer ${generateAccessToken({ _id: studentId, platformRole: 'INDIVIDUAL_USER', tokenVersion: 0 })}`);
    assert.equal(indDenied.status, 403);
  });

  it('enforces SELECTED_INSTITUTIONS and INVITATION_ONLY eligibility and strips privateNotes from student listMyApplications', async () => {
    const instA = new mongoose.Types.ObjectId();
    const instB = new mongoose.Types.ObjectId();
    const invitedOppId = new mongoose.Types.ObjectId();
    const selectedInstOppId = new mongoose.Types.ObjectId();
    const studentId = new mongoose.Types.ObjectId();

    const selectedInstOpp = {
      _id: selectedInstOppId,
      status: 'PUBLISHED',
      audienceScope: 'SELECTED_INSTITUTIONS',
      eligibleOrganizations: [instA],
      eligibleGraduationYears: [2026],
      minCgpa: 7.5
    };
    const inviteOnlyOpp = {
      _id: invitedOppId,
      status: 'PUBLISHED',
      audienceScope: 'INVITATION_ONLY',
      eligibleOrganizations: []
    };

    const instACandidate = {
      activeInstitutionIds: [instA.toString()],
      graduationYear: 2026,
      cgpa: 8.2,
      departments: ['Computer Science'],
      invitedOpportunityIds: [invitedOppId.toString()]
    };
    const instBCandidate = {
      activeInstitutionIds: [instB.toString()],
      graduationYear: 2026,
      cgpa: 8.5,
      departments: ['Computer Science'],
      invitedOpportunityIds: []
    };

    assert.equal(opportunityService.evaluateCandidateEligibility(selectedInstOpp, instACandidate).eligible, true);
    assert.equal(opportunityService.evaluateCandidateEligibility(selectedInstOpp, instBCandidate).eligible, false);
    assert.equal(opportunityService.evaluateCandidateEligibility(inviteOnlyOpp, instACandidate).eligible, true);
    assert.equal(opportunityService.evaluateCandidateEligibility(inviteOnlyOpp, instBCandidate).eligible, false);

    // Check /opportunities/:id/eligibility HTTP endpoint
    stubMethod(User, 'findById', async () => ({
      _id: studentId,
      name: 'Student A',
      email: 'a@uni.edu',
      platformRole: 'STUDENT',
      status: 'ACTIVE',
      tokenVersion: 0
    }));
    stubMethod(JobOpportunity, 'findById', () => chain(inviteOnlyOpp));
    stubMethod(InstitutionMembership, 'find', () => chain([{ institutionId: instB, role: 'STUDENT' }]));
    stubMethod(ProfessionalProfile, 'findOne', () => chain({ graduationYear: 2026, education: [] }));
    stubMethod(CandidateInvitation, 'find', () => chain([{ opportunityId: invitedOppId }]));

    const eligRes = await supertest(app)
      .get(`/api/v1/recruitment/opportunities/${invitedOppId.toString()}/eligibility`)
      .set('Authorization', `Bearer ${generateAccessToken({ _id: studentId, platformRole: 'STUDENT', tokenVersion: 0 })}`);
    assert.equal(eligRes.status, 200);
    assert.equal(eligRes.body.data.eligible, true);

    // privateNotes must be strictly stripped from student listMyApplications
    stubMethod(JobApplication, 'find', () =>
      chain([
        {
          _id: new mongoose.Types.ObjectId(),
          status: 'ASSESSMENT',
          coverNote: 'My portfolio',
          statusHistory: [{ status: 'ASSESSMENT', note: 'Moved to OA', changedAt: new Date() }],
          privateNotes: [{ note: 'Internal salary cap discussion', authorId: new mongoose.Types.ObjectId() }],
          createdAt: new Date(),
          updatedAt: new Date(),
          opportunityId: { _id: selectedInstOppId, title: 'SDE Intern' },
          organizationId: { _id: new mongoose.Types.ObjectId(), companyName: 'Nimbus Cloud Corp' }
        }
      ])
    );
    stubMethod(JobApplication, 'countDocuments', async () => 1);

    const myApps = await applicationService.listMyApplications(studentId);
    assert.equal(myApps.applications.length, 1);
    assert.equal('privateNotes' in myApps.applications[0], false);
    assert.equal(JSON.stringify(myApps).includes('Internal salary cap discussion'), false);

    // PLACEMENT_HEAD allowed UNPUBLISH permission & Notification model import clean
    assert.ok(Notification);
    assert.ok(RecruitmentPipeline);
  });
});
