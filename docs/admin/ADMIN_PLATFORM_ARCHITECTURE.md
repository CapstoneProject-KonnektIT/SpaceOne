# SpaceOne — Platform Administration Center Architecture

**Branch:** `develop`  
**Stack:** MERN (React 19 + Vite, Node.js + Express, MongoDB + Mongoose)

## 1. Architectural Overview

The SpaceOne Platform Administration Center extends the existing `server/src/modules/rbac` and `client/src` architecture into a full-stack governance control center without duplicating authentication, OAuth, OTP, Learning, Assessment, Coding, or Tenant models.

### Backend Modular Layout (`server/src/modules/rbac/`)
- `roles.js` — Canonical definitions of the 8 predefined roles, hierarchy ranks, and non-destructive legacy role normalizers (`USER` -> `INDIVIDUAL_USER`, `TEACHER`/`faculty` -> `INSTITUTION_TEACHER`, `tpo` -> `INSTITUTION_MODERATOR`, `tenantAdmin` -> `INSTITUTION_ADMIN`).
- `permissions.js` — Centralized permission registry covering 11 module namespaces (`users`, `institutions`, `learning`, `assessments`, `coding`, `hackathons`, `community`, `career`, `security`, `integrations`, `platform`), including `PERMISSION_CATALOG` metadata (`key`, `module`, `label`, `description`, `sensitivity`, `scope`, `assignable`, `platformAdminOnly`, `usedBy`) and `ROLE_CATALOG`.
- `rbacService.js` — Database-backed effective authorization evaluation with a centralized **Super Admin Wildcard** that automatically grants `PLATFORM_SUPER_ADMIN` all current and future registered permissions while strictly enforcing `user.status === 'ACTIVE'`, JWT authentication, `tokenVersion`, validation, and anti-self-modification invariants.
- `models/AuditLog.js` — Append-only security audit trail (no update/delete API routes exposed).
- `models/PlatformSetting.js` — Singleton MongoDB collection (`key: 'default'`) for operational settings, default account policies, notification settings, and module feature flags. Environment secrets are never stored in MongoDB or returned to the browser.
- `services/`:
  - `adminDashboardService.js` — MongoDB aggregation pipelines (`$facet`, `$group`, `$dateToString`) for platform overview KPIs, date-windowed trends, and module telemetry.
  - `adminUserService.js` — Server-side paginated/filtered/sorted user directory, rich user detail, permitted profile edits, suspension/reactivation, session revocation, and institution role assignments.
  - `adminRoleService.js` — Live role user/membership counts, inherited vs direct permissions breakdown, and searchable permission explorer.
  - `adminInstitutionService.js` — Institution directory with aggregated member counts (no N+1), creation, approval, suspension/reactivation, scoped membership management, and tenant document verification.
  - `adminModuleService.js` — Learning, Assessment, and Coding administration views (strictly stripping hidden test cases, reference solutions, and exam answer keys).
  - `adminSecurityService.js` — Security event aggregation (`AuditLog` + `RefreshSession` token reuse alerts) and individual/bulk session revocation.
  - `adminSettingsService.js` — Persisted `PlatformSetting` CRUD and non-secret live provider readiness inspection.
- `controllers/adminController.js` & `routes/adminRoutes.js` — Mounted at `/api/v1/admin` and `/api/admin` with `authenticate`, `validateObjectId`, `adminMutationLimiter`, `requirePlatformRole`, `requireInstitutionRole`, `requireRole`, and `requirePermission`.

### Frontend Layout & Route Structure (`client/src/`)
- `layouts/AdminLayout.jsx` & `styles/admin.css` — Collapsible permission-aware sidebar, breadcrumbs, light/dark theme toggle, active institution scope selector, and responsive tables/modals.
- `components/admin/AdminUI.jsx` — Reusable `AdminStatCard`, `AdminMiniBarChart`, `AdminConfirmModal` (with mandatory justification & audit confirmation checkbox), `AdminToast`, `AdminSkeleton`, and honest `AdminComingSoon` views.
- Platform Administration Center routes (`/admin/*`) and scoped Institution Administration Portal (`/institution-admin/*`) protected by `ProtectedRoute` + backend enforcement on every request.

## 2. Future Module Integration Contract
Community Moderation, Hackathons & Events, and Career Passport currently have no backend models or business logic and render explicit **"Module Not Implemented • Coming Soon"** views with zero fabricated statistics. Pre-registered permissions (`community:*`, `hackathons:*`, `career:*`) are already defined in `permissions.js`; once backend modules are implemented, `PLATFORM_SUPER_ADMIN` inherits access automatically via the central wildcard.
