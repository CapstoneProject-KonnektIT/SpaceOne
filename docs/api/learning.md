# SpaceOne REST API Specification — Module 2: Learning & Assessment

Base Path: `/api/v1`

---

## 1. Courses (`/courses`)

### `POST /api/v1/courses`
Creates a new course in `draft` status.
- **Access:** Authenticated (Teacher, Institution Admin, or Platform Admin)
- **Headers:** `Authorization: Bearer <token>`, optional `X-Institution-Id: <id>`
- **Request Body:**
  ```json
  {
    "title": "Data Structures & Algorithms",
    "description": "Fundamental CS principles",
    "category": "Computer Science",
    "level": "INTERMEDIATE",
    "scope": "institution",
    "institutionId": "65b...",
    "tags": ["dsa", "c++"]
  }
  ```
- **Response (201 Created):**
  ```json
  {
    "success": true,
    "data": {
      "_id": "67b...",
      "title": "Data Structures & Algorithms",
      "slug": "data-structures-algorithms-4821",
      "status": "draft",
      "scope": "institution",
      "averageRating": 0,
      "ratingsCount": 0
    }
  }
  ```

### `GET /api/v1/courses`
List published courses with filters.
- **Query Params:** `category`, `level`, `q` (search), `scope`, `institutionId`, `page`, `limit`
- **Response (200 OK):**
  ```json
  {
    "success": true,
    "data": [...],
    "meta": { "page": 1, "limit": 20, "total": 1, "pages": 1 }
  }
  ```

### `GET /api/v1/courses/:courseId`
Get course detail with nested modules and lessons. Enforces institution privacy.
- **Response (200 OK):** Course object with populated `modules` and `lessons`.

### `PATCH /api/v1/courses/:courseId`
Update course attributes, publish, or archive.
- **Access:** Course Owner / Instructor / Platform Admin

### `POST /api/v1/courses/:courseId/modules`
Add a module to a course.
- **Request Body:** `{ "title": "Module 1", "description": "...", "order": 1 }`

### `POST /api/v1/courses/:courseId/modules/:moduleId/lessons`
Add a lesson to a module.
- **Request Body:** `{ "title": "Lesson 1.1", "type": "video", "content": "https://...", "durationMins": 20 }`

---

## 2. Enrollments & Progress

### `POST /api/v1/courses/:courseId/enrollments`
Enrol current authenticated user in a published course.
- **Access:** Authenticated (enforces institution membership if institution-scoped)
- **Response (201 Created):** `{ "success": true, "data": { "enrollment": ..., "progress": ... } }`

### `GET /api/v1/courses/:courseId/progress/me`
Retrieve user's current progress in the specified course.
- **Response (200 OK):** `{ "success": true, "data": { "enrollment": ..., "progress": ... } }`

### `PUT /api/v1/lessons/:lessonId/completion`
Mark a lesson complete (idempotent). Automatically triggers course completion and event emission at 100%.
- **Response (200 OK):** Updated `LearningProgress` object.

---

## 3. Course Reviews (`/courses/:courseId/reviews`)

### `POST /api/v1/courses/:courseId/reviews`
Leave a course rating (1–5) and comment. Requires active enrollment.
- **Request Body:** `{ "rating": 5, "comment": "Excellent material" }`
- **Response (201 Created):** `{ "success": true, "data": { ... } }`

---

## 4. Assignments (`/assignments` & `/assignment-submissions`)

### `POST /api/v1/courses/:courseId/assignments`
Create course assignment.
- **Request Body:** `{ "title": "...", "instructions": "...", "dueAt": "2026-12-01T00:00:00Z", "maxScore": 100 }`

### `POST /api/v1/assignments/:assignmentId/submissions`
Submit an assignment.
- **Request Body:** `{ "content": "My submission text", "fileUrl": "https://..." }`

### `PATCH /api/v1/assignment-submissions/:id/grade`
Grade an assignment submission (Instructor view).
- **Request Body:** `{ "score": 90, "feedback": "Great work" }`

---

## 5. Question Banks & Questions (`/question-banks`)

### `POST /api/v1/question-banks`
Create a question bank.
- **Request Body:** `{ "title": "Midterm Pool", "subject": "Math" }`

### `POST /api/v1/question-banks/:bankId/questions`
Add question to bank.
- **Request Body:**
  ```json
  {
    "type": "MCQ",
    "text": "What is 2+2?",
    "options": [{ "id": "a", "text": "3" }, { "id": "b", "text": "4" }],
    "correctAnswer": "b",
    "marks": 5
  }
  ```

---

## 6. Exams & Attempts (`/exams` & `/attempts`)

### `POST /api/v1/exams`
Create an exam with server-side duration and question references.
- **Request Body:**
  ```json
  {
    "title": "Midterm Exam",
    "durationMinutes": 60,
    "passingPercentage": 50,
    "attemptsAllowed": 1,
    "sections": [{ "title": "Part 1", "questionRefs": ["65a..."], "marks": 50 }]
  }
  ```

### `GET /api/v1/exams/:examId`
Get exam detail with questions.
> **Security:** `correctAnswer` and `explanation` are strictly stripped from all learner-facing responses.

### `POST /api/v1/exams/:examId/attempts`
Start an attempt. Computes `endsAt = min(now + durationMinutes, window.closesAt)` on the server.

### `PUT /api/v1/exams/attempts/:attemptId/answers`
Save draft answers while the attempt is `in_progress`.

### `POST /api/v1/exams/attempts/:attemptId/submit`
Submit attempt. Rejects submission if server time exceeds `endsAt + grace period`. Executes automatic MCQ grading and generates `ExamEvaluation`.

### `GET /api/v1/exams/attempts/:attemptId/result`
Get attempt evaluation and score results.
