# SpaceOne — Centralized Platform Administration, Unified Authentication & Organization Management Architecture Audit

**Audit Date:** 2026-12-07  
**Branch:** `develop`  
**Stack:** React + JavaScript (Vite), Node.js, Express, MongoDB + Mongoose

---

## 1. Executive Summary

SpaceOne already has a strong **centralized RBAC core** (`server/src/modules/rbac/`) paired with an **Identity & Session module** (`server/src/modules/identity/`), a **Recruitment & Talent Marketplace module** (`server/src/modules/recruitment/`), and standalone **Admin / Institution / Recruiter UI shells**.

Rather than introducing a second RBAC engine or duplicate auth portal, all requirements in Phases 1–10 can be cleanly delivered by extending the existing centralized architecture and closing the concrete gaps identified below.

---

## 2. Current Role & Permission Structure

### Backend (`server/src/modules/rbac/roles.js` & `permissions.js`)
- **Platform Roles:** `PLATFORM_SUPER_ADMIN`, `PLATFORM_ADMIN`, `PLATFORM_SUPPORT`
- **Institution / Organization Roles (`InstitutionMembership.role`):** `INSTITUTION_ADMIN`, `INSTITUTION_TEACHER`, `INSTITUTION_MODERATOR`, `STUDENT` (plus backward-compatible legacy normalization for `TEACHER`, `student`, `faculty`, `tpo`, `tenantAdmin`)
- **Recruiter Roles (`RecruiterMembership.role`):** `RECRUITER_ADMIN`, `RECRUITER` (already defined in `RECRUITER_ROLES` and checked per organization via `RecruiterMembership` — no new duplicate role keys needed)
- **Individual Role (`User.platformRole`):** `INDIVIDUAL_USER` (and legacy `'USER'`, normalized cleanly to `INDIVIDUAL_USER` without platform privilege)
- **Permission Registry (`permissions.js`):** 90+ domain permissions with structured `PERMISSION_METADATA` (label, description, module, scope, sensitivity, apiRoutes) and `ROLE_PERMISSIONS`.
- **RBAC Evaluation (`rbacService.js`):** Evaluates platform roles, institution memberships, recruiter organization memberships, and `User.grantedPermissions` overrides. `PLATFORM_SUPER_ADMIN` automatically passes every permission check via wildcard.

### Audit Findings & Gaps (RBAC & Visibility)
1. **Frontend Recruiter Onboarding Leak (`client/src/components/Sidebar.jsx` & `App.jsx`):**
   - `Sidebar.jsx` (lines 231–244) renders `"For Recruiters"` (`/recruiter/onboarding`) for **every** authenticated user lacking a recruiter scope — including `INDIVIDUAL_USER`, `STUDENT`, and `INSTITUTION_TEACHER`.
   - `/recruiter/onboarding` in `App.jsx` is mounted inside generic `<ProtectedRoute />` without role gating.
2. **Granular Permission Overrides Lack Revocation & Custom-Only Mode (`User.js`, `rbacService.js`, `adminUserService.js`):**
   - `User` currently has `grantedPermissions: [String]` only. There is no `revokedPermissions` or `permissionMode` (`ROLE_DEFAULT` vs `CUSTOM_ONLY`), nor a Super Admin API/UI to assign/revoke granular permissions independently of a predefined role template.
   - `PLATFORM_ADMIN` currently receives almost all platform permissions by default via `ROLE_PERMISSIONS.PLATFORM_ADMIN`, without a way for Super Admin to provision a restricted Admin A vs Admin B via `CUSTOM_ONLY` or explicit revocations.
3. **Last Active Super Admin Guard Missing on Role/Suspend/Status Transitions:**
   - While `assertCanManageTargetUser` blocks self-modification and protects admins from non-Super-Admins, an explicit guard preventing demotion, suspension, deactivation, or deletion of the **last active `PLATFORM_SUPER_ADMIN`** should apply uniformly across all user lifecycle mutations.
4. **Missing Explicit Global Data Governance Permissions:**
   - Need `users:manage_permissions`, `institutions:review_applications`, `platform:global_data_read`, and `platform:global_data_manage` registered centrally and mirrored in `client/src/constants/rbac.js`.

---

## 3. Existing Organization & Institution Management

- **Models:**
  - `Institution` (`server/src/modules/identity/models/Institution.js`) with `name`, `slug`, `institutionType`, `status` (`ACTIVE`, `INACTIVE`, `SUSPENDED`), `verificationStatus` (`PENDING`, `VERIFIED`, `REJECTED`), `approvedAt`, `approvedBy`, `suspendedAt`, `suspensionReason`.
  - `InstitutionMembership` (`server/src/modules/identity/models/InstitutionMembership.js`) mapping `(userId, institutionId, role, status)` with uniqueness index.
  - Legacy `Tenant`, `UserTenant`, `TenantDocument`, `DocumentVerificationHistory`, `CustomField` handled by `adminInstitutionService.js`.
- **Gaps Identified:**
  1. **No Public Organization Application Model or Onboarding Flow:** Organizations cannot submit a public onboarding application (`PENDING` -> `UNDER_REVIEW` -> `APPROVED` / `REJECTED` / `SUSPENDED`) separated from active tenants (`Institution`).
  2. **No Automated Admin Provisioning & Invitation on Approval:** Approving an organization currently only updates an existing `Institution`'s `verificationStatus`. It does not create an active tenant from an application, provision its `INSTITUTION_ADMIN`, or issue a secure password-setup invite email.
  3. **Manual Creation Lacks Optional First Admin & Contact Metadata:** Super Admin cannot create an organization + its first `INSTITUTION_ADMIN` + contact/domain metadata in one unified operation.

---

## 4. Existing Authentication & Session Architecture

- **Endpoints (`identity/routes/authRoutes.js` & `authService.js`):**
  - Email/password register & login, JWT access tokens (short-lived, stateless verify + DB `tokenVersion`/`status` check in `authMiddleware.js`), opaque `RefreshSession` rotation (`family` reuse detection, HttpOnly `Path=/api` cookie), `VerificationToken` HMAC-SHA256 email OTPs & SHA-256 password resets, Google OAuth 2.0 + GitHub OAuth 2.0 (`oauthService.js`).
- **Gaps Identified:**
  1. **No Organization-Assisted Flow Inside Unified Login:** Users cannot look up an active organization by code/domain inside `/login` (`LoginPage.jsx`) or establish an active organization context (`activeInstitutionId` / `X-Institution-Id`) seamlessly on sign-in.
  2. **No Secure Account Setup Flow for Admin-Provisioned Accounts:** `VerificationToken.purpose` only supports `EMAIL_VERIFICATION` and `PASSWORD_RESET`, lacking `ACCOUNT_SETUP` for manually provisioned admins/staff/students invited without sharing plaintext passwords.

---

## 5. Platform-Wide Audit Logging & Global Data Management

- **`AuditLog.js` (`rbac/models/AuditLog.js`):** Currently tracks `actorId`, `targetUserId`, `action`, `institutionId`, `ipAddress`, `status`, `metadata`, `createdAt`. Missing `actorRole`, `targetEntityType`, `targetEntityId`, `correlationId`, and Mongoose pre-hooks enforcing append-only immutability.
- **Global Data Oversight (`adminModuleService.js`):** Covers Courses, Exams, and Coding Problems/Submissions overview, but lacks unified Super Admin inspection/archival APIs and UI across Users, Organizations, Enrollments, Assignments, Recruiters, Career Passports, Integrations, and Audit Logs with strict secret stripping.

---

## 6. Database Changes & Backward Compatibility

1. **`User` (`identity/models/User.js`):** Add `revokedPermissions: [String]` (`default: []`) and `permissionMode: 'ROLE_DEFAULT' | 'CUSTOM_ONLY'` (`default: 'ROLE_DEFAULT'`). Existing users retain full default behavior.
2. **`VerificationToken` (`identity/models/VerificationToken.js`):** Add `'ACCOUNT_SETUP'` to `purpose` enum.
3. **`Institution` (`identity/models/Institution.js`):** Add optional `officialEmail`, `officialDomain`, `contactPersonName`, `contactEmail`, `contactPhone`, `address`, `country`. Existing documents remain valid.
4. **`OrganizationApplication` (`identity/models/OrganizationApplication.js` — NEW):** Stores public applications separately so unapproved applications never create active `Institution` tenants prematurely.
5. **`AuditLog` (`rbac/models/AuditLog.js`):** Add optional `actorRole`, `targetEntityType`, `targetEntityId`, `correlationId` plus append-only update/delete guards.

---

## 7. Security Risks & Protections

- **Privilege Escalation:** Reject non-Super-Admin attempts to create/modify admins, assign `platform:manage_admins`, assign permissions above actor scope, or modify own permissions. Enforce last-active-Super-Admin invariant.
- **Tenant Forgery:** Always validate `organizationId`/`organizationSlug` against active `Institution` + active `InstitutionMembership` in DB; suspended orgs and suspended users cannot authenticate.
- **Secret Exposure:** Strip `passwordHash`, `oauthCredentials`, `testCases`, `referenceSolutions`, `tokenHash`, `code`, and secret keys across all admin/global-data and audit payloads.
- **Frontend Auth Bypass:** Enforce every permission, role, status, and tenant guard in Express middleware (`authenticate`, `requirePlatformRole`, `requireInstitutionRole`, `requirePermission`).
