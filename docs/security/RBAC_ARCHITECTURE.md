# SpaceOne — Central RBAC Architecture (Stage 2 & Stage 3)

> **Status:** Implemented (Stage 2 Role Architecture + Stage 3 Backend RBAC, Endpoint Hardening & Token Invalidation)
> **Scope:** Platform & Institution Authorization, Multi-Tenancy Compatibility, Session Invalidation, Secure Platform Owner Bootstrap

---

## 1. Architectural Overview

SpaceOne enforces server-side, database-backed Role-Based Access Control (RBAC) anchored around one central module (`server/src/modules/rbac/`) and a single reusable enforcement middleware layer (`server/src/middleware/rbacMiddleware.js`).

Key principles:
1. **Strict Scope Separation:** Platform-level administrative roles (`PLATFORM_SUPER_ADMIN`, `PLATFORM_ADMIN`, `PLATFORM_SUPPORT`) and institution-scoped roles (`INSTITUTION_ADMIN`, `INSTITUTION_TEACHER`, `INSTITUTION_MODERATOR`, `STUDENT`) are modeled and evaluated in separate scopes.
2. **Baseline Identity Isolation:** `INDIVIDUAL_USER` (and normalized legacy `USER`) is treated strictly as an unprivileged baseline identity state (`canonicalPlatformRole: null`), never granting platform administrative or instructor privileges.
3. **Database-First Verification:** Authentication (`authenticate` in `server/src/middleware/authMiddleware.js`) re-loads the live `User` document on every protected request, verifies `status === 'ACTIVE'` and `tokenVersion`, and attaches canonical state. Institution/tenant access checks query active `InstitutionMembership` or `UserTenant` records in MongoDB rather than trusting JWT role arrays or client-supplied headers/query parameters.
4. **Fail-Closed Design:** Unrecognized role strings normalize to `null` and grant zero permissions. Nested multi-tenant URL parameters (`/:tenantId/...`) bind `req.scopedTenantId` and reject cross-tenant parameter mismatches.

---

## 2. Canonical Role Hierarchy & Legacy Normalization

Defined in `server/src/modules/rbac/roles.js`:

### 2.1 Platform-Level Roles
| Role | Rank | Intended Scope |
| :--- | :--- | :--- |
| `PLATFORM_SUPER_ADMIN` | 30 | Full platform governance, admin management, owner bootstrap target, coding & learning full access |
| `PLATFORM_ADMIN` | 20 | Platform operations, tenant/institution lifecycle, global coding bank & quota ledger, user management |
| `PLATFORM_SUPPORT` | 10 | Read-only platform support/audit visibility and community moderation (cannot modify quotas, create institutions, or escalate privileges) |

### 2.2 Baseline Account Type
* `INDIVIDUAL_USER` (normalized target for legacy `User.platformRole: 'USER'`): Standard global learner account able to enroll in global courses, attempt global exams, and run/submit coding challenges.

### 2.3 Institution-Level Roles
| Role | Rank | Intended Scope |
| :--- | :--- | :--- |
| `INSTITUTION_ADMIN` | 40 | Full management within assigned institution/tenant (memberships, custom fields, document review, courses, exams, problems) |
| `INSTITUTION_TEACHER` | 30 | Course, module, lesson, assignment, question bank, exam, and draft institution coding problem authoring within assigned institution (plus verified instructor global course creation) |
| `INSTITUTION_MODERATOR` | 20 | Institution content moderation, draft review, and document verification inspection (`tpo` equivalent) |
| `STUDENT` | 10 | Standard institution learner access within active institution memberships |

### 2.4 Non-Destructive Legacy Role Mapping
| Persisted Collection & Value | Normalized Canonical Value | Notes |
| :--- | :--- | :--- |
| `User.platformRole = 'USER'` | `INDIVIDUAL_USER` | Preserved default on `User` schema for registration/API compatibility; zero elevated rights |
| `InstitutionMembership.role = 'TEACHER'` | `INSTITUTION_TEACHER` | Legacy Module 1/2/3 seed and test memberships remain valid without breaking writes |
| `UserTenant.role = 'student'` | `STUDENT` | Mapped onto institution learner capability set |
| `UserTenant.role = 'faculty'` | `INSTITUTION_TEACHER` | Mapped onto instructor capability set inside `tenantId` |
| `UserTenant.role = 'tpo'` | `INSTITUTION_MODERATOR` | Mapped onto reviewer/placement moderator capability set inside `tenantId` |
| `UserTenant.role = 'tenantAdmin'` | `INSTITUTION_ADMIN` | Mapped onto tenant admin capability set inside `tenantId` |

---

## 3. Dual Multi-Tenancy Strategy (`Institution` vs `Tenant`)

Both multi-tenancy models identified during Stage 1 remain preserved non-destructively:

| Stack | Models | Primary Consumers | Authorization Integration |
| :--- | :--- | :--- | :--- |
| **Core Platform Institutions** | `Institution`, `InstitutionMembership` | Modules 1 (`identity`), 2 (`learning`), 3 (`coding`), React client | Checked by `requireInstitutionRole`, `requireInstitutionAccess`, `authorizeInstitution`, `institutionContext`, `learningAuth.js`, `problemService.js` |
| **Tenant & Document Verification** | `Tenant`, `UserTenant`, `TenantDocument`, `DocumentType`, `DocumentVerificationHistory`, `CustomField`, `CustomFieldValue` | Legacy/merged `server/src/controllers/*` & `routes/*` (`tenant*`, `custom-field*`, `memberships`) | Checked by `tenantAuthorization.js`, `roleMiddleware.js` (`requireTenantMembership`, `requireTenantRole`), `tenantRoutes.js` sub-router scoping |

### Compatibility & Future Migration Strategy
* **Non-Destructive Coexistence (Current Stage):** Neither collection is dropped or merged automatically, preserving 100% of existing documents and IDs. `rbacService.js` exposes both `institutionScopes` and `tenantScopes` in `getEffectiveAuthorizationContext(user)` (`/api/auth/me`). Cross-entity spoofing is prevented by keeping ID lookups collection-specific (`InstitutionMembership` for `institutionId`, `UserTenant` for `tenantId`) and validating `req.scopedTenantId` on nested `/:tenantId/...` mounts (`mergeParams: true`).
* **Planned Future Unification Path (Requires Explicit Migration Approval):**
  1. Introduce optional `legacyTenantId` linkage or backfill script mapping each `Tenant` record 1:1 with `Institution`.
  2. Dual-write membership transitions for new `UserTenant` rows into `InstitutionMembership`.
  3. Re-point document verification & custom-field routes once UI consumers migrate, after full backup verification.
  * **Rollback Strategy:** Because schema changes in Stage 2/3 are strictly additive (`tokenVersion`, `isEmailVerified`, expanded role enums keeping `'USER'` and `'TEACHER'`), rolling back code does not orphan existing documents.

---

## 4. Central Enforcement & Token/Session Security

### 4.1 Middleware Primitives (`server/src/middleware/rbacMiddleware.js`)
* `requirePlatformRole(...roles)` — Strictly validates `User.platformRole` using platform role hierarchy.
* `requireInstitutionRole(...roles)` — Validates active `InstitutionMembership` or `UserTenant` role inside request scope (`institutionId`, `tenantId`, or `X-Institution-Id`), allowing `PLATFORM_ADMIN` / `PLATFORM_SUPER_ADMIN` unless `allowPlatformAdmin: false`.
* `requireInstitutionAccess(options)` — Validates active membership in the target institution/tenant (or platform admin / optional platform support read).
* `requireRole(...roles)` — Scoped role guard supporting normalized platform + institution/tenant roles while enforcing target scope when supplied.
* `requirePermission(...permissions)` — Evaluates fine-grained `PERMISSIONS` from `ROLE_PERMISSIONS`.
* `requireOwnership(resolveResource, options)` — Prevents IDOR by validating resource ownership (with optional platform/institution admin override).

### 4.2 Token Version Invalidation (`server/src/modules/rbac/sessionSecurity.js`)
* `User.tokenVersion` (Number, default `0`) is embedded in JWT access tokens (`generateAccessToken` in `server/src/utils/tokenUtils.js`).
* `authenticate` and `optionalAuthenticate` reject tokens whose `decoded.tokenVersion` does not match the live `user.tokenVersion` in MongoDB (`401 Session invalidated. Please log in again.`).
* `invalidateUserAuthorization(userId, reason)` atomically increments `tokenVersion` and revokes active `RefreshSession` documents on:
  * Password change / reset / logout-all (`authService.logoutAllSessions`)
  * Global user suspension/deactivation (`identityFacade.setUserStatus`)
  * Platform role updates (`identityFacade.setUserPlatformRole`)
  * Institution membership status revocation (`membershipService.updateMemberStatus` when `newStatus !== 'ACTIVE'`)
  * `UserTenant` role change, non-active status transition, or deletion (`userTenantService`)
  * Platform owner bootstrap promotion (`bootstrapOwner.js`)

---

## 5. Secure Platform Owner Bootstrap

Hardcoded administrative seeding (`admin@spaceone.edu` / `Password123!`) has been removed from `server/src/scripts/seedDevData.js`, and `seedDevData.js` now rejects execution when `NODE_ENV === 'production'`. `seedCodingProblems.js` no longer mints a synthetic `PLATFORM_ADMIN` account when invoked without an owner.

Operator bootstrap is handled exclusively via:
* Service: `bootstrapPlatformOwner` in `server/src/modules/rbac/bootstrapOwner.js`
* CLI: `node server/src/scripts/bootstrapPlatformOwner.js` (configured via `PLATFORM_OWNER_EMAIL` in `.env`)

Safety guarantees:
1. Requires an explicit `PLATFORM_OWNER_EMAIL`.
2. Refuses missing/unknown accounts (never creates default passwords).
3. Refuses suspended/deactivated (`status !== 'ACTIVE'`) or unverified (`!isEmailVerified && !emailVerifiedAt`) accounts.
4. Idempotent (`action: 'unchanged'` if already `PLATFORM_SUPER_ADMIN`).
5. Increments `tokenVersion`, revokes prior sessions, and emits an auditable `rbac.owner.bootstrapped` event/log with zero secret disclosure.

---

## 6. Persistent Audit Logging, Administration APIs & Frontend RBAC (Stages 6 & 7)

* **Append-Only Security Audit Log (`server/src/modules/rbac/models/AuditLog.js`, `auditService.js`):**
  * Records registrations, logins, failed logins (`FAILURE`), logout-all sessions, email verifications, OAuth logins/linkings/unlinkings, platform role changes, account suspensions/reactivations, membership invitations/status/role updates, and platform owner bootstraps.
  * Automatically strips sensitive fields (`/password|secret|token|authorization|cookie|code|hash/i`) from metadata via `sanitizeAuditMetadata`.
* **Protected Administration Endpoints (`server/src/modules/rbac/routes/adminRoutes.js`, mounted at `/api/v1/admin` & `/api/admin`):**
  * Platform user listing/detail (`PLATFORM_SUPPORT`+), role updates requiring `{ confirm: true }` (`PLATFORM_ADMIN`/`PLATFORM_SUPER_ADMIN` with hierarchy & self-modification guards), account status updates (`PLATFORM_ADMIN`/`PLATFORM_SUPER_ADMIN`), institution membership listing & role changes (`INSTITUTION_ADMIN`), permission matrix inspection, and platform audit log queries (`PLATFORM_SUPPORT`+ with `platform:view_audit_logs`).
* **Frontend RBAC Integration (`client/src/`):**
  * `constants/rbac.js` mirrors canonical platform/institution roles, normalization, and permission keys; `AuthContext.jsx` consumes live `data.rbac` payloads from backend auth endpoints; `hooks/usePermission.js` & `hooks/useRole.js` evaluate scoped permissions; `PermissionGuard.jsx`, `RoleGuard.jsx`, and `ProtectedRoute.jsx` enforce UI/route gating cleanly without trusting frontend state for security (`ForbiddenPage.jsx`, `UnauthorizedPage.jsx`, `OAuthCallbackPage.jsx`, `AdminDashboardPage.jsx`).
