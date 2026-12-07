# SpaceOne — Direct Employer Organization Architecture Audit & Design

## 1. Existing Reusable Architecture
Inspecting the SpaceOne repository on `develop` confirms we can extend existing models cleanly without duplicating authentication or RBAC:
- **User (`server/src/modules/identity/models/User.js`):** Single global user directory with email verification, bcrypt password hashes, `tokenVersion`, `grantedPermissions`, `revokedPermissions`, and `permissionMode`.
- **Institution (`server/src/modules/identity/models/Institution.js`) & `InstitutionMembership`:** Multi-tenant educational/organizational hierarchy (`INSTITUTION_ADMIN`, `PLACEMENT_HEAD`, `INSTITUTION_TEACHER`, `INSTITUTION_MODERATOR`, `STUDENT`). Preserved untouched for academic tenants; gains non-breaking `organizationType` (`INSTITUTION` default).
- **RecruiterOrganization (`server/src/modules/recruitment/models/RecruiterOrganization.js`) & `RecruiterMembership`:** Dedicated tenant entity and unique `(organizationId, userId)` scoped membership model already powering recruitment, candidate consent, shortlists, pipelines, and opportunities. Ideal host for **Direct Employer Organizations** (`organizationType: 'EMPLOYER'`, zero agency support).
- **OrganizationApplication (`server/src/modules/identity/models/OrganizationApplication.js`):** Existing Super Admin approval workflow collection. Extended with `applicationCategory: 'INSTITUTION' | 'EMPLOYER'` plus employer-specific onboarding metadata (`industry`, `companySize`, `headquarters`, `logoUrl`, `contactDesignation`, `officialEmailVerified`, `additionalInfoRequestNote`, `provisionedEmployerOrgId`).
- **VerificationToken (`server/src/modules/identity/models/VerificationToken.js`):** HMAC-hashed single-use OTP/token collection with TTL auto-expiry and 5-attempt lockout. Extended cleanly with optional `email` + `'EMPLOYER_EMAIL_OTP'` purpose so official company email ownership reuses SpaceOne's existing OTP infrastructure.
- **Career Passport & Integrations (`server/src/modules/integrations/`, `candidateDiscoveryService.js`):** Already provides consent-filtered Education, Skills, Projects, GitHub, Codeforces, and SpaceOne Coding Arena activity.
- **AuditLog (`server/src/modules/rbac/models/AuditLog.js`):** Immutable append-only security log with Mongoose mutation-blocking pre-hooks.

---

## 2. Schema Changes & New Collection

### Generalized Direct Employer Tenant (`RecruiterOrganization`)
- `organizationType`: `'EMPLOYER'` (immutable; agencies disallowed).
- `officialEmail`, `verifiedDomain`, `organizationStatus` (`'ACTIVE' | 'INACTIVE' | 'SUSPENDED'`), `approvedAt`, `approvedBy`, `suspendedAt`, `suspensionReason`.
- Keeps `verificationStatus` (`PENDING`, `VERIFIED`, `REJECTED`, `SUSPENDED`) logically distinct from operational `organizationStatus`.
- Sparse indexes on `verifiedDomain`, `officialEmail`, and compound `{ organizationStatus: 1, verificationStatus: 1 }`.

### New Collection: `EmployerInvitation` (`server/src/modules/recruitment/models/EmployerInvitation.js`)
- Unique SHA-256 `tokenHash`, `organizationId`, `email`, `role` (`EMPLOYER_ADMIN | EMPLOYER_RECRUITER | EMPLOYER_VIEWER`), `assignedPermissions`, `status` (`PENDING | ACCEPTED | REVOKED | EXPIRED`), `invitedBy`, `expiresAt`, `acceptedAt`, `acceptedBy`, `revokedAt`, `revokedBy`.

### Opportunity & Application Extensions
- `JobOpportunity`: `companyLogo`, `audienceScope` extended with `'SELECTED_INSTITUTIONS'` and `'INVITATION_ONLY'`.
- `JobApplication`: `APPLICATION_STATUSES` extended with `'APPLIED'`, `'ASSESSMENT'`, `'INTERVIEW_SCHEDULED'`; added `privateNotes` (never returned to students).

---

## 3. Centralized RBAC Extensions
- **Employer Membership Roles:** `EMPLOYER_ADMIN`, `EMPLOYER_RECRUITER`, `EMPLOYER_VIEWER` (alongside backward-compatible `RECRUITER_ADMIN` and `RECRUITER`).
- **Employer Permissions (`employer.*`):**
  `employer.organization.view`, `employer.organization.update`, `employer.organization.manage_settings`, `employer.team.view`, `employer.team.invite`, `employer.team.manage`, `employer.team.remove`, `employer.membership.assign_roles`.
- **Additional Recruitment Permission:** `recruitment.unpublish`.
- **Zero Agency Support:** All employer registration and admin creation routes reject recruitment agencies (`400`).

---

## 4. Tenant Isolation & Migration Strategy
- Every employer endpoint verifies live DB membership (`RecruiterMembership`), active non-suspended tenant (`organizationStatus !== 'SUSPENDED'`), and scoped permissions without trusting client-supplied IDs.
- All schema additions carry safe defaults (`organizationType: 'INSTITUTION'`, `organizationType: 'EMPLOYER'`, `organizationStatus: 'ACTIVE'`, `applicationCategory: 'INSTITUTION'`), requiring zero destructive backfills while remaining idempotent on existing databases.
