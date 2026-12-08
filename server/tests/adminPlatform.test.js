const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const supertest = require('supertest');
const { resolveTestDbUri } = require('./helpers/testDbUri');

const TEST_DB_URI = resolveTestDbUri('admin_platform');

process.env.JWT_ACCESS_SECRET = 'test-jwt-secret-min-32-chars-for-testing';
process.env.NODE_ENV = 'test';

const app = require('../src/app');
const request = supertest(app);

const {
  User,
  Institution,
  InstitutionMembership,
  RefreshSession,
  AuditLog,
  PlatformSetting,
  Tenant,
  UserTenant,
  DocumentType,
  TenantDocument,
  Course
} = require('../src/models');
const { Exam, Enrollment } = require('../src/modules/learning/models');
const { Problem: CodingProblem } = require('../src/modules/coding/models');
const { requireTenantMembership, requireTenantRole } = require('../src/middleware/roleMiddleware');
const rbacService = require('../src/modules/rbac/rbacService');
const { generateAccessToken, generateRefreshToken, hashToken, getRefreshTokenExpiresAt } = require('../src/utils/tokenUtils');

describe('SpaceOne Platform Administration Center — Comprehensive Full-Stack RBAC & API Suite', () => {
  let superAdmin;
  let platformAdmin1;
  let platformAdmin2;
  let platformSupport;
  let instAAdmin;
  let instBAdmin;
  let teacherA1;
  let teacherA2;
  let moderatorA;
  let studentA;
  let individualUser;
  let instA;
  let instB;
  let tenantA;
  let tenantB;
  let docType;
  let docA;
  let docB;

  let superAdminToken;
  let platformAdmin1Token;
  let platformSupportToken;
  let instAAdminToken;
  let instBAdminToken;
  let teacherA1Token;
  let teacherA2Token;
  let moderatorAToken;
  let studentAToken;
  let individualToken;

  before(async () => {
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }
    await mongoose.connect(TEST_DB_URI);
    await mongoose.connection.db.dropDatabase();

    const hash = await User.hashPassword('Password123!');

    [
      superAdmin,
      platformAdmin1,
      platformAdmin2,
      platformSupport,
      instAAdmin,
      instBAdmin,
      teacherA1,
      teacherA2,
      moderatorA,
      studentA,
      individualUser
    ] = await User.create([
      { name: 'Super Admin', email: 'super@center.test', passwordHash: hash, platformRole: 'PLATFORM_SUPER_ADMIN', status: 'ACTIVE', isEmailVerified: true },
      { name: 'Platform Admin One', email: 'padmin1@center.test', passwordHash: hash, platformRole: 'PLATFORM_ADMIN', status: 'ACTIVE', isEmailVerified: true },
      { name: 'Platform Admin Two', email: 'padmin2@center.test', passwordHash: hash, platformRole: 'PLATFORM_ADMIN', status: 'ACTIVE', isEmailVerified: true },
      { name: 'Platform Support', email: 'support@center.test', passwordHash: hash, platformRole: 'PLATFORM_SUPPORT', status: 'ACTIVE', isEmailVerified: true },
      { name: 'Inst A Admin', email: 'instadmin-a@center.test', passwordHash: hash, platformRole: 'USER', status: 'ACTIVE', isEmailVerified: true },
      { name: 'Inst B Admin', email: 'instadmin-b@center.test', passwordHash: hash, platformRole: 'USER', status: 'ACTIVE', isEmailVerified: true },
      { name: 'Teacher A1', email: 'teacher-a1@center.test', passwordHash: hash, platformRole: 'USER', status: 'ACTIVE', isEmailVerified: true },
      { name: 'Teacher A2', email: 'teacher-a2@center.test', passwordHash: hash, platformRole: 'USER', status: 'ACTIVE', isEmailVerified: true },
      { name: 'Moderator A', email: 'mod-a@center.test', passwordHash: hash, platformRole: 'USER', status: 'ACTIVE', isEmailVerified: true },
      { name: 'Student A', email: 'student-a@center.test', passwordHash: hash, platformRole: 'USER', status: 'ACTIVE', isEmailVerified: true },
      { name: 'Individual User', email: 'solo@center.test', passwordHash: hash, platformRole: 'USER', status: 'ACTIVE', isEmailVerified: false }
    ]);

    [instA, instB] = await Institution.create([
      { name: 'Alpha University', slug: 'alpha-univ', institutionType: 'UNIVERSITY', status: 'ACTIVE', verificationStatus: 'PENDING' },
      { name: 'Beta College', slug: 'beta-college', institutionType: 'COLLEGE', status: 'ACTIVE', verificationStatus: 'PENDING' }
    ]);

    await InstitutionMembership.create([
      { userId: instAAdmin._id, institutionId: instA._id, role: 'INSTITUTION_ADMIN', status: 'ACTIVE', joinedAt: new Date() },
      { userId: instBAdmin._id, institutionId: instB._id, role: 'INSTITUTION_ADMIN', status: 'ACTIVE', joinedAt: new Date() },
      { userId: teacherA1._id, institutionId: instA._id, role: 'INSTITUTION_TEACHER', status: 'ACTIVE', joinedAt: new Date() },
      { userId: teacherA2._id, institutionId: instA._id, role: 'INSTITUTION_TEACHER', status: 'ACTIVE', joinedAt: new Date() },
      { userId: moderatorA._id, institutionId: instA._id, role: 'INSTITUTION_MODERATOR', status: 'ACTIVE', joinedAt: new Date() },
      { userId: studentA._id, institutionId: instA._id, role: 'STUDENT', status: 'ACTIVE', joinedAt: new Date() }
    ]);

    // Linked tenants & verification documents for multi-tenant document testing
    [tenantA, tenantB] = await Tenant.create([
      { name: 'Alpha University', slug: 'alpha-univ', tenantType: 'university', status: 'active' },
      { name: 'Beta College', slug: 'beta-college', tenantType: 'college', status: 'active' }
    ]);
    await UserTenant.create([
      { userId: instAAdmin._id, tenantId: tenantA._id, role: 'tenantAdmin', membershipStatus: 'active' },
      { userId: moderatorA._id, tenantId: tenantA._id, role: 'tpo', membershipStatus: 'active' },
      { userId: instBAdmin._id, tenantId: tenantB._id, role: 'tenantAdmin', membershipStatus: 'active' }
    ]);
    docType = await DocumentType.create({ name: 'Accreditation Certificate', key: 'accreditation-cert', scope: 'platform', isActive: true });
    [docA, docB] = await TenantDocument.create([
      { tenantId: tenantA._id, documentTypeId: docType._id, fileReference: 'https://files.example.com/a.pdf', uploadedBy: instAAdmin._id, verificationStatus: 'pending' },
      { tenantId: tenantB._id, documentTypeId: docType._id, fileReference: 'https://files.example.com/b.pdf', uploadedBy: instBAdmin._id, verificationStatus: 'pending' }
    ]);

    superAdminToken = generateAccessToken(superAdmin);
    platformAdmin1Token = generateAccessToken(platformAdmin1);
    platformSupportToken = generateAccessToken(platformSupport);
    instAAdminToken = generateAccessToken(instAAdmin);
    instBAdminToken = generateAccessToken(instBAdmin);
    teacherA1Token = generateAccessToken(teacherA1);
    teacherA2Token = generateAccessToken(teacherA2);
    moderatorAToken = generateAccessToken(moderatorA);
    studentAToken = generateAccessToken(studentA);
    individualToken = generateAccessToken(individualUser);
  });

  after(async () => {
    await mongoose.connection.db.dropDatabase();
    await mongoose.disconnect();
  });

  it('1. Scenario 1 & Super Admin Wildcard: Super Admin accesses all implemented administration sections and future registered permissions while respecting account status', async () => {
    const endpoints = [
      '/api/v1/admin/dashboard/overview',
      '/api/v1/admin/dashboard/activity?days=30',
      '/api/v1/admin/dashboard/module-statistics',
      '/api/v1/admin/users',
      `/api/v1/admin/users/${studentA._id}`,
      '/api/v1/admin/roles',
      '/api/v1/admin/roles/PLATFORM_SUPER_ADMIN',
      '/api/v1/admin/permissions',
      '/api/v1/admin/permissions/matrix',
      '/api/v1/admin/permissions/usage',
      '/api/v1/admin/institutions',
      `/api/v1/admin/institutions/${instA._id}`,
      '/api/v1/admin/memberships',
      '/api/v1/admin/documents',
      '/api/v1/admin/learning/overview',
      '/api/v1/admin/assessments/overview',
      '/api/v1/admin/coding/overview',
      '/api/v1/coding/admin/quota',
      '/api/v1/admin/security/events',
      '/api/v1/admin/sessions',
      '/api/v1/admin/audit-logs',
      '/api/v1/admin/integrations',
      '/api/v1/admin/settings'
    ];

    for (const ep of endpoints) {
      const res = await request.get(ep).set('Authorization', `Bearer ${superAdminToken}`);
      assert.equal(res.status, 200, `Expected 200 for Super Admin on ${ep}, got ${res.status}`);
      assert.equal(res.body.success, true);
    }

    // Wildcard automatically authorizes future registered permissions for ACTIVE Super Admin
    assert.equal(await rbacService.hasPermission(superAdmin, 'future_module:new_permission'), true);

    // Suspended Super Admin MUST NEVER pass wildcard
    const suspendedSuper = { ...superAdmin.toObject(), status: 'SUSPENDED' };
    assert.equal(await rbacService.hasPermission(suspendedSuper, 'platform:manage_settings'), false);
  });

  it('2. Scenario 2: Platform Support can read support views but receives 403 when attempting to change roles, suspend users, or edit settings', async () => {
    assert.equal((await request.get('/api/v1/admin/dashboard/overview').set('Authorization', `Bearer ${platformSupportToken}`)).status, 200);
    assert.equal((await request.get('/api/v1/admin/users').set('Authorization', `Bearer ${platformSupportToken}`)).status, 200);
    assert.equal((await request.get('/api/v1/admin/security/events').set('Authorization', `Bearer ${platformSupportToken}`)).status, 200);
    assert.equal((await request.get('/api/v1/admin/audit-logs').set('Authorization', `Bearer ${platformSupportToken}`)).status, 200);

    // Forbidden mutations
    assert.equal(
      (
        await request
          .post(`/api/v1/admin/users/${individualUser._id}/platform-role`)
          .set('Authorization', `Bearer ${platformSupportToken}`)
          .send({ platformRole: 'PLATFORM_ADMIN', confirm: true, reason: 'Unauthorized attempt' })
      ).status,
      403
    );
    assert.equal(
      (
        await request
          .post(`/api/v1/admin/users/${individualUser._id}/suspend`)
          .set('Authorization', `Bearer ${platformSupportToken}`)
          .send({ confirm: true, reason: 'Support cannot suspend' })
      ).status,
      403
    );
    assert.equal(
      (
        await request
          .patch('/api/v1/admin/settings')
          .set('Authorization', `Bearer ${platformSupportToken}`)
          .send({ maintenanceMode: true })
      ).status,
      403
    );
  });

  it('3. Scenario 3: Institution Admin can manage own institution only, receives 403 on another institution, and cannot promote to INSTITUTION_ADMIN', async () => {
    // Own institution allowed
    const ownDetail = await request
      .get(`/api/v1/admin/institutions/${instA._id}`)
      .set('Authorization', `Bearer ${instAAdminToken}`);
    assert.equal(ownDetail.status, 200);
    assert.equal(ownDetail.body.data.institution.slug, 'alpha-univ');

    const ownPatch = await request
      .patch(`/api/v1/admin/institutions/${instA._id}`)
      .set('Authorization', `Bearer ${instAAdminToken}`)
      .send({ description: 'Updated by Inst A Admin' });
    assert.equal(ownPatch.status, 200);

    // Cross-institution denied (403)
    assert.equal(
      (await request.get(`/api/v1/admin/institutions/${instB._id}`).set('Authorization', `Bearer ${instAAdminToken}`)).status,
      403
    );
    assert.equal(
      (
        await request
          .patch(`/api/v1/admin/institutions/${instB._id}`)
          .set('Authorization', `Bearer ${instAAdminToken}`)
          .send({ description: 'Cross-tenant attack' })
      ).status,
      403
    );
    assert.equal(
      (
        await request
          .post(`/api/v1/admin/institutions/${instB._id}/members`)
          .set('Authorization', `Bearer ${instAAdminToken}`)
          .send({ email: 'solo@center.test', role: 'STUDENT' })
      ).status,
      403
    );

    // Cannot promote to INSTITUTION_ADMIN without platform admin authority
    const escalRes = await request
      .post(`/api/v1/admin/institutions/${instA._id}/members`)
      .set('Authorization', `Bearer ${instAAdminToken}`)
      .send({ email: 'solo@center.test', role: 'INSTITUTION_ADMIN', status: 'ACTIVE' });
    assert.equal(escalRes.status, 403);

    // Moderator A can verify Tenant A doc, blocked on Tenant B doc (403)
    assert.equal(
      (
        await request
          .patch(`/api/v1/admin/documents/${docB._id}/verify`)
          .set('Authorization', `Bearer ${moderatorAToken}`)
          .send({ decision: 'verified' })
      ).status,
      403
    );
    const modVerify = await request
      .patch(`/api/v1/admin/documents/${docA._id}/verify`)
      .set('Authorization', `Bearer ${moderatorAToken}`)
      .send({ decision: 'verified' });
    assert.equal(modVerify.status, 200);
    assert.equal(modVerify.body.data.document.verificationStatus, 'verified');
  });

  it('4. Scenario 4: Teacher can create own drafts in authorized institution and receives 403 editing another teacher private draft', async () => {
    const createCourseRes = await request
      .post('/api/v1/courses')
      .set('Authorization', `Bearer ${teacherA1Token}`)
      .set('x-institution-id', String(instA._id))
      .send({
        title: 'Teacher A1 Private Draft Course',
        description: 'Draft description',
        scope: 'institution',
        institutionId: String(instA._id)
      });
    assert.equal(createCourseRes.status, 201);
    const courseId = createCourseRes.body.data?.course?._id || createCourseRes.body.data?._id;
    assert.ok(courseId, 'Created course ID should be returned');

    // Teacher A2 attempting to edit Teacher A1's private draft course -> 403
    const crossEditCourse = await request
      .patch(`/api/v1/courses/${courseId}`)
      .set('Authorization', `Bearer ${teacherA2Token}`)
      .set('x-institution-id', String(instA._id))
      .send({ title: 'Hijacked Course Title' });
    assert.equal(crossEditCourse.status, 403);

    // Coding problem draft isolation between Teacher A1 and Teacher A2
    const draftProblem = await CodingProblem.create({
      title: 'Teacher A1 Private Problem',
      slug: 'teacher-a1-private-problem',
      description: 'Draft problem statement',
      difficulty: 'EASY',
      scope: 'INSTITUTION',
      institutionId: instA._id,
      status: 'DRAFT',
      createdBy: teacherA1._id,
      allowedLanguages: ['python'],
      sampleCases: [{ input: '1\n', expectedOutput: '1\n' }],
      testCases: [{ input: '1\n', expectedOutput: '1\n', hidden: false }]
    });

    const crossEditProb = await request
      .patch(`/api/v1/coding/problems/${draftProblem._id}`)
      .set('Authorization', `Bearer ${teacherA2Token}`)
      .set('x-institution-id', String(instA._id))
      .send({ title: 'Unauthorized Draft Edit' });
    assert.equal(crossEditProb.status, 403);
  });

  it('5. Scenario 5: Student, Individual User, unauthenticated callers, and unknown roles are denied from admin endpoints', async () => {
    const protectedEndpoints = [
      '/api/v1/admin/dashboard/overview',
      '/api/v1/admin/users',
      '/api/v1/admin/roles',
      '/api/v1/admin/institutions',
      '/api/v1/admin/security/events',
      '/api/v1/admin/audit-logs',
      '/api/v1/admin/settings'
    ];

    for (const ep of protectedEndpoints) {
      assert.equal((await request.get(ep)).status, 401);
      assert.equal((await request.get(ep).set('Authorization', `Bearer ${studentAToken}`)).status, 403);
      assert.equal((await request.get(ep).set('Authorization', `Bearer ${individualToken}`)).status, 403);
    }

    // Student cannot create a course (403)
    const studentCourse = await request
      .post('/api/v1/courses')
      .set('Authorization', `Bearer ${studentAToken}`)
      .send({ title: 'Unauthorized Student Course', description: 'Nope', scope: 'global' });
    assert.equal(studentCourse.status, 403);

    // Unknown role normalized safely to null and denied
    assert.equal(await rbacService.hasPermission({ _id: studentA._id, platformRole: 'HACKER_ADMIN', status: 'ACTIVE' }, 'users:read'), false);
  });

  it('6. User management: search/filter/sort/paginate, edit profile, suspend/activate with reason, session revocation, and Platform Admin protection boundaries', async () => {
    // Search by exact ObjectId & filter by email verification
    const byId = await request
      .get(`/api/v1/admin/users?q=${individualUser._id}&isEmailVerified=false`)
      .set('Authorization', `Bearer ${platformAdmin1Token}`);
    assert.equal(byId.status, 200);
    assert.equal(byId.body.data.users.length, 1);
    assert.equal(byId.body.data.users[0].email, 'solo@center.test');

    // Platform Admin cannot modify another Platform Admin or Super Admin
    assert.equal(
      (
        await request
          .post(`/api/v1/admin/users/${platformAdmin2._id}/platform-role`)
          .set('Authorization', `Bearer ${platformAdmin1Token}`)
          .send({ platformRole: 'USER', confirm: true, reason: 'Should fail' })
      ).status,
      403
    );
    assert.equal(
      (
        await request
          .post(`/api/v1/admin/users/${superAdmin._id}/suspend`)
          .set('Authorization', `Bearer ${platformAdmin1Token}`)
          .send({ confirm: true, reason: 'Should fail' })
      ).status,
      403
    );

    // Edit user profile
    const editRes = await request
      .patch(`/api/v1/admin/users/${individualUser._id}`)
      .set('Authorization', `Bearer ${platformAdmin1Token}`)
      .send({ name: 'Solo Updated', bio: 'Audited bio' });
    assert.equal(editRes.status, 200);
    assert.equal(editRes.body.data.user.name, 'Solo Updated');

    // Create a real RefreshSession for Solo User, inspect it (no raw hash leaked), and revoke it
    const rawRefresh = generateRefreshToken();
    const session = await RefreshSession.create({
      userId: individualUser._id,
      tokenHash: hashToken(rawRefresh),
      family: 'admin-revoke-test-family',
      expiresAt: getRefreshTokenExpiresAt(),
      userAgent: 'TestBrowser/1.0',
      ipAddress: '127.0.0.1'
    });

    const listSess = await request
      .get(`/api/v1/admin/users/${individualUser._id}/sessions`)
      .set('Authorization', `Bearer ${platformAdmin1Token}`);
    assert.equal(listSess.status, 200);
    assert.equal(listSess.body.data.sessions[0].tokenHash, undefined);

    const revRes = await request
      .post(`/api/v1/admin/users/${individualUser._id}/sessions/${session._id}/revoke`)
      .set('Authorization', `Bearer ${platformAdmin1Token}`)
      .send({ reason: 'Suspicious device' });
    assert.equal(revRes.status, 200);
    assert.equal(revRes.body.data.session.isRevoked, true);

    // Subsequent refresh attempt with revoked token MUST fail (401)
    const refreshAfterRevoke = await request
      .post('/api/auth/refresh')
      .set('Cookie', [`refreshToken=${rawRefresh}`]);
    assert.equal(refreshAfterRevoke.status, 401);

    // Suspend & activate Solo User (requires reason + confirm)
    assert.equal(
      (
        await request
          .post(`/api/v1/admin/users/${individualUser._id}/suspend`)
          .set('Authorization', `Bearer ${platformAdmin1Token}`)
          .send({ confirm: true, reason: '' })
      ).status,
      400
    );

    const suspRes = await request
      .post(`/api/v1/admin/users/${individualUser._id}/suspend`)
      .set('Authorization', `Bearer ${platformAdmin1Token}`)
      .send({ confirm: true, reason: 'Policy violation review' });
    assert.equal(suspRes.status, 200);

    // Suspended user JWT immediately rejected (403)
    assert.equal(
      (await request.get('/api/auth/me').set('Authorization', `Bearer ${individualToken}`)).status,
      403
    );

    const actRes = await request
      .post(`/api/v1/admin/users/${individualUser._id}/activate`)
      .set('Authorization', `Bearer ${platformAdmin1Token}`)
      .send({ reason: 'Appeal approved' });
    assert.equal(actRes.status, 200);
  });

  it('7. Institutions lifecycle, Settings persistence, Integrations non-secret status, and Append-Only Audit Logs', async () => {
    // Create, approve, suspend, reactivate institution
    const createdInst = await request
      .post('/api/v1/admin/institutions')
      .set('Authorization', `Bearer ${platformAdmin1Token}`)
      .send({ name: 'Gamma Tech', institutionType: 'UNIVERSITY', description: 'STEM campus' });
    assert.equal(createdInst.status, 201);
    const gammaId = createdInst.body.data.institution._id;

    const approved = await request
      .post(`/api/v1/admin/institutions/${gammaId}/approve`)
      .set('Authorization', `Bearer ${platformAdmin1Token}`)
      .send({ reason: 'Accreditation verified' });
    assert.equal(approved.status, 200);
    assert.equal(approved.body.data.institution.verificationStatus, 'VERIFIED');

    const suspended = await request
      .post(`/api/v1/admin/institutions/${gammaId}/suspend`)
      .set('Authorization', `Bearer ${platformAdmin1Token}`)
      .send({ confirm: true, reason: 'Billing hold' });
    assert.equal(suspended.status, 200);
    assert.equal(suspended.body.data.institution.status, 'SUSPENDED');

    const reactivated = await request
      .post(`/api/v1/admin/institutions/${gammaId}/activate`)
      .set('Authorization', `Bearer ${platformAdmin1Token}`)
      .send({ reason: 'Resolved' });
    assert.equal(reactivated.status, 200);
    assert.equal(reactivated.body.data.institution.status, 'ACTIVE');

    // Platform Settings: Platform Admin can read (200) but cannot mutate (403); Super Admin persists changes in MongoDB
    assert.equal(
      (await request.get('/api/v1/admin/settings').set('Authorization', `Bearer ${platformAdmin1Token}`)).status,
      200
    );
    assert.equal(
      (
        await request
          .patch('/api/v1/admin/settings')
          .set('Authorization', `Bearer ${platformAdmin1Token}`)
          .send({ maintenanceMode: true })
      ).status,
      403
    );

    const patchSettings = await request
      .patch('/api/v1/admin/settings')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        platformName: 'SpaceOne Enterprise',
        maintenanceMode: false,
        featureFlags: { codingArenaEnabled: true }
      });
    assert.equal(patchSettings.status, 200);
    assert.equal(patchSettings.body.data.settings.platformName, 'SpaceOne Enterprise');

    const persisted = await PlatformSetting.findOne({ key: 'default' }).lean();
    assert.equal(persisted.platformName, 'SpaceOne Enterprise');

    // Integrations status never exposes secrets
    const integRes = await request
      .get('/api/v1/admin/integrations')
      .set('Authorization', `Bearer ${superAdminToken}`);
    assert.equal(integRes.status, 200);
    const rawJson = JSON.stringify(integRes.body);
    assert.equal(/clientSecret|SMTP_PASS|ONLINECOMPILER_API_KEY/i.test(rawJson), false);

    // Audit logs are append-only (DELETE returns 404) and detail inspection works
    const logsRes = await request
      .get('/api/v1/admin/audit-logs?resource=institution.')
      .set('Authorization', `Bearer ${superAdminToken}`);
    assert.equal(logsRes.status, 200);
    assert.ok(logsRes.body.data.logs.length >= 4);

    const auditId = logsRes.body.data.logs[0]._id;
    const logDetail = await request
      .get(`/api/v1/admin/audit-logs/${auditId}`)
      .set('Authorization', `Bearer ${superAdminToken}`);
    assert.equal(logDetail.status, 200);

    const delAttempt = await request
      .delete(`/api/v1/admin/audit-logs/${auditId}`)
      .set('Authorization', `Bearer ${superAdminToken}`);
    assert.equal(delAttempt.status, 404);
  });

  it('8. Dashboard date window & Complete PLATFORM_SUPER_ADMIN CRUD/Delete authority across users, institutions, courses, exams, and coding problems', async () => {
    // Date-windowed dashboard overview (7d vs 30d)
    const ov7 = await request
      .get('/api/v1/admin/dashboard/overview?days=7')
      .set('Authorization', `Bearer ${superAdminToken}`);
    assert.equal(ov7.status, 200);
    assert.equal(ov7.body.data.window.days, 7);
    assert.ok(ov7.body.data.users.newInWindow >= 1);

    const ov30 = await request
      .get('/api/v1/admin/dashboard/overview?days=30')
      .set('Authorization', `Bearer ${superAdminToken}`);
    assert.equal(ov30.status, 200);
    assert.equal(ov30.body.data.window.days, 30);

    // POST /users: Platform Admin cannot create PLATFORM_ADMIN (403); Super Admin can
    const paEscalCreate = await request
      .post('/api/v1/admin/users')
      .set('Authorization', `Bearer ${platformAdmin1Token}`)
      .send({
        name: 'Blocked Admin',
        email: 'blocked-admin@center.test',
        password: 'Password123!',
        platformRole: 'PLATFORM_ADMIN'
      });
    assert.equal(paEscalCreate.status, 403);

    const saCreateTemp = await request
      .post('/api/v1/admin/users')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        name: 'Disposable Hard Delete User',
        email: 'hard-del@center.test',
        password: 'Password123!',
        platformRole: 'USER',
        isEmailVerified: true
      });
    assert.equal(saCreateTemp.status, 201);
    const hardDelUserId = saCreateTemp.body.data.user._id;
    assert.ok(await User.findById(hardDelUserId));

    // DELETE /users/:userId boundaries: Platform Admin -> 403, self-delete -> 403, unconfirmed -> 400
    assert.equal(
      (
        await request
          .delete(`/api/v1/admin/users/${hardDelUserId}`)
          .set('Authorization', `Bearer ${platformAdmin1Token}`)
          .send({ confirm: true, reason: 'Platform admin must not delete users' })
      ).status,
      403
    );
    assert.equal(
      (
        await request
          .delete(`/api/v1/admin/users/${superAdmin._id}`)
          .set('Authorization', `Bearer ${superAdminToken}`)
          .send({ confirm: true, reason: 'Self delete forbidden' })
      ).status,
      403
    );
    assert.equal(
      (
        await request
          .delete(`/api/v1/admin/users/${hardDelUserId}`)
          .set('Authorization', `Bearer ${superAdminToken}`)
          .send({ confirm: false, reason: 'Unconfirmed' })
      ).status,
      400
    );

    // Super Admin hard-deletes clean user with zero history
    const hardDelRes = await request
      .delete(`/api/v1/admin/users/${hardDelUserId}`)
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({ confirm: true, reason: 'Cleanup test account', hardDelete: true });
    assert.equal(hardDelRes.status, 200);
    assert.equal(hardDelRes.body.data.deletionMode, 'hard');
    assert.equal(await User.findById(hardDelUserId), null);

    // Super Admin soft-deletes user with dependent enrollment (preserves records, revokes sessions)
    const saCreateSoft = await request
      .post('/api/v1/admin/users')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        name: 'History Soft Delete User',
        email: 'soft-del@center.test',
        password: 'Password123!',
        platformRole: 'USER',
        isEmailVerified: true
      });
    assert.equal(saCreateSoft.status, 201);
    const softDelUserId = saCreateSoft.body.data.user._id;
    const tempCourse = await Course.create({
      title: 'Super Admin Managed Course',
      slug: 'super-admin-managed-course',
      description: 'Course for CRUD verification',
      scope: 'global',
      status: 'draft',
      ownerId: superAdmin._id
    });
    await Enrollment.create({ userId: softDelUserId, courseId: tempCourse._id });

    const softDelRes = await request
      .delete(`/api/v1/admin/users/${softDelUserId}`)
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({ confirm: true, reason: 'User requested deactivation', hardDelete: true });
    assert.equal(softDelRes.status, 200);
    assert.equal(softDelRes.body.data.deletionMode, 'soft');
    const deactivatedUser = await User.findById(softDelUserId).lean();
    assert.equal(deactivatedUser.status, 'DEACTIVATED');
    assert.ok(deactivatedUser.tokenVersion >= 1);

    const userDelAudits = await AuditLog.countDocuments({ action: 'rbac.user.deleted' });
    assert.ok(userDelAudits >= 2);

    // DELETE /institutions/:institutionId (requires confirmInstitutionName; Platform Admin without grant -> 403; Super Admin -> permanent deletion preserving User)
    const emptyInst = await Institution.create({
      name: 'Empty Disposable Campus',
      slug: 'empty-disposable-campus',
      institutionType: 'COLLEGE',
      status: 'ACTIVE'
    });
    assert.equal(
      (
        await request
          .delete(`/api/v1/admin/institutions/${emptyInst._id}`)
          .set('Authorization', `Bearer ${platformAdmin1Token}`)
          .send({
            confirm: true,
            confirmInstitutionName: emptyInst.name,
            reason: 'Platform admin cannot delete without explicit grant'
          })
      ).status,
      403
    );
    const hardInstRes = await request
      .delete(`/api/v1/admin/institutions/${emptyInst._id}`)
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        confirm: true,
        confirmInstitutionName: emptyInst.name,
        reason: 'Duplicate campus cleanup'
      });
    assert.equal(hardInstRes.status, 200);
    assert.equal(hardInstRes.body.data.deletionMode, 'permanent');
    assert.equal(await Institution.findById(emptyInst._id), null);

    const activeInst = await Institution.create({
      name: 'Membered Campus',
      slug: 'membered-campus',
      institutionType: 'UNIVERSITY',
      status: 'ACTIVE'
    });
    await InstitutionMembership.create({
      userId: studentA._id,
      institutionId: activeInst._id,
      role: 'STUDENT',
      status: 'ACTIVE',
      joinedAt: new Date()
    });
    const permDelRes = await request
      .delete(`/api/v1/admin/institutions/${activeInst._id}`)
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        confirm: true,
        confirmInstitutionName: activeInst.name,
        reason: 'Campus permanently offboarded'
      });
    assert.equal(permDelRes.status, 200);
    assert.equal(permDelRes.body.data.deletionMode, 'permanent');
    assert.equal(await Institution.findById(activeInst._id), null);
    assert.equal(
      await InstitutionMembership.countDocuments({ institutionId: activeInst._id }),
      0
    );
    assert.ok(await User.findById(studentA._id), 'Student account must be preserved');

    // Learning course delete: Platform Admin blocked (403); Super Admin archives course with enrollment & hard-deletes empty course
    assert.equal(
      (
        await request
          .delete(`/api/v1/admin/learning/courses/${tempCourse._id}`)
          .set('Authorization', `Bearer ${platformAdmin1Token}`)
          .send({ confirm: true, reason: 'Not allowed' })
      ).status,
      403
    );
    const archiveCourseRes = await request
      .delete(`/api/v1/admin/learning/courses/${tempCourse._id}`)
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({ confirm: true, reason: 'Retiring enrolled course' });
    assert.equal(archiveCourseRes.status, 200);
    assert.equal(archiveCourseRes.body.data.deletionMode, 'soft');
    assert.equal((await Course.findById(tempCourse._id).lean()).status, 'archived');

    // Exam status update & Super Admin hard delete
    const exam = await Exam.create({
      title: 'Super Admin Managed Exam',
      durationMinutes: 45,
      status: 'draft',
      scope: 'global',
      ownerId: superAdmin._id
    });
    const examPatch = await request
      .patch(`/api/v1/admin/assessments/exams/${exam._id}/status`)
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({ status: 'published' });
    assert.equal(examPatch.status, 200);
    assert.equal(examPatch.body.data.exam.status, 'published');

    assert.equal(
      (
        await request
          .delete(`/api/v1/admin/assessments/exams/${exam._id}`)
          .set('Authorization', `Bearer ${platformAdmin1Token}`)
          .send({ confirm: true, reason: 'Platform admin blocked' })
      ).status,
      403
    );
    const examDel = await request
      .delete(`/api/v1/admin/assessments/exams/${exam._id}`)
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({ confirm: true, reason: 'Removing unused exam' });
    assert.equal(examDel.status, 200);
    assert.equal(examDel.body.data.deletionMode, 'hard');
    assert.equal(await Exam.findById(exam._id), null);

    // Coding problem status update & Super Admin hard delete
    const codingProb = await CodingProblem.create({
      title: 'Super Admin Disposable Problem',
      slug: 'super-admin-disposable-problem',
      description: 'Test problem statement',
      difficulty: 'EASY',
      scope: 'GLOBAL',
      status: 'DRAFT',
      createdBy: superAdmin._id,
      allowedLanguages: ['python'],
      sampleCases: [{ input: '1\n', expectedOutput: '1\n' }],
      testCases: [{ input: '1\n', expectedOutput: '1\n', hidden: false }]
    });
    const probPatch = await request
      .patch(`/api/v1/admin/coding/problems/${codingProb._id}/status`)
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({ status: 'PUBLISHED' });
    assert.equal(probPatch.status, 200);
    assert.equal(probPatch.body.data.problem.status, 'PUBLISHED');

    assert.equal(
      (
        await request
          .delete(`/api/v1/admin/coding/problems/${codingProb._id}`)
          .set('Authorization', `Bearer ${platformSupportToken}`)
          .send({ confirm: true, reason: 'Support blocked' })
      ).status,
      403
    );
    const probDel = await request
      .delete(`/api/v1/admin/coding/problems/${codingProb._id}`)
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({ confirm: true, reason: 'Removing unused coding problem' });
    assert.equal(probDel.status, 200);
    assert.equal(probDel.body.data.deletionMode, 'hard');
    assert.equal(await CodingProblem.findById(codingProb._id), null);
  });

  it('9. Tenant middleware authority: Active PLATFORM_SUPER_ADMIN bypasses tenant membership gates while suspended Super Admin and non-members remain denied', async () => {
    const runMiddleware = (mw, req) =>
      new Promise((resolve) => {
        const res = {
          statusCode: 200,
          body: null,
          status(code) {
            this.statusCode = code;
            return this;
          },
          json(payload) {
            this.body = payload;
            resolve({ calledNext: false, statusCode: this.statusCode, body: payload });
            return this;
          }
        };
        mw(req, res, (err) => {
          if (err) {
            resolve({ calledNext: false, statusCode: err.statusCode || 500, error: err });
          } else {
            resolve({ calledNext: true, statusCode: 200 });
          }
        });
      });

    // Active Super Admin passes requireTenantMembership + requireTenantRole('tenantAdmin') without membership row
    const activeSuperReq = { user: superAdmin, params: { tenantId: String(tenantA._id) } };
    const memPass = await runMiddleware(requireTenantMembership, activeSuperReq);
    assert.equal(memPass.calledNext, true);
    assert.equal(activeSuperReq.membership.isSuperAdminOverride, true);
    assert.equal(activeSuperReq.membership.role, 'tenantAdmin');

    const rolePass = await runMiddleware(requireTenantRole('tenantAdmin'), activeSuperReq);
    assert.equal(rolePass.calledNext, true);

    // Suspended Super Admin MUST be denied (403)
    const suspendedSuperReq = {
      user: { ...superAdmin.toObject(), status: 'SUSPENDED' },
      params: { tenantId: String(tenantA._id) }
    };
    const suspResult = await runMiddleware(requireTenantMembership, suspendedSuperReq);
    assert.equal(suspResult.calledNext, false);
    assert.equal(suspResult.statusCode, 403);

    // Regular non-member user MUST be denied (403)
    const nonMemberReq = { user: individualUser, params: { tenantId: String(tenantA._id) } };
    const nonMemResult = await runMiddleware(requireTenantMembership, nonMemberReq);
    assert.equal(nonMemResult.calledNext, false);
    assert.equal(nonMemResult.statusCode, 403);
  });
});
