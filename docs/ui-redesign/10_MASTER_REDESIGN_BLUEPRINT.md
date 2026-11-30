# 10 — SpaceOne Master Redesign Blueprint

**Status:** Ready for Approval (**STOPPED — No redesign code has been modified**)  
**Repository:** `D:\Sem 7\Capstone\SpaceOne` (`develop` branch)  
**Basis:** Complete static, schema, RBAC, route, component, removal-safety, and live desktop/mobile (`http://localhost:5174/`) audits documented in [`01`](file:///D:/Sem%207/Capstone/SpaceOne/docs/ui-redesign/01_PROJECT_ARCHITECTURE.md)–[`09`](file:///D:/Sem%207/Capstone/SpaceOne/docs/ui-redesign/09_REDIRECT_AND_REMOVAL_SAFETY.md).

---

## 1. Complete Inventory Summary & Redesign Scope

| Dimension | Audited Baseline | Redesign Target |
|---|---|---|
| **Routes** | **58** leaf routes (`App.jsx`) | Retain bookmark compatibility via clean `<Navigate>` redirects while consolidating aliases |
| **Pages** | **38** `.jsx` files / **46** exported page components (`45` mounted + `1` orphan `AdminDashboardPage.jsx`) | Redesign **45** active page components in priority waves; safely retire **1** orphan + **5** placeholder stubs later |
| **Modules** | **11** modules (`9` live/partial + Community/Hackathons stubs + AI unimplemented) | Complete P0/P1 functional & UX fixes across the **9** active modules |
| **User Roles** | **8** canonical roles (`65` permissions) | Enforce exact UI-to-API parity across all 8 roles & multi-institution scopes |
| **Database & API** | **34** unique Mongoose models, **192** unique canonical endpoints | Preserve API contracts & DB schemas; fix broken DTO bindings cleanly |
| **UI Components** | **23** reusable components (`18` shared + `5` layouts; `2` unused) + **5–6** inline-duplicated patterns | Consolidate onto one unified component & token system under `components/ui/` |

### 1.1 Complete List of Pages to Redesign (By Shell & Priority)

| Wave | Priority | Pages / Components |
|---|---|---|
| **Wave 1: Core Shells & Navigation** | P0 | `PublicLayout`, `AuthLayout`, `FocusLayout` (`ShellLayouts.jsx`), `AppLayout.jsx`, `TopNavbar.jsx`, `Sidebar.jsx`, `AdminLayout.jsx` (6 shells, 23 routes affected globally) |
| **Wave 2: High-Risk Functional & Dark-Mode Pages** | P0 | `ExamPlayerPage`, `ExamsListPage`, `CourseDetailPage`, `CoursePlayerPage`, `CodingProgressPage`, `CourseBuilderPage`, `AdminInstitutionDetailPage`, `AdminOverviewPage`, `AdminDocumentsPage` |
| **Wave 3: Primary Learner Workspace** | P1 | `DashboardPage`, `CoursesPage`, `ProblemsPage`, `ProblemWorkspacePage`, `AssignmentDetailPage`, `ProfilePage` (`/settings`), `CareerPassportPage`, `HomePage` |
| **Wave 4: Auth & Authoring Workflows** | P1 | `LoginPage`, `RegisterPage`, `VerifyEmailPage`, `OAuthCallbackPage`, `AssignmentCreatePage`, `ProblemBuilderPage`, `ForbiddenPage`, `UnauthorizedPage`, plus new `ForgotPasswordPage` / `ResetPasswordPage` (backend ready) |
| **Wave 5: Admin Center Consolidation** | P2 | `AdminUsersPage`, `AdminUserDetailPage`, `AdminInstitutionsPage`, `AdminMembershipsPage`, `AdminRolesPage`, `AdminPermissionsPage`, `AdminLearningPage`, `AdminAssessmentsPage`, `AdminCodingPage`, `AdminCodingQuotaPage`, `AdminSecurityPage`, `AdminSessionsPage`, `AdminAuditLogsPage`, `AdminIntegrationsPage`, `AdminSettingsPage` |
| **Wave 6: Stubs & Orphan Cleanup** | P3 | `HackathonsPage`, `CommunityPage`, `AdminCommunityPage`, `AdminHackathonsPage`, `AdminCareerPage`, `AdminDashboardPage` (orphan), `Navbar.jsx` (orphan) |

---

## 2. Shared Design System Requirements

### 2.1 Single Token & Stylesheet Architecture
Eliminate the 4-layer CSS collision (`index.css` purple legacy + `App.css` 5,416-line legacy + `designSystem.css` `!important` overrides + `admin.css` `.adm-*` namespace) identified in `01` & `06`:
1. **Single Source of Truth (`styles/tokens.css`):**
   - Consolidate `--color-primary` (`#1A73E8` light / `#8AB4F8` dark), surface hierarchy (`--color-bg`, `--color-card`, `--color-surface-subtle`, `--color-surface-hover` [currently missing!]), borders, typography scale (`Inter`), radii, and shadows (`--shadow-lg` [currently missing!]).
   - Retire duplicate `:root` `--accent: #6338e8` tokens from `index.css` and map `--adm-accent` / `--adm-accent-soft` in `admin.css` directly to `var(--color-primary)` / `var(--color-primary-light)` without `!important`.
2. **Dark-Mode Contrast Compliance:**
   - Replace every hardcoded hex color across JSX (`ExamsListPage.jsx`, `ExamPlayerPage.jsx`, `TopNavbar.jsx`) and CSS (`App.css` `.page-title`, `.option-card`, `.builder-module-card`, `.enrolled-action-box`, `.prob-diff-badge`, `.dash-course-item:hover`) with semantic tokens.
   - Fix `.adm-btn-primary` and `.btn-danger` dark-mode ink contrast (`#0D1117` dark ink on `#8AB4F8` / `#F28B82` fills instead of `#FFFFFF`).
   - Add Light-mode editor/console theme option alongside `oneDark` in `ProblemWorkspacePage.jsx` so Light Mode users do not see a jarring dark half-screen.
3. **Unified Component Library (`client/src/components/ui/`):**
   - **Consolidate** into modular, theme-safe primitives used identically across Main App and Admin Center:
     - `SurfaceCard` / `Card` (replacing `.card`, `.dash-card-panel`, `.adm-card`, `.so-modal-card` variants)
     - `StatCard` (unifying `.dash-stat-card` and `AdminStatCard` with `compact` admin variant)
     - `DataTable` (wrapping `overflow-x: auto`, sticky headers, empty/skeleton states; replacing `.prob-modern-table`, `.coding-problems-table`, `.data-table`, `.adm-table`)
     - `FilterToolbar` & `SearchInput` (replacing `.prob-filter-bar-card` & `.adm-toolbar`)
     - `ModalShell` & `ConfirmDialog` (supporting Escape, backdrop click, optional `requireReason`, and optional `requireAck` only for `danger` actions — merging `ConfirmDialog` + `AdminConfirmModal` + 7 inline modals)
     - `PaginationBar` (already shared; replace the remaining 4 inline `.adm-pagination` blocks in `AdminUsersPage`, `AdminInstitutionsPage`, `AdminMembershipsPage`, `AdminAuditLogsPage`)
     - `AlertBanner` / `Toast` (unifying `.banner-*`, `.alert-*`, `.dash-alert-error`, `.coding-alert`, `AdminToast`)
     - `LoadingState` / `Skeleton` & `EmptyState` (retiring 6 ad-hoc spinner/text loaders and 5 empty classes)
     - `Tabs`, `StatusBadge` (merging `.adm-badge` & legacy `.badge`), `ProgressBar`, `Tooltip`, and shared inline SVG icons (replacing `🎬`, `📄`, `📝` emojis).

---

## 3. Recommended Layout & Shell Architecture

Keep the **6 separated route shells** introduced in Phase 2, and fix their responsive, breadcrumb, and notification gaps:

1. **`PublicLayout` (`/`)**:
   - Convert the fixed single-row `60px` `<header>` (`ShellLayouts.jsx`) into a responsive bar with a mobile menu drawer (`<= 768px`) so `"Courses"`, `"Coding Arena"`, `"Assessments"`, Theme toggle, `"Sign in"`, and `"Get started"` never overflow or clip at `390px`.
2. **`AuthLayout` (`/login`, `/register`, `/verify-email`, `/forgot-password`, `/reset-password`, `/oauth/callback`, `/forbidden`, `/unauthorized`)**:
   - Redirect already-authenticated users away from `/login` and `/register` to their role-appropriate home unless `?next=` or verification applies.
   - Remove redundant `Confirm password` from `RegisterPage` (keep `Show/Hide` toggle).
3. **`FocusLayout` (`/courses/:courseId/learn`, `/exams/:examId/take`)**:
   - Replace `.player-layout { height: calc(100vh - 72px); }` with full-viewport `min-height: calc(100vh - 1.5rem)`.
   - Stack `.player-sidebar` below `.player-content-area` (or slide-out syllabus drawer) below `960px` so mobile learners can read lessons without horizontal crushing.
4. **`AppLayout` (Learner, Teacher, Career Passport & General App)**:
   - Align the sidebar breakpoint across `App.css` and `designSystem.css` to a single `<= 1024px` rule (closing the `961px–1024px` blank margin bug) and set collapsed mobile sidebar `transform: translateX(-105%); visibility: hidden;` so zero `20–28px` edge bleed occurs at `390px`.
   - Fix `.app-topbar` mobile layout (`<= 640px`): collapse `.topbar-search-form` into an expandable search trigger or second compact row so `"Log In"` / `"Sign Up"` and icons never wrap or squeeze search to 2 chars.
   - Add an **Active Institution Switcher** in `TopNavbar` (when `institutionScopes.length > 1`) and propagate `X-Institution-Id` automatically in `api.js` (per `institutionContext.js` backend contract).
5. **`AdminLayout mode="platform"` (`/admin/*`) & `mode="institution"` (`/institution-admin/*`)**:
   - Convert `.adm-sidebar` at `<= 900px` from a full-height stacked block into a slide-over mobile drawer toggled from `.adm-topbar` (preventing nav from pushing content below the fold).
   - Mount a shared `<NotificationBell />` inside `.adm-topbar` so admins/moderators receive notifications without leaving `/admin`.
   - Fix breadcrumbs (`AdminLayout.jsx:528-539`): only link `/admin` and `/admin/institutions` when the user actually has permission for those parent routes (`PLATFORM_STAFF_ROLES`), avoiding 403 breadcrumb clicks for `INSTITUTION_ADMIN` / `INSTITUTION_MODERATOR`.

---

## 4. Navigation Structure & Naming Standardization

- **Unified Terminology:** Standardize on **Courses**, **Coding Arena**, **Assessments**, and **Profile & Settings** (retire `"Learn"`, `"Catalogue"`, `"Coding Gym"`).
- **Primary App Sidebar (`Sidebar.jsx`):**
  - Keep concise: `Dashboard`, `Courses`, `Coding Arena`, `Assessments`, `Career Passport` (hide or label clearly for non-learner staff? Keep accessible, but consider hiding `Career Passport` from `PLATFORM_SUPPORT`/`PLATFORM_ADMIN` primary nav unless they hold learner/student scope), `Profile & Settings` (match both `/profile` and `/settings` active states).
  - **Fix `Document Queue` RBAC leak:** Render `Document Queue` (`/admin/documents`) ONLY when `hasPermission(PERMISSIONS.INSTITUTIONS_MANAGE_DOCUMENTS)` (with `{ exact: false }` permission check rather than `RoleGuard` hierarchy rank, preventing `INSTITUTION_TEACHER` from seeing it!). Also avoid showing `Document Queue` alongside `Institution Portal` for `INSTITUTION_ADMIN` unless desired, since `/institution-admin/documents` already serves their tenant queue.
- **Platform Admin Sidebar:** Retain the **8-entry, 4-group** structure (`Dashboard`, `Users`, `Institutions`, `Roles & Permissions`, `Learning & Assessments`, `Coding Arena`, `Security & Audit`, `Settings & Integrations`) + contextual hub sub-tabs (`adm-hub-tabs`). Fix the `Settings & Integrations` link for `PLATFORM_SUPPORT` so it routes to `/admin/integrations` when the user holds `INTEGRATIONS_READ` without `PLATFORM_MANAGE_SETTINGS`!
- **Institution Portal Sidebar:** Retain the **5-entry** portal (`Overview`, `Members`, `Documents`, `Custom Fields`, `Settings & Audit`).

---

## 5. Role-Based UI Requirements (All 8 Roles)

1. **Role-Aware Landing Redirect (`LoginPage.jsx`, `OAuthCallbackPage.jsx`):**
   - Honor `?redirect=` / `location.state.from` first; otherwise default platform staff (`PLATFORM_SUPER_ADMIN`, `PLATFORM_ADMIN`, `PLATFORM_SUPPORT`) to `/admin`, institution admins without higher platform role to `/institution-admin` (or `/dashboard` with prominent portal card), and teachers/moderators/students/learners to `/dashboard`.
2. **Accurate Role Display Badges (`TopNavbar.jsx`, `ProfilePage.jsx`):**
   - Resolve `activeScope.role` when `canonicalPlatformRole === null` so `INSTITUTION_ADMIN`, `INSTITUTION_TEACHER`, `INSTITUTION_MODERATOR`, and `STUDENT` see their real active institutional role badge instead of `"Learner"`.
3. **Strict UI-to-Permission Gating (Zero 403 Dead Links):**
   - Fix `ProtectedRoute` evaluation for multi-institution authoring/portal entry routes (`/courses/create`, `/assignments/create`, `/coding/problems/new`, `/admin`, `/institution-admin`) so a user who is `STUDENT` in `scopes[0]` and `INSTITUTION_TEACHER`/`ADMIN` in `scopes[1]` checks across **any** valid scope rather than only `scopes[0]`.
   - Hide `Quota Ledger →`, `Edit` problem, and `Manage` course links in `AdminModulesPages.jsx` from `PLATFORM_SUPPORT`; hide `Enroll`, `Start Exam`, and `Run`/`Submit` (or show Read-Only badge) for `PLATFORM_SUPPORT` on `CourseDetailPage`, `ExamPlayerPage`, `ProblemWorkspacePage`; hide `Scope: My Institution` on `/courses` when `institutionScopes.length === 0`.
   - Guard `/admin/institutions/:institutionId` member fetch (`AdminInstitutionDetailPage`) for `PLATFORM_SUPPORT` cleanly (show info note if read-restricted rather than swallowed 403).
4. **Role-Adaptive `/dashboard`:**
   - Replace the synthetic `totalSolved / 20` doughnut with real problem totals and add role-specific quick panels: Teachers see pending assignment grading & authored courses; Institution/Platform Admins see quick portal & pending moderation counts; Learners keep courses, coding progress, and upcoming assignments.

---

## 6. Module-Wise Redesign Priorities & Critical Contract Fixes

| Priority | Module | Critical Bugs & Redesign Actions |
|---|---|---|
| **P0** | **Learning — Exams (`ExamsListPage`, `ExamPlayerPage`)** | Fix `opt._id` -> `opt.id` bug (`Question.js`); fix `currentQ.marks` (replacing `points \|\| 5`); support `TRUE_FALSE` & `SHORT_ANSWER` inputs dynamically; fix Dark Mode white cards/options; add `ConfirmDialog` + `beforeunload` exit guard + `"Back to Exams"` link; add Search + `PaginationBar` + Exam/Question Bank authoring UI for teachers/admins. |
| **P0** | **Learning — Courses & Assignments (`CourseDetailPage`, `CoursePlayerPage`, `AssignmentDetailPage`, `CourseBuilderPage`, `AssignmentCreatePage`)** | Surface enrollment/review error banners inside `CourseDetailPage`; fix `CoursePlayerPage` crash for non-enrolled instructors (Preview Mode), add `link`/`file` lesson renderers, replace `window.alert()`, stack player on mobile; strip `targetAudience.studentIds` & `notificationState.pendingPayload` from student `Assignment` DTOs; split `AssignmentCreatePage` with collapsible advanced options & searchable student picker; add GET Course Reviews endpoint/list; normalize `user._id \|\| user.id` checks. |
| **P0** | **Coding Arena (`CodingProgressPage`, `ProblemWorkspacePage`, `ProblemsPage`, `ProblemBuilderPage`)** | Fix `languageBreakdown` array vs `Object.entries` crash + `COMPILE_ERROR` enum in `CodingProgressPage`; add failed Sample `output`/`error` details & clickable history in `ProblemWorkspacePage` + fix `1025–1156px` split-pane overflow & `"Coding Arena"` back link; move `ProblemsPage` `Solved`/`Unsolved` filtering server-side (or fetch full status); turn `ProblemBuilderPage` into 3 clean steps exposing `memoryLimitMb` & `explanation` + `"Copy Samples to Tests"`. |
| **P1** | **Auth & Profile (`ProfilePage`, `RegisterPage`, `LoginPage`, Forgot/Reset Password)** | Wire `/forgot-password` & `/reset-password` pages (backend already implemented); add `"Sign out all devices"` (`authAPI.logoutAll`) & `"Accept Invitation"` button (`POST /institutions/:id/memberships/accept`); reorganize `ProfilePage` into 3 tabs (`General & Coding Profiles`, `Security & Connected Accounts`, `Institutions`); remove `Confirm password` on `RegisterPage`. |
| **P1** | **Platform Admin & Institution Portal (`AdminOverviewPage`, `AdminInstitutionDetailPage`, `AdminUserDetailPage`, `AdminDocumentsPage`, `AdminModulesPages`)** | Fix `adminInstitutionService` `DocumentVerificationHistory` schema mismatch (`decision`, `reason`, `reviewerId`, `reviewedAt`) & legacy `UserTenant`-only document review query so canonical `INSTITUTION_ADMIN`/`INSTITUTION_MODERATOR` can review docs; fix `adminModuleService` `Exam.sections`/`ExamEvaluation` queries and `adminDashboardService` `ProviderUsage`/`ExecutionReservation` queries; tab `AdminUserDetailPage` into 4 tabs; add search + `PaginationBar` to Institution Members; add Document Upload & Custom Fields UI. |
| **P2** | **Career Passport & Notifications (`CareerPassportPage`, `TopNavbar`, `AdminLayout`)** | Remove redundant `Coding profiles` & `Institutions` KPI cards; replace half-page `"Coming soon"` placeholder with compact note (or public `/passport/:userId` opt-in view); add `/notifications` center & `AdminLayout` bell; pause 60s polling on `document.hidden`. |
| **P3** | **Community, Hackathons & Cleanup** | Keep `/community` & `/hackathons` hidden from primary nav (or behind `PlatformSetting.featureFlags` once enforced); wire `PlatformSetting` runtime checks or clearly mark unimplemented toggles. |

---

## 7. Data Presentation & Progressive Disclosure Strategy

1. **Humanize Every Value:** Always render `formatRoleLabel`, `formatStatusLabel`, `formatAuditAction`, `formatFeatureFlagLabel`, `formatUserAgent` — never raw enums, snake_case actions, or raw UA strings.
2. **Eliminate Technical Noise from Primary Views:**
   - Replace truncated reservation hashes (`resId.slice(0, 12)`) and slugs (`<code>`) in primary admin columns with human titles and expandable `"Technical details"` or copyable tooltips.
   - Replace raw `JSON.stringify(metadata)` in `AdminAuditLogsPage` with formatted key-value rows (keeping Raw JSON inside a collapsed `<details>` block).
   - Remove redundant `"Active"` badge on healthy `ProfilePage` headers and redundant `"I confirm..."` checkbox on non-destructive `AdminConfirmModal` prompts (`requireAck={danger}`).
3. **Strict Sensitive & Internal Data Exclusion (`04` Section 5):**
   - Never expose `passwordHash`, `otpHash`, `tokenHash`, `refreshTokenHash`, hidden `testCases`, `referenceSolutions`, `Question.correctAnswer` (during active attempts), or admin/SMTP secrets.
   - **Action item on backend DTO shaping:** Strip `targetAudience.studentIds` and `notificationState.pendingPayload` from `assignmentService.getAssignmentById` & `listMyAssignments` responses for students.

---

## 8. Responsive & Accessibility Requirements

- **Breakpoints:** Standardize across `tokens.css` & components:
  - `<= 640px` (Mobile — `390px` baseline): single-column cards (`grid-template-columns: 1fr` replacing all inline `repeat(2/3, 1fr)` & `minmax(320px, 1fr)`), hamburger/drawer navigation across **all** shells (`PublicLayout`, `AppLayout`, `AdminLayout`), `overflow-x: auto` wrapper on every table & horizontal tab bar, no zero-width search bars or clipped tab labels (`"Submission Verdict"`, `"Reviews & Ratings"`).
  - `641px – 1024px` (Tablet / Compact Laptop): unified `1024px` sidebar collapse threshold across `App.css` & `designSystem.css`; stack `CoursePlayerPage` sidebar and `ProblemWorkspacePage` split pane below `1160px` (or adjust `minmax(300px, 42%) minmax(380px, 58%)`) so no horizontal clipping occurs at `1025–1156px`.
  - `>= 1280px` (Desktop — `1440px` baseline): generous breathing room with `max-width` container caps (`1280px` main / `1440px` admin).
- **Accessibility (WCAG 2.1 AA):**
  - Contrast >= `4.5:1` for normal text & buttons in both Light and Dark modes (especially `.adm-btn-primary`, `.btn-danger`, mobile drawer active icons, `.prob-diff-badge`).
  - Proper focus-visible rings (`2px solid var(--color-primary)`), `aria-label` on all icon buttons, `role="dialog"` + `aria-modal="true"` + `Escape` dismissal + focus return on every modal, and `aria-current="page"` / `aria-selected` on active nav & tabs.

---

## 9. Dependencies, Removal Safety & Implementation Risks

Per [`09_REDIRECT_AND_REMOVAL_SAFETY.md`](file:///D:/Sem%207/Capstone/SpaceOne/docs/ui-redesign/09_REDIRECT_AND_REMOVAL_SAFETY.md):
- **Do NOT delete without migration:**
  - Server `/api/*` mirror mounts (`app.js:109-124`) — `client/src/services/api.js` and backend tests still call `/api/auth/*` and `/api/users/*`. Migrate `api.js` to `/api/v1/*` first or keep `/api/*` long-term.
  - Legacy `adminRoutes.js` aliases (`PATCH /users/:userId/role`, etc.) — actively tested in `adminAudit.test.js`.
  - `Tenant` / `UserTenant` (`mydv`) bridge — actively used in `adminInstitutionService`, `tenantAuthorization`, and tests; unify `DocumentVerificationHistory` + document review queries carefully with backend test coverage.
- **Safe Redirect Rules Before Pruning Aliases/Stubs:**
  - `/settings` -> `<Navigate to="/profile" replace />`
  - `/institution-admin/analytics` -> `<Navigate to="/institution-admin" replace />`
  - `/institution-admin/invitations` -> `<Navigate to="/institution-admin/members?status=INVITED" replace />` (once `AdminInstitutionDetailPage` reads `?status=`)
  - `/auth/callback/:provider` -> Preserve `:provider` and query parameters (`?code=&state=`) if redirecting to `/oauth/callback`.
  - `/hackathons`, `/community`, `/admin/community`, `/admin/hackathons`, `/admin/career` -> Redirect cleanly to `/dashboard` or `/admin` if deactivated before those modules ship.
- **Safe-Remove-Later Dead Code (Phase D):** `client/src/components/Navbar.jsx`, `client/src/pages/AdminDashboardPage.jsx`, `client/src/components/PermissionGuard.jsx` (if standardizing on `usePermission()`), legacy dead `App.css` selectors, unused template assets (`hero.png`, `react.svg`, `vite.svg`), and 5 legacy `adminAPI.*` wrappers in `api.js` used only by `AdminDashboardPage.jsx`.

---

## 10. Recommended Implementation Phases

1. **Phase A — P0 Functional, Schema & RBAC Contract Fixes (Zero Visual Disruption):**
   - Fix `ExamPlayerPage` (`opt.id`, `marks`, question types, Dark Mode inline colors, exit confirm), `CourseDetailPage` error banner, `CoursePlayerPage` preview/link renderers/`alert()` removal, `CodingProgressPage` `languageBreakdown` & `COMPILE_ERROR`, `ProtectedRoute` multi-scope check, `Sidebar`/`AdminModulesPages` RBAC leaks, backend DTO fixes (`adminInstitutionService` `DocumentVerificationHistory` + `InstitutionMembership` doc queue, `adminModuleService` `ExamEvaluation`/`sections`, `adminDashboardService` `ProviderUsage`/`ExecutionReservation`, `assignmentService` student projection).
2. **Phase B — Design System, Theme Tokens & Mobile Shell Unification:**
   - Unify `tokens.css`, fix missing `--color-surface-hover` / `--shadow-lg`, fix `.adm-btn-primary` / `.btn-danger` / `.page-title` / Learning dark-mode CSS, unify `1024px` breakpoint + mobile drawer on `PublicLayout` / `AppLayout` / `AdminLayout`, build shared `components/ui/` primitives (`Card`, `StatCard`, `DataTable`, `ModalShell`, `AlertBanner`, `Skeleton`, `EmptyState`, `Tabs`).
3. **Phase C — Core Module UX Simplification & Missing High-Value UIs:**
   - Wire Forgot/Reset Password pages, `ProfilePage` 3-tab restructure + `"Accept Invitation"` + `"Sign out all devices"`, role-adaptive `DashboardPage`, `CourseDetailPage` GET reviews, `ProblemWorkspacePage` Sample output & click-to-load submissions, `ProblemBuilderPage` & `AssignmentCreatePage` progressive forms, `AdminUserDetailPage` tabs, Institution Members pagination/search, and Exam/Question Bank authoring UI.
4. **Phase D — Dead Code Retirement, Bundle Optimization & Full QA:**
   - Remove `Navbar.jsx`, `AdminDashboardPage.jsx`, unused `App.css` dead blocks, replace remaining 4 inline `.adm-pagination` blocks, add route-level `React.lazy` code-splitting, and convert route aliases to clean redirects.

---

## 11. Testing & Regression Verification Checklist

- [ ] **Automated Backend Suites:** All server `node --test --test-concurrency=2` suites (`identity`, `oauth`, `smtpOtp`, `rbac`, `adminAudit`, `adminPlatform`, `learning`, `assignmentsNotifications`, `coding`, `codingProblemBank`, `codingQuota`, `tenantService`, `codingPlatforms`) pass 100%, plus new assertions for `DocumentVerificationHistory`, `Exam` evaluation counts, `ProviderUsage` dashboard snapshot, and `Assignment` student privacy projection.
- [ ] **Automated Frontend Suites & Build:** `codingPlatforms.test.mjs`, `uxPhase1Phase2.test.mjs` (plus new `ExamPlayer` / `CodingProgress` / `ProtectedRoute` multi-scope tests), `npm run lint` (`0` errors, reducing remaining warnings), `npm run build` (`vite build` clean).
- [ ] **Role & Security QA:** Verify every nav link, breadcrumb, action button, and direct URL for all **8 roles** + multi-institution users (`STUDENT` in inst A + `INSTITUTION_ADMIN`/`TEACHER` in inst B). Confirm zero false 403 links and zero leaked hidden tests or internal fields.
- [ ] **Visual, Theme & Responsive QA (Live Browser):** Capture Desktop (`1440×900`), Tablet (`1024×768`), and Mobile (`390×844`) screenshots across **both Light and Dark modes** for every checklist group in `08_RESPONSIVE_AND_SCREENSHOT_AUDIT.md` Section 4 with `0` console errors and `0` horizontal overflow.
