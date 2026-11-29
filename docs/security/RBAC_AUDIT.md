# SpaceOne — Repository-Wide RBAC, Identity & Authentication Audit

**Audit Date:** 2026-11-20  
**Source-of-Truth Branch:** `develop` (commit `ed119c2` / post PR `#3` merge `62085fa`)  
**Secondary Reference Branch:** `origin/mydv` (0 unmerged commits relative to `develop`; all `mydv` backend services/routes are already merged into `develop`)

---

## 1. Executive Summary

SpaceOne currently runs a **hybrid, split multi-tenant authorization design** resulting from merging Module 1 (`modules/identity`), Module 2 (`modules/learning`), Module 3 (`modules/coding`), and the legacy/parallel `mydv` Tenant & Document Verification subsystem (`models/tenantModel.js`, `models/userTenantModel.js`, `routes/*`, `controllers/*`).

While Module 1 and Module 3 enforce several solid baseline security guarantees (HttpOnly refresh-token cookies with reuse detection, server-side password hashing, hidden test-case stripping, atomic quota reservation), **critical RBAC and authorization gaps exist**:

1. **Two conflicting multi-tenancy models & role taxonomies** coexist (`Institution` + `InstitutionMembership` using `STUDENT`/`TEACHER`/`INSTITUTION_ADMIN`, alongside `Tenant` + `UserTenant` using `student`/`faculty`/`tpo`/`tenantAdmin`).
2. **Multiple backend endpoints expose IDOR and missing authorization vulnerabilities** (unprotected reads/writes on `custom-field-values`, unscoped `tenant-documents/:id` reads & arbitrary uploads, unscoped `memberships/:id` reads, unprivileged `createCourse`/`createExam`/`createQuestionBank`, and unvalidated `?status=draft` filter bypasses).
3. **Authorization logic is decentralized** across ~40 inline role string checks (`user.platformRole === 'PLATFORM_ADMIN'`, `['TEACHER', 'INSTITUTION_ADMIN'].includes(...)`) with no central permission registry or `requirePermission` engine.
4. **Zero OAuth implementation** exists (no Google or GitHub login/registration/account linking).
5. **No persistent central `AuditLog`** exists (only an in-memory `EventEmitter` bus and document-specific verification history).
6. **Frontend RBAC defects** exist (e.g., `CoursesPage.jsx` checks `user.platformRole === 'TEACHER'`, which can never match `'USER' | 'PLATFORM_ADMIN'`), and there are no permission guards, `/admin` console, or Forbidden (`403`) pages.

---

## 2. Existing Architecture

### 2.1 Backend Identity & Auth Flow

| Component | File Path | Behavior |
| :--- | :--- | :--- |
| **Token Utilities** | `server/src/utils/tokenUtils.js` | Signs HS256 JWT access tokens (`JWT_ACCESS_SECRET`, default `15m`) with `{ userId, platformRole }`; generates 48-byte hex refresh tokens stored SHA-256 hashed in `RefreshSession` with HttpOnly cookie (`path: '/api/auth'`, `sameSite: strict` in prod). |
| **Auth Service** | `server/src/modules/identity/services/authService.js` | Handles `registerUser` (forces `platformRole: 'USER'`), `loginUser` (`bcryptjs`), `refreshAccessToken` (rotation + family revocation on reuse), `logoutUser`, `logoutAllSessions`, `changePassword`, `forgotPassword`, `resetPassword`. |
| **Auth Middleware** | `server/src/middleware/authMiddleware.js` | `authenticate` reads `Bearer` header or `accessToken` cookie, verifies JWT, queries fresh `User` from MongoDB (`status === 'ACTIVE'`), attaches `req.user` and `user.isPlatformAdmin = user.platformRole === 'PLATFORM_ADMIN'`. Exports `authenticateToken` and `requirePlatformAdmin` aliases for `mydv` routes. |
| **Institution Context** | `server/src/middleware/institutionContext.js` | Reads `X-Institution-Id` header, `req.params.institutionId`, or `req.query.institutionId`; looks up active `InstitutionMembership` in MongoDB and sets `req.institution = { id, role }`. |
| **Institution Guard** | `server/src/middleware/institutionAuthMiddleware.js` | `authorizeInstitution(allowedRoles)` bypasses checks for `PLATFORM_ADMIN`, otherwise queries active `InstitutionMembership` for `req.params.institutionId`. |
| **Role Middleware** | `server/src/middleware/roleMiddleware.js` | Mixes Module 1 `authorizePlatformRole(...allowedRoles)` with `mydv` `requireRole`, `requireTenantMembership`, `requireTenantRole`, `requireTenantAdmin`, `requireTpo`, `requireTpoOrAdmin`, `requireFacultyOrAbove` (which query `UserTenant`). |
| **Identity Facade** | `server/src/modules/identity/index.js` | Exposes `getUserSummary`, `getUserSummaries`, `getActiveMembership`, `listMemberships`, `getContactInfo`, `setUserStatus` to Modules 2–6. |
| **Event Bus** | `server/src/events/index.js` | In-memory Node `EventEmitter` (`emitActivity`, `onActivity`) — **non-persistent**. |

### 2.2 Frontend Auth & Navigation Flow

- `client/src/context/AuthContext.jsx`: Stores `user` in React state and restores sessions silently on mount via `POST /api/auth/refresh` (with HttpOnly cookie) + in-memory access token in `client/src/services/api.js`.
- `client/src/components/ProtectedRoute.jsx`: Authentication-only gate (`if (!user) return <Navigate to="/login" replace />`). No role or permission checks.
- No `/forbidden` or `/unauthorized` views exist.

---

## 3. Existing Roles & Conflicting Definitions

### 3.1 Inventory of Every Role Found in the Repository

| Plane | Model / Location | Role Enum Values | Default |
| :--- | :--- | :--- | :--- |
| **Global Platform** | `server/src/modules/identity/models/User.js` (`platformRole`) | `'USER'`, `'PLATFORM_ADMIN'` | `'USER'` |
| **Institution Membership (M1)** | `server/src/modules/identity/models/InstitutionMembership.js` (`role`) | `'STUDENT'`, `'TEACHER'`, `'INSTITUTION_ADMIN'` | `'STUDENT'` |
| **Membership Validator (M1)** | `server/src/modules/identity/validators/authValidators.js:104` | `'STUDENT'`, `'TEACHER'`, `'INSTITUTION_ADMIN'` | `'STUDENT'` |
| **Legacy Tenant Membership (`mydv`)** | `server/src/models/userTenantModel.js` (`role`) | `'student'`, `'faculty'`, `'tpo'`, `'tenantAdmin'` | None (required) |
| **Custom Field Role Filter (`mydv`)** | `server/src/models/customFieldModel.js` & `customFieldService.js` | `'student'`, `'faculty'`, `'tpo'`, `'tenantAdmin'` | `[]` |
| **Virtual Context Role** | `server/src/middleware/institutionContext.js:29` | `'PLATFORM_ADMIN'` assigned as `req.institution.role` when caller is platform admin | — |

### 3.2 Existing Permissions Registry

- **None.** There is no central permission registry, permission middleware (`requirePermission`), or role-to-permission mapping anywhere in `server/` or `client/`.

---

## 4. Hardcoded Roles & Endpoint Authorization Audit

### 4.1 Locations Where Roles Are Hardcoded Directly

- **Identity Routes:** `server/src/modules/identity/routes/institutionRoutes.js` (`authorizePlatformRole('PLATFORM_ADMIN')`, `authorizeInstitution(['INSTITUTION_ADMIN'])`)
- **Identity Services:** `membershipService.js:64` (`'INSTITUTION_ADMIN'`), `membershipService.js:76` (`'STUDENT'`)
- **Learning Services:**
  - `courseService.js:43-45` (`user.platformRole !== 'PLATFORM_ADMIN'`, `['TEACHER', 'INSTITUTION_ADMIN']`)
  - `courseService.js:82,170,219,260` (`PLATFORM_ADMIN`)
  - `assignmentService.js:17`, `lessonService.js:16,79`, `enrollmentService.js:27`, `questionBankService.js:32,51,86`, `examService.js:66,112,366` (`PLATFORM_ADMIN`)
- **Coding Routes & Services:**
  - `codingRoutes.js:133,139,145,152,158` (`authorizePlatformRole('PLATFORM_ADMIN')`)
  - `problemService.js:177-263,538-697` (`PLATFORM_ADMIN`, `'INSTITUTION_ADMIN'`, `'TEACHER'`)
  - `submissionService.js:306` (`PLATFORM_ADMIN`)
- **Tenant/Document Routes (`mydv`):**
  - `tenantRoutes.js`, `userTenantRoutes.js`, `documentTypeRoutes.js`, `tenantDocumentRoutes.js`, `documentVerificationHistoryRoutes.js`, `customFieldRoutes.js` (`requirePlatformAdmin`)
  - `roleMiddleware.js:110-115` (`'tenantAdmin'`, `'tpo'`, `'faculty'`)
- **Seed Scripts:** `seedDevData.js:88,294`, `seedCodingProblems.js:163,175`
- **Frontend UI:** `TopNavbar.jsx:170`, `ProfilePage.jsx:118,238`, `CodingProgressPage.jsx:8`, `ProblemBuilderPage.jsx:15,51,244`, `ProblemsPage.jsx:57,68`, `CourseDetailPage.jsx:138`, `CoursesPage.jsx:81`

### 4.2 Endpoints Missing Authorization Checks or Vulnerable to IDOR

| Endpoint | File & Line | Vulnerability | Severity |
| :--- | :--- | :--- | :---: |
| `PUT/PATCH/GET/DELETE /api/custom-field-values*` | `server/src/routes/customFieldValueRoutes.js` + `customFieldValueController.js` | Only runs `authenticateToken`. **Any authenticated user can read, overwrite, or delete custom field values for ANY `user`, `tenant`, or `membership` ID.** `/:tenantId/custom-field-values` also does not bind/verify `:tenantId`. | **CRITICAL** |
| `GET /api/tenant-documents/:id` | `server/src/routes/tenantDocumentRoutes.js:41` + `tenantDocumentController.js:70` | Comment says *"Access must be restricted by the route's authorization policy"*, but neither route nor controller checks uploader, tenant membership, or admin role (IDOR across tenants). | **HIGH** |
| `POST /api/tenant-documents` | `server/src/routes/tenantDocumentRoutes.js:32` | Any authenticated user can upload documents attached to ANY arbitrary `req.body.tenantId` without membership or admin verification. | **HIGH** |
| `GET /api/memberships/:id` | `server/src/routes/userTenantRoutes.js:53` + `userTenantController.js:70` | Comment claims controller enforces ownership, but `getMembershipById` has **no caller check** (any authenticated user can read another user's membership by ID). | **HIGH** |
| `POST /api/courses` (`scope: 'global'`) | `server/src/modules/learning/services/courseService.js:20-52` | Role check only executes when `scope === 'institution'`. Any authenticated student (`USER`) can create draft **global** courses. | **HIGH** |
| `GET /api/courses` (`?status=draft`, `?scope=institution`) | `server/src/modules/learning/services/courseService.js:80-106` | Passing `?status=draft` bypasses published-only filtering for unauthenticated/student callers. Passing `?scope=institution&institutionId=<other>` bypasses membership filtering. | **HIGH** |
| `POST /api/exams` | `server/src/modules/learning/services/examService.js:12-56` | Any authenticated student can create `global` or `institution` exams with **zero role or institution-membership verification**. | **HIGH** |
| `GET /api/exams` (`?status=draft`) | `server/src/modules/learning/services/examService.js:64-78` | Passing `?status=draft` leaks draft exams; passing `?scope=institution` skips membership verification. | **HIGH** |
| `POST /api/exams/:examId/attempts` | `server/src/modules/learning/services/examService.js:125-189` | `startAttempt` verifies `exam.status === 'published'` and timing, but **never checks institution membership** for `scope === 'institution'` exams. | **HIGH** |
| `GET /api/courses/:courseId/assignments` | `server/src/modules/learning/services/assignmentService.js:48` | `listAssignments` only checks `authenticate`, allowing non-members/non-enrolled users to list assignments of institution courses. | **MEDIUM** |
| `POST /api/question-banks` | `server/src/modules/learning/services/questionBankService.js:8` | Any authenticated student can create question banks under any `institutionId` without teacher/admin check. | **MEDIUM** |
| `PATCH /api/courses/:courseId/status` (publishing) vs `updateCourse` | `courseService.js:209` | Any instructor/owner can set `status: 'published'` without distinguishing institutional publish authority if needed (lower severity vs above). | **LOW** |
| `CoursesPage.jsx:81` (Frontend defect) | `client/src/pages/learning/CoursesPage.jsx:81` | Checks `user.platformRole === 'TEACHER'`; `'TEACHER'` only exists on `InstitutionMembership.role`, hiding Create Course from real teachers. | **MEDIUM (UX Bug)** |

---

## 5. Additional Security & Functional Audit Findings

1. **Token / Privilege Revocation Gaps:**
   - `authenticate` queries `User.findById(userId)` on each request (catching `User.status` and `platformRole` updates), **but** `User` lacks `tokenVersion` for instant access-token invalidation on role/permission revocation, and JWT claims only include `{ userId, platformRole }`.
   - `tokenUtils.js:4` falls back to hardcoded string `'dev-spaceone-access-secret-32-chars-min'` if `JWT_ACCESS_SECRET` is unset (should be guarded cleanly in non-dev environments).
   - `authController.refresh` accepts `req.body?.refreshToken` as well as cookie (safe only for non-browser API clients; browser flows must remain HttpOnly cookie-backed).
2. **Individual Account & Platform Owner Bootstrap:**
   - Independent individual users currently register as `platformRole: 'USER'` with zero `InstitutionMembership` rows and keep personal progress (`LearningProgress`, `Submission`) if institution memberships end (`COMPLETED`/`WITHDRAWN`/`REMOVED`).
   - However, there is no `INDIVIDUAL_USER` semantic role or explicit OAuth identity linkage (`authProviders[]` / `emailVerified`), and `seedDevData.js` hardcodes `admin@spaceone.edu` (`Password123!`) instead of supporting `PLATFORM_OWNER_EMAIL` secure idempotent bootstrapping.
3. **OAuth (Google & GitHub):**
   - Completely missing (`0` routes, `0` schema fields, `0` UI buttons).
4. **Audit Logging:**
   - Completely missing persistent `AuditLog` collection and admin log viewer.

---

## 6. Recommended Final Architecture (Stages 2–8)

### 6.1 Unified Role & Permission Model

Reconcile the dual taxonomy around a single authoritative RBAC registry (`server/src/config/rbac.js` or `server/src/modules/rbac/`):

* **Platform-Level Roles (`User.platformRole`)**:
  * `PLATFORM_SUPER_ADMIN` — Full platform ownership (`platform:*`, system settings, role assignments, super-admin transfer, bootstrap target).
  * `PLATFORM_ADMIN` — Platform administration (institutions, global content curation, coding quota/problem management, user suspension, tenant verification).
  * `PLATFORM_SUPPORT` — Read-focused support & moderation inspection (`users:read`, `institutions:read`, `platform:view_audit_logs`, support actions without super-admin/quota mutation privileges).
  * `INDIVIDUAL_USER` (compatible alias for existing `'USER'`) — Standard independent SpaceOne user (can enroll in global learning, practice coding, join/leave institutions, hold institution memberships).
* **Institution-Level Roles (`InstitutionMembership.role`)**:
  * `INSTITUTION_ADMIN` — Full management within their assigned active institution (`institution:*`, member invitations/role management inside own institution, course/problem/document management within institution). Cannot assign platform-level roles.
  * `INSTITUTION_TEACHER` (normalized alongside backward-compatible `'TEACHER'` mapping) — Author/manage own/assigned courses, assignments, exams, grading, and institution coding problems within active institution.
  * `INSTITUTION_MODERATOR` — Moderate institutional discussions/content/verification queues inside active institution.
  * `STUDENT` — Institution learner/participant with scoped access inside active institution + personal resources.

*(Note: Existing `'USER'` and `'TEACHER'` records in MongoDB will remain accepted cleanly via role normalization/aliases and/or migration helpers so zero existing tests or seeded users break; `UserTenant` in the legacy `mydv` layer will be normalized/bridged cleanly onto the unified RBAC guards with matching institution/tenant verification.)*

### 6.2 Central Permission Registry & Middleware Engine

* Central module (`server/src/modules/rbac/` or `server/src/rbac/`):
  * `permissions.js`: Canonical `PERMISSIONS` map (`users:*`, `institutions:*`, `learning:*`, `coding:*`, `assessments:*`, `hackathons:*`, `community:*`, `platform:*`, `documents:*`).
  * `rolePermissions.js`: Explicit non-overprivileged `ROLE_PERMISSIONS` matrix (avoiding wildcard grants to non-super-admins).
  * `rbacService.js`: Resolves effective platform permissions + active institution permissions for `(user, institutionId?)` dynamically from DB state (never trusting client claims).
  * Reusable middleware: `authenticate`, `requireRole`, `requirePermission`, `requirePlatformRole`, `requireInstitutionRole`, `requireOwnership`, `requireInstitutionAccess`.

### 6.3 Unified Identity, OAuth & Audit Extensions

* **User Schema Extensions** (preserving all existing fields & virtuals):
  * `isEmailVerified: Boolean` (synced cleanly with `emailVerifiedAt`), `tokenVersion: Number`, and structured `authProviders: [{ provider, providerUserId, providerEmail, linkedAt }]` (never storing provider OAuth access/refresh tokens unless explicitly needed).
  * Keep password optional (`required: false`) ONLY when `authProviders.length > 0` so OAuth-first users don't require fake passwords, while preserving bcrypt password login once a password is set.
* **Common OAuth Service (`authService` + `oauthService`)**:
  * Supports **Google OAuth 2.0** (server-side code exchange + official ID token / `aud` / `iss` / `email_verified` verification + signed CSRF `state` & `nonce` cookie/store) and **GitHub OAuth** (server-side code exchange, `/user` + `/user/emails` verified primary email check, signed `state`).
  * Safe account linking: verified email match links or requires authenticated link confirmation; unverified or private GitHub email blocks auto-linking and prompts SpaceOne email verification.
  * Issues identical SpaceOne short-lived JWT + HttpOnly rotating `RefreshSession` cookies.
* **Admin APIs & Persistent AuditLog (`AuditLog` model)**:
  * Immutable append-only `AuditLog` collection recording auth, OAuth linking, failures, role/permission updates, membership changes, suspensions, and `PLATFORM_OWNER_EMAIL` bootstrap.
  * `/api/v1/admin/*` endpoints guarded by central permissions + `/api/v1/auth/me/permissions` returning effective permissions & scoped memberships to the React frontend (`usePermission`, `useRole`, `PermissionGuard`, `RoleGuard`, Forbidden page, Google/GitHub login buttons, and Admin Users/Roles/Audit view).

---

## 7. Migration Risks & Mitigations

| Risk | Impact | Mitigation |
| :--- | :--- | :--- |
| Existing DB documents & tests use `platformRole: 'USER'` and `InstitutionMembership.role: 'TEACHER'` | Tight enum replacement could break existing seeded MongoDB Atlas docs & 54 passing tests | Keep backward-compatible role normalization/canonical aliases (`USER` ↔ `INDIVIDUAL_USER`, `TEACHER` ↔ `INSTITUTION_TEACHER`) cleanly in schemas/RBAC engine and provide an idempotent migration script. |
| Dual `InstitutionMembership` (`M1`) vs `UserTenant` (`mydv`) collections | Tenant/document endpoints check `UserTenant` while Learning/Coding check `InstitutionMembership` | Unify authorization middleware on `InstitutionMembership` for platform modules while preserving/bridging `UserTenant` (`mydv`) validation & locking down all `mydv` IDOR endpoints. |
| OAuth accounts without passwords calling `comparePassword` or `changePassword` | Null `passwordHash` throws unhandled error | Guard `comparePassword` when `passwordHash` is unset (return clear auth message suggesting OAuth sign-in or password setup). |
| Stale JWT access tokens after role revocation | User retains access for up to 15m (`JWT_ACCESS_EXPIRY`) | Re-read `User` (`status`, `platformRole`, `tokenVersion`) inside `authenticate` + increment `tokenVersion` and revoke `RefreshSession`s upon suspension or role downgrade. |
| Breaking existing CI / Atlas DB | Tests touching live `spaceone` DB | All tests remain strictly isolated via `resolveTestDbUri(...)` on `spaceone_test_*`. |

---

## 8. Stage 2 & Stage 3 Remediation Status

All critical/high backend findings identified above have been remediated on branch `develop`:

* **Central RBAC Module:** Implemented `server/src/modules/rbac/{roles.js,permissions.js,rbacService.js,sessionSecurity.js,tenantAuthorization.js,bootstrapOwner.js,index.js}` and reusable middleware `server/src/middleware/rbacMiddleware.js`.
* **Multi-Tenancy Hardening:** Non-destructive normalization maps `USER -> INDIVIDUAL_USER`, `TEACHER -> INSTITUTION_TEACHER`, and `UserTenant` roles (`student`, `faculty`, `tpo`, `tenantAdmin`) onto canonical roles, while isolating collection queries (`InstitutionMembership` vs `UserTenant`) and enforcing nested `/:tenantId/...` sub-router scoping.
* **IDOR & Learning Fixes:** Locked down `/api/custom-field-values*`, `/api/tenant-documents*`, `/api/memberships/:id`, `/api/institutions/:institutionId`, and Learning endpoints (`createCourse`, `?status=draft` & `?scope=institution` bypasses, `getCourse`, `getLessonById`, `createExam`, `getExam`, `startAttempt`, `listAssignments`, `createQuestionBank`, `listQuestionBanks`).
* **Token Revocation & Bootstrap Security:** Added `tokenVersion` verification across `authMiddleware.js` and automatic session/token invalidation on role/status changes; removed hardcoded `admin@spaceone.edu` / `Password123!` bootstrap from `seedDevData.js` and added `bootstrapPlatformOwner.js` using verified `PLATFORM_OWNER_EMAIL`.
* **Deferred to Later Stages:** Google/GitHub OAuth (Stage 5) and frontend RBAC UI components (`client/src/`, Stage 6/7).
