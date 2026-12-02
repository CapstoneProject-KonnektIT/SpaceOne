# SpaceOne — Recruitment & Talent Marketplace Implementation Plan

## Phases Mapped to Delivery Stages

1. **Stage 1 (Phase 0):** Audit repository, reuse points, RBAC conventions, and author `RECRUITMENT_ARCHITECTURE.md`, `RECRUITMENT_RBAC_MATRIX.md`, `RECRUITMENT_IMPLEMENTATION_PLAN.md`, and `RECRUITMENT_IMPLEMENTATION_PROGRESS.md`.
2. **Stage 2 (Phases 1 & 9 Models/RBAC):**
   - Integrate `RECRUITER_ADMIN`, `RECRUITER`, `recruiter:*`, and `recruitment:*` permissions into central backend RBAC (`roles.js`, `permissions.js`, `rbacService.js`, `rbacMiddleware.js`, `adminRoleService.js`).
   - Extend `User` (`careerProfile`), `Notification`, and `PlatformSetting`.
   - Create the 12 Mongoose schemas under `server/src/modules/recruitment/models/`.
   - Run existing `rbac.test.js` and `adminPlatform.test.js` regression checks.
3. **Stage 3 (Phases 2, 4, 5, 6, 7, 8, 10, 11 Services & APIs):**
   - Implement reusable `aiProviderService.js` (Gemini REST client + non-secret status).
   - Implement org onboarding/members/verification, privacy & visibility controls, consent-filtered candidate discovery, opportunity lifecycle, student applications & withdrawals, shortlists/invitations/pipeline, AI Talent Search, and Platform Admin governance services.
   - Expose rate-limited Express routes at `/api/v1/recruitment` (`/api/recruitment`) and `/api/v1/admin/recruitment` (`/api/admin/recruitment`).
4. **Stage 4 (Frontend RBAC, API & Design System):**
   - Update `client/src/constants/rbac.js`, `AuthContext.jsx`, `useRole.js`, `usePermission.js`, `api.js`, `formatters.js`, and create `client/src/styles/recruitment.css` adhering to `DESIGN.md` / `tokens.css`.
5. **Stage 5 (Phases 3, 5, 7, 8 Recruiter UI):**
   - Build standalone `RecruiterLayout.jsx` (9 nav items), `RecruiterOnboardingPage`, `RecruiterOverviewPage`, `RecruiterTalentSearchPage`, `RecruiterCandidateProfilePage`, `RecruiterSavedCandidatesPage`, `RecruiterOpportunitiesPage`, `RecruiterApplicationsPage`, `RecruiterPipelinePage`, `RecruiterAiSearchPage`, `RecruiterOrganizationPage`, and `RecruiterSettingsPage`.
6. **Stage 6 (Phases 4, 6, 11 Student Careers, Career Passport Edit & Admin UI):**
   - Build `CareerOpportunitiesPage`, `MyApplicationsPage`, `RecruiterInvitationsPage`, `CareerVisibilityPage`, `AdminRecruitmentPage`.
   - Enhance `CareerPassportPage.jsx` with editable `careerProfile` sections.
   - Integrate student `Careers` links into `Sidebar.jsx`, `AdminRecruitmentPage` into `AdminLayout.jsx` hub tabs, and wire routes cleanly in `App.jsx`.
7. **Stage 7 (Phase 13 Verification & Live QA):**
   - Add `server/tests/recruitment.test.js` and `client/tests/recruitment.test.mjs`.
   - Run full backend (`--test-concurrency=2`) & frontend test suites, `oxlint`, and `vite build`.
   - Conduct live browser verification in Light & Dark themes across Desktop & Mobile.
   - Finalize `RECRUITMENT_IMPLEMENTATION_PROGRESS.md` without committing or pushing changes.
