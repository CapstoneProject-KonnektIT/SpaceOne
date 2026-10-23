# SpaceOne Database Specification — Module 2: Learning & Assessment

## Collections & Schemas

### 1. `Course`
- `title` (String, required, max 200)
- `slug` (String, required, unique, lowercase)
- `description` (String)
- `category` (String, default: 'General')
- `level` (Enum: `['BEGINNER', 'INTERMEDIATE', 'ADVANCED']`)
- `scope` (Enum: `['institution', 'global']`)
- `institutionId` (ObjectId ref Institution, nullable)
- `ownerId` (ObjectId ref User, required)
- `instructors` ([ObjectId ref User])
- `status` (Enum: `['draft', 'published', 'archived']`)
- `tags` ([String])
- `thumbnail` (String)
- `averageRating` (Number, 0–5)
- `ratingsCount` (Number)
- **Indexes:**
  - `{ scope: 1, institutionId: 1, status: 1 }`
  - `{ category: 1, level: 1, status: 1 }`
  - `{ slug: 1 }` (unique)
  - Text index: `{ title: 'text', description: 'text', tags: 'text' }`

### 2. `CourseModule`
- `courseId` (ObjectId ref Course, required)
- `title` (String, required)
- `description` (String)
- `order` (Number, default 1)
- **Index:** `{ courseId: 1, order: 1 }`

### 3. `Lesson`
- `courseId` (ObjectId ref Course, required)
- `moduleId` (ObjectId ref CourseModule, required)
- `title` (String, required)
- `type` (Enum: `['video', 'text', 'file', 'link']`)
- `content` (String)
- `durationMins` (Number)
- `order` (Number)
- `resources` ([`{ title, url, fileType }`])
- **Indexes:** `{ moduleId: 1, order: 1 }`, `{ courseId: 1, order: 1 }`

### 4. `Enrollment`
- `userId` (ObjectId ref User, required)
- `courseId` (ObjectId ref Course, required)
- `institutionId` (ObjectId ref Institution, nullable snapshot)
- `status` (Enum: `['active', 'completed', 'dropped']`)
- `enrolledAt` (Date)
- `completedAt` (Date)
- **Index:** `{ userId: 1, courseId: 1 }` (unique compound index)

### 5. `LearningProgress`
- `enrollmentId` (ObjectId ref Enrollment, required, unique)
- `userId` (ObjectId ref User, required)
- `courseId` (ObjectId ref Course, required)
- `completedLessonIds` ([ObjectId ref Lesson])
- `percent` (Number, 0–100)
- `lastLessonId` (ObjectId ref Lesson)
- `completedAt` (Date)
- **Indexes:** `{ enrollmentId: 1 }` (unique), `{ userId: 1, courseId: 1 }`

### 6. `Assignment`
- `courseId` (ObjectId ref Course, required)
- `title` (String, required)
- `instructions` (String)
- `dueAt` (Date, required)
- `maxScore` (Number, default 100)
- **Index:** `{ courseId: 1, dueAt: 1 }`

### 7. `AssignmentSubmission`
- `assignmentId` (ObjectId ref Assignment, required)
- `userId` (ObjectId ref User, required)
- `content` (String)
- `fileUrl` (String)
- `submittedAt` (Date)
- `grade` (`{ score, feedback, gradedBy, gradedAt }`)
- **Index:** `{ assignmentId: 1, userId: 1 }` (unique compound index)

### 8. `CourseReview`
- `courseId` (ObjectId ref Course, required)
- `userId` (ObjectId ref User, required)
- `rating` (Number, 1–5)
- `comment` (String)
- **Index:** `{ courseId: 1, userId: 1 }` (unique compound index)

### 9. `QuestionBank`
- `title` (String, required)
- `subject` (String, required)
- `description` (String)
- `ownerId` (ObjectId ref User, required)
- `institutionId` (ObjectId ref Institution, nullable)
- **Index:** `{ ownerId: 1, subject: 1 }`

### 10. `Question`
- `bankId` (ObjectId ref QuestionBank, required)
- `type` (Enum: `['MCQ', 'SHORT_ANSWER', 'TRUE_FALSE']`)
- `text` (String, required)
- `options` ([`{ id, text }`])
- `correctAnswer` (String, `select: false` — never leaked to learners)
- `marks` (Number, default 1)
- `explanation` (String, `select: false`)
- `difficulty` (Enum: `['EASY', 'MEDIUM', 'HARD']`)
- `tags` ([String])
- **Index:** `{ bankId: 1, difficulty: 1 }`

### 11. `Exam`
- `courseId` (ObjectId ref Course, nullable)
- `title` (String, required)
- `description` (String)
- `durationMinutes` (Number, required)
- `window` (`{ opensAt, closesAt }`)
- `attemptsAllowed` (Number, default 1)
- `passingPercentage` (Number, default 50)
- `sections` ([`{ title, questionRefs, marks }`])
- `status` (Enum: `['draft', 'published', 'archived']`)
- `scope` (Enum: `['institution', 'global']`)
- `institutionId` (ObjectId ref Institution, nullable)
- `ownerId` (ObjectId ref User, required)
- **Index:** `{ status: 1, scope: 1, institutionId: 1 }`

### 12. `ExamAttempt`
- `examId` (ObjectId ref Exam, required)
- `userId` (ObjectId ref User, required)
- `attemptNumber` (Number, default 1)
- `startedAt` (Date)
- `endsAt` (Date, server-computed)
- `status` (Enum: `['in_progress', 'submitted', 'timed_out', 'abandoned']`)
- `submittedAt` (Date)
- `answers` ([`{ questionId, response, savedAt }`])
- **Index:** `{ examId: 1, userId: 1 }`

### 13. `ExamEvaluation`
- `attemptId` (ObjectId ref ExamAttempt, required, unique)
- `examId` (ObjectId ref Exam, required)
- `userId` (ObjectId ref User, required)
- `autoScore` (Number, default 0)
- `manualScores` ([`{ questionId, score, feedback }`])
- `totalScore` (Number)
- `maxScore` (Number)
- `percentage` (Number)
- `passed` (Boolean)
- `evaluatedBy` (ObjectId ref User)
- `publishedAt` (Date)
- **Index:** `{ attemptId: 1 }` (unique), `{ examId: 1, userId: 1 }`
