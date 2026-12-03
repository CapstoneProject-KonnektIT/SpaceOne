# SpaceOne — UI/UX Problems & Recommendations

**Audit Date:** 2026-11-30  
**Repository:** `D:\Sem 7\Capstone\SpaceOne` (`develop` branch, post-Phase 1 & Phase 2 working-tree updates)  
**Scope:** Current frontend (`client/src`) and backend integration contracts (`server/src`). All items reported below were directly verified in the current files; issues already resolved in Phase 1 & Phase 2 (such as double `AppLayout`/`AdminLayout` chrome, blind assignment grading, `CourseBuilderPage` `institutionId`/syllabus wipe, N+1 course progress requests, missing `ADMIN` pagination, and `ProblemWorkspacePage` light-mode prose contrast) are **excluded**.

---

## Executive Summary & Counts

| Category | P0 (Critical) | P1 (High) | P2 (Medium) | P3 (Low) | Total |
|---|---|---|---|---|---|
| **1. Verified Functional Issues / Bugs** | 4 | 5 | 3 | 0 | **12** |
| **2. Suspected Issues Requiring Further Live Testing** | 0 | 3 | 3 | 0 | **6** |
| **3. Design-Only Problems** | 0 | 4 | 9 | 5 | **18** |
| **4. Features Not Implemented** | 0 | 3 | 5 | 2 | **10** |
| **Total Recommendations** | **4** | **15** | **20** | **7** | **46** |

---

## Category 1 — Verified Functional Issues / Bugs

### BUG-01 [P0] Multi-institution users locked out of authoring/admin routes when `scopes[0]` is `STUDENT`
- **Evidence:** `client/src/context/AuthContext.jsx:23-28` initializes `activeInstitutionId` to `scopes[0]?.institutionId || null`. `client/src/components/ProtectedRoute.jsx:30,32` passes `activeInstitutionId` into `hasAnyPermission(requiredPermissions, activeInstitutionId)` and `hasRole(requiredRoles, activeInstitutionId)`. In `client/src/constants/rbac.js:171-174,205-207`, when `institutionId` is non-null, only that single scope is checked. Furthermore, `AppLayout.jsx` / `TopNavbar.jsx` provides **no institution switcher**.
- **Impact:** A user who is `STUDENT` in their first institution (`scopes[0]`) and `INSTITUTION_TEACHER`, `INSTITUTION_MODERATOR`, or `INSTITUTION_ADMIN` in a second institution (`scopes[1]`) is redirected to `/forbidden` when visiting `/courses/create`, `/assignments/create`, `/coding/problems/new`, `/admin`, or `/institution-admin`.
- **Recommendation:** Update `ProtectedRoute.jsx` route guards for multi-tenant creation/portal entry routes to check across all user scopes (`institutionId = null`) — letting the target page's institution selector (`CourseBuilderPage`, `AssignmentCreatePage`, `ProblemBuilderPage`, `AdminLayout`) scope to the authorized institution — and/or add an institution context switcher in `TopNavbar.jsx` for multi-scope users.

### BUG-02 [P0] Severe Dark-Mode contrast breaks in Exams and Course Detail/Player
- **Evidence:**
  - `client/src/pages/learning/ExamsListPage.jsx:90-96` uses inline `#FAFAFD`, `#EAEAFF`, `#77748B`, and `#17152A` on the Passing Score / Attempts stat boxes.
  - `client/src/pages/learning/ExamPlayerPage.jsx:179-189,214-235` uses inline `#17152A`, `#77748B`, `#F4F2FC`, `#6338E8`, `#FAFAFD`, `#EAEAFF` on the pre-exam instructions and result cards.
  - `client/src/App.css:5031,5051,5121,5206,5216,5244,5252,5257` hardcodes light hexes (`#FAFAFD`, `#F4F2FC`, `#F4F1FE`, `#F7F6FC`) on `.option-card`, `.exam-timer-pill`, `.exam-q-num-btn.unanswered`, `.question-marks-pill`, and `.exam-status-tag`, with no overrides in `designSystem.css`.
  - `client/src/App.css:753,855,883,1000,1027,1097` hardcodes `#FAFAFD` and `#F0ECFD` on `.enrolled-action-box`, `.lesson-item`, `.lesson-count-badge`, `.video-placeholder`, and `.badge-lesson-type`.
- **Impact:** In Dark Mode (`html[data-theme='dark']`), exam option cards, instructions, result boxes, enrolled boxes, and syllabus lesson rows render as bright white/lavender boxes with invisible or low-contrast light text.
- **Recommendation:** Replace all hardcoded inline hex colors in `ExamsListPage.jsx` and `ExamPlayerPage.jsx` with `tokens.css` variables (`var(--color-card)`, `var(--color-surface-subtle)`, `var(--color-border)`, `var(--color-text-primary)`), and move `.option-card`, `.exam-*`, `.enrolled-action-box`, `.lesson-item`, and `.video-placeholder` surfaces onto semantic CSS tokens in `designSystem.css`.

### BUG-03 [P0] `CourseDetailPage` silently swallows enrollment and review submission errors
- **Evidence:** `client/src/pages/learning/CourseDetailPage.jsx:128-137` renders `<div className="banner banner-error">{error}</div>` **only** inside `if (error && !course)`. Once `course` is loaded, `handleEnroll` (`L90`) and `handleReviewSubmit` (`L113`) call `setError(...)`, but `error` is never rendered anywhere in the main return block (`L148-383`).
- **Impact:** When enrollment fails (e.g., 401/403/network error) or review submission fails, the user receives zero feedback.
- **Recommendation:** Render a dismissible error banner (`{error && <div className="banner banner-error" role="alert">{error}</div>}`) at the top of `.course-detail-container` and inside the review form card so all mutations surface errors clearly.

### BUG-04 [P0] `CoursePlayerPage` crashes for non-enrolled instructors, lacks `link`/`file` renderers, and uses `alert()`
- **Evidence:**
  - `client/src/pages/learning/CoursePlayerPage.jsx:22-25` runs `Promise.all([learningAPI.getCourse(courseId), learningAPI.getMyProgress(courseId)])`. When a course owner/instructor/admin clicks into `/courses/:courseId/learn` without enrolling as a student, `getMyProgress` rejects and triggers `setError(...)` (`L47`), replacing the entire player with an error screen.
  - `L151-171` only branches on `activeLesson.type === 'video'`; `link` and `file` lesson types created by `CourseBuilderPage.jsx:611-612` render as unclickable plain `<p>` text.
  - `L83` calls `alert(\`Could not mark complete: \${err.message}\`)`.
- **Impact:** Instructors cannot preview their own course player; `link` and `file` lessons are unusable as clickable materials; completion errors trigger blocking browser dialogs.
- **Recommendation:** Use `Promise.allSettled` in `CoursePlayerPage.jsx`, render an instructor "Preview Mode" banner (hiding `Mark as Complete`) when `getMyProgress` returns unenrolled, add safe external link/document cards for `link` and `file` lesson types (using `isSafeExternalUrl`), and replace `alert()` with an inline error banner.

### BUG-05 [P1] `CodingProgressPage` filters and badges `COMPILATION_ERROR` instead of backend `COMPILE_ERROR`
- **Evidence:** `server/src/modules/coding/models/Submission.js:55` defines the verdict enum `'COMPILE_ERROR'`. `client/src/pages/coding/CodingProgressPage.jsx:10` maps `COMPILATION_ERROR: 'error'` in `VERDICT_TONE`, and `L198` uses `<option value="COMPILATION_ERROR">Compilation Error</option>`.
- **Impact:** Selecting "Compilation Error" in Submission History filters returns zero results, and `COMPILE_ERROR` rows fall back to `neutral` badge styling instead of `error`.
- **Recommendation:** Update `VERDICT_TONE` and the `<select>` option value in `CodingProgressPage.jsx` to `COMPILE_ERROR` (matching `Submission.js` and `ProblemWorkspacePage.jsx:20`), and derive filter options from a shared coding verdict constants map.

### BUG-06 [P1] Platform Settings & Feature Flags in `/admin/settings` are persisted but never enforced at runtime
- **Evidence:** `client/src/pages/admin/AdminConfigPages.jsx:104-112,181-246` and `server/src/modules/rbac/services/adminSettingsService.js:50-98` save `maintenanceMode`, `registrationEnabled`, `emailVerificationRequired`, and `featureFlags` to `PlatformSetting`. Grep across all of `server/src` confirms `PlatformSetting` is referenced **only** in `adminSettingsService.js`, `adminController.js`, `adminRoutes.js`, and `models/index.js` — never in `app.js`, `authService.js`, or any module router.
- **Impact:** Toggling Maintenance Mode or disabling New User Registration gives Super Admins a confirmation modal and success toast while leaving registration and non-admin routes completely open.
- **Recommendation:** Either wire a lightweight cached `PlatformSetting` middleware into `app.js` / `authService.js` (`registerUser` checking `registrationEnabled`, global middleware enforcing `maintenanceMode` for non-admins) OR clearly mark non-enforced policy toggles as "Stored Configuration (Enforcement Pending)" until wired.

### BUG-07 [P1] `ExamPlayerPage` submits timed exams without confirmation or exit guard
- **Evidence:** `client/src/pages/learning/ExamPlayerPage.jsx:393-401` wires the `✓ Submit Exam` button directly to `handleSubmit` with no `ConfirmDialog` and no summary of unanswered/marked-for-review questions; there is also no `beforeunload` warning when navigating away during an active attempt (`attempt && !evaluation`), and no Back link on the pre-start screen (`L172-204`).
- **Impact:** A single accidental click on `✓ Submit Exam` immediately finalizes a limited-attempt exam; closing or navigating away loses the active workspace view silently.
- **Recommendation:** Add a `ConfirmDialog` showing answered vs. unanswered vs. review-marked counts before calling `handleSubmit`, add a `beforeunload` listener while an attempt is active, and add a `← Back to Exams` link on the pre-start screen.

### BUG-08 [P1] `AdminCodingPage` shows `Quota Ledger →` button to `PLATFORM_SUPPORT`, resulting in 403/Forbidden
- **Evidence:** `client/src/pages/admin/AdminModulesPages.jsx:521` renders `<Link to="/admin/coding/quota" className="adm-btn">Quota Ledger →</Link>` unconditionally. However, `client/src/App.jsx:183-185` restricts `coding/quota` to `PLATFORM_ADMIN_ROLES`, and `server/src/modules/coding/routes/codingRoutes.js:133` restricts `/admin/quota` to `PLATFORM_ADMIN`.
- **Impact:** Support staff clicking the visible button in `AdminCodingPage` are immediately bounced to `/forbidden`.
- **Recommendation:** Gate the `Quota Ledger →` button behind `hasPermission(PERMISSIONS.CODING_MANAGE_QUOTA)` (matching `AdminLayout.jsx:253`).

### BUG-09 [P1] Course Reviews tab cannot display existing reviews
- **Evidence:** `client/src/pages/learning/CourseDetailPage.jsx:330-381` renders only the review submission form (or an "enrolled required" banner) under `Reviews & Ratings`. `server/src/modules/learning/routes/courseRoutes.js:35-36` exposes `POST /:courseId/reviews` with no `GET /:courseId/reviews` endpoint, and `getCourseById` does not return reviews.
- **Impact:** Learners evaluating a course see an aggregate star count (`averageRating`, `ratingsCount`) but cannot read any student reviews.
- **Recommendation:** Add a paginated `GET /api/v1/courses/:courseId/reviews` endpoint returning reviewer name, rating, comment, and date, and render the reviews list above/beside the submission form in `CourseDetailPage.jsx`.

### BUG-10 [P2] Invited institution members have no UI to accept pending invitations
- **Evidence:** `server/src/modules/identity/routes/institutionRoutes.js:38-41` and `membershipController.js:58-74` provide `POST /api/institutions/:institutionId/memberships/accept`, and `AdminInstitutionDetailPage.jsx:403` defaults new member additions to `INVITED`. However, `client/src/pages/ProfilePage.jsx:456-481` renders memberships strictly read-only with no "Accept Invitation" action.
- **Impact:** Users invited with `status: 'INVITED'` see their `Invited` badge on Profile but cannot activate their membership from the UI.
- **Recommendation:** Add `acceptInvitation(institutionId)` to `userAPI` / `institutionAPI` in `api.js` and render an inline `Accept` button next to any `INVITED` membership row on `ProfilePage.jsx` (and in `DashboardPage.jsx` when pending invitations exist).

### BUG-11 [P2] `CourseBuilderPage` modals lack keyboard/backdrop dismissal and `AssignmentCreatePage` risks duplicate submissions
- **Evidence:**
  - `client/src/pages/learning/CourseBuilderPage.jsx:511,567` renders `.so-modal-backdrop` without `onClick` backdrop-close or `Escape` key handler (unlike `CodingProfilesSection.jsx:67-76`).
  - `client/src/pages/learning/AssignmentCreatePage.jsx:245-273` displays `successInfo` above the form while keeping the full `<form>` and `Publish & Notify Students` button active and populated below it.
- **Impact:** Modal users cannot dismiss with `Escape` or outside click; instructors clicking publish twice can create duplicate assignments and send duplicate student notifications.
- **Recommendation:** Extract a shared modal wrapper (or reuse `ConfirmDialog` pattern) with Escape/backdrop support in `CourseBuilderPage.jsx`; in `AssignmentCreatePage.jsx`, navigate to `/assignments/${id}` on create or lock/reset the form with a "Create Another Assignment" action.

### BUG-12 [P2] `ProblemWorkspacePage` hides Sample failure output and lacks clickable submission code inspection
- **Evidence:**
  - `client/src/pages/coding/ProblemWorkspacePage.jsx:652-667` renders only `Test #N (Sample/Hidden)` and verdict pills in `Submission Verdict`, omitting `tr.output` and `tr.error` for non-hidden Sample test cases (stored by `Submission.js:10-11`).
  - `L393-408` renders `My Submissions` rows as static text with no click-to-view or "Load into Editor" action (unlike `CodingProgressPage.jsx:272-355`).
  - `L261` error fallback links to `"← Back to Coding Gym"` instead of `"Coding Arena"`.
- **Impact:** Learners failing a Sample case cannot see actual vs. expected output during `Submit` and must leave the workspace to `/coding/progress` to inspect their past code.
- **Recommendation:** Expand failed Sample test pills in `Submission Verdict` to show actual `output`/`error`, add click-to-inspect + "Load into Editor" on `My Submissions` rows via `codingAPI.getSubmission(id)`, and fix the `"Coding Gym"` string.

---

## Category 2 — Suspected Issues Requiring Further Live Testing

### SUS-01 [P1] `CourseDetailPage` owner/instructor check compares `course.ownerId?._id === user.id`
- **Evidence:** `client/src/pages/learning/CourseDetailPage.jsx:142-143` checks `course.ownerId?._id === user.id || course.instructors?.some((inst) => inst._id === user.id)`. While `User.js:137` enables `toJSON: { virtuals: true }`, payloads constructed from `.lean()` or partial auth projections may expose `_id` without `id`.
- **Recommendation:** Normalize ID comparisons using `String(course.ownerId?._id || course.ownerId?.id) === String(user._id || user.id)` across `CourseDetailPage.jsx`, `AdminUserDetailPage.jsx`, and `CourseBuilderPage.jsx`, and verify live with instructor accounts.

### SUS-02 [P1] `CoursePlayerPage` `.player-layout` height inside `FocusLayout` may clip or leave dead viewport space
- **Evidence:** `client/src/App.css:906` sets `.player-layout { height: calc(100vh - 72px); }`, which was authored when `CoursePlayerPage` lived inside `AppLayout` (with a 72px navbar). In Phase 1/2, `App.jsx:100-104` moved it into `FocusLayout` (`ShellLayouts.jsx:131-136`, which has `padding: 0.75rem 1.25rem` and no navbar).
- **Recommendation:** Live-test `/courses/:id/learn` at desktop (1440px, 1024px) and mobile (375px) viewports; adjust `.player-layout` to `min-height: calc(100vh - 1.5rem)` with responsive stacking for `.player-body` / `.player-sidebar` below 900px.

### SUS-03 [P1] `TopNavbar` notification polling (60s) and `AuthContext` refresh interaction across multiple open tabs
- **Evidence:** `client/src/components/TopNavbar.jsx:73-74` polls `notificationAPI.list({ limit: 15 })` every 60s. When an access token expires while multiple tabs are open, concurrent polling or `401` refresh retries across tabs could race on refresh token rotation (`authService.js:356-369` revokes the token family on reuse).
- **Recommendation:** Live-test multi-tab token expiry + 60s notification polling; pause navbar polling when `document.hidden` is true (`visibilitychange`) and add cross-tab refresh coordination (`BroadcastChannel` or `localStorage` lock) if needed.

### SUS-04 [P2] `AdminLayout` mobile drawer usability and `.adm-shell` vertical stack behavior
- **Evidence:** `client/src/styles/admin.css:589-599` stacks the full `.adm-sidebar` vertically above `.adm-main` at `@media (max-width: 900px)` instead of using a slide-over drawer.
- **Recommendation:** Live-test `/admin` and `/institution-admin` at 375px–768px widths; convert `.adm-sidebar` on `<900px` into a collapsible mobile drawer toggled from `.adm-topbar` so content isn't pushed below the fold.

### SUS-05 [P2] `ProblemWorkspacePage` editor/console vertical sizing on shorter laptop screens (720px–768px height)
- **Evidence:** `ProblemWorkspacePage.jsx:510-576` shares the right pane between CodeMirror and `.coding-console-box` (`max-height: 250px; min-height: 140px;` in `App.css:3329-3330`). On shorter screens, CodeMirror height may become cramped when the console is open.
- **Recommendation:** Live-test at 1280×720 and 1366×768; add a collapsible/resizable console split or compact console height preset.

### SUS-06 [P2] `AdminInstitutionDetailPage` `listInstitutionMembers(..., { limit: 100 })` truncation on large tenants
- **Evidence:** `client/src/pages/admin/AdminInstitutionDetailPage.jsx:96` fetches only the first 100 members with no search input or pagination controls on the Members tab (`L363-520`).
- **Recommendation:** Live-test with >100 institution members; wire server-side search (`q`) and `PaginationBar` (`variant="admin"`) into the Institution Members tab.

---

## Category 3 — Design-Only Problems

### DES-01 [P1] Monolithic stacked `ProfilePage` (6 vertical cards)
- **Evidence:** `client/src/pages/ProfilePage.jsx:196-483` stacks Account Summary, Profile Details, Password & Security, Coding Profiles, Connected Accounts, and Institutions vertically, plus a redundant `Active` status badge (`L243-245`) even when healthy.
- **Recommendation:** Split `ProfilePage` into 3 clean tabs (**General & Coding Profiles**, **Security & Connected Accounts**, **Institutions**), keeping the compact identity header and hiding the status badge unless non-`ACTIVE`.

### DES-02 [P1] Dense multi-section `AdminUserDetailPage` (5 stacked domains)
- **Evidence:** `client/src/pages/admin/AdminUserDetailPage.jsx:160-559` stacks 4 KPI cards plus Profile Edit, Role & Account Controls, Institution Memberships, Sessions, and Audit Events in one long scroll.
- **Recommendation:** Organize `AdminUserDetailPage` into 4 tabs (**Overview**, **Memberships**, **Sessions**, **Audit Events**), preserving all data and audit actions with zero scroll fatigue.

### DES-03 [P1] Overloaded flat `AssignmentCreatePage` & unsearchable student picker
- **Evidence:** `client/src/pages/learning/AssignmentCreatePage.jsx:283-574` displays 12+ fields, audience controls, and attachments in one flat card; `SPECIFIC_STUDENTS` (`L477-501`) renders an unsearchable checkbox list.
- **Recommendation:** Group core fields (Course, Title, Instructions, Due Date, Max Marks) at top, move optional fields (Short Summary, Passing Score, Submission Type, Reference Links) into a collapsible "More options" `<details>` panel, and add a live student search filter for `SPECIFIC_STUDENTS`.

### DES-04 [P1] Monolithic `ProblemBuilderPage` form with missing inputs for model fields
- **Evidence:** `client/src/pages/coding/ProblemBuilderPage.jsx:295-596` stacks 20+ inputs vertically, initializes `sampleCases[].explanation` (`L35,L466`) and `memoryLimitMb` (`L26,L138`) in state without rendering inputs for them, and has no "Copy Samples to Test Cases" button.
- **Recommendation:** Add a 3-step or tabbed layout (**Statement & Limits**, **Sample Examples**, **Judging Test Suite**), expose `explanation` (optional) and `memoryLimitMb`, add `"Copy Samples to Tests"`, and wrap secondary specs (`Constraints`, `Tags`, `Checker`) in a collapsible section.

### DES-05 [P2] Learner-only `DashboardPage` with synthetic `/ 20` progress doughnut
- **Evidence:** `client/src/pages/DashboardPage.jsx:105,293-345` divides `totalSolved` by a hardcoded `20` and displays a learner-only view + vanity doughnut ring even to Instructors, Institution Admins, and Platform Admins.
- **Recommendation:** Replace the synthetic `/ 20` doughnut with clickable KPI summaries and role-adaptive quick-action panels (e.g., pending grading/managed assignments for Teachers; quick portal links for Admins; real published problem total for Learners).

### DES-06 [P2] Button, input, and CSS dialect inconsistencies across modules
- **Evidence:**
  - Buttons mix `.btn.btn-primary` (`CoursesPage.jsx:295`), `.prob-primary-btn` (`CoursesPage.jsx:114`, `ExamsListPage.jsx:104`), `.dash-primary-btn` (`ExamPlayerPage.jsx:164,197`), `.btn-primary` without `.btn` (`CourseDetailPage.jsx:191,200`), and `.adm-btn.adm-btn-primary` (`admin/*`).
  - Inputs mix `.input-field` (`CourseBuilderPage.jsx:315`), `.form-input` (`ProblemBuilderPage.jsx:306`), unclassed `<input>` (`ProfilePage.jsx:319`), and `.adm-input` (`AdminUsersPage.jsx:152`).
  - `.coding-verdict-pill` is defined twice in `client/src/App.css` (`L2743` and `L3436`), and `.coding-test-result-item` (`App.css:3472-3486`) hardcodes `#0f172a` / `#cbd5e1`.
- **Recommendation:** Standardize all non-admin pages onto `.btn`, `.btn-primary`, `.btn-secondary`, `.input-field`, and `tokens.css` variables, and remove duplicate `.coding-verdict-pill` / orphaned `App.css` blocks.

### DES-07 [P2] Admin vs. Main App color palette mismatch (`#5b3df5` vs `#1A73E8`)
- **Evidence:** `client/src/styles/tokens.css:14` defines `--color-primary: #1A73E8` (Google Blue), while `client/src/styles/admin.css:13,38` defines `--adm-accent: #5b3df5` (light) / `#818cf8` (dark).
- **Recommendation:** Map `--adm-accent` and `--adm-accent-soft` in `admin.css` to `var(--color-primary)` and `var(--color-primary-light)` so the Admin Center shares the same brand accent as the main workspace.

### DES-08 [P2] `ExamsListPage` lacks search, scope filters, pagination, and uses nested stat boxes
- **Evidence:** `client/src/pages/learning/ExamsListPage.jsx:6-116` fetches `listExams()` without search, scope filter, or `PaginationBar`, and wraps Passing Score + Attempts inside nested bordered boxes (`L89-98`).
- **Recommendation:** Add search + scope filter bar and `PaginationBar` (matching `CoursesPage.jsx`), and render Passing Score & Attempts as a compact metadata row instead of nested cards.

### DES-09 [P2] `AdminConfirmModal` adds mandatory checkbox friction on routine non-destructive actions
- **Evidence:** `client/src/components/admin/AdminUI.jsx:104,142-149` forces users to tick `"I confirm this administrative action will be recorded in the security audit log."` on every modal, including routine `Reactivate Account` (`AdminUserDetailPage.jsx:294`), `Approve Institution` (`AdminInstitutionDetailPage.jsx:219`), `Verify Document` (`AdminInstitutionDetailPage.jsx:579`), and `Run Quota Recovery Sweep` (`AdminModulesPages.jsx:735`).
- **Recommendation:** Add a `requireAck={danger}` prop to `AdminConfirmModal` so only destructive/irreversible actions require the checkbox, keeping routine approvals 1-click inside the modal.

### DES-10 [P2] Technical internals exposed in Admin tables & detail views
- **Evidence:**
  - `AdminRolesPage.jsx:175` shows raw `<code>{perm.key}</code>` alongside every permission label; `AdminPermissionsPage.jsx:176-182` exposes raw Express route paths behind a toggle.
  - `AdminAuditLogsPage.jsx:207-218` renders raw `JSON.stringify(selectedLog.metadata)` in a `<pre>` block instead of formatted key-value pairs.
  - `AdminModulesPages.jsx:812,908` (`AdminCodingQuotaPage`) displays truncated raw IDs (`String(resId).slice(0, 12)...`), and `AdminModulesPages.jsx:584` (`AdminCodingPage`) / `AdminInstitutionsPage.jsx:231` display raw `slug` strings in `<code>`.
- **Recommendation:** Move raw permission keys/slugs/IDs into optional tooltips or expandable `"Technical details"` sections, and render `AuditLog` metadata as a clean human-readable key-value list (with raw JSON behind a progressive disclosure toggle).

### DES-11 [P2] `AdminPermissionsPage` Role Matrix becomes hard to scan on 50+ permissions
- **Evidence:** `client/src/pages/admin/AdminPermissionsPage.jsx:190-222` renders a flat table of all filtered permissions × 8 roles without sticky headers or module section dividers.
- **Recommendation:** Group matrix rows by module with sticky column headers and a compact filter summary.

### DES-12 [P2] `CareerPassportPage` displays redundant KPI cards and a half-page "Coming soon" placeholder
- **Evidence:** `client/src/pages/CareerPassportPage.jsx:120-131` shows `Coding profiles: N` and `Institutions: N` KPI cards directly above 2–3-item lists showing those exact items (`L135-200`), and `L202-223` dedicates half the lower 2-column grid to `"Coming soon"` placeholder rows.
- **Recommendation:** Fold coding profile & institution counts into their section headers (`Coding Profiles (N)`), keep the KPI row focused on Coding Arena metrics, and collapse future credentials into a compact 1-line roadmap note (or remove until implemented).

### DES-13 [P2] Notification bell missing from `AdminLayout` and inline colors in `TopNavbar`
- **Evidence:** `client/src/layouts/AdminLayout.jsx:524-577` has its own `.adm-topbar` without the notification bell from `TopNavbar.jsx`; `TopNavbar.jsx:259,289,342` hardcodes `#EF4444`, `#6366F1`, and `#e5e7eb` inline.
- **Recommendation:** Extract a shared `<NotificationBell />` component using `tokens.css` variables and render it in both `TopNavbar.jsx` and `AdminLayout.jsx`.

### DES-14 [P2] Dual terminology (`Assessments` vs `Exams`, `Learn` vs `Courses`, `Settings` vs `Profile`)
- **Evidence:** `Sidebar.jsx:24,51,218` labels routes `Learn`, `Assessments`, `Settings`; `PublicLayout` (`ShellLayouts.jsx:66-73`) labels them `Courses`, `Coding Arena`, `Assessments`; `ExamsListPage.jsx:49` titles `"Assessments & Exams"`; `CourseDetailPage.jsx:133` says `"Back to Catalogue"`; `ProfilePage.jsx` serves both `/profile` and `/settings`.
- **Recommendation:** Standardize navigation and page titles to one consistent vocabulary: **Courses**, **Coding Arena**, **Assessments**, and **Profile & Settings**.

### DES-15 [P3] `RegisterPage` retains redundant `Confirm password` field alongside `Show`/`Hide` toggle
- **Evidence:** `client/src/pages/RegisterPage.jsx:112-148` includes both a `Show`/`Hide` password toggle and a separate `Confirm password` input.
- **Recommendation:** Remove `Confirm password` (keeping `Show`/`Hide` toggle and `minLength={8}`) to reduce signup friction by 20%.

### DES-16 [P3] `AdminInstitutionDetailPage` `Overview` renders 11 separate stat cards across 2 grids
- **Evidence:** `client/src/pages/admin/AdminInstitutionDetailPage.jsx:324-344` renders 6 member stat cards (`Total`, `Students`, `Teachers`, `Moderators`, `Admins`, `Pending Invites`) followed by a second card with 5 academic stat cards (`Courses`, `Enrollments`, `Assessments`, `Coding Problems`, `Coding Submissions`).
- **Recommendation:** Consolidate into 4 primary summary cards (Active Members + role breakdown subtitle, Pending Invites, Courses & Enrollments, Coding & Assessments) to reduce vertical space.

### DES-17 [P3] Orphaned dead-code files remain in `client/src`
- **Evidence:** `client/src/components/Navbar.jsx` (49 lines) and `client/src/pages/AdminDashboardPage.jsx` (639 lines) have zero imports anywhere in `client/src` (verified via codebase search). Also `AdminModulesPages.jsx:936-979` exports 3 `AdminComingSoon` stub components (`AdminCommunityPage`, `AdminHackathonsPage`, `AdminCareerPage`) routed in `App.jsx:174-176` even though removed from `AdminLayout.jsx` sidebar.
- **Recommendation:** Remove `Navbar.jsx` and `AdminDashboardPage.jsx`, and remove or redirect `/admin/community`, `/admin/hackathons`, `/admin/career` until real modules ship.

### DES-18 [P3] `ProfilePage` and `AdminInstitutionDetailPage` show "Custom Fields" / "Upload" gaps inconsistently
- **Evidence:** `AdminInstitutionDetailPage.jsx:669-701` shows a `Custom Fields` tab that is strictly read-only (`Custom Field Definitions (0)` with no Add button), and `CourseDetailPage.jsx:265` uses emoji icons (`🎬`, `📄`, `📝`) while `Sidebar.jsx` and `AdminLayout.jsx` use crisp 1.8px–2px stroke SVGs.
- **Recommendation:** Replace emoji icons across `CourseDetailPage.jsx`, `CoursePlayerPage.jsx`, `ExamsListPage.jsx`, and `ProblemWorkspacePage.jsx` with consistent inline SVG icons, and hide the read-only `Custom Fields` tab when empty or add create controls.

---

## Category 4 — Features Not Implemented

### GAP-01 [P1] Forgot Password & Reset Password Frontend UI (Backend-only)
- **Evidence:** `server/src/modules/identity/routes/authRoutes.js:25-26` (`POST /forgot-password`, `POST /reset-password`) and `authService.js:496-599` are implemented, but `LoginPage.jsx` has no `"Forgot password?"` link, `api.js` has no methods, and `App.jsx` has no `/forgot-password` or `/reset-password` routes.
- **Recommendation:** Add `forgotPassword` / `resetPassword` methods in `api.js`, create focused `/forgot-password` and `/reset-password` pages under `AuthLayout`, and link `"Forgot password?"` on `LoginPage.jsx`.

### GAP-02 [P1] Exam Builder & Question Bank Management UI (Backend-only)
- **Evidence:** `server/src/modules/learning/routes/questionBankRoutes.js` (`POST/GET /question-banks`, `POST/GET /:bankId/questions`) and `examRoutes.js:7` (`POST /exams`, `learningAPI.createExam` in `api.js:554`) exist, but no instructor UI exists to create question banks, add questions, or assemble/publish exams.
- **Recommendation:** Add Question Bank & Exam Builder views accessible from `ExamsListPage.jsx` (for authorized instructors/admins) and `AdminAssessmentsPage`.

### GAP-03 [P1] Course Co-Instructor Management & Module/Lesson Delete/Reorder
- **Evidence:** `Course.js:49` stores `instructors[]`, and `CourseBuilderPage.jsx` only supports adding modules and adding/editing lessons—no UI or backend endpoints exist to add/remove co-instructors, edit/delete modules, delete lessons, or reorder syllabus items.
- **Recommendation:** Add `PATCH/DELETE` module & `DELETE` lesson endpoints plus co-instructor assignment in `CourseBuilderPage.jsx` (collapsed under an "Instructors & Access" section).

### GAP-04 [P2] "Sign out all devices" (`logout-all`) & Self-Service Active Sessions UI
- **Evidence:** `POST /api/auth/logout-all` (`authRoutes.js:46`) and `authAPI.logoutAll()` (`api.js:175`) exist, but `ProfilePage.jsx` has no "Sign out all devices" button, and users have no endpoint/UI to view their own active sessions.
- **Recommendation:** Wire a `"Sign out all devices"` button with `ConfirmDialog` inside `ProfilePage.jsx → Security & Connected Accounts`, and optionally expose `GET /api/auth/sessions` for self-service session review.

### GAP-05 [P2] Custom Fields Management & User Profile Values UI (Backend-only)
- **Evidence:** `server/src/routes/customFieldRoutes.js` and `customFieldValueRoutes.js` implement full custom field definitions & target values, while `AdminInstitutionDetailPage.jsx:669-701` only shows a read-only table and `ProfilePage.jsx` has no custom fields section.
- **Recommendation:** Add custom field creation/editing in Institution/Platform Admin and dynamically render applicable custom field inputs inside `ProfilePage.jsx` when definitions exist.

### GAP-06 [P2] Institution Document Upload UI in `/institution-admin/documents`
- **Evidence:** `server/src/routes/tenantDocumentRoutes.js` handles document submission, while `/institution-admin/documents` (`AdminInstitutionDetailPage.jsx:522-667`) only lists, previews, verifies, or rejects existing documents.
- **Recommendation:** Add an `"Upload / Register Document"` modal in `AdminInstitutionDetailPage.jsx` (Documents tab) backed by `documentTypeRoutes` + `tenantDocumentRoutes`.

### GAP-07 [P2] Career Passport Credentials, Projects, Skills, Achievements & Public Sharing
- **Evidence:** `CareerPassportPage.jsx:202-223` shows `"Coming soon"` placeholders for signed certificates, badges, projects, and verified skills; `GET /api/v1/profile/:userId/coding-platforms` (`profileCodingPlatformRoutes.js:38-43`) has no public `/passport/:userId` or recruiter share UI.
- **Recommendation:** Implement a lightweight shareable public Career Passport route (`/passport/:userId` with user consent toggle) first using existing profile + coding platform + verified coding stats, then add projects/certificates models incrementally.

### GAP-08 [P2] Full-Page Notifications Center & Additional Event Triggers
- **Evidence:** `TopNavbar.jsx:63` only fetches the latest 15 notifications in a dropdown; `Notification.js:10-13` defines `EXAM_PUBLISHED`, `HACKATHON_UPDATE`, `ANNOUNCEMENT`, and `SYSTEM` types with no emitters yet.
- **Recommendation:** Add a `"View all notifications"` link in the dropdown leading to `/notifications` with unread/read filters and pagination, and emit `EXAM_PUBLISHED` notifications when exams are published.

### GAP-09 [P3] Community & Hackathons Modules (`/community`, `/hackathons`)
- **Evidence:** `CommunityPage.jsx` and `HackathonsPage.jsx` are static 38-line `"Coming soon"` stubs with zero backend models or endpoints (already removed from `Sidebar.jsx`).
- **Recommendation:** Remove `/community` and `/hackathons` routes (or keep behind feature flags) until backend schemas, APIs, and moderation workflows are implemented.

### GAP-10 [P3] AI Features (Tutor, Code Hints, Automated Feedback)
- **Evidence:** Zero AI/LLM dependencies, endpoints, or UI elements exist anywhere in `client/src` or `server/src` (confirmed via codebase grep).
- **Recommendation:** Treat as a future greenfield module; do not surface AI placeholders in navigation or cards until an actual provider integration and quota/safety layer are built.
