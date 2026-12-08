const { describe, it, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const mongoose = require('mongoose');
const supertest = require('supertest');
const { resolveTestDbUri } = require('./helpers/testDbUri');

const TEST_DB_URI = resolveTestDbUri('phase_e_modules_storage');

process.env.NODE_ENV = 'test';
process.env.JWT_ACCESS_SECRET = 'test-jwt-secret-min-32-chars-for-testing';

const app = require('../src/app');
const request = supertest(app);

const {
  User,
  Institution,
  InstitutionMembership,
  Tenant,
  DocumentType,
  TenantDocument,
  QuestionBank,
  Question,
  Exam,
  CommunityPost,
  CommunityComment,
  CommunityReport,
  Hackathon,
  HackathonTeam,
  HackathonSubmission,
  Notification
} = require('../src/models');
const AuditLog = require('../src/modules/rbac/models/AuditLog');
const { generateAccessToken } = require('../src/utils/tokenUtils');

describe('Phase E Suite — Exam Studio PATCH, Community, Hackathons & Persistent Tenant Document Storage', () => {
  let instA;
  let instB;
  let tenantA;
  let docType;
  let platformAdmin;
  let platformAdminToken;
  let instAAdmin;
  let instAAdminToken;
  let studentA1;
  let studentA1Token;
  let studentA2;
  let studentA2Token;
  let studentB1;
  let studentB1Token;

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
      Tenant.deleteMany({}),
      DocumentType.deleteMany({}),
      TenantDocument.deleteMany({}),
      QuestionBank.deleteMany({}),
      Question.deleteMany({}),
      Exam.deleteMany({}),
      CommunityPost.deleteMany({}),
      CommunityComment.deleteMany({}),
      CommunityReport.deleteMany({}),
      Hackathon.deleteMany({}),
      HackathonTeam.deleteMany({}),
      HackathonSubmission.deleteMany({}),
      Notification.deleteMany({}),
      AuditLog.collection.deleteMany({})
    ]);

    const passwordHash = await User.hashPassword('Password123!');
    [platformAdmin, instAAdmin, studentA1, studentA2, studentB1] = await User.create([
      { name: 'Plat Admin', email: 'plat@spaceone.dev', passwordHash, platformRole: 'PLATFORM_ADMIN', status: 'ACTIVE', isEmailVerified: true },
      { name: 'Inst A Admin', email: 'admin@a.edu', passwordHash, platformRole: 'USER', status: 'ACTIVE', isEmailVerified: true },
      { name: 'Student A1', email: 'a1@a.edu', passwordHash, platformRole: 'USER', status: 'ACTIVE', isEmailVerified: true },
      { name: 'Student A2', email: 'a2@a.edu', passwordHash, platformRole: 'USER', status: 'ACTIVE', isEmailVerified: true },
      { name: 'Student B1', email: 'b1@b.edu', passwordHash, platformRole: 'USER', status: 'ACTIVE', isEmailVerified: true }
    ]);

    tenantA = await Tenant.create({
      name: 'Alpha Tenant',
      slug: `alpha-ten-${Date.now()}`,
      tenantType: 'college',
      status: 'active'
    });

    docType = await DocumentType.create({
      name: 'Accreditation Certificate',
      key: `acc-cert-${Date.now()}`,
      scope: 'platform',
      isActive: true
    });

    [instA, instB] = await Institution.create([
      { name: 'Alpha Inst', slug: 'alpha-inst-e', institutionType: 'UNIVERSITY', status: 'ACTIVE', verificationStatus: 'VERIFIED', linkedTenantId: tenantA._id },
      { name: 'Beta Inst', slug: 'beta-inst-e', institutionType: 'COLLEGE', status: 'ACTIVE', verificationStatus: 'VERIFIED' }
    ]);

    await InstitutionMembership.create([
      { userId: instAAdmin._id, institutionId: instA._id, role: 'INSTITUTION_ADMIN', status: 'ACTIVE', joinedAt: new Date() },
      { userId: studentA1._id, institutionId: instA._id, role: 'STUDENT', status: 'ACTIVE', joinedAt: new Date() },
      { userId: studentA2._id, institutionId: instA._id, role: 'STUDENT', status: 'ACTIVE', joinedAt: new Date() },
      { userId: studentB1._id, institutionId: instB._id, role: 'STUDENT', status: 'ACTIVE', joinedAt: new Date() }
    ]);

    platformAdminToken = generateAccessToken(platformAdmin);
    instAAdminToken = generateAccessToken(instAAdmin);
    studentA1Token = generateAccessToken(studentA1);
    studentA2Token = generateAccessToken(studentA2);
    studentB1Token = generateAccessToken(studentB1);
  });

  after(async () => {
    if (tenantA?._id) {
      await fs.promises.rm(
        path.resolve(__dirname, '../uploads/tenant-documents', tenantA._id.toString()),
        { recursive: true, force: true }
      ).catch(() => {});
    }
    await mongoose.connection.db.dropDatabase();
    await mongoose.disconnect();
  });

  it('E1: PATCH /api/v1/exams/:examId updates exam sections & status cleanly and blocks unauthorized editors', async () => {
    const bank = await QuestionBank.create({
      title: 'OS Bank',
      subject: 'Operating Systems',
      ownerId: instAAdmin._id,
      institutionId: instA._id
    });
    const q = await Question.create({
      bankId: bank._id,
      type: 'MCQ',
      text: 'Which scheduler prevents starvation cleanly?',
      options: [{ id: 'A', text: 'MLFQ' }, { id: 'B', text: 'LIFO' }],
      correctAnswer: 'A',
      marks: 4
    });
    const exam = await Exam.create({
      title: 'OS Draft Quiz',
      durationMinutes: 20,
      scope: 'institution',
      institutionId: instA._id,
      ownerId: instAAdmin._id,
      status: 'draft'
    });

    // Student denied
    const deny = await request
      .patch(`/api/v1/exams/${exam._id}`)
      .set('Authorization', `Bearer ${studentA1Token}`)
      .send({ title: 'Hacked Exam' });
    assert.equal(deny.status, 403);

    // Authorized update + publish triggers deduplicated EXAM_PUBLISHED
    const ok = await request
      .patch(`/api/v1/exams/${exam._id}`)
      .set('Authorization', `Bearer ${instAAdminToken}`)
      .send({
        title: 'OS Final Assessment',
        durationMinutes: 45,
        sections: [{ title: 'Core OS', questionRefs: [q._id], marks: 4 }],
        status: 'published'
      });
    assert.equal(ok.status, 200);
    assert.equal(ok.body.data.title, 'OS Final Assessment');
    assert.equal(ok.body.data.sections.length, 1);
    assert.equal(ok.body.notificationSummary.createdCount, 2);
  });

  it('E2: enforces institution scoping on Community posts, locks threads, prevents duplicate reports & resolves moderation queue', async () => {
    const createRes = await request
      .post('/api/v1/community/posts')
      .set('Authorization', `Bearer ${studentA1Token}`)
      .send({
        title: 'Alpha Placement Prep Notes',
        body: 'Sharing system design checklist for Alpha campus interviews.',
        category: 'RESOURCE',
        scope: 'INSTITUTION',
        institutionId: instA._id
      });
    assert.equal(createRes.status, 201);
    const postId = createRes.body.data.post._id;

    // Cross-institution read & comment denied
    const crossRead = await request
      .get(`/api/v1/community/posts/${postId}`)
      .set('Authorization', `Bearer ${studentB1Token}`);
    assert.equal(crossRead.status, 403);

    // Same-institution upvote & comment succeed
    const upRes = await request
      .post(`/api/v1/community/posts/${postId}/upvote`)
      .set('Authorization', `Bearer ${studentA2Token}`);
    assert.equal(upRes.status, 200);
    assert.equal(upRes.body.data.upvoteCount, 1);

    const commRes = await request
      .post(`/api/v1/community/posts/${postId}/comments`)
      .set('Authorization', `Bearer ${studentA2Token}`)
      .send({ body: 'Thanks for sharing!' });
    assert.equal(commRes.status, 201);

    // Report + duplicate prevention
    const rep1 = await request
      .post('/api/v1/community/reports')
      .set('Authorization', `Bearer ${studentA2Token}`)
      .send({ targetType: 'POST', targetId: postId, reason: 'OFF_TOPIC' });
    assert.equal(rep1.status, 201);

    const repDup = await request
      .post('/api/v1/community/reports')
      .set('Authorization', `Bearer ${studentA2Token}`)
      .send({ targetType: 'POST', targetId: postId, reason: 'SPAM' });
    assert.equal(repDup.status, 409);

    // Inst A admin moderates & resolves report
    const modRes = await request
      .patch(`/api/v1/community/posts/${postId}/moderate`)
      .set('Authorization', `Bearer ${instAAdminToken}`)
      .send({ status: 'LOCKED', pinned: true });
    assert.equal(modRes.status, 200);
    assert.equal(modRes.body.data.post.status, 'LOCKED');

    const lockedComm = await request
      .post(`/api/v1/community/posts/${postId}/comments`)
      .set('Authorization', `Bearer ${studentA2Token}`)
      .send({ body: 'Should be rejected when locked' });
    assert.equal(lockedComm.status, 400);

    const resolveRes = await request
      .patch(`/api/v1/community/reports/${rep1.body.data.report._id}/resolve`)
      .set('Authorization', `Bearer ${instAAdminToken}`)
      .send({ status: 'RESOLVED', hideContent: true });
    assert.equal(resolveRes.status, 200);
    assert.equal((await CommunityPost.findById(postId).lean()).status, 'HIDDEN');
  });

  it('E3: runs end-to-end Hackathons (teams, invite codes, safe submission, judging, leaderboard & announcements)', async () => {
    const hackRes = await request
      .post('/api/v1/hackathons')
      .set('Authorization', `Bearer ${instAAdminToken}`)
      .send({
        title: 'Alpha Spring Buildathon',
        theme: 'Campus Intelligence',
        scope: 'INSTITUTION',
        institutionId: instA._id,
        maxTeamSize: 2,
        judges: [instAAdmin._id]
      });
    assert.equal(hackRes.status, 201);
    const hackId = hackRes.body.data.hackathon._id;

    // Cross-tenant denied
    const crossGet = await request
      .get(`/api/v1/hackathons/${hackId}`)
      .set('Authorization', `Bearer ${studentB1Token}`);
    assert.equal(crossGet.status, 403);

    // Team create & join
    const teamRes = await request
      .post(`/api/v1/hackathons/${hackId}/teams`)
      .set('Authorization', `Bearer ${studentA1Token}`)
      .send({ name: 'Team Quantum' });
    assert.equal(teamRes.status, 201);
    const inviteCode = teamRes.body.data.team.inviteCode;

    const joinRes = await request
      .post(`/api/v1/hackathons/${hackId}/teams/join`)
      .set('Authorization', `Bearer ${studentA2Token}`)
      .send({ inviteCode });
    assert.equal(joinRes.status, 200);
    assert.equal(joinRes.body.data.team.memberIds.length, 2);

    // Unsafe URL rejected
    const badSub = await request
      .post(`/api/v1/hackathons/${hackId}/submissions`)
      .set('Authorization', `Bearer ${studentA1Token}`)
      .send({ projectTitle: 'XSS Bot', summary: 'Bad URL check', repoUrl: 'javascript:alert(1)' });
    assert.equal(badSub.status, 400);

    // Valid submission
    const subRes = await request
      .post(`/api/v1/hackathons/${hackId}/submissions`)
      .set('Authorization', `Bearer ${studentA1Token}`)
      .send({
        projectTitle: 'Campus Navigator',
        summary: 'Accessible routing and timetable assistant.',
        repoUrl: 'https://github.com/example/campus-nav',
        techStack: ['React', 'Node.js']
      });
    assert.equal(subRes.status, 201);
    const subId = subRes.body.data.submission._id;

    // Non-judge student denied scoring -> 403
    const denyScore = await request
      .post(`/api/v1/hackathons/${hackId}/submissions/${subId}/score`)
      .set('Authorization', `Bearer ${studentA2Token}`)
      .send({ innovation: 10, execution: 10, impact: 10 });
    assert.equal(denyScore.status, 403);

    // Judge scores -> leaderboard reflects 27/30
    const okScore = await request
      .post(`/api/v1/hackathons/${hackId}/submissions/${subId}/score`)
      .set('Authorization', `Bearer ${instAAdminToken}`)
      .send({ innovation: 9, execution: 9, impact: 9, feedback: 'Clean engineering!' });
    assert.equal(okScore.status, 200);
    assert.equal(okScore.body.data.submission.averageScore, 27);

    // Announcement notifies both team members
    const annRes = await request
      .post(`/api/v1/hackathons/${hackId}/announcements`)
      .set('Authorization', `Bearer ${instAAdminToken}`)
      .send({ title: 'Demo Day Tomorrow', message: 'Prepare a 3-minute walkthrough.' });
    assert.equal(annRes.status, 201);
    assert.equal(annRes.body.data.notificationSummary.createdCount, 2);
  });

  it('E4: stores TenantDocument binaries in persistent object storage with magic-byte checks & cross-tenant download isolation', async () => {
    const pdfBuffer = Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\n%%EOF');

    // Invalid PDF signature rejected
    const badRes = await request
      .post('/api/v1/tenant-documents/upload')
      .set('Authorization', `Bearer ${platformAdminToken}`)
      .send({
        tenantId: tenantA._id,
        documentTypeId: docType._id,
        fileName: 'bad.pdf',
        mimeType: 'application/pdf',
        contentBase64: Buffer.from('not-a-pdf').toString('base64')
      });
    assert.equal(badRes.status, 400);

    // Platform Admin uploads valid binary PDF to Tenant A
    const upRes = await request
      .post('/api/v1/tenant-documents/upload')
      .set('Authorization', `Bearer ${platformAdminToken}`)
      .send({
        tenantId: tenantA._id,
        documentTypeId: docType._id,
        fileName: 'naac-cert.pdf',
        mimeType: 'application/pdf',
        contentBase64: pdfBuffer.toString('base64')
      });
    assert.equal(upRes.status, 201);
    const doc = upRes.body.data;
    assert.ok(doc.storageKey.startsWith('tenant-documents/'));

    // Cross-tenant outsider (studentB1) denied download -> 403
    const denyDl = await request
      .get(`/api/v1/tenant-documents/${doc._id}/download`)
      .set('Authorization', `Bearer ${studentB1Token}`);
    assert.equal(denyDl.status, 403);

    // Authorized Admin downloads exact bytes with nosniff + attachment
    const okDl = await request
      .get(`/api/v1/tenant-documents/${doc._id}/download`)
      .set('Authorization', `Bearer ${platformAdminToken}`);
    assert.equal(okDl.status, 200);
    assert.equal(okDl.headers['content-type'], 'application/pdf');
    assert.equal(okDl.headers['x-content-type-options'], 'nosniff');
    assert.equal(Buffer.compare(okDl.body, pdfBuffer), 0);
  });
});
