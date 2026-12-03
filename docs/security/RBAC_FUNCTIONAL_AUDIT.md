# SpaceOne — RBAC & Administration Functional Security Audit

**Branch:** `develop`  
**Audit Scope:** Verification of centralized RBAC enforcement, Super Admin wildcard invariants, tenant isolation, session revocation, audit sanitization, and secret non-leakage across the Platform Administration Center.

## 1. Five Core Verification Scenarios

| # | Scenario | Enforced Mechanism | Expected & Verified Result |
|---|---|---|---|
| 1 | `PLATFORM_SUPER_ADMIN` accesses all implemented administration sections | Central wildcard in `rbacService.hasPermission()` + `PLATFORM_ROLE_HIERARCHY` | **200 Allowed** across all 23 admin GET endpoints; suspended Super Admin denied (`false` / `403`) |
| 2 | `PLATFORM_SUPPORT` attempts to change a user's role or suspend an account | `requirePlatformRole('PLATFORM_ADMIN', 'PLATFORM_SUPER_ADMIN')` + `requirePermission('users:manage_roles' / 'users:suspend')` | **403 Forbidden** |
| 3 | `INSTITUTION_ADMIN` (Inst A) attempts to read/edit Inst B or add Inst B members | `requireRole(..., { requireExplicitScope: true })` + `requireInstitutionRole('INSTITUTION_ADMIN')` + live `InstitutionMembership` check | **403 Forbidden** |
| 4 | `INSTITUTION_TEACHER` A2 attempts to edit Teacher A1's private course or coding problem draft | Owner & instructor scope enforcement in Learning & Coding services | **403 Forbidden** |
| 5 | `STUDENT` or `INDIVIDUAL_USER` calls any `/api/v1/admin/*` API directly | `requirePlatformRole` / `requireRole` / `requirePermission` fail-closed guards | **403 Forbidden** (`401` if unauthenticated) |

## 2. Security Safeguards Verified

- **Backend-First Authorization:** Every route in `adminRoutes.js` validates JWT, live DB user status, `tokenVersion`, role, permission, and ObjectId independently of frontend guards.
- **No Sensitive Field Leaks:**
  - User details omit `passwordHash`, raw OAuth `providerUserId`, OTP hashes, and tokens.
  - Session endpoints explicitly exclude `tokenHash` and `replacedByTokenHash`.
  - Coding admin overview explicitly projects out `testCases` (hidden tests) and `referenceSolutions`.
  - Assessment admin overview explicitly strips `correctAnswer` and `answerKey`.
  - Integrations endpoint reports configuration booleans and non-secret metadata only; never exposes `GOOGLE_CLIENT_SECRET`, `GITHUB_CLIENT_SECRET`, `SMTP_PASS`, or `ONLINECOMPILER_API_KEY`.
- **Append-Only Audit Trail:** `AuditLog` exposes only `GET /audit-logs` and `GET /audit-logs/:auditId` (no `PUT`, `PATCH`, or `DELETE` routes; `DELETE` returns `404`), and `sanitizeAuditMetadata()` strips keys matching `/password|secret|token|authorization|cookie|code|hash/i`.
- **Rate Limiting:** Sensitive administrative mutation endpoints are protected by `adminMutationLimiter` (`express-rate-limit`).

## 3. Known Limitations & Future Hardening
- Community Moderation, Hackathons & Events, and Career Passport have no backend collections yet and intentionally render `Coming Soon` states rather than mock data.
- Custom role creation/editing is intentionally deferred; the 8 predefined system roles are read-only governed in this release.
- Environment variables (OAuth secrets, SMTP credentials, OnlineCompiler API key) must remain managed on the server host and are not editable from the browser UI.
