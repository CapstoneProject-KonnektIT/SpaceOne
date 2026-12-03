const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const supertest = require('supertest');
const { resolveTestDbUri } = require('./helpers/testDbUri');

const TEST_DB_URI = resolveTestDbUri('coding_plat');

process.env.JWT_ACCESS_SECRET = 'test-jwt-secret-min-32-chars-for-testing';
process.env.NODE_ENV = 'test';

const app = require('../src/app');
const request = supertest(app);

const {
  User,
  Institution,
  InstitutionMembership,
  ExternalCodingPlatform,
  AuditLog
} = require('../src/models');
const codingPlatformService = require('../src/modules/identity/services/externalCodingPlatformService');
const { generateAccessToken } = require('../src/utils/tokenUtils');

describe('SpaceOne — Simplified External Coding Profile Links API, Migration & RBAC Suite', () => {
  let ownerStudent;
  let sameInstPeer;
  let sameInstTeacher;
  let sameInstAdmin;
  let otherInstAdmin;
  let otherInstStudent;
  let outsiderUser;
  let platformSupport;
  let platformAdmin;
  let suspendedUser;

  let instA;
  let instB;

  let ownerToken;
  let sameInstPeerToken;
  let sameInstTeacherToken;
  let sameInstAdminToken;
  let otherInstAdminToken;
  let otherInstStudentToken;
  let outsiderToken;
  let platformSupportToken;
  let platformAdminToken;

  before(async () => {
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }
    await mongoose.connect(TEST_DB_URI);
    await mongoose.connection.db.dropDatabase();
    await ExternalCodingPlatform.syncIndexes();

    const hash = await User.hashPassword('Password123!');
    [
      ownerStudent,
      sameInstPeer,
      sameInstTeacher,
      sameInstAdmin,
      otherInstAdmin,
      otherInstStudent,
      outsiderUser,
      platformSupport,
      platformAdmin,
      suspendedUser
    ] = await User.create([
      { name: 'Owner Student', email: 'owner@cp.test', passwordHash: hash, platformRole: 'USER', status: 'ACTIVE', isEmailVerified: true },
      { name: 'Same Inst Peer', email: 'peer-a@cp.test', passwordHash: hash, platformRole: 'USER', status: 'ACTIVE', isEmailVerified: true },
      { name: 'Same Inst Teacher', email: 'teacher-a@cp.test', passwordHash: hash, platformRole: 'USER', status: 'ACTIVE', isEmailVerified: true },
      { name: 'Same Inst Admin', email: 'admin-a@cp.test', passwordHash: hash, platformRole: 'USER', status: 'ACTIVE', isEmailVerified: true },
      { name: 'Other Inst Admin', email: 'admin-b@cp.test', passwordHash: hash, platformRole: 'USER', status: 'ACTIVE', isEmailVerified: true },
      { name: 'Other Inst Student', email: 'stu-b@cp.test', passwordHash: hash, platformRole: 'USER', status: 'ACTIVE', isEmailVerified: true },
      { name: 'Outsider Solo', email: 'solo@cp.test', passwordHash: hash, platformRole: 'USER', status: 'ACTIVE', isEmailVerified: true },
      { name: 'Platform Support', email: 'psupport@cp.test', passwordHash: hash, platformRole: 'PLATFORM_SUPPORT', status: 'ACTIVE', isEmailVerified: true },
      { name: 'Platform Admin', email: 'padmin@cp.test', passwordHash: hash, platformRole: 'PLATFORM_ADMIN', status: 'ACTIVE', isEmailVerified: true },
      { name: 'Suspended Learner', email: 'suspended@cp.test', passwordHash: hash, platformRole: 'USER', status: 'SUSPENDED', isEmailVerified: true }
    ]);

    [instA, instB] = await Institution.create([
      { name: 'Alpha Engineering', slug: 'alpha-eng-cp', institutionType: 'UNIVERSITY', status: 'ACTIVE', verificationStatus: 'VERIFIED' },
      { name: 'Beta Engineering', slug: 'beta-eng-cp', institutionType: 'COLLEGE', status: 'ACTIVE', verificationStatus: 'VERIFIED' }
    ]);

    await InstitutionMembership.create([
      { userId: ownerStudent._id, institutionId: instA._id, role: 'STUDENT', status: 'ACTIVE', joinedAt: new Date() },
      { userId: sameInstPeer._id, institutionId: instA._id, role: 'STUDENT', status: 'ACTIVE', joinedAt: new Date() },
      { userId: sameInstTeacher._id, institutionId: instA._id, role: 'INSTITUTION_TEACHER', status: 'ACTIVE', joinedAt: new Date() },
      { userId: sameInstAdmin._id, institutionId: instA._id, role: 'INSTITUTION_ADMIN', status: 'ACTIVE', joinedAt: new Date() },
      { userId: otherInstAdmin._id, institutionId: instB._id, role: 'INSTITUTION_ADMIN', status: 'ACTIVE', joinedAt: new Date() },
      { userId: otherInstStudent._id, institutionId: instB._id, role: 'STUDENT', status: 'ACTIVE', joinedAt: new Date() }
    ]);

    ownerToken = generateAccessToken(ownerStudent);
    sameInstPeerToken = generateAccessToken(sameInstPeer);
    sameInstTeacherToken = generateAccessToken(sameInstTeacher);
    sameInstAdminToken = generateAccessToken(sameInstAdmin);
    otherInstAdminToken = generateAccessToken(otherInstAdmin);
    otherInstStudentToken = generateAccessToken(otherInstStudent);
    outsiderToken = generateAccessToken(outsiderUser);
    platformSupportToken = generateAccessToken(platformSupport);
    platformAdminToken = generateAccessToken(platformAdmin);
  });

  after(async () => {
    await mongoose.connection.db.dropDatabase();
    await mongoose.disconnect();
  });

  it('1. Rejects unauthenticated access (401) across all coding profile link endpoints', async () => {
    const fakeId = new mongoose.Types.ObjectId().toString();
    assert.equal((await request.get('/api/v1/profile/coding-platforms')).status, 401);
    assert.equal((await request.post('/api/v1/profile/coding-platforms').send({})).status, 401);
    assert.equal((await request.patch(`/api/v1/profile/coding-platforms/${fakeId}`).send({})).status, 401);
    assert.equal((await request.delete(`/api/v1/profile/coding-platforms/${fakeId}`)).status, 401);
    assert.equal((await request.get(`/api/v1/profile/${ownerStudent._id}/coding-platforms`)).status, 401);
  });

  it('2. Allows adding multiple custom free-text profile links with only platformName and profileUrl', async () => {
    const first = await request
      .post('/api/v1/profile/coding-platforms')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        platformName: 'GitHub Portfolio',
        profileUrl: 'https://github.com/owner-dev'
      });

    assert.equal(first.status, 201);
    assert.equal(first.body.success, true);
    assert.equal(first.body.data.platform.platformName, 'GitHub Portfolio');
    assert.equal(first.body.data.platform.profileUrl, 'https://github.com/owner-dev');
    assert.ok(first.body.data.platform.createdAt);
    assert.ok(first.body.data.platform.updatedAt);
    assert.equal(first.body.data.platform.username, undefined);
    assert.equal(first.body.data.platform.platform, undefined);

    const second = await request
      .post('/api/v1/profile/coding-platforms')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        platformName: 'Competitive Judge Profile',
        profileUrl: 'https://open.kattis.com/users/owner-dev'
      });

    assert.equal(second.status, 201);
    assert.equal(second.body.data.platform.platformName, 'Competitive Judge Profile');

    const third = await request
      .post('/api/v1/profile/coding-platforms')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        platformName: 'Personal Engineering Blog',
        profileUrl: 'http://blog.ownerdev.org/algorithms'
      });

    assert.equal(third.status, 201);

    const listRes = await request
      .get('/api/v1/profile/coding-platforms')
      .set('Authorization', `Bearer ${ownerToken}`);

    assert.equal(listRes.status, 200);
    assert.equal(listRes.body.data.platforms.length, 3);
    assert.deepEqual(
      listRes.body.data.platforms.map((p) => p.platformName),
      ['GitHub Portfolio', 'Competitive Judge Profile', 'Personal Engineering Blog']
    );
  });

  it('3. Validates platformName and allows only safe HTTP/HTTPS profile URLs', async () => {
    const unsafeUrls = [
      'javascript:alert(1)',
      'data:text/html,<script>alert(1)</script>',
      'file:///etc/passwd',
      'ftp://example.com/user',
      'not-a-valid-url',
      'https://localhost/profile',
      'https://user:secret@example.com/profile'
    ];

    for (const badUrl of unsafeUrls) {
      const res = await request
        .post('/api/v1/profile/coding-platforms')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({
          platformName: 'Custom Site',
          profileUrl: badUrl
        });
      assert.equal(res.status, 400, `Expected 400 for unsafe/malformed URL: ${badUrl}`);
    }

    // Reject empty or unsafe platformName
    const emptyName = await request
      .post('/api/v1/profile/coding-platforms')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        platformName: '   ',
        profileUrl: 'https://example.com/profile'
      });
    assert.equal(emptyName.status, 400);

    const xssName = await request
      .post('/api/v1/profile/coding-platforms')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        platformName: '<script>alert(1)</script>',
        profileUrl: 'https://example.com/profile'
      });
    assert.equal(xssName.status, 400);
  });

  it('4. Supports editing and deleting own links while blocking non-owners (403 OWNERSHIP_REQUIRED)', async () => {
    const listRes = await request
      .get('/api/v1/profile/coding-platforms')
      .set('Authorization', `Bearer ${ownerToken}`);
    const target = listRes.body.data.platforms[0];

    // Non-owner cannot edit or delete
    const otherEdit = await request
      .patch(`/api/v1/profile/coding-platforms/${target._id}`)
      .set('Authorization', `Bearer ${outsiderToken}`)
      .send({ platformName: 'Hijacked', profileUrl: 'https://evil.example.com/x' });
    assert.equal(otherEdit.status, 403);
    assert.equal(otherEdit.body.code, 'OWNERSHIP_REQUIRED');

    const adminDelete = await request
      .delete(`/api/v1/profile/coding-platforms/${target._id}`)
      .set('Authorization', `Bearer ${platformAdminToken}`);
    assert.equal(adminDelete.status, 403);
    assert.equal(adminDelete.body.code, 'OWNERSHIP_REQUIRED');

    // Owner edits cleanly
    const editRes = await request
      .patch(`/api/v1/profile/coding-platforms/${target._id}`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        platformName: 'GitHub Open Source',
        profileUrl: 'https://github.com/owner-dev-updated'
      });
    assert.equal(editRes.status, 200);
    assert.equal(editRes.body.data.platform.platformName, 'GitHub Open Source');
    assert.equal(editRes.body.data.platform.profileUrl, 'https://github.com/owner-dev-updated');

    // Owner deletes cleanly
    const delRes = await request
      .delete(`/api/v1/profile/coding-platforms/${target._id}`)
      .set('Authorization', `Bearer ${ownerToken}`);
    assert.equal(delRes.status, 200);
    assert.equal(delRes.body.data.removed, true);
    assert.equal(await ExternalCodingPlatform.findById(target._id), null);

    // Audit trail recorded
    const auditEvents = await AuditLog.find({
      actorId: ownerStudent._id,
      action: { $in: ['profile.coding_platform.created', 'profile.coding_platform.updated', 'profile.coding_platform.deleted'] }
    }).lean();
    assert.ok(auditEvents.length >= 3);
  });

  it('5. Enforces Career Passport RBAC and strict institution tenant isolation on cross-user reads', async () => {
    // Owner always reads own links via /:userId/coding-platforms
    const ownerSelf = await request
      .get(`/api/v1/profile/${ownerStudent._id}/coding-platforms`)
      .set('Authorization', `Bearer ${ownerToken}`);
    assert.equal(ownerSelf.status, 200);
    assert.equal(ownerSelf.body.data.platforms.length, 2);

    // Unauthorized viewers are strictly denied (403) — never expose private profiles
    for (const [label, tok] of [
      ['outsider individual', outsiderToken],
      ['same institution peer student', sameInstPeerToken],
      ['same institution teacher without talent pool perm', sameInstTeacherToken],
      ['other institution student', otherInstStudentToken],
      ['other institution admin (cross-tenant)', otherInstAdminToken],
      ['platform support without talent pool perm', platformSupportToken]
    ]) {
      const denied = await request
        .get(`/api/v1/profile/${ownerStudent._id}/coding-platforms`)
        .set('Authorization', `Bearer ${tok}`);
      assert.equal(denied.status, 403, `Expected 403 for ${label}, got ${denied.status}`);
      assert.equal(denied.body.code, 'PROFILE_VISIBILITY_FORBIDDEN');
    }

    // Same-institution admin (shared active tenant + career:view_talent_pool) can view active member links
    const sameAdminRes = await request
      .get(`/api/v1/profile/${ownerStudent._id}/coding-platforms`)
      .set('Authorization', `Bearer ${sameInstAdminToken}`);
    assert.equal(sameAdminRes.status, 200);
    assert.equal(sameAdminRes.body.data.platforms.length, 2);

    // Platform Admin (career:view_talent_pool) can view active learner links
    const platAdminRes = await request
      .get(`/api/v1/profile/${ownerStudent._id}/coding-platforms`)
      .set('Authorization', `Bearer ${platformAdminToken}`);
    assert.equal(platAdminRes.status, 200);
    assert.equal(platAdminRes.body.data.platforms.length, 2);

    // Suspended user's links are never exposed to external viewers
    await ExternalCodingPlatform.create({
      userId: suspendedUser._id,
      platformName: 'Suspended Portfolio',
      profileUrl: 'https://example.org/suspended'
    });
    const suspendedView = await request
      .get(`/api/v1/profile/${suspendedUser._id}/coding-platforms`)
      .set('Authorization', `Bearer ${platformAdminToken}`);
    assert.equal(suspendedView.status, 200);
    assert.deepEqual(suspendedView.body.data.platforms, []);
  });

  it('6. Safely migrates legacy schema documents and drops legacy unique indexes without losing profile links', async () => {
    const legacyUser = outsiderUser;
    const col = ExternalCodingPlatform.collection;

    // Clear earlier simplified docs so we can simulate a pre-migration legacy collection & unique index
    await col.deleteMany({});

    // Simulate a legacy database state with old unique index & old fields (platform enum, customPlatformName, username)
    await col.createIndex({ userId: 1, platformKey: 1 }, { unique: true, name: 'userId_1_platformKey_1' });
    await col.insertMany([
      {
        userId: legacyUser._id,
        platform: 'CODEFORCES',
        customPlatformName: '',
        platformKey: 'codeforces',
        username: 'legacy_cf',
        profileUrl: 'https://codeforces.com/profile/legacy_cf',
        displayName: '',
        visibility: 'PUBLIC',
        createdAt: new Date('2026-01-01T00:00:00Z'),
        updatedAt: new Date('2026-01-01T00:00:00Z')
      },
      {
        userId: legacyUser._id,
        platform: 'OTHER',
        customPlatformName: 'My Custom Judge',
        platformKey: 'other:my custom judge',
        username: 'legacy_judge',
        profileUrl: 'https://judge.example.edu/u/legacy_judge',
        displayName: '',
        visibility: 'PRIVATE',
        createdAt: new Date('2026-01-02T00:00:00Z'),
        updatedAt: new Date('2026-01-02T00:00:00Z')
      }
    ]);

    codingPlatformService.resetMigrationStateForTest();

    // Reading legacy user's links transparently migrates records and preserves both URLs
    const migratedRes = await request
      .get('/api/v1/profile/coding-platforms')
      .set('Authorization', `Bearer ${outsiderToken}`);

    assert.equal(migratedRes.status, 200);
    assert.equal(migratedRes.body.data.platforms.length, 2);
    assert.equal(migratedRes.body.data.platforms[0].platformName, 'Codeforces');
    assert.equal(migratedRes.body.data.platforms[0].profileUrl, 'https://codeforces.com/profile/legacy_cf');
    assert.equal(migratedRes.body.data.platforms[1].platformName, 'My Custom Judge');
    assert.equal(migratedRes.body.data.platforms[1].profileUrl, 'https://judge.example.edu/u/legacy_judge');

    // Legacy unique index was dropped so user can freely add multiple new custom links without E11000
    const addAfter1 = await request
      .post('/api/v1/profile/coding-platforms')
      .set('Authorization', `Bearer ${outsiderToken}`)
      .send({ platformName: 'Portfolio A', profileUrl: 'https://portfolio-a.example.dev' });
    assert.equal(addAfter1.status, 201);

    const addAfter2 = await request
      .post('/api/v1/profile/coding-platforms')
      .set('Authorization', `Bearer ${outsiderToken}`)
      .send({ platformName: 'Portfolio B', profileUrl: 'https://portfolio-b.example.dev' });
    assert.equal(addAfter2.status, 201);

    // Verify stored documents only carry the simplified schema fields
    const rawDocs = await col.find({ userId: legacyUser._id }).toArray();
    assert.equal(rawDocs.length, 4);
    for (const doc of rawDocs) {
      assert.ok(doc.platformName);
      assert.ok(doc.profileUrl);
      assert.equal(doc.platform, undefined);
      assert.equal(doc.platformKey, undefined);
      assert.equal(doc.username, undefined);
      assert.equal(doc.visibility, undefined);
    }
  });
});
