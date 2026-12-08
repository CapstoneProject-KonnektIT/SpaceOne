const { describe, it, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const supertest = require('supertest');
const { resolveTestDbUri } = require('./helpers/testDbUri');

const TEST_DB_URI = resolveTestDbUri('institution_lifecycle');

process.env.NODE_ENV = 'test';
process.env.JWT_ACCESS_SECRET = 'test-jwt-secret-min-32-chars-for-testing';
process.env.JWT_REFRESH_SECRET = 'test-refresh-secret-min-32-chars-testing';

const app = require('../src/app');
const request = supertest(app);

const {
  User,
  Institution,
  InstitutionMembership,
  Department,
  Tenant,
  UserTenant,
  Course,
  Enrollment,
  Assignment,
  AssignmentSubmission,
  Exam,
  Notification
} = require('../src/models');
const AuditLog = require('../src/modules/rbac/models/AuditLog');
const { PERMISSIONS } = require('../src/modules/rbac/permissions');
const { generateAccessToken } = require('../src/utils/tokenUtils');

describe('Separate Institution Suspension, Reactivation & Permanent Deletion Suite', () => {
  let superAdmin;
  let superToken;
  let plainPlatformAdmin;
  let plainAdminToken;
  let explicitDeleteAdmin;
  let explicitDeleteToken;
  let supportUser;
  let supportToken;

  let instA;
  let instB;
  let instAdminA;
  let instAdminAToken;
  let teacherA;
  let teacherAToken;
  let studentA;
  let studentAToken;
  let multiOrgStudent;
  let multiOrgToken;
  let placementHeadA;
  let placementHeadAToken;
  let uninvitedUser;
  let uninvitedToken;

  let courseA;
  let courseB;
  let assignmentA;
  let assignmentSubA;
  let examA;
  let deptA;
  let expiredInviteMem;
  let revokedInviteMem;
  let individuallySuspendedMem;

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
      Tenant.deleteMany({}),
      UserTenant.deleteMany({}),
      Course.deleteMany({}),
      Enrollment.deleteMany({}),
      Assignment.deleteMany({}),
      AssignmentSubmission.deleteMany({}),
      Exam.deleteMany({}),
      Notification.deleteMany({}),
      AuditLog.collection.deleteMany({})
    ]);

    const passwordHash = await User.hashPassword('Password123!');
    [
      superAdmin,
      plainPlatformAdmin,
      explicitDeleteAdmin,
      supportUser,
      instAdminA,
      teacherA,
      studentA,
      multiOrgStudent,
      placementHeadA,
      uninvitedUser
    ] = await User.create([
      {
        name: 'Super Admin',
        email: 'super@lifecycle.test',
        passwordHash,
        platformRole: 'PLATFORM_SUPER_ADMIN',
        status: 'ACTIVE',
        isEmailVerified: true
      },
      {
        name: 'Regular Platform Admin',
        email: 'padmin@lifecycle.test',
        passwordHash,
        platformRole: 'PLATFORM_ADMIN',
        grantedPermissions: [],
        status: 'ACTIVE',
        isEmailVerified: true
      },
      {
        name: 'Explicit Delete Platform Admin',
        email: 'deladmin@lifecycle.test',
        passwordHash,
        platformRole: 'PLATFORM_ADMIN',
        grantedPermissions: [PERMISSIONS.INSTITUTIONS_DELETE],
        status: 'ACTIVE',
        isEmailVerified: true
      },
      {
        name: 'Support Staff',
        email: 'support@lifecycle.test',
        passwordHash,
        platformRole: 'PLATFORM_SUPPORT',
        status: 'ACTIVE',
        isEmailVerified: true
      },
      {
        name: 'Inst A Admin',
        email: 'admin.a@lifecycle.test',
        passwordHash,
        platformRole: 'USER',
        status: 'ACTIVE',
        isEmailVerified: true
      },
      {
        name: 'Teacher A',
        email: 'teacher.a@lifecycle.test',
        passwordHash,
        platformRole: 'USER',
        status: 'ACTIVE',
        isEmailVerified: true
      },
      {
        name: 'Student A',
        email: 'student.a@lifecycle.test',
        passwordHash,
        platformRole: 'USER',
        status: 'ACTIVE',
        isEmailVerified: true
      },
      {
        name: 'Multi Org User',
        email: 'multi@lifecycle.test',
        passwordHash,
        platformRole: 'USER',
        status: 'ACTIVE',
        isEmailVerified: true
      },
      {
        name: 'Placement Head A',
        email: 'tpo.a@lifecycle.test',
        passwordHash,
        platformRole: 'USER',
        status: 'ACTIVE',
        isEmailVerified: true
      },
      {
        name: 'Personal Individual User',
        email: 'personal@lifecycle.test',
        passwordHash,
        platformRole: 'USER',
        status: 'ACTIVE',
        isEmailVerified: true
      }
    ]);

    [instA, instB] = await Institution.create([
      {
        name: 'Alpha Institute',
        slug: 'alpha-institute',
        institutionType: 'UNIVERSITY',
        status: 'ACTIVE',
        verificationStatus: 'VERIFIED'
      },
      {
        name: 'Beta Institute',
        slug: 'beta-institute',
        institutionType: 'COLLEGE',
        status: 'ACTIVE',
        verificationStatus: 'VERIFIED'
      }
    ]);

    await Tenant.create([
      {
        name: instA.name,
        slug: instA.slug,
        tenantType: 'college',
        status: 'active',
        institutionId: instA._id
      },
      {
        name: instB.name,
        slug: instB.slug,
        tenantType: 'college',
        status: 'active',
        institutionId: instB._id
      }
    ]);

    const invitedUser1 = await User.create({
      name: 'Expired Invitee',
      email: 'expired.inv@lifecycle.test',
      passwordHash,
      platformRole: 'USER',
      status: 'ACTIVE',
      isEmailVerified: true
    });
    const invitedUser2 = await User.create({
      name: 'Revoked Invitee',
      email: 'revoked.inv@lifecycle.test',
      passwordHash,
      platformRole: 'USER',
      status: 'ACTIVE',
      isEmailVerified: true
    });
    const suspendedMemberUser = await User.create({
      name: 'Individually Suspended',
      email: 'indiv.susp@lifecycle.test',
      passwordHash,
      platformRole: 'USER',
      status: 'ACTIVE',
      isEmailVerified: true
    });

    await InstitutionMembership.create([
      {
        userId: instAdminA._id,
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
        userId: studentA._id,
        institutionId: instA._id,
        role: 'STUDENT',
        status: 'ACTIVE',
        joinedAt: new Date()
      },
      {
        userId: multiOrgStudent._id,
        institutionId: instA._id,
        role: 'STUDENT',
        status: 'ACTIVE',
        joinedAt: new Date()
      },
      {
        userId: multiOrgStudent._id,
        institutionId: instB._id,
        role: 'STUDENT',
        status: 'ACTIVE',
        joinedAt: new Date()
      },
      {
        userId: placementHeadA._id,
        institutionId: instA._id,
        role: 'PLACEMENT_HEAD',
        status: 'ACTIVE',
        joinedAt: new Date()
      }
    ]);

    [expiredInviteMem, revokedInviteMem, individuallySuspendedMem] =
      await InstitutionMembership.create([
        {
          userId: invitedUser1._id,
          institutionId: instA._id,
          role: 'STUDENT',
          status: 'INVITED',
          invitedAt: new Date(Date.now() - 10 * 86400 * 1000),
          invitationExpiresAt: new Date(Date.now() - 2 * 86400 * 1000)
        },
        {
          userId: invitedUser2._id,
          institutionId: instA._id,
          role: 'STUDENT',
          status: 'WITHDRAWN',
          invitedAt: new Date(Date.now() - 3 * 86400 * 1000)
        },
        {
          userId: suspendedMemberUser._id,
          institutionId: instA._id,
          role: 'STUDENT',
          status: 'SUSPENDED',
          joinedAt: new Date(Date.now() - 20 * 86400 * 1000)
        }
      ]);

    deptA = await Department.create({
      institutionId: instA._id,
      name: 'Computer Science',
      normalizedName: 'computer science',
      code: 'CS',
      status: 'ACTIVE'
    });

    [courseA, courseB] = await Course.create([
      {
        title: 'Alpha Distributed Systems',
        slug: 'alpha-distributed-systems',
        scope: 'institution',
        institutionId: instA._id,
        departmentId: deptA._id,
        ownerId: teacherA._id,
        status: 'published'
      },
      {
        title: 'Beta Algorithms',
        slug: 'beta-algorithms',
        scope: 'institution',
        institutionId: instB._id,
        ownerId: superAdmin._id,
        status: 'published'
      }
    ]);

    await Enrollment.create([
      {
        userId: studentA._id,
        courseId: courseA._id,
        institutionId: instA._id,
        status: 'active',
        enrolledAt: new Date()
      },
      {
        userId: multiOrgStudent._id,
        courseId: courseB._id,
        institutionId: instB._id,
        status: 'active',
        enrolledAt: new Date()
      }
    ]);

    assignmentA = await Assignment.create({
      courseId: courseA._id,
      institutionId: instA._id,
      departmentId: deptA._id,
      createdBy: teacherA._id,
      title: 'Raft Consensus Lab',
      instructions: 'Implement leader election',
      dueAt: new Date(Date.now() + 7 * 86400 * 1000),
      maxScore: 100,
      passingScore: 40,
      status: 'published'
    });

    assignmentSubA = await AssignmentSubmission.create({
      assignmentId: assignmentA._id,
      userId: studentA._id,
      content: 'Submitted solution',
      submittedAt: new Date()
    });

    examA = await Exam.create({
      courseId: courseA._id,
      institutionId: instA._id,
      departmentId: deptA._id,
      ownerId: teacherA._id,
      title: 'Alpha Midterm Exam',
      durationMinutes: 60,
      scope: 'institution',
      status: 'published'
    });

    superToken = generateAccessToken(superAdmin);
    plainAdminToken = generateAccessToken(plainPlatformAdmin);
    explicitDeleteToken = generateAccessToken(explicitDeleteAdmin);
    supportToken = generateAccessToken(supportUser);
    instAdminAToken = generateAccessToken(instAdminA);
    teacherAToken = generateAccessToken(teacherA);
    studentAToken = generateAccessToken(studentA);
    multiOrgToken = generateAccessToken(multiOrgStudent);
    placementHeadAToken = generateAccessToken(placementHeadA);
    uninvitedToken = generateAccessToken(uninvitedUser);
  });

  after(async () => {
    await mongoose.connection.db.dropDatabase();
    await mongoose.disconnect();
  });

  it('suspends reversibly: preserves all data, blocks inst ops/invites/placements, keeps personal login & other inst working, and reactivates cleanly', async () => {
    // 1. Pre-suspension baseline works
    assert.equal(
      (
        await request
          .get(`/api/v1/admin/institutions/${instA._id}/members`)
          .set('Authorization', `Bearer ${instAdminAToken}`)
      ).status,
      200
    );
    assert.equal(
      (
        await request
          .get(`/api/v1/courses/${courseA._id}`)
          .set('Authorization', `Bearer ${studentAToken}`)
      ).status,
      200
    );
    assert.equal(
      (
        await request
          .get('/api/v1/recruitment/recruiter/placement/students')
          .set('Authorization', `Bearer ${placementHeadAToken}`)
      ).status,
      200
    );

    // 2. Suspend Institution A
    const suspendRes = await request
      .post(`/api/v1/admin/institutions/${instA._id}/suspend`)
      .set('Authorization', `Bearer ${plainAdminToken}`)
      .send({ confirm: true, reason: 'Compliance investigation hold' });
    assert.equal(suspendRes.status, 200);
    assert.equal(suspendRes.body.data.institution.status, 'SUSPENDED');

    // Linked Tenant synced to suspended
    const linkedTenant = await Tenant.findOne({ institutionId: instA._id }).lean();
    assert.equal(linkedTenant.status, 'suspended');

    // ALL records preserved intact after suspension
    assert.ok(await Institution.findById(instA._id));
    assert.equal(await InstitutionMembership.countDocuments({ institutionId: instA._id }), 8);
    assert.ok(await User.findById(instAdminA._id));
    assert.ok(await User.findById(studentA._id));
    assert.ok(await Department.findById(deptA._id));
    assert.ok(await Course.findById(courseA._id));
    assert.ok(await Assignment.findById(assignmentA._id));
    assert.ok(await AssignmentSubmission.findById(assignmentSubA._id));
    assert.ok(await Exam.findById(examA._id));

    // Audit log recorded for suspension
    const suspAudit = await AuditLog.findOne({
      institutionId: instA._id,
      action: 'institution.suspended',
      status: 'SUCCESS'
    }).lean();
    assert.ok(suspAudit);
    assert.equal(suspAudit.metadata.reason, 'Compliance investigation hold');

    // 3. Institution Admin is blocked from managing the suspended institution
    assert.equal(
      (
        await request
          .patch(`/api/v1/admin/institutions/${instA._id}`)
          .set('Authorization', `Bearer ${instAdminAToken}`)
          .send({ description: 'Unauthorized edit while suspended' })
      ).status,
      403
    );
    assert.equal(
      (
        await request
          .post(`/api/v1/admin/institutions/${instA._id}/departments`)
          .set('Authorization', `Bearer ${instAdminAToken}`)
          .send({ name: 'Blocked Dept', code: 'BLK' })
      ).status,
      403
    );

    // 4. Teachers & Students are blocked from institution-restricted courses, assignments, exams
    assert.equal(
      (
        await request
          .get(`/api/v1/courses/${courseA._id}`)
          .set('Authorization', `Bearer ${studentAToken}`)
      ).status,
      403
    );
    assert.equal(
      (
        await request
          .get(`/api/v1/courses/${courseA._id}`)
          .set('Authorization', `Bearer ${teacherAToken}`)
      ).status,
      403
    );
    assert.equal(
      (
        await request
          .post('/api/v1/assignments')
          .set('Authorization', `Bearer ${teacherAToken}`)
          .send({
            courseId: courseA._id,
            title: 'Blocked Assignment',
            instructions: 'Should fail',
            dueAt: new Date(Date.now() + 86400 * 1000).toISOString(),
            maxScore: 50,
            passingScore: 20
          })
      ).status,
      403
    );
    assert.equal(
      (
        await request
          .post(`/api/v1/assignments/${assignmentA._id}/submissions`)
          .set('Authorization', `Bearer ${studentAToken}`)
          .send({ content: 'Late submission attempt during suspension' })
      ).status,
      403
    );
    assert.equal(
      (
        await request
          .post(`/api/v1/exams/${examA._id}/attempts`)
          .set('Authorization', `Bearer ${studentAToken}`)
          .send({})
      ).status,
      403
    );

    // 5. Placement head is blocked from institution-scoped placement operations
    assert.equal(
      (
        await request
          .get('/api/v1/recruitment/recruiter/placement/students')
          .set('Authorization', `Bearer ${placementHeadAToken}`)
      ).status,
      403
    );

    // 6. Invitations & membership activations are rejected while suspended
    assert.equal(
      (
        await request
          .post(`/api/v1/admin/institutions/${instA._id}/members`)
          .set('Authorization', `Bearer ${superToken}`)
          .send({ email: uninvitedUser.email, role: 'STUDENT', status: 'INVITED' })
      ).status,
      403
    );
    assert.equal(
      (
        await request
          .post(`/api/v1/admin/institutions/${instA._id}/members`)
          .set('Authorization', `Bearer ${superToken}`)
          .send({ email: uninvitedUser.email, role: 'STUDENT', status: 'ACTIVE' })
      ).status,
      403
    );
    assert.equal(
      (
        await request
          .patch(`/api/v1/admin/institutions/${instA._id}/members/${individuallySuspendedMem._id}`)
          .set('Authorization', `Bearer ${superToken}`)
          .send({ status: 'ACTIVE' })
      ).status,
      403
    );
    const acceptExpiredWhileSuspended = await request
      .post(`/api/v1/institutions/${instA._id}/memberships/accept`)
      .set('Authorization', `Bearer ${uninvitedToken}`);
    assert.equal(acceptExpiredWhileSuspended.status, 403);

    // 7. Personal login still succeeds; org-scoped login to suspended inst is blocked; other active inst works
    const personalLoginRes = await request.post('/api/v1/auth/login').send({
      email: studentA.email,
      password: 'Password123!'
    });
    assert.equal(personalLoginRes.status, 200);

    const orgLoginRes = await request.post('/api/v1/auth/login').send({
      email: studentA.email,
      password: 'Password123!',
      organizationSlug: instA.slug
    });
    assert.equal(orgLoginRes.status, 403);

    assert.equal(
      (
        await request
          .get(`/api/v1/courses/${courseA._id}`)
          .set('Authorization', `Bearer ${multiOrgToken}`)
      ).status,
      403
    );
    assert.equal(
      (
        await request
          .get(`/api/v1/courses/${courseB._id}`)
          .set('Authorization', `Bearer ${multiOrgToken}`)
      ).status,
      200
    );

    // 8. Reactivate Institution A -> restores active member access, preserves historical suspended/revoked/expired rows
    const reactivateRes = await request
      .post(`/api/v1/admin/institutions/${instA._id}/reactivate`)
      .set('Authorization', `Bearer ${plainAdminToken}`)
      .send({ confirm: true, reason: 'Compliance audit cleared' });
    assert.equal(reactivateRes.status, 200);
    assert.equal(reactivateRes.body.data.institution.status, 'ACTIVE');
    assert.equal((await Tenant.findOne({ institutionId: instA._id }).lean()).status, 'active');

    assert.equal(
      (
        await request
          .get(`/api/v1/courses/${courseA._id}`)
          .set('Authorization', `Bearer ${studentAToken}`)
      ).status,
      200
    );
    assert.equal(
      (
        await request
          .get('/api/v1/recruitment/recruiter/placement/students')
          .set('Authorization', `Bearer ${placementHeadAToken}`)
      ).status,
      200
    );

    // Expired/revoked invitations & individually suspended memberships MUST NOT become active on reactivation
    assert.equal((await InstitutionMembership.findById(expiredInviteMem._id).lean()).status, 'INVITED');
    assert.equal((await InstitutionMembership.findById(revokedInviteMem._id).lean()).status, 'WITHDRAWN');
    assert.equal(
      (await InstitutionMembership.findById(individuallySuspendedMem._id).lean()).status,
      'SUSPENDED'
    );

    const reactAudit = await AuditLog.findOne({
      institutionId: instA._id,
      action: 'institution.reactivated',
      status: 'SUCCESS'
    }).lean();
    assert.ok(reactAudit);
  });

  it('enforces strict RBAC & name confirmation for permanent deletion while preserving users, platform roles, other memberships, and audit logs', async () => {
    // 1. Unauthorized roles cannot suspend, reactivate, or permanently delete
    assert.equal(
      (
        await request
          .post(`/api/v1/admin/institutions/${instA._id}/suspend`)
          .set('Authorization', `Bearer ${supportToken}`)
          .send({ confirm: true, reason: 'Support cannot suspend' })
      ).status,
      403
    );
    assert.equal(
      (
        await request
          .post(`/api/v1/admin/institutions/${instA._id}/suspend`)
          .set('Authorization', `Bearer ${instAdminAToken}`)
          .send({ confirm: true, reason: 'Inst admin cannot suspend' })
      ).status,
      403
    );

    for (const badToken of [instAdminAToken, teacherAToken, studentAToken, placementHeadAToken, supportToken, plainAdminToken]) {
      const denyRes = await request
        .delete(`/api/v1/admin/institutions/${instA._id}`)
        .set('Authorization', `Bearer ${badToken}`)
        .send({
          confirm: true,
          confirmInstitutionName: instA.name,
          reason: 'Unauthorized permanent deletion attempt'
        });
      assert.equal(denyRes.status, 403);
    }

    // Institution A must still exist completely untouched
    assert.ok(await Institution.findById(instA._id));

    // 2. Mismatched or missing institution name confirmation returns 400
    const badNameRes = await request
      .delete(`/api/v1/admin/institutions/${instA._id}`)
      .set('Authorization', `Bearer ${superToken}`)
      .send({
        confirm: true,
        confirmInstitutionName: 'Wrong Institution Name',
        reason: 'Cleanup check'
      });
    assert.equal(badNameRes.status, 400);
    assert.ok(await Institution.findById(instA._id));

    // 3. Explicitly authorized PLATFORM_ADMIN can permanently delete instA
    const delRes = await request
      .delete(`/api/v1/admin/institutions/${instA._id}`)
      .set('Authorization', `Bearer ${explicitDeleteToken}`)
      .send({
        confirm: true,
        confirmInstitutionName: instA.name,
        reason: 'Permanent institutional decommissioning'
      });
    assert.equal(delRes.status, 200);
    assert.equal(delRes.body.data.deletionMode, 'permanent');

    // Institution A & its organizational records are permanently removed
    assert.equal(await Institution.findById(instA._id), null);
    assert.equal(await Tenant.findOne({ institutionId: instA._id }), null);
    assert.equal(await InstitutionMembership.countDocuments({ institutionId: instA._id }), 0);
    assert.equal(await Department.countDocuments({ institutionId: instA._id }), 0);
    assert.equal(await Course.countDocuments({ institutionId: instA._id }), 0);
    assert.equal(await Assignment.countDocuments({ institutionId: instA._id }), 0);
    assert.equal(await AssignmentSubmission.findById(assignmentSubA._id), null);
    assert.equal(await Exam.countDocuments({ institutionId: instA._id }), 0);

    // User accounts, platform roles, other institution instB & its memberships, and audit logs MUST be preserved!
    for (const userId of [instAdminA._id, teacherA._id, studentA._id, multiOrgStudent._id, placementHeadA._id, supportUser._id]) {
      const preservedUser = await User.findById(userId).lean();
      assert.ok(preservedUser, `User ${userId} must be preserved`);
    }
    assert.equal((await User.findById(supportUser._id).lean()).platformRole, 'PLATFORM_SUPPORT');
    assert.equal((await User.findById(studentA._id).lean()).platformRole, 'USER');

    // multiOrgStudent membership & enrollment in instB remain untouched
    assert.ok(
      await InstitutionMembership.findOne({
        userId: multiOrgStudent._id,
        institutionId: instB._id,
        status: 'ACTIVE'
      }).lean()
    );
    assert.ok(await Course.findById(courseB._id).lean());

    // Audit log evidence is preserved & permanent deletion audit entry exists
    const delAudit = await AuditLog.findOne({
      institutionId: instA._id,
      action: 'institution.permanently_deleted',
      status: 'SUCCESS'
    }).lean();
    assert.ok(delAudit);
    assert.equal(delAudit.metadata.name, instA.name);
    assert.equal(delAudit.metadata.deletionMode, 'permanent');
  });
});
