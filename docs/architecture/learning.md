# SpaceOne Architecture — Module 2: Learning & Assessment Management

## 1. Overview & System Boundary

**Module 2 (Learning & Assessment Management)** governs course authoring, module/lesson hierarchies, resource attachments, student enrollments, idempotent progress tracking, assignment submissions/grading, question banks, and timed secure exam taking.

### Key Architectural Boundaries
- **No Direct Modification of Foreign Models**: Module 2 never modifies `User`, `Institution`, or `InstitutionMembership`. Foreign keys (`userId`, `institutionId`) are stored as plain ObjectId fields.
- **Consumption of Module 1**: Consumes identity authentication (`authenticate`, `optionalAuthenticate`) and tenancy membership (`getActiveMembership`, `listMemberships`) via the Module 1 Facade.
- **Cross-Module Communication**:
  - Emits asynchronous activity events (`learning.course.enrolled`, `learning.course.completed`, `learning.exam.submitted`, `learning.exam.passed`) onto the shared in-process Event Bus for Module 6 (Gamification & Certificates).
  - Exposes a synchronous Public Facade (`server/src/modules/learning/index.js`) for Modules 3–6.

---

## 2. Global vs Institution Scope Matrix

| Dimension | Global Scope (`scope: 'global'`) | Institution Scope (`scope: 'institution'`) |
| :--- | :--- | :--- |
| **`institutionId`** | `null` | Must be a valid `Institution._id` |
| **Authoring Permission** | Instructors / Platform Admins | Members with `TEACHER` or `INSTITUTION_ADMIN` role |
| **Visibility / Enrollment** | Any authenticated user | Only active members of the specified institution |
| **Post-Graduation Access** | Unaffected | Past enrollments remain readable as transcript history; new enrollments blocked |

---

## 3. Core Lifecycles & Flows

### A. Idempotent Lesson Progress Flow
```
Learner -> PUT /api/v1/lessons/:lessonId/completion
    │
    ├── 1. Validates active enrollment in the parent course
    ├── 2. Checks if lessonId exists in completedLessonIds
    │        ├── If already present: keeps set unchanged (idempotent)
    │        └── If not present: pushes lessonId
    ├── 3. Computes percent = Math.round((completedLessons / totalLessons) * 100)
    ├── 4. If percent === 100 && !completedAt:
    │        ├── Sets completedAt = now
    │        ├── Transitions Enrollment.status = 'completed'
    │        └── Emits 'learning.course.completed' to Event Bus
    └── 5. Returns updated LearningProgress document
```

### B. Secure Exam Lifecycle & Timer Protection
```
Learner -> POST /api/v1/exams/:examId/attempts
    │
    ├── 1. Verifies exam status === 'published' and within window (opensAt / closesAt)
    ├── 2. Checks pastAttempts < attemptsAllowed
    ├── 3. Server computes endsAt = min(now + durationMinutes, window.closesAt)
    └── 4. Returns ExamAttempt with timer boundary
    
Learner -> POST /api/v1/exams/attempts/:attemptId/submit
    │
    ├── 1. Enforces server-side clock: rejects if now > endsAt + 60s grace
    ├── 2. Loads questions with hidden correctAnswer (+correctAnswer)
    ├── 3. Automated grading engine compares learner response to correctAnswer
    ├── 4. Computes autoScore, totalScore, percentage, and passed boolean
    ├── 5. Creates ExamEvaluation record
    └── 6. Emits 'learning.exam.submitted' & (if passed) 'learning.exam.passed'
```

---

## 4. Public Facade Contract (`modules/learning/index.js`)

Other modules must interact with Module 2 exclusively through this interface:

```javascript
const {
  getCourseSummary,     // (courseId) => { id, title, slug, level, category, averageRating, status }
  hasCompletedCourse,   // (userId, courseId) => boolean
  getUserEnrollments,   // (userId) => [{ enrollmentId, courseId, title, status, completedAt }]
  getLearnerExamStats   // (userId) => { totalExams, passedExams, passRate, averagePercentage }
} = require('@modules/learning');
```
