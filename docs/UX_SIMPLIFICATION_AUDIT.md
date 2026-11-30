# SpaceOne — Complete UI/UX Simplification, Data Audit & Minimalist Design Assessment

**Status:** Phase 1 and Phase 2 implemented and verified  
**Branch:** `develop`  
**Scope:** Full frontend (39 page files, 21 admin views, layouts, CSS) and backend API contracts.

---

## 1. Complete Project UI/UX Assessment

SpaceOne is a multi-tenant MERN platform spanning Identity & Auth, Learning & Assessment, Coding Arena, Career Passport, Notifications, and Platform/Institution Governance. The backend RBAC, tenant isolation, OTP security, and API surface are mature; the primary UX friction stems from:

1. **Double Application Shell Chrome:** `AppLayout` wraps every route in `App.jsx`, nesting `AdminLayout` (creating two sidebars ~480px wide, two topbars, and two theme toggles) and crowding focus views (`CoursePlayerPage`, `ExamPlayerPage`) and auth screens.
2. **Fragmented Navigation:** Platform Admin has 19–20 sidebar items across 6 groups; `/institution-admin` duplicates 6 sidebar items with a 9-tab horizontal bar; 5 permanent sidebar links point to unbuilt "Coming Soon" stubs.
3. **Critical Functional UX Bugs:**
   - `CourseBuilderPage`: omits `institutionId` for institution courses (fails `400`), wipes `modules` on metadata save, has add-only lessons despite `PATCH /lessons/:id` existing, and mismatches `"Magic"` vs `"General"` category.
   - `AssignmentDetailPage`: truncates student answers to 50 characters in the table and omits submission content/file link in the Grade modal; `Cancel Assignment` and `Delete` fire without confirmation.
   - `CodingProgressPage` leaks Platform Admin Quota Ledger operations into a learner page while `AdminCodingQuotaPage` has broken DTO field bindings and lacks settlement controls.
   - Global search (`TopNavbar` `?q=`) is ignored by `CoursesPage` and `ProblemsPage`.
   - 9 paginated views omit pagination controls (`AdminDocumentsPage`, `AdminLearningPage`, `AdminAssessmentsPage`, `AdminCodingPage`, `AdminSecurityPage`, `AdminSessionsPage`, `CoursesPage`, `ProblemsPage`, `CodingProgressPage`).
   - `AdminDocumentsPage` and Institution Documents tab lack file preview links; Institution Documents tab lacks a `Reject` action.
   - `CoursesPage` and `DashboardPage` trigger N+1 `GET /courses/:id/progress/me` 404 waterfalls.
4. **RBAC UI Parity Leaks:**
   - Missing route guards on `/courses/create`, `/courses/:courseId/manage`, `/coding/problems/new`, `/coding/problems/:problemId/edit`, `/assignments/create`.
   - `PLATFORM_SUPPORT` sees 403-failing `Revoke`, `Verify`, `+ Course Builder`, `+ New Problem`, and the student assignment submission form.
   - `INSTITUTION_MODERATOR` has no sidebar entry to `/admin/documents`.
   - `INSTITUTION_ADMIN` sees a broken `/admin/users` link when visiting `/admin/roles`.
   - `INSTITUTION_TEACHER` sees 403-failing `Publish`/`Archive` buttons on `ProblemBuilderPage` and has no Drafts tab on `/coding`.
5. **Raw Technical Identifiers & Theme Contrast Gaps:**
   - Raw `tokenVersion`, refresh token family hash, Mongo ObjectIds, `Institution <last6>`, raw Express route strings, raw `userAgent` strings, camelCase `featureFlags` keys, and uppercase role enums surface directly in ordinary UI.
   - Hardcoded hex colors in `App.css` and JSX break Light Mode on `ProblemWorkspacePage` and Dark Mode on `ProblemsPage`, `CoursesPage`, `ExamsListPage`, `ExamPlayerPage`, and `CodingProgressPage`.

---

## 2. Phase 1 Specification — Critical Functionality & Security/UI Corrections

1. **CourseBuilder (`CourseBuilderPage.jsx`, `CoursesPage.jsx`):** Fix `institutionId` handling for institution courses, preserve `modules` during metadata update, implement Edit Lesson via existing `PATCH /api/v1/lessons/:lessonId`, fix `"Magic"` → `"General"` category & `file` label.
2. **AssignmentDetail (`AssignmentDetailPage.jsx`):** Display full student submission (name, timestamp, complete text, safe file link) inside the Grade modal; add confirmation dialogs for `Cancel Assignment` and `Delete`; hide student form for `PLATFORM_SUPPORT`; surface `notificationState.pendingRetry`.
3. **RBAC UI Leaks & Frontend Route Guards:** Gate builder routes cleanly; gate `Revoke`, `Verify`/`Reject`, `+ Course Builder`, `+ New Problem` via permissions; mark `/admin/users` `platformOnly: true`; hide `Publish`/`Archive` from `INSTITUTION_TEACHER` on `ProblemBuilderPage` and add author Drafts tab on `ProblemsPage`.
4. **Learner `CodingProgressPage.jsx`:** Remove Platform Admin Quota Ledger & `"execution quota health"` copy; color-code verdicts; surface `acceptanceRate` & `languageBreakdown`; add filters, pagination, and submission code inspection modal.
5. **`AdminCodingQuotaPage`:** Fix all DTO field bindings (`monthlyRuns`, `dailyRuns`, `status`, `reservedRuns`, `code`) and migrate settlement controls (`Bill All`, `Refund All`, `Run Recovery Sweep`) with confirmations.
6. **Confirmation Dialogs on Destructive Actions:** Add reusable confirmation dialog coverage for Assignment Cancel/Delete, Problem Archive, Code Reset, Session Revoke, Quota Settlement/Sweep, Maintenance Mode, and Admin Archive actions.
7. **Global Search Query Synchronization:** Sync `?q=` in `CoursesPage.jsx` (debounced) and `ProblemsPage.jsx`.
8. **Missing Pagination Controls:** Add shared `PaginationBar` across all 6 Admin tables (`AdminDocumentsPage`, `AdminLearningPage`, `AdminAssessmentsPage`, `AdminCodingPage`, `AdminSecurityPage`, `AdminSessionsPage`), `CoursesPage`, `ProblemsPage`, and `CodingProgressPage`.
9. **Document Preview & Rejection Workflows:** Add safe document preview/open links in `AdminDocumentsPage` and `AdminInstitutionDetailPage` Documents tab, and add `Reject` with reason modal to Institution Documents tab.
10. **Dashboard & Courses N+1 Waterfall Reduction:** Eliminate per-course `getMyProgress` N+1 request bursts safely (additive bulk progress enrichment in `courseService.listCourses` when authenticated, preserving backward compatibility).

---

## 3. Phase 2 Specification — Application Layout & Navigation Simplification

1. **Route Shell Separation:** Distinct shells for Public (`/`), Auth (`/login`, `/register`, `/verify-email`, `/oauth/callback`, `/unauthorized`, `/forbidden`), Focus Players (`/courses/:courseId/learn`, `/exams/:examId/take`), Main App (`AppLayout`), and Administration (`AdminLayout`).
2. **No Nested Admin Chrome:** Render `/admin/*` and `/institution-admin/*` outside `AppLayout`; remove duplicate sidebars, topbars, theme toggles, and user info; add clean `"← Back to SpaceOne"` link.
3. **Simplified Platform Admin Navigation (19–20 → 8 entries in 4 groups):**
   - **Overview:** `Dashboard` (`/admin`)
   - **People & Tenants:** `Users` (`/admin/users`), `Institutions` (`/admin/institutions` + sub-tabs `Directory | Memberships | Documents`), `Roles & Permissions` (`/admin/roles` + sub-tabs `Roles | Permissions | Role Matrix`)
   - **Academic Modules:** `Learning & Assessments` (`/admin/learning` + sub-tabs `Courses | Assessments`), `Coding Arena` (`/admin/coding` + sub-tabs `Problems | Execution Quota`)
   - **Governance & System:** `Security & Audit` (`/admin/security` + sub-tabs `Overview & Alerts | Sessions | Audit Logs`), `Settings & Integrations` (`/admin/settings` + sub-tabs `General | Feature Flags | Integrations`)
   - Preserve all existing deep-link URLs cleanly.
4. **Simplified Institution Portal (`/institution-admin/*` → 5 logical entries, no duplicate top tabs):**
   - `Overview` (incl. Academic Analytics), `Members` (incl. Invitations filter), `Documents` (incl. preview + Reject + collapsible Verification History), `Custom Fields`, `Settings & Audit`.
   - Add `Document Queue` sidebar entry for `INSTITUTION_MODERATOR`.
5. **Remove Coming Soon Links from Primary Navigation:** Remove `Hackathons` & `Community` from `Sidebar.jsx` and `Community`, `Hackathons`, `Career Passport` from `AdminLayout.jsx` without deleting routes or page files.
6. **Remove Duplicate Profile Shortcuts from `TopNavbar`:** Keep `Profile & Settings`, `Career Passport`, and `Log Out`.
7. **Humanize Technical Labels, Roles & Statuses:** Shared formatters (`formatRoleLabel`, `formatStatusLabel`, `formatAuditAction`, `formatFeatureFlagLabel`, `formatUserAgent`, `formatCompactDate`).
8. **Display Institution Names Instead of Raw IDs:** Resolve institution names in `AdminLayout` scope switcher and breadcrumbs.
9. **Remove Raw Technical Identifiers from Ordinary UI:** Hide `tokenVersion`, refresh token family hash, raw session `_id` suffix, raw Express routes (behind optional toggle), `Protection: System Protected` constant column, raw camelCase flags, duplicate runtime chip, and fake `Ln/Col` editor status bar.
10. **Theme Parity Polish:** Fix Light/Dark hardcoded hex contrast issues across Coding Arena & Learning so Light & Dark modes pass visual verification cleanly.

---

## 4. Implementation Completion Report

### 4.1 Implemented Items — Phase 1 (All 10/10 Completed)

1. **CourseBuilder (`CourseBuilderPage.jsx`, `CoursesPage.jsx`, `api.js`):**
   - Added Institution selector / auto-selection so `scope === 'institution'` always submits a valid `institutionId`.
   - Preserved existing `modules` and populated `institutionId` during metadata `PATCH` updates.
   - Added **Edit Lesson** modal wired to `learningAPI.updateLesson(lessonId, body)` (`PATCH /api/v1/lessons/:lessonId`).
   - Replaced `"Magic"` with `"General"` category and `"file"` with `"File / Document URL"`.
2. **AssignmentDetail (`AssignmentDetailPage.jsx`):**
   - Upgraded Grade modal into a **Review & Grade** modal displaying student name, email, submission timestamp, complete scrollable submission `content`, and safe clickable `fileUrl`.
   - Added accessible `ConfirmDialog` prompts for **Cancel Assignment** and **Delete Assignment**.
   - Hid the student submission form from `PLATFORM_SUPPORT` and surfaced a retry action when `notificationState.pendingRetry` is active.
3. **RBAC UI Leaks & Frontend Route Guards (`App.jsx`, `AdminModulesPages.jsx`, `AdminSecurityPages.jsx`, `AdminInstitutionDetailPage.jsx`, `ProblemBuilderPage.jsx`, `ProblemsPage.jsx`, `Sidebar.jsx`, `AdminLayout.jsx`):**
   - Added permission-based `ProtectedRoute` guards for `/courses/create`, `/courses/:courseId/manage`, `/assignments/create`, `/courses/:courseId/assignments/create`, `/coding/problems/new`, and `/coding/problems/:problemId/edit` without modifying backend authorization semantics.
   - Gated `+ Course Builder` (`LEARNING_CREATE_COURSE`), `+ New Problem` (`CODING_CREATE_PROBLEM`), session `Revoke` (`SECURITY_REVOKE_SESSIONS`), and institution document `Verify`/`Reject` (`INSTITUTIONS_MANAGE_DOCUMENTS`).
   - Marked `/admin/users` as `platformOnly: true`, hid `Publish`/`Archive` for `INSTITUTION_TEACHER` on `ProblemBuilderPage` (matching backend rules) with auto-save before Publish, added a **Drafts** tab for authors on `ProblemsPage`, and added a `Document Queue` sidebar link for `INSTITUTION_MODERATOR`.
4. **Learner `CodingProgressPage.jsx`:**
   - Removed the Platform Admin Quota Ledger panel and `"execution quota health"` copy.
   - Added color-coded `StatusBadge` verdicts, `acceptanceRate`, `languageBreakdown`, Verdict/Language filters, `PaginationBar`, and a `View Code` inspection modal (`codingAPI.getSubmission`).
5. **`AdminCodingQuotaPage` (`AdminModulesPages.jsx`):**
   - Fixed all backend DTO bindings (`quota.usage.monthlyRuns`, `quota.usage.dailyRuns`, `quota.month`, `quota.date`, `r.status`, `r.reservedRuns`, `r.type`, `r.uncertainMeta.reason`, `d.code`).
   - Migrated and confirmed **Bill All**, **Refund All**, and **Run Recovery Sweep** controls via `AdminConfirmModal`.
6. **Confirmation Dialogs on Destructive Actions (`ConfirmDialog.jsx`, `AdminUI.jsx`):**
   - Added reusable `ConfirmDialog` (`client/src/components/ui/ConfirmDialog.jsx`) and wired confirmations across Assignment Cancel/Delete, Problem Archive, Code Reset, Session Revoke (global + user detail), Quota Settlement/Sweep, Maintenance Mode enablement, Document Verify/Reject, Institution Approve, and Admin Archive actions.
7. **Global Search Query Synchronization (`CoursesPage.jsx`, `ProblemsPage.jsx`):**
   - Synced `?q=` with `useSearchParams()` and debounced query updates so `TopNavbar` search works across both Courses and Coding Problems.
8. **Missing Pagination Controls (`PaginationBar.jsx`):**
   - Added shared `PaginationBar` (`app` + `admin` variants) to all 9 previously unpaginated views: `AdminDocumentsPage`, `AdminLearningPage`, `AdminAssessmentsPage`, `AdminCodingPage`, `AdminSecurityPage`, `AdminSessionsPage`, `CoursesPage`, `ProblemsPage`, and `CodingProgressPage`.
9. **Document Preview & Rejection Workflows (`AdminDocumentsPage.jsx`, `AdminInstitutionDetailPage.jsx`):**
   - Added Document **Preview** modal + safe `Open ↗` external link (`fileReference`) in both views.
   - Added **Reject** with required rejection reason modal to the Institution Documents tab.
10. **Dashboard & Courses N+1 Waterfall Fix (`server/src/modules/learning/services/courseService.js`, `CoursesPage.jsx`, `DashboardPage.jsx`):**
    - Added additive bulk `Enrollment` + `LearningProgress` enrichment (`myProgress`) inside `courseService.listCourses` for authenticated users, eliminating per-course `GET /courses/:id/progress/me` N+1 404 request bursts while remaining 100% backward compatible.

---

### 4.2 Implemented Items — Phase 2 (All 10/10 Completed)

1. **Route Shell Separation (`ShellLayouts.jsx`, `AppLayout.jsx`, `App.jsx`):**
   - Separated routes into 6 distinct shells: `PublicLayout` (`/`), `AuthLayout` (`/login`, `/register`, `/verify-email`, `/oauth/callback`, `/unauthorized`, `/forbidden`), `FocusLayout` (`/courses/:courseId/learn`, `/exams/:examId/take`), `AppLayout` (main authenticated/learner experience), standalone `AdminLayout mode="platform"` (`/admin/*`), and standalone `AdminLayout mode="institution"` (`/institution-admin/*`).
2. **No Nested Admin Chrome (`App.jsx`, `AdminLayout.jsx`, `admin.css`):**
   - Rendered `/admin/*` and `/institution-admin/*` completely outside `AppLayout` (`min-height: 100vh; border: none; border-radius: 0;`), removing duplicate sidebars, topbars, theme toggles, and user info, and adding a sticky `"Back to SpaceOne"` sidebar footer link.
3. **Simplified Platform Admin Navigation (`AdminLayout.jsx`):**
   - Collapsed 19–20 sidebar items across 6 groups into **8 entries across 4 groups** (`Overview`, `People & Tenants`, `Academic Modules`, `Governance & System`) with dedicated SVG icons for collapsed mode.
   - Added a contextual horizontal hub sub-nav (`adm-hub-tabs`) so all consolidated sub-views (`Memberships`, `Documents`, `Permissions`, `Assessments`, `Execution Quota`, `Sessions`, `Audit Logs`, `Integrations`) remain one click away and every legacy deep-link URL remains valid.
4. **Simplified Institution Portal (`AdminLayout.jsx`, `AdminInstitutionDetailPage.jsx`, `App.jsx`):**
   - Consolidated sidebar to **5 logical entries**: `Overview` (with folded Academic Analytics KPIs), `Members` (with `All | Active | Invited` filter pills), `Documents` (with collapsible Verification History), `Custom Fields` (`/institution-admin/custom-fields`), and `Settings & Audit`.
   - Removed the duplicate 9-tab horizontal bar when `scopedPortal === true` and streamlined Platform Admin's institution detail view to the same 5 unified tabs.
5. **Removed Coming Soon Links from Primary Navigation (`Sidebar.jsx`, `AdminLayout.jsx`):**
   - Removed `Hackathons` & `Community` from primary `Sidebar` and `Community`, `Hackathons`, `Career Passport` from `AdminLayout` without deleting routes or page components.
6. **Removed Duplicate Profile Shortcuts (`TopNavbar.jsx`):**
   - Simplified the topbar profile menu to `Profile & Settings`, `Career Passport`, and `Log Out`, and humanized the topbar role badge.
7. **Humanized Technical Labels, Roles & Statuses (`client/src/utils/formatters.js`):**
   - Added shared formatters (`formatRoleLabel`, `formatStatusLabel`, `formatAuditAction`, `formatFeatureFlagLabel`, `formatDetailKey`, `formatUserAgent`, `isObjectIdLike`) and applied them across `TopNavbar`, `AdminLayout`, `AdminOverviewPage`, `AdminUsersPage`, `AdminUserDetailPage`, `AdminInstitutionsPage`, `AdminInstitutionDetailPage`, `AdminMembershipsPage`, `AdminDocumentsPage`, `AdminRolesPage`, `AdminPermissionsPage`, `AdminSecurityPages`, `AdminAuditLogsPage`, `AdminConfigPages`, `ProfilePage`, `CareerPassportPage`, and `ForbiddenPage`.
8. **Institution Names Instead of Raw IDs (`AdminLayout.jsx`):**
   - Resolved real institution names via `userAPI.getMyMemberships()` in the Institution Scope switcher and replaced 24-char ObjectId breadcrumb segments with `"Details"`.
9. **Removed Raw Technical Identifiers from Ordinary UI:**
   - Removed raw `tokenVersion`, refresh token family hash, raw session `_id` suffix, raw Mongo ObjectIds in user/institution/audit headers, constant `Protection: System Protected` column on Roles, raw camelCase feature flag keys, duplicate `.coding-runtime-chip`, and fake `Ln/Col` status bar on `ProblemWorkspacePage`; hid raw Express `Backend Operations` routes behind an optional `"Show API routes"` checkbox on `AdminPermissionsPage`.
10. **Theme Parity Polish (`designSystem.css`, `CoursesPage.jsx`, `ProblemWorkspacePage.jsx`, `ProblemsPage.jsx`):**
    - Added Light & Dark theme token overrides for Coding Arena panes, tables, tabs, and `.btn-danger`, and auto-uncollapsed the output console on Run/Submit.

---

### 4.3 Deferred Items (Planned for Future Phases)

- **Phase 3 / 4 Enhancements (Out of Scope for Phases 1–2):**
  - Forgot Password / Reset Password frontend UI pages.
  - Course Reviews read (`GET`) listing endpoint & UI panel.
  - Tabbed `ProfilePage` layout restructure and removal of unused legacy components (`Navbar.jsx`, `AdminDashboardPage.jsx`).
  - Splitting the production JS bundle via `React.lazy` code-splitting (Vite emits a non-blocking chunk-size advisory >500 kB).

---

### 4.4 Files Changed in Phase 1 & Phase 2

**New Files:**
- `client/src/components/ui/ConfirmDialog.jsx`
- `client/src/components/ui/PaginationBar.jsx`
- `client/src/layouts/ShellLayouts.jsx`
- `client/src/utils/formatters.js`
- `client/tests/uxPhase1Phase2.test.mjs`

**Modified Frontend Files:**
- `client/src/App.jsx`
- `client/src/components/Sidebar.jsx`
- `client/src/components/TopNavbar.jsx`
- `client/src/layouts/AdminLayout.jsx`
- `client/src/layouts/AppLayout.jsx`
- `client/src/pages/CareerPassportPage.jsx`
- `client/src/pages/DashboardPage.jsx`
- `client/src/pages/ForbiddenPage.jsx`
- `client/src/pages/ProfilePage.jsx`
- `client/src/pages/admin/AdminAuditLogsPage.jsx`
- `client/src/pages/admin/AdminConfigPages.jsx`
- `client/src/pages/admin/AdminDocumentsPage.jsx`
- `client/src/pages/admin/AdminInstitutionDetailPage.jsx`
- `client/src/pages/admin/AdminInstitutionsPage.jsx`
- `client/src/pages/admin/AdminMembershipsPage.jsx`
- `client/src/pages/admin/AdminModulesPages.jsx`
- `client/src/pages/admin/AdminOverviewPage.jsx`
- `client/src/pages/admin/AdminPermissionsPage.jsx`
- `client/src/pages/admin/AdminRolesPage.jsx`
- `client/src/pages/admin/AdminSecurityPages.jsx`
- `client/src/pages/admin/AdminUserDetailPage.jsx`
- `client/src/pages/admin/AdminUsersPage.jsx`
- `client/src/pages/coding/CodingProgressPage.jsx`
- `client/src/pages/coding/ProblemBuilderPage.jsx`
- `client/src/pages/coding/ProblemWorkspacePage.jsx`
- `client/src/pages/coding/ProblemsPage.jsx`
- `client/src/pages/learning/AssignmentDetailPage.jsx`
- `client/src/pages/learning/CourseBuilderPage.jsx`
- `client/src/pages/learning/CoursesPage.jsx`
- `client/src/services/api.js`
- `client/src/styles/admin.css`
- `client/src/styles/designSystem.css`

**Modified Backend Files:**
- `server/src/modules/learning/services/courseService.js` (additive bulk `myProgress` enrichment in `listCourses` — zero breaking API/schema changes)

---

### 4.5 Tests Executed & Results

| Verification Check | Command / Scope | Result |
|---|---|---|
| Frontend Unit & Regression Tests | `node --test tests/codingPlatforms.test.mjs tests/uxPhase1Phase2.test.mjs` | **8/8 passed**, 0 failed (122 ms) |
| Frontend Linter | `npm run lint` (`oxlint` across 68 files) | **0 errors**, 11 pre-existing warnings (down from 14 baseline warnings) |
| Frontend Production Build | `npm run build` (`vite build`) | **Passed** (523 ms, 125 modules transformed) |
| Full Backend Integration Suite | `node --test --test-concurrency=2` across all 12 test files (`codingPlatforms`, `smtpOtp`, `assignmentsNotifications`, `learning`, `adminPlatform`, `adminAudit`, `rbac`, `identity`, `oauth`, `tenantService`, `coding`, `codingProblemBank`) | **110/110 passed**, 0 failed (112.4 s) |

*Note:* All automated unit, integration, lint, and production build checks passed. Live interactive browser visual QA across all roles/themes was not re-run in this pass; recommended as a quick manual smoke pass before committing.

---

### 4.6 Remaining Issues & Regressions

- **Regressions Discovered:** None. All prior uncommitted features (Material 3 redesign, white-canvas SMTP OTP templates, simplified free-text Coding Profiles in Profile & Career Passport, internal Coding Arena, hidden test-case isolation, and server-side RBAC/multi-tenancy) passed 100% of existing and new tests.
- **Known Non-Blocking Advisories:**
  - Running all 12 backend test files simultaneously without `--test-concurrency=2` can saturate free-tier MongoDB Atlas M0 connection limits; `--test-concurrency=2` runs all 110 tests cleanly.
  - 11 pre-existing `oxlint` warnings remain in untouched React hooks/context files (`react/only-export-components`, `react/set-state-in-effect`).
  - Vite advises chunking `dist/assets/index-*.js` (>500 kB) via route-level `React.lazy` in a future optimization pass.
