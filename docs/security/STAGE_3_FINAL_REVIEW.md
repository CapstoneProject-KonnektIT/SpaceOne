# SpaceOne — Stage 3 Final Code Review & Security Checkpoint

> **Review Date:** 2026-11-21
> **Branch Inspected:** `develop` (HEAD `ed119c2`, uncommitted working tree)
> **Scope:** Independent audit of Stages 1, 2, and 3 changes prior to Google/GitHub OAuth integration (Stage 5)

---

## 1. Git & Workspace Review

* **Current Branch:** `develop` tracking `origin/develop` (`ed119c2`).
* **Other Branches Untouched:** `main` (`9283ea5`), `mydv` (`1d6bd05`), `feature/identity-module`, `feature/module-2-learning`, and `feature/module-3-coding` were not modified.
* **Change Footprint (`git status --short --ignored`):**
  * **35 modified tracked files** strictly scoped to `.env.example`, `server/package.json`, RBAC/auth middleware, Identity models/controllers/services/routes, Learning controllers/services, Coding problem/submission role checks, Tenant/`mydv` controllers/routes/services, and seed scripts.
  * **New untracked source/doc directories/files:** `docs/security/`, `server/src/middleware/rbacMiddleware.js`, `server/src/modules/learning/utils/learningAuth.js`, `server/src/modules/rbac/`, `server/src/scripts/bootstrapPlatformOwner.js`, `server/tests/rbac.test.js`.
  * **Ignored files (`!!`):** `.env`, `client/dist/`, `node_modules/`, `client/node_modules/`, `server/node_modules/`.
* **Secrets & Schema Hygiene:**
  * No `.env` file, API keys, JWT secrets, or connection strings were added or staged. `.env.example` only adds blank `PLATFORM_OWNER_EMAIL=`.
  * Hardcoded admin seed (`admin@spaceone.edu` / `Password123!`) was removed from `server/src/scripts/seedDevData.js`, and synthetic `PLATFORM_ADMIN` creation (`coding-curator@spaceone.edu`) was removed from `server/src/scripts/seedCodingProblems.js`.
  * Note: `seedDevData.js` still creates non-admin dev fixtures (`demo@spaceone.edu`, `instructor@spaceone.edu`) with `'Password123!'`, now strictly blocked from running when `NODE_ENV === 'production'`.
  * Schema updates on `User` and `InstitutionMembership` are strictly additive and non-destructive.

---

## 2. Confirmed Implementation (RBAC & Security Fixes)

* **Role Normalization & Scope Separation (`server/src/modules/rbac/roles.js`, `permissions.js`, `rbacService.js`):**
  * `PLATFORM_SUPER_ADMIN`, `PLATFORM_ADMIN`, `PLATFORM_SUPPORT` remain strictly separated from `INSTITUTION_ADMIN`, `INSTITUTION_TEACHER`, `INSTITUTION_MODERATOR`, and `STUDENT`.
  * `USER` and `INDIVIDUAL_USER` normalize to `INDIVIDUAL_USER` (`canonicalPlatformRole: null`), never granting admin or instructor privileges. Unknown role strings normalize to `null` (fail closed).
  * Legacy `TEACHER` and `UserTenant` roles (`student`, `faculty`, `tpo`, `tenantAdmin`) map consistently onto canonical institution roles without merging or dropping either collection.
* **Central Middleware & Identity Security (`server/src/middleware/rbacMiddleware.js`, `authMiddleware.js`, `sessionSecurity.js`):**
  * All six required guards (`requireRole`, `requirePermission`, `requirePlatformRole`, `requireInstitutionRole`, `requireInstitutionAccess`, `requireOwnership`) exist and query live MongoDB user/membership state.
  * `authenticate` and `optionalAuthenticate` verify `user.status === 'ACTIVE'` and match JWT `decoded.tokenVersion` against `User.tokenVersion`.
  * `invalidateUserAuthorization` atomically increments `tokenVersion` and revokes active `RefreshSession` records on logout-all, password change/reset, global suspension, platform role changes, institution membership non-active transitions, `UserTenant` role/status/delete mutations, and owner bootstrap.
  * `identityFacade.setUserPlatformRole` blocks self-role modification and prevents `PLATFORM_ADMIN` from assigning/modifying `PLATFORM_ADMIN` or `PLATFORM_SUPER_ADMIN` accounts.
  * `POST /api/auth/register` ignores client-supplied `platformRole` / `role` fields and always creates `'USER'`.
* **Audited Endpoint Fixes:**
  * **Custom Field Values:** `customFieldValueController.js` invokes `assertCustomFieldTargetAccess` across `set`, `update`, `get`, `getByTarget`, and `delete` (`user` -> self only; `tenant` -> active member read, `tenantAdmin` write; `membership` -> self or `tenantAdmin`).
  * **Tenant Documents:** `tenantDocumentController.js` enforces active `UserTenant` membership on upload and restricts `GET /:id` to uploader, same-tenant `tpo`/`tenantAdmin`, or platform admin.
  * **Memberships & Institutions:** `GET /api/memberships/:id` enforces `assertMembershipRecordAccess`; `GET /api/institutions/:institutionId` requires `requireInstitutionAccess({ allowPlatformSupport: true })`; nested `/api/tenants/:tenantId/{documents,custom-field-values,members}` mounts bind `req.scopedTenantId`, set `mergeParams: true`, and enforce `requireInstitutionAccess({ scopeType: 'tenant' })`.
  * **Learning & Coding:** `createCourse`, `createExam`, and `createQuestionBank` reject students and `INDIVIDUAL_USER`s (`403`); `listCourses`/`listExams` enforce draft and institution filters via `resolveUnpublishedListFilter` & `resolveAuthorizedInstitutionListFilter`; `getCourseById`/`getExamById` enforce draft visibility and institution membership; `startAttempt` and `listAssignments` enforce active institution membership; Coding hidden test cases (`testCases` / `referenceSolutions`) and `PLATFORM_ADMIN`/`PLATFORM_SUPER_ADMIN` quota endpoints remain protected.
* **Secure Owner Bootstrap (`bootstrapOwner.js`, `bootstrapPlatformOwner.js`):**
  * Never runs on server startup, refuses missing/unknown/unverified/inactive accounts, is idempotent (`action: 'unchanged'`), bumps `tokenVersion`, and emits `rbac.owner.bootstrapped` without logging secrets.

---

## 3. Issues Found & Security Concerns (No Unprivileged Privilege Escalation; Fixes Proposed Below)

Independent inspection of the implementation and routes identified **1 functional/auth regression** and **4 minor-to-moderate hardening gaps** (no critical unauthenticated/student privilege bypass was found on any newly fixed route, so no code edits were made per review instructions):

### Issue 1 (Medium — Regression Risk): `GET /api/lessons/:lessonId` Lacks `optionalAuthenticate`
* **Location:** `server/src/modules/learning/routes/lessonRoutes.js` line 6 (`router.get('/:lessonId', lessonController.getLesson)`).
* **Details:** Because neither `authenticate` nor `optionalAuthenticate` is mounted, `req.user` is always `undefined`. With Stage 3's `assertCanReadLearningResource(course, user, 'course lesson')` in `lessonService.getLessonById`, even legitimate authenticated active members reading a published institution lesson—or the course's instructor reading a draft lesson—receive `401`/`403`. `tests/rbac.test.js` only asserted that a student got `403`, which passed despite `req.user` being unset.
* **Proposed Minimal Fix:** Mount `optionalAuthenticate` on the route:
  `router.get('/:lessonId', optionalAuthenticate, lessonController.getLesson);`

### Issue 2 (Medium — Access Retention After Revocation): Institution Course/Lesson/Assignment `ownerId` Bypass on `update`
* **Locations:** `server/src/modules/learning/services/courseService.js` (`updateCourse`, `addModule`), `lessonService.js` (`checkInstructorPermission`), `assignmentService.js` (`checkInstructorPermission`).
* **Details:** For institution-scoped courses (`scope === 'institution'`), `isOwner || isInstructor` authorizes updates/module creation/grading even if the creator's `InstitutionMembership` in that institution was later `SUSPENDED` or `REMOVED` (once the user re-logs in for a fresh `tokenVersion`).
* **Proposed Minimal Fix:** When `course.scope === 'institution' && course.institutionId` and caller is not a platform admin, also require an active `INSTITUTION_TEACHER` or `INSTITUTION_ADMIN` membership in `course.institutionId`.

### Issue 3 (Low/Medium — Canonical Role Usability): `validateInvite` Rejects `INSTITUTION_TEACHER` & `INSTITUTION_MODERATOR`
* **Location:** `server/src/modules/identity/validators/authValidators.js` line 104 (`const allowedRoles = ['STUDENT', 'TEACHER', 'INSTITUTION_ADMIN'];`).
* **Details:** `InstitutionMembership` accepts canonical `INSTITUTION_TEACHER` and `INSTITUTION_MODERATOR`, but `POST /api/institutions/:institutionId/memberships/invite` still rejects those canonical values with `400`.
* **Proposed Minimal Fix:** Import `MEMBERSHIP_MODEL_ROLE_VALUES` from `server/src/modules/rbac/roles.js` in `authValidators.js`.

### Issue 4 (Low — Middleware Ordering & Query Input Hygiene):
* **`app.js` `institutionContext` Ordering (`server/src/app.js:40`):** Global `app.use(institutionContext)` runs before route-level `authenticate`, so `req.user` is `undefined` inside global `institutionContext` (`req.institution` resolves to `null` for `POST /api/courses` / `POST /api/exams` using only the `X-Institution-Id` header without body `institutionId`). Authorization still fails closed (`400 Institution ID required`), so it is not a bypass, though moving `institutionContext` after route auth or reading header explicitly would improve DX.
* **Query Param Type Validation (`courseService.js`, `examService.js`):** Explicit `typeof query.status === 'string'` and `mongoose.isValidObjectId(...)` guards on `query.institutionId` would cleanly convert malformed query arrays/objects into deterministic `400` errors instead of `403` / Mongoose cast edge cases.
* **Admin Nested Tenant Review Scope (`tenantDocumentController.js`, `userTenantController.js`):** Admin-only handlers (`verifyTenantDocument`, `rejectTenantDocument`, `updateTenantDocumentFile`, `updateMembershipStatus`, `updateMembershipRole`, `deleteMembership`) do not assert `doc.tenantId === req.scopedTenantId` when invoked via `/api/tenants/:tenantId/...` (already gated by `requirePlatformAdmin`).

### Security Concerns / Operational Notes
* **`Membership` Re-invitation (`membershipService.inviteMember` lines 105–109):** Updating an existing non-`ACTIVE` membership (`INVITED`/`COMPLETED`/`REMOVED`) to `INVITED` only allows re-acceptance by the invited user; safe, though `inviteMember` should ensure it cannot overwrite an `ACTIVE` membership (already guarded at line 100).
* **Dual Multi-Tenancy UX:** `Institution`+`InstitutionMembership` and `Tenant`+`UserTenant` remain separate collections; cross-tenant leakage between them is prevented, but future modules/UI must consistently target `Institution` for core platform features.

---

## 4. Files Reviewed

* **Git / Config / Package:** `.env.example`, `server/package.json`, `server/src/app.js`
* **RBAC Module & Middleware:** `server/src/modules/rbac/{roles.js,permissions.js,rbacService.js,sessionSecurity.js,tenantAuthorization.js,bootstrapOwner.js,index.js}`, `server/src/middleware/{rbacMiddleware.js,authMiddleware.js,roleMiddleware.js,institutionAuthMiddleware.js,institutionContext.js}`
* **Identity & Seeds:** `server/src/modules/identity/{index.js,models/User.js,models/InstitutionMembership.js,controllers/authController.js,controllers/membershipController.js,services/authService.js,services/membershipService.js,routes/authRoutes.js,routes/institutionRoutes.js,validators/authValidators.js}`, `server/src/utils/tokenUtils.js`, `server/src/scripts/{seedDevData.js,seedCodingProblems.js,bootstrapPlatformOwner.js}`
* **Tenant / Document Verification:** `server/src/routes/{tenantRoutes.js,userTenantRoutes.js,tenantDocumentRoutes.js,customFieldRoutes.js,customFieldValueRoutes.js,documentVerificationHistoryRoutes.js}`, `server/src/controllers/{customFieldValueController.js,tenantDocumentController.js,userTenantController.js}`, `server/src/services/userTenantService.js`
* **Learning & Coding:** `server/src/modules/learning/{index.js,utils/learningAuth.js,routes/courseRoutes.js,routes/examRoutes.js,routes/lessonRoutes.js,routes/assignmentRoutes.js,routes/assignmentSubmissionRoutes.js,routes/questionBankRoutes.js,routes/attemptsRoutes.js,routes/index.js,controllers/assignmentController.js,controllers/lessonController.js,services/courseService.js,services/lessonService.js,services/examService.js,services/assignmentService.js,services/questionBankService.js,services/enrollmentService.js}`, `server/src/modules/coding/services/{problemService.js,submissionService.js}`, `server/src/modules/coding/routes/codingRoutes.js`
* **Tests & Docs:** `server/tests/rbac.test.js`, `docs/security/{RBAC_AUDIT.md,RBAC_ARCHITECTURE.md,ROLE_PERMISSION_MATRIX.md}`

---

## 5. Fresh Verification Results & Test Quality Check

* **Real Middleware & DB Execution:** Confirmed that `server/tests/rbac.test.js` (and existing `identity.test.js`, `learning.test.js`, `coding.test.js`, `codingProblemBank.test.js`) issues real HTTP requests via Supertest through `server/src/app.js`, executing live Express middlewares (`authenticate`, `requirePlatformRole`, `requireInstitutionAccess`, `authorizeInstitution`, `roleMiddleware`) against real MongoDB collections with zero mocked authorization functions.
* **Backend Test Suite (`npm --prefix "D:\Sem 7\Capstone\SpaceOne\server" test`):**
  * **Passed: 65 / 65** across **7 / 7 suites** (`fail: 0`, `cancelled: 0`, `skipped: 0`, `duration_ms: 260987.9858`):
    * `Module 1: Identity, Authentication & User Management Tests`: **19 / 19**
    * `Module 2: Learning & Assessment Management Tests`: **10 / 10**
    * `Module 3: Coding & Competitive Programming API & Security Integration Tests`: **7 / 7**
    * `Module 3: 20-Question Coding Bank, Seeder & End-to-End Execution Suite`: **7 / 7**
    * `Module 3 Quota Foundation: Single Authoritative Ledger & Fault-Injection Suite`: **8 / 8**
    * `Stage 2 & 3: Central RBAC, Multi-Tenancy, Security Fixes & Token Invalidation`: **11 / 11**
    * `Tenant Service Tests (mydv)`: **3 / 3**
* **Frontend Lint (`npm --prefix "D:\Sem 7\Capstone\SpaceOne\client" run lint`):**
  * Exited `0` (**0 errors**, 7 pre-existing warnings in 30 files).
* **Frontend Production Build (`npm --prefix "D:\Sem 7\Capstone\SpaceOne\client" run build`):**
  * Exited `0` (`89 modules transformed`, built in `646ms`).

---

## 6. Outstanding Risks & OAuth Integration Readiness

### Outstanding Risks
1. **Uncommitted Working Tree:** All Stage 2 & Stage 3 changes remain uncommitted on `develop`.
2. **Issues #1–#3 above** (`GET /api/lessons/:lessonId` missing `optionalAuthenticate`, removed institution teacher retaining `ownerId` course write access, `validateInvite` missing canonical roles) should be patched before shipping Module 2/Learning edits to end users.
3. **Audit Logging:** `bootstrapOwner.js` emits structured console + event-bus audit records (`rbac.owner.bootstrapped`), whereas a persistent Mongo `AuditLog` collection is not yet implemented (planned alongside Admin APIs / Stage 5+ security hardening).

### Readiness for Google & GitHub OAuth Integration (Stage 5)
**Verdict: Ready to proceed with Stage 5 OAuth (after applying the small fixes for Issues #1–#3, either before or alongside Stage 5), noting these Stage 5 schema prerequisites:**
* Central role normalization (`USER` -> `INDIVIDUAL_USER`), `tokenVersion` revocation, `isEmailVerified`, single `authenticate` middleware, and `PLATFORM_OWNER_EMAIL` owner bootstrap are in place and do not conflict with OAuth.
* As expected from strict Stage 2/3 scoping, `User.passwordHash` currently still has `required: [true, 'Password hash is required']` (`server/src/modules/identity/models/User.js:31`) and `authProviders` is not yet on `User`. Stage 5 should add `authProviders`, relax `passwordHash` requirement *only* when `authProviders.length > 0`, guard `comparePassword`/`changePassword` for passwordless OAuth users, and strictly enforce verified-email checks before linking Google/GitHub identities.

---

## 7. Pre-Stage 5 Remediation Status (Completed)

All Issues #1–#4 identified in Section 3 above have been remediated prior to/alongside Stage 4 & Stage 5 OAuth integration:

1. **Issue #1 Resolved:** Mounted `optionalAuthenticate` on `GET /api/lessons/:lessonId` in `server/src/modules/learning/routes/lessonRoutes.js` so authenticated institution members and draft course instructors are populated into `req.user`.
2. **Issue #2 Resolved:** Added `assertCourseWritePermission` in `server/src/modules/learning/utils/learningAuth.js` and wired it across `courseService.js` (`updateCourse`, `addModule`), `lessonService.js`, and `assignmentService.js` so `ownerId`/`instructors` on `institution`-scoped courses must also maintain active `INSTITUTION_TEACHER` or `INSTITUTION_ADMIN` membership in that institution.
3. **Issue #3 Resolved:** Updated `validateInvite` in `server/src/modules/identity/validators/authValidators.js` to accept `MEMBERSHIP_MODEL_ROLE_VALUES` (including canonical `INSTITUTION_TEACHER` and `INSTITUTION_MODERATOR`).
4. **Issue #4 Resolved:** Added strict string/ObjectId type checks on `status` and `institutionId` query filters in `learningAuth.js`, resolved `X-Institution-Id` headers reliably inside `courseController.js`, `examController.js`, and `questionBankController.js`, and enforced `req.scopedTenantId` matching across admin review/mutation handlers in `tenantDocumentController.js` and `userTenantController.js`.
