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
const { Problem: CodingProblem } = require('../modules/coding/models');

const seedData = async () => {
  try {
    console.log(`[Seed] Connecting to MongoDB at ${MONGODB_URI}...`);
    await mongoose.connect(MONGODB_URI);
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

    // 9. Seed Module 3 Coding Problems (Idempotent)
    let prob1 = await CodingProblem.findOne({ slug: 'two-sum-indices' });
    if (!prob1) {
      await CodingProblem.create({
        title: 'Two Sum Indices',
        slug: 'two-sum-indices',
        description:
          'Given an array of integers and a target integer, print the 0-based indices of the two elements whose sum equals the target in ascending order.',
        inputFormat:
          'First line: two integers n and target.\nSecond line: n space-separated integers.',
        outputFormat: 'Two space-separated 0-based indices i and j (i < j).',
        constraints: '2 <= n <= 10^5\n-10^9 <= nums[i], target <= 10^9\nExactly one valid pair exists.',
        difficulty: 'EASY',
        tags: ['arrays', 'hash-map'],
        scope: 'GLOBAL',
        status: 'PUBLISHED',
        checker: 'trim',
        timeLimitSeconds: 2,
        memoryLimitMb: 256,
        supportedLanguages: ['python', 'javascript', 'cpp', 'java'],
        starterCode: {
          python:
            'import sys\n\ndef solve():\n    tokens = sys.stdin.read().split()\n    if not tokens:\n        return\n    n, target = int(tokens[0]), int(tokens[1])\n    nums = list(map(int, tokens[2:2 + n]))\n    seen = {}\n    for idx, val in enumerate(nums):\n        need = target - val\n        if need in seen:\n            print(f"{seen[need]} {idx}")\n            return\n        seen[val] = idx\n\nif __name__ == "__main__":\n    solve()\n',
          javascript:
            'const fs = require("fs");\nconst tokens = fs.readFileSync(0, "utf8").trim().split(/\\s+/);\nconst n = Number(tokens[0]);\nconst target = Number(tokens[1]);\nconst seen = new Map();\nfor (let i = 0; i < n; i++) {\n  const val = Number(tokens[2 + i]);\n  if (seen.has(target - val)) {\n    console.log(`${seen.get(target - val)} ${i}`);\n    break;\n  }\n  seen.set(val, i);\n}\n',
          cpp:
            '#include <bits/stdc++.h>\nusing namespace std;\nint main() {\n    int n; long long target;\n    if (!(cin >> n >> target)) return 0;\n    unordered_map<long long, int> seen;\n    for (int i = 0; i < n; ++i) {\n        long long x; cin >> x;\n        if (seen.count(target - x)) {\n            cout << seen[target - x] << " " << i << "\\n";\n            return 0;\n        }\n        seen[x] = i;\n    }\n    return 0;\n}\n',
          java:
            'import java.io.*;\nimport java.util.*;\npublic class Main {\n    public static void main(String[] args) throws Exception {\n        Scanner sc = new Scanner(System.in);\n        int n = sc.nextInt();\n        long target = sc.nextLong();\n        Map<Long, Integer> seen = new HashMap<>();\n        for (int i = 0; i < n; i++) {\n            long val = sc.nextLong();\n            if (seen.containsKey(target - val)) {\n                System.out.println(seen.get(target - val) + " " + i);\n                return;\n            }\n            seen.put(val, i);\n        }\n    }\n}\n'
        },
        sampleCases: [
          {
            input: '4 9\n2 7 11 15\n',
            expectedOutput: '0 1',
            explanation: 'nums[0] + nums[1] = 2 + 7 = 9.'
          }
        ],
        testCases: [
          { input: '4 9\n2 7 11 15\n', expectedOutput: '0 1\n', hidden: false, weight: 1 },
          { input: '3 6\n3 2 4\n', expectedOutput: '1 2\n', hidden: true, weight: 1 },
          { input: '2 6\n3 3\n', expectedOutput: '0 1\n', hidden: true, weight: 1 },
          { input: '5 -3\n-5 4 2 -8 5\n', expectedOutput: '2 3\n', hidden: true, weight: 1 }
        ],
        createdBy: instructor._id,
        publishedBy: instructor._id,
        publishedAt: new Date()
      });
      console.log('[Seed] Created Global Coding Problem: Two Sum Indices');
    }

    let prob2 = await CodingProblem.findOne({ slug: 'valid-bracket-sequence' });
    if (!prob2) {
      await CodingProblem.create({
        title: 'Valid Bracket Sequence',
        slug: 'valid-bracket-sequence',
        description:
          'Given a string containing only parentheses (), curly braces {}, and square brackets [], print YES if the bracket sequence is balanced, otherwise print NO.',
        inputFormat: 'A single non-empty string s of bracket characters.',
        outputFormat: 'Print YES or NO.',
        constraints: '1 <= |s| <= 10^5',
        difficulty: 'MEDIUM',
        tags: ['stack', 'strings'],
        scope: 'GLOBAL',
        status: 'PUBLISHED',
        checker: 'trim',
        timeLimitSeconds: 2,
        memoryLimitMb: 256,
        supportedLanguages: ['python', 'javascript', 'cpp', 'java'],
        starterCode: {
          python: 'import sys\n\ndef solve():\n    s = sys.stdin.read().strip()\n    # Write your solution here\n    print("YES")\n\nif __name__ == "__main__":\n    solve()\n',
          javascript: 'const fs = require("fs");\nconst s = fs.readFileSync(0, "utf8").trim();\nconsole.log("YES");\n',
          cpp: '#include <bits/stdc++.h>\nusing namespace std;\nint main() {\n    string s; cin >> s;\n    cout << "YES\\n";\n    return 0;\n}\n',
          java: 'import java.util.*;\npublic class Main {\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n        String s = sc.next();\n        System.out.println("YES");\n    }\n}\n'
        },
        sampleCases: [
          { input: '({[]})\n', expectedOutput: 'YES', explanation: 'Every opening bracket closes in order.' },
          { input: '([)]\n', expectedOutput: 'NO', explanation: 'Interleaved brackets are invalid.' }
        ],
        testCases: [
          { input: '({[]})\n', expectedOutput: 'YES\n', hidden: false, weight: 1 },
          { input: '([)]\n', expectedOutput: 'NO\n', hidden: true, weight: 1 },
          { input: '(((\n', expectedOutput: 'NO\n', hidden: true, weight: 1 },
          { input: '()[]{}\n', expectedOutput: 'YES\n', hidden: true, weight: 1 }
        ],
        createdBy: instructor._id,
        publishedBy: instructor._id,
        publishedAt: new Date()
      });
      console.log('[Seed] Created Global Coding Problem: Valid Bracket Sequence');
    }

    console.log('[Seed] Seeding completed successfully!');
  } catch (err) {
    console.error('[Seed Error]:', err);
  } finally {
    await mongoose.disconnect();
    process.exit(0);
  }
};

seedData();
