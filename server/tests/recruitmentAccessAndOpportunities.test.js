const { describe, it, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const supertest = require('supertest');
const mongoose = require('mongoose');

process.env.JWT_ACCESS_SECRET = 'test-jwt-secret-min-32-chars-for-testing';
process.env.NODE_ENV = 'test';

const app = require('../src/app');
const User = require('../src/modules/identity/models/User');
const Institution = require('../src/modules/identity/models/Institution');
const InstitutionMembership = require('../src/modules/identity/models/InstitutionMembership');
const ProfessionalProfile = require('../src/modules/integrations/models/ProfessionalProfile');
const RecruiterOrganization = require('../src/modules/recruitment/models/RecruiterOrganization');
const RecruiterMembership = require('../src/modules/recruitment/models/RecruiterMembership');
const JobOpportunity = require('../src/modules/recruitment/models/JobOpportunity');
const JobApplication = require('../src/modules/recruitment/models/JobApplication');
const CandidateInvitation = require('../src/modules/recruitment/models/CandidateInvitation');
const RecruitmentActivity = require('../src/modules/recruitment/models/RecruitmentActivity');
const PlatformSetting = require('../src/modules/rbac/models/PlatformSetting');
const AuditLog = require('../src/modules/rbac/models/AuditLog');
const opportunityService = require('../src/modules/recruitment/services/opportunityService');
const applicationService = require('../src/modules/recruitment/services/applicationService');
const { INSTITUTION_ROLES } = require('../src/modules/rbac/roles');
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

describe('Recruitment Access, PLACEMENT_HEAD Scope & Opportunity Management Suite', () => {
  afterEach(() => {
    while (restorers.length > 0) {
      restorers.pop()();
    }
  });

  it('registers PLACEMENT_HEAD canonically and denies recruitment.* defaults to ADMIN/TEACHER/STUDENT/INDIVIDUAL', () => {
    assert.equal(INSTITUTION_ROLES.PLACEMENT_HEAD, 'PLACEMENT_HEAD');
    assert.ok(ROLE_PERMISSIONS.PLACEMENT_HEAD.includes(PERMISSIONS.RECRUITMENT_ACCESS));
    assert.ok(ROLE_PERMISSIONS.PLACEMENT_HEAD.includes(PERMISSIONS.RECRUITMENT_CREATE));
    assert.equal(ROLE_PERMISSIONS.PLACEMENT_HEAD.includes(PERMISSIONS.RECRUITMENT_MANAGE_ALL), false);

    assert.ok(ROLE_PERMISSIONS.PLATFORM_SUPER_ADMIN.includes(PERMISSIONS.RECRUITMENT_MANAGE_ALL));
    assert.equal(ROLE_PERMISSIONS.PLATFORM_ADMIN.includes(PERMISSIONS.RECRUITMENT_ACCESS), false);
    assert.equal(ROLE_PERMISSIONS.INSTITUTION_ADMIN.includes(PERMISSIONS.RECRUITMENT_ACCESS), false);
    assert.equal(ROLE_PERMISSIONS.PLATFORM_SUPPORT.includes(PERMISSIONS.RECRUITMENT_ACCESS), false);
    assert.equal(ROLE_PERMISSIONS.INSTITUTION_TEACHER.includes(PERMISSIONS.RECRUITMENT_ACCESS), false);
    assert.equal(ROLE_PERMISSIONS.INSTITUTION_MODERATOR.includes(PERMISSIONS.RECRUITMENT_ACCESS), false);
    assert.equal(ROLE_PERMISSIONS.STUDENT.includes(PERMISSIONS.RECRUITMENT_ACCESS), false);
    assert.equal(ROLE_PERMISSIONS.INDIVIDUAL_USER.includes(PERMISSIONS.RECRUITMENT_ACCESS), false);

    // RECRUITER does not receive recruitment.create or manage_all automatically
    assert.ok(ROLE_PERMISSIONS.RECRUITER.includes(PERMISSIONS.RECRUITMENT_ACCESS));
    assert.equal(ROLE_PERMISSIONS.RECRUITER.includes(PERMISSIONS.RECRUITMENT_CREATE), false);
    assert.equal(ROLE_PERMISSIONS.RECRUITER.includes(PERMISSIONS.RECRUITMENT_MANAGE_ALL), false);
  });

  it('grants PLATFORM_SUPER_ADMIN global recruitment access & enforces permission-gated PLATFORM_ADMIN access', async () => {
    const superId = new mongoose.Types.ObjectId();
    const superUser = {
      _id: superId,
      name: 'Super Admin',
      email: 'super@spaceone.dev',
      platformRole: 'PLATFORM_SUPER_ADMIN',
      status: 'ACTIVE',
      tokenVersion: 0
    };
    const adminNoPerm = {
      _id: new mongoose.Types.ObjectId(),
      name: 'Admin',
      email: 'admin@spaceone.dev',
      platformRole: 'PLATFORM_ADMIN',
      status: 'ACTIVE',
      tokenVersion: 0,
      grantedPermissions: [],
      revokedPermissions: []
    };
    const adminWithCreate = {
      ...adminNoPerm,
      grantedPermissions: [
        PERMISSIONS.RECRUITMENT_ACCESS,
        PERMISSIONS.RECRUITMENT_VIEW,
        PERMISSIONS.RECRUITMENT_CREATE
      ]
    };

    stubMethod(JobOpportunity, 'find', () => chain([]));
    stubMethod(JobOpportunity, 'countDocuments', async () => 0);
    stubMethod(JobOpportunity, 'create', async (doc) => ({
      ...doc,
      _id: new mongoose.Types.ObjectId(),
      toObject: () => ({ ...doc })
    }));
    stubMethod(RecruitmentActivity, 'create', async (doc) => doc);
    stubMethod(AuditLog, 'create', async (doc) => doc);

    // Super Admin succeeds
    stubMethod(User, 'findById', async () => superUser);
    const superToken = generateAccessToken(superUser);
    const superOv = await supertest(app)
      .get('/api/v1/recruitment/recruiter/overview')
      .set('Authorization', `Bearer ${superToken}`);
    assert.equal(superOv.status, 200);
    assert.equal(superOv.body.data.scope.mode, 'PLATFORM_ALL');

    // PLATFORM_ADMIN without explicit recruitment permissions gets 403
    stubMethod(User, 'findById', async () => adminNoPerm);
    const adminToken = generateAccessToken(adminNoPerm);
    const adminDenied = await supertest(app)
      .get('/api/v1/recruitment/recruiter/overview')
      .set('Authorization', `Bearer ${adminToken}`);
    assert.equal(adminDenied.status, 403);

    // PLATFORM_ADMIN with explicit create/access succeeds on create but is denied publish (403)
    stubMethod(User, 'findById', async () => adminWithCreate);
    const adminAllowedCreate = await supertest(app)
      .post('/api/v1/recruitment/recruiter/opportunities')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        title: 'Backend Engineer',
        companyName: 'SpaceOne Labs',
        description: 'Build scalable distributed systems.'
      });
    assert.equal(adminAllowedCreate.status, 201);

    const adminDeniedPublish = await supertest(app)
      .post(`/api/v1/recruitment/recruiter/opportunities/${new mongoose.Types.ObjectId()}/publish`)
      .set('Authorization', `Bearer ${adminToken}`);
    assert.equal(adminDeniedPublish.status, 403);
  });

  it('restricts PLACEMENT_HEAD to assigned institutions and blocks cross-tenant and platform admin access', async () => {
    const phId = new mongoose.Types.ObjectId();
    const instA = new mongoose.Types.ObjectId();
    const instB = new mongoose.Types.ObjectId();

    const phUser = {
      _id: phId,
      name: 'Placement Head A',
      email: 'tpo@inst-a.edu',
      platformRole: 'USER',
      status: 'ACTIVE',
      tokenVersion: 0,
      grantedPermissions: [],
      revokedPermissions: []
    };

    stubMethod(User, 'findById', async () => phUser);
    stubMethod(InstitutionMembership, 'find', () =>
      chain([{ _id: new mongoose.Types.ObjectId(), userId: phId, institutionId: instA, role: 'PLACEMENT_HEAD', status: 'ACTIVE' }])
    );
    stubMethod(Institution, 'findById', () => chain({ _id: instA, name: 'Inst A' }));
    stubMethod(RecruiterMembership, 'find', () => chain([]));
    stubMethod(JobOpportunity, 'find', () => chain([]));
    stubMethod(JobOpportunity, 'countDocuments', async () => 0);
    stubMethod(JobOpportunity, 'create', async (doc) => ({
      ...doc,
      _id: new mongoose.Types.ObjectId(),
      toObject: () => ({ ...doc })
    }));
    stubMethod(RecruitmentActivity, 'create', async (doc) => doc);
    stubMethod(AuditLog, 'create', async (doc) => doc);

    const phToken = generateAccessToken(phUser);

    // Allowed within own institution
    const ownCreate = await supertest(app)
      .post('/api/v1/recruitment/recruiter/opportunities')
      .set('Authorization', `Bearer ${phToken}`)
      .set('x-institution-id', String(instA))
      .send({
        title: 'Campus SDE Intern',
        description: 'Campus internship drive for CS students.'
      });
    assert.equal(ownCreate.status, 201);
    assert.equal(ownCreate.body.data.opportunity.audienceScope, 'INSTITUTION_ONLY');
    assert.equal(String(ownCreate.body.data.opportunity.ownerInstitutionId), String(instA));

    // Blocked when trying to access Inst B via header (institution isolation)
    const crossTenantHeader = await supertest(app)
      .get('/api/v1/recruitment/recruiter/overview')
      .set('Authorization', `Bearer ${phToken}`)
      .set('x-institution-id', String(instB));
    assert.equal(crossTenantHeader.status, 403);

    // Blocked when targeting Inst B in eligibleOrganizations
    const crossTenantBody = await supertest(app)
      .post('/api/v1/recruitment/recruiter/opportunities')
      .set('Authorization', `Bearer ${phToken}`)
      .send({
        title: 'Cross Campus Drive',
        description: 'Should fail cross-tenant eligibility targeting.',
        eligibleOrganizations: [String(instB)]
      });
    assert.equal(crossTenantBody.status, 403);

    // Placement Head must NOT gain platform-wide data access
    const adminData = await supertest(app)
      .get('/api/v1/admin/data/summary')
      .set('Authorization', `Bearer ${phToken}`);
    assert.equal(adminData.status, 403);
  });

  it('enforces RECRUITER permissions (no create without recruitment.create) and blocks individual/student/teacher/moderator/support', async () => {
    const orgId = new mongoose.Types.ObjectId();
    const recUserId = new mongoose.Types.ObjectId();

    const makeActor = (role, instRole = null) => ({
      _id: new mongoose.Types.ObjectId(),
      name: role,
      email: `${role.toLowerCase()}@spaceone.dev`,
      platformRole: role,
      status: 'ACTIVE',
      tokenVersion: 0,
      grantedPermissions: [],
      revokedPermissions: [],
      _instRole: instRole
    });

    const org = { _id: orgId, companyName: 'Verified Tech', verificationStatus: 'VERIFIED' };
    stubMethod(RecruiterOrganization, 'findById', () => chain(org));

    for (const [label, platformRole, instRole] of [
      ['INDIVIDUAL_USER', 'USER', null],
      ['STUDENT', 'USER', 'STUDENT'],
      ['INSTITUTION_TEACHER', 'USER', 'INSTITUTION_TEACHER'],
      ['INSTITUTION_MODERATOR', 'USER', 'INSTITUTION_MODERATOR'],
      ['INSTITUTION_ADMIN_NO_GRANT', 'USER', 'INSTITUTION_ADMIN'],
      ['PLATFORM_SUPPORT', 'PLATFORM_SUPPORT', null]
    ]) {
      const actor = makeActor(platformRole, instRole);
      stubMethod(User, 'findById', async () => actor);
      stubMethod(InstitutionMembership, 'find', () =>
        chain(instRole ? [{ userId: actor._id, institutionId: new mongoose.Types.ObjectId(), role: instRole, status: 'ACTIVE' }] : [])
      );
      stubMethod(RecruiterMembership, 'find', () => chain([]));

      const tok = generateAccessToken(actor);
      const ovRes = await supertest(app)
        .get('/api/v1/recruitment/recruiter/overview')
        .set('Authorization', `Bearer ${tok}`);
      assert.equal(ovRes.status, 403, `Expected 403 on recruiter overview for ${label}`);

      const createOrgRes = await supertest(app)
        .post('/api/v1/recruitment/recruiter/organizations')
        .set('Authorization', `Bearer ${tok}`)
        .send({ companyName: 'Unauthorized Co' });
      assert.equal(createOrgRes.status, 403, `Expected 403 on onboarding for ${label}`);
    }

    // RECRUITER without recruitment.create cannot create opportunity
    const recBasic = {
      _id: recUserId,
      name: 'Basic Recruiter',
      email: 'rec@verified.com',
      platformRole: 'USER',
      status: 'ACTIVE',
      tokenVersion: 0,
      grantedPermissions: [],
      revokedPermissions: []
    };
    stubMethod(User, 'findById', async () => recBasic);
    stubMethod(InstitutionMembership, 'find', () => chain([]));
    stubMethod(RecruiterMembership, 'find', () =>
      chain([{ _id: new mongoose.Types.ObjectId(), userId: recUserId, organizationId: orgId, role: 'RECRUITER', status: 'ACTIVE', assignedPermissions: [] }])
    );

    const recToken = generateAccessToken(recBasic);
    const deniedCreate = await supertest(app)
      .post('/api/v1/recruitment/recruiter/opportunities')
      .set('Authorization', `Bearer ${recToken}`)
      .send({ title: 'Should Be Forbidden', description: 'Missing recruitment.create' });
    assert.equal(deniedCreate.status, 403);

    // RECRUITER with recruitment.create succeeds, and is blocked from /api/v1/admin/*
    stubMethod(RecruiterMembership, 'find', () =>
      chain([
        {
          _id: new mongoose.Types.ObjectId(),
          userId: recUserId,
          organizationId: orgId,
          role: 'RECRUITER',
          status: 'ACTIVE',
          assignedPermissions: [PERMISSIONS.RECRUITMENT_ACCESS, PERMISSIONS.RECRUITMENT_CREATE]
        }
      ])
    );
    stubMethod(JobOpportunity, 'create', async (doc) => ({
      ...doc,
      _id: new mongoose.Types.ObjectId(),
      toObject: () => ({ ...doc })
    }));
    stubMethod(RecruitmentActivity, 'create', async (doc) => doc);
    stubMethod(AuditLog, 'create', async (doc) => doc);

    const allowedCreate = await supertest(app)
      .post('/api/v1/recruitment/recruiter/opportunities')
      .set('Authorization', `Bearer ${recToken}`)
      .send({ title: 'Frontend Engineer', description: 'React role' });
    assert.equal(allowedCreate.status, 201);

    const recAdminDenied = await supertest(app)
      .get('/api/v1/admin/dashboard/overview')
      .set('Authorization', `Bearer ${recToken}`);
    assert.equal(recAdminDenied.status, 403);
  });

  it('validates opportunity dates, CGPA, lifecycle (publish/unpublish/close/expired) and eligibility privacy', async () => {
    assert.throws(
      () =>
        opportunityService.validateOpportunityDatesAndEligibility({
          applicationOpenDate: new Date('2027-05-10'),
          applicationDeadline: new Date('2027-05-01')
        }),
      (err) => err.statusCode === 400
    );

    assert.throws(
      () => opportunityService.validateOpportunityDatesAndEligibility({ minCgpa: 12 }),
      (err) => err.statusCode === 400
    );

    // Expired detection via withComputedStatus
    const pastOpp = opportunityService.withComputedStatus({
      status: 'PUBLISHED',
      applicationDeadline: new Date('2020-01-01')
    });
    assert.equal(pastOpp.status, 'EXPIRED');

    // Publish fails if deadline already passed; unpublish transitions PUBLISHED -> DRAFT cleanly
    const oppId = new mongoose.Types.ObjectId();
    const superActor = { _id: new mongoose.Types.ObjectId(), name: 'Super', platformRole: 'PLATFORM_SUPER_ADMIN' };
    const expiredDraft = {
      _id: oppId,
      title: 'Past Role',
      status: 'DRAFT',
      applicationDeadline: new Date('2020-01-01'),
      save: async function save() {
        return this;
      },
      toObject: function toObject() {
        return { ...this };
      }
    };
    stubMethod(JobOpportunity, 'findById', async () => expiredDraft);
    stubMethod(PlatformSetting, 'findOne', () =>
      chain({ recruitmentSettings: { requireOpportunityApproval: false } })
    );

    await assert.rejects(
      () =>
        opportunityService.transitionOpportunityStatus({
          recruitmentScope: { mode: 'PLATFORM_ALL', permissions: [] },
          opportunityId: oppId,
          targetStatus: 'PUBLISHED',
          actor: superActor
        }),
      (err) => err.statusCode === 400
    );

    const liveOpp = {
      _id: oppId,
      title: 'Live Role',
      status: 'PUBLISHED',
      applicationDeadline: new Date('2030-01-01'),
      save: async function save() {
        return this;
      },
      toObject: function toObject() {
        return { ...this };
      }
    };
    stubMethod(JobOpportunity, 'findById', async () => liveOpp);
    stubMethod(RecruitmentActivity, 'create', async (doc) => doc);
    stubMethod(AuditLog, 'create', async (doc) => doc);

    const unpublished = await opportunityService.transitionOpportunityStatus({
      recruitmentScope: { mode: 'PLATFORM_ALL', permissions: [] },
      opportunityId: oppId,
      targetStatus: 'DRAFT',
      actor: superActor
    });
    assert.equal(unpublished.status, 'DRAFT');

    // Candidate eligibility isolation: campus opportunity excludes INDIVIDUAL_USER and other institutions
    const instA = new mongoose.Types.ObjectId().toString();
    const instB = new mongoose.Types.ObjectId().toString();
    const campusOpp = {
      _id: oppId,
      title: 'Inst A Placement',
      status: 'PUBLISHED',
      audienceScope: 'INSTITUTION_ONLY',
      eligibleOrganizations: [instA],
      minCgpa: 7.5,
      eligibleGraduationYears: [2027],
      applicationOpenDate: new Date('2025-01-01'),
      applicationDeadline: new Date('2030-01-01')
    };

    assert.equal(
      opportunityService.evaluateCandidateEligibility(campusOpp, {
        activeInstitutionIds: [],
        cgpa: 9.0,
        graduationYear: 2027
      }).eligible,
      false
    );
    assert.equal(
      opportunityService.evaluateCandidateEligibility(campusOpp, {
        activeInstitutionIds: [instB],
        cgpa: 9.0,
        graduationYear: 2027
      }).eligible,
      false
    );
    assert.equal(
      opportunityService.evaluateCandidateEligibility(campusOpp, {
        activeInstitutionIds: [instA],
        cgpa: 6.8,
        graduationYear: 2027
      }).eligible,
      false
    );
    assert.equal(
      opportunityService.evaluateCandidateEligibility(campusOpp, {
        activeInstitutionIds: [instA],
        cgpa: 8.2,
        graduationYear: 2027
      }).eligible,
      true
    );

    // Application attempt by ineligible candidate rejects with 403
    stubMethod(JobOpportunity, 'findById', () => chain(campusOpp));
    stubMethod(InstitutionMembership, 'find', () => chain([]));
    stubMethod(ProfessionalProfile, 'findOne', () => chain({ graduationYear: 2027, education: [] }));
    stubMethod(CandidateInvitation, 'find', () => chain([]));

    await assert.rejects(
      () =>
        applicationService.applyToOpportunity({
          opportunityId: oppId,
          candidate: { _id: new mongoose.Types.ObjectId(), name: 'Individual User' }
        }),
      (err) => err.statusCode === 403
    );

    // Cross-tenant applicant viewing prevented for Placement Head of Inst B
    stubMethod(JobOpportunity, 'find', () => chain([]));
    await assert.rejects(
      () =>
        applicationService.listOrganizationApplications({
          recruitmentScope: {
            mode: 'INSTITUTION_SCOPED',
            role: 'PLACEMENT_HEAD',
            authorizedInstitutionIds: [instB],
            permissions: ROLE_PERMISSIONS.PLACEMENT_HEAD
          },
          query: { opportunityId: oppId.toString() }
        }),
      (err) => err.statusCode === 403
    );
  });
});
