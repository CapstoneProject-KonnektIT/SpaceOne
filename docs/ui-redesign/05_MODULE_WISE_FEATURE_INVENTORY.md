# SpaceOne — Module-Wise Feature Inventory

**Audit Date:** 2026-11-30  
**Repository:** `D:\Sem 7\Capstone\SpaceOne` (`develop` branch, including Phase 1 & Phase 2 UI/UX updates in the working tree)  
**Methodology:** Static source-code inspection of all backend routes/controllers/services/models (`server/src`) and all frontend routes/layouts/pages/components/API bindings (`client/src`).

**Status Legend:**
- **Implemented:** Complete, functional end-to-end backend + frontend UI flow.
- **Partial:** Core functionality works, but notable sub-flows, edge states, CRUD operations, or UI/runtime integrations are missing or incomplete.
- **Backend-only:** Implemented in Express routes/controllers/services/models with no frontend UI (or unused API client method only).
- **Frontend-only:** Rendered as a UI page, stub, or control without live backend models/APIs or runtime enforcement.
- **Not Implemented:** Neither backend nor frontend implementation exists (or only pre-registered RBAC constants / roadmap copy).

---

## Summary Matrix

| # | Module | Overall Status | Implemented | Partial | Backend-only | Frontend-only | Not Implemented |
|---|---|---|---|---|---|---|---|
| 1 | Authentication & Identity | Partial | 8 | 2 | 2 | 0 | 1 |
| 2 | Main Dashboard | Partial | 2 | 2 | 0 | 0 | 1 |
| 3 | Profile & User Settings | Partial | 4 | 1 | 2 | 0 | 1 |
| 4 | Learning & Assessments | Partial | 6 | 5 | 2 | 0 | 2 |
| 5 | Coding Arena | Implemented (Core) / Partial (Admin & Review UX) | 7 | 3 | 0 | 0 | 0 |
| 6 | Career Passport | Partial | 4 | 0 | 1 | 0 | 5 |
| 7 | Institution Portal | Partial | 5 | 2 | 2 | 0 | 0 |
| 8 | Platform Administration | Partial | 11 | 4 | 0 | 1 | 1 |
| 9 | Community & Hackathons | Not Implemented (Stubs) | 0 | 0 | 0 | 4 | 2 |
| 10 | AI Features | Not Implemented | 0 | 0 | 0 | 0 | 1 |
| 11 | Notifications | Partial | 3 | 2 | 0 | 0 | 2 |
| **Total** | **11 Modules** | — | **50** | **21** | **9** | **5** | **16** |

---

## 1. Authentication & Identity

**Primary Backend Files:** `server/src/modules/identity/routes/authRoutes.js`, `controllers/authController.js`, `services/authService.js`, `services/oauthService.js`, `services/emailService.js`, `models/User.js`, `models/RefreshSession.js`, `models/VerificationToken.js`  
**Primary Frontend Files:** `client/src/context/AuthContext.jsx`, `client/src/services/api.js`, `client/src/layouts/ShellLayouts.jsx`, `client/src/pages/LoginPage.jsx`, `RegisterPage.jsx`, `VerifyEmailPage.jsx`, `OAuthCallbackPage.jsx`, `ProfilePage.jsx`, `components/SocialAuthButtons.jsx`

| Sub-Feature | Status | Evidence & Notes |
|---|---|---|
| User Registration | **Implemented** | `POST /api/auth/register` (`authRoutes.js:21`, `authService.js`), `RegisterPage.jsx`, `AuthContext.jsx:99-111`. Redirects to `/verify-email` with cooldown state. |
| Email + Password Login | **Implemented** | `POST /api/auth/login` (`authRoutes.js:22`, `authService.js:268-334`), `LoginPage.jsx`, `AuthContext.jsx:85-97`. Issues JWT access token + HttpOnly refresh cookie. |
| Email OTP Verification & Resend | **Implemented** | `POST /api/auth/request-email-verification`, `POST /api/auth/verify-email` (`authRoutes.js:27-33,48-55`), 6-digit OTP UI in `VerifyEmailPage.jsx` and inline verification strip in `ProfilePage.jsx:249-302`. Branded dark-navy SMTP templates in `server/src/modules/notifications/templates/emailVerificationTemplate.js`. |
| Google OAuth Sign-In | **Implemented** | `GET /api/auth/google`, `GET/POST /api/auth/google/callback` (`authRoutes.js:36-38`, `oauthService.js`), `SocialAuthButtons.jsx`, `OAuthCallbackPage.jsx`. |
| GitHub OAuth Sign-In | **Implemented** | `GET /api/auth/github`, `GET/POST /api/auth/github/callback` (`authRoutes.js:40-42`, `oauthService.js`), `SocialAuthButtons.jsx`, `OAuthCallbackPage.jsx`. |
| OAuth Account Linking & Unlinking | **Implemented** | `POST /api/auth/providers/link`, `DELETE /api/auth/providers/:provider` (`authRoutes.js:56-57`), `ProfilePage.jsx:172-189,413-454`. |
| Single-Flight Silent Token Refresh & Reuse Detection | **Implemented** | `POST /api/auth/refresh` (`authService.js:339-419` with family rotation & reuse detection), `api.js:83-114` (`refreshSessionSingleFlight`), `AuthContext.jsx:39-83`. |
| Single-Session Logout | **Implemented** | `POST /api/auth/logout` (`authRoutes.js:24`, `authService.js:424-436`), `TopNavbar.jsx:159-163`, `AuthContext.jsx:113-119`. |
| Change Password (Authenticated) | **Implemented** | `POST /api/auth/change-password` (`authRoutes.js:47`, `authService.js:455-491`), `ProfilePage.jsx:356-405`. Revokes all sessions on success. |
| Forgot Password | **Backend-only** | `POST /api/auth/forgot-password` (`authRoutes.js:25`, `authController.js:185-204`, `authService.js:496-551`). No `authAPI.forgotPassword` in `api.js`, no route in `App.jsx`, and no "Forgot password?" link in `LoginPage.jsx`. |
| Reset Password | **Backend-only** | `POST /api/auth/reset-password` (`authRoutes.js:26`, `authController.js:206-228`, `authService.js:556-599`). No `authAPI.resetPassword` in `api.js` and no `/reset-password` page/route in `App.jsx`. |
| Logout All Devices (`logout-all`) | **Partial** | Backend (`POST /api/auth/logout-all`, `authService.js:441-450`) and API client (`authAPI.logoutAll` in `api.js:175`) exist, but no UI button exists in `ProfilePage.jsx` or `TopNavbar.jsx`. |
| Self-Service Active Sessions List / Revoke | **Not Implemented** | Only Platform Admins can view/revoke sessions (`/admin/sessions`, `/admin/users/:userId`); standard users have no `GET /api/auth/sessions` endpoint or UI. |

---

## 2. Main Dashboard

**Primary Backend Files:** Reuses `learning/routes/courseRoutes.js`, `assignmentRoutes.js`, `examRoutes.js`, `coding/routes/codingRoutes.js`, `identity/routes/userRoutes.js`  
**Primary Frontend Files:** `client/src/pages/DashboardPage.jsx`, `client/src/pages/HomePage.jsx`

| Sub-Feature | Status | Evidence & Notes |
|---|---|---|
| Learner KPI Summary & Enrolled Courses | **Implemented** | `DashboardPage.jsx:30-101,196-290` fetches memberships, server-enriched `courses` (`c.myProgress`), coding progress, exams, and assignments in parallel (N+1 progress calls resolved). |
| Assignments Feed on Dashboard | **Implemented** | `DashboardPage.jsx:348-406` lists `myAssignments` with status badges (`Submitted`, `Cancelled`, `Pending`) and due dates, plus `+ Create assignment` for `ASSIGNMENTS_CREATE` holders. |
| Overall Progress Doughnut Visualization | **Partial** | `DashboardPage.jsx:104-143,293-345` computes `codingPct` against a hardcoded denominator of `20` solved problems (`totalSolved / 20`) rather than real published problem count (`meta.total`). |
| Role-Adaptive Dashboard Experience | **Partial** | `DashboardPage.jsx` renders a learner-centric workspace even for `PLATFORM_ADMIN`, `PLATFORM_SUPPORT`, `INSTITUTION_ADMIN`, and `INSTITUTION_TEACHER` (only adding a single `+ Create assignment` button). |
| Global Search Routing from Topbar | **Not Implemented** | `TopNavbar.jsx:148-157` navigates to `/courses?q=...` or `/coding?q=...` via keyword heuristic (`course`/`learn`), with no unified cross-module search results page. |

---

## 3. Profile & User Settings

**Primary Backend Files:** `server/src/modules/identity/routes/userRoutes.js`, `profileCodingPlatformRoutes.js`, `controllers/userController.js`, `controllers/externalCodingPlatformController.js`, `routes/customFieldRoutes.js`, `routes/customFieldValueRoutes.js`, `routes/institutionRoutes.js`  
**Primary Frontend Files:** `client/src/pages/ProfilePage.jsx`, `client/src/components/profile/CodingProfilesSection.jsx`, `client/src/utils/codingProfileLinks.js`

| Sub-Feature | Status | Evidence & Notes |
|---|---|---|
| Personal Info (Name, Bio, Avatar URL) | **Implemented** | `GET/PATCH /api/users/me` (`userRoutes.js:9-10`), `ProfilePage.jsx:308-354`. |
| Account Settings & Password Security | **Implemented** | `/settings` aliases to `ProfilePage.jsx` (`App.jsx:119-120`); includes password change and inline email OTP verification (`ProfilePage.jsx:249-302,356-405`). |
| Connected OAuth Accounts (Link/Unlink) | **Implemented** | `ProfilePage.jsx:413-454` supports linking and disconnecting Google and GitHub accounts. |
| External Coding Profile Links CRUD | **Implemented** | `GET/POST/PATCH/DELETE /api/v1/profile/coding-platforms` (`profileCodingPlatformRoutes.js:20-35`, `ExternalCodingPlatform.js`), `CodingProfilesSection.jsx` with 2-field modal, URL validation, and inline delete confirmation. |
| Institution Memberships & Invitations | **Partial** | `ProfilePage.jsx:456-481` displays `GET /api/users/me/memberships` read-only. Backend `POST /api/institutions/:institutionId/memberships/accept` (`institutionRoutes.js:38-41`, `membershipController.js:58-74`) has no "Accept Invitation" UI button for `INVITED` memberships. |
| Custom Fields Definitions & Profile Values | **Backend-only** | Full CRUD exists in `customFieldRoutes.js` and `customFieldValueRoutes.js` (and controllers/models/services), plus read-only list in `AdminInstitutionDetailPage.jsx:669-701`. Zero user-profile UI for viewing or editing custom field values, and no admin UI to create/edit custom fields. |
| Profile Coding Platforms Visibility Lookup | **Backend-only** | `GET /api/v1/profile/:userId/coding-platforms` (`profileCodingPlatformRoutes.js:38-43`, `externalCodingPlatformController.js:65-78`) enforces visibility rules, but no frontend route consumes another user's coding platforms. |
| User-Configurable Profile Visibility Settings | **Not Implemented** | `User.js` has no `profileVisibility` / privacy toggle field, and `ProfilePage.jsx` has no visibility settings UI. |

---

## 4. Learning & Assessments

**Primary Backend Files:** `server/src/modules/learning/routes/{courseRoutes,lessonRoutes,assignmentRoutes,assignmentSubmissionRoutes,examRoutes,attemptsRoutes,questionBankRoutes}.js`, `controllers/*`, `services/*`, `models/*`  
**Primary Frontend Files:** `client/src/pages/learning/{CoursesPage,CourseDetailPage,CoursePlayerPage,CourseBuilderPage,AssignmentCreatePage,AssignmentDetailPage,ExamsListPage,ExamPlayerPage}.jsx`

| Sub-Feature | Status | Evidence & Notes |
|---|---|---|
| Course Discovery, Filters & Pagination | **Implemented** | `GET /api/v1/courses` (`courseRoutes.js:18`, `courseService.js`) with server-enriched `myProgress`; `CoursesPage.jsx` with debounced `?q=` search, category/level/scope filters, and `PaginationBar`. |
| Course Enrollment & Progress Tracking | **Implemented** | `POST /api/v1/courses/:courseId/enrollments`, `GET /api/v1/courses/:courseId/progress/me`, `PUT /api/v1/lessons/:lessonId/completion` (`courseRoutes.js:32-33`, `lessonRoutes.js:10`); `CourseDetailPage.jsx:75-94`, `CoursePlayerPage.jsx:73-87`. |
| Course Builder (Metadata, Add Module, Add/Edit Lesson) | **Implemented** | `POST/PATCH /api/v1/courses`, `POST /api/v1/courses/:courseId/modules`, `POST /api/v1/courses/:courseId/modules/:moduleId/lessons`, `PATCH /api/v1/lessons/:lessonId`; `CourseBuilderPage.jsx` with institution selector and module preservation. |
| Assignments Lifecycle (Create, Publish, Edit, Cancel, Delete) | **Implemented** | `assignmentRoutes.js:11-61`, `AssignmentCreatePage.jsx`, `AssignmentDetailPage.jsx:117-197,265-306` with `ConfirmDialog` for Cancel/Delete and notification retry. |
| Assignment Submissions & Full-Content Grading | **Implemented** | `POST /api/v1/assignments/:assignmentId/submissions`, `GET .../submissions`, `PATCH /api/v1/assignment-submissions/:id/grade`; `AssignmentDetailPage.jsx:94-115,199-228,586-714` displays full response + link in grade modal. |
| Timed Exam Execution, Auto-Save & Results | **Implemented** | `examRoutes.js:8-15`, `attemptsRoutes.js:6-8`, `ExamsListPage.jsx`, `ExamPlayerPage.jsx` (server-timed countdown, draft auto-save, mark-for-review, instant evaluation result screen). |
| Course Details Page | **Partial** | `CourseDetailPage.jsx` works for enrolled/unauthenticated views, but `error` banner is hidden when `course` is already loaded (`L128-137`), so enrollment/review failures fail silently. |
| Course Player | **Partial** | `CoursePlayerPage.jsx:22-25` fetches `getMyProgress` in `Promise.all`, crashing for un-enrolled instructors previewing a course; `link`/`file` lesson types lack dedicated renderers (`L151-171`); uses `window.alert` (`L83`). |
| Modules & Lessons Management | **Partial** | Adding modules (`POST .../modules`), adding lessons, and editing lessons (`PATCH /lessons/:id`) work; updating/deleting/reordering modules and deleting/reordering lessons do not exist in backend or frontend. |
| Exams List & Player Governance | **Partial** | `ExamsListPage.jsx` lacks search, scope filters, and pagination; `ExamPlayerPage.jsx` lacks submit confirmation, exit guard, and dark-mode CSS parity. |
| Course Reviews | **Partial** | `POST /api/v1/courses/:courseId/reviews` (`courseRoutes.js:36`, `CourseDetailPage.jsx:330-379`) allows submitting ratings/comments, but `GET /api/v1/courses/:courseId/reviews` does not exist and reviews are never listed on `CourseDetailPage.jsx`. |
| Exam Authoring (`createExam`) | **Backend-only** | `POST /api/v1/exams` (`examRoutes.js:7`) and `learningAPI.createExam` (`api.js:554`) exist, with no frontend exam builder page or route. |
| Question Banks Management | **Backend-only** | `questionBankRoutes.js` (`POST/GET /api/v1/question-banks`, `POST/GET /:bankId/questions`) is fully implemented in backend; frontend only shows aggregate count in `AdminAssessmentsPage` (`AdminModulesPages.jsx:318`). |
| Course Co-Instructor / Teacher Management | **Not Implemented** | `Course.js:49` stores `instructors[]` (auto-populated with creator on create in `courseService.js:66`), with no endpoint or UI to add/remove co-instructors. |
| Module/Lesson Reordering & Deletion | **Not Implemented** | No backend routes or `CourseBuilderPage.jsx` UI controls for deleting or reordering modules/lessons. |

---

## 5. Coding Arena

**Primary Backend Files:** `server/src/modules/coding/routes/codingRoutes.js`, `controllers/codingController.js`, `services/{problemService,codeExecutionService,judgingService,quotaService,quotaStore,submissionService}.js`, `models/{Problem,Submission,ExecutionReservation,ProviderUsage,QuotaDiscrepancy}.js`  
**Primary Frontend Files:** `client/src/pages/coding/{ProblemsPage,ProblemWorkspacePage,ProblemBuilderPage,CodingProgressPage,codingThemes}.js`

| Sub-Feature | Status | Evidence & Notes |
|---|---|---|
| Problem Listing, Filters, Drafts Tab & Pagination | **Implemented** | `GET /api/v1/coding/problems` (`codingRoutes.js:67`), `ProblemsPage.jsx` with `All` / `Solved` / `Unsolved` / `Drafts` tabs, difficulty/topic filters, debounced `?q=` search, and `PaginationBar`. |
| Problem Details & Sample Examples | **Implemented** | `GET /api/v1/coding/problems/:idOrSlug` (`codingRoutes.js:68-73`), `ProblemWorkspacePage.jsx:273-376` with "Use as Input" helper and light/dark theme parity (`designSystem.css:1086-1139`). |
| CodeMirror Multi-Language Editor | **Implemented** | `ProblemWorkspacePage.jsx:416-533` with Python, JS, C++, C, Java, Rust, Go extensions, font size controls, expand toggle, `Ctrl+Enter` run shortcut, and confirmed code reset (`ConfirmDialog`). |
| Custom Input Code Execution (`Run Code`) | **Implemented** | `POST /api/v1/coding/run` (`codingRoutes.js:109-116`), `ProblemWorkspacePage.jsx:188-210,590-620` with stdout, stderr, exit code, execution time, and copy output. |
| Server-Side Judging (`Submit`) & Quota Ledger | **Implemented** | `POST /api/v1/coding/submissions` (`codingRoutes.js:117-124`), `judgingService.js` + `quotaService.js` atomic reservation/settlement; `ProblemWorkspacePage.jsx:212-240,622-671`. |
| Problem Authoring & Publishing (`ProblemBuilderPage`) | **Implemented** | `POST/PATCH /api/v1/coding/problems`, `/manage`, `/publish`, `/archive` (`codingRoutes.js:76-106`); `ProblemBuilderPage.jsx` with scope/institution selection, auto-save-before-publish, and `ConfirmDialog` archive. |
| Admin Quota Ledger, Sweep & Discrepancy Recovery | **Implemented** | `codingRoutes.js:130-160`, `AdminCodingQuotaPage` (`AdminModulesPages.jsx:663-934`) with monthly/daily usage cards, open/uncertain reservations settlement, sweep trigger, and discrepancies table. |
| Test Case Results & Sample Output Visibility | **Partial** | `ProblemWorkspacePage.jsx:652-667` displays per-test verdict pills (`Sample` vs `Hidden`), but omits actual `output` / `error` details on failed Sample cases (even though `Submission.js:10-11` stores them). |
| Workspace Submission History (`My Submissions` Tab) | **Partial** | `ProblemWorkspacePage.jsx:378-411` lists past verdicts/times, but rows are non-interactive (cannot inspect submitted code or load it into the editor, unlike `CodingProgressPage.jsx`). |
| Coding Progress & Submission History (`CodingProgressPage`) | **Partial** | `CodingProgressPage.jsx` shows solved/acceptance KPIs, language breakdown, `PaginationBar`, and `View Code` modal. However, the verdict filter/badge maps `COMPILATION_ERROR` (`L10,L198`) instead of the backend enum `COMPILE_ERROR` (`Submission.js:55`). |

---

## 6. Career Passport

**Primary Backend Files:** `server/src/modules/identity/routes/profileCodingPlatformRoutes.js`, `userRoutes.js`, `coding/routes/codingRoutes.js`  
**Primary Frontend Files:** `client/src/pages/CareerPassportPage.jsx`

| Sub-Feature | Status | Evidence & Notes |
|---|---|---|
| Profile Summary Header | **Implemented** | `CareerPassportPage.jsx:85-104` displays user name, email verification status, bio/email, and quick links to Profile and Coding Arena. |
| Coding Arena Readiness Stats | **Implemented** | `CareerPassportPage.jsx:107-132` fetches `codingAPI.getMyProgress()` and shows solved count and submission count. |
| Linked External Coding Platforms | **Implemented** | `CareerPassportPage.jsx:134-173` fetches `codingPlatformAPI.listMine()` with safe external links. |
| Education / Institutional Affiliations | **Implemented** | `CareerPassportPage.jsx:177-200` fetches `userAPI.getMyMemberships()` and shows institution name, role, and status. |
| Public / Recruiter Coding Platforms API | **Backend-only** | `GET /api/v1/profile/:userId/coding-platforms` (`profileCodingPlatformRoutes.js:38-43`) exists with visibility logic, but no public/recruiter Career Passport page exists in `App.jsx`. |
| Verified Skills | **Not Implemented** | Listed as `"Coming soon"` placeholder text in `CareerPassportPage.jsx:215-222`; no backend model or API. |
| Projects Portfolio | **Not Implemented** | Listed as `"Coming soon"` placeholder text in `CareerPassportPage.jsx:215-222`; no backend model or API. |
| Signed Certificates & Badges | **Not Implemented** | Listed as `"Coming soon"` placeholder text in `CareerPassportPage.jsx:207-214`; no backend model or API. |
| Achievements | **Not Implemented** | No backend model, endpoint, or frontend section. |
| Recruiter Access & Public Share URL | **Not Implemented** | No public `/passport/:userId` route, share token, or consent controls (also flagged as `AdminCareerPage` stub in `AdminModulesPages.jsx:968-979`). |

---

## 7. Institution Portal

**Primary Backend Files:** `server/src/modules/rbac/routes/adminRoutes.js`, `services/adminInstitutionService.js`, `identity/routes/institutionRoutes.js`, `routes/{tenantRoutes,userTenantRoutes,tenantDocumentRoutes,documentTypeRoutes,documentVerificationHistoryRoutes,customFieldRoutes,customFieldValueRoutes}.js`  
**Primary Frontend Files:** `client/src/layouts/AdminLayout.jsx` (`mode="institution"`), `client/src/pages/admin/AdminInstitutionDetailPage.jsx` (`scopedPortal`), `client/src/pages/admin/AdminDocumentsPage.jsx`

| Sub-Feature | Status | Evidence & Notes |
|---|---|---|
| Scoped Overview & Academic Telemetry | **Implemented** | `/institution-admin` (`App.jsx:212-213`), `AdminInstitutionDetailPage.jsx:322-361` showing member counts, courses, enrollments, exams, coding problems/submissions, and institution switcher with real names (`AdminLayout.jsx:340-361,543-560`). |
| Member Directory & Direct Add / Role Change / Remove | **Implemented** | `/institution-admin/members`, `AdminInstitutionDetailPage.jsx:363-520` with `ALL` / `ACTIVE` / `INVITED` filters, add/invite form, role drafts, and `AdminConfirmModal`. |
| Invitations Tab & Dispatch | **Implemented** | `/institution-admin/invitations` (`AdminInstitutionDetailPage.jsx:32,52,371,403`) filters to `INVITED` members and allows sending new invitations. |
| Document Moderation & Verification Queue | **Implemented** | `/institution-admin/documents` (`AdminInstitutionDetailPage.jsx:522-667`) and `/admin/documents` (`AdminDocumentsPage.jsx`, accessible to `INSTITUTION_ADMIN` & `INSTITUTION_MODERATOR` via `Sidebar.jsx:188-204` & `AdminLayout.jsx:479-493`) with Preview modal, Verify, Reject (with reason), and Verification History. |
| Institution Settings & Scoped Audit Activity | **Implemented** | `/institution-admin/settings` (`AdminInstitutionDetailPage.jsx:703-797`) edits name, type, website, description, and shows scoped audit logs. |
| Custom Fields Inspection (`Custom Fields` Tab) | **Partial** | `/institution-admin/custom-fields` (`AdminInstitutionDetailPage.jsx:669-701`) displays existing definitions in a read-only table; no UI to create, edit, deactivate, or populate custom field values. |
| Document Upload / Submission by Institution | **Partial** | Admins/Moderators can preview, verify, and reject existing `TenantDocument` records, but `/institution-admin/documents` has no UI to upload/submit a new document or manage `DocumentType` definitions. |
| Legacy Tenant & Document Type CRUD Routes | **Backend-only** | `tenantRoutes.js`, `userTenantRoutes.js`, `documentTypeRoutes.js`, `tenantDocumentRoutes.js`, `documentVerificationHistoryRoutes.js` exist as separate v1 routes; UI uses `/api/v1/admin/*` instead. |
| Custom Field Value Storage APIs | **Backend-only** | `customFieldRoutes.js` + `customFieldValueRoutes.js` have no frontend API client or UI bindings. |

---

## 8. Platform Administration

**Primary Backend Files:** `server/src/modules/rbac/routes/adminRoutes.js`, `controllers/adminController.js`, `services/{adminDashboardService,adminUserService,adminInstitutionService,adminModuleService,adminRoleService,adminSecurityService,adminSettingsService}.js`, `models/{AuditLog,PlatformSetting}.js`  
**Primary Frontend Files:** `client/src/layouts/AdminLayout.jsx` (`mode="platform"`), `client/src/pages/admin/{AdminOverviewPage,AdminUsersPage,AdminUserDetailPage,AdminInstitutionsPage,AdminInstitutionDetailPage,AdminMembershipsPage,AdminDocumentsPage,AdminRolesPage,AdminPermissionsPage,AdminModulesPages,AdminSecurityPages,AdminAuditLogsPage,AdminConfigPages}.jsx`

| Sub-Feature | Status | Evidence & Notes |
|---|---|---|
| Platform Dashboard & Activity Trends | **Implemented** | `/admin` (`AdminOverviewPage.jsx`) with 7d/30d/90d window selector, 8 KPI cards, bar charts, and recent admin activity table. |
| Users Directory & Create / Delete | **Implemented** | `/admin/users` (`AdminUsersPage.jsx`) with search, role/status/date filters, pagination, Create User form, and Super Admin delete confirmation modal. |
| User Detail, Role Assignment, Suspend/Reactivate & Sessions | **Implemented** | `/admin/users/:userId` (`AdminUserDetailPage.jsx`) manages profile, platform role, suspension/reactivation, institution memberships, session revocation, and user audit events. |
| Institutions Directory & Lifecycle Management | **Implemented** | `/admin/institutions`, `/admin/institutions/:institutionId` (`AdminInstitutionsPage.jsx`, `AdminInstitutionDetailPage.jsx`) with search, filters, pagination, create, approve, suspend, reactivate, and delete. |
| Cross-Institution Memberships Directory | **Implemented** | `/admin/memberships` (`AdminMembershipsPage.jsx`) with search, role/status filters, and pagination. |
| Global Document Verification Queue | **Implemented** | `/admin/documents` (`AdminDocumentsPage.jsx`) with status filter, `PaginationBar`, Preview modal, Verify, and Reject with required reason. |
| Roles & Permissions Explorer + Role Matrix | **Implemented** | `/admin/roles`, `/admin/permissions` (`AdminRolesPage.jsx`, `AdminPermissionsPage.jsx`) with 8 predefined roles, live assignment counts, permission search/filters, API route toggle, and role-permission matrix. |
| Learning & Assessments Oversight | **Implemented** | `/admin/learning`, `/admin/assessments` (`AdminModulesPages.jsx:18-444`) with stats, filters, `PaginationBar`, Publish/Archive/Delete (`AdminConfirmModal`), and links to Course Builder. |
| Coding Oversight & Execution Quota Center | **Implemented** | `/admin/coding`, `/admin/coding/quota` (`AdminModulesPages.jsx:446-934`) with problem stats, filters, `PaginationBar`, Publish/Archive/Delete, and quota/reservation/sweep/discrepancy management. |
| Security Events & Active Sessions Console | **Implemented** | `/admin/security`, `/admin/sessions` (`AdminSecurityPages.jsx`) with 7d threat metrics, token reuse alerts, category/status filters, pagination, and session revocation. |
| Audit Logs Explorer | **Implemented** | `/admin/audit-logs` (`AdminAuditLogsPage.jsx`) with search, resource/status/range filters, pagination, and JSON metadata inspect modal. |
| Integrations Status Monitor | **Implemented** | `/admin/integrations` (`AdminConfigPages.jsx:17-77`) displays live non-secret env status for MongoDB, OAuth, SMTP, and Coding Sandbox. |
| Coding Page Quota Navigation & Oversight Depth | **Partial** | `AdminCodingPage` (`AdminModulesPages.jsx:521`) renders `Quota Ledger →` even to `PLATFORM_SUPPORT` (403 on click). `AdminAssessmentsPage` lacks exam creation/question bank links. |
| User Detail & Institution Detail Page Density | **Partial** | `AdminUserDetailPage.jsx` stacks 5 sections vertically on one page; `AdminInstitutionDetailPage.jsx` handles both Platform Admin and Institution Portal via `scopedPortal` prop. |
| Legacy Unused `AdminDashboardPage.jsx` | **Partial** | `client/src/pages/AdminDashboardPage.jsx` (639 lines) and `client/src/components/Navbar.jsx` (49 lines) remain unreferenced dead code in `client/src`. |
| Platform Settings & Feature Flags | **Frontend-only (Not Enforced at Runtime)** | `/admin/settings` (`AdminConfigPages.jsx:79-274`) saves `maintenanceMode`, `registrationEnabled`, `emailVerificationRequired`, and `featureFlags` to `PlatformSetting` (`adminSettingsService.js`), but no backend middleware or service reads `PlatformSetting` to enforce those flags. |
| Admin Community / Hackathons / Career Controls | **Not Implemented** | `AdminModulesPages.jsx:936-979` renders `AdminComingSoon` stubs at `/admin/community`, `/admin/hackathons`, `/admin/career` (`App.jsx:174-176`); hidden from `AdminLayout.jsx` sidebar. |

---

## 9. Community & Hackathons

**Primary Backend Files:** None (`server/src` has zero models, routes, controllers, or services for Community or Hackathons; only pre-registered permission strings in `server/src/modules/rbac/permissions.js`).  
**Primary Frontend Files:** `client/src/pages/CommunityPage.jsx`, `client/src/pages/HackathonsPage.jsx`, `client/src/pages/admin/AdminModulesPages.jsx:936-966`

| Sub-Feature | Status | Evidence & Notes |
|---|---|---|
| Community Forums & Peer Code Reviews (`/community`) | **Frontend-only (Stub)** | `CommunityPage.jsx` (38 lines) renders a static "Coming soon" preview page; removed from primary `Sidebar.jsx`, still reachable via direct URL `/community` (`App.jsx:114`). |
| Admin Community Moderation (`/admin/community`) | **Frontend-only (Stub)** | `AdminCommunityPage` (`AdminModulesPages.jsx:936-947`) renders `AdminComingSoon`; hidden from `AdminLayout.jsx` sidebar, still routed in `App.jsx:174`. |
| Hackathons & Events Portal (`/hackathons`) | **Frontend-only (Stub)** | `HackathonsPage.jsx` (38 lines) renders a static "Coming soon" preview page; removed from primary `Sidebar.jsx`, still reachable via direct URL `/hackathons` (`App.jsx:113`). |
| Admin Hackathons Management (`/admin/hackathons`) | **Frontend-only (Stub)** | `AdminHackathonsPage` (`AdminModulesPages.jsx:949-966`) renders `AdminComingSoon`; hidden from `AdminLayout.jsx` sidebar, still routed in `App.jsx:175`. |
| Community Backend APIs & Models | **Not Implemented** | Zero models/routes/controllers in `server/src`. |
| Hackathons Backend APIs & Models | **Not Implemented** | Zero models/routes/controllers in `server/src`. |

---

## 10. AI Features

**Verification:** Case-insensitive word-boundary search across `D:\Sem 7\Capstone\SpaceOne\client\src` and `D:\Sem 7\Capstone\SpaceOne\server\src` for `\b(ai|llm|openai|gemini|anthropic|gpt)\b` returned **0 matches**.

| Sub-Feature | Status | Evidence & Notes |
|---|---|---|
| AI Tutor / Code Hint / Auto-Grading / LLM Integration | **Not Implemented** | Zero LLM SDKs, API keys, endpoints, services, or UI components exist anywhere in `client/src` or `server/src`. |

---

## 11. Notifications

**Primary Backend Files:** `server/src/modules/notifications/{routes/notificationRoutes.js,controllers/notificationController.js,services/notificationService.js,services/emailService.js,models/Notification.js,templates/*}`  
**Primary Frontend Files:** `client/src/components/TopNavbar.jsx`, `client/src/services/api.js:451-460`, `client/src/pages/learning/{AssignmentCreatePage,AssignmentDetailPage}.jsx`

| Sub-Feature | Status | Evidence & Notes |
|---|---|---|
| In-App Notification Inbox API & Deduplication | **Implemented** | `GET /api/v1/notifications`, `GET /unread-count`, `PATCH /:id/read`, `PATCH /read-all` (`notificationRoutes.js:7-15`, `Notification.js` with `dedupeKey` unique partial index). |
| TopNavbar Bell, Unread Badge, Dropdown & Mark Read | **Implemented** | `TopNavbar.jsx:56-146,233-385` polls every 60s, opens dropdown with 15 latest notifications, supports click-to-read + navigate (`actionUrl`), single mark-read, and mark-all-read. |
| Assignment & Email Transactional Triggers | **Implemented** | `assignmentService.js` dispatches in-app notifications on assignment publish/update/due-date/cancel/grade with retry endpoint; `emailService.js` + `templates/` send OTP and transactional emails. |
| Admin Shell Notification Access | **Partial** | `AdminLayout.jsx` does not render `TopNavbar.jsx` or any notification bell, so admins/moderators working inside `/admin/*` or `/institution-admin/*` cannot view in-app notifications without leaving the portal. |
| Exam / Hackathon / Announcement Event Triggers | **Partial** | `Notification.js:10-13` defines `EXAM_PUBLISHED`, `HACKATHON_UPDATE`, `ANNOUNCEMENT`, and `SYSTEM` enum types, but only assignment events and `SYSTEM`/auth emails currently produce notifications. |
| Full-Page Notifications Center (`/notifications`) | **Not Implemented** | No dedicated page or route exists for viewing >15 notifications, filtering unread/by type, or paginating history. |
| Real-Time Push (WebSocket / SSE) | **Not Implemented** | Frontend relies solely on 60-second HTTP polling (`TopNavbar.jsx:74`). |
