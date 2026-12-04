const mongoose = require('mongoose');
const dotenv = require('dotenv');
const path = require('path');

dotenv.config({ path: path.resolve(__dirname, '../../../.env') });
dotenv.config();

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/spaceone';

const User = require('../models/User');
const Institution = require('../models/Institution');
const InstitutionMembership = require('../models/InstitutionMembership');
const {
  Course,
  CourseModule,
  Lesson,
  Enrollment,
  LearningProgress,
  QuestionBank,
  Question,
  Exam
} = require('../modules/learning/models');
const {
  assertSafeSeedEnvironment,
  seedCodingProblems
} = require('./seedCodingProblems');
const { bootstrapPlatformOwner } = require('../modules/rbac/bootstrapOwner');

const seedData = async () => {
  if (process.env.NODE_ENV === 'production') {
    console.error(
      '[Seed Error]: seedDevData.js is strictly for non-production development data and must not run in production.'
    );
    process.exit(1);
  }

  let exitCode = 0;

  try {
    const nodeEnv = assertSafeSeedEnvironment(process.env, { allowProduction: false });
    const maskedURI = MONGODB_URI.replace(/\/\/[^:]+:[^@]+@/, '//***:***@');
    console.log(`[Seed] Environment="${nodeEnv}". Connecting to MongoDB at ${maskedURI}...`);
    await mongoose.connect(MONGODB_URI, { serverSelectionTimeoutMS: 10000 });
    console.log('[Seed] Connected.');

    // 1. Seed or find Demo User
    let student = await User.findOne({ email: 'demo@spaceone.edu' });
    if (!student) {
      student = await User.create({
        name: 'Alex Rivers',
        email: 'demo@spaceone.edu',
        passwordHash: await User.hashPassword('Password123!'),
        platformRole: 'USER',
        status: 'ACTIVE',
        bio: 'Full stack developer & open source enthusiast'
      });
      console.log('[Seed] Created demo student: demo@spaceone.edu (Password123!)');
    }

    // 2. Seed or find Instructor User
    let instructor = await User.findOne({ email: 'instructor@spaceone.edu' });
    if (!instructor) {
      instructor = await User.create({
        name: 'Dr. Alan Turing',
        email: 'instructor@spaceone.edu',
        passwordHash: await User.hashPassword('Password123!'),
        platformRole: 'USER',
        status: 'ACTIVE',
        bio: 'Lead Instructor for Computer Science & Architecture'
      });
      console.log('[Seed] Created demo instructor: instructor@spaceone.edu (Password123!)');
    }

    // 3. Seed Demo Institution
    let institution = await Institution.findOne({ slug: 'apex-tech' });
    if (!institution) {
      institution = await Institution.create({
        name: 'Apex Institute of Technology',
        slug: 'apex-tech',
        institutionType: 'UNIVERSITY',
        status: 'ACTIVE'
      });
      console.log('[Seed] Created demo institution: Apex Institute of Technology');
    }

    // 4. Seed Membership
    let membership = await InstitutionMembership.findOne({
      userId: student._id,
      institutionId: institution._id
    });
    if (!membership) {
      membership = await InstitutionMembership.create({
        userId: student._id,
        institutionId: institution._id,
        role: 'STUDENT',
        status: 'ACTIVE'
      });
      console.log('[Seed] Assigned student membership in Apex Institute');
    }

    // 4b. Seed Instructor Membership in Apex Institute
    const instructorMembership = await InstitutionMembership.findOne({
      userId: instructor._id,
      institutionId: institution._id
    });
    if (!instructorMembership) {
      await InstitutionMembership.create({
        userId: instructor._id,
        institutionId: institution._id,
        role: 'INSTITUTION_TEACHER',
        status: 'ACTIVE'
      });
      console.log('[Seed] Assigned instructor membership in Apex Institute');
    }

    // 5. Seed Course 1: MERN Architecture
    let course1 = await Course.findOne({ slug: 'full-stack-mern-architecture' });
    if (!course1) {
      course1 = await Course.create({
        title: 'Full Stack MERN Architecture & Scalability',
        slug: 'full-stack-mern-architecture',
        description:
          'Deep dive into modern Express 5, React 19, Vite, and multi-tenant MongoDB data architectures.',
        category: 'Web Development',
        level: 'INTERMEDIATE',
        scope: 'global',
        ownerId: instructor._id,
        instructors: [instructor._id],
        status: 'published',
        averageRating: 4.9,
        ratingsCount: 24,
        tags: ['react', 'node', 'mongodb', 'express']
      });

      const mod1 = await CourseModule.create({
        courseId: course1._id,
        title: 'Chapter 1: Foundational Express & API Design',
        description: 'RESTful API contracts, middleware chains, and error handling',
        order: 1
      });

      await Lesson.create([
        {
          courseId: course1._id,
          moduleId: mod1._id,
          title: 'Lesson 1.1: Express 5 Core & Middleware Pipelines',
          type: 'text',
          content:
            'Express 5 handles asynchronous route errors automatically without needing next(err) in promise rejections. Learn how middleware chaining guarantees reliable request processing.',
          durationMins: 20,
          order: 1
        },
        {
          courseId: course1._id,
          moduleId: mod1._id,
          title: 'Lesson 1.2: Multi-Tenant Architecture & Database Isolation',
          type: 'video',
          content: 'https://www.w3schools.com/html/mov_bbb.mp4',
          durationMins: 35,
          order: 2
        }
      ]);

      const mod2 = await CourseModule.create({
        courseId: course1._id,
        title: 'Chapter 2: React 19 & Client Performance',
        description: 'Modern state management, hooks, and Vite bundling',
        order: 2
      });

      await Lesson.create({
        courseId: course1._id,
        moduleId: mod2._id,
        title: 'Lesson 2.1: Server Actions, Context & Memory Tokens',
        type: 'text',
        content:
          'In modern React single-page apps, storing short-lived JWT tokens strictly in React memory prevents cross-site scripting (XSS) leaks.',
        durationMins: 25,
        order: 1
      });

      console.log('[Seed] Created Course 1: Full Stack MERN Architecture');
    }

    // 6. Seed Course 2: DSA & Competitive Programming
    let course2 = await Course.findOne({ slug: 'data-structures-competitive-programming' });
    if (!course2) {
      course2 = await Course.create({
        title: 'Data Structures & Competitive Programming',
        slug: 'data-structures-competitive-programming',
        description:
          'Master algorithmic problem solving: trees, graphs, dynamic programming, and binary search.',
        category: 'Computer Science',
        level: 'ADVANCED',
        scope: 'global',
        ownerId: instructor._id,
        instructors: [instructor._id],
        status: 'published',
        averageRating: 4.8,
        ratingsCount: 18,
        tags: ['dsa', 'algorithms', 'trees', 'dp']
      });

      const mod1 = await CourseModule.create({
        courseId: course2._id,
        title: 'Chapter 1: Dynamic Programming Fundamentals',
        description: 'Memoization, tabulation, and optimal substructure',
        order: 1
      });

      await Lesson.create({
        courseId: course2._id,
        moduleId: mod1._id,
        title: 'Lesson 1.1: 1D Dynamic Programming & Knapsack Problem',
        type: 'text',
        content:
          'Dynamic programming breaks complex optimization problems into simpler sub-problems and avoids re-computations using memoized lookup tables.',
        durationMins: 45,
        order: 1
      });

      console.log('[Seed] Created Course 2: Data Structures & Competitive Programming');
    }

    // 7. Enroll demo student in Course 1 with initial progress
    let enrollment = await Enrollment.findOne({ courseId: course1._id, userId: student._id });
    if (!enrollment) {
      enrollment = await Enrollment.create({
        courseId: course1._id,
        userId: student._id,
        status: 'active',
        enrolledAt: new Date()
      });

      const lessons = await Lesson.find({ courseId: course1._id });
      await LearningProgress.create({
        enrollmentId: enrollment._id,
        courseId: course1._id,
        userId: student._id,
        completedLessonIds: lessons.length > 0 ? [lessons[0]._id] : [],
        percent: lessons.length > 0 ? Math.round((1 / lessons.length) * 100) : 0,
        lastLessonId: lessons.length > 0 ? lessons[0]._id : null
      });

      console.log('[Seed] Enrolled demo student in Course 1 with progress');
    }

    // 8. Seed Question Bank and Sample Exam
    let qBank = await QuestionBank.findOne({ subject: 'Computer Science Architecture' });
    if (!qBank) {
      qBank = await QuestionBank.create({
        title: 'Full Stack Architecture Question Pool',
        subject: 'Computer Science Architecture',
        description: 'Comprehensive questions on MERN stack and data modeling',
        ownerId: instructor._id
      });

      const q1 = await Question.create({
        bankId: qBank._id,
        type: 'MCQ',
        text: 'Where should refresh tokens be stored to mitigate XSS attacks?',
        options: [
          { id: 'a', text: 'localStorage' },
          { id: 'b', text: 'sessionStorage' },
          { id: 'c', text: 'HttpOnly, Secure Cookie' },
          { id: 'd', text: 'Window global variable' }
        ],
        correctAnswer: 'c',
        marks: 5,
        difficulty: 'MEDIUM'
      });

      const q2 = await Question.create({
        bankId: qBank._id,
        type: 'TRUE_FALSE',
        text: 'In Express 5, asynchronous route errors are automatically forwarded to the error middleware.',
        options: [
          { id: 'true', text: 'True' },
          { id: 'false', text: 'False' }
        ],
        correctAnswer: 'true',
        marks: 5,
        difficulty: 'EASY'
      });

      await Exam.create({
        courseId: course1._id,
        title: 'Full Stack Architecture Official Assessment',
        description:
          'Official 30-minute timed assessment covering database isolation, token security, and Express 5 mechanics.',
        durationMinutes: 30,
        passingPercentage: 60,
        attemptsAllowed: 3,
        sections: [
          {
            title: 'Core Architecture Section',
            questionRefs: [q1._id, q2._id],
            marks: 10
          }
        ],
        status: 'published',
        scope: 'global',
        ownerId: instructor._id
      });

      console.log('[Seed] Created Question Bank and Assessment Exam');
    }

    // 9. Seed Module 3 20-Problem Coding Bank (Idempotent; zero fake submissions)
    // Never create hardcoded administrative credentials here.
    // Use an explicitly configured, verified PLATFORM_OWNER_EMAIL or existing admin,
    // falling back only to the dev instructor account as problem author in local dev.
    let problemOwner = await User.findOne({
      platformRole: { $in: ['PLATFORM_SUPER_ADMIN', 'PLATFORM_ADMIN'] },
      status: 'ACTIVE'
    });

    if (!problemOwner && process.env.PLATFORM_OWNER_EMAIL) {
      const bootstrapped = await bootstrapPlatformOwner({
        ownerEmail: process.env.PLATFORM_OWNER_EMAIL,
        actorLabel: 'seedDevData:PLATFORM_OWNER_EMAIL',
        logger: console
      });
      problemOwner = await User.findById(bootstrapped.userId);
    }

    const ownerUserId = problemOwner ? problemOwner._id : instructor._id;

    await seedCodingProblems({
      rawEnv: process.env,
      allowProduction: false,
      ownerUserId,
      logger: console
    });

    console.log('[Seed] Seeding completed successfully!');
  } catch (err) {
    exitCode = 1;
    console.error('[Seed Error]:', err.message || err);
  } finally {
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }
    process.exit(exitCode);
  }
};

seedData();
