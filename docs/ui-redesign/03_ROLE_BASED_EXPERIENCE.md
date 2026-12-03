# SpaceOne — Role-Based Experience & Permission Matrix Audit

**Repository:** `D:\Sem 7\Capstone\SpaceOne` (branch: `develop`)  
**Sources Audited:**
- **Backend RBAC:** `server/src/modules/rbac/roles.js`, `server/src/modules/rbac/permissions.js`, `server/src/modules/rbac/rbacService.js`, `server/src/middleware/rbacMiddleware.js`, `server/src/middleware/roleMiddleware.js`, `server/src/modules/rbac/routes/adminRoutes.js`
- **Frontend RBAC:** `client/src/constants/rbac.js`, `client/src/hooks/useRole.js`, `client/src/hooks/usePermission.js`, `client/src/components/ProtectedRoute.jsx`, `client/src/components/RoleGuard.jsx`, `client/src/components/PermissionGuard.jsx`
- **Navigation & Core Surfaces:** `client/src/App.jsx`, `client/src/pages/LoginPage.jsx`, `client/src/components/Sidebar.jsx`, `client/src/components/TopNavbar.jsx`, `client/src/layouts/AdminLayout.jsx`, `client/src/pages/DashboardPage.jsx`, `client/src/pages/ProfilePage.jsx`

---

## 1. Canonical RBAC Architecture Verification

### 1.1 Identity & Scope Model (`roles.js` & `rbacService.js`)
SpaceOne uses a **two-layer authorization model**:
1. **Global Platform Identity (`User.platformRole`)**:
   - Privileged platform roles (`PLATFORM_ROLE_HIERARCHY`): `PLATFORM_SUPPORT` (10) < `PLATFORM_ADMIN` (20) < `PLATFORM_SUPER_ADMIN` (30).
   - Non-privileged baseline account type: `INDIVIDUAL_USER` (legacy `'USER'` normalizes to `'INDIVIDUAL_USER'`, rank 0; `canonicalPlatformRole` is `null`).
2. **Institution-Scoped Role (`InstitutionMembership.role` / legacy `UserTenant.role`)**:
   - Scoped hierarchy (`INSTITUTION_ROLE_HIERARCHY`): `STUDENT` (10) < `INSTITUTION_MODERATOR` (20) < `INSTITUTION_TEACHER` (30) < `INSTITUTION_ADMIN` (40).
   - Legacy aliases: `'TEACHER'` -> `INSTITUTION_TEACHER`; `UserTenant` `'student'` -> `STUDENT`, `'faculty'` -> `INSTITUTION_TEACHER`, `'tpo'` -> `INSTITUTION_MODERATOR`, `'tenantAdmin'` -> `INSTITUTION_ADMIN`.

### 1.2 Role-Permission Registry Summary (`permissions.js`)
Total registered permissions: **65** across 12 modules (`users`, `institutions`, `learning`, `assignments`, `assessments`, `coding`, `hackathons`, `community`, `career`, `security`, `integrations`, `platform`).

| Canonical Role | Type / Scope | Hierarchy Rank | Permission Count | Inherits / Wildcard | Key Exclusions |
| --- | --- | ---: | ---: | --- | --- |
| `PLATFORM_SUPER_ADMIN` | Platform | 30 | **65** (all) | Wildcard (`isSuperAdminWildcard: true`) | None (subject only to account `ACTIVE` status & self-action guards) |
| `PLATFORM_ADMIN` | Platform | 20 | **61** | Inherits `PLATFORM_SUPPORT` | Lacks `integrations:manage`, `platform:manage_integrations`, `platform:manage_feature_flags`, `platform:manage_admins` (and backend restricts `users:delete`, `institutions:delete`, `learning:delete_course`, `assessments:delete`, `coding:update_problem` DELETE, `PATCH /settings` to `PLATFORM_SUPER_ADMIN`) |
| `PLATFORM_SUPPORT` | Platform | 10 | **15** | None | Read-only across users, sessions, institutions, courses/drafts, assignments, exams, coding, security, integrations, metrics, audit logs + `community:moderate`; no `learning:enroll`, `assessments:attempt`, `coding:submit`, or any write/admin mutations |
| `INSTITUTION_ADMIN` | Institution | 40 | **41** | Inherits `INSTITUTION_TEACHER` + `INSTITUTION_MODERATOR` | Scoped to active institution; cannot approve/suspend/create/delete institutions, cannot manage platform users/roles/settings/quotas |
| `INSTITUTION_TEACHER` | Institution | 30 | **32** | Inherits `STUDENT` | Cannot manage institution members, documents, custom fields, or `career:*` |
| `INSTITUTION_MODERATOR` | Institution | 22 | **22** | Inherits `STUDENT` | Cannot create/update/delete courses, exams, question banks, or coding problems; can manage documents, assignments, and community moderation |
| `STUDENT` | Institution | 10 | **12** | None | Learner permissions + `institutions:read`; no authoring, grading, or admin permissions |
| `INDIVIDUAL_USER` | Account Type (Global) | 0 | **11** | None | Same learner permissions as `STUDENT` minus `institutions:read` |

### 1.3 Frontend vs. Backend RBAC Alignment Check
- **`client/src/constants/rbac.js` vs `server/src/modules/rbac/roles.js` & `permissions.js`**:
  - All 65 `PERMISSIONS` keys, `PLATFORM_ROLES`, `INSTITUTION_ROLES`, `ACCOUNT_TYPES`, hierarchy ranks, and normalization maps match 1:1.
  - **Key behavioral subtlety in `evaluateHasInstitutionRole` (Client) and `satisfiesInstitutionRole` (Backend)**: Both compare `INSTITUTION_ROLE_HIERARCHY` via `rank >= reqRank` unless `{ exact: true }` is passed!
    - Consequence: `INSTITUTION_TEACHER` (rank **30**) satisfies `hasRole(['INSTITUTION_MODERATOR'])` (rank **20**) even though `INSTITUTION_TEACHER` does **NOT** inherit `INSTITUTION_MODERATOR`'s permissions (`institutions:manage_documents`, `community:moderate`).
- **`useRole.js`**:
  - `isPlatformAdmin` returns `true` for both `PLATFORM_ADMIN` and `PLATFORM_SUPER_ADMIN`.
  - `isInstitutionAdmin(instId)` returns `true` for `isPlatformAdmin` OR an institution member with `INSTITUTION_ADMIN`.
  - `isInstructorOrAdmin(instId)` returns `true` for `isPlatformAdmin` OR `INSTITUTION_TEACHER` / `INSTITUTION_ADMIN` (rank >= 30).
- **`LoginPage.jsx`, `TopNavbar.jsx`, `Sidebar.jsx`, `AdminLayout.jsx`, `DashboardPage.jsx`, `ProfilePage.jsx`**:
  - `LoginPage.jsx` line 29 **hardcodes `navigate('/dashboard')`** for all 8 roles after login (does not route `PLATFORM_SUPER_ADMIN` / `PLATFORM_ADMIN` / `PLATFORM_SUPPORT` to `/admin` or `INSTITUTION_ADMIN` to `/institution-admin`).
  - `TopNavbar.jsx` shows the exact same layout for all 8 roles: mobile sidebar toggle, global search (courses/coding only), theme toggle, notification bell, and avatar dropdown (`Profile & Settings` -> `/profile`, `Career Passport` -> `/passport`, `Log Out`).
  - `ProfilePage.jsx` shows the exact same sections for all 8 roles (including `CodingProfilesSection` even for platform support/admins).

---

## 2. Role-by-Role Experience Breakdown (All 8 Roles)

### Role 1: `PLATFORM_SUPER_ADMIN`
- **1) Default landing page:** `/dashboard` (hardcoded in `LoginPage.jsx`; `OAuthCallbackPage` also navigates to `/dashboard`).
- **2) Sidebar & nav items visible:**
  - `AppLayout` (`Sidebar.jsx`): `Home` (`/dashboard`), `Learn` (`/courses`), `Coding` (`/coding`), `Assessments` (`/exams`), `Career Passport` (`/passport`), `Admin Center` (`/admin`), `Settings` (`/profile`). *(Note: `Institution Admin` link is hidden unless the Super Admin also holds an `INSTITUTION_ADMIN` membership.)*
  - `AdminLayout` (`mode="platform"`): All 4 groups & 8 entries (`Dashboard`, `Users`, `Institutions`, `Roles & Permissions`, `Learning & Assessments`, `Coding Arena`, `Security & Audit`, `Settings & Integrations`), plus all contextual Hub Tabs (`Institutions | Memberships | Documents`, `Roles | Permissions`, `Courses | Assessments`, `Problems | Execution Quota`, `Security Events | Sessions | Audit Logs`, `Platform Settings | Integrations`), plus `Back to SpaceOne` (`/dashboard`). *(If also holding an `INSTITUTION_ADMIN` scope, footer also shows `Institution Portal`.)*
- **3) Accessible pages:** All **57** mounted routes across `PublicLayout`, `AuthLayout`, `FocusLayout`, `AppLayout`, `/admin/*`, and `/institution-admin/*` (note: `/institution-admin/*` shows "No active institution scope selected" unless they also hold an active `INSTITUTION_ADMIN` membership).
- **4) Restricted pages:** None (except `AdminInstitutionDetailPage` in `scopedPortal` mode requires `activeInstitutionId` / `INSTITUTION_ADMIN` membership).
- **5) Available actions:**
  - Full platform CRUD & governance: create/edit/suspend/activate/delete users, promote/demote `PLATFORM_ADMIN` & `PLATFORM_SUPER_ADMIN` (cannot self-modify/self-suspend/self-delete), revoke any session, create/approve/suspend/activate/delete institutions, manage any institution's members/documents/settings, publish/archive/delete courses, exams, and coding problems, settle/sweep coding quota ledger, edit & save persisted Platform Settings & Feature Flags (including Maintenance Mode).
  - Full authoring & learner actions: create courses/modules/lessons/assignments/coding problems, enroll, submit assignments/exams/code.
- **6) Dashboard info (`/dashboard`):** Identical learner-centric `DashboardPage`: enrolled courses, arena problems solved, assessments available, pending assignments, progress doughnut, assignments grid, `+ Create assignment` button. Shows **no** platform KPIs or shortcut to `/admin`.
- **7) Profile info (`/profile`):** Account summary with `Super Admin` badge, profile details, password change, `CodingProfilesSection` (external coding links), OAuth links, institution memberships.
- **8) Role-specific UI elements:**
  - `Admin Center` link in `Sidebar.jsx`.
  - `Delete` buttons on `AdminUsersPage`, `AdminUserDetailPage`, `AdminInstitutionDetailPage`, `AdminLearningPage`, `AdminAssessmentsPage`, `AdminCodingPage`.
  - `PLATFORM_ADMIN` & `PLATFORM_SUPER_ADMIN` options in User Creation / Role Assignment dropdowns.
  - Editable form + `Save Platform Settings` button on `AdminSettingsPage` (`/admin/settings`).
  - `Global SpaceOne` scope option in `CourseBuilderPage` & `ProblemBuilderPage`.
- **9) Hidden/disabled features:** Self-role modification, self-suspension, and self-deletion are disabled in `AdminUserDetailPage`; `Institution Portal` link hidden in `Sidebar` and `AdminLayout` unless holding an `INSTITUTION_ADMIN` membership.

---

### Role 2: `PLATFORM_ADMIN`
- **1) Default landing page:** `/dashboard`.
- **2) Sidebar & nav items visible:**
  - `AppLayout` (`Sidebar.jsx`): `Home`, `Learn`, `Coding`, `Assessments`, `Career Passport`, `Admin Center` (`/admin`), `Settings` (`/profile`).
  - `AdminLayout` (`mode="platform"`): All 8 nav entries across 4 groups + all Hub Tabs (same as `PLATFORM_SUPER_ADMIN`, including `Platform Settings` because `PLATFORM_ADMIN` has `platform:manage_settings`).
- **3) Accessible pages:** All **57** mounted routes pass `ProtectedRoute` (same route access as `PLATFORM_SUPER_ADMIN`).
- **4) Restricted pages:** None by `ProtectedRoute`; however, on `/admin/settings`, `PATCH /api/v1/admin/settings` is restricted to `PLATFORM_SUPER_ADMIN` (UI enforces read-only).
- **5) Available actions:**
  - Create users (only `Learner` or `Support`), edit non-admin user profiles, assign `USER` / `PLATFORM_SUPPORT` roles, suspend/activate non-admin users, revoke non-admin sessions, assign/remove institution roles.
  - Create/approve/suspend/activate institutions, manage members/documents/settings across institutions.
  - Create/publish/archive courses, assignments, exams (backend), coding problems; moderate course/exam/problem statuses; manage coding quota ledger (`AdminCodingQuotaPage`).
- **6) Dashboard info (`/dashboard`):** Identical learner-centric `DashboardPage` with `+ Create assignment`; no platform metrics or `/admin` shortcut.
- **7) Profile info (`/profile`):** Account summary with `Platform Admin` badge, profile/password, `CodingProfilesSection`, OAuth, memberships.
- **8) Role-specific UI elements:**
  - `Admin Center` in `Sidebar.jsx`.
  - `Quota Ledger ->` (`/admin/coding/quota`) and `Platform Settings` (`/admin/settings`) with `Read-Only (Super Admin Required to Edit)` warning badge and disabled inputs.
  - `Global SpaceOne` scope in `CourseBuilderPage` & `ProblemBuilderPage`.
- **9) Hidden/disabled features:**
  - All `Delete` buttons (users, institutions, courses, exams, coding problems) are hidden (`isPlatformSuperAdmin` guard).
  - Creating or modifying `PLATFORM_ADMIN` / `PLATFORM_SUPER_ADMIN` accounts (options hidden in role selects; controls disabled on protected admin detail pages).
  - Editing Platform Settings & Feature Flags (all inputs disabled, Save button hidden).

---

### Role 3: `PLATFORM_SUPPORT`
- **1) Default landing page:** `/dashboard`.
- **2) Sidebar & nav items visible:**
  - `AppLayout` (`Sidebar.jsx`): `Home`, `Learn`, `Coding`, `Assessments`, `Career Passport`, `Admin Center` (`/admin`), `Settings` (`/profile`).
  - `AdminLayout` (`mode="platform"`): `Dashboard` (`/admin`), `Users` (`/admin/users`), `Institutions` (`/admin/institutions`), `Roles & Permissions` (`/admin/roles`), `Learning & Assessments` (`/admin/learning`), `Coding Arena` (`/admin/coding`), `Security & Audit` (`/admin/security`), `Settings & Integrations` (`/admin/settings`? **Wait**: `to` is `/admin/settings`!!).
    - **CRITICAL NAV BUG**: In `AdminLayout.jsx` line 207, the sidebar item `Settings & Integrations` has **`to: '/admin/settings'`** and `anyPermission: [PLATFORM_MANAGE_SETTINGS, INTEGRATIONS_READ]`. Because `PLATFORM_SUPPORT` has `INTEGRATIONS_READ`, they **see `Settings & Integrations` in the sidebar**, and clicking it navigates to **`/admin/settings`**, which is guarded by `requiredPlatformRoles={PLATFORM_ADMIN_ROLES}` -> **INSTANT 403 `/forbidden`**! (They can only reach `/admin/integrations` by direct URL!)
- **3) Accessible pages:**
  - Public & learner `AppLayout` + `FocusLayout` routes: `/`, `/courses`, `/courses/:id`, `/courses/:id/learn`, `/exams`, `/exams/:id/take`, `/coding`, `/coding/problems/:idOrSlug`, `/coding/progress`, `/hackathons`, `/community`, `/passport`, `/dashboard`, `/profile`, `/settings`, `/assignments/:id` (read-only).
  - `AdminLayout` routes (19): `/admin`, `/admin/users`, `/admin/users/:userId`, `/admin/institutions`, `/admin/institutions/:institutionId`, `/admin/memberships`, `/admin/documents`, `/admin/roles`, `/admin/permissions`, `/admin/learning`, `/admin/assessments`, `/admin/coding`, `/admin/community`, `/admin/hackathons`, `/admin/career`, `/admin/security`, `/admin/sessions`, `/admin/audit-logs`, `/admin/integrations`.
- **4) Restricted pages (403 `/forbidden`):**
  - Authoring routes: `/courses/create`, `/courses/:id/manage`, `/courses/:id/assignments/create`, `/assignments/create`, `/coding/problems/new`, `/coding/problems/:id/edit`.
  - Admin routes: `/admin/coding/quota`, `/admin/settings`.
  - Institution portal: `/institution-admin/*` (all 7 routes).
- **5) Available actions:** Read-only inspection across users, sessions, institutions, memberships, documents, courses, exams, coding problems, security events, audit logs, and integrations. Can also use learner features on frontend (though lacking `learning:enroll`, `assessments:attempt`, `coding:submit` in RBAC matrix).
- **6) Dashboard info (`/dashboard`):** Learner-centric `DashboardPage`; `+ Create assignment` button hidden.
- **7) Profile info (`/profile`):** Account summary with `Support` badge + standard learner profile sections (`CodingProfilesSection`, etc.).
- **8) Role-specific UI elements:** `Admin Center` in `Sidebar`; read-only notice on `AssignmentDetailPage` (`"Support accounts cannot submit student work on this assignment"`).
- **9) Hidden/disabled features:**
  - All create/edit/delete/suspend/revoke/verify/publish/archive buttons across Admin pages are hidden or disabled (`canCreateUser`, `canUpdateUser`, `canManageRoles`, `canSuspend`, `canRevokeSessions`, `canCreate`, `canApprove`, `canUpdate`, `canManageMembers`, `canReview`, `canUpdateCourse`, `canUpdateExam`, `canUpdateProblem`, `canCreateCourse`, `canCreateAssignment`, `canCreateProblem`).
  - **Exposed broken links (Bugs):** `Settings & Integrations` sidebar link (`/admin/settings` -> 403), `Manage` course link on `/admin/learning` (`/courses/:id/manage` -> 403), `Quota Ledger ->` (`/admin/coding/quota` -> 403) and `Edit` problem link (`/coding/problems/:id/edit` -> 403) on `/admin/coding`.

---

### Role 4: `INSTITUTION_ADMIN`
*(Assuming baseline `User.platformRole === 'USER'` / `'INDIVIDUAL_USER'` and active `InstitutionMembership` with `INSTITUTION_ADMIN`)*
- **1) Default landing page:** `/dashboard`.
- **2) Sidebar & nav items visible:**
  - `AppLayout` (`Sidebar.jsx`): `Home`, `Learn`, `Coding`, `Assessments`, `Career Passport`, **`Institution Admin` (`/institution-admin`)**, **`Document Queue` (`/admin/documents`)** *(leaked via hierarchy rank 40 >= 20 on `RoleGuard roles={['INSTITUTION_MODERATOR']}`)*, `Settings` (`/profile`).
  - `AdminLayout` (`mode="institution"`): `Overview` (`/institution-admin`), `Members` (`/institution-admin/members`), `Documents` (`/institution-admin/documents`), `Custom Fields` (`/institution-admin/custom-fields`), `Settings & Audit` (`/institution-admin/settings`), `Back to SpaceOne` (`/dashboard`), plus Topbar Institution Scope switcher dropdown.
  - `AdminLayout` (`mode="platform"` when visiting `/admin/roles`, `/admin/permissions`, `/admin/documents`, `/admin/institutions/:id`): `Roles & Permissions` (`/admin/roles`) + `Verification -> Document Queue` (`/admin/documents`) + footer link `Institution Portal` (`/institution-admin`).
- **3) Accessible pages:**
  - All public, learner, and authoring routes: `/`, `/courses`, `/courses/:id`, `/courses/:id/learn`, `/courses/create`, `/courses/:id/manage`, `/courses/:id/assignments/create`, `/assignments/create`, `/assignments/:id`, `/exams`, `/exams/:id/take`, `/coding`, `/coding/problems/:idOrSlug`, `/coding/progress`, `/coding/problems/new`, `/coding/problems/:id/edit`, `/hackathons`, `/community`, `/passport`, `/dashboard`, `/profile`, `/settings`.
  - All 7 `/institution-admin/*` routes.
  - 4 `/admin/*` routes: `/admin/roles`, `/admin/permissions`, `/admin/institutions/:institutionId` (own institution only), `/admin/documents`.
- **4) Restricted pages (403 `/forbidden`):**
  - All 17 platform-staff-only `/admin/*` routes: `/admin` (index), `/admin/users`, `/admin/users/:userId`, `/admin/institutions` (index), `/admin/memberships`, `/admin/learning`, `/admin/assessments`, `/admin/coding`, `/admin/coding/quota`, `/admin/community`, `/admin/hackathons`, `/admin/career`, `/admin/security`, `/admin/sessions`, `/admin/audit-logs`, `/admin/integrations`, `/admin/settings`.
- **5) Available actions:**
  - Institution-scoped: Invite/add members (`STUDENT`, `INSTITUTION_MODERATOR`, `INSTITUTION_TEACHER` — cannot assign or remove `INSTITUTION_ADMIN`), update member roles, remove non-admin members, edit institution profile settings, view institution analytics & scoped audit logs, view custom fields, preview/verify/reject verification documents *(note: backend `reviewDocument` has a `UserTenant` vs `InstitutionMembership` bug causing 403)*.
  - Academic authoring (scoped to active institution): Create/edit/publish courses, modules, lessons; create/edit/publish/cancel/delete/grade assignments; create/edit/publish/archive coding problems; create exams/question banks (backend).
- **6) Dashboard info (`/dashboard`):** Learner KPIs + active institution badge + `+ Create assignment` button. No institution-admin KPIs or direct link to `/institution-admin` on the dashboard body.
- **7) Profile info (`/profile`):** Displays `Learner` as top-right role badge (`canonicalPlatformRole || accountType` ignores institution roles!) while listing `Institution Admin` under `Institutions`.
- **8) Role-specific UI elements:** `Institution Admin` sidebar item, `AdminLayout mode="institution"` shell with institution scope switcher, `Publish` / `Archive` controls in `ProblemBuilderPage`, `Roles & Permissions` + `Document Queue` in `AdminLayout mode="platform"`.
- **9) Hidden/disabled features:**
  - `Admin Center` (`/admin`) sidebar link hidden; platform-only nav groups hidden in `AdminLayout`.
  - `Global` scope option hidden in `CourseBuilderPage` & `ProblemBuilderPage`; `INSTITUTION_ADMIN` option hidden when adding members (`isPlatformAdmin` only).
  - Institution Approve / Suspend / Reactivate / Delete buttons hidden on `AdminInstitutionDetailPage`.

---

### Role 5: `INSTITUTION_TEACHER`
- **1) Default landing page:** `/dashboard`.
- **2) Sidebar & nav items visible:**
  - `AppLayout` (`Sidebar.jsx`): `Home`, `Learn`, `Coding`, `Assessments`, `Career Passport`, **`Document Queue` (`/admin/documents`)** *(BUG: visible because `INSTITUTION_TEACHER` rank 30 >= `INSTITUTION_MODERATOR` rank 20 in `RoleGuard`!)*, `Settings` (`/profile`).
- **3) Accessible pages:**
  - Public, learner, and authoring routes: `/`, `/courses`, `/courses/:id`, `/courses/:id/learn`, `/courses/create`, `/courses/:id/manage`, `/courses/:id/assignments/create`, `/assignments/create`, `/assignments/:id`, `/exams`, `/exams/:id/take`, `/coding`, `/coding/problems/:idOrSlug`, `/coding/progress`, `/coding/problems/new`, `/coding/problems/:id/edit`, `/hackathons`, `/community`, `/passport`, `/dashboard`, `/profile`, `/settings`.
  - Unintended access (bug): `/admin/documents` passes `ProtectedRoute` (`ADMIN_CENTER_ROLES` includes `INSTITUTION_MODERATOR`, rank 30 >= 20) and enters `AdminLayout mode="platform"`.
- **4) Restricted pages (403 `/forbidden`):**
  - All `/institution-admin/*` routes (rank 30 < `INSTITUTION_ADMIN` 40).
  - All `/admin/*` routes except `/admin/documents` (bug).
- **5) Available actions:**
  - Create institution-scoped courses (and manage own/co-instructed courses, modules, lessons), create/publish/edit/cancel/delete/grade assignments in instructed courses, create and edit own `DRAFT` coding problems, create exams/question banks (backend), plus standard learner actions (enroll, take exams, solve problems).
- **6) Dashboard info (`/dashboard`):** Learner KPIs + active institution badge + `+ Create assignment` button.
- **7) Profile info (`/profile`):** Top-right badge displays `Learner` (not `Teacher`); `Institutions` card displays `Teacher`.
- **8) Role-specific UI elements:**
  - `+ Create Course` on `/courses`, `+ Create assignment` on `/dashboard` & `/courses/:id`, `+ Create Problem` & `Drafts` tab on `/coding`, `Manage / Edit Course` on owned courses.
  - Teacher read-only banner on `ProblemBuilderPage` when viewing a `PUBLISHED`/`ARCHIVED` problem (`"Teachers can only edit problems while they are in Draft status"`).
- **9) Hidden/disabled features:**
  - Cannot publish or archive coding problems (`canPublishOrArchive` is false in `ProblemBuilderPage`).
  - `Global` scope option hidden in `CourseBuilderPage` & `ProblemBuilderPage`.
  - `Verify`/`Reject` buttons hidden on `/admin/documents` (lacks `institutions:manage_documents`).

---

### Role 6: `INSTITUTION_MODERATOR`
- **1) Default landing page:** `/dashboard`.
- **2) Sidebar & nav items visible:**
  - `AppLayout` (`Sidebar.jsx`): `Home`, `Learn`, `Coding`, `Assessments`, `Career Passport`, **`Document Queue` (`/admin/documents`)**, `Settings` (`/profile`).
  - `AdminLayout` (`mode="platform"` on `/admin/documents`): Only `Verification -> Document Queue` (`/admin/documents`) + `Back to SpaceOne` (`/dashboard`).
- **3) Accessible pages:**
  - Public & learner routes: `/`, `/courses`, `/courses/:id`, `/courses/:id/learn`, `/exams`, `/exams/:id/take`, `/coding`, `/coding/problems/:idOrSlug`, `/coding/progress`, `/hackathons`, `/community`, `/passport`, `/dashboard`, `/profile`, `/settings`.
  - Assignment authoring & management: `/courses/:id/assignments/create`, `/assignments/create`, `/assignments/:id`.
  - Admin document queue: `/admin/documents`.
- **4) Restricted pages (403 `/forbidden`):**
  - `/courses/create`, `/courses/:id/manage` (lacks `learning:create_course` / `learning:update_course`).
  - `/coding/problems/new`, `/coding/problems/:id/edit` (lacks `coding:create_problem` / `coding:update_problem`).
  - All `/institution-admin/*` routes.
  - All `/admin/*` routes except `/admin/documents` (including `/admin`, `/admin/roles`, `/admin/permissions`, `/admin/institutions/:id`).
- **5) Available actions:**
  - Review/verify/reject tenant verification documents on `/admin/documents` *(subject to `UserTenant` vs `InstitutionMembership` backend mismatch)*.
  - Create/publish/edit/cancel/delete/grade assignments across active institutions (`assignments:*` permissions).
  - Read draft courses/exams/assignments within institution; standard learner actions.
- **6) Dashboard info (`/dashboard`):** Learner KPIs + active institution badge + `+ Create assignment` button.
- **7) Profile info (`/profile`):** Top-right badge displays `Learner`; `Institutions` card displays `Moderator`.
- **8) Role-specific UI elements:** `Document Queue` in `Sidebar`; `+ Create assignment` on `/dashboard` & `/courses/:id`.
- **9) Hidden/disabled features:** `+ Create Course`, `+ Create Problem`, `Drafts` tab on `/coding`, `Admin Center`, `Institution Admin`, and all other `/admin/*` nav items.

---

### Role 7: `STUDENT`
- **1) Default landing page:** `/dashboard`.
- **2) Sidebar & nav items visible:**
  - `AppLayout` (`Sidebar.jsx`): `Home` (`/dashboard`), `Learn` (`/courses`), `Coding` (`/coding`), `Assessments` (`/exams`), `Career Passport` (`/passport`), `Settings` (`/profile`).
- **3) Accessible pages:**
  - Public & learner routes: `/`, `/courses`, `/courses/:id` (global + active institution courses), `/courses/:id/learn`, `/exams` (global + active institution exams), `/exams/:id/take`, `/coding`, `/coding/problems/:idOrSlug` (global + active institution problems), `/coding/progress`, `/assignments/:id` (targeted published assignments), `/hackathons`, `/community`, `/passport`, `/dashboard`, `/profile`, `/settings`, `/verify-email`, `/forbidden`, `/unauthorized`.
- **4) Restricted pages (403 `/forbidden`):**
  - All authoring routes (`/courses/create`, `/courses/:id/manage`, `/courses/:id/assignments/create`, `/assignments/create`, `/coding/problems/new`, `/coding/problems/:id/edit`).
  - All `/admin/*` routes (21 routes) and all `/institution-admin/*` routes (7 routes).
- **5) Available actions:** Enroll in courses, complete lessons, post course reviews, submit/update assignments, start/save/submit timed exams, run & submit code in Coding Arena, manage own profile, password, OAuth links, and external coding profile links.
- **6) Dashboard info (`/dashboard`):** Personalized learner KPIs, active institution badge, email verification banner (if unverified), enrolled courses progress, overall doughnut, assigned work cards.
- **7) Profile info (`/profile`):** Top-right badge displays `Learner` (from `INDIVIDUAL_USER`); `Institutions` card displays `Student` + institution name.
- **8) Role-specific UI elements:** `Scope: My Institution` filter on `/courses`, institution-scoped badges on courses/exams/problems/dashboard, `My Submissions` & `Solved`/`Unsolved` tabs on `/coding`.
- **9) Hidden/disabled features:** All authoring buttons (`+ Create Course`, `+ Create assignment`, `+ Create Problem`, `Drafts` tab, `Manage / Edit Course`) and all admin/moderation portals (`Admin Center`, `Institution Admin`, `Document Queue`).

---

### Role 8: `INDIVIDUAL_USER`
- **1) Default landing page:** `/dashboard`.
- **2) Sidebar & nav items visible:**
  - `AppLayout` (`Sidebar.jsx`): `Home`, `Learn`, `Coding`, `Assessments`, `Career Passport`, `Settings` (identical to `STUDENT`).
- **3) Accessible pages:** Same route set as `STUDENT`, except institution-scoped courses, exams, assignments, and coding problems return `403` / are filtered out by backend (only global published content is accessible).
- **4) Restricted pages (403 `/forbidden`):** All authoring routes (6), all `/admin/*` routes (21), and all `/institution-admin/*` routes (7).
- **5) Available actions:** Global course enrollment, lesson completion & reviews, global timed exams, global Coding Arena run/submit & progress tracking, profile/password/OAuth/external coding links management.
- **6) Dashboard info (`/dashboard`):** Learner KPIs without any institution badge; `Assignments` section shows `"No published assignments assigned to your enrolled courses"` (since assignments are course/institution-bound).
- **7) Profile info (`/profile`):** `Learner` badge; `Institutions` card displays `"No active institutional memberships. Invitations sent to your email appear here automatically."`
- **8) Role-specific UI elements:** None (baseline learner experience).
- **9) Hidden/disabled features:** All authoring, grading, moderation, institution portal, and platform admin features. Note: `Scope: My Institution` dropdown is still rendered on `/courses` even with 0 memberships.

---

## 3. Comprehensive Defect & Friction Audit

### 3.1 Nav Links & Breadcrumbs Leading to `403 /forbidden`
| Severity | Location | Affected Roles | Mechanism & Impact |
| --- | --- | --- | --- |
| **Critical** | `AdminLayout.jsx:207` (`Settings & Integrations` -> `/admin/settings`) | `PLATFORM_SUPPORT` | Nav item uses `anyPermission: [PLATFORM_MANAGE_SETTINGS, INTEGRATIONS_READ]`. `PLATFORM_SUPPORT` has `INTEGRATIONS_READ`, so the link renders, but clicking it routes to `/admin/settings` which requires `PLATFORM_ADMIN_ROLES` -> **403 `/forbidden`**. |
| **Critical** | `AdminLayout.jsx:528-539` (Breadcrumbs: `/admin` & `/admin/institutions`) + `AdminInstitutionDetailPage.jsx:183,200` | `INSTITUTION_ADMIN`, `INSTITUTION_MODERATOR`, (`INSTITUTION_TEACHER`) | On `/admin/documents`, `/admin/roles`, `/admin/permissions`, and `/admin/institutions/:id`, breadcrumbs render clickable links to `/admin` and `/admin/institutions`. Both require `PLATFORM_STAFF_ROLES` -> **403 `/forbidden`**. |
| **High** | `AdminModulesPages.jsx:168` (`Manage` link -> `/courses/:id/manage`) | `PLATFORM_SUPPORT` | `AdminLearningPage` renders `Manage` link unconditionally without checking `canUpdateCourse` / `canCreateCourse`. Clicking it -> **403 `/forbidden`**. |
| **High** | `AdminModulesPages.jsx:521,594` (`Quota Ledger ->` & `Edit` links) | `PLATFORM_SUPPORT` | `AdminCodingPage` renders `Quota Ledger ->` (`/admin/coding/quota`) and `Edit` (`/coding/problems/:id/edit`) unconditionally. Both -> **403 `/forbidden`**. |

### 3.2 Hierarchy / Permission Mismatches & Visible Buttons That Fail (`403`)
| Severity | Location | Affected Roles | Mechanism & Impact |
| --- | --- | --- | --- |
| **Critical** | `Sidebar.jsx:188` + `App.jsx:163` + `rbac.js:111-116` (`Document Queue` -> `/admin/documents`) | `INSTITUTION_TEACHER` | `INSTITUTION_ROLE_HIERARCHY` ranks `INSTITUTION_TEACHER` (30) > `INSTITUTION_MODERATOR` (20). Thus `RoleGuard roles={['INSTITUTION_MODERATOR']}` and `ProtectedRoute requiredRoles={ADMIN_CENTER_ROLES}` both evaluate `true` for `INSTITUTION_TEACHER`, exposing `Document Queue` (`/admin/documents`) to teachers who do NOT hold `institutions:manage_documents`. |
| **Critical** | `AdminDocumentsPage.jsx:18` + `AdminInstitutionDetailPage.jsx:122` vs `adminInstitutionService.js:668-736` | `INSTITUTION_ADMIN`, `INSTITUTION_MODERATOR` | Frontend gates `Verify`/`Reject` on `INSTITUTIONS_MANAGE_DOCUMENTS` (which both roles hold), and `adminRoutes.js` permits them, but `adminInstitutionService.listDocuments` and `reviewDocument` query legacy `UserTenant` (`role: ['tpo', 'tenantAdmin']`) instead of `InstitutionMembership`. Canonical institution admins/moderators see an empty queue or get **403** on `reviewDocument`. |
| **High** | `AdminInstitutionDetailPage.jsx:96` vs `adminRoutes.js:309` | `PLATFORM_SUPPORT` | `AdminInstitutionDetailPage` calls `adminAPI.listInstitutionMembers(institutionId)` on `/admin/institutions/:id`, which uses `requireInstitutionRole('INSTITUTION_ADMIN')` (allows `PLATFORM_ADMIN`, **blocks `PLATFORM_SUPPORT` with 403**). The `.catch` silently swallows the 403 and renders `"No members match this filter"`. |
| **Medium** | `CourseDetailPage.jsx:196`, `ExamPlayerPage.jsx:194`, `ProblemWorkspacePage.jsx:488,498` | `PLATFORM_SUPPORT` | UI renders `Enroll in this Course`, `Start Exam Now`, `Run Code`, and `Submit` for `PLATFORM_SUPPORT`, even though `PLATFORM_SUPPORT` has none of `learning:enroll`, `assessments:attempt`, or `coding:submit` in `permissions.js`. |
| **Medium** | `CourseBuilderPage.jsx` (`/courses/:id/manage`) vs `learningAuth.js:246` | `INSTITUTION_ADMIN` | An `INSTITUTION_ADMIN` passes `ProtectedRoute` (`LEARNING_CREATE_COURSE`/`UPDATE_COURSE`) and can open `/courses/:id/manage` for another teacher's institution course, but `PATCH /api/v1/courses/:id` returns **403** because `assertCourseWritePermission` requires `ownerId`/`instructors` or `isPlatformAdmin`. |
| **Low** | `AdminInstitutionDetailPage.jsx` (`Custom Fields` tab) vs `permissions.js:262` & `customFieldRoutes.js:48` | `INSTITUTION_ADMIN` | `INSTITUTION_ADMIN` is granted `institutions:manage_custom_fields` in `permissions.js`, yet `customFieldRoutes.js` restricts writes to `requirePlatformAdmin` and the UI tab is strictly read-only. |

### 3.3 Duplicated Navigation & Page Duplication
1. **Duplicate Document Queue for `INSTITUTION_ADMIN`**:
   - In `Sidebar.jsx`, `INSTITUTION_ADMIN` sees BOTH `Institution Admin` (`/institution-admin`, which already includes `/institution-admin/documents`) AND `Document Queue` (`/admin/documents`) due to the `INSTITUTION_MODERATOR` rank inheritance leak.
2. **Duplicate Admin Institution Detail Surface**:
   - `AdminInstitutionDetailPage` is mounted twice: once at `/admin/institutions/:institutionId` (`mode="platform"`, with local `TABS`) and once across 7 routes at `/institution-admin/*` (`mode="institution"`, `scopedPortal={true}`, controlled by sidebar links).
3. **Orphaned & Legacy Duplication**:
   - `AdminDashboardPage.jsx` duplicates user/member/audit/matrix views already split into `/admin/users`, `/institution-admin/members`, `/admin/audit-logs`, and `/admin/permissions`.
   - `Navbar.jsx` duplicates `TopNavbar.jsx` + `Sidebar.jsx`.
4. **Alias Routes**:
   - `/settings` duplicates `/profile` (without matching `Sidebar` active state).
   - `/institution-admin/analytics` duplicates `/institution-admin`.
   - `/institution-admin/invitations` duplicates `/institution-admin/members` (with `INVITED` preset).
   - `/auth/callback/:provider` duplicates `/oauth/callback`.

### 3.4 Irrelevant Role Info & Role-UX Gaps
1. **Post-login routing (`LoginPage.jsx:29`)**: Platform admins (`PLATFORM_SUPER_ADMIN`, `PLATFORM_ADMIN`, `PLATFORM_SUPPORT`) and `INSTITUTION_ADMIN` are always dropped onto the learner `/dashboard` instead of their primary admin portal (or a role-aware home).
2. **Role badge in `TopNavbar.jsx:431` & `ProfilePage.jsx:241`**: Displays `formatRoleLabel(canonicalPlatformRole || accountType)`. Every institution-scoped role (`INSTITUTION_ADMIN`, `INSTITUTION_TEACHER`, `INSTITUTION_MODERATOR`, `STUDENT`) has `canonicalPlatformRole === null`, so their top-right navbar badge and Profile header badge say **`Learner`** instead of their active institution role!
3. **`CareerPassportPage.jsx` & `CodingProfilesSection` on `ProfilePage.jsx`**: Exposed in primary navigation (`Sidebar`, `TopNavbar` dropdown, `/profile`) to `PLATFORM_SUPER_ADMIN`, `PLATFORM_ADMIN`, and `PLATFORM_SUPPORT`, where learner coding stats and external competitive programming profiles are generally irrelevant.
4. **Courses `Scope: My Institution` filter (`CoursesPage.jsx:162`)**: Shown to `INDIVIDUAL_USER` and `PLATFORM_SUPPORT` users who belong to 0 institutions.
5. **Missing Exam Authoring UI**: `INSTITUTION_TEACHER`, `INSTITUTION_ADMIN`, `PLATFORM_ADMIN`, and `PLATFORM_SUPER_ADMIN` hold `ASSESSMENTS_CREATE` and `ASSESSMENTS_MANAGE_QUESTION_BANK` permissions, and `POST /api/v1/exams` / `POST /api/v1/question-banks` exist on the backend, but `/exams` (`ExamsListPage`) and `/admin/assessments` (`AdminAssessmentsPage`) have zero exam creation or editing UI.
