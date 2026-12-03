# SpaceOne — UI Implementation Plan

**Branch:** `develop`  
**Audit Baseline:** Verified across [`docs/ui-redesign/`](file:///D:/Sem%207/Capstone/SpaceOne/docs/ui-redesign/) (`58` leaf routes, `38` page files / `46` exported page components, `34` unique Mongoose models, `192` canonical API endpoints, `8` canonical RBAC roles, `28` Stitch reference exports — `27` active after retiring `career_passport_1`).

---

## 1. Repository Audit Findings Driving Implementation

1. **Token & CSS Fragmentation:** Four overlapping CSS layers (`index.css`, 5,416-line `App.css`, `designSystem.css`, `admin.css`) create hardcoded white `.page-title` headings in Light mode, white/lavender cards in Dark mode (`ExamsListPage`, `ExamPlayerPage`, `CourseDetailPage`, `CourseBuilderPage`), low-contrast `.adm-btn-primary` / `.btn-danger` buttons in Dark mode, and a missing `--color-surface-hover` / `--shadow-lg` token.
2. **Responsive Shell Defects (Verified Live at `390×844`):** `PublicLayout` header overflows horizontally (`Sign in` / `Get started` clipped offscreen); `AppLayout` sidebar breakpoint mismatch (`961–1024px`) leaves an empty left gutter and bleeds `20–28px` on mobile; `TopNavbar` search bar compresses to ~2 chars on mobile; `AdminLayout` stacks full-height sidebar above content at `<900px` and lacks notification bell access; `CoursePlayerPage` and `ProblemWorkspacePage` split panes fail to stack cleanly on compact viewports.
3. **Verified Functional & Schema-Binding Defects:**
   - `ExamPlayerPage.jsx`: uses `opt._id` instead of `opt.id` (`Question.js` has `{ _id: false }`), reads `currentQ.points` instead of `currentQ.marks`, hardcodes `"Multiple Choice"`, and omits submit confirmation / `beforeunload` exit warning.
   - `CourseDetailPage.jsx`: swallows `handleEnroll` and `handleReviewSubmit` errors once `course` is loaded.
   - `CoursePlayerPage.jsx`: `Promise.all` crashes non-enrolled instructors; `link`/`file` lessons lack clickable rendering; `window.alert` used on error.
   - `CodingProgressPage.jsx`: treats `languageBreakdown` array (`[{ language, submissions }]`) as an object dictionary and checks `'COMPILATION_ERROR'` instead of schema `'COMPILE_ERROR'`.
   - `ProtectedRoute.jsx`: checks `activeInstitutionId` (`scopes[0]`) on multi-institution entry routes, locking out users who are `STUDENT` in `scopes[0]` and `INSTITUTION_TEACHER`/`ADMIN` in `scopes[1]`.
   - `Sidebar.jsx` & `AdminModulesPages.jsx`: `INSTITUTION_TEACHER` sees `Document Queue` via role hierarchy rank (`30 >= 20`) despite lacking `institutions:manage_documents`; `PLATFORM_SUPPORT` sees `Quota Ledger →`, `Manage`, `Edit`, and `Settings & Integrations` links that 403.
   - `TopNavbar.jsx` & `ProfilePage.jsx`: show `"Learner"` badge for all institution-scoped roles because `canonicalPlatformRole` is `null`.
   - Backend telemetry/DTO mismatches: `adminInstitutionService` writes wrong fields to `DocumentVerificationHistory` and queries legacy `UserTenant` instead of `InstitutionMembership` for doc queue/review; `adminModuleService` reads non-existent `exam.questions`/`totalMarks`/`ExamAttempt.status: 'graded'`; `adminDashboardService` queries non-existent `ExecutionReservation.state` & `ProviderUsage.monthKey`/`monthlyUsed`/`dailyUsed`; `assignmentService` leaks `targetAudience.studentIds` and `pendingPayload` to student callers.
4. **Backend-Ready Features Missing UI Wiring:**
   - `POST /api/auth/forgot-password` & `POST /api/auth/reset-password` (no frontend pages or links).
   - `POST /api/auth/logout-all` (in `api.js`, no Profile UI).
   - `POST /api/institutions/:institutionId/memberships/accept` (no UI accept button for `INVITED` memberships).
   - `learningAPI.getManagedAssignments()` (teacher assignment queue not shown on Dashboard).

---

## 2. Six-Phase Implementation Sequence

| Phase | Scope & Deliverables | Validation Gate |
|---|---|---|
| **Phase 1 — Foundation** | `DESIGN.md`, planning docs, `lucide-react`, Google Fonts (`Inter` + `JetBrains Mono`), unified `tokens.css` & dark/light fixes, shared UI primitives (`StatCard`, `ModalShell`, `EmptyState`, `LoadingState`, `NotificationBell`, `ConfirmDialog`, `PaginationBar`, `StatusBadge`), redesigned non-nested shells (`PublicLayout`, `AuthLayout`, `FocusLayout`, `AppLayout`, `Sidebar`, `TopNavbar`, `AdminLayout`), multi-scope `ProtectedRoute` + `X-Institution-Id` propagation. | Frontend tests, `oxlint`, `vite build` |
| **Phase 2 — Auth, Email & Profile** | All 5 Stitch Auth screens (`LoginPage`, `RegisterPage`, `VerifyEmailPage`, `ForgotPasswordPage`, `ResetPasswordPage`) + `OAuthCallbackPage`/`ForbiddenPage`/`UnauthorizedPage`; `baseEmailLayout.js` accent sync; tabbed `ProfilePage` (Profile + Accept Invitation, Coding Profiles, Account Preferences, Security + Logout All). | Frontend tests, `oxlint`, `vite build`, backend `identity`, `oauth`, `smtpOtp`, `codingPlatforms` tests |
| **Phase 3 — Dashboards & Telemetry** | Backend fixes (`adminDashboardService`, `adminModuleService`, `adminInstitutionService`, `assignmentService` projection); role-adaptive `DashboardPage` (Student & Teacher Stitch layouts + portal links), Stitch `AdminInstitutionDetailPage` Overview, Stitch `AdminOverviewPage`. | Frontend tests, `oxlint`, `vite build`, backend `adminPlatform`, `adminAudit`, `rbac`, `assignmentsNotifications` tests |
| **Phase 4 — Core Product Modules** | Stitch `ProblemWorkspacePage` (`coding_arena_workspace`/`dark` + Light editor theme + Sample output + clickable history), `ProblemsPage`, `CodingProgressPage` (fixing `languageBreakdown` & `COMPILE_ERROR`), `ProblemBuilderPage`; `CareerPassportPage` (`career_passport_2`/`dark` with honest real data); `CoursesPage` (`course_discovery`), `CourseDetailPage` (fixing errors), `CourseBuilderPage` (`learning_module_course_studio`), `CoursePlayerPage` (`course_player_dark`/light + mobile stack + preview mode); `ExamsListPage` & `ExamPlayerPage` (`exam_interface` & `exam_results` fixing `opt.id`, `marks`, types, confirm, dark mode). | Frontend tests, `oxlint`, `vite build`, backend `learning`, `coding`, `codingProblemBank`, `codingQuota` tests |
| **Phase 5 — Remaining Screens** | Stitch polish across `HomePage`, `AssignmentCreatePage`, `AssignmentDetailPage`, and all Admin/Institution pages (`AdminUserDetailPage` 4-tab layout, `AdminUsersPage`/`AdminInstitutionsPage`/`AdminMembershipsPage`/`AdminAuditLogsPage` `<PaginationBar>`, `AdminModulesPages` RBAC link gating, `AdminPermissionsPage` sticky Role Matrix, `AdminSecurityPages`, `AdminConfigPages`, `AdminUI` `requireAck={danger}`). | Frontend tests, `oxlint`, `vite build`, full backend test pass |
| **Phase 6 — Cleanup & Regression** | Safe dead-code cleanup (`Navbar.jsx`, `AdminDashboardPage.jsx`, legacy `App.css` overrides, clean route redirects), new unit/regression tests, full 13-suite backend run (`--test-concurrency=2`), live headless browser check across desktop (`1440px`) + mobile (`390px`) Light & Dark modes, and final deliverable report. | Full backend + frontend + lint + build + browser smoke check |
