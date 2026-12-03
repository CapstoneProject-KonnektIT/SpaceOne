const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const supertest = require('supertest');
const { resolveTestDbUri } = require('./helpers/testDbUri');

const TEST_DB_URI = resolveTestDbUri('admin_audit');

process.env.JWT_ACCESS_SECRET = 'test-jwt-secret-min-32-chars-for-testing';
process.env.NODE_ENV = 'test';

const app = require('../src/app');
const request = supertest(app);

const { User, Institution, InstitutionMembership, AuditLog } = require('../src/models');
const { recordAuditEvent, sanitizeAuditMetadata } = require('../src/modules/rbac/auditService');
const { generateAccessToken } = require('../src/utils/tokenUtils');

describe('Stage 7 & 8: Persistent Security Audit Log & Administration API Suite', () => {
  let superAdmin;
  let platformAdmin;
  let platformSupport;
  let instAAdmin;
  let instBAdmin;
  let studentA;
  let individualUser;
  let instA;
  let instB;
  let studentAMembership;
  let instAAdminMembership;

  let superAdminToken;
  let platformAdminToken;
  let platformSupportToken;
  let instAAdminToken;
  let instBAdminToken;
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
      platformAdmin,
      platformSupport,
      instAAdmin,
      instBAdmin,
      studentA,
      individualUser
    ] = await User.create([
      { name: 'Super Admin', email: 'super@admin.test', passwordHash: hash, platformRole: 'PLATFORM_SUPER_ADMIN', status: 'ACTIVE', isEmailVerified: true },
      { name: 'Platform Admin', email: 'padmin@admin.test', passwordHash: hash, platformRole: 'PLATFORM_ADMIN', status: 'ACTIVE', isEmailVerified: true },
      { name: 'Support Agent', email: 'support@admin.test', passwordHash: hash, platformRole: 'PLATFORM_SUPPORT', status: 'ACTIVE', isEmailVerified: true },
      { name: 'Inst A Admin', email: 'instadmin-a@admin.test', passwordHash: hash, platformRole: 'USER', status: 'ACTIVE' },
      { name: 'Inst B Admin', email: 'instadmin-b@admin.test', passwordHash: hash, platformRole: 'USER', status: 'ACTIVE' },
      { name: 'Student A', email: 'student-a@admin.test', passwordHash: hash, platformRole: 'USER', status: 'ACTIVE' },
      { name: 'Solo User', email: 'solo@admin.test', passwordHash: hash, platformRole: 'USER', status: 'ACTIVE' }
    ]);

    [instA, instB] = await Institution.create([
      { name: 'Admin Inst A', slug: 'admin-inst-a', institutionType: 'UNIVERSITY', status: 'ACTIVE' },
      { name: 'Admin Inst B', slug: 'admin-inst-b', institutionType: 'COLLEGE', status: 'ACTIVE' }
    ]);

    const createdMemberships = await InstitutionMembership.create([
      { userId: instAAdmin._id, institutionId: instA._id, role: 'INSTITUTION_ADMIN', status: 'ACTIVE' },
      { userId: instBAdmin._id, institutionId: instB._id, role: 'INSTITUTION_ADMIN', status: 'ACTIVE' },
      { userId: studentA._id, institutionId: instA._id, role: 'STUDENT', status: 'ACTIVE' }
    ]);
    instAAdminMembership = createdMemberships[0];
    studentAMembership = createdMemberships[2];

    superAdminToken = generateAccessToken(superAdmin);
    platformAdminToken = generateAccessToken(platformAdmin);
    platformSupportToken = generateAccessToken(platformSupport);
    instAAdminToken = generateAccessToken(instAAdmin);
    instBAdminToken = generateAccessToken(instBAdmin);
    studentAToken = generateAccessToken(studentA);
    individualToken = generateAccessToken(individualUser);
  });

  after(async () => {
    await mongoose.connection.db.dropDatabase();
    await mongoose.disconnect();
  });

  it('1. Sanitizes secret fields from audit metadata and persists failed login events', async () => {
    const cleaned = sanitizeAuditMetadata({
      email: 'solo@admin.test',
      password: 'Password123!',
      accessToken: 'secret-jwt',
      nested: { clientSecret: 'shh', safeKey: 'ok' }
    });
    assert.equal(cleaned.email, 'solo@admin.test');
    assert.equal(cleaned.password, undefined);
    assert.equal(cleaned.accessToken, undefined);
    assert.equal(cleaned.nested.clientSecret, undefined);
    assert.equal(cleaned.nested.safeKey, 'ok');

    await recordAuditEvent({
      actorId: superAdmin._id,
      action: 'test.sanitized',
      metadata: { refreshToken: 'raw-refresh', ok: true }
    });
    const saved = await AuditLog.findOne({ action: 'test.sanitized' }).lean();
    assert.ok(saved);
    assert.equal(saved.metadata.refreshToken, undefined);
    assert.equal(saved.metadata.ok, true);

    // Trigger real failed login -> records auth.user.login_failed FAILURE log
    const badLogin = await request.post('/api/auth/login').send({
      email: 'solo@admin.test',
      password: 'WrongPassword!'
    });
    assert.equal(badLogin.status, 401);

    const failedLog = await AuditLog.findOne({
      action: 'auth.user.login_failed',
      status: 'FAILURE',
      targetUserId: individualUser._id
    }).lean();
    assert.ok(failedLog);
    assert.equal(failedLog.metadata.password, undefined);
  });

  it('2. Restricts GET /api/admin/users and /api/admin/users/:userId to platform staff only', async () => {
    assert.equal((await request.get('/api/admin/users').set('Authorization', `Bearer ${superAdminToken}`)).status, 200);
    assert.equal((await request.get('/api/admin/users').set('Authorization', `Bearer ${platformAdminToken}`)).status, 200);
    assert.equal((await request.get('/api/admin/users').set('Authorization', `Bearer ${platformSupportToken}`)).status, 200);

    const detailRes = await request
      .get(`/api/admin/users/${studentA._id}`)
      .set('Authorization', `Bearer ${platformSupportToken}`);
    assert.equal(detailRes.status, 200);
    assert.equal(detailRes.body.data.rbac.institutionScopes.length, 1);

    // Institution admin, student, and individual user are denied (403)
    assert.equal((await request.get('/api/admin/users').set('Authorization', `Bearer ${instAAdminToken}`)).status, 403);
    assert.equal((await request.get('/api/admin/users').set('Authorization', `Bearer ${studentAToken}`)).status, 403);
    assert.equal((await request.get('/api/admin/users').set('Authorization', `Bearer ${individualToken}`)).status, 403);
  });

  it('3. Enforces confirmation, self-edit block, hierarchy limits, tokenVersion bump & audit log on PATCH /api/admin/users/:userId/role', async () => {
    // Missing confirm: true rejected (400)
    const noConfirm = await request
      .patch(`/api/admin/users/${individualUser._id}/role`)
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({ platformRole: 'PLATFORM_SUPPORT' });
    assert.equal(noConfirm.status, 400);

    // PLATFORM_SUPPORT denied (403)
    assert.equal(
      (
        await request
          .patch(`/api/admin/users/${individualUser._id}/role`)
          .set('Authorization', `Bearer ${platformSupportToken}`)
          .send({ platformRole: 'PLATFORM_SUPPORT', confirm: true })
      ).status,
      403
    );

    // Self-role modification blocked (403)
    assert.equal(
      (
        await request
          .patch(`/api/admin/users/${superAdmin._id}/role`)
          .set('Authorization', `Bearer ${superAdminToken}`)
          .send({ platformRole: 'USER', confirm: true })
      ).status,
      403
    );

    // PLATFORM_ADMIN cannot promote to PLATFORM_ADMIN or PLATFORM_SUPER_ADMIN (403)
    assert.equal(
      (
        await request
          .patch(`/api/admin/users/${individualUser._id}/role`)
          .set('Authorization', `Bearer ${platformAdminToken}`)
          .send({ platformRole: 'PLATFORM_ADMIN', confirm: true })
      ).status,
      403
    );

    // PLATFORM_SUPER_ADMIN promotes Solo User -> PLATFORM_SUPPORT -> bumps tokenVersion & logs AuditLog
    const oldSoloRes = await request.get('/api/auth/me').set('Authorization', `Bearer ${individualToken}`);
    assert.equal(oldSoloRes.status, 200);

    const promoteRes = await request
      .patch(`/api/admin/users/${individualUser._id}/role`)
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({ platformRole: 'PLATFORM_SUPPORT', confirm: true });
    assert.equal(promoteRes.status, 200);
    assert.equal(promoteRes.body.data.user.platformRole, 'PLATFORM_SUPPORT');

    // Old token invalidated immediately
    assert.equal(
      (await request.get('/api/auth/me').set('Authorization', `Bearer ${individualToken}`)).status,
      401
    );

    const roleLog = await AuditLog.findOne({
      action: 'rbac.role.updated',
      actorId: superAdmin._id,
      targetUserId: individualUser._id
    }).lean();
    assert.ok(roleLog);
    assert.equal(roleLog.metadata.previousRole, 'USER');
    assert.equal(roleLog.metadata.newRole, 'PLATFORM_SUPPORT');

    // Demote back to USER for clean state
    await request
      .patch(`/api/admin/users/${individualUser._id}/role`)
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({ platformRole: 'USER', confirm: true });
    individualToken = generateAccessToken(await User.findById(individualUser._id));
  });

  it('4. Guards account suspension & reactivation on PATCH /api/admin/users/:userId/status', async () => {
    // Self-suspension blocked (403)
    assert.equal(
      (
        await request
          .patch(`/api/admin/users/${platformAdmin._id}/status`)
          .set('Authorization', `Bearer ${platformAdminToken}`)
          .send({ status: 'SUSPENDED' })
      ).status,
      403
    );

    // PLATFORM_ADMIN cannot suspend PLATFORM_SUPER_ADMIN (403)
    assert.equal(
      (
        await request
          .patch(`/api/admin/users/${superAdmin._id}/status`)
          .set('Authorization', `Bearer ${platformAdminToken}`)
          .send({ status: 'SUSPENDED' })
      ).status,
      403
    );

    // PLATFORM_ADMIN suspends Solo User -> active JWT immediately blocked -> reactivates cleanly
    const suspRes = await request
      .patch(`/api/admin/users/${individualUser._id}/status`)
      .set('Authorization', `Bearer ${platformAdminToken}`)
      .send({ status: 'SUSPENDED' });
    assert.equal(suspRes.status, 200);
    assert.equal(suspRes.body.data.user.status, 'SUSPENDED');

    assert.equal(
      (await request.get('/api/auth/me').set('Authorization', `Bearer ${individualToken}`)).status,
      403
    );

    const reactRes = await request
      .patch(`/api/admin/users/${individualUser._id}/status`)
      .set('Authorization', `Bearer ${platformAdminToken}`)
      .send({ status: 'ACTIVE' });
    assert.equal(reactRes.status, 200);
    individualToken = generateAccessToken(await User.findById(individualUser._id));

    const statusLog = await AuditLog.findOne({
      action: 'rbac.user.status_updated',
      actorId: platformAdmin._id,
      targetUserId: individualUser._id
    }).lean();
    assert.ok(statusLog);
  });

  it('5. Enforces institution boundary, self-role guard, and audit log on institution member administration routes', async () => {
    // Inst A admin lists Inst A members; Inst B admin & student blocked (403)
    const listOk = await request
      .get(`/api/admin/institutions/${instA._id}/members`)
      .set('Authorization', `Bearer ${instAAdminToken}`);
    assert.equal(listOk.status, 200);
    assert.equal(listOk.body.data.members.length, 2);

    assert.equal(
      (
        await request
          .get(`/api/admin/institutions/${instA._id}/members`)
          .set('Authorization', `Bearer ${instBAdminToken}`)
      ).status,
      403
    );
    assert.equal(
      (
        await request
          .get(`/api/admin/institutions/${instA._id}/members`)
          .set('Authorization', `Bearer ${studentAToken}`)
      ).status,
      403
    );

    // Self-role change blocked for Inst A admin
    assert.equal(
      (
        await request
          .patch(`/api/admin/institutions/${instA._id}/memberships/${instAAdminMembership._id}/role`)
          .set('Authorization', `Bearer ${instAAdminToken}`)
          .send({ role: 'STUDENT', confirm: true })
      ).status,
      403
    );

    // Inst B admin cannot change Student A's role in Inst A (403)
    assert.equal(
      (
        await request
          .patch(`/api/admin/institutions/${instA._id}/memberships/${studentAMembership._id}/role`)
          .set('Authorization', `Bearer ${instBAdminToken}`)
          .send({ role: 'INSTITUTION_MODERATOR', confirm: true })
      ).status,
      403
    );

    // Inst A admin promotes Student A -> INSTITUTION_MODERATOR -> invalidates old token & logs AuditLog
    const roleUpdateRes = await request
      .patch(`/api/admin/institutions/${instA._id}/memberships/${studentAMembership._id}/role`)
      .set('Authorization', `Bearer ${instAAdminToken}`)
      .send({ role: 'INSTITUTION_MODERATOR', confirm: true });
    assert.equal(roleUpdateRes.status, 200);
    assert.equal(roleUpdateRes.body.data.membership.role, 'INSTITUTION_MODERATOR');

    assert.equal(
      (await request.get('/api/auth/me').set('Authorization', `Bearer ${studentAToken}`)).status,
      401
    );

    const memAudit = await AuditLog.findOne({
      action: 'rbac.membership.role_updated',
      actorId: instAAdmin._id,
      targetUserId: studentA._id,
      institutionId: instA._id
    }).lean();
    assert.ok(memAudit);
    assert.equal(memAudit.metadata.previousRole, 'STUDENT');
    assert.equal(memAudit.metadata.newRole, 'INSTITUTION_MODERATOR');
  });

  it('6. Exposes GET /api/admin/audit-logs to platform staff only and GET /api/admin/permissions/matrix to authenticated users', async () => {
    const matrixRes = await request
      .get('/api/admin/permissions/matrix')
      .set('Authorization', `Bearer ${instAAdminToken}`);
    assert.equal(matrixRes.status, 200);
    assert.ok(matrixRes.body.data.rolePermissions.PLATFORM_SUPER_ADMIN);
    assert.ok(matrixRes.body.data.rolePermissions.INSTITUTION_TEACHER);

    const logsOk = await request
      .get('/api/admin/audit-logs?action=rbac.role.updated')
      .set('Authorization', `Bearer ${platformSupportToken}`);
    assert.equal(logsOk.status, 200);
    assert.ok(logsOk.body.data.logs.length >= 1);

    // Institution admin & regular user cannot read platform audit logs (403)
    assert.equal(
      (await request.get('/api/admin/audit-logs').set('Authorization', `Bearer ${instAAdminToken}`)).status,
      403
    );
    assert.equal(
      (await request.get('/api/admin/audit-logs').set('Authorization', `Bearer ${individualToken}`)).status,
      403
    );
  });
});
