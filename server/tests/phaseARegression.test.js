const { describe, it, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const supertest = require('supertest');
const { resolveTestDbUri } = require('./helpers/testDbUri');

const TEST_DB_URI = resolveTestDbUri('phase_a_regression');

process.env.NODE_ENV = 'test';
process.env.JWT_ACCESS_SECRET = 'test-jwt-secret-min-32-chars-for-testing';

const app = require('../src/app');
const request = supertest(app);

const {
  User,
  Institution,
  InstitutionMembership,
  VerificationToken
} = require('../src/models');
const OrganizationApplication = require('../src/modules/identity/models/OrganizationApplication');
const { Notification } = require('../src/modules/notifications');
const {
  RecruiterOrganization,
  RecruiterMembership,
  JobOpportunity,
  CandidateVisibility,
  CandidateInvitation,
  RecruitmentPipeline
} = require('../src/modules/recruitment/models');
const { generateAccessToken } = require('../src/utils/tokenUtils');
const rbac = require('../src/modules/rbac');
const { PERMISSIONS } = require('../src/modules/rbac/permissions');
const authService = require('../src/modules/identity/services/authService');
const emailService = require('../src/modules/identity/services/emailService');
const AuditLog = require('../src/modules/rbac/models/AuditLog');

describe('Phase A Regression Suite — BUG-001 through BUG-007 & Persistent Security Controls', () => {
  let superAdmin;
  let platformAdminNoRecruit;
  let platformAdminWithRecruit;
  let platformSupport;
  let instA;
  let instB;
  let suspendedInst;
  let placementHeadA;
  let studentA;
  let studentB;
  let suspendedStudent;
  let individualUser;
  let invitedUser;
  let uninvitedUser;
  let org1;
  let employerAdmin1;
  let employerViewer1;

  let superToken;
  let paNoRecruitToken;
  let paWithRecruitToken;
  let supportToken;
  let phAToken;
  let studentAToken;
  let individualToken;
  let invitedToken;
  let empAdminToken;
  let empViewerToken;

  const seedFixtures = async () => {
    const hash = await User.hashPassword('Password123!');

    [
      superAdmin,
      platformAdminNoRecruit,
      platformAdminWithRecruit,
      platformSupport,
      placementHeadA,
      studentA,
      studentB,
      suspendedStudent,
      individualUser,
      invitedUser,
      uninvitedUser,
      employerAdmin1,
      employerViewer1
    ] = await User.create([
      { name: 'Super Admin', email: 'super@phasea.test', passwordHash: hash, platformRole: 'PLATFORM_SUPER_ADMIN', status: 'ACTIVE', isEmailVerified: true },
      { name: 'PA Plain', email: 'pa-plain@phasea.test', passwordHash: hash, platformRole: 'PLATFORM_ADMIN', permissionMode: 'CUSTOM_ONLY', grantedPermissions: ['users:read'], status: 'ACTIVE', isEmailVerified: true },
      {
        name: 'PA Recruit',
        email: 'pa-recruit@phasea.test',
        passwordHash: hash,
        platformRole: 'PLATFORM_ADMIN',
        permissionMode: 'CUSTOM_ONLY',
        grantedPermissions: [PERMISSIONS.RECRUITMENT_ACCESS, PERMISSIONS.RECRUITMENT_MANAGE_ALL],
        status: 'ACTIVE',
        isEmailVerified: true
      },
      { name: 'Support', email: 'support@phasea.test', passwordHash: hash, platformRole: 'PLATFORM_SUPPORT', status: 'ACTIVE', isEmailVerified: true },
      { name: 'Placement Head A', email: 'ph-a@phasea.test', passwordHash: hash, platformRole: 'INDIVIDUAL_USER', status: 'ACTIVE', isEmailVerified: true },
      { name: 'Student Alpha', email: 'stud-a@phasea.test', passwordHash: hash, platformRole: 'INDIVIDUAL_USER', status: 'ACTIVE', isEmailVerified: true },
      { name: 'Student Beta', email: 'stud-b@phasea.test', passwordHash: hash, platformRole: 'INDIVIDUAL_USER', status: 'ACTIVE', isEmailVerified: true },
      { name: 'Suspended Stud', email: 'susp@phasea.test', passwordHash: hash, platformRole: 'INDIVIDUAL_USER', status: 'SUSPENDED', isEmailVerified: true },
      { name: 'Individual One', email: 'ind1@phasea.test', passwordHash: hash, platformRole: 'INDIVIDUAL_USER', status: 'ACTIVE', isEmailVerified: true },
      { name: 'Invited User', email: 'invited@phasea.test', passwordHash: hash, platformRole: 'INDIVIDUAL_USER', status: 'ACTIVE', isEmailVerified: true },
      { name: 'Uninvited User', email: 'uninvited@phasea.test', passwordHash: hash, platformRole: 'INDIVIDUAL_USER', status: 'ACTIVE', isEmailVerified: true },
      { name: 'Employer Admin', email: 'emp-admin@acme.test', passwordHash: hash, platformRole: 'INDIVIDUAL_USER', status: 'ACTIVE', isEmailVerified: true },
      { name: 'Employer Viewer', email: 'emp-view@acme.test', passwordHash: hash, platformRole: 'INDIVIDUAL_USER', status: 'ACTIVE', isEmailVerified: true }
    ]);

    [instA, instB, suspendedInst] = await Institution.create([
      { name: 'Alpha Tech University', slug: 'alpha-tech', institutionType: 'UNIVERSITY', status: 'ACTIVE', verificationStatus: 'VERIFIED' },
      { name: 'Beta Engineering College', slug: 'beta-eng', institutionType: 'COLLEGE', status: 'ACTIVE', verificationStatus: 'VERIFIED' },
      { name: 'Gamma Suspended Inst', slug: 'gamma-susp', institutionType: 'COLLEGE', status: 'SUSPENDED', verificationStatus: 'VERIFIED' }
    ]);

    await InstitutionMembership.create([
      { userId: placementHeadA._id, institutionId: instA._id, role: 'PLACEMENT_HEAD', status: 'ACTIVE', joinedAt: new Date() },
      { userId: studentA._id, institutionId: instA._id, role: 'STUDENT', status: 'ACTIVE', joinedAt: new Date() },
      { userId: studentB._id, institutionId: instB._id, role: 'STUDENT', status: 'ACTIVE', joinedAt: new Date() },
      { userId: suspendedStudent._id, institutionId: instA._id, role: 'STUDENT', status: 'ACTIVE', joinedAt: new Date() },
      { userId: invitedUser._id, institutionId: instA._id, role: 'STUDENT', status: 'INVITED' },
      { userId: uninvitedUser._id, institutionId: suspendedInst._id, role: 'STUDENT', status: 'INVITED' }
    ]);

    org1 = await RecruiterOrganization.create({
      companyName: 'Acme Robotics',
      slug: 'acme-robotics',
      verificationStatus: 'VERIFIED',
      organizationStatus: 'ACTIVE',
      createdBy: employerAdmin1._id
    });

    await RecruiterMembership.create([
      { organizationId: org1._id, userId: employerAdmin1._id, role: 'EMPLOYER_ADMIN', status: 'ACTIVE', joinedAt: new Date() },
      { organizationId: org1._id, userId: employerViewer1._id, role: 'EMPLOYER_VIEWER', status: 'ACTIVE', joinedAt: new Date() }
    ]);

    await CandidateVisibility.create([
      { userId: studentA._id, discoverability: 'RECRUITER_DISCOVERABLE', opportunityNotificationsEnabled: true },
      { userId: studentB._id, discoverability: 'RECRUITER_DISCOVERABLE', opportunityNotificationsEnabled: true },
      { userId: suspendedStudent._id, discoverability: 'RECRUITER_DISCOVERABLE', opportunityNotificationsEnabled: true },
      { userId: individualUser._id, discoverability: 'RECRUITER_DISCOVERABLE', opportunityNotificationsEnabled: true },
      { userId: invitedUser._id, discoverability: 'PRIVATE', opportunityNotificationsEnabled: true },
      { userId: uninvitedUser._id, discoverability: 'RECRUITER_DISCOVERABLE', opportunityNotificationsEnabled: true }
    ]);

    superToken = generateAccessToken(superAdmin);
    paNoRecruitToken = generateAccessToken(platformAdminNoRecruit);
    paWithRecruitToken = generateAccessToken(platformAdminWithRecruit);
    supportToken = generateAccessToken(platformSupport);
    phAToken = generateAccessToken(placementHeadA);
    studentAToken = generateAccessToken(studentA);
    individualToken = generateAccessToken(individualUser);
    invitedToken = generateAccessToken(invitedUser);
    empAdminToken = generateAccessToken(employerAdmin1);
    empViewerToken = generateAccessToken(employerViewer1);
  };

  before(async () => {
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }
    await mongoose.connect(TEST_DB_URI);
    await mongoose.connection.db.dropDatabase();
  });

  beforeEach(async () => {
    emailService.resetMailTransport();
    authService.clearAccountOtpRateTracking();
    await Promise.all([
      User.deleteMany({}),
      Institution.deleteMany({}),
      InstitutionMembership.deleteMany({}),
      OrganizationApplication.deleteMany({}),
      VerificationToken.deleteMany({}),
      Notification.deleteMany({}),
      RecruiterOrganization.deleteMany({}),
      RecruiterMembership.deleteMany({}),
      JobOpportunity.deleteMany({}),
      CandidateVisibility.deleteMany({}),
      CandidateInvitation.deleteMany({}),
      RecruitmentPipeline.deleteMany({})
    ]);
    await seedFixtures();
  });

  after(async () => {
    emailService.resetMailTransport();
    await mongoose.connection.db.dropDatabase();
    await mongoose.disconnect();
  });

  it('A1 (BUG-001): validates institution ObjectId strictly, accepts populated-ref invitation, and blocks duplicate/suspended/unknown accepts', async () => {
    // 1. Populated memberships list returns object institutionId
    const memRes = await request
      .get('/api/v1/users/me/memberships')
      .set('Authorization', `Bearer ${invitedToken}`);
    assert.equal(memRes.status, 200);
    const pendingMem = memRes.body.data.memberships.find((m) => m.status === 'INVITED');
    assert.ok(pendingMem && pendingMem.institutionId && typeof pendingMem.institutionId === 'object');
    const extractedId = String(pendingMem.institutionId._id);

    // 2. Interpolating "[object Object]" or malformed ID is caught cleanly by validateObjectId (400)
    const badRes = await request
      .post('/api/v1/institutions/%5Bobject%20Object%5D/memberships/accept')
      .set('Authorization', `Bearer ${invitedToken}`);
    assert.equal(badRes.status, 400);

    // 3. Valid acceptance transitions INVITED -> ACTIVE and increments tokenVersion
    const okRes = await request
      .post(`/api/v1/institutions/${extractedId}/memberships/accept`)
      .set('Authorization', `Bearer ${invitedToken}`);
    assert.equal(okRes.status, 200);
    assert.equal(okRes.body.data.membership.status, 'ACTIVE');

    const refreshedInvitedUser = await User.findById(invitedUser._id);
    assert.ok((refreshedInvitedUser.tokenVersion || 0) > (invitedUser.tokenVersion || 0));
    const refreshedInvitedToken = generateAccessToken(refreshedInvitedUser);

    // 4. Re-accepting an already ACTIVE membership returns 409 with refreshed token
    const dupRes = await request
      .post(`/api/v1/institutions/${extractedId}/memberships/accept`)
      .set('Authorization', `Bearer ${refreshedInvitedToken}`);
    assert.equal(dupRes.status, 409);

    // 5. Suspended institution invitation cannot be accepted (403)
    const suspRes = await request
      .post(`/api/v1/institutions/${suspendedInst._id}/memberships/accept`)
      .set('Authorization', `Bearer ${generateAccessToken(uninvitedUser)}`);
    assert.equal(suspRes.status, 403);

    // 6. User with no invitation in Inst B returns 404
    const noneRes = await request
      .post(`/api/v1/institutions/${instB._id}/memberships/accept`)
      .set('Authorization', `Bearer ${refreshedInvitedToken}`);
    assert.equal(noneRes.status, 404);
  });

  it('A2 (BUG-002): enforces complete role/scope policy across all /recruiter/* endpoints without spurious employer-membership 403s', async () => {
    // PLATFORM_SUPER_ADMIN can reach candidates, pipeline, shortlists, ai search, and org mgmt (with org context)
    assert.equal((await request.get('/api/v1/recruitment/recruiter/candidates').set('Authorization', `Bearer ${superToken}`)).status, 200);
    assert.equal((await request.get('/api/v1/recruitment/recruiter/pipeline').set('Authorization', `Bearer ${superToken}`)).status, 200);

    const shortNoOrg = await request
      .get('/api/v1/recruitment/recruiter/shortlists')
      .set('Authorization', `Bearer ${superToken}`);
    assert.equal(shortNoOrg.status, 200);
    assert.equal(shortNoOrg.body.data.requiresOrgSelection, true);

    const orgNoHdr = await request
      .get('/api/v1/recruitment/recruiter/organization')
      .set('Authorization', `Bearer ${superToken}`);
    assert.equal(orgNoHdr.status, 400);
    assert.equal(orgNoHdr.body.code, 'ORG_CONTEXT_REQUIRED');

    const orgWithHdr = await request
      .get('/api/v1/recruitment/recruiter/organization')
      .set('Authorization', `Bearer ${superToken}`)
      .set('X-Recruiter-Org-Id', org1._id.toString());
    assert.equal(orgWithHdr.status, 200);
    assert.equal(orgWithHdr.body.data.organization.companyName, 'Acme Robotics');

    const myOrgsSuper = await request
      .get('/api/v1/recruitment/recruiter/organizations/mine')
      .set('Authorization', `Bearer ${superToken}`);
    assert.equal(myOrgsSuper.status, 200);
    assert.ok(myOrgsSuper.body.data.organizations.some((o) => String(o.organization._id) === org1._id.toString()));

    // PLATFORM_ADMIN without recruitment perms -> 403; WITH recruitment perms -> allowed
    assert.equal((await request.get('/api/v1/recruitment/recruiter/candidates').set('Authorization', `Bearer ${paNoRecruitToken}`)).status, 403);
    assert.equal(
      (await request.get('/api/v1/recruitment/recruiter/organization').set('Authorization', `Bearer ${paNoRecruitToken}`).set('X-Recruiter-Org-Id', org1._id.toString())).status,
      403
    );
    assert.equal(
      (await request.get('/api/v1/recruitment/recruiter/organization').set('Authorization', `Bearer ${paWithRecruitToken}`).set('X-Recruiter-Org-Id', org1._id.toString())).status,
      200
    );

    // PLACEMENT_HEAD (Inst A): campus-scoped candidates & pipeline succeed; Inst B candidate IDOR & employer org mgmt denied cleanly
    const phCand = await request
      .get('/api/v1/recruitment/recruiter/candidates')
      .set('Authorization', `Bearer ${phAToken}`);
    assert.equal(phCand.status, 200);
    const returnedIds = phCand.body.data.candidates.map((c) => c.id);
    assert.ok(returnedIds.includes(studentA._id.toString()));
    assert.equal(returnedIds.includes(studentB._id.toString()), false);
    assert.equal(returnedIds.includes(individualUser._id.toString()), false);

    assert.equal(
      (await request.get(`/api/v1/recruitment/recruiter/candidates/${studentB._id}`).set('Authorization', `Bearer ${phAToken}`)).status,
      403
    );
    assert.equal(
      (await request.get('/api/v1/recruitment/recruiter/pipeline').set('Authorization', `Bearer ${phAToken}`)).status,
      200
    );
    const phOrg = await request
      .get('/api/v1/recruitment/recruiter/organization')
      .set('Authorization', `Bearer ${phAToken}`);
    assert.equal(phOrg.status, 403);

    // Employer admin & viewer read works; viewer write blocked; student/individual/support always 403
    assert.equal((await request.get('/api/v1/recruitment/recruiter/organization').set('Authorization', `Bearer ${empAdminToken}`)).status, 200);
    assert.equal((await request.get('/api/v1/recruitment/recruiter/organization').set('Authorization', `Bearer ${empViewerToken}`)).status, 200);
    assert.equal(
      (await request.patch('/api/v1/recruitment/recruiter/organization').set('Authorization', `Bearer ${empViewerToken}`).send({ industry: 'EdTech' })).status,
      403
    );
    for (const deniedToken of [studentAToken, individualToken, supportToken]) {
      assert.equal((await request.get('/api/v1/recruitment/recruiter/overview').set('Authorization', `Bearer ${deniedToken}`)).status, 403);
      assert.equal((await request.get('/api/v1/recruitment/recruiter/candidates').set('Authorization', `Bearer ${deniedToken}`)).status, 403);
    }
  });

  it('A3 (BUG-003): isolates opportunity publish notifications strictly across SELECTED_INSTITUTIONS, INVITATION_ONLY, PUBLIC, and SUSPENDED users', async () => {
    const deadline = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();

    // Case 1 & 3: Selected institution (Inst B only) -> Inst A student & Individual User receive ZERO notifications
    const oppInstB = await JobOpportunity.create({
      organizationId: org1._id,
      createdBy: employerAdmin1._id,
      title: 'Beta Exclusive Hardware Role',
      slug: 'beta-exclusive-hw',
      description: 'Campus exclusive role for Beta College',
      companyName: 'Acme Robotics',
      visibility: 'SELECTED_INSTITUTIONS',
      audienceScope: 'SELECTED_INSTITUTIONS',
      eligibleOrganizations: [instB._id],
      status: 'DRAFT',
      applicationDeadline: deadline
    });

    const pubInstB = await request
      .post(`/api/v1/recruitment/recruiter/opportunities/${oppInstB._id}/publish`)
      .set('Authorization', `Bearer ${empAdminToken}`);
    assert.equal(pubInstB.status, 200);

    const notifsInstB = await Notification.find({ resourceId: oppInstB._id }).lean();
    assert.equal(notifsInstB.length, 1);
    assert.equal(String(notifsInstB[0].recipientId), String(studentB._id));

    // Case 2: INVITATION_ONLY -> ONLY explicitly invited candidate receives notification
    const oppInviteOnly = await JobOpportunity.create({
      organizationId: org1._id,
      createdBy: employerAdmin1._id,
      title: 'Private Invited Architect',
      slug: 'private-invited-arch',
      description: 'Invite only role',
      companyName: 'Acme Robotics',
      visibility: 'INVITATION_ONLY',
      audienceScope: 'INVITATION_ONLY',
      status: 'DRAFT',
      applicationDeadline: deadline
    });
    await CandidateInvitation.create({
      organizationId: org1._id,
      opportunityId: oppInviteOnly._id,
      candidateId: invitedUser._id,
      sentBy: employerAdmin1._id,
      status: 'PENDING'
    });

    const pubInvite = await request
      .post(`/api/v1/recruitment/recruiter/opportunities/${oppInviteOnly._id}/publish`)
      .set('Authorization', `Bearer ${empAdminToken}`);
    assert.equal(pubInvite.status, 200);

    const notifsInvite = await Notification.find({ resourceId: oppInviteOnly._id }).lean();
    assert.equal(notifsInvite.length, 1);
    assert.equal(String(notifsInvite[0].recipientId), String(invitedUser._id));

    // Case 4, 5 & 6: PUBLIC opportunity -> active eligible users notified, SUSPENDED excluded, republish produces 0 duplicates
    const oppPublic = await JobOpportunity.create({
      organizationId: org1._id,
      createdBy: employerAdmin1._id,
      title: 'Public Platform Engineer',
      slug: 'public-platform-eng',
      description: 'Open to all active users',
      companyName: 'Acme Robotics',
      visibility: 'PUBLIC',
      audienceScope: 'PUBLIC',
      status: 'DRAFT',
      applicationDeadline: deadline
    });

    const pubPublic = await request
      .post(`/api/v1/recruitment/recruiter/opportunities/${oppPublic._id}/publish`)
      .set('Authorization', `Bearer ${empAdminToken}`);
    assert.equal(pubPublic.status, 200);

    const pubNotifs = await Notification.find({ resourceId: oppPublic._id }).lean();
    const recipientStrs = pubNotifs.map((n) => String(n.recipientId));
    assert.ok(recipientStrs.includes(String(studentA._id)));
    assert.ok(recipientStrs.includes(String(individualUser._id)));
    assert.equal(recipientStrs.includes(String(suspendedStudent._id)), false);

    // Unpublish and republish -> zero duplicates
    await request
      .post(`/api/v1/recruitment/recruiter/opportunities/${oppPublic._id}/unpublish`)
      .set('Authorization', `Bearer ${empAdminToken}`);
    await request
      .post(`/api/v1/recruitment/recruiter/opportunities/${oppPublic._id}/publish`)
      .set('Authorization', `Bearer ${empAdminToken}`);

    const afterRepublishCount = await Notification.countDocuments({ resourceId: oppPublic._id });
    assert.equal(afterRepublishCount, pubNotifs.length);
  });

  it('A5 (BUG-005), A6 (BUG-007) & A7: preserves tpo separation, blocks unsafe avatarUrl protocols, rejects EMPLOYER in institution approval, and persists OTP rate limit', async () => {
    // A5: canonical role normalization
    assert.equal(rbac.normalizeInstitutionRole('tpo'), 'INSTITUTION_MODERATOR');
    assert.equal(rbac.normalizeInstitutionRole('PLACEMENT_HEAD'), 'PLACEMENT_HEAD');
    assert.equal(rbac.normalizeInstitutionRole('placement_head'), 'PLACEMENT_HEAD');

    // A6: avatarUrl protocol enforcement
    for (const unsafeUrl of ['javascript:alert(1)', 'data:text/html,<script>alert(1)</script>', 'ftp://example.com/a.png']) {
      const badAvatar = await request
        .patch('/api/v1/users/me')
        .set('Authorization', `Bearer ${individualToken}`)
        .send({ avatarUrl: unsafeUrl });
      assert.equal(badAvatar.status, 400);
    }

    const okAvatar = await request
      .patch('/api/v1/users/me')
      .set('Authorization', `Bearer ${individualToken}`)
      .send({ avatarUrl: 'https://cdn.spaceone.edu/avatars/user1.png' });
    assert.equal(okAvatar.status, 200);
    assert.equal(okAvatar.body.data.user.avatarUrl, 'https://cdn.spaceone.edu/avatars/user1.png');

    const clearAvatar = await request
      .patch('/api/v1/users/me')
      .set('Authorization', `Bearer ${individualToken}`)
      .send({ avatarUrl: '' });
    assert.equal(clearAvatar.status, 200);
    assert.equal(clearAvatar.body.data.user.avatarUrl, '');

    // A7.1: EMPLOYER application cannot be approved via institution approval endpoint
    const empApp = await OrganizationApplication.create({
      organizationName: 'Direct Employer Corp',
      officialEmail: 'hr@directemp.test',
      organizationType: 'EMPLOYER',
      applicationCategory: 'EMPLOYER',
      contactPersonName: 'HR Lead',
      contactEmail: 'hr@directemp.test',
      status: 'PENDING'
    });
    const wrongApprove = await request
      .post(`/api/v1/admin/organization-applications/${empApp._id}/approve`)
      .set('Authorization', `Bearer ${superToken}`)
      .send({});
    assert.equal(wrongApprove.status, 400);

    // A7.2: Persistent MongoDB OTP rate limit survives in-memory cache clearing
    emailService.setMailTransport(async () => ({ messageId: '<otp@phasea.test>' }));
    const reg = await request.post('/api/v1/auth/register').send({
      name: 'Rate User',
      email: 'rate-persist@phasea.test',
      password: 'Password123!'
    });
    assert.equal(reg.status, 201);
    const rateUser = await User.findOne({ email: 'rate-persist@phasea.test' });
    const rateToken = reg.body.data.accessToken;

    for (let i = 0; i < 4; i += 1) {
      await VerificationToken.updateMany(
        { userId: rateUser._id, purpose: 'EMAIL_VERIFICATION' },
        { $set: { lastSentAt: new Date(Date.now() - 61 * 1000) } }
      );
      const resendRes = await request
        .post('/api/v1/auth/request-email-verification')
        .set('Authorization', `Bearer ${rateToken}`)
        .send({});
      assert.equal(resendRes.status, 200);
    }

    // Even after clearing in-memory structures, DB persistence enforces the 5/15m cap
    authService.clearAccountOtpRateTracking();
    await VerificationToken.updateMany(
      { userId: rateUser._id, purpose: 'EMAIL_VERIFICATION' },
      { $set: { lastSentAt: new Date(Date.now() - 61 * 1000) } }
    );
    const sixthTry = await request
      .post('/api/v1/auth/request-email-verification')
      .set('Authorization', `Bearer ${rateToken}`)
      .send({});
    assert.equal(sixthTry.status, 429);
    assert.equal(sixthTry.body.code, 'OTP_ACCOUNT_RATE_LIMITED');
  });
});
