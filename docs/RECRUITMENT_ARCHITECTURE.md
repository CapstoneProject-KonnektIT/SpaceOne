# SpaceOne — Recruitment & Talent Marketplace Architecture

**Module:** `server/src/modules/recruitment` + `client/src/pages/recruitment` + `client/src/layouts/RecruiterLayout.jsx`  
**Branch:** `develop`  
**Status:** Design Specification (Phase 0)

---

## 1. Existing System Reuse & Integration Map

Rather than duplicating core platform subsystems, the Recruitment & Talent Marketplace extends existing SpaceOne primitives:

| Existing SpaceOne Component | Location | How Recruitment Reuses It |
|---|---|---|
| **Identity & User Profile** | `server/src/modules/identity/models/User.js`, `userService.js` | Reuses `User` accounts and extends `User.careerProfile` with structured headline, location, graduationYear, experienceYears, skills, education, experience, projects, achievements, certifications. |
| **External Coding Profile Links** | `server/src/modules/identity/models/ExternalCodingPlatform.js` | Included in authorized Career Passport projections (user-supplied external links only; zero scraping or crawling). |
| **Coding Arena** | `server/src/modules/coding/models/Submission.js`, `Problem.js` | Aggregates real accepted problem counts & difficulty breakdown for discoverable candidates when `sharing.codingActivity` is enabled; never exposes code or hidden test cases. |
| **Learning Management** | `server/src/modules/learning/models/Enrollment.js`, `Course.js` | Surfaces completed/enrolled course names as learning achievements when permitted; never exposes private quiz/exam answers or grades. |
| **Centralized RBAC & Middleware** | `server/src/modules/rbac/roles.js`, `permissions.js`, `rbacService.js`, `middleware/rbacMiddleware.js` | Adds `RECRUITER_ADMIN` and `RECRUITER` scoped roles plus `recruiter:*` and `recruitment:*` permissions into the single central registry. |
| **Notifications** | `server/src/modules/notifications/models/Notification.js`, `notificationService.js` | Reuses `createBulkNotifications` + `dedupeKey` partial unique index for idempotent application, invitation, contact-request, verification, and opportunity alerts. |
| **Audit Logging & Event Bus** | `server/src/modules/rbac/auditService.js`, `server/src/events/index.js` | Logs organization verification, candidate profile access, consent changes, pipeline actions, and AI searches via `recordAuditEvent` alongside candidate-visible `RecruitmentActivity`. |
| **Platform Settings & Admin Hub** | `server/src/modules/rbac/models/PlatformSetting.js`, `AdminLayout.jsx` | Adds `featureFlags.recruitmentEnabled` and `recruitmentSettings` governance toggles and exposes Recruitment Governance inside Platform Admin (`PLATFORM_ADMIN` / `PLATFORM_SUPPORT`). |
| **Centralized AI Provider** | `server/src/services/aiProviderService.js` | Single Gemini API client reused for structured NL criteria parsing and evidence-grounded recommendation summaries, with automatic deterministic fallback when `GEMINI_API_KEY` is absent. |

---

## 2. Backend Module Layout (`server/src/modules/recruitment/`)

- `models/`
  - `RecruiterOrganization.js`
  - `RecruiterMembership.js`
  - `RecruiterVerification.js`
  - `CandidateVisibility.js`
  - `JobOpportunity.js`
  - `SavedOpportunity.js`
  - `JobApplication.js`
  - `CandidateShortlist.js`
  - `CandidateInvitation.js`
  - `RecruitmentPipeline.js`
  - `CandidateContactRequest.js`
  - `RecruitmentActivity.js`
- `services/`
  - `recruiterOrgService.js`
  - `visibilityService.js`
  - `candidateDiscoveryService.js`
  - `opportunityService.js`
  - `applicationService.js`
  - `shortlistPipelineService.js`
  - `aiTalentService.js`
  - `adminRecruitmentService.js`
- `controllers/`
  - `recruiterController.js`
  - `studentRecruitmentController.js`
  - `adminRecruitmentController.js`
- `routes/`
  - `recruitmentRoutes.js` (mounted at `/api/v1/recruitment` and `/api/recruitment`)
  - `adminRecruitmentRoutes.js` (mounted at `/api/v1/admin/recruitment` and `/api/admin/recruitment`)

---

## 3. Multi-Tenancy, Privacy & Security Architecture

1. **Tenant / Organization Isolation:**
   - Every recruiter endpoint resolves `organizationId` strictly through an active `RecruiterMembership` (`status: 'ACTIVE'`) matched against `req.user._id` in MongoDB.
   - Client-supplied `organizationId` parameters or `x-recruiter-org-id` headers select *which* active membership to operate under and are rejected `403` if no active membership exists for that organization.
   - Suspended organizations (`verificationStatus === 'SUSPENDED'`) are blocked across recruiter mutations/searches. Unverified organizations (`PENDING` / `REJECTED`) cannot run unrestricted candidate discovery or publish live opportunities.
2. **Privacy & Consent Enforcement:**
   - Default `CandidateVisibility` is `PRIVATE`, `contactInfo: false`, `opportunityNotificationsEnabled: false`.
   - `PRIVATE` and revoked candidates never appear in search results or AI rankings.
   - Candidate search and profile endpoints enforce section-level filtering (`basicProfile`, `education`, `skills`, `projects`, `achievements`, `certifications`, `codingActivity`, `externalCodingLinks`, `learningAchievements`, `contactInfo`).
   - Contact details (`email`, `phone`) are stripped from search results and only included on authorized profile detail views when `sharing.contactInfo === true` **and** an `ACCEPTED` `CandidateContactRequest` exists for that `(organizationId, candidateId)`.
   - Every candidate profile inspection and consent change records an immutable `AuditLog` + `CANDIDATE_AUDIT` `RecruitmentActivity`.
3. **Recruiter vs Student Boundaries:**
   - `RecruitmentPipeline.privateNotes`, `RecruitmentPipeline.decision`, and `CandidateShortlist.privateNotes` are scoped strictly to `ORG_ONLY` and are omitted from student DTOs.
   - Students can inspect and withdraw only their own `JobApplication` records and respond only to their own `CandidateInvitation` and `CandidateContactRequest` records.

---

## 4. AI Talent Intelligence Pipeline

1. **Requirement Parsing:** Natural-language recruiter queries are parsed into structured JSON criteria (`skills`, `minGraduationYear`, `maxGraduationYear`, `minExperienceYears`, `minProjects`, `hasAchievements`, `minCodingSolved`, `location`, `keywords`) via `aiProviderService` (Gemini) when enabled, or via deterministic keyword extraction when Gemini is unavailable.
2. **Deterministic Filtering & Scoring:** Backend queries only authorized `RECRUITER_DISCOVERABLE` candidates using hard eligibility filters and computes an explainable score from disclosed skills, projects, achievements, and coding activity. Missing optional fields are treated neutrally rather than penalized, and protected attributes are excluded.
3. **Grounded Explanation & Human Review:** Gemini (when configured) summarizes strengths/gaps strictly from already-authorized candidate evidence without fabricating attributes or overriding eligibility. Results always carry `humanReviewRequired: true`.

---

## 5. Frontend Shell Topology

- **Standalone Recruiter Shell (`RecruiterLayout`):** Mounted top-level at `/recruiter/*` (never nested in `AppLayout` or `AdminLayout`), exposing the 9 workspace sections: Overview, Find Talent, Saved Candidates, Opportunities, Applications, Talent Pipeline, AI Talent Search, Organization, Settings, plus `/recruiter/onboarding`.
- **Main Application Shell (`AppLayout`):** Integrates student Careers navigation (`Career Opportunities`, `My Applications`, `Recruiter Invitations`, `Career Profile Visibility`) and Career Passport profile editing.
- **Platform Admin Shell (`AdminLayout`):** Adds Recruitment Governance (`/admin/recruitment` + `/admin/career`) inside the existing People & Tenants hub without exceeding the audited 4-group / 8-item primary admin sidebar structure.
