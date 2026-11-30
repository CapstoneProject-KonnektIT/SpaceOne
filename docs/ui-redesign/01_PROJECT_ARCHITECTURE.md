# SpaceOne Project Architecture Audit

> **Scope:** Read-only architectural audit of `D:\Sem 7\Capstone\SpaceOne` (branch `develop`). Every file path, dependency version, model, endpoint, middleware, and CSS rule below was verified directly from source code.

---

## 1. Executive Summary & Key Counts

| Metric | Exact Count | Notes |
| --- | ---: | --- |
| **Unique Mongoose Models** | **34** | Across `server/src/modules/*/models/` (27: 5 coding + 6 identity + 13 learning + 1 notifications + 2 rbac) and `server/src/models/*Model.js` (7 tenant/document models). Excludes 6 re-export alias files and `models/index.js`. |
| **Unique Canonical API Endpoints** | **192** | `GET /api/health` (1) + 191 canonical `(Method, Path)` routes under `/api/v1/*` (includes 3 `/attempts/*` route aliases for `/exams/attempts/*`). All 191 `/api/v1/*` endpoints are also mirrored under `/api/*`, plus 27 nested sub-router mount points under `/tenants/:tenantId/*`. |
| **Reusable Frontend Components** | **23** | 18 exported components across 13 files in `client/src/components/` (16 actively used + 2 unused: `Navbar`, `PermissionGuard`) and 5 layout shell components across 3 files in `client/src/layouts/`. |
| **Server Test Suites** | **13** | Node native `node --test` suites in `server/tests/*.test.js` (+ 2 helpers in `server/tests/helpers/`). |
| **Client Test Suites** | **2** | Node native `node --test` suites in `client/tests/*.test.mjs`. |

Monorepo workspace scripts in [`package.json`](file:///D:/Sem%207/Capstone/SpaceOne/package.json):
- `dev`: `concurrently -n "server,client" -c "blue,green" "npm run server" "npm run client"`
- `build:client`: `npm run build --prefix client`
- `test`: `npm run test --prefix server`
- `seed` / `seed:coding`: delegates to `server/package.json`

---

## 2. Frontend Architecture (`client/`)

### 2.1 Stack & Build Tooling
From [`client/package.json`](file:///D:/Sem 7/Capstone/SpaceOne/client/package.json), [`client/vite.config.js`](file:///D:/Sem 7/Capstone/SpaceOne/client/vite.config.js), [`client/index.html`](file:///D:/Sem%207/Capstone/SpaceOne/client/index.html), [`client/src/main.jsx`](file:///D:/Sem%207/Capstone/SpaceOne/client/src/main.jsx), and [`client/.oxlintrc.json`](file:///D:/Sem%207/Capstone/SpaceOne/client/.oxlintrc.json):

| Layer | Package / Tool | Version / Configuration |
| --- | --- | --- |
| **UI Runtime** | `react`, `react-dom` | `^19.2.8` (mounted with `<StrictMode>` in `client/src/main.jsx`) |
| **Routing** | `react-router-dom` | `^7.18.4` (`BrowserRouter`, nested layout `<Route>` shells, `<Outlet />`) |
| **Bundler / Dev Server** | `vite`, `@vitejs/plugin-react` | `^8.3.0` / `^6.1.1`; dev port `5173`, proxies `/api` -> `http://localhost:5000` (`changeOrigin: true`) |
| **Code Editor** | `@uiw/react-codemirror` | `^4.25.12` + `@codemirror/theme-one-dark` (`^6.1.3`) + `@codemirror/view` (`keymap`) |
| **CodeMirror 6 Languages (6)** | `@codemirror/lang-cpp` (`^6.0.3`), `@codemirror/lang-go` (`^6.0.1`), `@codemirror/lang-java` (`^6.0.2`), `@codemirror/lang-javascript` (`^6.2.5`), `@codemirror/lang-python` (`^6.2.1`), `@codemirror/lang-rust` (`^6.0.2`) | Used in [`ProblemWorkspacePage.jsx`](file:///D:/Sem%207/Capstone/SpaceOne/client/src/pages/coding/ProblemWorkspacePage.jsx) (`c` reuses `cpp()`) |
| **Linter** | `oxlint` | `^1.81.0`; `.oxlintrc.json` enables `react` & `oxc` plugins with `react/rules-of-hooks: error` and `react/only-export-components: warn` |
| **HTML Bootstrap & Fonts** | `client/index.html` | Loads Google Fonts `Inter` (400/500/600/700); runs synchronous pre-paint inline script reading `localStorage['spaceone-theme']` to set `data-theme`, `.dark` class, and `colorScheme` on `<html>` to prevent FOUC |

### 2.2 Routing Shells & Route Map (`client/src/App.jsx`)
[`client/src/App.jsx`](file:///D:/Sem%207/Capstone/SpaceOne/client/src/App.jsx) wraps the tree in `<ThemeProvider>` -> `<BrowserRouter>` -> `<AuthProvider>` -> `<Routes>` across **6 distinct route shells**:

1. **Public Marketing Shell (`PublicLayout`)** — sticky public header (`BrandMark`, Courses/Coding Arena/Assessments links, theme toggle, Sign in/Get started or Dashboard CTA), no left sidebar:
   - `/` -> `HomePage`
2. **Authentication & Status Shell (`AuthLayout`)** — minimal header (`BrandMark` + theme toggle), centered main column:
   - `/login`, `/register`, `/verify-email`, `/oauth/callback`, `/auth/callback/:provider`, `/forbidden`, `/unauthorized`
3. **Distraction-Free Focus Player Shell (`FocusLayout`)** — guarded by `<ProtectedRoute />`, no sidebar or topbar:
   - `/courses/:courseId/learn` -> `CoursePlayerPage`
   - `/exams/:examId/take` -> `ExamPlayerPage`
4. **Main Application Shell (`AppLayout`)** — fixed left [`Sidebar.jsx`](file:///D:/Sem%207/Capstone/SpaceOne/client/src/components/Sidebar.jsx) + [`TopNavbar.jsx`](file:///D:/Sem%207/Capstone/SpaceOne/client/src/components/TopNavbar.jsx):
   - Public-accessible inside shell: `/courses`, `/courses/:courseId`, `/exams`, `/coding`, `/coding/problems/:idOrSlug`, `/hackathons`, `/community`, `/passport`
   - Authenticated (`<ProtectedRoute />`): `/dashboard`, `/profile`, `/settings` (renders `ProfilePage`), `/assignments/:assignmentId`, `/coding/progress`
   - Permission-guarded authoring (`<ProtectedRoute requiredPermissions={[...]}>`):
     - `LEARNING_CREATE_COURSE | LEARNING_UPDATE_COURSE`: `/courses/create`, `/courses/:courseId/manage`
     - `ASSIGNMENTS_CREATE`: `/courses/:courseId/assignments/create`, `/assignments/create`
     - `CODING_CREATE_PROBLEM | CODING_UPDATE_PROBLEM`: `/coding/problems/new`, `/coding/problems/:problemId/edit`
5. **Standalone Platform Administration Center (`AdminLayout mode="platform"`)** — **never nested inside `AppLayout`**; guarded by `ADMIN_CENTER_ROLES` (`PLATFORM_SUPER_ADMIN`, `PLATFORM_ADMIN`, `PLATFORM_SUPPORT`, `INSTITUTION_ADMIN`, `INSTITUTION_MODERATOR`):
   - `PLATFORM_STAFF_ROLES` (`SUPER_ADMIN`, `ADMIN`, `SUPPORT`): `/admin` (`index`), `/admin/users`, `/admin/users/:userId`, `/admin/institutions`, `/admin/memberships`, `/admin/learning`, `/admin/assessments`, `/admin/coding`, `/admin/community`, `/admin/hackathons`, `/admin/career`, `/admin/security`, `/admin/sessions`, `/admin/audit-logs`, `/admin/integrations`
   - `PLATFORM_ADMIN_ROLES` (`SUPER_ADMIN`, `ADMIN`): `/admin/coding/quota`, `/admin/settings`
   - `PLATFORM_STAFF_ROLES + INSTITUTION_ADMIN`: `/admin/roles`, `/admin/permissions`, `/admin/institutions/:institutionId`
   - All `ADMIN_CENTER_ROLES`: `/admin/documents`
6. **Standalone Scoped Institution Portal (`AdminLayout mode="institution"`)** — guarded by `[...PLATFORM_ADMIN_ROLES, 'INSTITUTION_ADMIN']`:
   - `/institution-admin` (`index`, `members`, `invitations`, `documents`, `custom-fields`, `analytics`, `settings`) -> all render `AdminInstitutionDetailPage` with `scopedPortal` and distinct `defaultTab` props.
7. **Fallback**: `*` redirects to `/`.
   - *Note:* `client/src/pages/AdminDashboardPage.jsx` is a legacy pre-redesign admin page not mounted anywhere in `App.jsx`.

### 2.3 CSS Layering & Theme Architecture
Styles load in this exact cascade order:
1. [`client/src/main.jsx`](file:///D:/Sem%207/Capstone/SpaceOne/client/src/main.jsx) imports `./index.css`, which `@import './styles/tokens.css'` first and then defines base `:root` / `:root[data-theme='dark']` / `html.dark` overrides (`#0b1120`, `#1e293b`, etc.) plus global dark overrides for `.app-shell-root`, `.auth-card-modern`, `.card`, `.topbar-dropdown`, inputs, and buttons.
2. [`client/src/styles/tokens.css`](file:///D:/Sem%207/Capstone/SpaceOne/client/src/styles/tokens.css) defines the Material 3 / Cloud Console semantic token set (`--color-primary: #1A73E8` light / `#8AB4F8` dark, `--color-bg`, `--color-card`, `--color-sidebar`, `--color-text-*`, semantic `--color-success|warning|error|info`, spacing `--space-1..8`, radii `--radius-sm..full`, `--sidebar-width: 244px`, `--topbar-height: 60px`) AND legacy variable aliases (`--primary`, `--brand-primary`, `--bg-main`, `--bg-card`, `--bg-input`, `--border-color`, `--text-main`, `--text-muted`).
3. [`client/src/App.jsx`](file:///D:/Sem%207/Capstone/SpaceOne/client/src/App.jsx) imports `./App.css` (5,416 lines of legacy + module-specific styles for navbar, auth, learning, course player, exams, homepage, dashboard, coding workspace, problem list, and coming-soon pages) followed by `./styles/designSystem.css` (1,225 lines of Material 3 override rules using `!important` to restyle shell, buttons, cards, forms, `.so-*` brand/status/modal/coding-profile/landing/preview primitives, and dark-mode contrast fixes).
4. [`client/src/layouts/AdminLayout.jsx`](file:///D:/Sem%207/Capstone/SpaceOne/client/src/layouts/AdminLayout.jsx) lazily/scoped-imports `../styles/admin.css` (599 lines defining `.adm-*` namespace variables `--adm-bg`, `--adm-surface`, `--adm-accent: #5b3df5`, etc.). `designSystem.css` lines 786–796 override `.adm-shell` `--adm-*` variables with `var(--color-*)` tokens (`!important`) so Admin Center inherits the `#1A73E8` / `#8AB4F8` Material 3 palette.
5. [`client/src/pages/coding/codingThemes.js`](file:///D:/Sem%207/Capstone/SpaceOne/client/src/pages/coding/codingThemes.js) exports `LANGUAGE_THEMES` and `getLanguageTheme(langKey)` for syntax/badge accents across all 7 canonical coding languages (`python`, `javascript`, `cpp`, `c`, `java`, `go`, `rust`).
6. [`client/src/context/ThemeContext.jsx`](file:///D:/Sem%207/Capstone/SpaceOne/client/src/context/ThemeContext.jsx) persists `'spaceone-theme'` (`'light' | 'dark'`, default `'light'`) in `localStorage`, syncs cross-tab via `window` `storage` event, and writes `html[data-theme]`, `html.classList.toggle('dark')`, and `html.style.colorScheme`.

---

## 3. Backend Architecture (`server/`)

### 3.1 Runtime Stack & Boot Sequence
From [`server/package.json`](file:///D:/Sem%207/Capstone/SpaceOne/server/package.json), [`server/src/server.js`](file:///D:/Sem%207/Capstone/SpaceOne/server/src/server.js), and [`server/src/config/database.js`](file:///D:/Sem%207/Capstone/SpaceOne/server/src/config/database.js):
- **Framework:** `express` `^5.2.1`, **ODM:** `mongoose` `^9.11.0`
- **Security & Infra:** `bcryptjs` `^3.0.3`, `jsonwebtoken` `^9.0.3`, `cookie-parser` `^1.4.7`, `cors` `^2.8.6`, `express-rate-limit` `^8.7.1`, `nodemailer` `^10.6.1`, `dotenv` `^18.0.5`
- **Boot sequence (`server.js`):**
  1. Loads root `.env` then `server/.env`. In `production`, requires `JWT_ACCESS_SECRET` and `MONGODB_URI` (exits `1` if missing).
  2. Calls `connectDB()` (`serverSelectionTimeoutMS: 10000`; masks credentials when logging).
  3. When `mongoose.connection.readyState === 1`, calls `initializeCodingModule()` (validates coding config, runs quota ledger conservation check & sweep; exits `1` on fatal error).
  4. Starts HTTP server on `process.env.PORT || 5000`.
  5. Outside `NODE_ENV === 'test'`, verifies SMTP connectivity asynchronously via `emailService.verifySmtpConnection()` if configured.

### 3.2 Express Middleware Pipeline (`server/src/app.js`)
From [`server/src/app.js`](file:///D:/Sem%207/Capstone/SpaceOne/server/src/app.js) and `server/src/middleware/*`:

| Order | Middleware | Source | Behavior |
| ---: | --- | --- | --- |
| 1 | `cors({ origin, credentials: true })` | `app.js` | Allows requests with no `Origin`; normalizes `FRONTEND_URL` / `CLIENT_URL` comma-separated origins; defaults to `http://localhost:5173` outside production when unset. |
| 2 | `cookieParser()` | `cookie-parser` | Parses `refreshToken`, `oauth_state`, and optional `accessToken` cookies. |
| 3 | `express.json()` / `express.urlencoded({ extended: true })` | `express` | Body parsing. |
| 4 | `requestLogger` | [`requestLoggerMiddleware.js`](file:///D:/Sem%207/Capstone/SpaceOne/server/src/middleware/requestLoggerMiddleware.js) | Active when `NODE_ENV !== 'test'`; logs `[SpaceOne] METHOD /url -> STATUS (Xms)` on `res.on('finish')`. |
| 5 | `institutionContext` | [`institutionContext.js`](file:///D:/Sem%207/Capstone/SpaceOne/server/src/middleware/institutionContext.js) | Mounted globally in `app.js` **and** explicitly after `authenticate`/`optionalAuthenticate` in `codingRoutes.js`. Reads `x-institution-id` header, `params.institutionId`, or `query.institutionId`; verifies active `InstitutionMembership` (or grants platform admin override). *(Note: On global pre-route execution, `req.user` is not yet populated, so `req.institution` resolves to `null` globally unless the route re-runs `institutionContext` after `authenticate`.)* |
| 6 | Route-level Rate Limiters | [`rateLimiter.js`](file:///D:/Sem%207/Capstone/SpaceOne/server/src/middleware/rateLimiter.js) + inline limiters | `express-rate-limit` instances (`authRateLimiter` 30/15m, `otpRequestIpLimiter` 12/15m, `otpSendAccountRateLimiter` 6/15m keyed by user/email+IP, `otpVerifyIpLimiter` 20/15m, `executionRateLimiter` 20/1m in `codingRoutes`, `adminMutationLimiter` 90/1m in `adminRoutes`, `profileMutationLimiter` 30/1m in `profileCodingPlatformRoutes`; relaxed to `1000` in `NODE_ENV === 'test'`). *(Note: [`rateLimitMiddleware.js`](file:///D:/Sem%207/Capstone/SpaceOne/server/src/middleware/rateLimitMiddleware.js) is an unused custom in-memory limiter not mounted in `app.js` or routes.)* |
| 7 | `validateObjectId(...paramNames)` | [`validateObjectId.js`](file:///D:/Sem%207/Capstone/SpaceOne/server/src/middleware/validateObjectId.js) | Rejects malformed MongoDB ObjectIds with HTTP `400` before reaching controllers. |
| 8 | 404 & Global Error Handler | `app.js` lines 126–178 | `app.js` defines its own inline 404 JSON responder and global error middleware (handles Mongoose `11000` -> `409`, `ValidationError` -> `400`, `CastError` -> `400`, sets `Retry-After` if `err.retryAfterSeconds` is numeric, returns `{ success: false, code?, retryAfterSeconds?, attemptsRemaining?, message }`). *(Note: [`errorMiddleware.js`](file:///D:/Sem%207/Capstone/SpaceOne/server/src/middleware/errorMiddleware.js) exists on disk as a standalone alternative returning `422` for `ValidationError`, but is not imported by `app.js`.)* |

---

## 4. Database Architecture (34 Unique Mongoose Models)

Inspection of every file in `server/src/models/` and `server/src/modules/*/models/` confirms **34 unique Mongoose models** (distinct `mongoose.model(...)` schemas/collections) and **7 compatibility/barrel files**.

### 4.1 Unique Mongoose Models by Module

| # | Model Name | Source File | Module | Key Purpose |
| ---: | --- | --- | --- | --- |
| 1 | `User` | `server/src/modules/identity/models/User.js` | Identity | Global user accounts (`email`, `passwordHash`, `platformRole`, `grantedPermissions`, `status`, `tokenVersion`, `isEmailVerified`, `authProviders[]`) |
| 2 | `Institution` | `server/src/modules/identity/models/Institution.js` | Identity | Academic institutions/organizations (`slug`, `institutionType`, `status`, `verificationStatus`) |
| 3 | `InstitutionMembership` | `server/src/modules/identity/models/InstitutionMembership.js` | Identity | Scoped user-institution memberships (`role`, `status`, `batch`; unique `{ userId, institutionId }`) |
| 4 | `RefreshSession` | `server/src/modules/identity/models/RefreshSession.js` | Identity | Hashed refresh token sessions (`tokenHash`, `family`, `replacedByTokenHash`, `isRevoked`, TTL on `expiresAt`) |
| 5 | `VerificationToken` | `server/src/modules/identity/models/VerificationToken.js` | Identity | Hashed password reset tokens & HMAC-SHA256 6-digit email OTPs (`attempts`, `maxAttempts`, `usedAt`, TTL on `expiresAt`) |
| 6 | `ExternalCodingPlatform` | `server/src/modules/identity/models/ExternalCodingPlatform.js` | Identity | User's external developer/coding profile links (`platformName`, `profileUrl`) |
| 7 | `AuditLog` | `server/src/modules/rbac/models/AuditLog.js` | RBAC | Append-only security & admin audit trail (`actorId`, `targetUserId`, `action`, `institutionId`, `status`, `metadata`) |
| 8 | `PlatformSetting` | `server/src/modules/rbac/models/PlatformSetting.js` | RBAC | Singleton platform config (`maintenanceMode`, `registrationEnabled`, `defaultAccountPolicies`, `featureFlags`, `notificationSettings`) |
| 9 | `Notification` | `server/src/modules/notifications/models/Notification.js` | Notifications | Per-user inbox notifications (`type`, `resourceType`, `resourceId`, `dedupeKey`, `isRead`) |
| 10 | `Course` | `server/src/modules/learning/models/Course.js` | Learning | Courses (`slug`, `scope`, `institutionId`, `ownerId`, `instructors`, `status`, text index) |
| 11 | `CourseModule` | `server/src/modules/learning/models/CourseModule.js` | Learning | Ordered modules within a course |
| 12 | `Lesson` | `server/src/modules/learning/models/Lesson.js` | Learning | Ordered lessons (`video`, `text`, `file`, `link`, `resources[]`) |
| 13 | `Enrollment` | `server/src/modules/learning/models/Enrollment.js` | Learning | Learner course enrollment (`active`, `completed`, `dropped`; unique `{ userId, courseId }`) |
| 14 | `LearningProgress` | `server/src/modules/learning/models/LearningProgress.js` | Learning | Completed lessons & percentage per enrollment (`unique: enrollmentId`) |
| 15 | `Assignment` | `server/src/modules/learning/models/Assignment.js` | Learning | Course/institution assignments (`dueAt`, `targetAudience`, `contentVersion`, `notificationState`) |
| 16 | `AssignmentSubmission` | `server/src/modules/learning/models/AssignmentSubmission.js` | Learning | Student assignment submissions & embedded `grade` subdocument (`unique: { assignmentId, userId }`) |
| 17 | `CourseReview` | `server/src/modules/learning/models/CourseReview.js` | Learning | Star ratings & comments (`unique: { courseId, userId }`) |
| 18 | `QuestionBank` | `server/src/modules/learning/models/QuestionBank.js` | Learning | Scoped question banks (`ownerId`, `institutionId`) |
| 19 | `Question` | `server/src/modules/learning/models/Question.js` | Learning | `MCQ`, `SHORT_ANSWER`, `TRUE_FALSE` questions (`correctAnswer` & `explanation` `select: false`) |
| 20 | `Exam` | `server/src/modules/learning/models/Exam.js` | Learning | Timed assessments with `window`, `sections[]`, `attemptsAllowed` |
| 21 | `ExamAttempt` | `server/src/modules/learning/models/ExamAttempt.js` | Learning | Student attempt answers & timer (`in_progress`, `submitted`, `timed_out`, `abandoned`) |
| 22 | `ExamEvaluation` | `server/src/modules/learning/models/ExamEvaluation.js` | Learning | Auto & manual exam scoring (`unique: attemptId`) |
| 23 | `CodingProblem` | `server/src/modules/coding/models/Problem.js` | Coding | Coding challenges (`slug`, `sampleCases`, `testCases` `select: false`, `referenceSolutions` `select: false`) |
| 24 | `CodingSubmission` | `server/src/modules/coding/models/Submission.js` | Coding | Code judge submissions (`verdict`, `reservationId` unique sparse, `testResults`, `billingEvidence`) |
| 25 | `ProviderUsage` | `server/src/modules/coding/models/ProviderUsage.js` | Coding | Authoritative monthly quota ledger (`_id`: `YYYY-MM`, `activeReservations`, `days`, `inFlightCount`) |
| 26 | `ExecutionReservation` | `server/src/modules/coding/models/ExecutionReservation.js` | Coding | Immutable post-settlement execution reservation projection (`terminal` subdocument) |
| 27 | `QuotaDiscrepancy` | `server/src/modules/coding/models/QuotaDiscrepancy.js` | Coding | Append-only quota reconciliation discrepancy log (`OPEN` / `RESOLVED`) |
| 28 | `Tenant` | `server/src/models/tenantModel.js` | Tenant/Doc Verification | Legacy/mydv tenant organization entity (`slug`, `tenantType`, `verificationStatus`) — *distinct schema/collection from `Institution`* |
| 29 | `UserTenant` | `server/src/models/userTenantModel.js` | Tenant/Doc Verification | Legacy/mydv tenant membership (`role`: `student`/`faculty`/`tpo`/`tenantAdmin`) — *distinct schema/collection from `InstitutionMembership`* |
| 30 | `TenantDocument` | `server/src/models/tenantDocumentModel.js` | Tenant/Doc Verification | Uploaded tenant verification documents (`verificationStatus`, `fileReference`) |
| 31 | `DocumentType` | `server/src/models/documentTypeModel.js` | Tenant/Doc Verification | Platform or tenant-scoped document definitions (`key`, `scope`, `isRequired`) |
| 32 | `DocumentVerificationHistory` | `server/src/models/documentVerificationHistoryModel.js` | Tenant/Doc Verification | Immutable per-version document review audit records (`submissionVersion`, `decision`) |
| 33 | `CustomField` | `server/src/models/customFieldModel.js` | Tenant/Doc Verification | Dynamic field definitions (`scope`: `user`/`tenant`/`membership`, 9 `fieldType` values) |
| 34 | `CustomFieldValue` | `server/src/models/customFieldValueModel.js` | Tenant/Doc Verification | Typed custom field values (`textValue`, `numberValue`, `dateValue`, `booleanValue`, `arrayValue`) |

### 4.2 Re-Export / Compatibility Alias & Barrel Files (Not Separate Models)
- `server/src/models/User.js` -> re-exports `../modules/identity/models/User`
- `server/src/models/userModel.js` -> re-exports `./User`
- `server/src/models/Institution.js` -> re-exports `../modules/identity/models/Institution`
- `server/src/models/InstitutionMembership.js` -> re-exports `../modules/identity/models/InstitutionMembership`
- `server/src/models/RefreshSession.js` -> re-exports `../modules/identity/models/RefreshSession`
- `server/src/models/VerificationToken.js` -> re-exports `../modules/identity/models/VerificationToken`
- `server/src/models/index.js` -> barrel exporting Identity, RBAC, Notification, Tenant/Document Verification, and Learning models (omits Coding models, which are exported via `server/src/modules/coding/models/index.js`).
- *Dual-tenant architectural note:* `Tenant`/`UserTenant` (`server/src/models/*Model.js`) coexist alongside `Institution`/`InstitutionMembership` (`server/src/modules/identity/models/`). Root route files `server/src/routes/authRoutes.js`, `userRoutes.js`, and `institutionRoutes.js` are thin proxies forwarding to `server/src/modules/identity/routes/*`.

---

## 5. Authentication (AuthN) & Authorization (RBAC) Architecture

### 5.1 Authentication Flow (`AuthN`)
- **Access Token (In-Memory Only):** [`tokenUtils.js`](file:///D:/Sem%207/Capstone/SpaceOne/server/src/utils/tokenUtils.js) signs a short-lived JWT (`JWT_ACCESS_EXPIRY`, default `'15m'`) containing `{ userId, platformRole, canonicalRole, tokenVersion }`. On the client, [`client/src/services/api.js`](file:///D:/Sem%207/Capstone/SpaceOne/client/src/services/api.js) holds `inMemoryAccessToken` solely in module memory (never `localStorage`) and injects `Authorization: Bearer <token>` only for `isTrustedApiUrl` origins.
- **HttpOnly Refresh Cookie & Single-Flight Rotation:** `setRefreshTokenCookie` sets an `httpOnly`, `sameSite` (`lax` or `none` cross-origin in prod), `secure` (prod or `SameSite=None`) cookie named `refreshToken` scoped to `Path=/api` (and clears legacy `/api/auth`, `/api/v1/auth`, `/` paths). On `POST /api/v1/auth/refresh`, [`authService.js`](file:///D:/Sem%207/Capstone/SpaceOne/server/src/modules/identity/services/authService.js) hashes the token with SHA-256, checks `RefreshSession`, revokes the entire `family` on token reuse (`isRevoked || replacedByTokenHash`), and issues a rotated token. On the client, `refreshSessionSingleFlight()` deduplicates concurrent 401 retries / StrictMode mount restores via a shared `inFlightRefreshPromise`, skipping auto-refresh on `NO_AUTO_REFRESH_PATHS`.
- **Session Invalidation (`tokenVersion`):** [`sessionSecurity.js`](file:///D:/Sem%207/Capstone/SpaceOne/server/src/modules/rbac/sessionSecurity.js) increments `User.tokenVersion` atomically and revokes all active `RefreshSession` docs on `logout-all`, password change/reset, role changes, suspension, or owner bootstrap. [`authMiddleware.js`](file:///D:/Sem%207/Capstone/SpaceOne/server/src/middleware/authMiddleware.js) verifies `decoded.tokenVersion === user.tokenVersion` on every authenticated request.
- **Hashed 6-Digit SMTP OTP Verification:** `VerificationToken.hashOtp` computes keyed HMAC-SHA256 (`purpose:userId:otp`) using `JWT_ACCESS_SECRET` and compares via `crypto.timingSafeEqual`. `authService.js` enforces 5-minute expiry (`OTP_EXPIRY_MS`), 5 max attempts (`OTP_MAX_ATTEMPTS`) with atomic `$inc`, 60s resend cooldown (`OTP_RESEND_COOLDOWN_MS`), in-memory per-account send cap (5 per 15m), and atomic single-use `findOneAndUpdate` claiming.
- **Google & GitHub OAuth 2.0:** [`oauthService.js`](file:///D:/Sem%207/Capstone/SpaceOne/server/src/modules/identity/services/oauthService.js) signs a 10-minute JWT `state` + `nonce` (`oauth_state` HttpOnly cookie + single-use `consumedOAuthStates` replay guard), exchanges authorization codes server-side via native `fetch` (10s `AbortSignal.timeout`), verifies Google ID tokens (`iss`, `aud`, `exp`, `nonce`) or fetches GitHub `/user` + `/user/emails` requiring verified email, and supports `login` and authenticated `link` / `unlink` modes.

### 5.2 Role-Based Access Control (`RBAC`)
- **Backend (`server/src/modules/rbac/`):**
  - [`roles.js`](file:///D:/Sem%207/Capstone/SpaceOne/server/src/modules/rbac/roles.js): Defines 3 platform roles (`PLATFORM_SUPER_ADMIN` rank 30, `PLATFORM_ADMIN` rank 20, `PLATFORM_SUPPORT` rank 10), 4 institution roles (`INSTITUTION_ADMIN` rank 40, `INSTITUTION_TEACHER` rank 30, `INSTITUTION_MODERATOR` rank 20, `STUDENT` rank 10), baseline `INDIVIDUAL_USER`, and normalization maps (`USER -> INDIVIDUAL_USER`, `TEACHER -> INSTITUTION_TEACHER`, `faculty -> INSTITUTION_TEACHER`, `tpo -> INSTITUTION_MODERATOR`, `tenantAdmin -> INSTITUTION_ADMIN`, `student -> STUDENT`).
  - [`permissions.js`](file:///D:/Sem%207/Capstone/SpaceOne/server/src/modules/rbac/permissions.js): Defines **61** fine-grained `module:action` permissions (`PERMISSIONS`), `ROLE_PERMISSIONS` matrix (with `PLATFORM_SUPER_ADMIN` receiving all registered permissions as a central wildcard), `PERMISSION_CATALOG`, and `ROLE_CATALOG`.
  - [`rbacService.js`](file:///D:/Sem%207/Capstone/SpaceOne/server/src/modules/rbac/rbacService.js) & [`rbacMiddleware.js`](file:///D:/Sem%207/Capstone/SpaceOne/server/src/middleware/rbacMiddleware.js): Fail-closed guards (`requirePlatformRole`, `requireInstitutionRole`, `requireInstitutionAccess`, `requireRole`, `requirePermission`, `requireOwnership`) that query live MongoDB `InstitutionMembership`/`UserTenant` records rather than trusting token claims.
  - [`bootstrapOwner.js`](file:///D:/Sem%207/Capstone/SpaceOne/server/src/modules/rbac/bootstrapOwner.js): CLI-invoked idempotent promotion of `PLATFORM_OWNER_EMAIL` (must be active and email-verified).
  - [`auditService.js`](file:///D:/Sem%207/Capstone/SpaceOne/server/src/modules/rbac/auditService.js): Subscribes to `server/src/events/index.js` activity events and records sanitized `AuditLog` entries (redacting `password|secret|token|authorization|cookie|code|hash` keys).
- **Frontend (`client/src/`):**
  - [`constants/rbac.js`](file:///D:/Sem%207/Capstone/SpaceOne/client/src/constants/rbac.js): Mirrors `PLATFORM_ROLES`, `INSTITUTION_ROLES`, `ACCOUNT_TYPES`, `PERMISSIONS`, hierarchies, and `evaluateHasPermission` / `evaluateHasPlatformRole` / `evaluateHasInstitutionRole` / `evaluateHasRole`.
  - [`hooks/useRole.js`](file:///D:/Sem%207/Capstone/SpaceOne/client/src/hooks/useRole.js) & [`hooks/usePermission.js`](file:///D:/Sem%207/Capstone/SpaceOne/client/src/hooks/usePermission.js): Evaluate `AuthContext` `rbac` payload (`platformPermissions`, `institutionScopes`, `activeInstitutionId`).
  - [`components/ProtectedRoute.jsx`](file:///D:/Sem%207/Capstone/SpaceOne/client/src/components/ProtectedRoute.jsx): Route-level guard redirecting unauthenticated users to `/login` and unauthorized users to `/forbidden`.
  - [`components/RoleGuard.jsx`](file:///D:/Sem%207/Capstone/SpaceOne/client/src/components/RoleGuard.jsx) & [`components/PermissionGuard.jsx`](file:///D:/Sem%207/Capstone/SpaceOne/client/src/components/PermissionGuard.jsx): Declarative conditional-render wrappers (`RoleGuard` used in `Sidebar.jsx`; `PermissionGuard` currently unused across pages).

---

## 6. Third-Party Integrations & Testing Infrastructure

### 6.1 Third-Party Integrations
1. **Transactional Email (Nodemailer SMTP):** [`server/src/modules/identity/services/emailService.js`](file:///D:/Sem%207/Capstone/SpaceOne/server/src/modules/identity/services/emailService.js) creates a single cached `nodemailer` transporter (`SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM_EMAIL`, `SMTP_FROM_NAME`) with credential/OTP redaction (`sanitizeErrorReason`) and custom transporter injection for tests. [`server/src/modules/notifications/services/emailService.js`](file:///D:/Sem%207/Capstone/SpaceOne/server/src/modules/notifications/services/emailService.js) acts as a facade over the same transporter using branded templates in `modules/notifications/templates/`.
2. **Code Execution Sandbox (OnlineCompiler.io):** [`codingConfig.js`](file:///D:/Sem%207/Capstone/SpaceOne/server/src/modules/coding/config/codingConfig.js) and [`codeExecutionService.js`](file:///D:/Sem%207/Capstone/SpaceOne/server/src/modules/coding/services/codeExecutionService.js) integrate with OnlineCompiler.io (`/api/run-code-sync/` and `/api/run-tests/`) across 7 compilers (`python-3.14`, `javascript-node-24`, `g++-15`, `gcc-15`, `openjdk-25`, `go-1.26`, `rust-1.93`) with strict 100 KB payload limits, 2–8 submission test constraints, conservative `classifyOutcome` billing classification, and fail-closed `503` readiness checks backed by MongoDB `ProviderUsage` quota reservation/settlement.
3. **OAuth 2.0 Providers (Google & GitHub):** Native `fetch` server-side integration in `oauthService.js` (`GOOGLE_CLIENT_ID`/`SECRET`/`CALLBACK_URL` and `GITHUB_CLIENT_ID`/`SECRET`/`CALLBACK_URL`), with pluggable `setOAuthTransport` for tests.

### 6.2 Testing Infrastructure & CI
- **CI (`.github/workflows/ci.yml`):** Triggers on `push` / `pull_request` to `main` and `develop`; spins up `mongo:7` service on port `27017`, builds `client`, and runs `npm run test --prefix server`.
- **Backend Tests (`server/tests/`):** 13 `node --test` + `supertest` suites:
  - `adminAudit.test.js`, `adminPlatform.test.js`, `assignmentsNotifications.test.js`, `coding.test.js`, `codingPlatforms.test.js`, `codingProblemBank.test.js`, `codingQuota.test.js`, `identity.test.js`, `learning.test.js`, `oauth.test.js`, `rbac.test.js`, `smtpOtp.test.js`, `tenantService.test.js`.
  - Helpers: [`testDbUri.js`](file:///D:/Sem%207/Capstone/SpaceOne/server/tests/helpers/testDbUri.js) isolates each concurrent test suite into its own MongoDB database suffix (`resolveTestDbUri`); [`localCodeHarness.js`](file:///D:/Sem%207/Capstone/SpaceOne/server/tests/helpers/localCodeHarness.js) provides `createLocalJudgeTransport()` executing JS in Node `vm` and Python via batch `spawnSync` without network calls.
- **Frontend Tests (`client/tests/`):** 2 `node --test` static/utility regression suites:
  - [`codingPlatforms.test.mjs`](file:///D:/Sem%207/Capstone/SpaceOne/client/tests/codingPlatforms.test.mjs): validates `codingProfileLinks.js` URL safety and verifies removal of obsolete Coding Workspace files.
  - [`uxPhase1Phase2.test.mjs`](file:///D:/Sem%207/Capstone/SpaceOne/client/tests/uxPhase1Phase2.test.mjs): validates `formatters.js` and structural UX guards (`App.jsx` shell separation, `AdminLayout` nav count, `Sidebar` & `TopNavbar` cleanup).

---

## 7. Complete API Endpoint Appendix (192 Canonical Endpoints)

> **Mount Architecture in `server/src/app.js`:**
> - Health endpoint: `GET /api/health` (1 endpoint).
> - Canonical mounts (`/api/v1/...`): `auth` (19), `users` (3), `profile` (5), `institutions` (6), `admin` (56), `notifications` (4), `coding` (18), learning (`/courses`, `/lessons`, `/assignments`, `/assignment-submissions`, `/question-banks`, `/exams`, `/attempts` = 40), `tenants` (8), `memberships` (7), `document-types` (5), `tenant-documents` (6), `verification-history` (3), `custom-fields` (6), `custom-field-values` (5) -> **191** routes + **1** health = **192 canonical endpoints**.
> - Backward-compatible alias mounts (`/api/...`): Every `/api/v1/*` router is also mounted at `/api/*` (191 mirror paths).
> - Nested tenant sub-routers (`server/src/routes/tenantRoutes.js`): `/tenants/:tenantId/documents` (6), `/tenants/:tenantId/verification-history` (3), `/tenants/:tenantId/custom-fields` (6), `/tenants/:tenantId/custom-field-values` (5), and `/tenants/:tenantId/members` (7) re-mount those 27 routes under tenant scope with `validateObjectId('tenantId')` and (for documents, custom-field-values, and members) `authenticateToken` + `requireInstitutionAccess({ scopeType: 'tenant' })`.
> - Learning route aliases: `/api/v1/attempts/:attemptId/*` (3 routes) mirror `/api/v1/exams/attempts/:attemptId/*` using the same `examController` handlers.

### 7.1 System Health (`server/src/app.js`)
| Method | Canonical Path | Auth / RBAC Middleware | Controller / Handler |
| --- | --- | --- | --- |
| `GET` | `/api/health` | Public | Inline handler (`app.js`) |

### 7.2 Identity — Auth (`server/src/modules/identity/routes/authRoutes.js`)
*Mounted at `/api/v1/auth` and `/api/auth` (19 endpoints).*

| Method | Path (under mount) | Auth / RBAC & Rate Limit Middleware | Controller Handler |
| --- | --- | --- | --- |
| `POST` | `/register` | Public, `authRateLimiter`, `validateRegister` | `authController.register` |
| `POST` | `/login` | Public, `authRateLimiter`, `validateLogin` | `authController.login` |
| `POST` | `/refresh` | Public (HttpOnly `refreshToken` cookie) | `authController.refresh` |
| `POST` | `/logout` | Public (HttpOnly `refreshToken` cookie) | `authController.logout` |
| `POST` | `/forgot-password` | Public, `authRateLimiter` | `authController.forgotPassword` |
| `POST` | `/reset-password` | Public, `authRateLimiter` | `authController.resetPassword` |
| `POST` | `/verify-email` | `optionalAuthenticate`, `otpVerifyIpLimiter`, `validateVerifyEmailOtp` | `authController.verifyEmail` |
| `GET` | `/google` | `optionalAuthenticate` | `authController.startGoogleOAuth` |
| `GET` | `/google/callback` | `optionalAuthenticate`, `authRateLimiter` | `authController.handleGoogleCallback` |
| `POST` | `/google/callback` | `optionalAuthenticate`, `authRateLimiter` | `authController.handleGoogleCallback` |
| `GET` | `/github` | `optionalAuthenticate` | `authController.startGitHubOAuth` |
| `GET` | `/github/callback` | `optionalAuthenticate`, `authRateLimiter` | `authController.handleGitHubCallback` |
| `POST` | `/github/callback` | `optionalAuthenticate`, `authRateLimiter` | `authController.handleGitHubCallback` |
| `GET` | `/me` | `authenticate` | `authController.getMe` |
| `POST` | `/logout-all` | `authenticate` | `authController.logoutAll` |
| `POST` | `/change-password` | `authenticate`, `validateChangePassword` | `authController.changePassword` |
| `POST` | `/request-email-verification` | `optionalAuthenticate`, `otpRequestIpLimiter`, `otpSendAccountRateLimiter`, `validateRequestEmailOtp` | `authController.requestEmailVerification` |
| `POST` | `/providers/link` | `authenticate` | `authController.linkOAuthProvider` |
| `DELETE` | `/providers/:provider` | `authenticate` | `authController.unlinkOAuthProvider` |

### 7.3 Identity — Users & Profile Coding Platforms (`userRoutes.js`, `profileCodingPlatformRoutes.js`)
*Mounted at `/api/v1/users` (`/api/users`, 3 endpoints) and `/api/v1/profile` (`/api/profile`, 5 endpoints).*

| Method | Canonical Path | Auth / RBAC Middleware | Controller Handler |
| --- | --- | --- | --- |
| `GET` | `/api/v1/users/me` | `authenticate` | `userController.getProfile` |
| `PATCH` | `/api/v1/users/me` | `authenticate`, `validateProfileUpdate` | `userController.updateProfile` |
| `GET` | `/api/v1/users/me/memberships` | `authenticate` | `membershipController.getMyMemberships` |
| `GET` | `/api/v1/profile/coding-platforms` | `authenticate` | `externalCodingPlatformController.listMyCodingPlatforms` |
| `POST` | `/api/v1/profile/coding-platforms` | `authenticate`, `profileMutationLimiter` | `externalCodingPlatformController.addCodingPlatform` |
| `PATCH` | `/api/v1/profile/coding-platforms/:id` | `authenticate`, `profileMutationLimiter`, `validateObjectId('id')` | `externalCodingPlatformController.updateCodingPlatform` |
| `DELETE` | `/api/v1/profile/coding-platforms/:id` | `authenticate`, `profileMutationLimiter`, `validateObjectId('id')` | `externalCodingPlatformController.removeCodingPlatform` |
| `GET` | `/api/v1/profile/:userId/coding-platforms` | `authenticate`, `validateObjectId('userId')` | `externalCodingPlatformController.listUserCodingPlatforms` |

### 7.4 Identity — Institutions (`server/src/modules/identity/routes/institutionRoutes.js`)
*Mounted at `/api/v1/institutions` and `/api/institutions` (6 endpoints).*

| Method | Path (under mount) | Auth / RBAC Middleware | Controller Handler |
| --- | --- | --- | --- |
| `POST` | `/` | `authenticate`, `requirePlatformRole('PLATFORM_ADMIN')` | `institutionController.createInstitution` |
| `GET` | `/:institutionId` | `authenticate`, `requireInstitutionAccess({ allowPlatformSupport: true })` | `institutionController.getInstitution` |
| `GET` | `/:institutionId/memberships/me` | `authenticate` | `membershipController.getMyInstitutionMembership` |
| `POST` | `/:institutionId/memberships/invite` | `authenticate`, `authorizeInstitution(['INSTITUTION_ADMIN'])`, `validateInvite` | `membershipController.inviteMember` |
| `POST` | `/:institutionId/memberships/accept` | `authenticate` | `membershipController.acceptInvitation` |
| `PATCH` | `/:institutionId/memberships/:membershipId/status` | `authenticate`, `authorizeInstitution(['INSTITUTION_ADMIN'])`, `validateStatusUpdate` | `membershipController.updateStatus` |

### 7.5 RBAC & Platform Administration (`server/src/modules/rbac/routes/adminRoutes.js`)
*Mounted at `/api/v1/admin` and `/api/admin` (56 endpoints). `STAFF` = `PLATFORM_SUPPORT | PLATFORM_ADMIN | PLATFORM_SUPER_ADMIN`; `ADMINS` = `PLATFORM_ADMIN | PLATFORM_SUPER_ADMIN`.*

| Method | Path (under mount) | Auth / RBAC & Limiter Middleware | Controller Handler |
| --- | --- | --- | --- |
| `GET` | `/dashboard/overview` | `authenticate`, `requirePlatformRole(...STAFF)`, `requirePermission('platform:read_metrics')` | `adminController.getDashboardOverview` |
| `GET` | `/dashboard/activity` | `authenticate`, `requirePlatformRole(...STAFF)`, `requirePermission('platform:read_metrics')` | `adminController.getDashboardActivity` |
| `GET` | `/dashboard/module-statistics` | `authenticate`, `requirePlatformRole(...STAFF)`, `requirePermission('platform:read_metrics')` | `adminController.getDashboardModuleStatistics` |
| `GET` | `/permissions/matrix` | `authenticate` | `adminController.getPermissionMatrix` |
| `GET` | `/roles` | `authenticate`, `requireRole(...STAFF, 'INSTITUTION_ADMIN')` | `adminController.listRoles` |
| `GET` | `/roles/:roleId` | `authenticate`, `requireRole(...STAFF, 'INSTITUTION_ADMIN')` | `adminController.getRoleDetail` |
| `GET` | `/permissions` | `authenticate`, `requireRole(...STAFF, 'INSTITUTION_ADMIN')` | `adminController.listPermissions` |
| `GET` | `/permissions/usage` | `authenticate`, `requireRole(...STAFF, 'INSTITUTION_ADMIN')` | `adminController.getPermissionUsage` |
| `GET` | `/users` | `authenticate`, `requirePlatformRole(...STAFF)`, `requirePermission('users:read')` | `adminController.listUsers` |
| `POST` | `/users` | `authenticate`, `adminMutationLimiter`, `requirePlatformRole(...ADMINS)`, `requirePermission('users:create')` | `adminController.createUser` |
| `DELETE` | `/users/:userId` | `authenticate`, `adminMutationLimiter`, `validateObjectId('userId')`, `requirePlatformRole('PLATFORM_SUPER_ADMIN')`, `requirePermission('users:delete')` | `adminController.deleteUser` |
| `GET` | `/users/:userId` | `authenticate`, `validateObjectId('userId')`, `requirePlatformRole(...STAFF)`, `requirePermission('users:read')` | `adminController.getUserDetail` |
| `PATCH` | `/users/:userId` | `authenticate`, `adminMutationLimiter`, `validateObjectId('userId')`, `requirePlatformRole(...ADMINS)`, `requirePermission('users:update')` | `adminController.updateUserProfile` |
| `PATCH` | `/users/:userId/role` | `authenticate`, `adminMutationLimiter`, `validateObjectId('userId')`, `requirePlatformRole(...ADMINS)`, `requirePermission('users:manage_roles')` | `adminController.updateUserPlatformRole` |
| `POST` | `/users/:userId/platform-role` | `authenticate`, `adminMutationLimiter`, `validateObjectId('userId')`, `requirePlatformRole(...ADMINS)`, `requirePermission('users:manage_roles')` | `adminController.updateUserPlatformRole` |
| `PATCH` | `/users/:userId/status` | `authenticate`, `adminMutationLimiter`, `validateObjectId('userId')`, `requirePlatformRole(...ADMINS)`, `requirePermission('users:update')` | `adminController.updateUserAccountStatus` |
| `POST` | `/users/:userId/suspend` | `authenticate`, `adminMutationLimiter`, `validateObjectId('userId')`, `requirePlatformRole(...ADMINS)`, `requirePermission('users:suspend')` | `adminController.suspendUser` |
| `POST` | `/users/:userId/activate` | `authenticate`, `adminMutationLimiter`, `validateObjectId('userId')`, `requirePlatformRole(...ADMINS)`, `requirePermission('users:activate')` | `adminController.activateUser` |
| `POST` | `/users/:userId/revoke-sessions` | `authenticate`, `adminMutationLimiter`, `validateObjectId('userId')`, `requirePlatformRole(...ADMINS)`, `requirePermission('users:revoke_sessions')` | `adminController.revokeAllUserSessions` |
| `POST` | `/users/:userId/institution-role` | `authenticate`, `adminMutationLimiter`, `validateObjectId('userId')`, `requireRole(...ADMINS, 'INSTITUTION_ADMIN')` | `adminController.assignUserInstitutionRole` |
| `DELETE` | `/users/:userId/institution-role` | `authenticate`, `adminMutationLimiter`, `validateObjectId('userId')`, `requireRole(...ADMINS, 'INSTITUTION_ADMIN')` | `adminController.removeUserInstitutionRole` |
| `GET` | `/institutions` | `authenticate`, `requirePlatformRole(...STAFF)`, `requirePermission('institutions:read')` | `adminController.listInstitutions` |
| `POST` | `/institutions` | `authenticate`, `adminMutationLimiter`, `requirePlatformRole(...ADMINS)`, `requirePermission('institutions:create')` | `adminController.createInstitution` |
| `GET` | `/institutions/:institutionId` | `authenticate`, `validateObjectId('institutionId')`, `requireRole(...STAFF, 'INSTITUTION_ADMIN', { requireExplicitScope: true })` | `adminController.getInstitutionDetail` |
| `PATCH` | `/institutions/:institutionId` | `authenticate`, `adminMutationLimiter`, `validateObjectId('institutionId')`, `requireInstitutionRole('INSTITUTION_ADMIN')`, `requirePermission('institutions:update')` | `adminController.updateInstitution` |
| `POST` | `/institutions/:institutionId/approve` | `authenticate`, `adminMutationLimiter`, `validateObjectId('institutionId')`, `requirePlatformRole(...ADMINS)`, `requirePermission('institutions:approve')` | `adminController.approveInstitution` |
| `POST` | `/institutions/:institutionId/suspend` | `authenticate`, `adminMutationLimiter`, `validateObjectId('institutionId')`, `requirePlatformRole(...ADMINS)`, `requirePermission('institutions:suspend')` | `adminController.suspendInstitution` |
| `POST` | `/institutions/:institutionId/activate` | `authenticate`, `adminMutationLimiter`, `validateObjectId('institutionId')`, `requirePlatformRole(...ADMINS)`, `requirePermission('institutions:suspend')` | `adminController.activateInstitution` |
| `DELETE` | `/institutions/:institutionId` | `authenticate`, `adminMutationLimiter`, `validateObjectId('institutionId')`, `requirePlatformRole('PLATFORM_SUPER_ADMIN')`, `requirePermission('institutions:delete')` | `adminController.deleteInstitution` |
| `GET` | `/institutions/:institutionId/members` | `authenticate`, `validateObjectId('institutionId')`, `requireInstitutionRole('INSTITUTION_ADMIN')` | `adminController.listInstitutionMembers` |
| `POST` | `/institutions/:institutionId/members` | `authenticate`, `adminMutationLimiter`, `validateObjectId('institutionId')`, `requireInstitutionRole('INSTITUTION_ADMIN')`, `requirePermission('institutions:manage_members')` | `adminController.addInstitutionMember` |
| `PATCH` | `/institutions/:institutionId/members/:membershipId` | `authenticate`, `adminMutationLimiter`, `validateObjectId('institutionId', 'membershipId')`, `requireInstitutionRole('INSTITUTION_ADMIN')`, `requirePermission('institutions:manage_members')` | `adminController.updateInstitutionMember` |
| `PATCH` | `/institutions/:institutionId/memberships/:membershipId/role` | `authenticate`, `adminMutationLimiter`, `validateObjectId('institutionId', 'membershipId')`, `requireInstitutionRole('INSTITUTION_ADMIN')` | `adminController.updateInstitutionMemberRole` |
| `DELETE` | `/institutions/:institutionId/members/:membershipId` | `authenticate`, `adminMutationLimiter`, `validateObjectId('institutionId', 'membershipId')`, `requireInstitutionRole('INSTITUTION_ADMIN')`, `requirePermission('institutions:manage_members')` | `adminController.removeInstitutionMember` |
| `GET` | `/institutions/:institutionId/audit-logs` | `authenticate`, `validateObjectId('institutionId')`, `requireInstitutionRole('INSTITUTION_ADMIN')` | `adminController.getInstitutionAuditLogs` |
| `GET` | `/memberships` | `authenticate`, `requirePlatformRole(...STAFF)`, `requirePermission('users:read')` | `adminController.listAllMemberships` |
| `GET` | `/documents` | `authenticate`, `requireRole(...STAFF, 'INSTITUTION_ADMIN', 'INSTITUTION_MODERATOR')` | `adminController.listDocuments` |
| `PATCH` | `/documents/:documentId/verify` | `authenticate`, `adminMutationLimiter`, `validateObjectId('documentId')`, `requireRole(...ADMINS, 'INSTITUTION_ADMIN', 'INSTITUTION_MODERATOR')` | `adminController.reviewDocument` |
| `GET` | `/learning/overview` | `authenticate`, `requirePlatformRole(...STAFF)`, `requirePermission('learning:read')` | `adminController.getLearningOverview` |
| `PATCH` | `/learning/courses/:courseId/status` | `authenticate`, `adminMutationLimiter`, `validateObjectId('courseId')`, `requirePlatformRole(...ADMINS)`, `requirePermission('learning:update_course')` | `adminController.updateCourseStatus` |
| `DELETE` | `/learning/courses/:courseId` | `authenticate`, `adminMutationLimiter`, `validateObjectId('courseId')`, `requirePlatformRole('PLATFORM_SUPER_ADMIN')`, `requirePermission('learning:delete_course')` | `adminController.deleteCourse` |
| `GET` | `/assessments/overview` | `authenticate`, `requirePlatformRole(...STAFF)`, `requirePermission('assessments:read')` | `adminController.getAssessmentsOverview` |
| `PATCH` | `/assessments/exams/:examId/status` | `authenticate`, `adminMutationLimiter`, `validateObjectId('examId')`, `requirePlatformRole(...ADMINS)`, `requirePermission('assessments:update')` | `adminController.updateExamStatus` |
| `DELETE` | `/assessments/exams/:examId` | `authenticate`, `adminMutationLimiter`, `validateObjectId('examId')`, `requirePlatformRole('PLATFORM_SUPER_ADMIN')`, `requirePermission('assessments:delete')` | `adminController.deleteExam` |
| `GET` | `/coding/overview` | `authenticate`, `requirePlatformRole(...STAFF)`, `requirePermission('coding:read')` | `adminController.getCodingOverview` |
| `PATCH` | `/coding/problems/:problemId/status` | `authenticate`, `adminMutationLimiter`, `validateObjectId('problemId')`, `requirePlatformRole(...ADMINS)`, `requirePermission('coding:update_problem')` | `adminController.updateCodingProblemStatus` |
| `DELETE` | `/coding/problems/:problemId` | `authenticate`, `adminMutationLimiter`, `validateObjectId('problemId')`, `requirePlatformRole('PLATFORM_SUPER_ADMIN')`, `requirePermission('coding:update_problem')` | `adminController.deleteCodingProblem` |
| `GET` | `/security/events` | `authenticate`, `requirePlatformRole(...STAFF)`, `requirePermission('security:view_events')` | `adminController.listSecurityEvents` |
| `GET` | `/sessions` | `authenticate`, `requirePlatformRole(...STAFF)`, `requirePermission('users:view_sessions')` | `adminController.listSessions` |
| `GET` | `/users/:userId/sessions` | `authenticate`, `validateObjectId('userId')`, `requirePlatformRole(...STAFF)`, `requirePermission('users:view_sessions')` | `adminController.listUserSessions` |
| `POST` | `/users/:userId/sessions/:sessionId/revoke` | `authenticate`, `adminMutationLimiter`, `validateObjectId('userId', 'sessionId')`, `requirePlatformRole(...ADMINS)`, `requirePermission('security:revoke_sessions')` | `adminController.revokeUserSession` |
| `GET` | `/audit-logs` | `authenticate`, `requirePlatformRole(...STAFF)`, `requirePermission('platform:view_audit_logs')` | `adminController.getAuditLogs` |
| `GET` | `/audit-logs/:auditId` | `authenticate`, `validateObjectId('auditId')`, `requirePlatformRole(...STAFF)`, `requirePermission('platform:view_audit_logs')` | `adminController.getAuditLogDetail` |
| `GET` | `/integrations` | `authenticate`, `requirePlatformRole(...STAFF)`, `requirePermission('integrations:read')` | `adminController.getIntegrationsStatus` |
| `GET` | `/settings` | `authenticate`, `requirePlatformRole(...ADMINS)`, `requirePermission('platform:manage_settings')` | `adminController.getPlatformSettings` |
| `PATCH` | `/settings` | `authenticate`, `adminMutationLimiter`, `requirePlatformRole('PLATFORM_SUPER_ADMIN')`, `requirePermission('platform:manage_settings')` | `adminController.updatePlatformSettings` |

### 7.6 Notifications (`server/src/modules/notifications/routes/notificationRoutes.js`)
*Mounted at `/api/v1/notifications` and `/api/notifications` (4 endpoints).*

| Method | Path (under mount) | Auth / RBAC Middleware | Controller Handler |
| --- | --- | --- | --- |
| `GET` | `/` | `authenticate` | `notificationController.listNotifications` |
| `GET` | `/unread-count` | `authenticate` | `notificationController.getUnreadCount` |
| `PATCH` | `/read-all` | `authenticate` | `notificationController.markAllAsRead` |
| `PATCH` | `/:notificationId/read` | `authenticate`, `validateObjectId('notificationId')` | `notificationController.markAsRead` |

### 7.7 Coding Arena (`server/src/modules/coding/routes/codingRoutes.js`)
*Mounted at `/api/v1/coding` and `/api/coding` (18 endpoints).*

| Method | Path (under mount) | Auth / RBAC & Execution Middleware | Controller Handler |
| --- | --- | --- | --- |
| `GET` | `/languages` | Public | `codingController.getLanguages` |
| `GET` | `/problems` | `optionalAuthenticate`, `institutionContext` | `codingController.listProblems` |
| `GET` | `/problems/:idOrSlug` | `optionalAuthenticate`, `institutionContext` | `codingController.getProblem` |
| `POST` | `/problems` | `authenticate`, `institutionContext`, `validateCreateProblem` | `codingController.createProblem` |
| `GET` | `/problems/:idOrSlug/manage` | `authenticate`, `institutionContext` | `codingController.getProblemManage` |
| `PATCH` | `/problems/:idOrSlug` | `authenticate`, `institutionContext` | `codingController.updateProblem` |
| `POST` | `/problems/:idOrSlug/publish` | `authenticate`, `institutionContext` | `codingController.publishProblem` |
| `POST` | `/problems/:idOrSlug/archive` | `authenticate`, `institutionContext` | `codingController.archiveProblem` |
| `POST` | `/run` | `authenticate`, `executionRateLimiter`, `requireExecutionReady`, `validateRunCode` | `codingController.runCode` |
| `POST` | `/submissions` | `authenticate`, `executionRateLimiter`, `requireExecutionReady`, `validateSubmitCode` | `codingController.submitSolution` |
| `GET` | `/submissions/me` | `authenticate` | `codingController.listMySubmissions` |
| `GET` | `/submissions/:submissionId` | `authenticate` | `codingController.getSubmission` |
| `GET` | `/progress/me` | `authenticate` | `codingController.getMyProgress` |
| `GET` | `/admin/quota` | `authenticate`, `authorizePlatformRole('PLATFORM_ADMIN')` | `codingController.getQuotaStatus` |
| `GET` | `/admin/reservations` | `authenticate`, `authorizePlatformRole('PLATFORM_ADMIN')` | `codingController.getOpenReservations` |
| `POST` | `/admin/reservations/:reservationId/settle` | `authenticate`, `authorizePlatformRole('PLATFORM_ADMIN')`, `validateAdminSettle` | `codingController.settleReservationByAdmin` |
| `POST` | `/admin/quota/sweep` | `authenticate`, `authorizePlatformRole('PLATFORM_ADMIN')` | `codingController.triggerQuotaSweep` |
| `GET` | `/admin/discrepancies` | `authenticate`, `authorizePlatformRole('PLATFORM_ADMIN')` | `codingController.getDiscrepancies` |

### 7.8 Learning & Assessments (`server/src/modules/learning/routes/*.js`)
*Mounted at `/api/v1` and `/api` (40 endpoints total; controller/service layers enforce fine-grained scope & ownership checks via `learningAuth.js`).*

| Sub-Router | Method | Canonical Path | Auth / Validation Middleware | Controller Handler |
| --- | --- | --- | --- | --- |
| `courseRoutes` | `POST` | `/api/v1/courses` | `authenticate`, `validateCreateCourse` | `courseController.createCourse` |
| `courseRoutes` | `GET` | `/api/v1/courses` | `optionalAuthenticate` | `courseController.listCourses` |
| `courseRoutes` | `GET` | `/api/v1/courses/:courseId` | `optionalAuthenticate` | `courseController.getCourse` |
| `courseRoutes` | `PATCH` | `/api/v1/courses/:courseId` | `authenticate` | `courseController.updateCourse` |
| `courseRoutes` | `POST` | `/api/v1/courses/:courseId/modules` | `authenticate`, `validateCreateModule` | `courseController.addModule` |
| `courseRoutes` | `POST` | `/api/v1/courses/:courseId/modules/:moduleId/lessons` | `authenticate`, `validateCreateLesson` | `lessonController.createLesson` |
| `courseRoutes` | `POST` | `/api/v1/courses/:courseId/enrollments` | `authenticate` | `enrollmentController.enrollUser` |
| `courseRoutes` | `GET` | `/api/v1/courses/:courseId/progress/me` | `authenticate` | `enrollmentController.getCourseProgress` |
| `courseRoutes` | `POST` | `/api/v1/courses/:courseId/reviews` | `authenticate`, `validateCreateReview` | `courseController.addReview` |
| `courseRoutes` | `POST` | `/api/v1/courses/:courseId/assignments` | `authenticate`, `validateCreateAssignment` | `assignmentController.createAssignment` |
| `courseRoutes` | `GET` | `/api/v1/courses/:courseId/assignments` | `authenticate` | `assignmentController.listAssignments` |
| `lessonRoutes` | `GET` | `/api/v1/lessons/:lessonId` | `optionalAuthenticate` | `lessonController.getLesson` |
| `lessonRoutes` | `PATCH` | `/api/v1/lessons/:lessonId` | `authenticate` | `lessonController.updateLesson` |
| `lessonRoutes` | `PUT` | `/api/v1/lessons/:lessonId/completion` | `authenticate` | `lessonController.markLessonComplete` |
| `assignmentRoutes` | `GET` | `/api/v1/assignments/create-context` | `authenticate` | `assignmentController.getCreateContext` |
| `assignmentRoutes` | `GET` | `/api/v1/assignments/me` | `authenticate` | `assignmentController.listMyAssignments` |
| `assignmentRoutes` | `GET` | `/api/v1/assignments/manage` | `authenticate` | `assignmentController.listManagedAssignments` |
| `assignmentRoutes` | `POST` | `/api/v1/assignments` | `authenticate`, `validateCreateAssignment` | `assignmentController.createAssignmentStandalone` |
| `assignmentRoutes` | `GET` | `/api/v1/assignments/:assignmentId` | `authenticate`, `validateObjectId('assignmentId')` | `assignmentController.getAssignment` |
| `assignmentRoutes` | `PATCH` | `/api/v1/assignments/:assignmentId` | `authenticate`, `validateObjectId('assignmentId')` | `assignmentController.updateAssignment` |
| `assignmentRoutes` | `POST` | `/api/v1/assignments/:assignmentId/publish` | `authenticate`, `validateObjectId('assignmentId')` | `assignmentController.publishAssignment` |
| `assignmentRoutes` | `POST` | `/api/v1/assignments/:assignmentId/retry-notifications` | `authenticate`, `validateObjectId('assignmentId')` | `assignmentController.retryNotifications` |
| `assignmentRoutes` | `DELETE` | `/api/v1/assignments/:assignmentId` | `authenticate`, `validateObjectId('assignmentId')` | `assignmentController.deleteAssignment` |
| `assignmentRoutes` | `POST` | `/api/v1/assignments/:assignmentId/submissions` | `authenticate`, `validateObjectId('assignmentId')`, `validateSubmitAssignment` | `assignmentController.submitAssignment` |
| `assignmentRoutes` | `GET` | `/api/v1/assignments/:assignmentId/submissions` | `authenticate`, `validateObjectId('assignmentId')` | `assignmentController.listSubmissions` |
| `assignmentSubmissionRoutes` | `PATCH` | `/api/v1/assignment-submissions/:id/grade` | `authenticate`, `validateGradeSubmission` | `assignmentController.gradeSubmission` |
| `questionBankRoutes` | `POST` | `/api/v1/question-banks` | `authenticate`, `validateCreateQuestionBank` | `questionBankController.createQuestionBank` |
| `questionBankRoutes` | `GET` | `/api/v1/question-banks` | `authenticate` | `questionBankController.listQuestionBanks` |
| `questionBankRoutes` | `POST` | `/api/v1/question-banks/:bankId/questions` | `authenticate`, `validateCreateQuestion` | `questionBankController.addQuestion` |
| `questionBankRoutes` | `GET` | `/api/v1/question-banks/:bankId/questions` | `authenticate` | `questionBankController.listQuestions` |
| `examRoutes` | `POST` | `/api/v1/exams` | `authenticate`, `validateCreateExam` | `examController.createExam` |
| `examRoutes` | `GET` | `/api/v1/exams` | `optionalAuthenticate` | `examController.listExams` |
| `examRoutes` | `GET` | `/api/v1/exams/:examId` | `optionalAuthenticate` | `examController.getExam` |
| `examRoutes` | `POST` | `/api/v1/exams/:examId/attempts` | `authenticate` | `examController.startAttempt` |
| `examRoutes` | `PUT` | `/api/v1/exams/attempts/:attemptId/answers` | `authenticate` | `examController.saveDraftAnswers` |
| `examRoutes` | `POST` | `/api/v1/exams/attempts/:attemptId/submit` | `authenticate` | `examController.submitAttempt` |
| `examRoutes` | `GET` | `/api/v1/exams/attempts/:attemptId/result` | `authenticate` | `examController.getAttemptResult` |
| `attemptsRoutes` | `PUT` | `/api/v1/attempts/:attemptId/answers` *(alias)* | `authenticate` | `examController.saveDraftAnswers` |
| `attemptsRoutes` | `POST` | `/api/v1/attempts/:attemptId/submit` *(alias)* | `authenticate` | `examController.submitAttempt` |
| `attemptsRoutes` | `GET` | `/api/v1/attempts/:attemptId/result` *(alias)* | `authenticate` | `examController.getAttemptResult` |

### 7.9 Tenants, Memberships, Documents & Custom Fields (`server/src/routes/*.js`)
*Mounted under `/api/v1/<resource>` and `/api/<resource>` (40 direct endpoints across 7 route files; plus 27 tenant-scoped nested mounts under `/tenants/:tenantId/...`).*

| Route File | Method | Canonical Path | Auth / RBAC Middleware | Controller Handler |
| --- | --- | --- | --- | --- |
| `tenantRoutes` | `GET` | `/api/v1/tenants` | Public | `tenantController.listTenants` |
| `tenantRoutes` | `GET` | `/api/v1/tenants/slug/:slug` | Public | `tenantController.getTenantBySlug` |
| `tenantRoutes` | `GET` | `/api/v1/tenants/:id` | Public, `validateObjectId('id')` | `tenantController.getTenantById` |
| `tenantRoutes` | `POST` | `/api/v1/tenants` | `authenticateToken`, `requirePlatformAdmin` | `tenantController.createTenant` |
| `tenantRoutes` | `PATCH` | `/api/v1/tenants/:id` | `authenticateToken`, `requirePlatformAdmin`, `validateObjectId('id')` | `tenantController.updateTenant` |
| `tenantRoutes` | `PATCH` | `/api/v1/tenants/:id/status` | `authenticateToken`, `requirePlatformAdmin`, `validateObjectId('id')` | `tenantController.updateTenantStatus` |
| `tenantRoutes` | `POST` | `/api/v1/tenants/:id/verify` | `authenticateToken`, `requirePlatformAdmin`, `validateObjectId('id')` | `tenantController.verifyTenant` |
| `tenantRoutes` | `POST` | `/api/v1/tenants/:id/reject` | `authenticateToken`, `requirePlatformAdmin`, `validateObjectId('id')` | `tenantController.rejectTenant` |
| `userTenantRoutes` | `GET` | `/api/v1/memberships/my` | `authenticateToken` | `userTenantController.getUserMemberships` |
| `userTenantRoutes` | `POST` | `/api/v1/memberships` | `authenticateToken`, `requirePlatformAdmin` | `userTenantController.createMembership` |
| `userTenantRoutes` | `GET` | `/api/v1/memberships/:id` | `authenticateToken`, `validateObjectId('id')` | `userTenantController.getMembershipById` |
| `userTenantRoutes` | `PATCH` | `/api/v1/memberships/:id/status` | `authenticateToken`, `validateObjectId('id')`, `requirePlatformAdmin` | `userTenantController.updateMembershipStatus` |
| `userTenantRoutes` | `PATCH` | `/api/v1/memberships/:id/role` | `authenticateToken`, `validateObjectId('id')`, `requirePlatformAdmin` | `userTenantController.updateMembershipRole` |
| `userTenantRoutes` | `PATCH` | `/api/v1/memberships/:id/member-code` | `authenticateToken`, `validateObjectId('id')`, `requirePlatformAdmin` | `userTenantController.updateMemberCode` |
| `userTenantRoutes` | `DELETE` | `/api/v1/memberships/:id` | `authenticateToken`, `validateObjectId('id')`, `requirePlatformAdmin` | `userTenantController.deleteMembership` |
| `documentTypeRoutes` | `GET` | `/api/v1/document-types` | Public | `documentTypeController.getDocumentTypes` |
| `documentTypeRoutes` | `GET` | `/api/v1/document-types/:id` | Public, `validateObjectId('id')` | `documentTypeController.getDocumentTypeById` |
| `documentTypeRoutes` | `POST` | `/api/v1/document-types` | `authenticateToken`, `requirePlatformAdmin` | `documentTypeController.createDocumentType` |
| `documentTypeRoutes` | `PATCH` | `/api/v1/document-types/:id` | `authenticateToken`, `requirePlatformAdmin`, `validateObjectId('id')` | `documentTypeController.updateDocumentType` |
| `documentTypeRoutes` | `PATCH` | `/api/v1/document-types/:id/deactivate` | `authenticateToken`, `requirePlatformAdmin`, `validateObjectId('id')` | `documentTypeController.deactivateDocumentType` |
| `tenantDocumentRoutes` | `POST` | `/api/v1/tenant-documents` | `authenticateToken` | `tenantDocumentController.createTenantDocument` |
| `tenantDocumentRoutes` | `GET` | `/api/v1/tenant-documents` | `authenticateToken`, `requirePlatformAdmin` | `tenantDocumentController.getTenantDocuments` |
| `tenantDocumentRoutes` | `GET` | `/api/v1/tenant-documents/:id` | `authenticateToken`, `validateObjectId('id')` | `tenantDocumentController.getTenantDocumentById` |
| `tenantDocumentRoutes` | `POST` | `/api/v1/tenant-documents/:id/verify` | `authenticateToken`, `requirePlatformAdmin`, `validateObjectId('id')` | `tenantDocumentController.verifyTenantDocument` |
| `tenantDocumentRoutes` | `POST` | `/api/v1/tenant-documents/:id/reject` | `authenticateToken`, `requirePlatformAdmin`, `validateObjectId('id')` | `tenantDocumentController.rejectTenantDocument` |
| `tenantDocumentRoutes` | `PATCH` | `/api/v1/tenant-documents/:id/file-reference` | `authenticateToken`, `requirePlatformAdmin`, `validateObjectId('id')` | `tenantDocumentController.updateTenantDocumentFile` |
| `documentVerificationHistoryRoutes` | `POST` | `/api/v1/verification-history` | `authenticateToken`, `requirePlatformAdmin` | `documentVerificationHistoryController.createVerificationHistory` |
| `documentVerificationHistoryRoutes` | `GET` | `/api/v1/verification-history/document/:tenantDocumentId` | `authenticateToken`, `requirePlatformAdmin`, `validateObjectId('tenantDocumentId')` | `documentVerificationHistoryController.getVerificationHistoryByDocument` |
| `documentVerificationHistoryRoutes` | `GET` | `/api/v1/verification-history/:id` | `authenticateToken`, `requirePlatformAdmin`, `validateObjectId('id')` | `documentVerificationHistoryController.getVerificationHistoryById` |
| `customFieldRoutes` | `GET` | `/api/v1/custom-fields` | Public | `customFieldController.getCustomFields` |
| `customFieldRoutes` | `GET` | `/api/v1/custom-fields/tenant/:tenantId` | Public, `validateObjectId('tenantId')` | `customFieldController.getCustomFieldsByTenant` |
| `customFieldRoutes` | `GET` | `/api/v1/custom-fields/:id` | Public, `validateObjectId('id')` | `customFieldController.getCustomFieldById` |
| `customFieldRoutes` | `POST` | `/api/v1/custom-fields` | `authenticateToken`, `requirePlatformAdmin` | `customFieldController.createCustomField` |
| `customFieldRoutes` | `PATCH` | `/api/v1/custom-fields/:id` | `authenticateToken`, `requirePlatformAdmin`, `validateObjectId('id')` | `customFieldController.updateCustomField` |
| `customFieldRoutes` | `DELETE` | `/api/v1/custom-fields/:id` | `authenticateToken`, `requirePlatformAdmin`, `validateObjectId('id')` | `customFieldController.deleteCustomField` |
| `customFieldValueRoutes` | `PUT` | `/api/v1/custom-field-values` | `authenticateToken` | `customFieldValueController.setCustomFieldValue` |
| `customFieldValueRoutes` | `PATCH` | `/api/v1/custom-field-values` | `authenticateToken` | `customFieldValueController.updateCustomFieldValue` |
| `customFieldValueRoutes` | `GET` | `/api/v1/custom-field-values` | `authenticateToken` | `customFieldValueController.getCustomFieldValue` |
| `customFieldValueRoutes` | `GET` | `/api/v1/custom-field-values/:targetType/:targetId` | `authenticateToken`, `validateObjectId('targetId')` | `customFieldValueController.getCustomFieldValuesByTarget` |
| `customFieldValueRoutes` | `DELETE` | `/api/v1/custom-field-values/:targetType/:targetId/:customFieldId` | `authenticateToken`, `validateObjectId('targetId', 'customFieldId')` | `customFieldValueController.deleteCustomFieldValue` |

**Nested Tenant Sub-Router Mounts (`tenantRoutes.js`):**
- `/api/v1/tenants/:tenantId/documents/*` -> `validateObjectId('tenantId')`, `authenticateToken`, `requireInstitutionAccess({ scopeType: 'tenant' })`, `tenantDocumentRoutes`
- `/api/v1/tenants/:tenantId/verification-history/*` -> `validateObjectId('tenantId')`, `documentVerificationHistoryRoutes`
- `/api/v1/tenants/:tenantId/custom-fields/*` -> `validateObjectId('tenantId')`, `customFieldRoutes`
- `/api/v1/tenants/:tenantId/custom-field-values/*` -> `validateObjectId('tenantId')`, `authenticateToken`, `requireInstitutionAccess({ scopeType: 'tenant' })`, `customFieldValueRoutes`
- `/api/v1/tenants/:tenantId/members/*` -> `validateObjectId('tenantId')`, `authenticateToken`, `requireInstitutionAccess({ scopeType: 'tenant' })`, `userTenantRoutes`
