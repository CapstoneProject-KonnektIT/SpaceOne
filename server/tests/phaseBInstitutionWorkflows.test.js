const { describe, it, before, after, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const supertest = require('supertest');
const { resolveTestDbUri } = require('./helpers/testDbUri');

const TEST_DB_URI = resolveTestDbUri('phase_b_workflows');

process.env.NODE_ENV = 'test';
process.env.JWT_ACCESS_SECRET = 'test-jwt-secret-min-32-chars-for-testing';

const app = require('../src/app');
const request = supertest(app);

const {
  User,
  Institution,
  InstitutionMembership,
  Department,
  VerificationToken,
  Notification,
  Tenant,
  Course
} = require('../src/models');
const OrganizationApplication = require('../src/modules/identity/models/OrganizationApplication');
const AuditLog = require('../src/modules/rbac/models/AuditLog');
const emailService = require('../src/modules/identity/services/emailService');
const { generateAccessToken } = require('../src/utils/tokenUtils');

describe('Phase B Regression Suite — B1 through B5 Institution & Organization Workflows', () => {
  let superAdmin;
  let superToken;
  let instA;
  let instB;
  let adminA;
  let adminAToken;
  let teacherA;
  let outsiderAdminB;
  let outsiderBToken;
  let targetStudent;
  let studentToken;

  before(async () => {
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }
    await mongoose.connect(TEST_DB_URI);
    await mongoose.connection.db.dropDatabase();
  });

  beforeEach(async () => {
    emailService.resetMailTransport();
    await Promise.all([
      User.deleteMany({}),
      Institution.deleteMany({}),
      InstitutionMembership.deleteMany({}),
      Department.deleteMany({}),
      OrganizationApplication.deleteMany({}),
      VerificationToken.deleteMany({}),
      Notification.deleteMany({}),
      Tenant.deleteMany({}),
      Course.deleteMany({}),
      AuditLog.collection.deleteMany({})
    ]);

    const passwordHash = await User.hashPassword('Password123!');
    [superAdmin, adminA, teacherA, outsiderAdminB, targetStudent] = await User.create([
      {
        name: 'Super Admin B',
        email: 'superb@spaceone.edu',
        passwordHash,
        platformRole: 'PLATFORM_SUPER_ADMIN',
        status: 'ACTIVE',
        isEmailVerified: true
      },
      {
        name: 'Admin A',
        email: 'admin.a@univ-a.edu',
        passwordHash,
        platformRole: 'USER',
        status: 'ACTIVE',
        isEmailVerified: true
      },
      {
        name: 'Teacher A',
        email: 'teacher.a@univ-a.edu',
        passwordHash,
        platformRole: 'USER',
        status: 'ACTIVE',
        isEmailVerified: true
      },
      {
        name: 'Admin B',
        email: 'admin.b@univ-b.edu',
        passwordHash,
        platformRole: 'USER',
        status: 'ACTIVE',
        isEmailVerified: true
      },
      {
        name: 'Student Candidate',
        email: 'student.b@spaceone.edu',
        passwordHash,
        platformRole: 'USER',
        status: 'ACTIVE',
        isEmailVerified: true
      }
    ]);

    [instA, instB] = await Institution.create([
      {
        name: 'University Alpha',
        slug: 'university-alpha',
        institutionType: 'UNIVERSITY',
        status: 'ACTIVE',
        verificationStatus: 'VERIFIED'
      },
      {
        name: 'University Beta',
        slug: 'university-beta',
        institutionType: 'COLLEGE',
        status: 'ACTIVE',
        verificationStatus: 'VERIFIED'
      }
    ]);

    await InstitutionMembership.create([
      {
        userId: adminA._id,
        institutionId: instA._id,
        role: 'INSTITUTION_ADMIN',
        status: 'ACTIVE',
        joinedAt: new Date()
      },
      {
        userId: teacherA._id,
        institutionId: instA._id,
        role: 'INSTITUTION_TEACHER',
        status: 'ACTIVE',
        joinedAt: new Date()
      },
      {
        userId: outsiderAdminB._id,
        institutionId: instB._id,
        role: 'INSTITUTION_ADMIN',
        status: 'ACTIVE',
        joinedAt: new Date()
      }
    ]);

    superToken = generateAccessToken(superAdmin);
    adminAToken = generateAccessToken(adminA);
    outsiderBToken = generateAccessToken(outsiderAdminB);
    studentToken = generateAccessToken(targetStudent);
  });

  afterEach(() => {
    emailService.resetMailTransport();
  });

  after(async () => {
    await mongoose.connection.db.dropDatabase();
    await mongoose.disconnect();
  });

  it('B1 & B2: enforces official email OTP before application, supports NEEDS_INFO -> response -> idempotent approval DTOs', async () => {
    const sentMails = [];
    emailService.setMailTransport(async (mail) => {
      sentMails.push(mail);
      return { messageId: `<b-mail-${sentMails.length}@spaceone.edu>` };
    });

    // 1. Submitting without verifying official email OTP is rejected
    const unverifiedRes = await request.post('/api/v1/institutions/applications').send({
      organizationName: 'Gamma Institute',
      organizationType: 'COLLEGE',
      officialEmail: 'registrar@gamma.edu',
      contactPersonName: 'Dr. Rao',
      contactEmail: 'rao@gamma.edu',
      contactNumber: '+91-9800001122',
      expectedUserCount: 450
    });
    assert.equal(unverifiedRes.status, 400);
    assert.equal(unverifiedRes.body.code, 'OFFICIAL_EMAIL_NOT_VERIFIED');

    // 2. Send official email OTP and capture 6-digit code
    const sendOtpRes = await request.post('/api/v1/institutions/applications/otp/send').send({
      officialEmail: 'registrar@gamma.edu',
      organizationName: 'Gamma Institute'
    });
    assert.equal(sendOtpRes.status, 200);
    assert.ok(/^\d{6}$/.test(sendOtpRes.body.data.devOtp));
    assert.ok(sentMails.length >= 1);

    // 3. Wrong OTP fails (400), valid OTP verifies
    const badOtp = sendOtpRes.body.data.devOtp === '000000' ? '111111' : '000000';
    const failVerify = await request.post('/api/v1/institutions/applications/otp/verify').send({
      officialEmail: 'registrar@gamma.edu',
      otp: badOtp
    });
    assert.equal(failVerify.status, 400);

    const okVerify = await request.post('/api/v1/institutions/applications/otp/verify').send({
      officialEmail: 'registrar@gamma.edu',
      otp: sendOtpRes.body.data.devOtp
    });
    assert.equal(okVerify.status, 200);
    assert.equal(okVerify.body.data.verified, true);

    // 4. Verified submit creates PENDING application with contactNumber & expectedUserCount
    const submitRes = await request.post('/api/v1/institutions/applications').send({
      organizationName: 'Gamma Institute',
      organizationType: 'COLLEGE',
      officialEmail: 'registrar@gamma.edu',
      contactPersonName: 'Dr. Rao',
      contactEmail: 'rao@gamma.edu',
      contactNumber: '+91-9800001122',
      expectedUserCount: 450
    });
    assert.equal(submitRes.status, 201);
    const appId = submitRes.body.data.application._id;
    assert.equal(submitRes.body.data.application.status, 'PENDING');
    assert.equal(submitRes.body.data.application.officialEmailVerified, true);
    assert.equal(submitRes.body.data.application.contactNumber, '+91-9800001122');
    assert.equal(submitRes.body.data.application.expectedUserCount, 450);

    // 5. Super Admin transitions PENDING -> UNDER_REVIEW
    const reviewRes = await request
      .patch(`/api/v1/admin/organization-applications/${appId}/review`)
      .set('Authorization', `Bearer ${superToken}`)
      .send({ status: 'UNDER_REVIEW', internalNote: 'Review started' });
    assert.equal(reviewRes.status, 200);
    assert.equal(reviewRes.body.data.application.status, 'UNDER_REVIEW');

    // 6. Super Admin requests additional info -> NEEDS_INFO + email notification
    const mailCountBeforeReq = sentMails.length;
    const reqInfoRes = await request
      .post(`/api/v1/admin/organization-applications/${appId}/request-info`)
      .set('Authorization', `Bearer ${superToken}`)
      .send({ requestNote: 'Please attach AICTE accreditation certificate ID.' });
    assert.equal(reqInfoRes.status, 200);
    assert.equal(reqInfoRes.body.data.application.status, 'NEEDS_INFO');
    assert.ok(sentMails.length > mailCountBeforeReq);

    // 7. Applicant checks status and submits requested info -> returns to UNDER_REVIEW
    const statusRes = await request
      .get('/api/v1/institutions/applications/status')
      .query({ officialEmail: 'registrar@gamma.edu' });
    assert.equal(statusRes.status, 200);
    assert.equal(statusRes.body.data.application.status, 'NEEDS_INFO');
    assert.match(statusRes.body.data.application.additionalInfoRequestNote, /AICTE/);

    const respondRes = await request
      .post(`/api/v1/institutions/applications/${appId}/respond`)
      .send({
        officialEmail: 'registrar@gamma.edu',
        responseNote: 'Accreditation ID AICTE-2026-9988 verified under university trust charter.'
      });
    assert.equal(respondRes.status, 200);
    assert.equal(respondRes.body.data.application.status, 'UNDER_REVIEW');
    assert.match(respondRes.body.data.application.additionalInfoResponse, /AICTE-2026-9988/);

    // 8. Approve application -> provisions Institution + Tenant + Admin without exposing setupToken, retry is idempotent
    const approveRes = await request
      .post(`/api/v1/admin/organization-applications/${appId}/approve`)
      .set('Authorization', `Bearer ${superToken}`)
      .send({ internalNote: 'Verified docs' });
    assert.equal(approveRes.status, 200);
    assert.equal(approveRes.body.data.alreadyProvisioned, false);
    assert.ok(approveRes.body.data.institution._id);
    assert.equal(approveRes.body.data.provisionedAdmin.user.email, 'rao@gamma.edu');
    assert.equal('setupToken' in approveRes.body.data.provisionedAdmin, false);

    const retryApprove = await request
      .post(`/api/v1/admin/organization-applications/${appId}/approve`)
      .set('Authorization', `Bearer ${superToken}`)
      .send({});
    assert.equal(retryApprove.status, 200);
    assert.equal(retryApprove.body.data.alreadyProvisioned, true);
  });

  it('B3: manages Institution Departments CRUD with unique code/name, tenant isolation, and membership/course binding', async () => {
    // 1. Create department in Inst A
    const createRes = await request
      .post(`/api/v1/admin/institutions/${instA._id}/departments`)
      .set('Authorization', `Bearer ${adminAToken}`)
      .send({
        name: 'Computer Science & Engineering',
        code: 'cse',
        description: 'Core CS program',
        headUserId: teacherA._id
      });
    assert.equal(createRes.status, 201);
    const dept = createRes.body.data.department;
    assert.equal(dept.code, 'CSE');
    assert.equal(String(dept.headUserId._id), String(teacherA._id));

    // 2. Duplicate code or case-insensitive name in same institution returns 409
    const dupRes = await request
      .post(`/api/v1/admin/institutions/${instA._id}/departments`)
      .set('Authorization', `Bearer ${adminAToken}`)
      .send({
        name: 'computer science & engineering',
        code: 'CS2'
      });
    assert.equal(dupRes.status, 409);

    // 3. Cross-tenant head assignment (Admin B is not in Inst A) is rejected (400)
    const crossHeadRes = await request
      .post(`/api/v1/admin/institutions/${instA._id}/departments`)
      .set('Authorization', `Bearer ${adminAToken}`)
      .send({
        name: 'Mechanical Engineering',
        code: 'MECH',
        headUserId: outsiderAdminB._id
      });
    assert.equal(crossHeadRes.status, 400);

    // 4. Cross-tenant admin B cannot read or mutate Inst A departments (403)
    const crossListRes = await request
      .get(`/api/v1/admin/institutions/${instA._id}/departments`)
      .set('Authorization', `Bearer ${outsiderBToken}`);
    assert.equal(crossListRes.status, 403);

    const crossEditRes = await request
      .patch(`/api/v1/admin/institutions/${instA._id}/departments/${dept._id}`)
      .set('Authorization', `Bearer ${outsiderBToken}`)
      .send({ name: 'Hijacked Dept' });
    assert.equal(crossEditRes.status, 403);

    // 5. Link course in Inst A to Inst A department succeeds; linking Inst B course to Inst A dept fails (404)
    const okCourseRes = await request
      .post('/api/courses')
      .set('Authorization', `Bearer ${adminAToken}`)
      .send({
        title: 'Algorithms I',
        scope: 'institution',
        institutionId: instA._id,
        departmentId: dept._id
      });
    assert.equal(okCourseRes.status, 201);
    assert.equal(String(okCourseRes.body.data.departmentId), String(dept._id));

    const badCourseRes = await request
      .post('/api/courses')
      .set('Authorization', `Bearer ${outsiderBToken}`)
      .send({
        title: 'Cross-Tenant Algorithms',
        scope: 'institution',
        institutionId: instB._id,
        departmentId: dept._id
      });
    assert.equal(badCourseRes.status, 404);

    // 6. List departments includes live courseCount, and DELETE archives rather than destroying referenced dept
    const listRes = await request
      .get(`/api/v1/admin/institutions/${instA._id}/departments`)
      .set('Authorization', `Bearer ${adminAToken}`);
    assert.equal(listRes.status, 200);
    assert.equal(listRes.body.data.departments.length, 1);
    assert.equal(listRes.body.data.departments[0].courseCount, 1);

    const archiveRes = await request
      .delete(`/api/v1/admin/institutions/${instA._id}/departments/${dept._id}`)
      .set('Authorization', `Bearer ${adminAToken}`);
    assert.equal(archiveRes.status, 200);
    assert.equal(archiveRes.body.data.deletionMode, 'archived');
  });

  it('B4: sends invitation notification + email with 7-day expiry, supports resend & revoke, and blocks expired accept', async () => {
    const mails = [];
    emailService.setMailTransport(async (mail) => {
      mails.push(mail);
      return { messageId: `<inv-${mails.length}@spaceone.edu>` };
    });

    const deptRes = await request
      .post(`/api/v1/admin/institutions/${instA._id}/departments`)
      .set('Authorization', `Bearer ${adminAToken}`)
      .send({ name: 'Placement Cell', code: 'TPO' });
    assert.equal(deptRes.status, 201);
    const deptId = deptRes.body.data.department._id;

    // 1. Invite as PLACEMENT_HEAD with department + batch
    const inviteRes = await request
      .post(`/api/v1/admin/institutions/${instA._id}/members`)
      .set('Authorization', `Bearer ${adminAToken}`)
      .send({
        email: targetStudent.email,
        role: 'PLACEMENT_HEAD',
        status: 'INVITED',
        departmentId: deptId,
        batch: '2026'
      });
    assert.equal(inviteRes.status, 201);
    const memId = inviteRes.body.data.membership._id;
    assert.equal(inviteRes.body.data.membership.role, 'PLACEMENT_HEAD');
    assert.ok(inviteRes.body.data.membership.invitationExpiresAt);

    // Verify INSTITUTION_INVITATION notification and email dispatched
    const notif = await Notification.findOne({
      recipientId: targetStudent._id,
      type: 'INSTITUTION_INVITATION'
    }).lean();
    assert.ok(notif);
    assert.equal(notif.actionUrl, '/profile?tab=institutions');
    assert.equal(mails.length, 1);

    // 2. Resend invitation refreshes expiry and sends second email
    const resendRes = await request
      .post(`/api/v1/admin/institutions/${instA._id}/members/${memId}/resend-invite`)
      .set('Authorization', `Bearer ${adminAToken}`);
    assert.equal(resendRes.status, 200);
    assert.equal(mails.length, 2);

    // 3. Simulate expiration -> accept is rejected with 400
    await InstitutionMembership.updateOne(
      { _id: memId },
      { $set: { invitationExpiresAt: new Date(Date.now() - 60 * 1000) } }
    );
    const expiredAccept = await request
      .post(`/api/v1/institutions/${instA._id}/memberships/accept`)
      .set('Authorization', `Bearer ${studentToken}`);
    assert.equal(expiredAccept.status, 400);

    // 4. Refresh expiry and revoke -> membership moves to WITHDRAWN and cannot be accepted
    await InstitutionMembership.updateOne(
      { _id: memId },
      { $set: { invitationExpiresAt: new Date(Date.now() + 86400 * 1000) } }
    );
    const revokeRes = await request
      .post(`/api/v1/admin/institutions/${instA._id}/members/${memId}/revoke-invite`)
      .set('Authorization', `Bearer ${adminAToken}`)
      .send({ reason: 'Role reassigned' });
    assert.equal(revokeRes.status, 200);
    assert.equal(revokeRes.body.data.membership.status, 'WITHDRAWN');

    const revokedAccept = await request
      .post(`/api/v1/institutions/${instA._id}/memberships/accept`)
      .set('Authorization', `Bearer ${studentToken}`);
    assert.equal(revokedAccept.status, 400);
  });

  it('B5: reconciles linked Tenant lifecycle with Institution and validates malformed ObjectIds cleanly across routes', async () => {
    // 1. Admin creates institution -> linked Tenant is automatically created with institutionId
    const createInstRes = await request
      .post('/api/v1/admin/institutions')
      .set('Authorization', `Bearer ${superToken}`)
      .send({
        name: 'Sync Technical University',
        slug: 'sync-tech-univ',
        institutionType: 'UNIVERSITY',
        officialEmail: 'office@synctech.edu'
      });
    assert.equal(createInstRes.status, 201);
    const createdInstId = createInstRes.body.data.institution._id;

    let linkedTenant = await Tenant.findOne({ institutionId: createdInstId }).lean();
    assert.ok(linkedTenant);
    assert.equal(linkedTenant.slug, 'sync-tech-univ');
    assert.equal(linkedTenant.status, 'active');

    // 2. Suspend institution -> linked Tenant status syncs to suspended
    const suspendRes = await request
      .post(`/api/v1/admin/institutions/${createdInstId}/suspend`)
      .set('Authorization', `Bearer ${superToken}`)
      .send({ confirm: true, reason: 'Compliance audit hold' });
    assert.equal(suspendRes.status, 200);

    linkedTenant = await Tenant.findOne({ institutionId: createdInstId }).lean();
    assert.equal(linkedTenant.status, 'suspended');

    // 3. Institution detail returns linkedTenantId
    const detailRes = await request
      .get(`/api/v1/admin/institutions/${createdInstId}`)
      .set('Authorization', `Bearer ${superToken}`);
    assert.equal(detailRes.status, 200);
    assert.equal(detailRes.body.data.linkedTenantId, String(linkedTenant._id));

    // 4. Malformed ObjectIds return HTTP 400 cleanly instead of Mongoose CastError 500
    assert.equal(
      (await request.get('/api/courses/not-an-id').set('Authorization', `Bearer ${studentToken}`)).status,
      400
    );
    assert.equal(
      (await request.get('/api/exams/not-an-id').set('Authorization', `Bearer ${studentToken}`)).status,
      400
    );
    assert.equal(
      (
        await request
          .get('/api/v1/ai/conversations/not-an-id')
          .set('Authorization', `Bearer ${studentToken}`)
      ).status,
      400
    );
    assert.equal(
      (
        await request
          .get('/api/v1/coding/submissions/not-an-id')
          .set('Authorization', `Bearer ${studentToken}`)
      ).status,
      400
    );
  });
});
