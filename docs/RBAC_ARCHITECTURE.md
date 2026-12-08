# SpaceOne Centralized RBAC Architecture

## 1. Core Design Principles
- **Single Source of Truth:** All platform, institutional, and recruitment roles and permission strings are defined canonically in `server/src/modules/rbac/roles.js` and `server/src/modules/rbac/permissions.js`, mirrored in `client/src/constants/rbac.js`.
- **Fail-Closed Backend Enforcement:** Every route enforces JWT authentication (`server/src/middleware/authMiddleware.js`) plus backend RBAC checks (`server/src/middleware/rbacMiddleware.js`) against live database user status, `tokenVersion`, and tenant membership scopes.
- **No Duplicate Engines:** Account governance, granular permission overrides, organization onboarding, and global data administration extend the single centralized `rbacService.js` engine rather than introducing parallel permission systems.

---

## 2. Role Hierarchy & Scopes

### Platform Roles
- `PLATFORM_SUPER_ADMIN`: Immutable wildcard platform authority (`ALL_PERMISSIONS`). Cannot have permissions downgraded or restricted via per-user permission overrides, and the **last active Super Admin** cannot be suspended, deleted, or demoted (`409`).
- `PLATFORM_ADMIN`: Standard platform administration permissions (`PLATFORM_ADMIN_PERMISSIONS`), including organization application review (`institutions:review_applications`). Explicitly barred from `platform:manage_admins`, `users:manage_permissions`, and `/admin/data` global data administration unless promoted.
- `PLATFORM_SUPPORT`: Operational read/support scope (`PLATFORM_SUPPORT_PERMISSIONS`).
- `USER` (canonical `INDIVIDUAL_USER`): Default learner/developer account. No access to admin center or recruiter portal unless granted scoped memberships.

### Scoped Tenant Roles
- **Institution (`InstitutionMembership`):** `INSTITUTION_ADMIN`, `PLACEMENT_HEAD`, `INSTITUTION_MODERATOR`, `INSTITUTION_TEACHER`, `STUDENT`.
  - `PLACEMENT_HEAD` is intentionally rank `0` in `INSTITUTION_ROLE_HIERARCHY` so `INSTITUTION_ADMIN` NEVER inherits placement-head recruitment privileges automatically, and `PLACEMENT_HEAD` never inherits institution-admin or platform-admin privileges.
- **Recruitment & Employer Organizations (`RecruiterMembership`):** `RECRUITER_ADMIN`, `RECRUITER`, `EMPLOYER_ADMIN`, `EMPLOYER_RECRUITER`, `EMPLOYER_VIEWER`.
  - `EMPLOYER_ADMIN`: Full direct employer company administration (`RECRUITER_ADMIN_PERMISSIONS` + `EMPLOYER_ORGANIZATION_*` + `EMPLOYER_TEAM_*` + `EMPLOYER_MEMBERSHIP_ASSIGN_ROLES` + `RECRUITMENT_UNPUBLISH`).
  - `EMPLOYER_RECRUITER`: Scoped company recruiter with opportunity/application access, expandable via explicit `assignedPermissions`.
  - `EMPLOYER_VIEWER`: Strictly read-only viewer (`employer.organization.view`, `employer.team.view`, `recruiter:opportunities_read`, `recruitment.view_applicants`, `recruitment.view_analytics`). Rejects all mutation requests with `403`.

### Recruitment & Employer Permission Keys
All 14 recruitment keys and 8 employer organization keys are registered centrally in `server/src/modules/rbac/permissions.js` and mirrored in `client/src/constants/rbac.js`:
- **Recruitment keys:** `recruitment.access`, `recruitment.view`, `recruitment.create`, `recruitment.edit`, `recruitment.publish`, `recruitment.unpublish`, `recruitment.close`, `recruitment.archive`, `recruitment.assign`, `recruitment.view_applicants`, `recruitment.manage_applications`, `recruitment.view_analytics`, `recruitment.manage_eligibility`, `recruitment.manage_all`
- **Employer keys:** `employer.organization.view`, `employer.organization.update`, `employer.organization.manage_settings`, `employer.team.view`, `employer.team.invite`, `employer.team.manage`, `employer.team.remove`, `employer.membership.assign_roles`
- `PLATFORM_SUPER_ADMIN`: holds all keys via wildcard.
- `PLATFORM_ADMIN`: receives **none** of these keys by default; access requires explicit per-user assignment (`grantedPermissions`).
- `PLACEMENT_HEAD`: receives institutional placement permissions (`recruitment.access` through `recruitment.manage_eligibility`, excluding `recruitment.manage_all`) strictly scoped to their active institution(s) via `requireRecruitmentAccess`.
- `RECRUITER`: receives read/application baseline permissions (`recruitment.access`, `recruitment.view`, `recruitment.view_applicants`, `recruitment.manage_applications`); `recruitment.create`, `recruitment.edit`, `recruitment.publish`, etc., require explicit assignment and are enforced per owned/assigned opportunities within their `RecruiterOrganization`.
- `INSTITUTION_ADMIN`, `PLATFORM_SUPPORT`, `INSTITUTION_TEACHER`, `INSTITUTION_MODERATOR`, `STUDENT`, `INDIVIDUAL_USER`: receive **no** recruiter management access by default.

---

## 3. Granular Permission Resolution Model
`User` documents store:
- `permissionMode`: `'ROLE_DEFAULT'` (default) or `'CUSTOM_ONLY'`
- `grantedPermissions`: `[String]`
- `revokedPermissions`: `[String]`

Effective permission evaluation in `rbacService.getPlatformPermissions(user)`:
1. If `user.platformRole === 'PLATFORM_SUPER_ADMIN'`, return `[...ALL_PERMISSIONS]`.
2. Compute base permissions:
   - If `permissionMode === 'CUSTOM_ONLY'`, base = `[]`.
   - Else (`'ROLE_DEFAULT'`), base = template permissions for `canonicalPlatformRole`.
3. Union `base` with `grantedPermissions`.
4. Subtract `revokedPermissions`.
5. Filter out Super-Admin escalation keys (`platform:manage_admins`, `users:manage_permissions`) for any non-Super-Admin account.

---

## 4. Session & Cache Invalidation
- Changing a user's `platformRole`, `status`, `permissionMode`, `grantedPermissions`, or `revokedPermissions` increments `user.tokenVersion`, revokes active `RefreshSession` rows, and invalidates cached authorization state via `invalidateUserAuthorization(userId)`.
- Access tokens with stale `tokenVersion` fail verification in `authMiddleware.js` with `401`.

---

## 5. Immutable Append-Only Audit Trail
- `AuditLog` (`server/src/modules/rbac/models/AuditLog.js`) captures `actorId`, `actorRole`, `targetUserId`, `targetEntityType`, `targetEntityId`, `institutionId`, `action`, `status`, `before`, `after`, `reason`, `correlationId`, `ipAddress`, and `metadata`.
- Mongoose `pre` hooks block `updateOne`, `updateMany`, `findOneAndUpdate`, `replaceOne`, `deleteOne`, `deleteMany`, `findOneAndDelete`, and `findOneAndRemove`.
- Global Data Management (`adminGlobalDataService.js`) explicitly blocks status changes and deletions on the `audit-logs` domain (`403 AUDIT_LOG_IMMUTABLE`).
