# SpaceOne — Direct Employer Organization Architecture & Recruitment Management Implementation Report

## 1. Executive Summary
Extended the existing SpaceOne MERN platform with a multi-tenant **Direct Employer Organization** architecture integrated into the centralized RBAC engine, unified authentication flow, verification token system, Career Passport marketplace, and Admin Recruitment Governance console.

Key policy invariants enforced end-to-end:
- **Direct Employers Only:** Third-party recruitment agencies (`RECRUITMENT_AGENCY`, staffing/manpower agencies) are explicitly rejected (`400`).
- **No Parallel Auth/RBAC Engines:** All employer permissions, roles, session invalidation (`tokenVersion`), and audit logging build directly on `server/src/modules/rbac/`, `VerificationToken`, `OrganizationApplication`, `RecruiterOrganization`, and `RecruiterMembership`.
- **No Auto-Approval:** Company email OTP verification validates corporate domain email ownership before onboarding submission (`PENDING`), while Platform Admin review or direct admin provisioning activates verified `EMPLOYER` organizations.

---

## 2. Database Schema & Model Extensions
1. **`Institution` (`server/src/modules/identity/models/Institution.js`)**
   - Added `organizationType` (`'INSTITUTION' | 'EMPLOYER'`, default `'INSTITUTION'`, indexed) preserving complete isolation of existing educational tenants.
2. **`RecruiterOrganization` (`server/src/modules/recruitment/models/RecruiterOrganization.js`)**
   - Added immutable `organizationType: 'EMPLOYER'`, `officialEmail`, `verifiedDomain`, operational `organizationStatus` (`'ACTIVE' | 'INACTIVE' | 'SUSPENDED'`), `approvedBy`, `approvedAt`, `suspendedAt`, `suspensionReason`, plus sparse/compound indexes.
3. **`OrganizationApplication` (`server/src/modules/identity/models/OrganizationApplication.js`)**
   - Extended `organizationType` enum with `'EMPLOYER'`, added `applicationCategory` (`'INSTITUTION' | 'EMPLOYER'`), `industry`, `companySize`, `headquarters`, `logoUrl`, `contactDesignation`, `officialEmailVerified`, `additionalInfoRequestNote`, `additionalInfoRequestedAt`, and `provisionedEmployerOrgId`.
   - `adminInstitutionService.listOrganizationApplications` isolates institutional review queues (`applicationCategory: { $ne: 'EMPLOYER' }`) from direct employer onboarding queues by default.
4. **`VerificationToken` (`server/src/modules/identity/models/VerificationToken.js`)**
   - Made `userId` nullable (`default: null`), added indexed `email`, and added `'EMPLOYER_EMAIL_OTP'` to `purpose` enum for pre-account corporate domain OTP verification.
5. **`EmployerInvitation` (`server/src/modules/recruitment/models/EmployerInvitation.js`)**
   - Stores single-use SHA-256 `tokenHash` invitations (`PENDING | ACCEPTED | REVOKED | EXPIRED`) with `role`, `assignedPermissions`, `invitedBy`, `expiresAt`, `acceptedBy`, `acceptedAt`, `revokedBy`, `revokedAt`.
6. **`JobOpportunity` (`server/src/modules/recruitment/models/JobOpportunity.js`) & `JobApplication` (`server/src/modules/recruitment/models/JobApplication.js`)**
   - Extended `AUDIENCE_SCOPES` with `'SELECTED_INSTITUTIONS'` and `'INVITATION_ONLY'`, and added `companyLogo`.
   - Extended `APPLICATION_STATUSES` with `'APPLIED'`, `'ASSESSMENT'`, and `'INTERVIEW_SCHEDULED'`, and added internal `privateNotes: [{ authorId, note, createdAt }]`.

---

## 3. Centralized RBAC & Middleware Enforcement
- **Canonical Roles (`server/src/modules/rbac/roles.js` & `client/src/constants/rbac.js`):**
  - Added `EMPLOYER_ADMIN`, `EMPLOYER_RECRUITER`, and `EMPLOYER_VIEWER` to `RECRUITER_ROLES` and `RECRUITER_ROLE_HIERARCHY` (`EMPLOYER_VIEWER: 10`, `RECRUITER/EMPLOYER_RECRUITER: 20`, `RECRUITER_ADMIN/EMPLOYER_ADMIN: 30`), alongside `LEGACY_RECRUITER_ROLE_MAP`.
- **Canonical Permissions (`server/src/modules/rbac/permissions.js` & `client/src/constants/rbac.js`):**
  - Added `RECRUITMENT_UNPUBLISH` (`'recruitment.unpublish'`, included for `PLACEMENT_HEAD`, `RECRUITER_ADMIN`, `EMPLOYER_ADMIN`, and `EMPLOYER_RECRUITER` templates) and 8 employer organization permissions:
    - `employer.organization.view` (`EMPLOYER_ORGANIZATION_VIEW`)
    - `employer.organization.update` (`EMPLOYER_ORGANIZATION_UPDATE`)
    - `employer.organization.manage_settings` (`EMPLOYER_ORGANIZATION_MANAGE_SETTINGS`)
    - `employer.team.view` (`EMPLOYER_TEAM_VIEW`)
    - `employer.team.invite` (`EMPLOYER_TEAM_INVITE`)
    - `employer.team.manage` (`EMPLOYER_TEAM_MANAGE`)
    - `employer.team.remove` (`EMPLOYER_TEAM_REMOVE`)
    - `employer.membership.assign_roles` (`EMPLOYER_MEMBERSHIP_ASSIGN_ROLES`)
- **Middleware (`server/src/middleware/rbacMiddleware.js` & `server/src/modules/rbac/rbacService.js`):**
  - `EMPLOYER_VIEWER` strictly receives read-only permissions (`resolveRecruiterMembershipPermissions` denies assignable write permissions for viewers) and `opportunityService.assertOpportunityScopeAccess` explicitly blocks `EMPLOYER_VIEWER` on mutations (`403`).
  - Both `requireRecruiterAccess` and `requireRecruitmentAccess` reject requests with `403` whenever an employer organization has `organizationStatus === 'SUSPENDED'`, `verificationStatus === 'SUSPENDED'`, or `organizationStatus === 'INACTIVE'`.

---

## 4. Employer Onboarding, Team Invitations & Governance Workflows
- **Onboarding Service (`server/src/modules/recruitment/services/employerOnboardingService.js`):**
  - `sendEmployerVerificationOtp` / `verifyEmployerEmailOtp`: Generates keyed HMAC-SHA256 OTPs in `VerificationToken` and dispatches emails via `emailService.sendEmployerEmailOtp`.
  - `submitEmployerApplication`: Rejects agencies (`400`), enforces prior OTP verification (`400`), detects duplicate applications or registered companies (`409`), sanitizes URLs/documents, creates `PENDING` applications without auto-approval, and records audit logs.
  - `getEmployerApplicationStatus`: Returns public status, domain verification flag, admin info requests, or rejection reason.
  - Admin Governance (`startReviewEmployerApplication`, `requestAdditionalInfo`, `approveEmployerApplication`, `rejectEmployerApplication`, `createEmployerDirectly`, `setEmployerOrganizationStatus`):
    - Approval is **idempotent** (`provisionedEmployerOrgId` guard prevents duplicate tenant creation).
    - Provisions verified `RecruiterOrganization` (`ACTIVE`), reuses existing `User` or creates user with `ACCOUNT_SETUP` token + email invite, grants `EMPLOYER_ADMIN` `RecruiterMembership`, invalidates auth sessions (`invalidateUserAuthorization`), and records immutable `AuditLog` entries.
    - Suspending an employer closes published opportunities, invalidates active member sessions, and blocks publishing (`403`).
- **Team Invitations (`server/src/modules/recruitment/services/recruiterOrgService.js`):**
  - `inviteTeamMember`, `listTeamInvitations`, `revokeTeamInvitation`, `acceptTeamInvitation`: Issues SHA-256 hashed 72-hour single-use tokens, dispatches `emailService.sendEmployerTeamInviteEmail`, checks authenticated email match (`403` mismatch), blocks inactive/suspended orgs (`403`), upserts `(organizationId, userId)` membership without duplicating user accounts, and refreshes `tokenVersion`.

---

## 5. Opportunity & Application Security Enhancements
- **Audience Scopes & Filters (`server/src/modules/recruitment/services/opportunityService.js`):**
  - Supports `SELECTED_INSTITUTIONS` (matching student `InstitutionMembership`) and `INVITATION_ONLY` (matching `CandidateInvitation`).
  - Automatically populates `companyLogo` from verified organization profiles.
  - Supports `company` and `graduationYear` query filters in `listPublicOpportunities`.
  - Exposes `checkOpportunityEligibility` via `GET /api/v1/recruitment/opportunities/:opportunityId/eligibility`.
- **Private Notes Isolation (`server/src/modules/recruitment/services/applicationService.js`):**
  - Added `addApplicationPrivateNote` (`POST /api/v1/recruitment/recruiter/applications/:applicationId/notes`) and status updates supporting `APPLIED`, `ASSESSMENT`, and `INTERVIEW_SCHEDULED`.
  - `listMyApplications` explicitly excludes and strips `privateNotes` so candidates never see internal recruiter notes.

---

## 6. Frontend Registration, Employer Portal & Admin Governance UI
- **`client/src/pages/RegisterPage.jsx`:** 3-way registration selector (`Individual`, `Student / Institution`, `Employer / Company`) routing direct employers to `/employer/register` and preserving individual registration.
- **`client/src/pages/EmployerRegisterPage.jsx` (`/employer/register`):** Direct-employers-only disclosure, corporate email OTP send/verify flow, full employer onboarding submission form, and live application status lookup.
- **`client/src/pages/AcceptEmployerInvitePage.jsx` (`/employer/invitations/accept`):** Authenticated team invitation acceptance preserving login redirect state and refreshing session permissions into `/recruiter`.
- **Workspace & Marketplace Updates:**
  - `RecruiterLayout.jsx`: Preserved the 9-item navigation layout while recognizing `employer.*` permissions.
  - `RecruiterOverviewPage.jsx`: Displays active, draft, closed, awaiting review, interviews scheduled, selected, and pending invitation stats.
  - `RecruiterOrganizationPage.jsx`: Adds `logoUrl`, team email invitation form with assignable permission checkboxes, pending invitation revocation, and `EMPLOYER_ADMIN` / `EMPLOYER_RECRUITER` / `EMPLOYER_VIEWER` role selection.
  - `RecruiterOpportunitiesPage.jsx`: Supports `SELECTED_INSTITUTIONS`, `INVITATION_ONLY`, and `RECRUITMENT_UNPUBLISH`.
  - `RecruiterApplicationsPage.jsx`: Supports `ASSESSMENT`, `INTERVIEW_SCHEDULED`, and private internal recruiter notes panel.
  - `CareerOpportunitiesPage.jsx`: Adds `company` and `graduationYear` search filters and inline `checkEligibility` feedback.
  - `AdminRecruitmentPage.jsx`: Adds **Employer Applications** review queue (`Review`, `Request Info`, `Approve`, `Reject`), **Create Direct Employer** provisioning form, and **Suspend / Reactivate** actions while keeping `AdminLayout.jsx` intact at 4 groups / 8 items.

---

## 7. Automated Verification Results
All verification checks were executed after final edits:
- **Backend Suites (`node --test`):** `40/40` tests passed across `11` suites (`0` failures) in `aiFoundation.test.js`, `integrationsSkillIntelligence.test.js`, `platformAdminGovernance.test.js`, `recruitmentAccessAndOpportunities.test.js`, and `employerOrganizationArchitecture.test.js`.
- **Frontend Suites (`node --test`):** `22/22` tests passed across `5` suites (`0` failures) in `uxPhase1Phase2.test.mjs`, `recruitment.test.mjs`, `codingPlatforms.test.mjs`, `profileIntegrations.test.mjs`, and `platformAdminGovernance.test.mjs`.
- **Frontend Lint (`npm run lint`):** `0` errors (`18` pre-existing warnings).
- **Frontend Production Build (`npm run build`):** Built cleanly via Vite (`dist/` emitted in `4.25s`).
