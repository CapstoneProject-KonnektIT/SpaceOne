# SpaceOne — Implementation Progress Log

**Branch:** `develop`  
**Audit Baseline Commit:** `ea4ae7e`

---

## Pre-Change Baseline (Audit Phase Verification)
- **Client Lint (`oxlint`):** `0` errors, `17` warnings across `143` files.
- **Client Test Suites (`node --test tests/*.test.mjs`):** `30 / 30` passing.
- **Server Offline/DB Test Baseline:**
  - `tests/employerOrganizationArchitecture.test.js`: `6 / 6` passing
  - `tests/publicCareerOpportunities.test.js`: `3 / 3` passing
  - `tests/recruitmentAccessAndOpportunities.test.js`: `5 / 5` passing
  - `tests/assignmentsNotifications.test.js`: `9 / 9` passing
  - `tests/platformAdminGovernance.test.js`: `7 / 7` passing
  - `tests/codingProblemBank.test.js`: `7 / 7` passing
  - `tests/rbac.test.js`: `9 / 11` passing (**2 FAILED**: line 237 `tpo` normalization & line 450 tenant-document read `403 !== 200`)

---

## Phase A — Critical Bugs, RBAC & Security (`VERIFIED`)

### Summary of Implemented Fixes & Hardening
- **A1 (`BUG-001`) — Institution Invitation Acceptance & ObjectId Guard:**
  - Added `extractInstitutionId` and strict string ID guard in `client/src/pages/ProfilePage.jsx` plus `refreshSession()` upon accepting an invitation.
  - Added `validateObjectId('institutionId')` and `validateObjectId('membershipId')` on parameterized routes in `server/src/modules/identity/routes/institutionRoutes.js`.
  - Updated `acceptInvitation` in `server/src/modules/identity/services/membershipService.js` to validate active institution state, return `409` on duplicate active acceptances, `400` on invalid/expired invites, invalidate stale user tokens via `invalidateUserAuthorization`, and record `rbac.membership.accepted` in `AuditLog`.
- **A2 (`BUG-002`) — Complete `/recruiter/*` & `/ai/recruiter/*` RBAC & Scope Alignment:**
  - Extended `requireRecruiterAccess` (`allowPlatformAdmin`, `requireOrgContext`, `PLATFORM_SUPPORT` block, clear `PLACEMENT_HEAD` employer-mgmt `403`) and hardened `requireRecruitmentAccess` in `server/src/middleware/rbacMiddleware.js`.
  - Migrated candidate search/profile, pipeline, shortlists, and AI recruiter endpoints onto unified role/scope policies across `server/src/modules/recruitment/routes/recruitmentRoutes.js`, `controllers/recruiterController.js`, `services/recruiterOrgService.js`, `services/candidateDiscoveryService.js`, `services/shortlistPipelineService.js`, and `server/src/modules/ai/{routes/aiRoutes.js,controllers/aiController.js,services/recruiterAiService.js}`.
  - Updated `client/src/layouts/RecruiterLayout.jsx`, `client/src/App.jsx`, and recruiter portal pages (`RecruiterOverviewPage.jsx`, `RecruiterOrganizationPage.jsx`, `RecruiterSettingsPage.jsx`, `RecruiterSavedCandidatesPage.jsx`, `RecruiterTalentSearchPage.jsx`) with platform admin organization switching, `employerOnly` nav hiding for `PLACEMENT_HEAD`, and per-route `<ProtectedRoute>` guards.
- **A3 (`BUG-003`) — Opportunity Publish Notification Tenant Isolation:**
  - Fixed `notifyMatchingOptedInStudents` in `server/src/modules/recruitment/services/opportunityService.js` to isolate notifications strictly across `INVITATION_ONLY`, `SELECTED_INSTITUTIONS`, `PUBLIC`, and owner-institution `INSTITUTION_ONLY` scopes while filtering active `User` accounts (`status === 'ACTIVE'`), `allowedAccountTypes`, and setting `institutionId` + `dedupeKey`.
- **A4 (`BUG-004`) — Broken Dashboard Link:**
  - Fixed `client/src/pages/DashboardPage.jsx` links from `/institution` to `/institution-admin` (`INSTITUTION_ADMIN`) and `/admin/documents` (`INSTITUTION_MODERATOR`).
- **A5 (`BUG-005`) — Legacy `tpo` Role Regression:**
  - Restored `tpo -> INSTITUTION_ROLES.INSTITUTION_MODERATOR` separation alongside `placement_head -> INSTITUTION_ROLES.PLACEMENT_HEAD` in `server/src/modules/rbac/roles.js` and `client/src/constants/rbac.js`.
- **A6 (`BUG-007`) — Avatar URL Validation:**
  - Enforced `safeHttpUrl` and `maxlength: 500` in `server/src/modules/identity/services/userService.js` and `User.js`.
- **A7 — Additional Phase A Security Controls:**
  - Blocked `EMPLOYER` organization applications from institution review/approval/rejection flows in `server/src/modules/rbac/services/adminInstitutionService.js`.
  - Switched `enforcePersistentAccountOtpRate` in `server/src/modules/identity/services/authService.js` to query persisted `AuditLog` + `VerificationToken` records rather than in-memory tracking.
  - Added 6 MB JSON body parser limit parity on `/api/recruitment/resumes/upload` in `server/src/app.js`.
  - Fixed test harness isolation in `server/tests/phaseARegression.test.js` and `server/tests/smtpOtp.test.js` (using `AuditLog.collection.deleteMany({})` so `AuditLog.js` append-only Mongoose hooks remain intact).

### Phase A Verification Evidence
- **Server Test Gate (`node --test` across 8 suites):** **55 / 55 passing**
  - `tests/rbac.test.js` (11/11)
  - `tests/phaseARegression.test.js` (4/4)
  - `tests/recruitmentAccessAndOpportunities.test.js` (5/5)
  - `tests/employerOrganizationArchitecture.test.js` (6/6)
  - `tests/publicCareerOpportunities.test.js` (3/3)
  - `tests/platformAdminGovernance.test.js` (7/7)
  - `tests/assignmentsNotifications.test.js` (9/9)
  - `tests/smtpOtp.test.js` (10/10)
- **Client Lint (`npm run lint -- --quiet`):** `0` errors, `17` warnings across `144` files.
- **Client Test Suites (`node --test tests/*.test.mjs` across 8 suites):** **34 / 34 passing**.
- **Client Production Build (`npm run build`):** `vite build` succeeded (`dist/` built cleanly).

---

## Phase B — Institution and Organization Workflows (`VERIFIED`)

### Summary of Implemented Fixes & Features
- **B1 (`BUG-006`) — Organization Application & Institution Creation DTO Alignment:**
  - Extended `server/src/modules/identity/models/OrganizationApplication.js` (`NEEDS_INFO` status, `expectedUserCount`, `additionalInfoResponse`, `additionalInfoSubmittedAt`).
  - Normalized controller/service payload handling (`internalNote`/`notes`, `reason`/`rejectionReason`, `additionalInfoRequestNote`/`requestNote`) in `server/src/modules/rbac/controllers/adminController.js` and `server/src/modules/rbac/services/adminInstitutionService.js` without exposing raw `setupToken` secrets.
  - Updated `client/src/pages/admin/AdminOrgApplicationsPage.jsx` (`handleStartReview` explicit `UNDER_REVIEW` transition, `NEEDS_INFO` filter & modal, `provisionedAdmin` / `alreadyProvisioned` toast, `contactNumber` & `reviewDecisionReason` display), `client/src/pages/admin/AdminInstitutionsPage.jsx` (`provisionedAdmin` toast), and `client/src/pages/OrganizationApplyPage.jsx` (canonical `ORG_TYPES`, `contactNumber`).
- **B2 — Institution Onboarding Completeness (Official Email OTP + `NEEDS_INFO` Workflow):**
  - Added `'INSTITUTION_EMAIL_OTP'` to `server/src/modules/identity/models/VerificationToken.js` and added `sendInstitutionEmailOtp`, `sendOrganizationAdditionalInfoRequestEmail`, and `sendInstitutionInvitationEmail` to `server/src/modules/identity/services/emailService.js`.
  - Implemented 60s-cooldown OTP send/verify, mandatory 24h verified-OTP check in `submitOrganizationApplication`, `lookupInstitutionApplicationStatus`, and `respondToAdditionalInfoRequest` in `server/src/modules/identity/services/membershipService.js`, exposed via `institutionController.js` & `institutionRoutes.js` (`/applications/otp/send`, `/otp/verify`, `/status`, `/:applicationId/respond`).
  - Added `requestAdditionalInfoForApplication` (`NEEDS_INFO` transition + email dispatch + audit log) via `POST /api/v1/admin/organization-applications/:applicationId/request-info` in `adminInstitutionService.js`, `adminController.js`, `adminRoutes.js`, and 2-tab OTP/status UI in `client/src/pages/OrganizationApplyPage.jsx` & `client/src/services/api.js`.
- **B3 — Institution Departments Entity, CRUD, Associations & Tenant Isolation:**
  - Created `server/src/modules/identity/models/Department.js` (per-institution unique `code` and `normalizedName`, optional `headUserId`) and exported from `server/src/models/index.js`.
  - Created `server/src/modules/identity/services/departmentService.js` (`assertDepartmentInInstitution`, `listDepartments` with live `memberCount`/`courseCount`, `createDepartment`, `updateDepartment`, `archiveDepartment` soft/hard lifecycle) enforcing same-institution active-member department head checks and tenant isolation.
  - Added optional `departmentId` fields on `InstitutionMembership.js`, `Course.js`, `Assignment.js`, `Exam.js` and wired `assertDepartmentInInstitution` validation into `membershipService.js`, `adminInstitutionService.js`, `courseService.js`, `assignmentService.js`, and `examService.js`.
  - Mounted department endpoints in `institutionRoutes.js` and `adminRoutes.js`; added `Departments` tab, `/institution-admin/departments` route + switcher, and member department/batch controls in `client/src/pages/admin/AdminInstitutionDetailPage.jsx`, `client/src/App.jsx`, and `client/src/layouts/AdminLayout.jsx` (preserving 5 `INSTITUTION_NAV_ITEMS`).
- **B4 — Membership & Invitations Completion:**
  - Added `'INSTITUTION_INVITATION'` and `'INSTITUTION_MEMBERSHIP_UPDATED'` + `'institution'` resource type to `server/src/modules/notifications/models/Notification.js`.
  - Added 7-day `invitationExpiresAt`, `INSTITUTION_INVITATION` notification + SMTP email dispatch on invite, `resendInvitation`, and `revokeInvitation` in `membershipService.js`, `membershipController.js`, `institutionRoutes.js`, `adminController.js`, and `adminRoutes.js`.
  - Updated `client/src/pages/admin/AdminMembershipsPage.jsx` (`PLACEMENT_HEAD` filter), `AdminInstitutionDetailPage.jsx` (`PLACEMENT_HEAD` option, expiry display, `Resend Invite` & `Revoke` controls), and `ProfilePage.jsx` (expiration status & disabled expired accept).
- **B5 — DB & API Integrity:**
  - Added `institutionId` to `server/src/models/tenantModel.js` and created `server/src/modules/rbac/services/tenantSyncService.js` (`syncTenantForInstitution`) wired into institution create/update/approve/suspend/activate/detail and `resolveAllowedTenantIdsForUser`.
  - Replaced all 8 `{ new: true }` Mongoose options across `server/src/` with `{ returnDocument: 'after' }`.
  - Added `validateObjectId` middleware to `aiRoutes.js`, `codingRoutes.js` (`submissionId`), `attemptsRoutes.js`, `courseRoutes.js`, `examRoutes.js`, `lessonRoutes.js`, and `questionBankRoutes.js` (leaving token-based `resumeId` and slug-based `:idOrSlug` intact).

### Phase B Verification Evidence
- **Server Test Gate (`node --test` across 10 suites):** **66 / 66 passing** (zero Mongoose `{ new: true }` deprecation warnings)
  - `tests/phaseBInstitutionWorkflows.test.js` (4/4)
  - `tests/rbac.test.js` (11/11)
  - `tests/phaseARegression.test.js` (4/4)
  - `tests/platformAdminGovernance.test.js` (7/7)
  - `tests/assignmentsNotifications.test.js` (9/9)
  - `tests/recruitmentAccessAndOpportunities.test.js` (5/5)
  - `tests/employerOrganizationArchitecture.test.js` (6/6)
  - `tests/publicCareerOpportunities.test.js` (3/3)
  - `tests/smtpOtp.test.js` (10/10)
  - `tests/codingProblemBank.test.js` (7/7)
- **Client Lint (`npm run lint -- --quiet`):** `0` errors, `17` warnings across `145` files.
- **Client Test Suites (`node --test tests/*.test.mjs` across 9 suites):** **38 / 38 passing** (including `tests/phaseBGuards.test.mjs` 4/4).
- **Client Production Build (`npm run build`):** `vite build` succeeded (`dist/` built cleanly).

---

## Phase C — Recruitment and Placement Head Completion (`VERIFIED`)

### Implemented Changes (C1–C6)
- **C1 & C2 (`Placement Directory & Real-Data Analytics`):**
  - Created `server/src/modules/recruitment/services/placementService.js` (`resolvePlacementInstitutionIds`, `getCampusStudentDirectory`, `getPlacementAnalytics` using `InstitutionMembership`, `Department`, `JobApplication`, `CodingSubmission`, and `Enrollment` data with strict `403` isolation for employers and cross-tenant Placement Heads).
  - Added `GET /recruiter/placement/students` & `GET /recruiter/placement/analytics` routes in `server/src/modules/recruitment/routes/recruitmentRoutes.js` and handlers in `recruiterController.js`.
  - Updated `client/src/pages/recruitment/RecruiterTalentSearchPage.jsx` (Campus Student Directory tab with department/batch/placementStatus/minCgpa filters) and `client/src/pages/recruitment/RecruiterOverviewPage.jsx` (Campus Placement Analytics cards, Department Breakdown, Company Offers, Unplaced Students).
- **C3 (`Structured Interview Scheduling`):**
  - Added interview round schema & `interviews` array to `server/src/modules/recruitment/models/JobApplication.js` and interview notification types/resource to `Notification.js`.
  - Implemented `scheduleInterview`, `rescheduleInterview`, `cancelInterview`, `completeInterview`, and HTTP/HTTPS-only `validateAndSanitizeMeetingLink` in `applicationService.js` with notifications and audit logs (`privateNotes` stripped in candidate responses).
  - Wired UI scheduling/reschedule/cancel controls in `RecruiterApplicationsPage.jsx` and candidate interview schedule view in `MyApplicationsPage.jsx`.
- **C4 (`Recruitment Assessment Integration`):**
  - Added `linkedAssessments` (`examIds`, `codingProblemIds`, `instructions`) to `JobOpportunity.js`.
  - Added `validateAndNormalizeLinkedAssessments`, `listLinkableAssessments`, `resolveAssessmentProgressForCandidate`, and `getApplicationAssessments` across `opportunityService.js` and `applicationService.js` (published checks, exam tenant scoping, zero `testCases`/`referenceSolutions`/answer leaks).
  - Wired `/recruiter/assessments/catalog` and `/recruiter/applications/:applicationId/assessments` in `RecruiterOpportunitiesPage.jsx`, `RecruiterApplicationsPage.jsx`, and `MyApplicationsPage.jsx`.
- **C5 (`Multi-Institution Placement Head Context Switching`):**
  - Added campus institution switcher (`placementInstScopes`) inside `client/src/layouts/RecruiterLayout.jsx` (preserving exact 9 `RECRUITER_NAV_ITEMS`) and `[activeRecruiterOrgId, activeInstitutionId]` reload reactivity in `RecruiterPipelinePage.jsx`, `RecruiterApplicationsPage.jsx`, and `RecruiterAiSearchPage.jsx`.
- **C6 (`Storage Abstraction & Resume Replacement Cleanup`):**
  - Created `server/src/modules/storage/storageProvider.js` (`putObject`, `getObject`, `deleteObject`, `exists` with path traversal protection).
  - Refactored `server/src/modules/recruitment/services/resumeService.js` onto `getStorageProvider()` with automatic cleanup of unreferenced resumes on replacement/deletion while preserving resumes referenced by `JobApplication`.
  - Added `DELETE /api/v1/recruitment/resumes/me` in `studentRecruitmentController.js` & `recruitmentRoutes.js`, wired `client/src/services/api.js`.
  - Fixed a real duplicate `careerProfile` schema key bug in `server/src/modules/identity/models/User.js` (shadowed key was stripping `careerProfile.resume` during `findByIdAndUpdate`), preserving `storageKey` and `storageProvider` in the canonical schema block.
- **Tests:** Created `server/tests/phaseCRecruitmentPlacement.test.js` (4/4) and `client/tests/phaseCGuards.test.mjs`.

### Verification Results (Phase C)
- **Server Test Suites (`node --test --test-concurrency=4` across 11 suites):** **70 / 70 passing** (0 failures, zero `{ new: true }` warnings):
  - `tests/phaseCRecruitmentPlacement.test.js` (4/4)
  - `tests/phaseBInstitutionWorkflows.test.js` (4/4)
  - `tests/phaseARegression.test.js` (4/4)
  - `tests/rbac.test.js` (11/11)
  - `tests/platformAdminGovernance.test.js` (7/7)
  - `tests/assignmentsNotifications.test.js` (9/9)
  - `tests/recruitmentAccessAndOpportunities.test.js` (5/5)
  - `tests/employerOrganizationArchitecture.test.js` (6/6)
  - `tests/publicCareerOpportunities.test.js` (3/3)
  - `tests/smtpOtp.test.js` (10/10)
  - `tests/codingProblemBank.test.js` (7/7)
- **Client Lint (`npm run lint -- --quiet`):** `0` errors, `17` warnings across `146` files.
- **Client Test Suites (`node --test tests/*.test.mjs` across 10 suites):** **41 / 41 passing** (including `tests/phaseCGuards.test.mjs`).
- **Client Production Build (`npm run build`):** `vite build` succeeded (`dist/assets/index-a_uedko3.js`, 2.49s).

---

## Phase D — Profile Picture Editor, Targeted Notifications & Platform UX (`VERIFIED`)

### Implemented Changes (D1–D4)
- **D1 (`Interactive Profile Picture Upload & Editor`):**
  - Added `avatarStorageKey` to `server/src/modules/identity/models/User.js`, created `server/src/modules/identity/services/avatarService.js` (PNG/JPEG/WEBP magic-bytes validation, 2 MB limit, SVG/HTML rejection, storage replacement/delete cleanup, audit events), and wired `POST /api/v1/users/me/avatar`, `DELETE /api/v1/users/me/avatar`, and `GET /api/v1/users/avatars/:avatarId` across `userController.js`, `userRoutes.js`, `userService.js`, and `app.js`.
  - Created `client/src/components/ui/UserAvatar.jsx` and `client/src/components/profile/AvatarEditorModal.jsx` (HTML5 `<canvas>` circular crop preview, drag/pan, zoom, +/-90° rotation, fine tilt slider, reset, replace, remove, save).
  - Removed manual `Avatar URL` text inputs from `ProfilePage.jsx` and `AdminUserDetailPage.jsx`; rendered `UserAvatar` consistently across `Sidebar.jsx`, `TopNavbar.jsx`, `AdminLayout.jsx`, `RecruiterLayout.jsx`, `CareerPassportPage.jsx`, `RecruiterCandidateProfilePage.jsx`, and `RecruiterTalentSearchPage.jsx`; added `uploadAvatar` / `deleteAvatar` to `AuthContext.jsx` and `userAPI`.
- **D2 & D3 (`Multi-Scope Targeted Notifications, Chunking & Domain Triggers`):**
  - Created `server/src/modules/notifications/models/NotificationDispatch.js` (exported in `notifications/index.js` and `models/index.js`).
  - Upgraded `notificationService.js` with chunked delivery tracking (`chunkSize`, `chunksProcessed`, `deliveredCount`, `skippedCount`, `failedCount`, partial failure isolation) plus RBAC/tenant-isolated `getComposerOptions`, `resolveTargetedRecipients`, `previewTargetAudience`, `dispatchTargetedNotification`, and `listDispatches` across `PLATFORM`, `INSTITUTION`, `DEPARTMENT`, `COURSE`, `BATCH`, `SELECTED_USERS`, and `USER`.
  - Wired `GET /composer-options`, `POST /preview-audience`, `POST /dispatch`, and `GET /dispatches` in `notificationController.js` and `notificationRoutes.js`.
  - Added missing notification triggers: `ASSIGNMENT_GRADED` (`assignmentService.js`), `publishExam` / `POST /api/v1/exams/:examId/publish` emitting `EXAM_PUBLISHED` (`examService.js`, `examController.js`, `examRoutes.js`), and course enrollment notice (`enrollmentService.js`).
  - Created `client/src/pages/NotificationsPage.jsx` mounted at `/notifications` in `App.jsx` (filtered Inbox + Audience Composer/Preview + Dispatch History) and added `"View all notifications"` link in `NotificationBell.jsx`.
- **D4 (`UI Cleanup, Oxlint Warning Elimination & Dead Code Removal`):**
  - Removed 5 verified unused files (`HomePage.jsx`, `SocialAuthButtons.jsx`, `codingThemes.js`, `ScreenScenes.jsx`, `RolesSection.jsx`) while preserving `PermissionGuard.jsx`, `RoleGuard.jsx`, and exact `AdminLayout` / `RecruiterLayout` navigation invariants.
  - Extracted `formatDateTime` and `statusBadgeClass` from `AdminUI.jsx` into `client/src/utils/adminFormatters.js` and fixed all 15 non-context Oxlint warnings (dropping total warnings from `17` to `2` across `146` files, `0` errors).
- **Tests:** Created `server/tests/phaseDProfileNotifications.test.js` (3/3) and `client/tests/phaseDGuards.test.mjs` (4/4).

### Verification Results (Phase D)
- **Server Test Suites (`node --test --test-concurrency=4` across 12 suites):** **73 / 73 passing** (0 failures, zero `{ new: true }` warnings):
  - `tests/phaseDProfileNotifications.test.js` (3/3)
  - `tests/phaseCRecruitmentPlacement.test.js` (4/4)
  - `tests/phaseBInstitutionWorkflows.test.js` (4/4)
  - `tests/phaseARegression.test.js` (4/4)
  - `tests/rbac.test.js` (11/11)
  - `tests/platformAdminGovernance.test.js` (7/7)
  - `tests/assignmentsNotifications.test.js` (9/9)
  - `tests/recruitmentAccessAndOpportunities.test.js` (5/5)
  - `tests/employerOrganizationArchitecture.test.js` (6/6)
  - `tests/publicCareerOpportunities.test.js` (3/3)
  - `tests/smtpOtp.test.js` (10/10)
  - `tests/codingProblemBank.test.js` (7/7)
- **Client Lint (`npm run lint`):** `0` errors, `2` warnings across `146` files (down from `17`).
- **Client Test Suites (`node --test tests/*.test.mjs` across 11 suites):** **45 / 45 passing** (including `tests/phaseDGuards.test.mjs` 4/4).
- **Client Production Build (`npm run build`):** `vite build` succeeded in `2.96s` (`dist/assets/index-DM6No8e7.js`).

---

## Phase E — Exams Studio, Community, Hackathons, Persistent Storage & Admin Center (`VERIFIED`)

### Implemented Changes (E1–E5)
- **E1 (`Exam Studio, Question Banks & Update API`):**
  - Added `updateExam` in `server/src/modules/learning/services/examService.js` (with section/questionRef validation, institution/department authorization, and idempotent `EXAM_PUBLISHED` notifications) and wired `PATCH /api/v1/exams/:examId` across `examController.js` and `examRoutes.js`.
  - Created `client/src/pages/learning/ExamBuilderPage.jsx` mounted at `/exams/studio` and `/exams/:examId/edit` in `App.jsx`, added `updateExam`, `publishExam`, and Question Bank helpers on `learningAPI`, and added studio links in `ExamsListPage.jsx` and `AdminAssessmentsPage`.
- **E2 (`Community Module & Moderation`):**
  - Created `server/src/modules/community/` (`CommunityPost`, `CommunityComment`, `CommunityReport`, `communityService`, `communityController`, `communityRoutes`, exported in `models/index.js`, mounted at `/api/v1/community` and `/api/community`).
  - Added `communityAPI` in `client/src/services/api.js` and replaced the `CommunityPage.jsx` stub with full scoped discussions, comments, upvotes, duplicate-guarded reporting, and moderation controls.
- **E3 (`Hackathons Module & Judging`):**
  - Created `server/src/modules/hackathons/` (`Hackathon`, `HackathonTeam`, `HackathonSubmission`, `hackathonService`, `hackathonController`, `hackathonRoutes`, exported in `models/index.js`, mounted at `/api/v1/hackathons` and `/api/hackathons`) with team invite codes, HTTP/HTTPS submission validation, judge rubric scoring, leaderboard ranking, and `HACKATHON_UPDATE` notifications.
  - Added `hackathonAPI` in `client/src/services/api.js` and replaced the `HackathonsPage.jsx` stub with full event management, team squad formation, project submission, judging, and leaderboard UI.
- **E4 (`Persistent Object Storage & Tenant Document Binary Support`):**
  - Enhanced `server/src/modules/storage/storageProvider.js` with `STORAGE_UPLOAD_ROOT` configuration, `statObject()`, and pluggable `registerStorageProvider()` / `resetStorageProvider()` hooks.
  - Extended `tenantDocumentModel.js`, `tenantDocumentService.js`, `tenantDocumentController.js`, `tenantDocumentRoutes.js`, and `app.js` with `POST /api/v1/tenant-documents/upload` and `GET /api/v1/tenant-documents/:id/download` (preserving backward-compatible `fileReference`).
- **E5 (`Admin Center Integration`):**
  - Connected `AdminCommunityPage` and `AdminHackathonsPage` in `client/src/pages/admin/AdminModulesPages.jsx` to live `communityAPI` and `hackathonAPI` endpoints, added `Community` and `Hackathons` hub tabs inside `AdminLayout.jsx` (preserving exact 4-group/8-item platform nav and 5 institution nav items).
- **Tests:** Created `server/tests/phaseEModulesStorage.test.js` (4/4) and `client/tests/phaseEGuards.test.mjs` (3/3).

### Verification Results (Phase E)
- **Server Test Suites (`node --test --test-concurrency=4` across 13 suites):** **77 / 77 passing** (0 failures, zero `{ new: true }` deprecation warnings):
  - `tests/phaseEModulesStorage.test.js` (4/4)
  - `tests/phaseDProfileNotifications.test.js` (3/3)
  - `tests/phaseCRecruitmentPlacement.test.js` (4/4)
  - `tests/phaseBInstitutionWorkflows.test.js` (4/4)
  - `tests/phaseARegression.test.js` (4/4)
  - `tests/rbac.test.js` (11/11)
  - `tests/platformAdminGovernance.test.js` (7/7)
  - `tests/assignmentsNotifications.test.js` (9/9)
  - `tests/recruitmentAccessAndOpportunities.test.js` (5/5)
  - `tests/employerOrganizationArchitecture.test.js` (6/6)
  - `tests/publicCareerOpportunities.test.js` (3/3)
  - `tests/smtpOtp.test.js` (10/10)
  - `tests/codingProblemBank.test.js` (7/7)
- **Client Lint (`npm run lint`):** `0` errors, `2` warnings across `148` files.
- **Client Test Suites (`node --test tests/*.test.mjs` across 12 suites):** **48 / 48 passing** (including `tests/phaseEGuards.test.mjs` 3/3).
- **Client Production Build (`npm run build`):** `vite build` succeeded in `1.88s` (`dist/assets/index-B2A567bV.js`).
