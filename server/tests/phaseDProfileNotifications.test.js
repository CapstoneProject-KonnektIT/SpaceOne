const { describe, it, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const mongoose = require('mongoose');
const supertest = require('supertest');
const { resolveTestDbUri } = require('./helpers/testDbUri');

const TEST_DB_URI = resolveTestDbUri('phase_d_profile_notif');

process.env.NODE_ENV = 'test';
process.env.JWT_ACCESS_SECRET = 'test-jwt-secret-min-32-chars-for-testing';

const app = require('../src/app');
const request = supertest(app);

const {
  User,
  Institution,
  InstitutionMembership,
  Department,
  Course,
  Enrollment,
  Assignment,
  AssignmentSubmission,
  Exam,
  Notification,
  NotificationDispatch
} = require('../src/models');
const AuditLog = require('../src/modules/rbac/models/AuditLog');
const { generateAccessToken } = require('../src/utils/tokenUtils');

const PNG_SAMPLE_BUFFER = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  Buffer.from('IHDR_FAKE_PNG_DATA_BODY')
]);

const JPEG_SAMPLE_BUFFER = Buffer.concat([
  Buffer.from([0xff, 0xd8, 0xff, 0xe0]),
  Buffer.from('JFIF_JPEG_SAMPLE_PAYLOAD')
]);

describe('Phase D Suite — Profile Picture Editor/Storage, Multi-Scope Targeted Notifications, Triggers & Chunking', () => {
  let platformAdmin;
  let platformAdminToken;
  let instAAdmin;
  let instAAdminToken;
  let instA;
  let instB;
  let deptCse;
  let deptBeta;
  let courseA;
  let studentA1;
  let studentA1Token;
  let studentA2;
  let studentA3;
  let studentB1;

  before(async () => {
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }
    await mongoose.connect(TEST_DB_URI);
    await mongoose.connection.db.dropDatabase();
  });

  beforeEach(async () => {
    await Promise.all([
      User.deleteMany({}),
      Institution.deleteMany({}),
      InstitutionMembership.deleteMany({}),
      Department.deleteMany({}),
      Course.deleteMany({}),
      Enrollment.deleteMany({}),
      Assignment.deleteMany({}),
      AssignmentSubmission.deleteMany({}),
      Exam.deleteMany({}),
      Notification.deleteMany({}),
      NotificationDispatch.deleteMany({}),
      AuditLog.collection.deleteMany({})
    ]);

    const passwordHash = await User.hashPassword('Password123!');
    [platformAdmin, instAAdmin, studentA1, studentA2, studentA3, studentB1] = await User.create([
      {
        name: 'Platform Admin',
        email: 'padmin@spaceone.dev',
        passwordHash,
        platformRole: 'PLATFORM_ADMIN',
        status: 'ACTIVE',
        isEmailVerified: true
      },
      {
        name: 'Inst Alpha Admin',
        email: 'admin@alpha.edu',
        passwordHash,
        platformRole: 'USER',
        status: 'ACTIVE',
        isEmailVerified: true
      },
      {
        name: 'Student A1',
        email: 's1@alpha.edu',
        passwordHash,
        platformRole: 'USER',
        status: 'ACTIVE',
        isEmailVerified: true
      },
      {
        name: 'Student A2',
        email: 's2@alpha.edu',
        passwordHash,
        platformRole: 'USER',
        status: 'ACTIVE',
        isEmailVerified: true
      },
      {
        name: 'Student A3',
        email: 's3@alpha.edu',
        passwordHash,
        platformRole: 'USER',
        status: 'ACTIVE',
        isEmailVerified: true
      },
      {
        name: 'Student B1',
        email: 'sb1@beta.edu',
        passwordHash,
        platformRole: 'USER',
        status: 'ACTIVE',
        isEmailVerified: true
      }
    ]);

    [instA, instB] = await Institution.create([
      {
        name: 'Alpha University',
        slug: 'alpha-uni',
        institutionType: 'UNIVERSITY',
        status: 'ACTIVE',
        verificationStatus: 'VERIFIED'
      },
      {
        name: 'Beta College',
        slug: 'beta-col',
        institutionType: 'COLLEGE',
        status: 'ACTIVE',
        verificationStatus: 'VERIFIED'
      }
    ]);

    [deptCse, deptBeta] = await Department.create([
      { institutionId: instA._id, name: 'Computer Science', normalizedName: 'computer science', code: 'CSE', status: 'ACTIVE' },
      { institutionId: instB._id, name: 'Mechanical', normalizedName: 'mechanical', code: 'MECH', status: 'ACTIVE' }
    ]);

    await InstitutionMembership.create([
      { userId: instAAdmin._id, institutionId: instA._id, role: 'INSTITUTION_ADMIN', status: 'ACTIVE', joinedAt: new Date() },
      { userId: studentA1._id, institutionId: instA._id, role: 'STUDENT', departmentId: deptCse._id, batch: '2026', status: 'ACTIVE', joinedAt: new Date() },
      { userId: studentA2._id, institutionId: instA._id, role: 'STUDENT', departmentId: deptCse._id, batch: '2026', status: 'ACTIVE', joinedAt: new Date() },
      { userId: studentA3._id, institutionId: instA._id, role: 'STUDENT', departmentId: null, batch: '2027', status: 'ACTIVE', joinedAt: new Date() },
      { userId: studentB1._id, institutionId: instB._id, role: 'STUDENT', departmentId: deptBeta._id, batch: '2026', status: 'ACTIVE', joinedAt: new Date() }
    ]);

    courseA = await Course.create({
      title: 'Distributed Systems 101',
      slug: `dist-sys-${Date.now()}`,
      scope: 'institution',
      institutionId: instA._id,
      ownerId: instAAdmin._id,
      status: 'published'
    });

    await Enrollment.create([
      { userId: studentA1._id, courseId: courseA._id, institutionId: instA._id, status: 'active' }
    ]);

    platformAdminToken = generateAccessToken(platformAdmin);
    instAAdminToken = generateAccessToken(instAAdmin);
    studentA1Token = generateAccessToken(studentA1);
  });

  after(async () => {
    if (studentA1?._id) {
      await fs.promises.rm(
        path.resolve(__dirname, '../uploads/avatars', studentA1._id.toString()),
        { recursive: true, force: true }
      ).catch(() => {});
    }
    await mongoose.connection.db.dropDatabase();
    await mongoose.disconnect();
  });

  it('D1: uploads valid PNG/JPEG avatars, rejects SVG/fake-magic/oversized files, serves public image safely, and cleans up on replace/delete', async () => {
    // Reject SVG
    const svgRes = await request
      .post('/api/v1/users/me/avatar')
      .set('Authorization', `Bearer ${studentA1Token}`)
      .send({
        fileName: 'xss.svg',
        mimeType: 'image/svg+xml',
        contentBase64: Buffer.from('<svg onload=alert(1)></svg>').toString('base64')
      });
    assert.equal(svgRes.status, 400);

    // Reject fake magic bytes claiming PNG
    const fakeRes = await request
      .post('/api/v1/users/me/avatar')
      .set('Authorization', `Bearer ${studentA1Token}`)
      .send({
        fileName: 'fake.png',
        mimeType: 'image/png',
        contentBase64: Buffer.from('not-actually-a-png-header').toString('base64')
      });
    assert.equal(fakeRes.status, 400);

    // Reject >2MB payload
    const oversizedBuf = Buffer.concat([PNG_SAMPLE_BUFFER, Buffer.alloc(2 * 1024 * 1024 + 32)]);
    const bigRes = await request
      .post('/api/v1/users/me/avatar')
      .set('Authorization', `Bearer ${studentA1Token}`)
      .send({
        fileName: 'huge.png',
        mimeType: 'image/png',
        contentBase64: oversizedBuf.toString('base64')
      });
    assert.equal(bigRes.status, 400);

    // Valid PNG upload
    const up1 = await request
      .post('/api/v1/users/me/avatar')
      .set('Authorization', `Bearer ${studentA1Token}`)
      .send({
        fileName: 'portrait.png',
        mimeType: 'image/png',
        contentBase64: `data:image/png;base64,${PNG_SAMPLE_BUFFER.toString('base64')}`
      });
    assert.equal(up1.status, 201);
    const url1 = up1.body.data.avatarUrl;
    assert.match(url1, /^\/api\/v1\/users\/avatars\/[a-f0-9-]+$/i);
    const storedUser1 = await User.findById(studentA1._id).lean();
    const path1 = path.resolve(__dirname, '../uploads', storedUser1.avatarStorageKey);
    assert.equal(fs.existsSync(path1), true);

    // Public fetch serves exact PNG bytes with nosniff
    const fetch1 = await request.get(url1);
    assert.equal(fetch1.status, 200);
    assert.equal(fetch1.headers['content-type'], 'image/png');
    assert.equal(fetch1.headers['x-content-type-options'], 'nosniff');
    assert.equal(Buffer.compare(fetch1.body, PNG_SAMPLE_BUFFER), 0);

    // Replacement JPEG cleans up previous PNG from storage
    const up2 = await request
      .post('/api/v1/users/me/avatar')
      .set('Authorization', `Bearer ${studentA1Token}`)
      .send({
        fileName: 'updated.jpg',
        mimeType: 'image/jpeg',
        contentBase64: JPEG_SAMPLE_BUFFER.toString('base64')
      });
    assert.equal(up2.status, 201);
    const storedUser2 = await User.findById(studentA1._id).lean();
    const path2 = path.resolve(__dirname, '../uploads', storedUser2.avatarStorageKey);
    assert.equal(fs.existsSync(path2), true);
    assert.equal(fs.existsSync(path1), false);

    // DELETE removes avatarUrl & cleans up storage
    const delRes = await request
      .delete('/api/v1/users/me/avatar')
      .set('Authorization', `Bearer ${studentA1Token}`);
    assert.equal(delRes.status, 200);
    assert.equal(delRes.body.data.removed, true);
    assert.equal(fs.existsSync(path2), false);
    const clearedUser = await User.findById(studentA1._id).lean();
    assert.equal(clearedUser.avatarUrl, '');
  });

  it('D2: enforces scoped targeted notification dispatch (INSTITUTION, DEPARTMENT, COURSE, BATCH, USER, PLATFORM) and denies cross-tenant targeting', async () => {
    // Student cannot dispatch
    const studentDeny = await request
      .post('/api/v1/notifications/dispatch')
      .set('Authorization', `Bearer ${studentA1Token}`)
      .send({ targetScope: 'INSTITUTION', targetFilters: { institutionId: instA._id }, title: 'Hi', message: 'Test' });
    assert.equal(studentDeny.status, 403);

    // Inst A Admin cannot use PLATFORM scope or target Inst B / Beta Dept / Student B1
    const platDeny = await request
      .post('/api/v1/notifications/dispatch')
      .set('Authorization', `Bearer ${instAAdminToken}`)
      .send({ targetScope: 'PLATFORM', title: 'Spam', message: 'All' });
    assert.equal(platDeny.status, 403);

    const crossInstDeny = await request
      .post('/api/v1/notifications/dispatch')
      .set('Authorization', `Bearer ${instAAdminToken}`)
      .send({ targetScope: 'DEPARTMENT', targetFilters: { departmentId: deptBeta._id }, title: 'Cross', message: 'Test' });
    assert.equal(crossInstDeny.status, 403);

    const crossUserDeny = await request
      .post('/api/v1/notifications/dispatch')
      .set('Authorization', `Bearer ${instAAdminToken}`)
      .send({
        targetScope: 'SELECTED_USERS',
        targetFilters: { userIds: [studentA1._id, studentB1._id] },
        title: 'Mixed',
        message: 'Cross tenant user'
      });
    assert.equal(crossUserDeny.status, 403);

    // Preview + Dispatch BATCH 2026 -> delivers strictly to studentA1 & studentA2
    const previewRes = await request
      .post('/api/v1/notifications/preview-audience')
      .set('Authorization', `Bearer ${instAAdminToken}`)
      .send({ targetScope: 'BATCH', targetFilters: { institutionId: instA._id, batch: '2026' } });
    assert.equal(previewRes.status, 200);
    assert.equal(previewRes.body.data.estimatedCount, 2);

    const batchRes = await request
      .post('/api/v1/notifications/dispatch')
      .set('Authorization', `Bearer ${instAAdminToken}`)
      .send({
        targetScope: 'BATCH',
        targetFilters: { institutionId: instA._id, batch: '2026' },
        title: 'Placement Orientation 2026',
        message: 'Mandatory briefing tomorrow at 10 AM.',
        actionUrl: '/careers/opportunities'
      });
    assert.equal(batchRes.status, 201);
    assert.equal(batchRes.body.data.delivery.deliveredCount, 2);

    // Dispatch COURSE -> notifies enrolled studentA1 only
    const courseRes = await request
      .post('/api/v1/notifications/dispatch')
      .set('Authorization', `Bearer ${instAAdminToken}`)
      .send({
        targetScope: 'COURSE',
        targetFilters: { courseId: courseA._id },
        title: 'Lab Notes Posted',
        message: 'Check module 3 slides.'
      });
    assert.equal(courseRes.status, 201);
    assert.equal(courseRes.body.data.delivery.deliveredCount, 1);

    assert.equal(await Notification.countDocuments({ recipientId: studentA1._id }), 2);
    assert.equal(await Notification.countDocuments({ recipientId: studentA2._id }), 1);
    assert.equal(await Notification.countDocuments({ recipientId: studentA3._id }), 0);
    assert.equal(await Notification.countDocuments({ recipientId: studentB1._id }), 0);

    // Platform Admin can dispatch PLATFORM
    const platOk = await request
      .post('/api/v1/notifications/dispatch')
      .set('Authorization', `Bearer ${platformAdminToken}`)
      .send({
        targetScope: 'PLATFORM',
        title: 'Scheduled Maintenance',
        message: 'Brief maintenance window Sunday 02:00 UTC.'
      });
    assert.equal(platOk.status, 201);
    assert.equal(platOk.body.data.delivery.deliveredCount, 5); // 6 active users minus sender
  });

  it('D2 & D3: fires ASSIGNMENT_GRADED & deduplicated EXAM_PUBLISHED triggers and tracks chunked delivery metrics', async () => {
    // 1. ASSIGNMENT_GRADED trigger
    const futureDue = new Date(Date.now() + 5 * 86400000).toISOString();
    const assignRes = await request
      .post('/api/v1/assignments')
      .set('Authorization', `Bearer ${instAAdminToken}`)
      .send({
        courseId: String(courseA._id),
        title: 'Raft Consensus Proof',
        instructions: 'Write invariant proofs for leader election safety.',
        dueAt: futureDue,
        maxScore: 50,
        status: 'published',
        targetAudience: { mode: 'ALL_ENROLLED' }
      });
    assert.equal(assignRes.status, 201);

    const subRes = await request
      .post(`/api/v1/assignments/${assignRes.body.data._id}/submissions`)
      .set('Authorization', `Bearer ${studentA1Token}`)
      .send({ content: 'Formal invariant proof attached.' });
    assert.equal(subRes.status, 201);

    const gradeRes = await request
      .patch(`/api/v1/assignment-submissions/${subRes.body.data._id}/grade`)
      .set('Authorization', `Bearer ${instAAdminToken}`)
      .send({ score: 48, feedback: 'Rigorous proof' });
    assert.equal(gradeRes.status, 200);

    const gradeNotif = await Notification.findOne({
      recipientId: studentA1._id,
      type: 'ASSIGNMENT_GRADED'
    }).lean();
    assert.ok(gradeNotif);
    assert.ok(gradeNotif.message.includes('48 / 50'));

    // 2. EXAM_PUBLISHED idempotent trigger
    const exam = await Exam.create({
      courseId: courseA._id,
      title: 'Midterm Exam',
      durationMinutes: 60,
      scope: 'institution',
      institutionId: instA._id,
      ownerId: instAAdmin._id,
      status: 'draft'
    });

    const pub1 = await request
      .post(`/api/v1/exams/${exam._id}/publish`)
      .set('Authorization', `Bearer ${instAAdminToken}`);
    assert.equal(pub1.status, 200);
    assert.equal(pub1.body.data.notificationSummary.createdCount, 1);

    const pub2 = await request
      .post(`/api/v1/exams/${exam._id}/publish`)
      .set('Authorization', `Bearer ${instAAdminToken}`);
    assert.equal(pub2.status, 200);
    assert.equal(pub2.body.data.notificationSummary.createdCount, 0);

    // 3. D3 chunked delivery tracking (5 recipients / chunkSize 2 => 3 chunks)
    const chunkRes = await request
      .post('/api/v1/notifications/dispatch')
      .set('Authorization', `Bearer ${platformAdminToken}`)
      .send({
        targetScope: 'PLATFORM',
        chunkSize: 2,
        title: 'Chunked Broadcast Test',
        message: 'Verify batch delivery accounting across chunks.'
      });
    assert.equal(chunkRes.status, 201);
    const deliv = chunkRes.body.data.delivery;
    assert.equal(deliv.totalRecipients, 5);
    assert.equal(deliv.deliveredCount, 5);
    assert.equal(deliv.failedCount, 0);
    assert.equal(deliv.chunksProcessed, 3);
    assert.equal(deliv.status, 'COMPLETED');

    const histRes = await request
      .get('/api/v1/notifications/dispatches')
      .set('Authorization', `Bearer ${platformAdminToken}`);
    assert.equal(histRes.status, 200);
    assert.ok(histRes.body.data.dispatches.length >= 1);
  });
});
