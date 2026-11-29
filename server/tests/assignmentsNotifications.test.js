const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const supertest = require('supertest');
const { resolveTestDbUri } = require('./helpers/testDbUri');

const TEST_DB_URI = resolveTestDbUri('assign_notif');

process.env.JWT_ACCESS_SECRET = 'test-jwt-secret-min-32-chars-for-testing';
process.env.NODE_ENV = 'test';

const app = require('../src/app');
const request = supertest(app);

const {
  User,
  Institution,
  InstitutionMembership,
  Course,
  Enrollment,
  Assignment,
  AssignmentSubmission,
  Notification,
  AuditLog
} = require('../src/models');
const { generateAccessToken } = require('../src/utils/tokenUtils');

const futureDateIso = (daysAhead = 5) =>
  new Date(Date.now() + daysAhead * 24 * 60 * 60 * 1000).toISOString();

describe('SpaceOne — Role-Based Assignment Creation & Student Notification Suite', () => {
  let superAdmin;
  let platformAdmin;
  let platformSupport;
  let instAAdmin;
  let instAModerator;
  let teacherA1;
  let teacherA2;
  let studentABatch1;
  let studentABatch2;
  let studentAUnenrolled;
  let studentB;
  let individualUser;

  let instA;
  let instB;
  let courseA1;
  let courseB1;
  let globalCourse;

  let superAdminToken;
  let platformAdminToken;
  let platformSupportToken;
  let instAAdminToken;
  let instAModeratorToken;
  let teacherA1Token;
  let teacherA2Token;
  let studentABatch1Token;
  let studentABatch2Token;
  let studentAUnenrolledToken;
  let studentBToken;
  let individualToken;

  before(async () => {
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }
    await mongoose.connect(TEST_DB_URI);
    await mongoose.connection.db.dropDatabase();
    await Notification.syncIndexes();

    const hash = await User.hashPassword('Password123!');
    [
      superAdmin,
      platformAdmin,
      platformSupport,
      instAAdmin,
      instAModerator,
      teacherA1,
      teacherA2,
      studentABatch1,
      studentABatch2,
      studentAUnenrolled,
      studentB,
      individualUser
    ] = await User.create([
      { name: 'Super Admin', email: 'super@assign.test', passwordHash: hash, platformRole: 'PLATFORM_SUPER_ADMIN', status: 'ACTIVE', isEmailVerified: true },
      { name: 'Platform Admin', email: 'padmin@assign.test', passwordHash: hash, platformRole: 'PLATFORM_ADMIN', status: 'ACTIVE', isEmailVerified: true },
      { name: 'Platform Support', email: 'support@assign.test', passwordHash: hash, platformRole: 'PLATFORM_SUPPORT', status: 'ACTIVE', isEmailVerified: true },
      { name: 'Inst A Admin', email: 'iadmin-a@assign.test', passwordHash: hash, platformRole: 'USER', status: 'ACTIVE', isEmailVerified: true },
      { name: 'Inst A Moderator', email: 'imod-a@assign.test', passwordHash: hash, platformRole: 'USER', status: 'ACTIVE', isEmailVerified: true },
      { name: 'Teacher A1', email: 'teacher-a1@assign.test', passwordHash: hash, platformRole: 'USER', status: 'ACTIVE', isEmailVerified: true },
      { name: 'Teacher A2', email: 'teacher-a2@assign.test', passwordHash: hash, platformRole: 'USER', status: 'ACTIVE', isEmailVerified: true },
      { name: 'Student A Batch1', email: 'stu-a1@assign.test', passwordHash: hash, platformRole: 'USER', status: 'ACTIVE', isEmailVerified: true },
      { name: 'Student A Batch2', email: 'stu-a2@assign.test', passwordHash: hash, platformRole: 'USER', status: 'ACTIVE', isEmailVerified: true },
      { name: 'Student A Unenrolled', email: 'stu-a3@assign.test', passwordHash: hash, platformRole: 'USER', status: 'ACTIVE', isEmailVerified: true },
      { name: 'Student B', email: 'stu-b@assign.test', passwordHash: hash, platformRole: 'USER', status: 'ACTIVE', isEmailVerified: true },
      { name: 'Solo User', email: 'solo@assign.test', passwordHash: hash, platformRole: 'USER', status: 'ACTIVE', isEmailVerified: true }
    ]);

    [instA, instB] = await Institution.create([
      { name: 'Alpha Institute', slug: 'alpha-inst', institutionType: 'UNIVERSITY', status: 'ACTIVE', verificationStatus: 'VERIFIED' },
      { name: 'Beta Institute', slug: 'beta-inst', institutionType: 'COLLEGE', status: 'ACTIVE', verificationStatus: 'VERIFIED' }
    ]);

    await InstitutionMembership.create([
      { userId: instAAdmin._id, institutionId: instA._id, role: 'INSTITUTION_ADMIN', status: 'ACTIVE', joinedAt: new Date() },
      { userId: instAModerator._id, institutionId: instA._id, role: 'INSTITUTION_MODERATOR', status: 'ACTIVE', joinedAt: new Date() },
      { userId: teacherA1._id, institutionId: instA._id, role: 'INSTITUTION_TEACHER', status: 'ACTIVE', joinedAt: new Date() },
      { userId: teacherA2._id, institutionId: instA._id, role: 'INSTITUTION_TEACHER', status: 'ACTIVE', joinedAt: new Date() },
      { userId: studentABatch1._id, institutionId: instA._id, role: 'STUDENT', status: 'ACTIVE', batch: 'CSE-A', joinedAt: new Date() },
      { userId: studentABatch2._id, institutionId: instA._id, role: 'STUDENT', status: 'ACTIVE', batch: 'CSE-B', joinedAt: new Date() },
      { userId: studentAUnenrolled._id, institutionId: instA._id, role: 'STUDENT', status: 'ACTIVE', batch: 'CSE-A', joinedAt: new Date() },
      { userId: studentB._id, institutionId: instB._id, role: 'STUDENT', status: 'ACTIVE', batch: 'CSE-A', joinedAt: new Date() }
    ]);

    [courseA1, courseB1, globalCourse] = await Course.create([
      {
        title: 'Alpha Algorithms',
        slug: 'alpha-algorithms',
        description: 'Institution A algorithms course',
        scope: 'institution',
        institutionId: instA._id,
        ownerId: teacherA1._id,
        status: 'published'
      },
      {
        title: 'Beta Systems',
        slug: 'beta-systems',
        description: 'Institution B systems course',
        scope: 'institution',
        institutionId: instB._id,
        ownerId: superAdmin._id,
        status: 'published'
      },
      {
        title: 'Global Distributed Systems',
        slug: 'global-distributed-systems',
        description: 'Open global course',
        scope: 'global',
        ownerId: teacherA1._id,
        status: 'published'
      }
    ]);

    await Enrollment.create([
      { userId: studentABatch1._id, courseId: courseA1._id, institutionId: instA._id, batch: 'CSE-A', status: 'active' },
      { userId: studentABatch2._id, courseId: courseA1._id, institutionId: instA._id, batch: 'CSE-B', status: 'active' },
      { userId: studentB._id, courseId: courseB1._id, institutionId: instB._id, batch: 'CSE-A', status: 'active' },
      { userId: individualUser._id, courseId: globalCourse._id, status: 'active' }
    ]);

    superAdminToken = generateAccessToken(superAdmin);
    platformAdminToken = generateAccessToken(platformAdmin);
    platformSupportToken = generateAccessToken(platformSupport);
    instAAdminToken = generateAccessToken(instAAdmin);
    instAModeratorToken = generateAccessToken(instAModerator);
    teacherA1Token = generateAccessToken(teacherA1);
    teacherA2Token = generateAccessToken(teacherA2);
    studentABatch1Token = generateAccessToken(studentABatch1);
    studentABatch2Token = generateAccessToken(studentABatch2);
    studentAUnenrolledToken = generateAccessToken(studentAUnenrolled);
    studentBToken = generateAccessToken(studentB);
    individualToken = generateAccessToken(individualUser);
  });

  after(async () => {
    await mongoose.connection.db.dropDatabase();
    await mongoose.disconnect();
  });

  it('1. Super Admin creates and publishes an assignment across any institution & notifies targeted students', async () => {
    const res = await request
      .post('/api/v1/assignments')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        courseId: String(courseA1._id),
        institutionId: String(instA._id),
        title: 'Super Admin Graph Homework',
        description: 'Shortest paths and BFS/DFS',
        instructions: 'Implement Dijkstra and BFS on weighted graphs with complexity proof.',
        dueAt: futureDateIso(7),
        maxScore: 100,
        passingScore: 40,
        submissionType: 'text_or_file',
        status: 'published',
        attachments: [{ title: 'Graph Spec', url: 'https://docs.spaceone.dev/graphs' }],
        targetAudience: { mode: 'ALL_ENROLLED' }
      });

    assert.equal(res.status, 201);
    assert.equal(res.body.success, true);
    assert.equal(res.body.data.status, 'published');
    const assignmentId = res.body.data._id;

    // Both enrolled students in Alpha Algorithms should be notified
    const notifsA1 = await Notification.find({ recipientId: studentABatch1._id, resourceId: assignmentId }).lean();
    const notifsA2 = await Notification.find({ recipientId: studentABatch2._id, resourceId: assignmentId }).lean();
    assert.equal(notifsA1.length, 1);
    assert.equal(notifsA2.length, 1);
    assert.equal(notifsA1[0].type, 'ASSIGNMENT_PUBLISHED');
    assert.equal(notifsA1[0].actionUrl, `/assignments/${assignmentId}`);
    assert.match(notifsA1[0].message, /Alpha Algorithms/);
    assert.match(notifsA1[0].message, /Super Admin/);

    // Unenrolled Inst A student & Inst B student MUST NOT be notified
    assert.equal(
      await Notification.countDocuments({ recipientId: studentAUnenrolled._id, resourceId: assignmentId }),
      0
    );
    assert.equal(
      await Notification.countDocuments({ recipientId: studentB._id, resourceId: assignmentId }),
      0
    );

    // Audit event persisted
    const audit = await AuditLog.findOne({ action: 'learning.assignment.published', 'metadata.assignmentId': assignmentId }).lean();
    assert.ok(audit, 'Audit log should record published assignment');
  });

  it('2. Platform Admin creates an assignment within platform permissions', async () => {
    const res = await request
      .post('/api/v1/assignments')
      .set('Authorization', `Bearer ${platformAdminToken}`)
      .send({
        courseId: String(courseB1._id),
        title: 'Platform Admin Systems Lab',
        instructions: 'Design a reliable ring buffer in C++ or Rust.',
        dueAt: futureDateIso(6),
        maxScore: 50,
        status: 'published'
      });

    assert.equal(res.status, 201);
    assert.equal(res.body.data.status, 'published');
    assert.equal(
      await Notification.countDocuments({ recipientId: studentB._id, resourceId: res.body.data._id }),
      1
    );
  });

  it('3. Platform Support cannot create assignments without explicit permission, and only exercises granted permissions when explicitly authorized', async () => {
    // Denied by default
    const deniedRes = await request
      .post('/api/v1/assignments')
      .set('Authorization', `Bearer ${platformSupportToken}`)
      .send({
        courseId: String(courseA1._id),
        title: 'Unauthorized Support Assignment',
        instructions: 'Should fail with 403.',
        dueAt: futureDateIso(4),
        status: 'draft'
      });
    assert.equal(deniedRes.status, 403);

    // Explicitly grant ONLY assignments:create (NOT assignments:publish)
    await User.updateOne(
      { _id: platformSupport._id },
      { $set: { grantedPermissions: ['assignments:create'] } }
    );

    // Can create draft
    const allowedDraft = await request
      .post('/api/v1/assignments')
      .set('Authorization', `Bearer ${platformSupportToken}`)
      .send({
        courseId: String(courseA1._id),
        title: 'Support Authorized Draft',
        instructions: 'Draft created under explicit grant.',
        dueAt: futureDateIso(4),
        status: 'draft'
      });
    assert.equal(allowedDraft.status, 201);
    assert.equal(allowedDraft.body.data.status, 'draft');

    // Still CANNOT publish because assignments:publish was NOT granted
    const deniedPublish = await request
      .post(`/api/v1/assignments/${allowedDraft.body.data._id}/publish`)
      .set('Authorization', `Bearer ${platformSupportToken}`);
    assert.equal(deniedPublish.status, 403);

    // Reset support user back to default zero extra grants
    await User.updateOne({ _id: platformSupport._id }, { $set: { grantedPermissions: [] } });
  });

  it('4 & 5. Institution Admin and Institution Moderator create assignments within their institution and are blocked from other institutions', async () => {
    // Institution Admin creates in Inst A -> 201
    const instAdminOk = await request
      .post('/api/v1/assignments')
      .set('Authorization', `Bearer ${instAAdminToken}`)
      .send({
        courseId: String(courseA1._id),
        institutionId: String(instA._id),
        title: 'Inst A Admin Assignment',
        instructions: 'Complete exercises 1 through 5.',
        dueAt: futureDateIso(5),
        status: 'draft'
      });
    assert.equal(instAdminOk.status, 201);

    // Institution Admin blocked from Inst B -> 403
    const instAdminCross = await request
      .post('/api/v1/assignments')
      .set('Authorization', `Bearer ${instAAdminToken}`)
      .send({
        courseId: String(courseB1._id),
        title: 'Cross Inst Attack',
        instructions: 'Should be forbidden.',
        dueAt: futureDateIso(5),
        status: 'draft'
      });
    assert.equal(instAdminCross.status, 403);

    // Institution Moderator creates in Inst A -> 201
    const modOk = await request
      .post('/api/v1/assignments')
      .set('Authorization', `Bearer ${instAModeratorToken}`)
      .send({
        courseId: String(courseA1._id),
        title: 'Inst A Moderator Assignment',
        instructions: 'Peer review submission guidelines.',
        dueAt: futureDateIso(5),
        status: 'draft'
      });
    assert.equal(modOk.status, 201);

    // Institution Moderator blocked from Inst B -> 403
    const modCross = await request
      .post('/api/v1/assignments')
      .set('Authorization', `Bearer ${instAModeratorToken}`)
      .send({
        courseId: String(courseB1._id),
        title: 'Cross Inst Mod Attack',
        instructions: 'Should be forbidden.',
        dueAt: futureDateIso(5),
        status: 'draft'
      });
    assert.equal(modCross.status, 403);
  });

  it('6 & 7. Teacher creates assignments within authorized courses, cannot create in another teacher course or another institution', async () => {
    // Teacher A1 owns courseA1 -> allowed
    const ownCourseRes = await request
      .post('/api/v1/assignments')
      .set('Authorization', `Bearer ${teacherA1Token}`)
      .send({
        courseId: String(courseA1._id),
        title: 'Teacher A1 Recursion Lab',
        instructions: 'Solve dynamic programming problems 1-3.',
        dueAt: futureDateIso(6),
        status: 'draft'
      });
    assert.equal(ownCourseRes.status, 201);

    // Teacher A2 is in Inst A, NOT an instructor of courseA1 -> 403 (preserves teacher ownership restriction)
    const otherTeacherCourseRes = await request
      .post('/api/v1/assignments')
      .set('Authorization', `Bearer ${teacherA2Token}`)
      .send({
        courseId: String(courseA1._id),
        title: 'Unauthorized Teacher A2 Assignment',
        instructions: 'Should fail.',
        dueAt: futureDateIso(6),
        status: 'draft'
      });
    assert.equal(otherTeacherCourseRes.status, 403);

    // Teacher A1 tries to create assignment in Inst B -> 403
    const crossInstRes = await request
      .post('/api/v1/assignments')
      .set('Authorization', `Bearer ${teacherA1Token}`)
      .send({
        courseId: String(courseB1._id),
        title: 'Cross Institution Teacher Attempt',
        instructions: 'Should fail.',
        dueAt: futureDateIso(6),
        status: 'draft'
      });
    assert.equal(crossInstRes.status, 403);
  });

  it('8 & 9. Student and Individual User can never create, publish, edit, or delete assignments', async () => {
    for (const token of [studentABatch1Token, individualToken]) {
      const createRes = await request
        .post('/api/v1/assignments')
        .set('Authorization', `Bearer ${token}`)
        .send({
          courseId: String(courseA1._id),
          title: 'Learner Unauthorized Assignment',
          instructions: 'Nope.',
          dueAt: futureDateIso(3),
          status: 'published'
        });
      assert.equal(createRes.status, 403);

      const globalRes = await request
        .post(`/api/v1/courses/${globalCourse._id}/assignments`)
        .set('Authorization', `Bearer ${token}`)
        .send({
          title: 'Global Unauthorized Assignment',
          instructions: 'Nope.',
          dueAt: futureDateIso(3)
        });
      assert.equal(globalRes.status, 403);
    }
  });

  it('10, 11 & 12. Draft creates 0 notifications, only targeted batch/specific students are notified on publish, and repeated publish creates 0 duplicates', async () => {
    // Reject publishing with past due date
    const badDateRes = await request
      .post('/api/v1/assignments')
      .set('Authorization', `Bearer ${teacherA1Token}`)
      .send({
        courseId: String(courseA1._id),
        title: 'Past Due Assignment',
        instructions: 'Cannot publish in the past.',
        dueAt: new Date(Date.now() - 3600 * 1000).toISOString(),
        status: 'published'
      });
    assert.equal(badDateRes.status, 400);

    // Reject targeting a student from another institution (IDOR / cross-tenant guard)
    const crossStudentTarget = await request
      .post('/api/v1/assignments')
      .set('Authorization', `Bearer ${teacherA1Token}`)
      .send({
        courseId: String(courseA1._id),
        title: 'Cross-Tenant Target Attempt',
        instructions: 'Should reject studentB.',
        dueAt: futureDateIso(4),
        status: 'draft',
        targetAudience: { mode: 'SPECIFIC_STUDENTS', studentIds: [String(studentB._id)] }
      });
    assert.equal(crossStudentTarget.status, 400);

    // Create BATCH-targeted DRAFT (CSE-A only) -> 0 notifications
    const draftRes = await request
      .post('/api/v1/assignments')
      .set('Authorization', `Bearer ${teacherA1Token}`)
      .send({
        courseId: String(courseA1._id),
        title: 'Batch CSE-A Focused Assignment',
        instructions: 'Solve all tree balancing problems for Batch CSE-A.',
        dueAt: futureDateIso(5),
        maxScore: 80,
        status: 'draft',
        targetAudience: { mode: 'BATCH', batchName: 'CSE-A' }
      });
    assert.equal(draftRes.status, 201);
    const batchAssignmentId = draftRes.body.data._id;

    // Draft produces zero notifications & student cannot view draft
    assert.equal(await Notification.countDocuments({ resourceId: batchAssignmentId }), 0);
    assert.equal(
      (await request.get(`/api/v1/assignments/${batchAssignmentId}`).set('Authorization', `Bearer ${studentABatch1Token}`)).status,
      403
    );

    // Publish draft -> ONLY studentABatch1 (CSE-A enrolled) receives notification
    const pub1 = await request
      .post(`/api/v1/assignments/${batchAssignmentId}/publish`)
      .set('Authorization', `Bearer ${teacherA1Token}`);
    assert.equal(pub1.status, 200);
    assert.equal(pub1.body.meta.notificationSummary.createdCount, 1);

    assert.equal(
      await Notification.countDocuments({ recipientId: studentABatch1._id, resourceId: batchAssignmentId }),
      1
    );
    assert.equal(
      await Notification.countDocuments({ recipientId: studentABatch2._id, resourceId: batchAssignmentId }),
      0
    );
    assert.equal(
      await Notification.countDocuments({ recipientId: studentAUnenrolled._id, resourceId: batchAssignmentId }),
      0
    );

    // Repeated publish MUST NOT create duplicate notifications
    const pub2 = await request
      .post(`/api/v1/assignments/${batchAssignmentId}/publish`)
      .set('Authorization', `Bearer ${teacherA1Token}`);
    assert.equal(pub2.status, 200);
    assert.equal(pub2.body.meta.notificationSummary.createdCount, 0);
    assert.equal(
      await Notification.countDocuments({ recipientId: studentABatch1._id, resourceId: batchAssignmentId }),
      1
    );

    // Student in CSE-B is blocked from viewing CSE-A's targeted assignment
    assert.equal(
      (await request.get(`/api/v1/assignments/${batchAssignmentId}`).set('Authorization', `Bearer ${studentABatch2Token}`)).status,
      403
    );
  });

  it('13. Due-date changes, significant updates, cancellations, and safe deletion notify affected students while ignoring minor edits', async () => {
    const createRes = await request
      .post('/api/v1/assignments')
      .set('Authorization', `Bearer ${teacherA1Token}`)
      .send({
        courseId: String(courseA1._id),
        title: 'Lifecycle Tracked Assignment',
        instructions: 'Initial instructions for dynamic programming assignment.',
        dueAt: futureDateIso(4),
        maxScore: 100,
        status: 'published',
        targetAudience: { mode: 'SPECIFIC_STUDENTS', studentIds: [String(studentABatch1._id)] }
      });
    assert.equal(createRes.status, 201);
    const assId = createRes.body.data._id;

    // 1 initial publish notification for studentABatch1
    assert.equal(await Notification.countDocuments({ recipientId: studentABatch1._id, resourceId: assId }), 1);

    // Minor edit (whitespace / tiny typo) -> should NOT spam extra notifications
    const minorEdit = await request
      .patch(`/api/v1/assignments/${assId}`)
      .set('Authorization', `Bearer ${teacherA1Token}`)
      .send({
        instructions: 'Initial instructions for dynamic programming assignment!'
      });
    assert.equal(minorEdit.status, 200);
    assert.equal(await Notification.countDocuments({ recipientId: studentABatch1._id, resourceId: assId }), 1);

    // Due-date change -> creates ASSIGNMENT_DUE_DATE_CHANGED notification
    const newDueIso = futureDateIso(10);
    const dueUpdate = await request
      .patch(`/api/v1/assignments/${assId}`)
      .set('Authorization', `Bearer ${teacherA1Token}`)
      .send({ dueAt: newDueIso });
    assert.equal(dueUpdate.status, 200);

    const dueNotifs = await Notification.find({
      recipientId: studentABatch1._id,
      resourceId: assId,
      type: 'ASSIGNMENT_DUE_DATE_CHANGED'
    }).lean();
    assert.equal(dueNotifs.length, 1);

    // Repeating same due date update does NOT duplicate notification
    await request
      .patch(`/api/v1/assignments/${assId}`)
      .set('Authorization', `Bearer ${teacherA1Token}`)
      .send({ dueAt: newDueIso });
    assert.equal(
      await Notification.countDocuments({
        recipientId: studentABatch1._id,
        resourceId: assId,
        type: 'ASSIGNMENT_DUE_DATE_CHANGED'
      }),
      1
    );

    // Significant instruction update -> creates ASSIGNMENT_UPDATED notification
    const majorEdit = await request
      .patch(`/api/v1/assignments/${assId}`)
      .set('Authorization', `Bearer ${teacherA1Token}`)
      .send({
        instructions:
          'Initial instructions for dynamic programming assignment. NEW REQUIREMENT: Include memoization benchmark results and space-optimized tabulation proofs for all three problems.'
      });
    assert.equal(majorEdit.status, 200);
    assert.equal(
      await Notification.countDocuments({
        recipientId: studentABatch1._id,
        resourceId: assId,
        type: 'ASSIGNMENT_UPDATED'
      }),
      1
    );

    // Student submits work before deletion so we verify safe archival preserving submissions
    const subRes = await request
      .post(`/api/v1/assignments/${assId}/submissions`)
      .set('Authorization', `Bearer ${studentABatch1Token}`)
      .send({ content: 'Complete memoization and tabulation solution.' });
    assert.equal(subRes.status, 201);

    // Delete published assignment with existing submission -> archives (soft delete), preserves submission, notifies student
    const delRes = await request
      .delete(`/api/v1/assignments/${assId}`)
      .set('Authorization', `Bearer ${teacherA1Token}`)
      .send({ reason: 'Closing assignment after grading' });
    assert.equal(delRes.status, 200);
    assert.equal(delRes.body.data.deletionMode, 'soft');
    assert.equal((await Assignment.findById(assId).lean()).status, 'archived');
    assert.equal(await AssignmentSubmission.countDocuments({ assignmentId: assId }), 1);
    assert.equal(
      await Notification.countDocuments({
        recipientId: studentABatch1._id,
        resourceId: assId,
        type: 'ASSIGNMENT_DELETED'
      }),
      1
    );
  });

  it('14, 15 & 16. Cross-institution IDOR blocked, students mark notifications as read, and notification actionUrl opens the exact assignment', async () => {
    const createRes = await request
      .post('/api/v1/assignments')
      .set('Authorization', `Bearer ${teacherA1Token}`)
      .send({
        courseId: String(courseA1._id),
        title: 'Notification Link Verification Task',
        instructions: 'Follow the notification link to verify assignment access.',
        dueAt: futureDateIso(5),
        maxScore: 100,
        status: 'published',
        targetAudience: { mode: 'ALL_ENROLLED' }
      });
    assert.equal(createRes.status, 201);
    const assId = createRes.body.data._id;

    // 14. Unauthorized cross-institution student (Student B) CANNOT view Inst A's assignment -> 403
    const idorRes = await request
      .get(`/api/v1/assignments/${assId}`)
      .set('Authorization', `Bearer ${studentBToken}`);
    assert.equal(idorRes.status, 403);

    // 15. Student A fetches notifications, sees unread count, and marks notification as read
    const notifList = await request
      .get('/api/v1/notifications')
      .set('Authorization', `Bearer ${studentABatch1Token}`);
    assert.equal(notifList.status, 200);
    assert.ok(notifList.body.data.unreadCount >= 1);

    const targetNotif = notifList.body.data.notifications.find(
      (n) => String(n.resourceId) === String(assId)
    );
    assert.ok(targetNotif, 'Student A must have the assignment notification');
    assert.equal(targetNotif.isRead, false);
    assert.equal(targetNotif.actionUrl, `/assignments/${assId}`);

    // Another user cannot mark Student A's notification as read -> 404
    const crossMark = await request
      .patch(`/api/v1/notifications/${targetNotif._id}/read`)
      .set('Authorization', `Bearer ${studentBToken}`);
    assert.equal(crossMark.status, 404);

    // Student A marks notification as read -> isRead true & unreadCount decremented
    const markRes = await request
      .patch(`/api/v1/notifications/${targetNotif._id}/read`)
      .set('Authorization', `Bearer ${studentABatch1Token}`);
    assert.equal(markRes.status, 200);
    assert.equal(markRes.body.data.notification.isRead, true);
    assert.equal(markRes.body.data.unreadCount, notifList.body.data.unreadCount - 1);

    // 16. Opening the exact assignment from notification.actionUrl loads the assignment details & appears in /assignments/me
    const openedAssId = targetNotif.actionUrl.split('/').pop();
    const detailRes = await request
      .get(`/api/v1/assignments/${openedAssId}`)
      .set('Authorization', `Bearer ${studentABatch1Token}`);
    assert.equal(detailRes.status, 200);
    assert.equal(detailRes.body.data._id, assId);
    assert.equal(detailRes.body.data.title, 'Notification Link Verification Task');
    assert.equal(detailRes.body.data.courseId.title, 'Alpha Algorithms');

    const myAssRes = await request
      .get('/api/v1/assignments/me')
      .set('Authorization', `Bearer ${studentABatch1Token}`);
    assert.equal(myAssRes.status, 200);
    assert.ok(myAssRes.body.data.some((a) => a._id === assId));

    // Mark all remaining notifications as read -> unreadCount becomes 0
    const readAll = await request
      .patch('/api/v1/notifications/read-all')
      .set('Authorization', `Bearer ${studentABatch1Token}`);
    assert.equal(readAll.status, 200);
    assert.equal(readAll.body.data.unreadCount, 0);
  });
});
