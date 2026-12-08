const { describe, it, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const supertest = require('supertest');
const mongoose = require('mongoose');

process.env.JWT_ACCESS_SECRET = 'test-jwt-secret-min-32-chars-for-testing';
process.env.NODE_ENV = 'test';

const app = require('../src/app');
const User = require('../src/modules/identity/models/User');
const InstitutionMembership = require('../src/modules/identity/models/InstitutionMembership');
const ProfessionalProfile = require('../src/modules/integrations/models/ProfessionalProfile');
const RecruiterOrganization = require('../src/modules/recruitment/models/RecruiterOrganization');
const RecruiterMembership = require('../src/modules/recruitment/models/RecruiterMembership');
const JobOpportunity = require('../src/modules/recruitment/models/JobOpportunity');
const JobApplication = require('../src/modules/recruitment/models/JobApplication');
const SavedOpportunity = require('../src/modules/recruitment/models/SavedOpportunity');
const CandidateInvitation = require('../src/modules/recruitment/models/CandidateInvitation');
const CandidateVisibility = require('../src/modules/recruitment/models/CandidateVisibility');
const CandidateShortlist = require('../src/modules/recruitment/models/CandidateShortlist');
const CandidateContactRequest = require('../src/modules/recruitment/models/CandidateContactRequest');
const RecruitmentActivity = require('../src/modules/recruitment/models/RecruitmentActivity');
const RecruitmentPipeline = require('../src/modules/recruitment/models/RecruitmentPipeline');
const AuditLog = require('../src/modules/rbac/models/AuditLog');
const Notification = require('../src/modules/notifications/models/Notification');
const CodingSubmission = require('../src/modules/coding/models/Submission');
const ExternalCodingPlatform = require('../src/modules/identity/models/ExternalCodingPlatform');
const CodingProfileConnection = require('../src/modules/integrations/models/CodingProfileConnection');
const CodingProfileSnapshot = require('../src/modules/integrations/models/CodingProfileSnapshot');
const SkillAnalysis = require('../src/modules/integrations/models/SkillAnalysis');
const Enrollment = require('../src/modules/learning/models/Enrollment');

const applicationService = require('../src/modules/recruitment/services/applicationService');
const candidateDiscoveryService = require('../src/modules/recruitment/services/candidateDiscoveryService');
const { PERMISSIONS } = require('../src/modules/rbac/permissions');
const { generateAccessToken } = require('../src/utils/tokenUtils');

const restorers = [];
const cleanupDirs = [];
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
    session: () => obj,
    distinct: async () => (Array.isArray(value) ? value : []),
    lean: async () => value,
    then: (resolve, reject) => Promise.resolve(value).then(resolve, reject)
  };
  return obj;
};

describe('Public Career Opportunities Access for All Users Suite', () => {
  afterEach(async () => {
    while (restorers.length > 0) {
      restorers.pop()();
    }
    while (cleanupDirs.length > 0) {
      await fs.promises.rm(cleanupDirs.pop(), { recursive: true, force: true }).catch(() => {});
    }
  });

  const setupCommonCandidateStatsStubs = () => {
    stubMethod(CodingSubmission, 'aggregate', async () => []);
    stubMethod(ExternalCodingPlatform, 'find', () => chain([]));
    stubMethod(CodingProfileConnection, 'find', () => chain([]));
    stubMethod(CodingProfileSnapshot, 'find', () => chain([]));
    stubMethod(SkillAnalysis, 'find', () => chain([]));
    stubMethod(Enrollment, 'find', () => chain([]));
    stubMethod(CandidateVisibility, 'findOne', () => chain(null));
    stubMethod(SavedOpportunity, 'exists', async () => false);
    stubMethod(Notification, 'bulkWrite', async () => ({ insertedCount: 0 }));
    stubMethod(RecruitmentActivity, 'create', async (doc) => doc);
    stubMethod(RecruitmentPipeline, 'findOne', () => chain(null));
    stubMethod(RecruitmentPipeline, 'create', async (doc) => doc);
    stubMethod(AuditLog, 'create', async (doc) => doc);
  };

  it('allows INDIVIDUAL_USER (zero institution memberships) and STUDENT to view and apply for PUBLIC opportunities', async () => {
    const orgId = new mongoose.Types.ObjectId();
    const publicOppId = new mongoose.Types.ObjectId();
    const indUserId = new mongoose.Types.ObjectId();
    const studentUserId = new mongoose.Types.ObjectId();
    const instA = new mongoose.Types.ObjectId();

    const verifiedOrg = {
      _id: orgId,
      companyName: 'CloudWorks Systems',
      slug: 'cloudworks-systems',
      logoUrl: 'https://cloudworks.dev/logo.png',
      industry: 'Cloud Software',
      headquarters: 'Bengaluru',
      verificationStatus: 'VERIFIED',
      organizationStatus: 'ACTIVE'
    };

    const publicOpp = {
      _id: publicOppId,
      organizationId: verifiedOrg,
      companyName: 'CloudWorks Systems',
      companyLogo: 'https://cloudworks.dev/logo.png',
      industry: 'Cloud Software',
      title: 'Full Stack Developer',
      description: 'Build scalable MERN cloud applications.',
      opportunityType: 'FULL_TIME',
      workMode: 'REMOTE',
      visibility: 'PUBLIC',
      audienceScope: 'PUBLIC',
      allowedAccountTypes: ['INDIVIDUAL_USER', 'STUDENT'],
      requiredSkills: ['JavaScript', 'React', 'Node.js'],
      status: 'PUBLISHED',
      applicationOpenDate: new Date('2025-01-01'),
      applicationDeadline: new Date('2030-01-01')
    };

    const indUser = {
      _id: indUserId,
      name: 'Arjun Mehta',
      email: 'arjun.personal@gmail.com',
      platformRole: 'INDIVIDUAL_USER',
      status: 'ACTIVE',
      tokenVersion: 0,
      careerProfile: { headline: 'Backend Engineer', skills: ['Node.js'] }
    };

    const studentUser = {
      _id: studentUserId,
      name: 'Riya Sharma',
      email: 'riya@campus.edu',
      platformRole: 'STUDENT',
      status: 'ACTIVE',
      tokenVersion: 0,
      careerProfile: { headline: 'CS Senior', skills: ['React'] }
    };

    setupCommonCandidateStatsStubs();
    stubMethod(RecruiterOrganization, 'find', () => chain([orgId]));
    stubMethod(RecruiterOrganization, 'findById', () => chain(verifiedOrg));
    stubMethod(RecruiterMembership, 'find', () => chain([]));
    stubMethod(JobOpportunity, 'find', () => chain([publicOpp]));
    stubMethod(JobOpportunity, 'findOne', () => chain(publicOpp));
    stubMethod(JobOpportunity, 'findById', () => chain({ ...publicOpp, organizationId: orgId }));
    stubMethod(SavedOpportunity, 'find', () => chain([]));
    stubMethod(SavedOpportunity, 'exists', async () => false);
    stubMethod(ProfessionalProfile, 'findOne', () => chain(null));
    stubMethod(CandidateInvitation, 'find', () => chain([]));

    const createdApps = [];
    stubMethod(JobApplication, 'find', () => chain([]));
    stubMethod(JobApplication, 'findOne', (q) => {
      const hit = createdApps.find(
        (a) =>
          String(a.opportunityId) === String(q.opportunityId) &&
          String(a.candidateId) === String(q.candidateId)
      );
      return chain(hit || null);
    });
    stubMethod(JobApplication, 'create', async (docs) => {
      const arr = Array.isArray(docs) ? docs : [docs];
      return arr.map((d) => {
        const doc = {
          ...d,
          _id: new mongoose.Types.ObjectId(),
          toObject: function toObject() {
            return { ...this };
          }
        };
        createdApps.push(doc);
        return doc;
      });
    });

    // 1. INDIVIDUAL_USER with ZERO institution memberships views PUBLIC list & details and applies
    stubMethod(InstitutionMembership, 'find', () => chain([]));
    stubMethod(User, 'findById', () => chain(indUser));
    const indToken = generateAccessToken(indUser);

    const indListRes = await supertest(app)
      .get('/api/v1/recruitment/opportunities')
      .set('Authorization', `Bearer ${indToken}`);
    assert.equal(indListRes.status, 200);
    assert.equal(indListRes.body.data.opportunities.length, 1);
    assert.equal(indListRes.body.data.opportunities[0].visibility, 'PUBLIC');
    assert.equal(indListRes.body.data.opportunities[0].eligibility.eligible, true);

    const indDetailRes = await supertest(app)
      .get(`/api/v1/recruitment/opportunities/${publicOppId}`)
      .set('Authorization', `Bearer ${indToken}`);
    assert.equal(indDetailRes.status, 200);
    assert.equal(indDetailRes.body.data.opportunity.organization.companyName, 'CloudWorks Systems');

    const indApplyRes = await supertest(app)
      .post(`/api/v1/recruitment/opportunities/${publicOppId}/apply`)
      .set('Authorization', `Bearer ${indToken}`)
      .send({
        coverNote: 'Built 4 production Node services',
        resume: { source: 'LINK', url: 'https://portfolio.me/arjun-resume.pdf', fileName: 'arjun-resume.pdf' },
        applicantQualifications: { highestQualification: 'B.Tech CSE', experienceYears: 2 }
      });
    assert.equal(indApplyRes.status, 201);
    assert.equal(indApplyRes.body.data.application.status, 'APPLIED');
    assert.equal(indApplyRes.body.data.application.resume.source, 'LINK');

    // 2. Duplicate application from same INDIVIDUAL_USER returns 409
    const dupApplyRes = await supertest(app)
      .post(`/api/v1/recruitment/opportunities/${publicOppId}/apply`)
      .set('Authorization', `Bearer ${indToken}`)
      .send({ coverNote: 'Second try' });
    assert.equal(dupApplyRes.status, 409);

    // 3. STUDENT views and applies to same PUBLIC opportunity
    stubMethod(InstitutionMembership, 'find', () =>
      chain([
        {
          userId: studentUserId,
          institutionId: { _id: instA, name: 'Campus Inst A', slug: 'inst-a' },
          role: 'STUDENT',
          status: 'ACTIVE'
        }
      ])
    );
    stubMethod(User, 'findById', () => chain(studentUser));
    const studentToken = generateAccessToken(studentUser);

    const studentListRes = await supertest(app)
      .get('/api/v1/recruitment/opportunities')
      .set('Authorization', `Bearer ${studentToken}`);
    assert.equal(studentListRes.status, 200);
    assert.equal(studentListRes.body.data.opportunities.length, 1);

    const studentApplyRes = await supertest(app)
      .post(`/api/v1/recruitment/opportunities/${publicOppId}/apply`)
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ coverNote: 'Final year CS student' });
    assert.equal(studentApplyRes.status, 201);
    assert.equal(studentApplyRes.body.data.application.status, 'APPLIED');
  });

  it('enforces SELECTED_INSTITUTIONS and INVITATION_ONLY isolation while separating PUBLIC visibility from eligibility criteria', async () => {
    const orgId = new mongoose.Types.ObjectId();
    const instA = new mongoose.Types.ObjectId();
    const instB = new mongoose.Types.ObjectId();
    const campusOppId = new mongoose.Types.ObjectId();
    const inviteOppId = new mongoose.Types.ObjectId();
    const cgpaPublicOppId = new mongoose.Types.ObjectId();
    const expiredOppId = new mongoose.Types.ObjectId();

    const verifiedOrg = {
      _id: orgId,
      companyName: 'Enterprise Core Ltd',
      verificationStatus: 'VERIFIED',
      organizationStatus: 'ACTIVE'
    };

    const campusOpp = {
      _id: campusOppId,
      organizationId: verifiedOrg,
      title: 'Inst A Campus Drive',
      visibility: 'SELECTED_INSTITUTIONS',
      audienceScope: 'SELECTED_INSTITUTIONS',
      eligibleOrganizations: [instA],
      allowedAccountTypes: ['STUDENT'],
      status: 'PUBLISHED',
      applicationDeadline: new Date('2030-01-01')
    };

    const inviteOpp = {
      _id: inviteOppId,
      organizationId: verifiedOrg,
      title: 'Stealth AI Fellowship',
      visibility: 'INVITATION_ONLY',
      audienceScope: 'INVITATION_ONLY',
      allowedAccountTypes: ['INDIVIDUAL_USER', 'STUDENT'],
      status: 'PUBLISHED',
      applicationDeadline: new Date('2030-01-01')
    };

    const cgpaPublicOpp = {
      _id: cgpaPublicOppId,
      organizationId: verifiedOrg,
      title: 'Quant Research Engineer',
      visibility: 'PUBLIC',
      audienceScope: 'PUBLIC',
      allowedAccountTypes: ['INDIVIDUAL_USER', 'STUDENT'],
      minCgpa: 9.0,
      status: 'PUBLISHED',
      applicationDeadline: new Date('2030-01-01')
    };

    const expiredOpp = {
      _id: expiredOppId,
      organizationId: verifiedOrg,
      title: 'Closed Window Role',
      visibility: 'PUBLIC',
      audienceScope: 'PUBLIC',
      allowedAccountTypes: ['INDIVIDUAL_USER', 'STUDENT'],
      status: 'PUBLISHED',
      applicationDeadline: new Date('2020-01-01')
    };

    const indUser = {
      _id: new mongoose.Types.ObjectId(),
      name: 'Neha Rao',
      email: 'neha@gmail.com',
      platformRole: 'INDIVIDUAL_USER',
      status: 'ACTIVE',
      tokenVersion: 0,
      careerProfile: { education: [{ grade: '7.5' }] }
    };

    const studentInstB = {
      _id: new mongoose.Types.ObjectId(),
      name: 'Student B',
      email: 'b@instb.edu',
      platformRole: 'STUDENT',
      status: 'ACTIVE',
      tokenVersion: 0
    };

    setupCommonCandidateStatsStubs();
    stubMethod(RecruiterOrganization, 'find', () => chain([orgId]));
    stubMethod(RecruiterOrganization, 'findById', () => chain(verifiedOrg));
    stubMethod(SavedOpportunity, 'find', () => chain([]));
    stubMethod(JobApplication, 'find', () => chain([]));
    stubMethod(JobApplication, 'findOne', () => chain(null));
    stubMethod(ProfessionalProfile, 'findOne', () =>
      chain({ graduationYear: 2026, education: [{ grade: '7.2' }] })
    );
    stubMethod(CandidateInvitation, 'find', () => chain([]));

    const allPublished = [campusOpp, inviteOpp, cgpaPublicOpp];
    stubMethod(JobOpportunity, 'find', () => chain(allPublished));
    stubMethod(JobOpportunity, 'findOne', (q) => {
      const hit = [campusOpp, inviteOpp, cgpaPublicOpp, expiredOpp].find(
        (o) => String(o._id) === String(q._id)
      );
      return chain(hit || null);
    });
    stubMethod(JobOpportunity, 'findById', (id) => {
      const hit = [campusOpp, inviteOpp, cgpaPublicOpp, expiredOpp].find(
        (o) => String(o._id) === String(id)
      );
      return chain(hit ? { ...hit, organizationId: orgId } : null);
    });

    // 1. INDIVIDUAL_USER listing sees ONLY cgpaPublicOpp (visibility=PUBLIC), NOT campusOpp or inviteOpp
    stubMethod(InstitutionMembership, 'find', () => chain([]));
    stubMethod(User, 'findById', () => chain(indUser));
    const indToken = generateAccessToken(indUser);

    const listRes = await supertest(app)
      .get('/api/v1/recruitment/opportunities')
      .set('Authorization', `Bearer ${indToken}`);
    assert.equal(listRes.status, 200);
    assert.deepEqual(
      listRes.body.data.opportunities.map((o) => String(o._id)),
      [String(cgpaPublicOppId)]
    );
    // Ineligible PUBLIC opp IS visible for discovery with eligible=false reason
    assert.equal(listRes.body.data.opportunities[0].eligibility.eligible, false);

    // Detail view of PUBLIC role succeeds (200) showing eligibility criteria, while applying fails (400)
    const detailPublicRes = await supertest(app)
      .get(`/api/v1/recruitment/opportunities/${cgpaPublicOppId}`)
      .set('Authorization', `Bearer ${indToken}`);
    assert.equal(detailPublicRes.status, 200);
    assert.equal(detailPublicRes.body.data.opportunity.eligibility.eligible, false);

    const ineligibleApply = await supertest(app)
      .post(`/api/v1/recruitment/opportunities/${cgpaPublicOppId}/apply`)
      .set('Authorization', `Bearer ${indToken}`)
      .send({});
    assert.equal(ineligibleApply.status, 400);

    // INDIVIDUAL_USER blocked from campus opportunity (403) and cannot enumerate INVITATION_ONLY (404)
    const indCampusDetail = await supertest(app)
      .get(`/api/v1/recruitment/opportunities/${campusOppId}`)
      .set('Authorization', `Bearer ${indToken}`);
    assert.equal(indCampusDetail.status, 403);

    const indCampusApply = await supertest(app)
      .post(`/api/v1/recruitment/opportunities/${campusOppId}/apply`)
      .set('Authorization', `Bearer ${indToken}`)
      .send({});
    assert.equal(indCampusApply.status, 403);

    const indInviteDetail = await supertest(app)
      .get(`/api/v1/recruitment/opportunities/${inviteOppId}`)
      .set('Authorization', `Bearer ${indToken}`);
    assert.equal(indInviteDetail.status, 404);

    // Expired opportunity rejects application (400)
    const expiredApply = await supertest(app)
      .post(`/api/v1/recruitment/opportunities/${expiredOppId}/apply`)
      .set('Authorization', `Bearer ${indToken}`)
      .send({});
    assert.equal(expiredApply.status, 400);

    // 2. Unrelated Institution B student is denied Institution A's SELECTED_INSTITUTIONS opportunity (403)
    stubMethod(InstitutionMembership, 'find', () =>
      chain([{ institutionId: instB, role: 'STUDENT', status: 'ACTIVE' }])
    );
    stubMethod(User, 'findById', () => chain(studentInstB));
    const studentBToken = generateAccessToken(studentInstB);

    const instBApply = await supertest(app)
      .post(`/api/v1/recruitment/opportunities/${campusOppId}/apply`)
      .set('Authorization', `Bearer ${studentBToken}`)
      .send({});
    assert.equal(instBApply.status, 403);

    // 3. Invited candidate CAN view & pass eligibility for INVITATION_ONLY
    stubMethod(CandidateInvitation, 'find', () => chain([{ opportunityId: inviteOppId }]));
    const invitedDetail = await supertest(app)
      .get(`/api/v1/recruitment/opportunities/${inviteOppId}`)
      .set('Authorization', `Bearer ${studentBToken}`);
    assert.equal(invitedDetail.status, 200);
    assert.equal(invitedDetail.body.data.opportunity.visibility, 'INVITATION_ONLY');
  });

  it('keeps recruiter admin interface off-limits to normal users, scopes employer/placement-head data, and protects resumes', async () => {
    const orgAId = new mongoose.Types.ObjectId();
    const orgBId = new mongoose.Types.ObjectId();
    const instAId = new mongoose.Types.ObjectId();
    const oppAId = new mongoose.Types.ObjectId();
    const studentAId = new mongoose.Types.ObjectId();
    const indUserId = new mongoose.Types.ObjectId();
    const placementHeadId = new mongoose.Types.ObjectId();
    const empAdminBId = new mongoose.Types.ObjectId();

    const indUser = {
      _id: indUserId,
      name: 'Ind User',
      email: 'ind@dev.io',
      platformRole: 'INDIVIDUAL_USER',
      status: 'ACTIVE',
      tokenVersion: 0
    };
    const studentUser = {
      _id: studentAId,
      name: 'Student A',
      email: 'a@insta.edu',
      platformRole: 'STUDENT',
      status: 'ACTIVE',
      tokenVersion: 0
    };

    setupCommonCandidateStatsStubs();
    stubMethod(RecruiterMembership, 'find', () => chain([]));
    stubMethod(InstitutionMembership, 'find', () => chain([]));

    // 1. Recruiter routes remain 403 for INDIVIDUAL_USER & STUDENT
    stubMethod(User, 'findById', () => chain(indUser));
    const indRecRes = await supertest(app)
      .get('/api/v1/recruitment/recruiter/applications')
      .set('Authorization', `Bearer ${generateAccessToken(indUser)}`);
    assert.equal(indRecRes.status, 403);

    stubMethod(User, 'findById', () => chain(studentUser));
    const stuRecRes = await supertest(app)
      .get('/api/v1/recruitment/recruiter/opportunities')
      .set('Authorization', `Bearer ${generateAccessToken(studentUser)}`);
    assert.equal(stuRecRes.status, 403);

    // 2. Employer B cannot read non-discoverable candidate without application (403)
    stubMethod(User, 'findById', () =>
      chain({
        _id: indUserId,
        name: 'Private User',
        status: 'ACTIVE',
        careerProfile: {}
      })
    );
    stubMethod(JobApplication, 'exists', async () => false);
    stubMethod(CandidateShortlist, 'exists', async () => false);
    stubMethod(CandidateContactRequest, 'findOne', () => chain(null));
    stubMethod(RecruiterOrganization, 'findById', () =>
      chain({ _id: orgBId, companyName: 'Org B', verificationStatus: 'VERIFIED', organizationStatus: 'ACTIVE' })
    );

    await assert.rejects(
      () =>
        candidateDiscoveryService.getAuthorizedCandidateProfile({
          organizationId: orgBId,
          candidateId: indUserId,
          actor: { _id: empAdminBId, name: 'Emp B' }
        }),
      (err) => err.statusCode === 403
    );

    // 3. Employer B cannot list applications belonging to Org A opportunity (403)
    stubMethod(JobOpportunity, 'findById', () => chain({ _id: oppAId, organizationId: orgAId }));
    stubMethod(JobOpportunity, 'find', () => chain([]));
    await assert.rejects(
      () =>
        applicationService.listOrganizationApplications({
          recruitmentScope: {
            mode: 'RECRUITER_ORG_SCOPED',
            role: 'EMPLOYER_ADMIN',
            organizationId: orgBId.toString(),
            permissions: [PERMISSIONS.RECRUITMENT_VIEW_APPLICANTS]
          },
          query: { opportunityId: oppAId.toString() },
          actor: { _id: empAdminBId }
        }),
      (err) => err.statusCode === 403 || err.statusCode === 404
    );

    // 4. PLACEMENT_HEAD application query strictly intersects active institution students (never unrelated INDIVIDUAL_USERs)
    let capturedFilter = null;
    stubMethod(InstitutionMembership, 'find', () => chain([studentAId]));
    stubMethod(JobOpportunity, 'find', () => chain([{ _id: oppAId }]));
    stubMethod(JobApplication, 'find', (filter) => {
      capturedFilter = filter;
      return chain([]);
    });
    stubMethod(JobApplication, 'countDocuments', async () => 0);

    await applicationService.listOrganizationApplications({
      recruitmentScope: {
        mode: 'INSTITUTION_SCOPED',
        role: 'PLACEMENT_HEAD',
        authorizedInstitutionIds: [instAId.toString()],
        permissions: [PERMISSIONS.RECRUITMENT_VIEW_APPLICANTS]
      },
      query: {},
      actor: { _id: placementHeadId }
    });
    assert.ok(capturedFilter?.candidateId?.$in);
    assert.deepEqual(capturedFilter.candidateId.$in, [studentAId]);

    // 5. Resume upload validates PDF magic bytes & blocks unauthorized downloaders (403)
    stubMethod(User, 'findById', () => chain(indUser));
    stubMethod(User, 'findByIdAndUpdate', async () => indUser);
    const indToken = generateAccessToken(indUser);

    const badResumeRes = await supertest(app)
      .post('/api/v1/recruitment/resumes/upload')
      .set('Authorization', `Bearer ${indToken}`)
      .send({
        fileName: 'malware.exe',
        mimeType: 'application/octet-stream',
        contentBase64: Buffer.from('MZ9000').toString('base64')
      });
    assert.equal(badResumeRes.status, 400);

    const fakePdfBase64 = Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\n%%EOF').toString('base64');
    const goodResumeRes = await supertest(app)
      .post('/api/v1/recruitment/resumes/upload')
      .set('Authorization', `Bearer ${indToken}`)
      .send({
        fileName: 'arjun-cv.pdf',
        mimeType: 'application/pdf',
        contentBase64: fakePdfBase64
      });
    assert.equal(goodResumeRes.status, 201);
    const uploadedMeta = goodResumeRes.body.data.resume;
    assert.ok(uploadedMeta.resumeId);
    cleanupDirs.push(path.resolve(__dirname, '../uploads/resumes', indUserId.toString()));

    // Unrelated user gets 403 trying to download indUser's resume
    stubMethod(User, 'findOne', () =>
      chain({ _id: indUserId, careerProfile: { resume: uploadedMeta } })
    );
    stubMethod(JobApplication, 'find', () => chain([]));
    stubMethod(User, 'findById', () => chain(studentUser));

    const unauthorizedDownload = await supertest(app)
      .get(`/api/v1/recruitment/resumes/${uploadedMeta.resumeId}`)
      .set('Authorization', `Bearer ${generateAccessToken(studentUser)}`);
    assert.equal(unauthorizedDownload.status, 403);
  });
});
