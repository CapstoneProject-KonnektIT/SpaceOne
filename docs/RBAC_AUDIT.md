# SpaceOne RBAC Security & Governance Audit

## 1. Portal Visibility & Navigation Isolation
- **Strict "For Recruiters" Access Control:** `client/src/components/Sidebar.jsx` and `client/src/App.jsx` grant access to `"For Recruiters"` (`/recruiter`) strictly to `PLATFORM_SUPER_ADMIN`, `PLACEMENT_HEAD`, `RECRUITER`, `RECRUITER_ADMIN`, and accounts (`PLATFORM_ADMIN`, `INSTITUTION_ADMIN`) with explicitly granted `recruitment.access` / `recruitment.manage_all`.
- **Default Denial Verified:** `INDIVIDUAL_USER`, `STUDENT`, `INSTITUTION_TEACHER`, `INSTITUTION_MODERATOR`, `PLATFORM_SUPPORT`, and ungranted `PLATFORM_ADMIN` / `INSTITUTION_ADMIN` are denied both navigation visibility and `/recruiter` / `/recruiter/onboarding` routes as well as all `/api/v1/recruitment/recruiter/*` backend endpoints (`403`).
- **Separate Student Discovery Experience:** Student-facing `"Careers"` links (`/careers/opportunities`, `/careers/applications`, etc.) remain separate. Public/student opportunity listing (`listPublicOpportunities`) and application (`applyToOpportunity`) validate live database eligibility (`minCgpa`, `eligibleCourses`, `eligibleDepartments`, `eligibleGraduationYears`, `eligibleOrganizations`, `applicationOpenDate`, `applicationDeadline`), ensuring institution-restricted campus opportunities remain invisible and un-applicable to individual users and students from non-eligible institutions.
- **Management Group Gating:** Sidebar `"Management"` section renders strictly when `canAccessRecruitmentPortal || hasInstAdminScope || isPlatformPrivileged || canManageDocuments`.

## 2. Privilege Escalation & Super Admin Protections
- **Last Super Admin Guard:** `assertNotLastActiveSuperAdmin` (`server/src/modules/identity/index.js`) blocks suspending, deactivating, deleting, or demoting the final active `PLATFORM_SUPER_ADMIN` across `adminUserService.js`, `identityFacade.setUserStatus`, `setUserPlatformRole`, and `adminGlobalDataService.js`.
- **Granular Permission Escalation Guard:** `rbacService.getPlatformPermissions` and `adminUserService.updateUserPermissions` block non-Super-Admins from invoking `/api/v1/admin/users/:userId/permissions`, block self-modification, block modifying `PLATFORM_SUPER_ADMIN` accounts, and reject granting `platform:manage_admins` or `users:manage_permissions`.

## 3. Unified Login & Multi-Tenant Isolation
- **Single Login Portal (`/login`):** Consolidated without creating duplicate `/org-login` pages.
- **Organization Scope Enforcement:** `authService.loginUser` with `organizationSlug` or `organizationId` verifies the organization exists (`404`), is `ACTIVE` (`403 ORGANIZATION_SUSPENDED` when suspended), and verifies active `InstitutionMembership` (`403 ORGANIZATION_MEMBERSHIP_REQUIRED`).
- **Password-Free Account Setup:** `ACCOUNT_SETUP` single-use hashed `VerificationToken` records expire cleanly, mark `usedAt` upon completion in `completeAccountSetup`, verify email, and promote any `INVITED` memberships to `ACTIVE`.

## 4. Hybrid Organization Onboarding Verification
- Public academic submissions (`POST /api/v1/institutions/applications`) and direct employer applications (`POST /api/v1/recruitment/employer/applications`) are rate-limited (`authRateLimiter`), validate against existing domains/emails (`409`), and **never auto-create active tenants**.
- Direct employers require corporate email OTP verification (`VerificationToken` purpose `EMPLOYER_EMAIL_OTP`) and explicitly reject third-party recruitment agencies (`400`).
- Only `PLATFORM_ADMIN` / `PLATFORM_SUPER_ADMIN` with `institutions:review_applications` (for institutions) or `recruitment:admin_manage` (for employers) can approve onboarding applications.
- Both `approveOrganizationApplication` and `approveEmployerApplication` are idempotent via `provisionedInstitutionId` / `provisionedEmployerOrgId`.
- Employer operational suspension (`organizationStatus: 'SUSPENDED'`) immediately blocks recruiter portal endpoints (`403`), closes published roles, blocks opportunity publishing (`403`), and invalidates active member sessions via `invalidateUserAuthorization`.
- Student/candidate application views (`listMyApplications`) strip `privateNotes` strictly so internal employer review notes never leak to applicants.

## 5. Global Data Secret Redaction
- `adminGlobalDataService.sanitizeRecord` strips `passwordHash`, `tokenHash`, `oauthCredentials`, `encryptedAccessToken`, `encryptedRefreshToken`, `verificationChallenge`, `testCases`, `referenceSolutions`, `starterCode`, `sampleCases`, `code`, and `testResults` before serialization.
- `/api/v1/admin/data/*` endpoints require both `requirePlatformRole('PLATFORM_SUPER_ADMIN')` and `platform:global_data_read` / `platform:global_data_manage`.
