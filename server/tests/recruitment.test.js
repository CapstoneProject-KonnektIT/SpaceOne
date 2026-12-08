const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const supertest = require('supertest');
const { resolveTestDbUri } = require('./helpers/testDbUri');

const TEST_DB_URI = resolveTestDbUri('recruitment');

process.env.JWT_ACCESS_SECRET = 'test-jwt-secret-min-32-chars-for-testing';
process.env.NODE_ENV = 'test';

const app = require('../src/app');
const request = supertest(app);

const {
  User,
  Institution,
  InstitutionMembership,
  AuditLog,
  Notification,
  RecruiterOrganization,
  RecruiterMembership,
  RecruitmentActivity
} = require('../src/models');
const { Problem: CodingProblem, Submission: CodingSubmission } = require('../src/modules/coding/models');
const { PERMISSIONS } = require('../src/modules/rbac/permissions');
const { generateAccessToken } = require('../src/utils/tokenUtils');

describe('SpaceOne Recruitment & Talent Marketplace — RBAC, Privacy, Pipeline & AI Suite', () => {
  let platformAdmin;
  let platformSupport;
  let instAAdmin;
  let teacherA;
  let studentA;
  let studentPrivate;
  let individualUser;
  let recAdminA;
  let recruiterA;
  let recAdminB;

  let instA;
  let orgA;
  let orgB;
  let oppA;
  let contactReqId;
  let applicationAId;
  let invitationId;
  let pipelineEntryId;

  let adminToken;
  let supportToken;
  let instAAdminToken;
  let teacherAToken;
  let studentAToken;
  let studentPrivateToken;
  let individualToken;
  let recAdminAToken;
  let recruiterAToken;
  let recAdminBToken;

  before(async () => {
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }
    await mongoose.connect(TEST_DB_URI);
    await mongoose.connection.db.dropDatabase();

    const hash = await User.hashPassword('Password123!');

    [
      platformAdmin,
      platformSupport,
      instAAdmin,
      teacherA,
      studentA,
      studentPrivate,
      individualUser,
      recAdminA,
      recruiterA,
      recAdminB
    ] = await User.create([
      {
        name: 'Platform Admin',
        email: 'padmin@recruit.test',
        passwordHash: hash,
        platformRole: 'PLATFORM_ADMIN',
        status: 'ACTIVE',
        isEmailVerified: true
      },
      {
        name: 'Platform Support',
        email: 'support@recruit.test',
        passwordHash: hash,
        platformRole: 'PLATFORM_SUPPORT',
        status: 'ACTIVE',
        isEmailVerified: true
      },
      {
        name: 'Inst A Admin',
        email: 'instadmin@recruit.test',
        passwordHash: hash,
        platformRole: 'USER',
        status: 'ACTIVE',
        isEmailVerified: true
      },
      {
        name: 'Teacher A',
        email: 'teacher@recruit.test',
        passwordHash: hash,
        platformRole: 'USER',
        status: 'ACTIVE',
        isEmailVerified: true
      },
      {
        name: 'Student A',
        email: 'student-a@recruit.test',
        passwordHash: hash,
        platformRole: 'USER',
        status: 'ACTIVE',
        isEmailVerified: true,
        careerProfile: {
          headline: 'Final-year Computer Science Backend Engineer',
          location: 'Bengaluru',
          phone: '+91-99999-00001',
          graduationYear: 2027,
          experienceYears: 1,
          skills: ['Java', 'Spring Boot', 'PostgreSQL', 'Docker'],
          education: [
            {
              institution: 'Alpha Institute',
              degree: 'B.Tech',
              fieldOfStudy: 'Computer Science',
              endYear: 2027
            }
          ],
          projects: [
            {
              title: 'Distributed Task Scheduler',
              description: 'Built using Java and Spring Boot backed by PostgreSQL',
              techStack: ['Java', 'Spring Boot', 'PostgreSQL']
            },
            {
              title: 'Payment Ledger Engine',
              description: 'PostgreSQL transactional ledger microservice in Java',
              techStack: ['Java', 'PostgreSQL']
            }
          ],
          achievements: [{ title: 'ICPC Regionalist', issuer: 'ICPC', date: '2026' }]
        }
      },
      {
        name: 'Student Private',
        email: 'student-priv@recruit.test',
        passwordHash: hash,
        platformRole: 'USER',
        status: 'ACTIVE',
        isEmailVerified: true,
        careerProfile: {
          headline: 'Private Candidate',
          skills: ['Java', 'Spring Boot', 'PostgreSQL'],
          projects: [
            { title: 'Secret Project 1', techStack: ['Java'] },
            { title: 'Secret Project 2', techStack: ['PostgreSQL'] }
          ]
        }
      },
      {
        name: 'Individual Learner',
        email: 'solo@recruit.test',
        passwordHash: hash,
        platformRole: 'USER',
        status: 'ACTIVE',
        isEmailVerified: true,
        careerProfile: {
          headline: 'Full Stack Developer',
          skills: ['JavaScript', 'React', 'Node.js']
        }
      },
      {
        name: 'Recruiter Admin A',
        email: 'rec-admin-a@recruit.test',
        passwordHash: hash,
        platformRole: 'USER',
        grantedPermissions: [PERMISSIONS.RECRUITMENT_ACCESS],
        status: 'ACTIVE',
        isEmailVerified: true
      },
      {
        name: 'Recruiter Team Member A',
        email: 'recruiter-a@recruit.test',
        passwordHash: hash,
        platformRole: 'USER',
        status: 'ACTIVE',
        isEmailVerified: true
      },
      {
        name: 'Recruiter Admin B',
        email: 'rec-admin-b@recruit.test',
        passwordHash: hash,
        platformRole: 'USER',
        grantedPermissions: [PERMISSIONS.RECRUITMENT_ACCESS],
        status: 'ACTIVE',
        isEmailVerified: true
      }
    ]);

    instA = await Institution.create({
      name: 'Alpha Institute',
      slug: 'alpha-institute-rec',
      institutionType: 'UNIVERSITY',
      status: 'ACTIVE',
      verificationStatus: 'VERIFIED'
    });

    await InstitutionMembership.create([
      { userId: instAAdmin._id, institutionId: instA._id, role: 'INSTITUTION_ADMIN', status: 'ACTIVE' },
      { userId: teacherA._id, institutionId: instA._id, role: 'INSTITUTION_TEACHER', status: 'ACTIVE' },
      { userId: studentA._id, institutionId: instA._id, role: 'STUDENT', status: 'ACTIVE' },
      { userId: studentPrivate._id, institutionId: instA._id, role: 'STUDENT', status: 'ACTIVE' }
    ]);

    // Record 1 solved coding problem for Student A to test codingActivity telemetry
    const sampleProblem = await CodingProblem.create({
      title: 'Two Sum Recruit Test',
      slug: 'two-sum-recruit-test',
      description: 'Find indices',
      difficulty: 'EASY',
      scope: 'GLOBAL',
      status: 'PUBLISHED',
      sampleCases: [{ input: '1', expectedOutput: '1' }],
      hiddenCases: [{ input: '2', expectedOutput: '2' }],
      createdBy: platformAdmin._id
    });

    await CodingSubmission.create({
      userId: studentA._id,
      problemId: sampleProblem._id,
      language: 'python',
      compiler: 'python-3.14',
      code: 'print(1)',
      verdict: 'ACCEPTED',
      passedCount: 2,
      totalCount: 2,
      score: 100
    });

    adminToken = generateAccessToken(platformAdmin);
    supportToken = generateAccessToken(platformSupport);
    instAAdminToken = generateAccessToken(instAAdmin);
    teacherAToken = generateAccessToken(teacherA);
    studentAToken = generateAccessToken(studentA);
    studentPrivateToken = generateAccessToken(studentPrivate);
    individualToken = generateAccessToken(individualUser);
    recAdminAToken = generateAccessToken(recAdminA);
    recruiterAToken = generateAccessToken(recruiterA);
    recAdminBToken = generateAccessToken(recAdminB);
  });

  after(async () => {
    if (mongoose.connection.readyState !== 0) {
      await mongoose.connection.db.dropDatabase();
      await mongoose.disconnect();
    }
  });

  it('1. Registers recruiter orgs, blocks unverified discovery/publishing, denies non-recruiters, and verifies via Platform Admin', async () => {
    const regARes = await request
      .post('/api/v1/recruitment/recruiter/organizations')
      .set('Authorization', `Bearer ${recAdminAToken}`)
      .send({
        companyName: 'Acme Systems',
        industry: 'Cloud Software',
        website: 'https://acme.example.com',
        businessEmailDomain: 'acme.example.com'
      });
    assert.equal(regARes.status, 201);
    orgA = regARes.body.data.organization;
    assert.equal(orgA.verificationStatus, 'PENDING');

    const regBRes = await request
      .post('/api/v1/recruitment/recruiter/organizations')
      .set('Authorization', `Bearer ${recAdminBToken}`)
      .send({ companyName: 'Beta Labs', industry: 'FinTech' });
    assert.equal(regBRes.status, 201);
    orgB = regBRes.body.data.organization;

    // Unverified org cannot run candidate search or AI search
    const searchPending = await request
      .get('/api/v1/recruitment/recruiter/candidates')
      .set('Authorization', `Bearer ${recAdminAToken}`);
    assert.equal(searchPending.status, 403);

    // Unverified org CAN draft an opportunity, CANNOT publish yet
    const draftRes = await request
      .post('/api/v1/recruitment/recruiter/opportunities')
      .set('Authorization', `Bearer ${recAdminAToken}`)
      .send({
        title: 'Backend Software Engineer Intern',
        opportunityType: 'INTERNSHIP',
        requiredSkills: ['Java', 'Spring Boot', 'PostgreSQL'],
        description: 'Build reliable distributed backend services.'
      });
    assert.equal(draftRes.status, 201);
    oppA = draftRes.body.data.opportunity;

    const pubPending = await request
      .post(`/api/v1/recruitment/recruiter/opportunities/${oppA._id}/publish`)
      .set('Authorization', `Bearer ${recAdminAToken}`);
    assert.equal(pubPending.status, 403);

    // Non-recruiters (student, teacher, individual, institution admin) denied on recruiter APIs
    for (const token of [studentAToken, teacherAToken, individualToken, instAAdminToken]) {
      const denied = await request
        .get('/api/v1/recruitment/recruiter/overview')
        .set('Authorization', `Bearer ${token}`);
      assert.equal(denied.status, 403);
    }

    // Institution Admin cannot access Platform Admin recruitment governance
    const instGovernanceDeny = await request
      .get('/api/v1/admin/recruitment/organizations')
      .set('Authorization', `Bearer ${instAAdminToken}`);
    assert.equal(instGovernanceDeny.status, 403);

    // Recruiter cannot access Platform Admin routes
    const recAdminDeny = await request
      .get('/api/v1/admin/recruitment/organizations')
      .set('Authorization', `Bearer ${recAdminAToken}`);
    assert.equal(recAdminDeny.status, 403);

    // Platform Support can inspect orgs (200) but cannot approve (403)
    const supRead = await request
      .get('/api/v1/admin/recruitment/organizations')
      .set('Authorization', `Bearer ${supportToken}`);
    assert.equal(supRead.status, 200);
    const supVerifyDeny = await request
      .patch(`/api/v1/admin/recruitment/organizations/${orgA._id}/verification`)
      .set('Authorization', `Bearer ${supportToken}`)
      .send({ status: 'VERIFIED' });
    assert.equal(supVerifyDeny.status, 403);

    // Platform Admin approves orgA and orgB
    const verA = await request
      .patch(`/api/v1/admin/recruitment/organizations/${orgA._id}/verification`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'VERIFIED', reviewComment: 'Domain verified' });
    assert.equal(verA.status, 200);
    assert.equal(verA.body.data.organization.verificationStatus, 'VERIFIED');

    const verB = await request
      .patch(`/api/v1/admin/recruitment/organizations/${orgB._id}/verification`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'VERIFIED' });
    assert.equal(verB.status, 200);
  });

  it('2. Enforces team membership roles, prevents last-admin removal, and isolates cross-organization access', async () => {
    const addMemberRes = await request
      .post('/api/v1/recruitment/recruiter/members')
      .set('Authorization', `Bearer ${recAdminAToken}`)
      .send({ email: recruiterA.email, role: 'RECRUITER' });
    assert.equal(addMemberRes.status, 201);
    recruiterAToken = generateAccessToken(await User.findById(recruiterA._id));

    // Standard RECRUITER cannot manage org members or update org profile
    const recAddDeny = await request
      .post('/api/v1/recruitment/recruiter/members')
      .set('Authorization', `Bearer ${recruiterAToken}`)
      .send({ email: individualUser.email, role: 'RECRUITER' });
    assert.equal(recAddDeny.status, 403);

    const recOrgUpdateDeny = await request
      .patch('/api/v1/recruitment/recruiter/organization')
      .set('Authorization', `Bearer ${recruiterAToken}`)
      .send({ industry: 'Hacked' });
    assert.equal(recOrgUpdateDeny.status, 403);

    // Cross-org IDOR protection: recAdminB supplying orgA header or accessing orgA opportunity is denied
    const crossHeaderDeny = await request
      .get('/api/v1/recruitment/recruiter/organization')
      .set('Authorization', `Bearer ${recAdminBToken}`)
      .set('X-Recruiter-Org-Id', orgA._id);
    assert.equal(crossHeaderDeny.status, 403);

    const crossOppModifyDeny = await request
      .patch(`/api/v1/recruitment/recruiter/opportunities/${oppA._id}`)
      .set('Authorization', `Bearer ${recAdminBToken}`)
      .send({ title: 'Cross Org Hijack Attempt' });
    assert.equal(crossOppModifyDeny.status, 404);

    // Cannot remove the last RECRUITER_ADMIN
    const adminMembership = await RecruiterMembership.findOne({
      organizationId: orgA._id,
      userId: recAdminA._id
    }).lean();
    const lastAdminRemove = await request
      .delete(`/api/v1/recruitment/recruiter/members/${adminMembership._id}`)
      .set('Authorization', `Bearer ${recAdminAToken}`);
    assert.equal(lastAdminRemove.status, 400);
  });

  it('3. Enforces student discoverability defaults, field-level consent, contact request gating, revocation & profile audit', async () => {
    // Student defaults to PRIVATE
    const privVis = await request
      .get('/api/v1/recruitment/visibility/me')
      .set('Authorization', `Bearer ${studentPrivateToken}`);
    assert.equal(privVis.status, 200);
    assert.equal(privVis.body.data.visibility.discoverability, 'PRIVATE');
    assert.equal(privVis.body.data.visibility.sharing.contactInfo, false);

    // Private student cannot be viewed or searched by recruiter
    const privProfileDeny = await request
      .get(`/api/v1/recruitment/recruiter/candidates/${studentPrivate._id}`)
      .set('Authorization', `Bearer ${recruiterAToken}`);
    assert.equal(privProfileDeny.status, 403);

    // Student A opts into RECRUITER_DISCOVERABLE with education disabled & contactInfo disabled
    const visUpdate = await request
      .patch('/api/v1/recruitment/visibility/me')
      .set('Authorization', `Bearer ${studentAToken}`)
      .send({
        discoverability: 'RECRUITER_DISCOVERABLE',
        sharing: {
          basicProfile: true,
          education: false,
          skills: true,
          projects: true,
          achievements: true,
          codingActivity: true,
          contactInfo: false
        }
      });
    assert.equal(visUpdate.status, 200);

    // Candidate search returns studentA (not studentPrivate) with NO email, NO phone, NO hidden education
    const searchRes = await request
      .get('/api/v1/recruitment/recruiter/candidates?skills=Java')
      .set('Authorization', `Bearer ${recruiterAToken}`);
    assert.equal(searchRes.status, 200);
    const list = searchRes.body.data.candidates;
    assert.equal(list.length, 1);
    assert.equal(list[0].id, studentA._id.toString());
    assert.equal(list[0].email, undefined);
    assert.equal(list[0].phone, undefined);
    assert.equal(list[0].educationSummary, null);
    assert.equal(list[0].codingSolvedCount, 1);

    // Recruiter inspects studentA profile -> permitted sections shown, unpermitted hidden, audit recorded
    const profBefore = await request
      .get(`/api/v1/recruitment/recruiter/candidates/${studentA._id}`)
      .set('Authorization', `Bearer ${recruiterAToken}`);
    assert.equal(profBefore.status, 200);
    assert.equal(profBefore.body.data.candidate.contact.authorized, false);
    assert.equal(profBefore.body.data.candidate.contact.email, undefined);
    assert.deepEqual(profBefore.body.data.candidate.education, []);

    const auditEntry = await AuditLog.findOne({
      actorId: recruiterA._id,
      targetUserId: studentA._id,
      action: 'recruitment.candidate_profile.viewed'
    }).lean();
    assert.ok(auditEntry, 'AuditLog must record candidate profile view');

    // Recruiter requests contact -> student accepts -> contact becomes authorized
    const contactReqRes = await request
      .post(`/api/v1/recruitment/recruiter/candidates/${studentA._id}/contact-requests`)
      .set('Authorization', `Bearer ${recruiterAToken}`)
      .send({ message: 'Would love to connect about internships.' });
    assert.equal(contactReqRes.status, 201);
    contactReqId = contactReqRes.body.data.contactRequest._id;

    const myContacts = await request
      .get('/api/v1/recruitment/contact-requests/me')
      .set('Authorization', `Bearer ${studentAToken}`);
    assert.equal(myContacts.status, 200);
    assert.equal(myContacts.body.data.requests.length, 1);

    const acceptContact = await request
      .post(`/api/v1/recruitment/contact-requests/${contactReqId}/respond`)
      .set('Authorization', `Bearer ${studentAToken}`)
      .send({ action: 'ACCEPTED' });
    assert.equal(acceptContact.status, 200);

    const profAfterContact = await request
      .get(`/api/v1/recruitment/recruiter/candidates/${studentA._id}`)
      .set('Authorization', `Bearer ${recruiterAToken}`);
    assert.equal(profAfterContact.status, 200);
    assert.equal(profAfterContact.body.data.candidate.contact.authorized, true);
    assert.equal(profAfterContact.body.data.candidate.contact.email, studentA.email);

    // Revoking orgA consent immediately blocks orgA and revokes contact sharing
    const revokeRes = await request
      .post('/api/v1/recruitment/visibility/me/revoke-org')
      .set('Authorization', `Bearer ${studentAToken}`)
      .send({ organizationId: orgA._id });
    assert.equal(revokeRes.status, 200);

    const blockedAfterRevoke = await request
      .get(`/api/v1/recruitment/recruiter/candidates/${studentA._id}`)
      .set('Authorization', `Bearer ${recruiterAToken}`);
    assert.equal(blockedAfterRevoke.status, 403);

    // Access history shows views and consent revocation to the student
    const histRes = await request
      .get('/api/v1/recruitment/visibility/me/access-history')
      .set('Authorization', `Bearer ${studentAToken}`);
    assert.equal(histRes.status, 200);
    assert.ok(histRes.body.data.entries.length >= 2);

    // Restore orgA consent so downstream AI/pipeline tests run with studentA discoverable
    const restoreRes = await request
      .post('/api/v1/recruitment/visibility/me/restore-org')
      .set('Authorization', `Bearer ${studentAToken}`)
      .send({ organizationId: orgA._id });
    assert.equal(restoreRes.status, 200);
  });

  it('4. Executes opportunity publish, student applications, withdrawal, shortlists, pipeline private notes, invitations & notifications', async () => {
    const pubRes = await request
      .post(`/api/v1/recruitment/recruiter/opportunities/${oppA._id}/publish`)
      .set('Authorization', `Bearer ${recAdminAToken}`);
    assert.equal(pubRes.status, 200);
    assert.equal(pubRes.body.data.opportunity.status, 'PUBLISHED');

    // Student browses, bookmarks, applies
    const browseRes = await request
      .get('/api/v1/recruitment/opportunities?type=INTERNSHIP')
      .set('Authorization', `Bearer ${studentAToken}`);
    assert.equal(browseRes.status, 200);
    assert.equal(browseRes.body.data.opportunities.length, 1);

    const applyRes = await request
      .post(`/api/v1/recruitment/opportunities/${oppA._id}/apply`)
      .set('Authorization', `Bearer ${studentAToken}`)
      .send({ coverNote: 'Built Java/PostgreSQL microservices.' });
    assert.equal(applyRes.status, 201);
    applicationAId = applyRes.body.data.application._id;

    // Duplicate apply rejected (409)
    const dupApply = await request
      .post(`/api/v1/recruitment/opportunities/${oppA._id}/apply`)
      .set('Authorization', `Bearer ${studentAToken}`)
      .send({});
    assert.equal(dupApply.status, 409);

    // Individual learner applies then withdraws
    const indApply = await request
      .post(`/api/v1/recruitment/opportunities/${oppA._id}/apply`)
      .set('Authorization', `Bearer ${individualToken}`)
      .send({});
    assert.equal(indApply.status, 201);
    const indAppId = indApply.body.data.application._id;

    const withdrawRes = await request
      .post(`/api/v1/recruitment/applications/${indAppId}/withdraw`)
      .set('Authorization', `Bearer ${individualToken}`);
    assert.equal(withdrawRes.status, 200);
    assert.equal(withdrawRes.body.data.application.status, 'WITHDRAWN');

    // Recruiter moves studentA application to INTERVIEW with schedule
    const statusRes = await request
      .patch(`/api/v1/recruitment/recruiter/applications/${applicationAId}/status`)
      .set('Authorization', `Bearer ${recruiterAToken}`)
      .send({
        status: 'INTERVIEW',
        note: 'Technical interview scheduled',
        interviewDetails: {
          scheduledAt: new Date(Date.now() + 86400000).toISOString(),
          mode: 'VIDEO',
          meetingLink: 'https://meet.example.com/room1'
        }
      });
    assert.equal(statusRes.status, 200);

    // Recruiter adds private note & decision in Talent Pipeline
    const pipeList = await request
      .get('/api/v1/recruitment/recruiter/pipeline')
      .set('Authorization', `Bearer ${recruiterAToken}`);
    assert.equal(pipeList.status, 200);
    pipelineEntryId = pipeList.body.data.entries[0]._id;

    const noteRes = await request
      .post(`/api/v1/recruitment/recruiter/pipeline/${pipelineEntryId}/notes`)
      .set('Authorization', `Bearer ${recruiterAToken}`)
      .send({ content: 'INTERNAL SECRET NOTE: Strong SQL design' });
    assert.equal(noteRes.status, 201);
    assert.equal(noteRes.body.data.entry.privateNotes.length, 1);

    // Org B cannot inspect org A pipeline or notes
    const pipeOrgB = await request
      .get('/api/v1/recruitment/recruiter/pipeline')
      .set('Authorization', `Bearer ${recAdminBToken}`);
    assert.equal(pipeOrgB.status, 200);
    assert.equal(pipeOrgB.body.data.entries.length, 0);

    // Student tracks own application & NEVER sees internal recruiter notes
    const myAppsRes = await request
      .get('/api/v1/recruitment/applications/me')
      .set('Authorization', `Bearer ${studentAToken}`);
    assert.equal(myAppsRes.status, 200);
    const myApp = myAppsRes.body.data.applications.find((a) => a.id === applicationAId);
    assert.equal(myApp.status, 'INTERVIEW');
    assert.ok(!JSON.stringify(myAppsRes.body).includes('INTERNAL SECRET NOTE'));

    // Notification verification for student & recruiter
    const studentNotif = await Notification.findOne({
      recipientId: studentA._id,
      type: 'RECRUITMENT_APPLICATION_STATUS'
    }).lean();
    assert.ok(studentNotif);

    // Individual learner updates structured careerProfile via PATCH /api/v1/users/me
    const profilePatchRes = await request
      .patch('/api/v1/users/me')
      .set('Authorization', `Bearer ${individualToken}`)
      .send({
        careerProfile: {
          headline: 'Updated Backend Engineer',
          skills: ['JavaScript', 'React', 'Node.js'],
          projects: [{ title: 'Queue Worker', techStack: ['Node.js'] }]
        }
      });
    assert.equal(profilePatchRes.status, 200);
    assert.equal(profilePatchRes.body.data.user.careerProfile.headline, 'Updated Backend Engineer');
    assert.equal(profilePatchRes.body.data.user.careerProfile.projects[0].title, 'Queue Worker');

    // Shortlist & Invitation workflow for individualUser (make individualUser discoverable first)
    await request
      .patch('/api/v1/recruitment/visibility/me')
      .set('Authorization', `Bearer ${individualToken}`)
      .send({ discoverability: 'RECRUITER_DISCOVERABLE' });

    const inviteRes = await request
      .post('/api/v1/recruitment/recruiter/invitations')
      .set('Authorization', `Bearer ${recruiterAToken}`)
      .send({
        candidateId: individualUser._id,
        opportunityId: oppA._id,
        message: 'Check out our backend internship.'
      });
    assert.equal(inviteRes.status, 201);
    invitationId = inviteRes.body.data.invitation._id;

    const respondInv = await request
      .post(`/api/v1/recruitment/invitations/${invitationId}/respond`)
      .set('Authorization', `Bearer ${individualToken}`)
      .send({ action: 'ACCEPTED' });
    assert.equal(respondInv.status, 200);
    assert.equal(respondInv.body.data.invitation.status, 'ACCEPTED');
  });

  it('5. Executes explainable AI Talent Search without leaking private data and enforces Platform Admin governance', async () => {
    const aiRes = await request
      .post('/api/v1/recruitment/recruiter/ai/search')
      .set('Authorization', `Bearer ${recruiterAToken}`)
      .send({
        prompt:
          'Find final-year computer science students with strong Java, Spring Boot and PostgreSQL skills, good coding activity and at least two relevant projects.'
      });
    assert.equal(aiRes.status, 200);
    const results = aiRes.body.data.results;
    assert.ok(results.length >= 1);
    assert.equal(results[0].candidate.id, studentA._id.toString());
    assert.ok(results[0].matchPercentage >= 60);
    assert.ok(results[0].matchingSkills.includes('java'));
    assert.ok(results[0].matchingSkills.includes('postgresql'));
    assert.ok(aiRes.body.data.humanReviewNotice.includes('human review'));
    assert.equal(
      results.some((r) => r.candidate.id === studentPrivate._id.toString()),
      false
    );

    // Student reports oppA; Platform Admin inspects & closes, then suspends orgB
    const reportRes = await request
      .post(`/api/v1/recruitment/opportunities/${oppA._id}/report`)
      .set('Authorization', `Bearer ${studentAToken}`)
      .send({ reason: 'Testing moderation workflow' });
    assert.equal(reportRes.status, 201);

    const reportedList = await request
      .get('/api/v1/admin/recruitment/opportunities?reportedOnly=true')
      .set('Authorization', `Bearer ${supportToken}`);
    assert.equal(reportedList.status, 200);
    assert.equal(reportedList.body.data.opportunities.length, 1);

    const closeMod = await request
      .patch(`/api/v1/admin/recruitment/opportunities/${oppA._id}/moderate`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ action: 'DISMISS_REPORTS' });
    assert.equal(closeMod.status, 200);

    // Platform Admin suspends orgB -> recAdminB immediately loses access
    const suspB = await request
      .patch(`/api/v1/admin/recruitment/organizations/${orgB._id}/verification`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'SUSPENDED', reviewComment: 'Policy review' });
    assert.equal(suspB.status, 200);

    const orgBDenied = await request
      .get('/api/v1/recruitment/recruiter/overview')
      .set('Authorization', `Bearer ${recAdminBToken}`);
    assert.equal(orgBDenied.status, 403);
  });
});
