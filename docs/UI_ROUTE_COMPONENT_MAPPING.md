# SpaceOne — Stitch Screen to Route & Component Mapping

**Reference Package:** `stitch_spaceone_platform_design_system.zip` (**28** exported screens; **27** active visual references + `career_passport_1` retired per spec).

| # | Stitch Export Screen | Target Route(s) | React Component(s) | Layout Shell | Backend APIs Used | Non-Supported / Mock Widgets Explicitly Omitted |
|---|---|---|---|---|---|---|
| 1 | `student_dashboard` | `/dashboard` (learner roles) | `DashboardPage.jsx` | `AppLayout` | `userAPI.getMyMemberships`, `learningAPI.listCourses`, `codingAPI.getMyProgress`, `codingAPI.listMySubmissions`, `learningAPI.getMyAssignments`, `learningAPI.listExams` | Fake 52-week GitHub heatmap (`842 commits`), fake streak counter, fake weekly focus velocity chart, fake GPA |
| 2 | `student_dashboard_dark` | `/dashboard` (Dark mode) | `DashboardPage.jsx` | `AppLayout` | Same as #1 | Same as #1 |
| 3 | `teacher_dashboard` | `/dashboard` (`INSTITUTION_TEACHER`) | `DashboardPage.jsx` (Teacher view) | `AppLayout` | `learningAPI.listCourses`, `learningAPI.getManagedAssignments`, `learningAPI.listExams`, `userAPI.getMyMemberships` | Fake question bank count, synthetic discussion feed |
| 4 | `teacher_dashboard_dark` | `/dashboard` (Teacher Dark mode) | `DashboardPage.jsx` | `AppLayout` | Same as #3 | Same as #3 |
| 5 | `institution_dashboard` | `/institution-admin`, `/admin/institutions/:institutionId` | `AdminInstitutionDetailPage.jsx` | `AdminLayout` | `adminAPI.getInstitutionDetail`, `adminAPI.listInstitutionMembers` | Fake sparklines, synthetic SLA/cohort percentages, non-existent `Export Report` |
| 6 | `institution_dashboard_dark` | `/institution-admin` (Dark mode) | `AdminInstitutionDetailPage.jsx` | `AdminLayout` | Same as #5 | Same as #5 |
| 7 | `platform_admin_dashboard` | `/admin` | `AdminOverviewPage.jsx` | `AdminLayout` | `adminAPI.getDashboardOverview`, `adminAPI.getDashboardActivity`, `adminAPI.listInstitutions` | Fake `48,920` / `99.98%` / `1.28M` metrics, fake cold-start ms, non-existent `Export Audit` |
| 8 | `platform_admin_dashboard_dark` | `/admin` (Dark mode) | `AdminOverviewPage.jsx` | `AdminLayout` | Same as #7 | Same as #7 |
| 9 | `coding_arena_workspace` | `/coding/problems/:idOrSlug` | `ProblemWorkspacePage.jsx` | `AppLayout` | `codingAPI.getLanguages`, `getProblem`, `listMySubmissions`, `runCode`, `submitSolution`, `getSubmission` | Fake `Hints` / `Complexity` tabs if problem has none (derived cleanly from existing problem fields) |
| 10 | `coding_arena_dark` | `/coding/problems/:idOrSlug` (Dark mode) | `ProblemWorkspacePage.jsx` | `AppLayout` | Same as #9 | Same as #9 |
| 11 | `career_passport_1` | **RETIRED** | — | — | — | Retired per specification in favor of `career_passport_2` |
| 12 | `career_passport_2` | `/passport` | `CareerPassportPage.jsx` | `AppLayout` | `codingAPI.getMyProgress`, `codingPlatformAPI.listMine`, `userAPI.getMyMemberships`, `learningAPI.listCourses` | Fake GPA/cohort percentiles, fake crypto PDF certificate download, fake faculty endorsement quotes, fake project screenshots, fake recruiter message form |
| 13 | `career_passport_dark` | `/passport` (Dark mode) | `CareerPassportPage.jsx` | `AppLayout` | Same as #12 | Same as #12 |
| 14 | `course_discovery` | `/courses` | `CoursesPage.jsx` | `AppLayout` | `learningAPI.listCourses` (`myProgress` enriched) | Fake seat capacity / next cohort dates / terminal kernel callout |
| 15 | `learning_module_course_studio` | `/courses/create`, `/courses/:courseId/manage` | `CourseBuilderPage.jsx` | `AppLayout` | `learningAPI.getCourse`, `createCourse`, `updateCourse`, `addModule`, `addLesson`, `updateLesson`, `userAPI.getMyMemberships`, `adminAPI.listInstitutions` | Fake tarball git-push sandbox lab |
| 16 | `course_player_dark` | `/courses/:courseId/learn` | `CoursePlayerPage.jsx` | `FocusLayout` | `learningAPI.getCourse`, `getMyProgress`, `completeLesson` | Fake audio waveform/timestamps, fake TA chat thread |
| 17 | `login` | `/login` | `LoginPage.jsx` | `AuthLayout` | `authAPI.login`, `startGoogleOAuth`, `startGitHubOAuth` | None (preserves real Google & GitHub OAuth buttons) |
| 18 | `registration_light` | `/register` | `RegisterPage.jsx` | `AuthLayout` | `authAPI.register`, `startGoogleOAuth`, `startGitHubOAuth` | Fake `Student/Educator` track toggle & fake `Terms/Privacy` legal gate (not in `/api/auth/register` contract) |
| 19 | `registration_dark` | `/register` (Dark mode) | `RegisterPage.jsx` | `AuthLayout` | Same as #18 | Same as #18 |
| 20 | `email_otp_verification_light` | `/verify-email` | `VerifyEmailPage.jsx` | `AuthLayout` | `authAPI.verifyEmail`, `requestEmailVerification` | Fake TLS session ID badge (`spc_8a92f0`) |
| 21 | `email_otp_verification_dark` | `/verify-email` (Dark mode) | `VerifyEmailPage.jsx` | `AuthLayout` | Same as #20 | Same as #20 |
| 22 | `forgot_password_light` | `/forgot-password` (NEW route) | `ForgotPasswordPage.jsx` | `AuthLayout` | `authAPI.forgotPassword` (`POST /api/auth/forgot-password`) | Fake `"SSO Ready"` pill |
| 23 | `forgot_password_dark` | `/forgot-password` (Dark mode) | `ForgotPasswordPage.jsx` | `AuthLayout` | Same as #22 | Same as #22 |
| 24 | `reset_password_light` | `/reset-password` (NEW route) | `ResetPasswordPage.jsx` | `AuthLayout` | `authAPI.resetPassword` (`POST /api/auth/reset-password`) | None |
| 25 | `reset_password_dark` | `/reset-password` (Dark mode) | `ResetPasswordPage.jsx` | `AuthLayout` | Same as #24 | Same as #24 |
| 26 | `profile_account_settings` | `/profile` (`/settings` redirects here) | `ProfilePage.jsx` + `CodingProfilesSection.jsx` | `AppLayout` | `userAPI.getProfile`, `updateProfile`, `getMyMemberships`, `acceptInvitation`, `authAPI.changePassword`, `logoutAll`, `linkOAuthProvider`, `unlinkOAuthProvider`, `codingPlatformAPI.*` | Unsupported Billing & Plans, Team Members, API Tokens, Audit Logs sidebar links, TOTP 2FA, IP binding, 90-day commit pulse |
| 27 | `exam_interface` | `/exams/:examId/take` | `ExamPlayerPage.jsx` | `FocusLayout` | `learningAPI.getExam`, `startExamAttempt`, `saveDraftAnswers`, `submitExamAttempt` | Fake proctoring/fullscreen verification, heartbeat/telemetry stream, offline encryption claims, embedded Go IDE inside exam |
| 28 | `exam_results` | `/exams/:examId/take` (Submitted view) | `ExamPlayerPage.jsx` | `FocusLayout` | `submitExamAttempt` evaluation DTO + `getAttemptResult` | Fake class cohort median / histogram, fake faculty endorsement quote, fake PDF transcript download |

### Additional Existing SpaceOne Routes Preserved Under Unified Design System
- Public Marketing: `/` (`HomePage.jsx` in `PublicLayout`)
- Auth / Status: `/oauth/callback`, `/auth/callback/:provider`, `/forbidden`, `/unauthorized`
- Learning & Coding: `/courses/:courseId` (`CourseDetailPage`), `/exams` (`ExamsListPage`), `/coding` (`ProblemsPage`), `/coding/progress` (`CodingProgressPage`), `/coding/problems/new` & `/:id/edit` (`ProblemBuilderPage`), `/assignments/:assignmentId` (`AssignmentDetailPage`), `/assignments/create` & `/courses/:id/assignments/create` (`AssignmentCreatePage`)
- Admin Center (`/admin/*`): `AdminUsersPage`, `AdminUserDetailPage`, `AdminInstitutionsPage`, `AdminInstitutionDetailPage`, `AdminMembershipsPage`, `AdminDocumentsPage`, `AdminRolesPage`, `AdminPermissionsPage`, `AdminLearningPage`, `AdminAssessmentsPage`, `AdminCodingPage`, `AdminCodingQuotaPage`, `AdminSecurityPage`, `AdminSessionsPage`, `AdminAuditLogsPage`, `AdminIntegrationsPage`, `AdminSettingsPage`
- Institution Portal (`/institution-admin/*`): `Overview`, `Members` (+ `Invitations`), `Documents`, `Custom Fields`, `Settings & Audit`
