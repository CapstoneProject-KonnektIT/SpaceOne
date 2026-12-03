const { test, describe, before, after } = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const supertest = require('supertest');
const { resolveTestDbUri } = require('./helpers/testDbUri');

const TEST_DB_URI = resolveTestDbUri('learning');

process.env.JWT_ACCESS_SECRET = 'test-jwt-secret-min-32-chars-for-testing';
process.env.NODE_ENV = 'test';

const app = require('../src/app');
const request = supertest(app);

const User = require('../src/models/User');
const Institution = require('../src/models/Institution');
const InstitutionMembership = require('../src/models/InstitutionMembership');
const {
  Course,
  CourseModule,
  Lesson,
  Enrollment,
  LearningProgress,
  Assignment,
  AssignmentSubmission,
  CourseReview,
  QuestionBank,
  Question,
  Exam,
  ExamAttempt,
  ExamEvaluation
} = require('../src/modules/learning/models');
const learningFacade = require('../src/modules/learning');
const { onActivity } = require('../src/events');
const { generateAccessToken } = require('../src/utils/tokenUtils');

describe('Module 2: Learning & Assessment Management Tests', () => {
  let teacherUser;
  let studentUser;
  let outsiderUser;
  let adminUser;

  let teacherToken;
  let studentToken;
  let outsiderToken;
  let adminToken;

  let institution;
  let teacherMembership;
  let studentMembership;

  const emittedEvents = [];

  before(async () => {
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }
    await mongoose.connect(TEST_DB_URI);

    // Clean test DB
    await Promise.all([
      User.deleteMany({}),
      Institution.deleteMany({}),
      InstitutionMembership.deleteMany({}),
      Course.deleteMany({}),
      CourseModule.deleteMany({}),
      Lesson.deleteMany({}),
      Enrollment.deleteMany({}),
      LearningProgress.deleteMany({}),
      Assignment.deleteMany({}),
      AssignmentSubmission.deleteMany({}),
      CourseReview.deleteMany({}),
      QuestionBank.deleteMany({}),
      Question.deleteMany({}),
      Exam.deleteMany({}),
      ExamAttempt.deleteMany({}),
      ExamEvaluation.deleteMany({})
    ]);

    // Setup event listener spy
    ['learning.course.enrolled', 'learning.course.completed', 'learning.exam.submitted', 'learning.exam.passed'].forEach(
      (ev) => {
        onActivity(ev, (payload) => {
          emittedEvents.push({ event: ev, payload });
        });
      }
    );

    // Seed Users
    teacherUser = await User.create({
      name: 'Professor Snape',
      email: 'snape@spaceone.edu',
      passwordHash: await User.hashPassword('Password123!'),
      platformRole: 'USER'
    });
    teacherToken = generateAccessToken(teacherUser);

    studentUser = await User.create({
      name: 'Harry Potter',
      email: 'harry@spaceone.edu',
      passwordHash: await User.hashPassword('Password123!'),
      platformRole: 'USER'
    });
    studentToken = generateAccessToken(studentUser);

    outsiderUser = await User.create({
      name: 'Draco Malfoy',
      email: 'draco@slytherin.edu',
      passwordHash: await User.hashPassword('Password123!'),
      platformRole: 'USER'
    });
    outsiderToken = generateAccessToken(outsiderUser);

    adminUser = await User.create({
      name: 'Albus Dumbledore',
      email: 'headmaster@spaceone.edu',
      passwordHash: await User.hashPassword('Password123!'),
      platformRole: 'PLATFORM_ADMIN'
    });
    adminToken = generateAccessToken(adminUser);

    // Seed Institution
    institution = await Institution.create({
      name: 'Hogwarts Academy',
      slug: 'hogwarts',
      institutionType: 'UNIVERSITY',
      status: 'ACTIVE'
    });

    // Seed Memberships
    teacherMembership = await InstitutionMembership.create({
      userId: teacherUser._id,
      institutionId: institution._id,
      role: 'TEACHER',
      status: 'ACTIVE'
    });

    studentMembership = await InstitutionMembership.create({
      userId: studentUser._id,
      institutionId: institution._id,
      role: 'STUDENT',
      status: 'ACTIVE'
    });
  });

  after(async () => {
    await Promise.all([
      User.deleteMany({}),
      Institution.deleteMany({}),
      InstitutionMembership.deleteMany({}),
      Course.deleteMany({}),
      CourseModule.deleteMany({}),
      Lesson.deleteMany({}),
      Enrollment.deleteMany({}),
      LearningProgress.deleteMany({}),
      Assignment.deleteMany({}),
      AssignmentSubmission.deleteMany({}),
      CourseReview.deleteMany({}),
      QuestionBank.deleteMany({}),
      Question.deleteMany({}),
      Exam.deleteMany({}),
      ExamAttempt.deleteMany({}),
      ExamEvaluation.deleteMany({})
    ]);
    await mongoose.disconnect();
  });

  let globalCourseId;
  let institutionCourseId;
  let moduleId;
  let lesson1Id;
  let lesson2Id;

  // 1. COURSE CREATION & VALIDATION
  test('1. should create a global draft course and reject invalid inputs', async () => {
    // Missing title
    const resBad = await request
      .post('/api/v1/courses')
      .set('Authorization', `Bearer ${teacherToken}`)
      .send({ description: 'No title' });
    assert.equal(resBad.status, 400);

    // Valid course
    const resGood = await request
      .post('/api/v1/courses')
      .set('Authorization', `Bearer ${teacherToken}`)
      .send({
        title: 'Defense Against the Dark Arts',
        description: 'Comprehensive practical and theoretical defense techniques.',
        category: 'Magic',
        level: 'INTERMEDIATE',
        scope: 'global',
        tags: ['defense', 'charms']
      });

    assert.equal(resGood.status, 201);
    assert.equal(resGood.body.success, true);
    assert.equal(resGood.body.data.title, 'Defense Against the Dark Arts');
    assert.equal(resGood.body.data.status, 'draft');
    assert.ok(resGood.body.data.slug);

    globalCourseId = resGood.body.data._id;
  });

  // 2. COURSE UPDATING & PUBLISHING
  test('2. should allow instructor to update and publish the course', async () => {
    const res = await request
      .patch(`/api/v1/courses/${globalCourseId}`)
      .set('Authorization', `Bearer ${teacherToken}`)
      .send({ status: 'published' });

    assert.equal(res.status, 200);
    assert.equal(res.body.data.status, 'published');
  });

  // 3. INSTITUTION SCOPED COURSE & PRIVACY
  test('3. should create institution-scoped course and enforce tenant isolation', async () => {
    const resInst = await request
      .post('/api/v1/courses')
      .set('Authorization', `Bearer ${teacherToken}`)
      .set('X-Institution-Id', institution._id.toString())
      .send({
        title: 'Advanced Potions Making',
        scope: 'institution',
        institutionId: institution._id.toString()
      });

    assert.equal(resInst.status, 201);
    institutionCourseId = resInst.body.data._id;

    // Publish it
    await request
      .patch(`/api/v1/courses/${institutionCourseId}`)
      .set('Authorization', `Bearer ${teacherToken}`)
      .send({ status: 'published' });

    // Outsider (not a member of Hogwarts) tries to view course -> 403 Forbidden
    const resForbidden = await request
      .get(`/api/v1/courses/${institutionCourseId}`)
      .set('Authorization', `Bearer ${outsiderToken}`);
    assert.equal(resForbidden.status, 403);

    // Hogwarts student tries to view -> 200 OK
    const resStudent = await request
      .get(`/api/v1/courses/${institutionCourseId}`)
      .set('Authorization', `Bearer ${studentToken}`);
    assert.equal(resStudent.status, 200);
  });

  // 4. MODULES & LESSONS HIERARCHY
  test('4. should add modules and lessons to a course with sequential ordering', async () => {
    // Add module
    const resMod = await request
      .post(`/api/v1/courses/${globalCourseId}/modules`)
      .set('Authorization', `Bearer ${teacherToken}`)
      .send({
        title: 'Module 1: Basic Counter-Curses',
        description: 'Foundational shielding charms'
      });
    assert.equal(resMod.status, 201);
    moduleId = resMod.body.data._id;

    // Add Lesson 1
    const resLes1 = await request
      .post(`/api/v1/courses/${globalCourseId}/modules/${moduleId}/lessons`)
      .set('Authorization', `Bearer ${teacherToken}`)
      .send({
        title: 'Lesson 1.1: The Shield Charm (Protego)',
        type: 'text',
        content: 'Protego creates a magical barrier to deflect spells.',
        durationMins: 15
      });
    assert.equal(resLes1.status, 201);
    lesson1Id = resLes1.body.data._id;

    // Add Lesson 2
    const resLes2 = await request
      .post(`/api/v1/courses/${globalCourseId}/modules/${moduleId}/lessons`)
      .set('Authorization', `Bearer ${teacherToken}`)
      .send({
        title: 'Lesson 1.2: The Disarming Charm (Expelliarmus)',
        type: 'video',
        content: 'https://video.spaceone.edu/expelliarmus.mp4',
        durationMins: 20
      });
    assert.equal(resLes2.status, 201);
    lesson2Id = resLes2.body.data._id;

    // Verify course detail includes populated hierarchy
    const resCourse = await request.get(`/api/v1/courses/${globalCourseId}`);
    assert.equal(resCourse.status, 200);
    assert.equal(resCourse.body.data.modules.length, 1);
    assert.equal(resCourse.body.data.modules[0].lessons.length, 2);
  });

  // 5. ENROLLMENT & IDEMPOTENT LESSON PROGRESS
  test('5. should enrol student and track idempotent lesson progress', async () => {
    // Enroll
    const resEnroll = await request
      .post(`/api/v1/courses/${globalCourseId}/enrollments`)
      .set('Authorization', `Bearer ${studentToken}`);
    assert.equal(resEnroll.status, 201);
    assert.equal(resEnroll.body.data.enrollment.status, 'active');

    // Complete Lesson 1
    const resProg1 = await request
      .put(`/api/v1/lessons/${lesson1Id}/completion`)
      .set('Authorization', `Bearer ${studentToken}`);
    assert.equal(resProg1.status, 200);
    assert.equal(resProg1.body.data.percent, 50); // 1 out of 2 lessons = 50%

    // Re-completing Lesson 1 (Idempotent test)
    const resProgIdempotent = await request
      .put(`/api/v1/lessons/${lesson1Id}/completion`)
      .set('Authorization', `Bearer ${studentToken}`);
    assert.equal(resProgIdempotent.status, 200);
    assert.equal(resProgIdempotent.body.data.percent, 50); // Still 50%, no duplicate

    // Complete Lesson 2 -> Transitions course to completed (100%)
    const resProg2 = await request
      .put(`/api/v1/lessons/${lesson2Id}/completion`)
      .set('Authorization', `Bearer ${studentToken}`);
    assert.equal(resProg2.status, 200);
    assert.equal(resProg2.body.data.percent, 100);
    assert.ok(resProg2.body.data.completedAt);

    // Verify progress API
    const resMyProgress = await request
      .get(`/api/v1/courses/${globalCourseId}/progress/me`)
      .set('Authorization', `Bearer ${studentToken}`);
    assert.equal(resMyProgress.status, 200);
    assert.equal(resMyProgress.body.data.enrollment.status, 'completed');
  });

  // 6. COURSE REVIEWS & RATINGS CALCULATION
  test('6. should allow enrolled learner to rate course and calculate average rating', async () => {
    // Outsider cannot review
    const resBad = await request
      .post(`/api/v1/courses/${globalCourseId}/reviews`)
      .set('Authorization', `Bearer ${outsiderToken}`)
      .send({ rating: 5, comment: 'Great!' });
    assert.equal(resBad.status, 403);

    // Student reviews
    const resReview = await request
      .post(`/api/v1/courses/${globalCourseId}/reviews`)
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ rating: 5, comment: 'Life saving charms!' });
    assert.equal(resReview.status, 201);

    // Verify course averageRating updated
    const course = await Course.findById(globalCourseId);
    assert.equal(course.averageRating, 5);
    assert.equal(course.ratingsCount, 1);
  });

  // 7. ASSIGNMENTS & GRADING FLOW
  test('7. should create assignment, submit work, and grade submission', async () => {
    // Teacher creates assignment
    const resAss = await request
      .post(`/api/v1/courses/${globalCourseId}/assignments`)
      .set('Authorization', `Bearer ${teacherToken}`)
      .send({
        title: 'Essay on Boggarts',
        instructions: 'Explain the Riddikulus charm and psychological resistance.',
        dueAt: new Date(Date.now() + 86400000).toISOString(),
        maxScore: 100
      });
    assert.equal(resAss.status, 201);
    const assignmentId = resAss.body.data._id;

    // Student submits assignment
    const resSub = await request
      .post(`/api/v1/assignments/${assignmentId}/submissions`)
      .set('Authorization', `Bearer ${studentToken}`)
      .send({
        content: 'Boggarts take the shape of the viewer’s deepest fear. Laughter destroys them.'
      });
    assert.equal(resSub.status, 201);
    const submissionId = resSub.body.data._id;

    // Teacher grades submission
    const resGrade = await request
      .patch(`/api/v1/assignment-submissions/${submissionId}/grade`)
      .set('Authorization', `Bearer ${teacherToken}`)
      .send({
        score: 95,
        feedback: 'Outstanding analysis, Potter!'
      });
    assert.equal(resGrade.status, 200);
    assert.equal(resGrade.body.data.grade.score, 95);

    // Score > maxScore should be rejected
    const resOver = await request
      .patch(`/api/v1/assignment-submissions/${submissionId}/grade`)
      .set('Authorization', `Bearer ${teacherToken}`)
      .send({ score: 150 });
    assert.equal(resOver.status, 400);
  });

  // 8. QUESTION BANKS & QUESTION AUTHORING
  let bankId;
  let q1Id;
  let q2Id;
  test('8. should manage question banks and store secure questions', async () => {
    // Create Question Bank
    const resBank = await request
      .post('/api/v1/question-banks')
      .set('Authorization', `Bearer ${teacherToken}`)
      .send({
        title: 'Dark Arts Defense Question Bank',
        subject: 'Defense'
      });
    assert.equal(resBank.status, 201);
    bankId = resBank.body.data._id;

    // Add MCQ Question 1
    const resQ1 = await request
      .post(`/api/v1/question-banks/${bankId}/questions`)
      .set('Authorization', `Bearer ${teacherToken}`)
      .send({
        text: 'Which charm is used to disarm an opponent?',
        type: 'MCQ',
        options: [
          { id: 'a', text: 'Expelliarmus' },
          { id: 'b', text: 'Stupefy' },
          { id: 'c', text: 'Petrificus Totalus' }
        ],
        correctAnswer: 'a',
        marks: 5
      });
    assert.equal(resQ1.status, 201);
    q1Id = resQ1.body.data._id;

    // Add True/False Question 2
    const resQ2 = await request
      .post(`/api/v1/question-banks/${bankId}/questions`)
      .set('Authorization', `Bearer ${teacherToken}`)
      .send({
        text: 'A patronus charm requires a powerful happy memory.',
        type: 'TRUE_FALSE',
        options: [
          { id: 'true', text: 'True' },
          { id: 'false', text: 'False' }
        ],
        correctAnswer: 'true',
        marks: 5
      });
    assert.equal(resQ2.status, 201);
    q2Id = resQ2.body.data._id;
  });

  // 9. EXAM ARCHITECTURE, ANSWER KEY LEAK PREVENTION & AUTO-GRADING
  test('9. should create exam, enforce answer protection, and auto-grade attempt', async () => {
    // Create Exam
    const resExam = await request
      .post('/api/v1/exams')
      .set('Authorization', `Bearer ${teacherToken}`)
      .send({
        courseId: globalCourseId,
        title: 'Defense Practical O.W.L.',
        durationMinutes: 30,
        passingPercentage: 60,
        attemptsAllowed: 2,
        sections: [
          {
            title: 'Charms Section',
            questionRefs: [q1Id, q2Id],
            marks: 10
          }
        ]
      });
    assert.equal(resExam.status, 201);
    const examId = resExam.body.data._id;

    // Publish exam
    await Exam.findByIdAndUpdate(examId, { status: 'published' });

    // CRITICAL SECURITY TEST: Get exam as student -> verify correctAnswer is NOT present
    const resExamDetail = await request.get(`/api/v1/exams/${examId}`);
    assert.equal(resExamDetail.status, 200);
    const questionsInExam = resExamDetail.body.data.sections[0].questionRefs;
    assert.equal(questionsInExam.length, 2);
    // Neither question should contain correctAnswer or explanation
    assert.equal(questionsInExam[0].correctAnswer, undefined);
    assert.equal(questionsInExam[0].explanation, undefined);
    assert.equal(questionsInExam[1].correctAnswer, undefined);

    // Student starts attempt -> server computes endsAt
    const resAttempt = await request
      .post(`/api/v1/exams/${examId}/attempts`)
      .set('Authorization', `Bearer ${studentToken}`);
    assert.equal(resAttempt.status, 201);
    assert.ok(resAttempt.body.data.endsAt);
    const attemptId = resAttempt.body.data._id;

    // Save draft answers
    const resDraft = await request
      .put(`/api/v1/exams/attempts/${attemptId}/answers`)
      .set('Authorization', `Bearer ${studentToken}`)
      .send({
        answers: [{ questionId: q1Id, response: 'a' }]
      });
    assert.equal(resDraft.status, 200);

    // Submit attempt with answers (q1: 'a' [correct], q2: 'true' [correct])
    const resSubmit = await request
      .post(`/api/v1/exams/attempts/${attemptId}/submit`)
      .set('Authorization', `Bearer ${studentToken}`)
      .send({
        answers: [
          { questionId: q1Id, response: 'a' },
          { questionId: q2Id, response: 'true' }
        ]
      });

    assert.equal(resSubmit.status, 200);
    const evalData = resSubmit.body.data.evaluation;
    assert.equal(evalData.autoScore, 10);
    assert.equal(evalData.maxScore, 10);
    assert.equal(evalData.percentage, 100);
    assert.equal(evalData.passed, true);

    // View result
    const resResult = await request
      .get(`/api/v1/exams/attempts/${attemptId}/result`)
      .set('Authorization', `Bearer ${studentToken}`);
    assert.equal(resResult.status, 200);
    assert.equal(resResult.body.data.evaluation.passed, true);
  });

  // 10. PUBLIC FACADE AND EVENT BUS VERIFICATION
  test('10. should emit learning events and expose safe public facade for other modules', async () => {
    // Check Event Bus emissions
    const enrolledEvent = emittedEvents.find((e) => e.event === 'learning.course.enrolled');
    assert.ok(enrolledEvent, 'learning.course.enrolled event must be emitted');

    const completedEvent = emittedEvents.find((e) => e.event === 'learning.course.completed');
    assert.ok(completedEvent, 'learning.course.completed event must be emitted');

    const examPassedEvent = emittedEvents.find((e) => e.event === 'learning.exam.passed');
    assert.ok(examPassedEvent, 'learning.exam.passed event must be emitted');

    // Test Facade: getCourseSummary
    const summary = await learningFacade.getCourseSummary(globalCourseId);
    assert.ok(summary);
    assert.equal(summary.title, 'Defense Against the Dark Arts');
    assert.equal(summary.status, 'published');

    // Test Facade: hasCompletedCourse
    const isCompleted = await learningFacade.hasCompletedCourse(studentUser._id, globalCourseId);
    assert.equal(isCompleted, true);

    // Test Facade: getUserEnrollments
    const enrollments = await learningFacade.getUserEnrollments(studentUser._id);
    assert.ok(enrollments.length >= 1);
    assert.equal(enrollments[0].status, 'completed');

    // Test Facade: getLearnerExamStats
    const examStats = await learningFacade.getLearnerExamStats(studentUser._id);
    assert.equal(examStats.totalExams, 1);
    assert.equal(examStats.passedExams, 1);
    assert.equal(examStats.passRate, 100);
  });
});
