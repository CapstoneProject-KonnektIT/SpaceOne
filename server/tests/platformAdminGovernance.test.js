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
const OrganizationApplication = require('../src/modules/identity/models/OrganizationApplication');
const VerificationToken = require('../src/modules/identity/models/VerificationToken');
const RefreshSession = require('../src/modules/identity/models/RefreshSession');
const RecruiterMembership = require('../src/modules/recruitment/models/RecruiterMembership');
const AuditLog = require('../src/modules/rbac/models/AuditLog');
const { assertNotLastActiveSuperAdmin } = require('../src/modules/identity');
const rbacService = require('../src/modules/rbac/rbacService');
const { PERMISSIONS } = require('../src/modules/rbac/permissions');
const adminUserService = require('../src/modules/rbac/services/adminUserService');
const adminInstitutionService = require('../src/modules/rbac/services/adminInstitutionService');
const adminGlobalDataService = require('../src/modules/rbac/services/adminGlobalDataService');
const authService = require('../src/modules/identity/services/authService');
const { generateAccessToken } = require('../src/utils/tokenUtils');

const restorers = [];
const stubMethod = (obj, prop, impl) => {
  const original = obj[prop];
  obj[prop] = impl;
  restorers.push(() => {
    obj[prop] = original;
  });
};

const makeChainableResult = (value) => {
  const obj = {
    select: () => obj,
    populate: () => obj,
    sort: () => obj,
    skip: () => obj,
    limit: () => obj,
    lean: async () => value,
    then: (resolve, reject) => Promise.resolve(value).then(resolve, reject)
  };
  return obj;
};

describe('SpaceOne Platform Governance, Unified Auth & RBAC Security Suite', () => {
  afterEach(() => {
    while (restorers.length > 0) {
      const restore = restorers.pop();
      restore();
    }
  });

  it('resolves ROLE_DEFAULT and CUSTOM_ONLY granular permissions and blocks non-Super-Admin escalation', async () => {
    const supportDefault = rbacService.getPlatformPermissions({
      platformRole: 'PLATFORM_SUPPORT',
      grantedPermissions: [],
      revokedPermissions: [],
      permissionMode: 'ROLE_DEFAULT'
    });
    assert.ok(supportDefault.includes(PERMISSIONS.USERS_READ));
    assert.equal(supportDefault.includes(PERMISSIONS.PLATFORM_MANAGE_ADMINS), false);
    assert.equal(supportDefault.includes(PERMISSIONS.USERS_MANAGE_PERMISSIONS), false);

    // Explicitly revoke USERS_READ and grant LEARNING_READ on a support user
    const supportOverrides = rbacService.getPlatformPermissions({
      platformRole: 'PLATFORM_SUPPORT',
      grantedPermissions: [
        PERMISSIONS.LEARNING_READ,
        PERMISSIONS.PLATFORM_MANAGE_ADMINS,
        PERMISSIONS.USERS_MANAGE_PERMISSIONS
      ],
      revokedPermissions: [PERMISSIONS.USERS_READ],
      permissionMode: 'ROLE_DEFAULT'
    });
    assert.equal(supportOverrides.includes(PERMISSIONS.USERS_READ), false);
    assert.ok(supportOverrides.includes(PERMISSIONS.LEARNING_READ));
    // Super-admin-only privilege management keys must NEVER leak to non-Super-Admin users
    assert.equal(supportOverrides.includes(PERMISSIONS.PLATFORM_MANAGE_ADMINS), false);
    assert.equal(supportOverrides.includes(PERMISSIONS.USERS_MANAGE_PERMISSIONS), false);

    // CUSTOM_ONLY ignores template permissions and grants only non-escalated explicit permissions
    const customOnly = rbacService.getPlatformPermissions({
      platformRole: 'PLATFORM_ADMIN',
      grantedPermissions: [PERMISSIONS.CODING_READ, PERMISSIONS.PLATFORM_MANAGE_ADMINS],
      revokedPermissions: [],
      permissionMode: 'CUSTOM_ONLY'
    });
    assert.deepEqual(customOnly, [PERMISSIONS.CODING_READ]);

    // Service-level escalation block
    const actor = { _id: new mongoose.Types.ObjectId(), platformRole: 'PLATFORM_SUPER_ADMIN' };
    const targetId = new mongoose.Types.ObjectId();
    stubMethod(User, 'findById', async () => ({
      _id: targetId,
      platformRole: 'PLATFORM_ADMIN',
      grantedPermissions: [],
      revokedPermissions: [],
      permissionMode: 'ROLE_DEFAULT'
    }));

    await assert.rejects(
      () =>
        adminUserService.updateUserPermissions({
          targetUserId: targetId,
          grantedPermissions: [PERMISSIONS.USERS_MANAGE_PERMISSIONS],
          revokedPermissions: [],
          actor
        }),
      (err) => err.statusCode === 403
    );
  });

  it('protects the last active PLATFORM_SUPER_ADMIN from suspension, deletion, or demotion', async () => {
    const superId = new mongoose.Types.ObjectId();
    const actorId = new mongoose.Types.ObjectId();
    const superUser = {
      _id: superId,
      email: 'root@spaceone.dev',
      platformRole: 'PLATFORM_SUPER_ADMIN',
      status: 'ACTIVE'
    };
    stubMethod(User, 'findById', async () => superUser);
    stubMethod(User, 'countDocuments', async () => 0);

    await assert.rejects(
      () => assertNotLastActiveSuperAdmin(superUser),
      (err) => err.statusCode === 409
    );

    await assert.rejects(
      () =>
        adminGlobalDataService.updateGlobalDomainRecordStatus(
          'users',
          superId,
          { status: 'SUSPENDED', reason: 'test' },
          { _id: actorId, platformRole: 'PLATFORM_SUPER_ADMIN' }
        ),
      (err) => err.statusCode === 409
    );

    stubMethod(User, 'countDocuments', async () => 1);
    await assert.doesNotReject(() => assertNotLastActiveSuperAdmin(superUser));
  });

  it('enforces append-only immutability pre-hooks on AuditLog schema', async () => {
    const hooks = AuditLog.schema.s.hooks._pres;
    for (const op of ['updateOne', 'updateMany', 'findOneAndUpdate', 'deleteOne', 'deleteMany', 'findOneAndDelete']) {
      assert.ok(hooks.has(op), `Expected AuditLog immutable pre-hook for ${op}`);
    }

    const q = AuditLog.deleteOne({ _id: new mongoose.Types.ObjectId() });
    await assert.rejects(
      () => q.exec(),
      (err) => /append-only/i.test(err.message)
    );
  });

  it('strips secrets and hidden test cases in Global Data service and blocks audit-logs modification', async () => {
    const sanitizedUser = adminGlobalDataService.sanitizeRecord('users', {
      _id: new mongoose.Types.ObjectId(),
      name: 'Alice',
      email: 'alice@example.com',
      passwordHash: '$2b$10$secret',
      tokenHash: 'secret-token',
      oauthCredentials: { encryptedAccessToken: 'enc-xyz' },
      status: 'ACTIVE'
    });
    assert.equal('passwordHash' in sanitizedUser, false);
    assert.equal('tokenHash' in sanitizedUser, false);
    assert.equal('oauthCredentials' in sanitizedUser, false);
    assert.equal(sanitizedUser.email, 'alice@example.com');

    const sanitizedProblem = adminGlobalDataService.sanitizeRecord('coding-problems', {
      _id: new mongoose.Types.ObjectId(),
      title: 'Two Sum',
      status: 'PUBLISHED',
      testCases: [{ input: '1 2', expectedOutput: '3', hidden: true }],
      referenceSolutions: { javascript: 'return a + b;' }
    });
    assert.equal('testCases' in sanitizedProblem, false);
    assert.equal('referenceSolutions' in sanitizedProblem, false);
    assert.equal(sanitizedProblem.testCaseCount, 1);

    const sanitizedConn = adminGlobalDataService.sanitizeRecord('integrations', {
      _id: new mongoose.Types.ObjectId(),
      provider: 'github',
      username: 'octocat',
      connectionStatus: 'CONNECTED',
      oauthCredentials: { encryptedAccessToken: 'secret-enc' }
    });
    assert.equal('oauthCredentials' in sanitizedConn, false);

    const actor = { _id: new mongoose.Types.ObjectId(), platformRole: 'PLATFORM_SUPER_ADMIN' };
    await assert.rejects(
      () =>
        adminGlobalDataService.updateGlobalDomainRecordStatus(
          'audit-logs',
          new mongoose.Types.ObjectId(),
          { status: 'FAILURE' },
          actor
        ),
      (err) => err.statusCode === 403 && err.code === 'AUDIT_LOG_IMMUTABLE'
    );
    await assert.rejects(
      () =>
        adminGlobalDataService.softDeleteGlobalDomainRecord(
          'audit-logs',
          new mongoose.Types.ObjectId(),
          { reason: 'cleanup' },
          actor
        ),
      (err) => err.statusCode === 403 && err.code === 'AUDIT_LOG_IMMUTABLE'
    );
  });

  it('enforces OrganizationApplication approval idempotency and rejection reason validation', async () => {
    const appId = new mongoose.Types.ObjectId();
    const instId = new mongoose.Types.ObjectId();
    const actor = { _id: new mongoose.Types.ObjectId(), platformRole: 'PLATFORM_SUPER_ADMIN' };
    let institutionCreateCalls = 0;

    stubMethod(OrganizationApplication, 'findById', async () => ({
      _id: appId,
      organizationName: 'Test University',
      status: 'APPROVED',
      provisionedInstitutionId: instId
    }));
    stubMethod(Institution, 'findById', () =>
      makeChainableResult({
        _id: instId,
        name: 'Test University',
        slug: 'test-university',
        status: 'ACTIVE'
      })
    );
    stubMethod(Institution, 'create', async () => {
      institutionCreateCalls += 1;
      return {};
    });

    const idempotentRes = await adminInstitutionService.approveOrganizationApplication({
      applicationId: appId,
      internalNote: 'dup retry',
      actor
    });
    assert.equal(idempotentRes.alreadyProvisioned, true);
    assert.equal(institutionCreateCalls, 0);

    stubMethod(OrganizationApplication, 'findById', async () => ({
      _id: appId,
      organizationName: 'Pending College',
      status: 'PENDING'
    }));

    await assert.rejects(
      () =>
        adminInstitutionService.rejectOrganizationApplication({
          applicationId: appId,
          reason: '   ',
          actor
        }),
      (err) => err.statusCode === 400
    );
  });

  it('rejects org-scoped login for SUSPENDED organizations or non-members and completes password-free ACCOUNT_SETUP', async () => {
    const userId = new mongoose.Types.ObjectId();
    const instId = new mongoose.Types.ObjectId();

    stubMethod(User, 'findOne', () =>
      makeChainableResult({
        _id: userId,
        email: 'member@mit.edu',
        status: 'ACTIVE',
        platformRole: 'USER',
        comparePassword: async () => true,
        save: async () => {}
      })
    );
    stubMethod(AuditLog, 'create', async (doc) => doc);

    stubMethod(Institution, 'findOne', async () => ({
      _id: instId,
      name: 'MIT',
      slug: 'mit',
      type: 'UNIVERSITY',
      status: 'SUSPENDED'
    }));

    await assert.rejects(
      () =>
        authService.loginUser({
          email: 'member@mit.edu',
          password: 'Password123!',
          organizationSlug: 'mit'
        }),
      (err) => err.statusCode === 403 && err.code === 'ORGANIZATION_SUSPENDED'
    );

    stubMethod(Institution, 'findOne', async () => ({
      _id: instId,
      name: 'MIT',
      slug: 'mit',
      type: 'UNIVERSITY',
      status: 'ACTIVE'
    }));
    stubMethod(InstitutionMembership, 'findOne', async () => null);

    await assert.rejects(
      () =>
        authService.loginUser({
          email: 'member@mit.edu',
          password: 'Password123!',
          organizationSlug: 'mit'
        }),
      (err) => err.statusCode === 403 && err.code === 'ORGANIZATION_MEMBERSHIP_REQUIRED'
    );

    // Complete password-free ACCOUNT_SETUP flow
    const savedUser = {
      _id: userId,
      name: 'Invited Org Admin',
      email: 'orgadmin@mit.edu',
      platformRole: 'USER',
      status: 'ACTIVE',
      isEmailVerified: false,
      tokenVersion: 0,
      save: async function save() {
        return this;
      }
    };
    const tokenDoc = {
      _id: new mongoose.Types.ObjectId(),
      userId,
      purpose: 'ACCOUNT_SETUP',
      usedAt: null,
      expiresAt: new Date(Date.now() + 3600 * 1000),
      save: async function save() {
        return this;
      }
    };

    stubMethod(VerificationToken, 'findOne', async () => tokenDoc);
    stubMethod(User, 'findById', async () => savedUser);
    stubMethod(User, 'findOneAndUpdate', async () => savedUser);
    stubMethod(RefreshSession, 'updateMany', async () => ({ modifiedCount: 0 }));
    stubMethod(InstitutionMembership, 'updateMany', async () => ({ modifiedCount: 1 }));
    stubMethod(RefreshSession, 'create', async (doc) => doc);

    const setupSession = await authService.completeAccountSetup({
      token: 'raw-setup-token',
      password: 'NewStrongPassword!123',
      name: 'Updated Org Admin'
    });

    assert.ok(setupSession.accessToken);
    assert.equal(savedUser.isEmailVerified, true);
    assert.equal(savedUser.name, 'Updated Org Admin');
    assert.ok(tokenDoc.usedAt instanceof Date);
  });

  it('rejects unauthenticated and non-Super-Admin requests to governance API endpoints', async () => {
    const sampleUserId = new mongoose.Types.ObjectId().toString();

    const unauthData = await supertest(app).get('/api/v1/admin/data/summary');
    assert.equal(unauthData.status, 401);

    const unauthPerms = await supertest(app).get(`/api/v1/admin/users/${sampleUserId}/permissions`);
    assert.equal(unauthPerms.status, 401);

    const regularUser = {
      _id: new mongoose.Types.ObjectId(),
      email: 'learner@spaceone.dev',
      platformRole: 'USER',
      status: 'ACTIVE',
      tokenVersion: 0,
      grantedPermissions: [],
      revokedPermissions: [],
      permissionMode: 'ROLE_DEFAULT'
    };
    const adminUser = {
      _id: new mongoose.Types.ObjectId(),
      email: 'admin@spaceone.dev',
      platformRole: 'PLATFORM_ADMIN',
      status: 'ACTIVE',
      tokenVersion: 0,
      grantedPermissions: [],
      revokedPermissions: [],
      permissionMode: 'ROLE_DEFAULT'
    };

    stubMethod(InstitutionMembership, 'find', () => makeChainableResult([]));
    stubMethod(RecruiterMembership, 'find', () => makeChainableResult([]));

    // Individual learner blocked from org applications & global data
    stubMethod(User, 'findById', async () => regularUser);
    const learnerToken = generateAccessToken(regularUser);

    const learnerApps = await supertest(app)
      .get('/api/v1/admin/organization-applications')
      .set('Authorization', `Bearer ${learnerToken}`);
    assert.equal(learnerApps.status, 403);

    const learnerData = await supertest(app)
      .get('/api/v1/admin/data/summary')
      .set('Authorization', `Bearer ${learnerToken}`);
    assert.equal(learnerData.status, 403);

    // Non-super PLATFORM_ADMIN blocked from Super-Admin-only Global Data & Granular Permission routes
    stubMethod(User, 'findById', async () => adminUser);
    const adminToken = generateAccessToken(adminUser);

    const adminData = await supertest(app)
      .get('/api/v1/admin/data/summary')
      .set('Authorization', `Bearer ${adminToken}`);
    assert.equal(adminData.status, 403);

    const adminPerms = await supertest(app)
      .get(`/api/v1/admin/users/${sampleUserId}/permissions`)
      .set('Authorization', `Bearer ${adminToken}`);
    assert.equal(adminPerms.status, 403);
  });
});
