const { describe, it, before, after, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const supertest = require('supertest');
const { resolveTestDbUri } = require('./helpers/testDbUri');

const TEST_DB_URI = resolveTestDbUri('ai_features');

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
  LearningProgress,
  Assignment,
  AssignmentSubmission,
  Exam,
  ExamAttempt,
  PlatformSetting,
  RecruiterOrganization,
  RecruiterMembership,
  CandidateVisibility,
  JobOpportunity,
  AIRoadmap,
  AIUsage
} = require('../src/models');
const { Problem: CodingProblem, Submission: CodingSubmission } = require('../src/modules/coding/models');
const { generateAccessToken } = require('../src/utils/tokenUtils');
const {
  setProviderOverrideForTests,
  resetProviderOverrideForTests
} = require('../src/modules/ai/providers/geminiProvider');
const { clearOrchestratorCache } = require('../src/modules/ai/services/aiOrchestrator');

describe('SpaceOne Complete AI Intelligence — Integration, RBAC, Tenant Privacy & Feature Suite', () => {
  let platformAdmin;
  let instAAdmin;
  let instBAdmin;
  let teacherA;
  let studentA;
  let studentHidden;
  let recAdminVerified;
  let recAdminUnverified;

  let instA;
  let instB;
  let orgVerified;
  let orgUnverified;
  let courseA;
  let assignmentA;
  let submissionA;
  let codingProblem;
  let codingSubmission;
  let opportunityA;
  let examActive;

  let adminToken;
  let instAAdminToken;
  let instBAdminToken;
  let teacherAToken;
  let studentAToken;
  let recVerifiedToken;
  let recUnverifiedToken;

  before(async () => {
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }
    await mongoose.connect(TEST_DB_URI);
    await mongoose.connection.db.dropDatabase();

    const hash = await User.hashPassword('Password123!');

    [
      platformAdmin,
      instAAdmin,
      instBAdmin,
      teacherA,
      studentA,
      studentHidden,
      recAdminVerified,
      recAdminUnverified
    ] = await User.create([
      { name: 'Admin User', email: 'admin@ai.test', passwordHash: hash, platformRole: 'PLATFORM_ADMIN', status: 'ACTIVE', isEmailVerified: true },
      { name: 'Inst A Admin', email: 'instadminA@ai.test', passwordHash: hash, platformRole: 'INDIVIDUAL_USER', status: 'ACTIVE', isEmailVerified: true },
      { name: 'Inst B Admin', email: 'instadminB@ai.test', passwordHash: hash, platformRole: 'INDIVIDUAL_USER', status: 'ACTIVE', isEmailVerified: true },
      { name: 'Teacher A', email: 'teacherA@ai.test', passwordHash: hash, platformRole: 'INDIVIDUAL_USER', status: 'ACTIVE', isEmailVerified: true },
      {
        name: 'Student Alice',
        email: 'alice@ai.test',
        passwordHash: hash,
        platformRole: 'INDIVIDUAL_USER',
        status: 'ACTIVE',
        isEmailVerified: true,
        careerProfile: {
          headline: 'Backend Engineering Student',
          graduationYear: 2027,
          experienceYears: 1,
          skills: ['Java', 'Spring Boot', 'PostgreSQL'],
          projects: [
            { title: 'Distributed Queue', techStack: ['Java', 'PostgreSQL'] },
            { title: 'REST Billing Engine', techStack: ['Spring Boot', 'PostgreSQL'] }
          ],
          achievements: [{ title: 'National Coding Finalist' }],
          phone: '+1-555-PRIVATE-999'
        }
      },
      {
        name: 'Student Hidden',
        email: 'hidden@ai.test',
        passwordHash: hash,
        platformRole: 'INDIVIDUAL_USER',
        status: 'ACTIVE',
        isEmailVerified: true,
        careerProfile: {
          headline: 'Hidden Candidate',
          graduationYear: 2027,
          skills: ['Java', 'Spring Boot', 'PostgreSQL'],
          projects: [
            { title: 'P1', techStack: ['Java'] },
            { title: 'P2', techStack: ['PostgreSQL'] }
          ]
        }
      },
      { name: 'Verified Recruiter', email: 'recverified@ai.test', passwordHash: hash, platformRole: 'INDIVIDUAL_USER', status: 'ACTIVE', isEmailVerified: true },
      { name: 'Pending Recruiter', email: 'recpending@ai.test', passwordHash: hash, platformRole: 'INDIVIDUAL_USER', status: 'ACTIVE', isEmailVerified: true }
    ]);

    [instA, instB] = await Institution.create([
      { name: 'Tech Institute A', slug: 'tech-inst-a', status: 'ACTIVE', verificationStatus: 'VERIFIED', createdBy: platformAdmin._id },
      { name: 'Tech Institute B', slug: 'tech-inst-b', status: 'ACTIVE', verificationStatus: 'VERIFIED', createdBy: platformAdmin._id }
    ]);

    await InstitutionMembership.create([
      { userId: instAAdmin._id, institutionId: instA._id, role: 'INSTITUTION_ADMIN', status: 'ACTIVE' },
      { userId: instBAdmin._id, institutionId: instB._id, role: 'INSTITUTION_ADMIN', status: 'ACTIVE' },
      { userId: teacherA._id, institutionId: instA._id, role: 'INSTITUTION_TEACHER', status: 'ACTIVE' },
      { userId: studentA._id, institutionId: instA._id, role: 'STUDENT', status: 'ACTIVE' },
      { userId: studentHidden._id, institutionId: instB._id, role: 'STUDENT', status: 'ACTIVE' }
    ]);

    [orgVerified, orgUnverified] = await RecruiterOrganization.create([
      { companyName: 'Verified Corp', slug: 'verified-corp', createdBy: recAdminVerified._id, verificationStatus: 'VERIFIED', status: 'ACTIVE' },
      { companyName: 'Pending Corp', slug: 'pending-corp', createdBy: recAdminUnverified._id, verificationStatus: 'PENDING', status: 'ACTIVE' }
    ]);

    await RecruiterMembership.create([
      { userId: recAdminVerified._id, organizationId: orgVerified._id, role: 'RECRUITER_ADMIN', status: 'ACTIVE' },
      { userId: recAdminUnverified._id, organizationId: orgUnverified._id, role: 'RECRUITER_ADMIN', status: 'ACTIVE' }
    ]);

    await CandidateVisibility.create([
      {
        userId: studentA._id,
        discoverability: 'RECRUITER_DISCOVERABLE',
        sharing: { basicProfile: true, skills: true, projects: true, codingActivity: true, achievements: true, contactInfo: false }
      },
      {
        userId: studentHidden._id,
        discoverability: 'RECRUITER_DISCOVERABLE',
        revokedOrganizationIds: [orgVerified._id] // Specifically revoked orgVerified!
      }
    ]);

    opportunityA = await JobOpportunity.create({
      organizationId: orgVerified._id,
      createdBy: recAdminVerified._id,
      title: 'Junior Java Backend Engineer',
      slug: 'junior-java-backend-engineer',
      opportunityType: 'FULL_TIME',
      description: 'Build reliable backend APIs with Java, Spring Boot and PostgreSQL.',
      requiredSkills: ['Java', 'Spring Boot', 'PostgreSQL'],
      status: 'PUBLISHED'
    });

    courseA = await Course.create({
      title: 'Algorithms & Recursion Deep Dive',
      slug: 'algorithms-recursion-deep-dive',
      description: 'Master recursion, graphs, and dynamic programming.',
      category: 'Algorithms',
      level: 'INTERMEDIATE',
      scope: 'institution',
      institutionId: instA._id,
      ownerId: teacherA._id,
      status: 'published',
      tags: ['recursion', 'dynamic-programming', 'algorithms']
    });

    await Course.create({
      title: 'Microservices with Java & PostgreSQL',
      slug: 'microservices-java-postgresql',
      description: 'Production Spring Boot services.',
      category: 'Backend',
      level: 'INTERMEDIATE',
      scope: 'global',
      ownerId: platformAdmin._id,
      status: 'published',
      tags: ['java', 'spring boot', 'postgresql']
    });

    const enrollment = await Enrollment.create({
      userId: studentA._id,
      courseId: courseA._id,
      institutionId: instA._id,
      status: 'active'
    });
    await LearningProgress.create({
      enrollmentId: enrollment._id,
      userId: studentA._id,
      courseId: courseA._id,
      percent: 25
    });

    assignmentA = await Assignment.create({
      courseId: courseA._id,
      institutionId: instA._id,
      scope: 'institution',
      createdBy: teacherA._id,
      title: 'DP Memoization Lab',
      instructions: 'Implement top-down Fibonacci memoization cleanly.',
      dueAt: new Date(Date.now() + 86400000),
      maxScore: 100,
      status: 'published'
    });

    submissionA = await AssignmentSubmission.create({
      assignmentId: assignmentA._id,
      userId: studentA._id,
      content: 'def fib(n, memo={}): return n if n < 2 else fib(n-1)+fib(n-2)',
      grade: { score: 82, feedback: 'Initial official grade', gradedBy: teacherA._id }
    });

    codingProblem = await CodingProblem.create({
      title: 'Two Sum Secret Check',
      slug: 'two-sum-secret-check',
      description: 'Find two numbers adding up to target.',
      difficulty: 'EASY',
      tags: ['arrays', 'hash-map'],
      scope: 'GLOBAL',
      status: 'PUBLISHED',
      sampleCases: [{ input: '4\n2 7 11 15\n9', expectedOutput: '0 1' }],
      testCases: [{ input: 'SECRET_HIDDEN_INPUT_99999', expectedOutput: 'SECRET_HIDDEN_OUT_99999', hidden: true }],
      referenceSolutions: { python: 'SECRET_REFERENCE_SOLUTION_XYZ' },
      createdBy: platformAdmin._id
    });

    codingSubmission = await CodingSubmission.create({
      userId: studentA._id,
      problemId: codingProblem._id,
      language: 'python',
      compiler: 'python-3',
      code: 'print(0, 1)',
      verdict: 'WRONG_ANSWER',
      passedCount: 0,
      totalCount: 1
    });

    examActive = await Exam.create({
      courseId: courseA._id,
      title: 'Midterm Assessment',
      durationMinutes: 60,
      status: 'published',
      scope: 'institution',
      institutionId: instA._id,
      ownerId: teacherA._id
    });

    adminToken = generateAccessToken(platformAdmin);
    instAAdminToken = generateAccessToken(instAAdmin);
    instBAdminToken = generateAccessToken(instBAdmin);
    teacherAToken = generateAccessToken(teacherA);
    studentAToken = generateAccessToken(studentA);
    recVerifiedToken = generateAccessToken(recAdminVerified);
    recUnverifiedToken = generateAccessToken(recAdminUnverified);
  });

  afterEach(() => {
    resetProviderOverrideForTests();
    clearOrchestratorCache();
  });

  after(async () => {
    await mongoose.disconnect();
  });

  it('enforces RBAC, org verification & cross-tenant isolation across Student, Recruiter, Teacher, Institution & Admin endpoints', async () => {
    // Student denied Recruiter, Teacher, Institution, Admin AI endpoints
    const sRec = await request.post('/api/v1/ai/recruiter/search').set('Authorization', `Bearer ${studentAToken}`).send({ prompt: 'Find Java students' });
    assert.equal(sRec.status, 403);

    const sTeach = await request.get('/api/v1/ai/teacher/performance').set('Authorization', `Bearer ${studentAToken}`);
    assert.equal(sTeach.status, 403);

    const sInst = await request.get(`/api/v1/ai/institution/insights?institutionId=${instA._id}`).set('Authorization', `Bearer ${studentAToken}`);
    assert.equal(sInst.status, 403);

    const sAdmin = await request.get('/api/v1/ai/usage').set('Authorization', `Bearer ${studentAToken}`);
    assert.equal(sAdmin.status, 403);

    // Unverified recruiter denied AI search
    const uRec = await request
      .post('/api/v1/ai/recruiter/search')
      .set('Authorization', `Bearer ${recUnverifiedToken}`)
      .set('x-recruiter-org-id', String(orgUnverified._id))
      .send({ prompt: 'Find Java backend engineers with two projects' });
    assert.equal(uRec.status, 403);

    // Cross-tenant institution admin B cannot view institution A insights
    const crossInst = await request
      .get(`/api/v1/ai/institution/insights?institutionId=${instA._id}`)
      .set('Authorization', `Bearer ${instBAdminToken}`);
    assert.equal(crossInst.status, 403);
  });

  it('runs Student AI Career Coach (insights, real courses, readiness, persistent roadmap) and enforces active exam lock', async () => {
    let providerCalls = 0;
    setProviderOverrideForTests(async ({ prompt }) => {
      providerCalls += 1;
      if (prompt.includes('micro')) {
        return {
          data: {
            overview: 'Helpful backend course match.',
            courseReasons: {}
          }
        };
      }
      return {
        data: {
          headline: 'Developing Java & Problem-Solving Profile',
          strongestSkillsNarrative: 'Strong Java and PostgreSQL portfolio foundation.',
          codingObservations: ['1 recorded coding submission analyzed cleanly.'],
          priorityImprovements: ['Solve additional arrays problems.'],
          recommendedNextSteps: ['Enroll in Microservices with Java & PostgreSQL.'],
          summary: 'Developing Readiness across 7 verified dimensions.',
          strengths: ['Backend projects'],
          focusAreas: ['Coding Arena consistency'],
          actionPlan: ['Complete 3 Easy problems this week'],
          milestones: []
        }
      };
    });

    // Saved-only query before generating anything returns null with 0 AI provider calls
    const emptySavedRes = await request
      .get('/api/v1/ai/career/recommendations?savedOnly=true')
      .set('Authorization', `Bearer ${studentAToken}`);
    assert.equal(emptySavedRes.status, 200);
    assert.equal(emptySavedRes.body.data.saved, null);
    assert.equal(providerCalls, 0);

    const insightsRes = await request.get('/api/v1/ai/career/insights').set('Authorization', `Bearer ${studentAToken}`);
    assert.equal(insightsRes.status, 200);
    assert.equal(insightsRes.body.data.verifiedData.projectsCount, 2);
    assert.equal(insightsRes.body.data.aiMeta.source, 'GEMINI_HYBRID');

    const recsRes = await request
      .post('/api/v1/ai/career/recommendations')
      .set('Authorization', `Bearer ${studentAToken}`)
      .send({ goal: 'java postgresql' });
    assert.equal(recsRes.status, 200);
    assert.ok(recsRes.body.data.verifiedData.recommendations.some((c) => c.title.includes('Microservices')));
    assert.ok(recsRes.body.data.verifiedData.unifiedRecommendations.some((c) => c.sourceType === 'SPACEONE'));
    assert.ok(recsRes.body.data.verifiedData.unifiedRecommendations.some((c) => c.sourceType === 'EXTERNAL'));
    assert.ok(recsRes.body.data.saved?._id);

    // Subsequent savedOnly read restores persisted recommendations without calling Gemini
    const callsBeforeSavedRead = providerCalls;
    const restoredSavedRes = await request
      .get('/api/v1/ai/career/recommendations?savedOnly=true')
      .set('Authorization', `Bearer ${studentAToken}`);
    assert.equal(restoredSavedRes.status, 200);
    assert.ok(restoredSavedRes.body.data.saved?.recommendations?.length >= 1);
    assert.equal(providerCalls, callsBeforeSavedRead);

    const readinessRes = await request.get('/api/v1/ai/career/readiness').set('Authorization', `Bearer ${studentAToken}`);
    assert.equal(readinessRes.status, 200);
    assert.equal(readinessRes.body.data.verifiedData.dimensions.length, 7);

    // Custom-topic Roadmap create + PATCH /progress persistence + explicit regenerate
    const rmCreate = await request
      .post('/api/v1/ai/career/roadmaps')
      .set('Authorization', `Bearer ${studentAToken}`)
      .send({ topic: 'Spring Boot', proficiency: 'INTERMEDIATE', objective: 'Build REST APIs', durationWeeks: 4 });
    assert.equal(rmCreate.status, 201);
    const roadmap = rmCreate.body.data.roadmap;
    assert.equal(roadmap.topic, 'Spring Boot');
    assert.equal(roadmap.proficiency, 'INTERMEDIATE');
    assert.equal(roadmap.milestones.length, 4);

    const toggleRes = await request
      .patch(`/api/v1/ai/career/roadmaps/${roadmap._id}/progress`)
      .set('Authorization', `Bearer ${studentAToken}`)
      .send({ milestoneId: roadmap.milestones[0].id, completed: true });
    assert.equal(toggleRes.status, 200);
    assert.equal(toggleRes.body.data.roadmap.progressPercent, 25);
    assert.equal(toggleRes.body.data.roadmap.nextRecommendedMilestone?.id, roadmap.milestones[1].id);

    const regenRes = await request
      .post(`/api/v1/ai/career/roadmaps/${roadmap._id}/regenerate`)
      .set('Authorization', `Bearer ${studentAToken}`)
      .send({ proficiency: 'ADVANCED', durationWeeks: 5 });
    assert.equal(regenRes.status, 200);
    assert.equal(regenRes.body.data.roadmap.proficiency, 'ADVANCED');
    assert.equal(regenRes.body.data.roadmap.milestones.length, 5);

    // Active Exam Attempt blocks Study Assistant & Coding AI
    const activeAttempt = await ExamAttempt.create({
      examId: examActive._id,
      userId: studentA._id,
      status: 'in_progress',
      endsAt: new Date(Date.now() + 30 * 60 * 1000)
    });

    const blockedStudy = await request
      .post('/api/v1/ai/study/assist')
      .set('Authorization', `Bearer ${studentAToken}`)
      .send({ question: 'Explain dynamic programming' });
    assert.equal(blockedStudy.status, 403);
    assert.equal(blockedStudy.body.code, 'ACTIVE_EXAM_AI_RESTRICTED');

    const blockedCoding = await request
      .post('/api/v1/ai/coding/hint')
      .set('Authorization', `Bearer ${studentAToken}`)
      .send({ problemId: String(codingProblem._id), level: 1 });
    assert.equal(blockedCoding.status, 403);
    assert.equal(blockedCoding.body.code, 'ACTIVE_EXAM_AI_RESTRICTED');

    await ExamAttempt.deleteOne({ _id: activeAttempt._id });
  });

  it('provides Coding AI hints without exposing hidden tests, reference solutions, or altering verdicts', async () => {
    let seenPrompt = '';
    setProviderOverrideForTests(async ({ prompt }) => {
      seenPrompt = prompt;
      return {
        data: {
          levelTitle: 'Level 1: Conceptual Hint',
          hint: 'Consider tracking previously seen numbers so lookups take O(1) time.',
          checklist: ['Check duplicate indices edge case']
        }
      };
    });

    const hintRes = await request
      .post('/api/v1/ai/coding/hint')
      .set('Authorization', `Bearer ${studentAToken}`)
      .send({ problemId: String(codingProblem._id), language: 'python', code: 'print(0, 1)', level: 1 });

    assert.equal(hintRes.status, 200);
    assert.equal(seenPrompt.includes('SECRET_HIDDEN_INPUT_99999'), false);
    assert.equal(seenPrompt.includes('SECRET_REFERENCE_SOLUTION_XYZ'), false);
    assert.equal(JSON.stringify(hintRes.body).includes('SECRET_REFERENCE_SOLUTION_XYZ'), false);

    // Verify official coding submission verdict remains untouched
    const unchangedSub = await CodingSubmission.findById(codingSubmission._id).lean();
    assert.equal(unchangedSub.verdict, 'WRONG_ANSWER');
  });

  it('enforces Recruiter consent/revocation, strips private phone/email, and supports NL search, match & compare', async () => {
    const searchRes = await request
      .post('/api/v1/ai/recruiter/search')
      .set('Authorization', `Bearer ${recVerifiedToken}`)
      .set('x-recruiter-org-id', String(orgVerified._id))
      .send({ prompt: 'Find 2027 students with Java, Spring Boot, PostgreSQL and 2 projects' });

    assert.equal(searchRes.status, 200);
    const ids = searchRes.body.data.results.map((r) => r.candidate.id);
    assert.equal(ids.includes(String(studentA._id)), true);
    assert.equal(ids.includes(String(studentHidden._id)), false, 'Revoked candidate must stay excluded');
    assert.equal(JSON.stringify(searchRes.body).includes('+1-555-PRIVATE-999'), false);
    assert.equal(JSON.stringify(searchRes.body).includes('alice@ai.test'), false);

    const matchRes = await request
      .post('/api/v1/ai/recruiter/match')
      .set('Authorization', `Bearer ${recVerifiedToken}`)
      .set('x-recruiter-org-id', String(orgVerified._id))
      .send({ opportunityId: String(opportunityA._id) });
    assert.equal(matchRes.status, 200);
    assert.ok(matchRes.body.data.verifiedData.matches.length >= 1);
  });

  it('keeps Teacher AI generated assessments in DRAFT state, preserves AssignmentSubmission grades, and enforces Institution cohort privacy', async () => {
    const draftGenRes = await request
      .post('/api/v1/ai/teacher/generate-assessment')
      .set('Authorization', `Bearer ${teacherAToken}`)
      .send({
        subject: 'Algorithms',
        topic: 'Dynamic Programming',
        count: 2,
        courseId: String(courseA._id),
        saveAsDraft: true
      });
    assert.equal(draftGenRes.status, 200);
    assert.equal(draftGenRes.body.data.verifiedData.status, 'draft');
    assert.equal(draftGenRes.body.data.verifiedData.autoPublished, false);
    assert.equal(draftGenRes.body.data.verifiedData.persistedDraft.status, 'draft');

    const feedbackRes = await request
      .post('/api/v1/ai/teacher/assignment-feedback')
      .set('Authorization', `Bearer ${teacherAToken}`)
      .send({ submissionId: String(submissionA._id) });
    assert.equal(feedbackRes.status, 200);
    assert.equal(feedbackRes.body.data.verifiedData.officialGradePreserved, true);

    const unchangedAssignmentSub = await AssignmentSubmission.findById(submissionA._id).lean();
    assert.equal(unchangedAssignmentSub.grade.score, 82);

    // Authorized Institution A admin sees privacy suppression notice (1 student < 5)
    const instRes = await request
      .get(`/api/v1/ai/institution/insights?institutionId=${instA._id}`)
      .set('Authorization', `Bearer ${instAAdminToken}`);
    assert.equal(instRes.status, 200);
    assert.equal(instRes.body.data.verifiedData.privacySuppressed, true);

    // Platform Admin operational insights & usage telemetry
    const usageRes = await request.get('/api/v1/ai/usage?days=7').set('Authorization', `Bearer ${adminToken}`);
    assert.equal(usageRes.status, 200);
    assert.ok(usageRes.body.data.totals.totalRequests >= 1);

    const adminInsightsRes = await request.get('/api/v1/ai/admin/insights').set('Authorization', `Bearer ${adminToken}`);
    assert.equal(adminInsightsRes.status, 200);
    assert.equal(adminInsightsRes.body.data.verifiedData.autonomousActionAllowed, false);

    // Master AI_DISABLED kill-switch test via PlatformSetting
    await PlatformSetting.findOneAndUpdate(
      { key: 'default' },
      { $set: { 'featureFlags.aiEnabled': false } },
      { upsert: true }
    );
    const disabledRes = await request.get('/api/v1/ai/career/insights').set('Authorization', `Bearer ${studentAToken}`);
    assert.equal(disabledRes.status, 403);
    assert.equal(disabledRes.body.code, 'AI_DISABLED');
    await PlatformSetting.findOneAndUpdate({ key: 'default' }, { $set: { 'featureFlags.aiEnabled': true } });
  });
});
