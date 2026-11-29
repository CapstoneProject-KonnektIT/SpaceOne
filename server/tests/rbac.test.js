const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const supertest = require('supertest');
const { resolveTestDbUri } = require('./helpers/testDbUri');

const TEST_DB_URI = resolveTestDbUri('rbac');

process.env.JWT_ACCESS_SECRET = 'test-jwt-secret-min-32-chars-for-testing';
process.env.NODE_ENV = 'test';

const app = require('../src/app');
const request = supertest(app);

const {
  User,
  Institution,
  InstitutionMembership,
  Tenant,
  UserTenant,
  DocumentType,
  TenantDocument,
  CustomField,
  Course,
  CourseModule,
  Lesson,
  Assignment,
  QuestionBank,
  Exam
} = require('../src/models');
const identityFacade = require('../src/modules/identity');
const rbac = require('../src/modules/rbac');
const { bootstrapPlatformOwner } = require('../src/modules/rbac/bootstrapOwner');
const { seedCodingProblems } = require('../src/scripts/seedCodingProblems');
const { Problem } = require('../src/modules/coding/models');
const { generateAccessToken } = require('../src/utils/tokenUtils');

const silentLogger = { log: () => {} };

describe('Stage 2 & 3: Central RBAC, Multi-Tenancy, Security Fixes & Token Invalidation', () => {
  let superAdmin;
  let platformAdmin;
  let platformSupport;
  let individualUser;

  let instA;
  let instB;
  let instAAdmin;
  let instATeacher;
  let instAModerator;
  let instAStudent;
  let instBAdmin;
  let instBStudent;

  let tenantA;
  let tenantB;
  let tenantAStudentMembership;
  let docTypePlatform;
  let fieldUser;
  let fieldTenant;
  let fieldMembership;

  let superAdminToken;
  let platformAdminToken;
  let supportToken;
  let individualToken;
  let instAAdminToken;
  let instATeacherToken;
  let instAModeratorToken;
  let instAStudentToken;
  let instBAdminToken;
  let instBStudentToken;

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
      individualUser,
      instAAdmin,
      instATeacher,
      instAModerator,
      instAStudent,
      instBAdmin,
      instBStudent
    ] = await User.create([
      {
        name: 'Super Admin',
        email: 'super@rbac.test',
        passwordHash: hash,
        platformRole: 'PLATFORM_SUPER_ADMIN',
        status: 'ACTIVE',
        isEmailVerified: true
      },
      {
        name: 'Platform Admin',
        email: 'admin@rbac.test',
        passwordHash: hash,
        platformRole: 'PLATFORM_ADMIN',
        status: 'ACTIVE',
        isEmailVerified: true
      },
      {
        name: 'Platform Support',
        email: 'support@rbac.test',
        passwordHash: hash,
        platformRole: 'PLATFORM_SUPPORT',
        status: 'ACTIVE',
        isEmailVerified: true
      },
      {
        name: 'Individual User',
        email: 'individual@rbac.test',
        passwordHash: hash,
        platformRole: 'USER',
        status: 'ACTIVE',
        isEmailVerified: true
      },
      {
        name: 'Inst A Admin',
        email: 'insta-admin@rbac.test',
        passwordHash: hash,
        platformRole: 'USER',
        status: 'ACTIVE'
      },
      {
        name: 'Inst A Teacher',
        email: 'insta-teacher@rbac.test',
        passwordHash: hash,
        platformRole: 'USER',
        status: 'ACTIVE'
      },
      {
        name: 'Inst A Moderator',
        email: 'insta-mod@rbac.test',
        passwordHash: hash,
        platformRole: 'USER',
        status: 'ACTIVE'
      },
      {
        name: 'Inst A Student',
        email: 'insta-student@rbac.test',
        passwordHash: hash,
        platformRole: 'USER',
        status: 'ACTIVE'
      },
      {
        name: 'Inst B Admin',
        email: 'instb-admin@rbac.test',
        passwordHash: hash,
        platformRole: 'USER',
        status: 'ACTIVE'
      },
      {
        name: 'Inst B Student',
        email: 'instb-student@rbac.test',
        passwordHash: hash,
        platformRole: 'USER',
        status: 'ACTIVE'
      }
    ]);

    [instA, instB] = await Institution.create([
      { name: 'Alpha University', slug: 'alpha-uni', institutionType: 'UNIVERSITY', status: 'ACTIVE' },
      { name: 'Beta College', slug: 'beta-col', institutionType: 'COLLEGE', status: 'ACTIVE' }
    ]);

    await InstitutionMembership.create([
      { userId: instAAdmin._id, institutionId: instA._id, role: 'INSTITUTION_ADMIN', status: 'ACTIVE' },
      { userId: instATeacher._id, institutionId: instA._id, role: 'INSTITUTION_TEACHER', status: 'ACTIVE' },
      { userId: instAModerator._id, institutionId: instA._id, role: 'INSTITUTION_MODERATOR', status: 'ACTIVE' },
      { userId: instAStudent._id, institutionId: instA._id, role: 'STUDENT', status: 'ACTIVE' },
      { userId: instBAdmin._id, institutionId: instB._id, role: 'INSTITUTION_ADMIN', status: 'ACTIVE' },
      { userId: instBStudent._id, institutionId: instB._id, role: 'STUDENT', status: 'ACTIVE' }
    ]);

    [tenantA, tenantB] = await Tenant.create([
      { name: 'Tenant Alpha', slug: 'tenant-alpha', tenantType: 'university', status: 'active' },
      { name: 'Tenant Beta', slug: 'tenant-beta', tenantType: 'college', status: 'active' }
    ]);

    const memberships = await UserTenant.create([
      { userId: instAAdmin._id, tenantId: tenantA._id, role: 'tenantAdmin', membershipStatus: 'active' },
      { userId: instAModerator._id, tenantId: tenantA._id, role: 'tpo', membershipStatus: 'active' },
      { userId: instAStudent._id, tenantId: tenantA._id, role: 'student', membershipStatus: 'active' },
      { userId: instBAdmin._id, tenantId: tenantB._id, role: 'tenantAdmin', membershipStatus: 'active' },
      { userId: instBStudent._id, tenantId: tenantB._id, role: 'student', membershipStatus: 'active' }
    ]);
    tenantAStudentMembership = memberships[2];

    docTypePlatform = await DocumentType.create({
      name: 'ID Card',
      key: 'id-card',
      scope: 'platform',
      isRequired: true,
      isActive: true
    });

    [fieldUser, fieldTenant, fieldMembership] = await CustomField.create([
      { name: 'GitHub Handle', key: 'github-handle', scope: 'user', ownerScope: 'platform', fieldType: 'text' },
      { name: 'Accreditation Code', key: 'accred-code', scope: 'tenant', ownerScope: 'platform', fieldType: 'text' },
      { name: 'Roll Number', key: 'roll-number', scope: 'membership', ownerScope: 'platform', fieldType: 'text' }
    ]);

    superAdminToken = generateAccessToken(superAdmin);
    platformAdminToken = generateAccessToken(platformAdmin);
    supportToken = generateAccessToken(platformSupport);
    individualToken = generateAccessToken(individualUser);
    instAAdminToken = generateAccessToken(instAAdmin);
    instATeacherToken = generateAccessToken(instATeacher);
    instAModeratorToken = generateAccessToken(instAModerator);
    instAStudentToken = generateAccessToken(instAStudent);
    instBAdminToken = generateAccessToken(instBAdmin);
    instBStudentToken = generateAccessToken(instBStudent);
  });

  after(async () => {
    await mongoose.connection.db.dropDatabase();
    await mongoose.disconnect();
  });

  it('1. Normalizes legacy USER/TEACHER/UserTenant roles safely and exposes canonical /auth/me RBAC context', async () => {
    assert.equal(rbac.normalizePlatformRole('USER'), 'INDIVIDUAL_USER');
    assert.equal(rbac.isPlatformPrivilegedRole('USER'), false);
    assert.equal(rbac.isPlatformAdminRole('USER'), false);
    assert.equal(rbac.normalizePlatformRole('UNKNOWN_ROLE'), null);
    assert.equal(rbac.normalizeInstitutionRole('TEACHER'), 'INSTITUTION_TEACHER');
    assert.equal(rbac.normalizeInstitutionRole('faculty'), 'INSTITUTION_TEACHER');
    assert.equal(rbac.normalizeInstitutionRole('tpo'), 'INSTITUTION_MODERATOR');
    assert.equal(rbac.normalizeInstitutionRole('tenantAdmin'), 'INSTITUTION_ADMIN');

    const meRes = await request
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${individualToken}`);
    assert.equal(meRes.status, 200);
    assert.equal(meRes.body.data.rbac.accountType, 'INDIVIDUAL_USER');
    assert.equal(meRes.body.data.rbac.canonicalPlatformRole, null);
    assert.equal(meRes.body.data.rbac.isPlatformPrivileged, false);

    const teacherMe = await request
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${instATeacherToken}`);
    assert.equal(teacherMe.status, 200);
    assert.equal(teacherMe.body.data.rbac.institutionScopes.length, 1);
    assert.equal(teacherMe.body.data.rbac.institutionScopes[0].role, 'INSTITUTION_TEACHER');
    assert.ok(teacherMe.body.data.rbac.institutionScopes[0].permissions.includes('learning:create_course'));
  });

  it('2. Enforces strict platform role hierarchy across PLATFORM_SUPER_ADMIN, PLATFORM_ADMIN, PLATFORM_SUPPORT, and INDIVIDUAL_USER', async () => {
    // Only PLATFORM_ADMIN / PLATFORM_SUPER_ADMIN can create institutions or manage coding quota
    const supportCreateInst = await request
      .post('/api/institutions')
      .set('Authorization', `Bearer ${supportToken}`)
      .send({ name: 'Support Blocked Uni' });
    assert.equal(supportCreateInst.status, 403);

    const supportQuota = await request
      .get('/api/coding/admin/quota')
      .set('Authorization', `Bearer ${supportToken}`);
    assert.equal(supportQuota.status, 403);

    const userQuota = await request
      .get('/api/coding/admin/quota')
      .set('Authorization', `Bearer ${individualToken}`);
    assert.equal(userQuota.status, 403);

    const superQuota = await request
      .get('/api/coding/admin/quota')
      .set('Authorization', `Bearer ${superAdminToken}`);
    assert.notEqual(superQuota.status, 403);
    assert.notEqual(superQuota.status, 401);

    const adminCreateInst = await request
      .post('/api/institutions')
      .set('Authorization', `Bearer ${platformAdminToken}`)
      .send({ name: 'Gamma Tech', institutionType: 'COLLEGE' });
    assert.equal(adminCreateInst.status, 201);

    const superCreateInst = await request
      .post('/api/institutions')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({ name: 'Delta Tech', institutionType: 'UNIVERSITY' });
    assert.equal(superCreateInst.status, 201);
  });

  it('3. Enforces cross-institution isolation on Institution routes and memberships', async () => {
    // Inst A member can read Inst A
    const ownInst = await request
      .get(`/api/institutions/${instA._id}`)
      .set('Authorization', `Bearer ${instAStudentToken}`);
    assert.equal(ownInst.status, 200);

    // Inst B student cannot read Inst A
    const crossInst = await request
      .get(`/api/institutions/${instA._id}`)
      .set('Authorization', `Bearer ${instBStudentToken}`);
    assert.equal(crossInst.status, 403);

    // Inst B admin cannot invite members to Inst A
    const crossInvite = await request
      .post(`/api/institutions/${instA._id}/memberships/invite`)
      .set('Authorization', `Bearer ${instBAdminToken}`)
      .send({ email: 'individual@rbac.test', role: 'STUDENT' });
    assert.equal(crossInvite.status, 403);

    // Moderator & Teacher in Inst A cannot invite members (INSTITUTION_ADMIN required)
    const modInvite = await request
      .post(`/api/institutions/${instA._id}/memberships/invite`)
      .set('Authorization', `Bearer ${instAModeratorToken}`)
      .send({ email: 'individual@rbac.test', role: 'STUDENT' });
    assert.equal(modInvite.status, 403);
  });

  it('4. Prevents custom-field-values IDOR, unauthorized tenant writes, and cross-tenant nested bypass', async () => {
    // Individual user can write & read their own user custom field
    const selfSet = await request
      .put('/api/custom-field-values')
      .set('Authorization', `Bearer ${individualToken}`)
      .send({
        customFieldId: fieldUser._id,
        targetType: 'user',
        targetId: individualUser._id,
        value: 'octocat'
      });
    assert.equal(selfSet.status, 200);

    // Inst A student CANNOT overwrite or read Individual User's custom field
    const idorWrite = await request
      .put('/api/custom-field-values')
      .set('Authorization', `Bearer ${instAStudentToken}`)
      .send({
        customFieldId: fieldUser._id,
        targetType: 'user',
        targetId: individualUser._id,
        value: 'hijacked'
      });
    assert.equal(idorWrite.status, 403);

    const idorRead = await request
      .get(`/api/custom-field-values/user/${individualUser._id}`)
      .set('Authorization', `Bearer ${instAStudentToken}`);
    assert.equal(idorRead.status, 403);

    const idorDelete = await request
      .delete(`/api/custom-field-values/user/${individualUser._id}/${fieldUser._id}`)
      .set('Authorization', `Bearer ${instAStudentToken}`);
    assert.equal(idorDelete.status, 403);

    // Tenant A admin can set tenant custom field; Tenant A student CANNOT write tenant custom field
    const studentTenantWrite = await request
      .put('/api/custom-field-values')
      .set('Authorization', `Bearer ${instAStudentToken}`)
      .send({
        customFieldId: fieldTenant._id,
        targetType: 'tenant',
        targetId: tenantA._id,
        value: 'FAKE-CODE'
      });
    assert.equal(studentTenantWrite.status, 403);

    const adminTenantWrite = await request
      .put('/api/custom-field-values')
      .set('Authorization', `Bearer ${instAAdminToken}`)
      .send({
        customFieldId: fieldTenant._id,
        targetType: 'tenant',
        targetId: tenantA._id,
        value: 'NAAC-A+'
      });
    assert.equal(adminTenantWrite.status, 200);

    // Tenant A active student can read tenant custom field; Tenant B student gets 403
    const memberTenantRead = await request
      .get(`/api/custom-field-values/tenant/${tenantA._id}`)
      .set('Authorization', `Bearer ${instAStudentToken}`);
    assert.equal(memberTenantRead.status, 200);

    const outsiderTenantRead = await request
      .get(`/api/custom-field-values/tenant/${tenantA._id}`)
      .set('Authorization', `Bearer ${instBStudentToken}`);
    assert.equal(outsiderTenantRead.status, 403);

    // Membership custom field: peer student in Tenant B blocked, self allowed
    const selfMemberSet = await request
      .put('/api/custom-field-values')
      .set('Authorization', `Bearer ${instAStudentToken}`)
      .send({
        customFieldId: fieldMembership._id,
        targetType: 'membership',
        targetId: tenantAStudentMembership._id,
        value: 'CS-2026-01'
      });
    assert.equal(selfMemberSet.status, 200);

    const crossMemberRead = await request
      .get(`/api/custom-field-values/membership/${tenantAStudentMembership._id}`)
      .set('Authorization', `Bearer ${instBAdminToken}`);
    assert.equal(crossMemberRead.status, 403);

    // Nested tenant route spoofing mismatch must be rejected
    const nestedSpoof = await request
      .put(`/api/tenants/${tenantA._id}/custom-field-values`)
      .set('Authorization', `Bearer ${instAAdminToken}`)
      .send({
        customFieldId: fieldTenant._id,
        targetType: 'tenant',
        targetId: tenantB._id,
        value: 'SPOOF'
      });
    assert.equal(nestedSpoof.status, 403);
  });

  it('5. Enforces tenant-documents upload membership & read IDOR controls', async () => {
    // Non-member cannot upload a document into Tenant A
    const outsiderUpload = await request
      .post('/api/tenant-documents')
      .set('Authorization', `Bearer ${instBStudentToken}`)
      .send({
        tenantId: tenantA._id,
        documentTypeId: docTypePlatform._id,
        fileReference: 's3://bucket/fake.pdf'
      });
    assert.equal(outsiderUpload.status, 403);

    // Active member in Tenant A can upload
    const memberUpload = await request
      .post('/api/tenant-documents')
      .set('Authorization', `Bearer ${instAStudentToken}`)
      .send({
        tenantId: tenantA._id,
        documentTypeId: docTypePlatform._id,
        fileReference: 's3://bucket/student-id.pdf'
      });
    assert.equal(memberUpload.status, 201);
    const docId = memberUpload.body.data._id;

    // Uploader, Tenant A TPO/Moderator, Tenant A Admin, and Platform Admin can read it
    assert.equal(
      (await request.get(`/api/tenant-documents/${docId}`).set('Authorization', `Bearer ${instAStudentToken}`)).status,
      200
    );
    assert.equal(
      (await request.get(`/api/tenant-documents/${docId}`).set('Authorization', `Bearer ${instAModeratorToken}`)).status,
      200
    );
    assert.equal(
      (await request.get(`/api/tenant-documents/${docId}`).set('Authorization', `Bearer ${instAAdminToken}`)).status,
      200
    );
    assert.equal(
      (await request.get(`/api/tenant-documents/${docId}`).set('Authorization', `Bearer ${platformAdminToken}`)).status,
      200
    );

    // Tenant B Admin and unrelated Individual user CANNOT read Tenant A's document
    assert.equal(
      (await request.get(`/api/tenant-documents/${docId}`).set('Authorization', `Bearer ${instBAdminToken}`)).status,
      403
    );
    assert.equal(
      (await request.get(`/api/tenant-documents/${docId}`).set('Authorization', `Bearer ${individualToken}`)).status,
      403
    );
  });

  it('6. Fixes GET /api/memberships/:id IDOR so only owner, same-tenant reviewer/admin, or platform admin may read', async () => {
    assert.equal(
      (await request.get(`/api/memberships/${tenantAStudentMembership._id}`).set('Authorization', `Bearer ${instAStudentToken}`)).status,
      200
    );
    assert.equal(
      (await request.get(`/api/memberships/${tenantAStudentMembership._id}`).set('Authorization', `Bearer ${instAAdminToken}`)).status,
      200
    );
    assert.equal(
      (await request.get(`/api/memberships/${tenantAStudentMembership._id}`).set('Authorization', `Bearer ${instBAdminToken}`)).status,
      403
    );
    assert.equal(
      (await request.get(`/api/memberships/${tenantAStudentMembership._id}`).set('Authorization', `Bearer ${individualToken}`)).status,
      403
    );
  });

  it('7. Closes all audited Learning authorization vulnerabilities (course/exam/bank creation, draft bypass, cross-inst scope)', async () => {
    // Student and IndividualUser CANNOT create global courses, exams, or question banks
    const studentCourse = await request
      .post('/api/courses')
      .set('Authorization', `Bearer ${instAStudentToken}`)
      .send({ title: 'Unauthorized Course', scope: 'global' });
    assert.equal(studentCourse.status, 403);

    const individualBank = await request
      .post('/api/question-banks')
      .set('Authorization', `Bearer ${individualToken}`)
      .send({ title: 'Unauthorized Bank', subject: 'Security' });
    assert.equal(individualBank.status, 403);

    const studentExam = await request
      .post('/api/exams')
      .set('Authorization', `Bearer ${instAStudentToken}`)
      .send({ title: 'Unauthorized Exam', durationMinutes: 30, scope: 'institution', institutionId: instA._id });
    assert.equal(studentExam.status, 403);

    // Inst A Teacher creates an institution-scoped draft course, module, lesson, assignment, bank, and exam
    const draftCourseRes = await request
      .post('/api/courses')
      .set('Authorization', `Bearer ${instATeacherToken}`)
      .send({
        title: 'Secret Draft Security Course',
        scope: 'institution',
        institutionId: instA._id
      });
    assert.equal(draftCourseRes.status, 201);
    const draftCourse = draftCourseRes.body.data;

    const modRes = await request
      .post(`/api/courses/${draftCourse._id}/modules`)
      .set('Authorization', `Bearer ${instATeacherToken}`)
      .send({ title: 'Module 1' });
    assert.equal(modRes.status, 201);

    const lessonRes = await request
      .post(`/api/courses/${draftCourse._id}/modules/${modRes.body.data._id}/lessons`)
      .set('Authorization', `Bearer ${instATeacherToken}`)
      .send({ title: 'Secret Draft Lesson', type: 'text', content: 'Hidden draft content' });
    assert.equal(lessonRes.status, 201);

    await Assignment.create({
      courseId: draftCourse._id,
      title: 'Inst A Assignment',
      instructions: 'Solve it',
      dueAt: new Date(Date.now() + 86400000)
    });

    const examRes = await request
      .post('/api/exams')
      .set('Authorization', `Bearer ${instATeacherToken}`)
      .send({
        title: 'Inst A Confidential Exam',
        durationMinutes: 45,
        scope: 'institution',
        institutionId: instA._id
      });
    assert.equal(examRes.status, 201);
    const instAExam = examRes.body.data;

    // Student CANNOT bypass draft filter with ?status=draft or read draft course/lesson directly
    assert.equal(
      (await request.get('/api/courses?status=draft').set('Authorization', `Bearer ${instAStudentToken}`)).status,
      403
    );
    assert.equal(
      (await request.get('/api/courses?status=draft')).status,
      403
    );
    assert.equal(
      (await request.get('/api/exams?status=draft').set('Authorization', `Bearer ${instAStudentToken}`)).status,
      403
    );
    assert.equal(
      (await request.get(`/api/courses/${draftCourse._id}`).set('Authorization', `Bearer ${instAStudentToken}`)).status,
      403
    );
    assert.equal(
      (await request.get(`/api/lessons/${lessonRes.body.data._id}`).set('Authorization', `Bearer ${instAStudentToken}`)).status,
      403
    );

    // Student from Inst B CANNOT list Inst A courses or exams via ?scope=institution&institutionId=instA
    assert.equal(
      (await request.get(`/api/courses?scope=institution&institutionId=${instA._id}`).set('Authorization', `Bearer ${instBStudentToken}`)).status,
      403
    );
    assert.equal(
      (await request.get(`/api/exams?scope=institution&institutionId=${instA._id}`).set('Authorization', `Bearer ${instBStudentToken}`)).status,
      403
    );

    // Publish both Inst A course and Inst A exam, then verify Inst B student is STILL blocked from assignments & attempting
    await Course.findByIdAndUpdate(draftCourse._id, { status: 'published' });
    await Exam.findByIdAndUpdate(instAExam._id, { status: 'published' });

    const instBAssignmentAttempt = await request
      .get(`/api/courses/${draftCourse._id}/assignments`)
      .set('Authorization', `Bearer ${instBStudentToken}`);
    assert.equal(instBAssignmentAttempt.status, 403);

    const instAStudentAssignments = await request
      .get(`/api/courses/${draftCourse._id}/assignments`)
      .set('Authorization', `Bearer ${instAStudentToken}`);
    assert.equal(instAStudentAssignments.status, 200);
    assert.equal(instAStudentAssignments.body.data.length, 1);

    const crossInstExamAttempt = await request
      .post(`/api/exams/${instAExam._id}/attempts`)
      .set('Authorization', `Bearer ${instBStudentToken}`);
    assert.equal(crossInstExamAttempt.status, 403);

    const instAStudentExamAttempt = await request
      .post(`/api/exams/${instAExam._id}/attempts`)
      .set('Authorization', `Bearer ${instAStudentToken}`);
    assert.equal(instAStudentExamAttempt.status, 201);
  });

  it('8. Blocks registration mass-assignment, self-role modification, and non-super-admin admin escalation', async () => {
    const regRes = await request.post('/api/auth/register').send({
      name: 'Escalation Attacker',
      email: 'attacker@rbac.test',
      password: 'Password123!',
      platformRole: 'PLATFORM_SUPER_ADMIN',
      role: 'PLATFORM_ADMIN'
    });
    assert.equal(regRes.status, 201);
    assert.equal(regRes.body.data.user.platformRole, 'USER');

    const attacker = await User.findOne({ email: 'attacker@rbac.test' });
    assert.equal(attacker.platformRole, 'USER');

    // Self-role modification is blocked
    await assert.rejects(
      () =>
        identityFacade.setUserPlatformRole({
          targetUserId: platformAdmin._id,
          newPlatformRole: 'PLATFORM_SUPER_ADMIN',
          actor: platformAdmin
        }),
      (err) => err.statusCode === 403
    );

    // PLATFORM_ADMIN cannot promote another user to PLATFORM_ADMIN or PLATFORM_SUPER_ADMIN
    await assert.rejects(
      () =>
        identityFacade.setUserPlatformRole({
          targetUserId: attacker._id,
          newPlatformRole: 'PLATFORM_ADMIN',
          actor: platformAdmin
        }),
      (err) => err.statusCode === 403
    );

    // PLATFORM_SUPER_ADMIN can promote a user to PLATFORM_SUPPORT and demote back
    const promoted = await identityFacade.setUserPlatformRole({
      targetUserId: attacker._id,
      newPlatformRole: 'PLATFORM_SUPPORT',
      actor: superAdmin
    });
    assert.equal(promoted.platformRole, 'PLATFORM_SUPPORT');
  });

  it('9. Invalidates stale JWT access tokens immediately on role downgrade, membership suspension, or user suspension', async () => {
    const hash = await User.hashPassword('Password123!');
    const ephemeralUser = await User.create({
      name: 'Ephemeral Staff',
      email: 'ephemeral@rbac.test',
      passwordHash: hash,
      platformRole: 'PLATFORM_ADMIN',
      status: 'ACTIVE'
    });

    const loginRes = await request.post('/api/auth/login').send({
      email: 'ephemeral@rbac.test',
      password: 'Password123!'
    });
    assert.equal(loginRes.status, 200);
    const staleToken = loginRes.body.data.accessToken;

    // Works before revocation
    const okRes = await request.get('/api/auth/me').set('Authorization', `Bearer ${staleToken}`);
    assert.equal(okRes.status, 200);

    // Downgrade platformRole via central security method -> bumps tokenVersion
    await identityFacade.setUserPlatformRole({
      targetUserId: ephemeralUser._id,
      newPlatformRole: 'USER',
      actor: superAdmin
    });

    // Stale token carrying prior role state is rejected immediately with 401
    const afterRoleRevoke = await request
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${staleToken}`);
    assert.equal(afterRoleRevoke.status, 401);

    // Fresh login succeeds with updated role
    const freshLogin = await request.post('/api/auth/login').send({
      email: 'ephemeral@rbac.test',
      password: 'Password123!'
    });
    assert.equal(freshLogin.status, 200);
    const freshToken = freshLogin.body.data.accessToken;
    assert.equal(freshLogin.body.data.user.platformRole, 'USER');

    // Add active institution membership, then suspend it via PATCH status -> invalidates active access tokens
    const mem = await InstitutionMembership.create({
      userId: ephemeralUser._id,
      institutionId: instA._id,
      role: 'INSTITUTION_ADMIN',
      status: 'ACTIVE'
    });

    const suspendMemRes = await request
      .patch(`/api/institutions/${instA._id}/memberships/${mem._id}/status`)
      .set('Authorization', `Bearer ${instAAdminToken}`)
      .send({ status: 'SUSPENDED' });
    assert.equal(suspendMemRes.status, 200);

    const afterMemSuspend = await request
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${freshToken}`);
    assert.equal(afterMemSuspend.status, 401);

    // Login again, then suspend global user account -> blocked with 403/401
    const loginBeforeBan = await request.post('/api/auth/login').send({
      email: 'ephemeral@rbac.test',
      password: 'Password123!'
    });
    const banTestToken = loginBeforeBan.body.data.accessToken;
    await identityFacade.setUserStatus(ephemeralUser._id, 'SUSPENDED');

    const afterUserBan = await request
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${banTestToken}`);
    assert.equal(afterUserBan.status, 403);
  });

  it('10. Enforces secure PLATFORM_OWNER_EMAIL bootstrap idempotency and safety guards (no arbitrary/unverified promotion)', async () => {
    const hash = await User.hashPassword('Password123!');
    await User.create({
      name: 'Unverified User',
      email: 'unverified@rbac.test',
      passwordHash: hash,
      platformRole: 'USER',
      status: 'ACTIVE',
      isEmailVerified: false
    });
    const verifiedFounder = await User.create({
      name: 'Verified Founder',
      email: 'founder@rbac.test',
      passwordHash: hash,
      platformRole: 'USER',
      status: 'ACTIVE',
      isEmailVerified: true
    });

    // Rejects missing config
    await assert.rejects(
      () => bootstrapPlatformOwner({ ownerEmail: '', logger: silentLogger }),
      (err) => err.statusCode === 400
    );

    // Rejects unknown user (never creates hardcoded password account)
    await assert.rejects(
      () => bootstrapPlatformOwner({ ownerEmail: 'nonexistent@rbac.test', logger: silentLogger }),
      (err) => err.statusCode === 404
    );

    // Rejects unverified account
    await assert.rejects(
      () => bootstrapPlatformOwner({ ownerEmail: 'unverified@rbac.test', logger: silentLogger }),
      (err) => err.statusCode === 403
    );

    // Promotes verified founder idempotently and produces audit metadata
    const first = await bootstrapPlatformOwner({
      ownerEmail: 'founder@rbac.test',
      actorLabel: 'test-suite',
      logger: silentLogger
    });
    assert.equal(first.action, 'promoted');
    assert.equal(first.platformRole, 'PLATFORM_SUPER_ADMIN');
    assert.equal(first.audit.newRole, 'PLATFORM_SUPER_ADMIN');
    assert.equal(first.audit.previousRole, 'USER');

    const updatedFounder = await User.findById(verifiedFounder._id);
    assert.equal(updatedFounder.platformRole, 'PLATFORM_SUPER_ADMIN');
    assert.equal(updatedFounder.tokenVersion, 1);

    // Second run is idempotent no-op
    const second = await bootstrapPlatformOwner({
      ownerEmail: 'founder@rbac.test',
      actorLabel: 'test-suite',
      logger: silentLogger
    });
    assert.equal(second.action, 'unchanged');
  });

  it('11. Preserves Coding module hidden-test hiding and lets PLATFORM_SUPER_ADMIN run coding seeding safely', async () => {
    const seedRes = await seedCodingProblems({
      rawEnv: { NODE_ENV: 'test' },
      ownerUserId: superAdmin._id,
      logger: silentLogger
    });
    assert.equal(seedRes.total, 20);

    const oneProblem = await Problem.findOne({ scope: 'GLOBAL' }).lean();
    assert.ok(oneProblem);

    const publicRes = await request
      .get(`/api/coding/problems/${oneProblem._id}`)
      .set('Authorization', `Bearer ${instAStudentToken}`);
    assert.equal(publicRes.status, 200);
    assert.ok(Array.isArray(publicRes.body.data.problem.sampleCases));
    assert.equal(publicRes.body.data.problem.testCases, undefined);
    assert.equal(publicRes.body.data.problem.referenceSolutions, undefined);

    // Non-admin student cannot access hidden test / author manage detail; PLATFORM_SUPER_ADMIN can
    const studentManageRes = await request
      .get(`/api/coding/problems/${oneProblem._id}/manage`)
      .set('Authorization', `Bearer ${instAStudentToken}`);
    assert.equal(studentManageRes.status, 403);

    const superManageRes = await request
      .get(`/api/coding/problems/${oneProblem._id}/manage`)
      .set('Authorization', `Bearer ${superAdminToken}`);
    assert.equal(superManageRes.status, 200);
    assert.ok(Array.isArray(superManageRes.body.data.problem.testCases));
  });
});
