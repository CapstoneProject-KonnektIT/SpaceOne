const { describe, it, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const mongoose = require('mongoose');
const supertest = require('supertest');
const { resolveTestDbUri } = require('./helpers/testDbUri');

const TEST_DB_URI = resolveTestDbUri('phase_c_recruitment');

process.env.NODE_ENV = 'test';
process.env.JWT_ACCESS_SECRET = 'test-jwt-secret-min-32-chars-for-testing';

const app = require('../src/app');
const request = supertest(app);

const {
  User,
  Institution,
  InstitutionMembership,
  Department,
  Notification,
  Exam,
  ExamAttempt,
  ExamEvaluation
} = require('../src/models');
const { Problem, Submission } = require('../src/modules/coding/models');
const {
  RecruiterOrganization,
  RecruiterMembership,
  JobOpportunity,
  JobApplication,
  RecruitmentPipeline
} = require('../src/modules/recruitment/models');
const AuditLog = require('../src/modules/rbac/models/AuditLog');
const { generateAccessToken } = require('../src/utils/tokenUtils');

describe('Phase C Suite — Placement Directory/Analytics, Interviews, Assessments & Resume Storage Cleanup', () => {
  let instA;
  let instB;
  let deptCse;
  let deptEce;
  let placementHeadA;
  let placementHeadAToken;
  let placementHeadB;
  let placementHeadBToken;
  let studentA1;
  let studentA1Token;
  let studentA2;
  let employerUser;
  let employerToken;
  let employerOrg;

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
      Notification.deleteMany({}),
      Exam.deleteMany({}),
      ExamAttempt.deleteMany({}),
      ExamEvaluation.deleteMany({}),
      Problem.deleteMany({}),
      Submission.deleteMany({}),
      RecruiterOrganization.deleteMany({}),
      RecruiterMembership.deleteMany({}),
      JobOpportunity.deleteMany({}),
      JobApplication.deleteMany({}),
      RecruitmentPipeline.deleteMany({}),
      AuditLog.collection.deleteMany({})
    ]);

    const passwordHash = await User.hashPassword('Password123!');
    [placementHeadA, placementHeadB, studentA1, studentA2, employerUser] = await User.create([
      {
        name: 'Placement Head Alpha',
        email: 'ph.alpha@univ-a.edu',
        passwordHash,
        platformRole: 'USER',
        status: 'ACTIVE',
        isEmailVerified: true
      },
      {
        name: 'Placement Head Beta',
        email: 'ph.beta@univ-b.edu',
        passwordHash,
        platformRole: 'USER',
        status: 'ACTIVE',
        isEmailVerified: true
      },
      {
        name: 'Aarav Student',
        email: 'aarav@univ-a.edu',
        passwordHash,
        platformRole: 'USER',
        status: 'ACTIVE',
        isEmailVerified: true,
        careerProfile: {
          headline: 'Final Year CS Undergrad',
          skills: ['JavaScript', 'Node.js', 'MongoDB'],
          graduationYear: 2026,
          education: [{ institution: 'Univ A', degree: 'B.Tech', grade: '9.1 CGPA' }]
        }
      },
      {
        name: 'Meera Unplaced',
        email: 'meera@univ-a.edu',
        passwordHash,
        platformRole: 'USER',
        status: 'ACTIVE',
        isEmailVerified: true,
        careerProfile: {
          headline: 'ECE Embedded & Backend',
          skills: ['C++', 'Python'],
          graduationYear: 2026,
          education: [{ institution: 'Univ A', degree: 'B.Tech', grade: '8.4 CGPA' }]
        }
      },
      {
        name: 'Recruiter Lead',
        email: 'hr@directcorp.com',
        passwordHash,
        platformRole: 'USER',
        status: 'ACTIVE',
        isEmailVerified: true
      }
    ]);

    [instA, instB] = await Institution.create([
      {
        name: 'Alpha Institute',
        slug: 'alpha-inst',
        institutionType: 'UNIVERSITY',
        status: 'ACTIVE',
        verificationStatus: 'VERIFIED'
      },
      {
        name: 'Beta Institute',
        slug: 'beta-inst',
        institutionType: 'COLLEGE',
        status: 'ACTIVE',
        verificationStatus: 'VERIFIED'
      }
    ]);

    [deptCse, deptEce] = await Department.create([
      { institutionId: instA._id, name: 'Computer Science', normalizedName: 'computer science', code: 'CSE', status: 'ACTIVE' },
      { institutionId: instA._id, name: 'Electronics', normalizedName: 'electronics', code: 'ECE', status: 'ACTIVE' }
    ]);

    await InstitutionMembership.create([
      {
        userId: placementHeadA._id,
        institutionId: instA._id,
        role: 'PLACEMENT_HEAD',
        status: 'ACTIVE',
        joinedAt: new Date()
      },
      {
        userId: placementHeadB._id,
        institutionId: instB._id,
        role: 'PLACEMENT_HEAD',
        status: 'ACTIVE',
        joinedAt: new Date()
      },
      {
        userId: studentA1._id,
        institutionId: instA._id,
        role: 'STUDENT',
        departmentId: deptCse._id,
        batch: '2026',
        status: 'ACTIVE',
        joinedAt: new Date()
      },
      {
        userId: studentA2._id,
        institutionId: instA._id,
        role: 'STUDENT',
        departmentId: deptEce._id,
        batch: '2026',
        status: 'ACTIVE',
        joinedAt: new Date()
      }
    ]);

    employerOrg = await RecruiterOrganization.create({
      companyName: 'DirectCorp Technologies',
      slug: 'directcorp-tech',
      organizationType: 'EMPLOYER',
      isDirectEmployer: true,
      officialEmail: 'careers@directcorp.com',
      officialDomain: 'directcorp.com',
      verificationStatus: 'VERIFIED',
      organizationStatus: 'ACTIVE',
      createdBy: employerUser._id
    });

    await RecruiterMembership.create({
      organizationId: employerOrg._id,
      userId: employerUser._id,
      role: 'EMPLOYER_ADMIN',
      status: 'ACTIVE',
      joinedAt: new Date()
    });

    placementHeadAToken = generateAccessToken(placementHeadA);
    placementHeadBToken = generateAccessToken(placementHeadB);
    studentA1Token = generateAccessToken(studentA1);
    employerToken = generateAccessToken(employerUser);
  });

  after(async () => {
    if (studentA1?._id) {
      const resumeDirA = path.resolve(__dirname, '../uploads/resumes', studentA1._id.toString());
      await fs.promises.rm(resumeDirA, { recursive: true, force: true }).catch(() => {});
    }
    await mongoose.connection.db.dropDatabase();
    await mongoose.disconnect();
  });

  it('C1 & C2: provides campus student directory & real placement analytics to scoped Placement Head while blocking employers & cross-tenant access', async () => {
    const opp = await JobOpportunity.create({
      organizationId: employerOrg._id,
      companyName: 'DirectCorp Technologies',
      createdBy: employerUser._id,
      title: 'Backend Engineer',
      description: 'API platform role',
      visibility: 'PUBLIC',
      audienceScope: 'PUBLIC',
      status: 'PUBLISHED',
      publishedAt: new Date()
    });

    await JobApplication.create({
      opportunityId: opp._id,
      organizationId: employerOrg._id,
      candidateId: studentA1._id,
      status: 'SELECTED',
      statusHistory: [{ status: 'SELECTED', changedBy: employerUser._id, changedAt: new Date() }]
    });

    // External employer cannot access campus placement directory/analytics (403)
    const empDirRes = await request
      .get('/api/v1/recruitment/recruiter/placement/students')
      .set('Authorization', `Bearer ${employerToken}`);
    assert.equal(empDirRes.status, 403);

    const empAnalyticsRes = await request
      .get('/api/v1/recruitment/recruiter/placement/analytics')
      .set('Authorization', `Bearer ${employerToken}`);
    assert.equal(empAnalyticsRes.status, 403);

    // Cross-tenant Placement Head B cannot query Inst A (403)
    const crossDirRes = await request
      .get('/api/v1/recruitment/recruiter/placement/students')
      .query({ institutionId: instA._id.toString() })
      .set('Authorization', `Bearer ${placementHeadBToken}`);
    assert.equal(crossDirRes.status, 403);

    // Scoped Placement Head A sees both active students (including non-discoverable studentA2)
    const dirAllRes = await request
      .get('/api/v1/recruitment/recruiter/placement/students')
      .set('Authorization', `Bearer ${placementHeadAToken}`);
    assert.equal(dirAllRes.status, 200);
    assert.equal(dirAllRes.body.data.students.length, 2);

    // Department + placementStatus filters work
    const placedCseRes = await request
      .get('/api/v1/recruitment/recruiter/placement/students')
      .query({ departmentId: deptCse._id.toString(), placementStatus: 'PLACED' })
      .set('Authorization', `Bearer ${placementHeadAToken}`);
    assert.equal(placedCseRes.status, 200);
    assert.equal(placedCseRes.body.data.students.length, 1);
    assert.equal(placedCseRes.body.data.students[0].name, 'Aarav Student');

    // Placement analytics computes accurate rates, department breakdown & company offers
    const analyticsRes = await request
      .get('/api/v1/recruitment/recruiter/placement/analytics')
      .set('Authorization', `Bearer ${placementHeadAToken}`);
    assert.equal(analyticsRes.status, 200);
    const { summary, byDepartment, companyOffers, unplacedStudents } = analyticsRes.body.data;
    assert.equal(summary.totalStudents, 2);
    assert.equal(summary.placedStudents, 1);
    assert.equal(summary.unplacedStudents, 1);
    assert.equal(summary.placementRatePercent, 50);
    assert.equal(summary.totalOffers, 1);
    assert.equal(byDepartment.length, 2);
    assert.equal(companyOffers[0].companyName, 'DirectCorp Technologies');
    assert.equal(companyOffers[0].selectedCount, 1);
    assert.equal(unplacedStudents.length, 1);
    assert.equal(unplacedStudents[0].name, 'Meera Unplaced');
  });

  it('C3: supports structured interview scheduling, safe URL validation, rescheduling, cancellation, and notifications', async () => {
    const opp = await JobOpportunity.create({
      organizationId: employerOrg._id,
      companyName: 'DirectCorp Technologies',
      createdBy: employerUser._id,
      title: 'Platform Engineer',
      description: 'Systems team',
      visibility: 'PUBLIC',
      audienceScope: 'PUBLIC',
      status: 'PUBLISHED',
      publishedAt: new Date()
    });

    const appDoc = await JobApplication.create({
      opportunityId: opp._id,
      organizationId: employerOrg._id,
      candidateId: studentA1._id,
      status: 'SHORTLISTED',
      privateNotes: [{ authorId: employerUser._id, note: 'Strong backend score' }]
    });

    // Reject javascript: meeting links (400)
    const badLinkRes = await request
      .post(`/api/v1/recruitment/recruiter/applications/${appDoc._id}/interviews`)
      .set('Authorization', `Bearer ${employerToken}`)
      .send({
        roundName: 'System Design',
        scheduledAt: new Date(Date.now() + 86400000).toISOString(),
        mode: 'VIDEO',
        meetingLink: 'javascript:alert(1)'
      });
    assert.equal(badLinkRes.status, 400);

    // Valid schedule creates Round 1 & notifies student
    const firstSlot = new Date(Date.now() + 86400000).toISOString();
    const schedRes = await request
      .post(`/api/v1/recruitment/recruiter/applications/${appDoc._id}/interviews`)
      .set('Authorization', `Bearer ${employerToken}`)
      .send({
        roundName: 'System Design Round',
        scheduledAt: firstSlot,
        durationMinutes: 60,
        mode: 'VIDEO',
        meetingLink: 'https://meet.directcorp.com/room-1',
        interviewers: ['Ravi Kumar']
      });
    assert.equal(schedRes.status, 201);
    const interviewId = schedRes.body.data.interview._id;
    assert.equal(schedRes.body.data.application.status, 'INTERVIEW_SCHEDULED');
    assert.equal(schedRes.body.data.interview.roundNumber, 1);

    // Reschedule interview -> marks RESCHEDULED and notifies student
    const nextSlot = new Date(Date.now() + 2 * 86400000).toISOString();
    const reschedRes = await request
      .patch(`/api/v1/recruitment/recruiter/applications/${appDoc._id}/interviews/${interviewId}`)
      .set('Authorization', `Bearer ${employerToken}`)
      .send({ scheduledAt: nextSlot });
    assert.equal(reschedRes.status, 200);
    assert.equal(reschedRes.body.data.interview.status, 'RESCHEDULED');

    // Candidate reads My Applications -> sees structured interviews, never privateNotes
    const myAppsRes = await request
      .get('/api/v1/recruitment/applications/me')
      .set('Authorization', `Bearer ${studentA1Token}`);
    assert.equal(myAppsRes.status, 200);
    assert.equal(myAppsRes.body.data.applications[0].interviews.length, 1);
    assert.equal('privateNotes' in myAppsRes.body.data.applications[0], false);

    // Cancel interview -> clears active interviewDetails & notifies student
    const cancelRes = await request
      .post(`/api/v1/recruitment/recruiter/applications/${appDoc._id}/interviews/${interviewId}/cancel`)
      .set('Authorization', `Bearer ${employerToken}`)
      .send({ reason: 'Interviewer unavailable' });
    assert.equal(cancelRes.status, 200);
    assert.equal(cancelRes.body.data.interview.status, 'CANCELLED');
    assert.equal(cancelRes.body.data.application.interviewDetails.scheduledAt, null);

    const notifs = await Notification.find({ recipientId: studentA1._id }).lean();
    const types = new Set(notifs.map((n) => n.type));
    assert.ok(types.has('RECRUITMENT_INTERVIEW_SCHEDULED'));
    assert.ok(types.has('RECRUITMENT_INTERVIEW_RESCHEDULED'));
    assert.ok(types.has('RECRUITMENT_INTERVIEW_CANCELLED'));
  });

  it('C4: links published SpaceOne Exams & Coding Challenges safely without leaking hidden tests or answer keys', async () => {
    const [globalExam, instBExam, pubProblem, draftProblem] = await Promise.all([
      Exam.create({
        title: 'Backend Screening Test',
        durationMinutes: 30,
        passingPercentage: 60,
        scope: 'global',
        status: 'published',
        ownerId: employerUser._id
      }),
      Exam.create({
        title: 'Beta Private Exam',
        durationMinutes: 45,
        passingPercentage: 50,
        scope: 'institution',
        institutionId: instB._id,
        status: 'published',
        ownerId: placementHeadB._id
      }),
      Problem.create({
        title: 'Two Sum Screening',
        slug: 'two-sum-screening',
        description: 'Solve two sum',
        difficulty: 'EASY',
        status: 'PUBLISHED',
        scope: 'GLOBAL',
        testCases: [{ input: 'secret-in', expectedOutput: 'secret-out', hidden: true }],
        referenceSolutions: { javascript: 'secret-solution' },
        createdBy: employerUser._id
      }),
      Problem.create({
        title: 'Draft Problem',
        slug: 'draft-prob',
        description: 'Not published',
        difficulty: 'MEDIUM',
        status: 'DRAFT',
        scope: 'GLOBAL',
        createdBy: employerUser._id
      })
    ]);

    // Catalog never leaks testCases or referenceSolutions
    const catRes = await request
      .get('/api/v1/recruitment/recruiter/assessments/catalog')
      .set('Authorization', `Bearer ${employerToken}`);
    assert.equal(catRes.status, 200);
    assert.equal(catRes.body.data.codingProblems.length, 1);
    assert.equal('testCases' in catRes.body.data.codingProblems[0], false);
    assert.equal('referenceSolutions' in catRes.body.data.codingProblems[0], false);

    // Cross-institution private exam rejected (403)
    const crossExamRes = await request
      .post('/api/v1/recruitment/recruiter/opportunities')
      .set('Authorization', `Bearer ${employerToken}`)
      .send({
        title: 'Role With Cross Exam',
        description: 'Should fail',
        linkedAssessments: { examIds: [instBExam._id], codingProblemIds: [] }
      });
    assert.equal(crossExamRes.status, 403);

    // Draft coding problem rejected (400)
    const draftProbRes = await request
      .post('/api/v1/recruitment/recruiter/opportunities')
      .set('Authorization', `Bearer ${employerToken}`)
      .send({
        title: 'Role With Draft Prob',
        description: 'Should fail',
        linkedAssessments: { examIds: [], codingProblemIds: [draftProblem._id] }
      });
    assert.equal(draftProbRes.status, 400);

    // Valid linkedAssessments creates opportunity + reflects candidate completions
    const createOppRes = await request
      .post('/api/v1/recruitment/recruiter/opportunities')
      .set('Authorization', `Bearer ${employerToken}`)
      .send({
        title: 'Verified SDE Intern',
        description: 'Includes OA challenge',
        linkedAssessments: {
          examIds: [globalExam._id],
          codingProblemIds: [pubProblem._id],
          instructions: 'Complete within 48 hours'
        }
      });
    assert.equal(createOppRes.status, 201);
    const oppId = createOppRes.body.data.opportunity._id;

    const appDoc = await JobApplication.create({
      opportunityId: oppId,
      organizationId: employerOrg._id,
      candidateId: studentA1._id,
      status: 'ASSESSMENT'
    });

    const attempt = await ExamAttempt.create({
      examId: globalExam._id,
      userId: studentA1._id,
      endsAt: new Date(Date.now() + 600000),
      status: 'submitted'
    });
    await ExamEvaluation.create({
      attemptId: attempt._id,
      examId: globalExam._id,
      userId: studentA1._id,
      totalScore: 85,
      maxScore: 100,
      percentage: 85,
      passed: true
    });
    await Submission.create({
      userId: studentA1._id,
      problemId: pubProblem._id,
      language: 'javascript',
      compiler: 'node-20',
      code: 'console.log(1);',
      verdict: 'ACCEPTED'
    });

    const appAssessRes = await request
      .get(`/api/v1/recruitment/recruiter/applications/${appDoc._id}/assessments`)
      .set('Authorization', `Bearer ${employerToken}`);
    assert.equal(appAssessRes.status, 200);
    assert.equal(appAssessRes.body.data.exams[0].percentage, 85);
    assert.equal(appAssessRes.body.data.exams[0].passed, true);
    assert.equal(appAssessRes.body.data.codingProblems[0].solved, true);
  });

  it('C6: cleans up unreferenced resumes on replacement/deletion while preserving resumes referenced by applications', async () => {
    const pdfBase64 = Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\n%%EOF').toString('base64');

    // 1. Upload Resume 1
    const up1 = await request
      .post('/api/v1/recruitment/resumes/upload')
      .set('Authorization', `Bearer ${studentA1Token}`)
      .send({ fileName: 'cv-v1.pdf', mimeType: 'application/pdf', contentBase64: pdfBase64 });
    assert.equal(up1.status, 201);
    const r1 = up1.body.data.resume;
    const path1 = path.resolve(__dirname, '../uploads', r1.storageKey);
    assert.equal(fs.existsSync(path1), true);

    // 2. Upload Resume 2 without applying -> Resume 1 is cleaned up from storage
    const up2 = await request
      .post('/api/v1/recruitment/resumes/upload')
      .set('Authorization', `Bearer ${studentA1Token}`)
      .send({ fileName: 'cv-v2.pdf', mimeType: 'application/pdf', contentBase64: pdfBase64 });
    assert.equal(up2.status, 201);
    const r2 = up2.body.data.resume;
    const path2 = path.resolve(__dirname, '../uploads', r2.storageKey);
    assert.equal(fs.existsSync(path2), true);
    assert.equal(fs.existsSync(path1), false);

    // 3. Apply using Resume 2, then replace profile resume with Resume 3 -> Resume 2 MUST be preserved!
    const opp = await JobOpportunity.create({
      organizationId: employerOrg._id,
      companyName: 'DirectCorp Technologies',
      createdBy: employerUser._id,
      title: 'Archive Check Role',
      description: 'Preserve applied CV',
      visibility: 'PUBLIC',
      audienceScope: 'PUBLIC',
      status: 'PUBLISHED',
      publishedAt: new Date()
    });
    await JobApplication.create({
      opportunityId: opp._id,
      organizationId: employerOrg._id,
      candidateId: studentA1._id,
      resume: {
        source: 'PROFILE',
        resumeId: r2.resumeId,
        fileName: r2.fileName,
        mimeType: r2.mimeType,
        url: r2.url
      }
    });

    const up3 = await request
      .post('/api/v1/recruitment/resumes/upload')
      .set('Authorization', `Bearer ${studentA1Token}`)
      .send({ fileName: 'cv-v3.pdf', mimeType: 'application/pdf', contentBase64: pdfBase64 });
    assert.equal(up3.status, 201);
    const r3 = up3.body.data.resume;
    const path3 = path.resolve(__dirname, '../uploads', r3.storageKey);
    assert.equal(fs.existsSync(path2), true);

    // Employer can still download Resume 2
    const dlR2 = await request
      .get(`/api/v1/recruitment/resumes/${r2.resumeId}`)
      .set('Authorization', `Bearer ${employerToken}`);
    assert.equal(dlR2.status, 200);

    // 4. DELETE /resumes/me removes unreferenced Resume 3 from storage and profile
    const delRes = await request
      .delete('/api/v1/recruitment/resumes/me')
      .set('Authorization', `Bearer ${studentA1Token}`);
    assert.equal(delRes.status, 200);
    assert.equal(delRes.body.data.removed, true);
    assert.equal(delRes.body.data.cleanedFromStorage, true);
    assert.equal(fs.existsSync(path3), false);
  });
});
