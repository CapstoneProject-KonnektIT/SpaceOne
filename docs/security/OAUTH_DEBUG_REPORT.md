# SpaceOne — Google & GitHub OAuth 2.0 Debugging, Remediation & Verification Report

**Branch:** `develop`  
**Audit Scope:** End-to-end investigation, backend/frontend fixes, automated integration & concurrency verification, profile metadata syncing, and environment readiness for Google & GitHub OAuth 2.0.

---

## 1. Original OAuth Failures Observed

When users clicked **Continue with Google** or **Continue with GitHub** on `/login` or `/register` (or attempted to connect Google/GitHub in `/profile`), authentication failed across several points:

1. **Immediate `503` Configuration Failures:** Clicking either social login button failed immediately because `.env` lacked `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_CALLBACK_URL`, `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`, `GITHUB_CALLBACK_URL`, `FRONTEND_URL`, and `BACKEND_URL` (and later after adding credentials, the long-running `nodemon` server process retained pre-edit empty env vars until restarted).
2. **Post-Callback Session Loss Under React `<StrictMode>`:** Upon returning to `/oauth/callback?provider=...&status=success`, session establishment could trigger false refresh-token reuse revocation.
3. **Browser Account Linking (`mode=link`) Failed `401`:** Initiating provider linking from `/profile` redirected to Google/GitHub and returned via a top-level `GET` callback without an in-memory Bearer `accessToken`, failing `401 Authentication is required to link a social account`.
4. **Raw JSON / Missing Error Handling on Browser Callback Failures:** Clicking Deny/Cancel at Google/GitHub (`?error=access_denied`) or triggering callback errors hit `next(err)` on HTML browser GET navigations, rendering raw JSON error responses on port `5000` instead of redirecting cleanly back to `/oauth/callback`.
5. **Partial / Missing Profile Picture & Repeat-Login Sync:** `TopNavbar` and dropdown menus rendered only text initials (`user.name.charAt(0)`) instead of `user.avatarUrl`; repeat Google/GitHub logins updated `lastLoginAt` without syncing updated `name` and profile picture; and Google callbacks relied solely on `tokeninfo` without a `/userinfo` fallback if profile claims were omitted.

---

## 2. Root Cause of Each Failure

| # | Area | Root Cause |
|---|---|---|
| 1 | Environment & Process Lifecycle | Root `.env` originally omitted all 6 Google/GitHub OAuth keys plus `FRONTEND_URL`/`BACKEND_URL`; additionally `oauthService` did not validate `clientSecret` before redirecting users or reject unsafe `localhost` callbacks in production. Running `nodemon` servers also do not reload `.env` changes automatically. |
| 2 | Concurrent `/api/auth/refresh` Rotation | On load of `/oauth/callback?status=success`, React 19 `<StrictMode>` double-invoked `AuthProvider`'s mount effect AND `OAuthCallbackPage`'s `useEffect` concurrently called un-memoized `refreshSession()` / `authAPI.refresh()`, while `api.js` lacked single-flight deduplication — causing two simultaneous `/api/auth/refresh` requests with the same unrotated token, tripping `RefreshSession` reuse detection (`Security alert: Token reuse detected`) and revoking the new session family. |
| 3 | Cookie Path & Link Session Resolution | `refreshToken` cookies used `path: '/api/auth'`, preventing top-level callbacks on `/api/v1/auth/*/callback` from even receiving the `refreshToken` cookie. Meanwhile `optionalAuthenticate` only inspected `Authorization` headers or `req.cookies.accessToken`, leaving `req.user` null during browser GET link callbacks. |
| 4 | Controller Browser Redirect Handling | `completeOAuthForProvider` did not handle `req.query.error` / `error_description` (such as `access_denied`), only checked cookie consistency optionally, lacked single-use `stateId` replay protection, and forwarded callback exceptions to Express JSON error middleware on browser HTML GETs. |
| 5 | Frontend API Client & Callback Page | `client/src/services/api.js` hardcoded relative `/api/auth/refresh` during 401 retries, omitted `/api/auth/*/callback` and `/api/auth/logout` from auto-refresh exclusions, attached `credentials: 'include'` unconditionally, and did not support `VITE_API_URL`. `OAuthCallbackPage` did not wait for `AuthContext` `isLoading` or map safe backend error codes cleanly. |
| 6 | Cross-Origin Production CORS & Cookies | `app.js` only checked `process.env.CLIENT_URL` (ignoring `FRONTEND_URL` and comma-separated lists), while `tokenUtils.js` hardcoded `sameSite: isProduction ? 'strict' : 'lax'` (blocking top-level redirects in strict mode and cross-origin cookie delivery when frontend/backend are hosted on distinct origins). |
| 7 | Google/GitHub Name & Avatar Sync | `TopNavbar.jsx` lacked `<img>` rendering for `user.avatarUrl` (and `referrerPolicy="no-referrer"` for Google avatar URLs), `oauthService.js` skipped `openidconnect.googleapis.com/v1/userinfo` when `tokeninfo` lacked `name`/`picture`, and repeat OAuth logins (`authenticateOrLinkOAuthUser`) did not sync refreshed `name`/`avatarUrl`. |

---

## 3. Backend Fixes

- **[oauthService.js](file:///D:/Sem%207/Capstone/SpaceOne/server/src/modules/identity/services/oauthService.js):**
  - Enforced both `clientId` and `clientSecret` plus URL protocol/format checks in `getGoogleConfig()` and `getGitHubConfig()` (`503 OAUTH_NOT_CONFIGURED` / `OAUTH_CALLBACK_NOT_CONFIGURED`), rejecting localhost/non-HTTPS callbacks in `NODE_ENV=production`.
  - Added `resolveBackendBaseUrl()` and `resolveFrontendBaseUrl()` supporting `BACKEND_URL`, `FRONTEND_URL`, and `CLIENT_URL`.
  - Added `consumedOAuthStates` TTL map + `consumeOAuthState()` single-use `stateId` tracking plus `requireCookieState` enforcement on browser GET callbacks to block OAuth callback replay (`401 OAUTH_INVALID_STATE`).
  - Added `resolveLinkUserFromRequest()` requiring BOTH matching `oauth_state` cookie and an active, non-revoked, non-expired `RefreshSession` matching `statePayload.linkUserId` (`User.status === 'ACTIVE'`) for browser GET linking.
  - Added `google_get_userinfo` fallback against `https://openidconnect.googleapis.com/v1/userinfo` when `tokeninfo` lacks `name` or `picture` (checking matching `sub`), and added `syncUserProfileFromOAuth()` so initial and repeat Google/GitHub logins fetch and update `name`, `avatarUrl`, and `authProviders[]` metadata.
- **[authController.js](file:///D:/Sem%207/Capstone/SpaceOne/server/src/modules/identity/controllers/authController.js):**
  - Added `isBrowserOAuthRedirect(req)`, `mapOAuthErrorToSafeFrontendCode(error, options)`, and `buildFrontendOAuthRedirectUrl({ provider, params })`.
  - Updated `completeOAuthForProvider`, `startGoogleOAuth`, `startGitHubOAuth`, `handleGoogleCallback`, and `handleGitHubCallback` to clear `oauth_state` cookies on all terminal paths, resolve link users via `oauthService.resolveLinkUserFromRequest()`, handle `?error=access_denied` / `error_description`, enforce `requireCookieState` on browser GET redirects, and redirect browser errors exclusively with safe codes (`oauth_access_denied`, `oauth_invalid_state`, `oauth_provider_error`, `oauth_account_link_failed`, `oauth_verified_email_required`, `oauth_configuration_error`, `oauth_authentication_failed`) without exposing internal exceptions, secrets, codes, or tokens.

---

## 4. Frontend Fixes

- **[api.js](file:///D:/Sem%207/Capstone/SpaceOne/client/src/services/api.js):**
  - Added `buildApiUrl(url)` supporting optional `VITE_API_URL` (automatically normalizing trailing `/` and `/api` to prevent duplicated `/api/api/...` prefixes).
  - Implemented `refreshSessionSingleFlight()` shared by both `authAPI.refresh()` and 401 retries, clearing `inFlightRefreshPromise` in `finally` on both success and failure so a failed refresh never stays latched.
  - Replaced substring matching with exact normalized pathname matching (`NO_AUTO_REFRESH_PATHS`) covering `/api/auth/*` and `/api/v1/auth/*` for `login`, `register`, `refresh`, `logout`, `google/callback`, and `github/callback`.
  - Scoped `credentials: 'include'` and `Authorization` header injection via `isTrustedApiUrl()` (`credentials: 'omit'` for unrelated external URLs).
- **[AuthContext.jsx](file:///D:/Sem%207/Capstone/SpaceOne/client/src/context/AuthContext.jsx):**
  - Memoized `applySessionPayload`, `clearAuthState`, `refreshSession`, and `completeOAuthCallback` using `useCallback` to preserve referential stability across renders and prevent duplicate callback effects.
  - Unified initial mount session restore around `refreshSession({ shouldCommit: () => isMounted })`, ensuring `isLoading` resolves to `false` in `finally` even when unauthenticated.
  - Kept RBAC and user identity strictly in React state / in-memory token (`0` `localStorage` usage).
- **[OAuthCallbackPage.jsx](file:///D:/Sem%207/Capstone/SpaceOne/client/src/pages/OAuthCallbackPage.jsx):**
  - Waits for `AuthContext` `isLoading === false`, reuses already-restored `user` on `status=success` without triggering redundant refresh requests, and uses `exchangePromiseRef` / `refreshPromiseRef` to deduplicate `<StrictMode>` re-executions.
  - Added `OAUTH_ERROR_MESSAGES` / `resolveOAuthErrorMessage()` translating backend safe codes into clear user-facing messages and routing successful logins to `/dashboard` and links to `/profile`.
- **[TopNavbar.jsx](file:///D:/Sem%207/Capstone/SpaceOne/client/src/components/TopNavbar.jsx), [ProfilePage.jsx](file:///D:/Sem%207/Capstone/SpaceOne/client/src/pages/ProfilePage.jsx), & [App.css](file:///D:/Sem%207/Capstone/SpaceOne/client/src/App.css):**
  - Added `user.avatarUrl` `<img>` rendering in the top bar avatar and profile dropdown (with `referrerPolicy="no-referrer"` and automatic initial-letter fallback on load failure).

---

## 5. Cookie & CORS Changes

- **[app.js](file:///D:/Sem%207/Capstone/SpaceOne/server/src/app.js):** Added `resolveAllowedCorsOrigins()` parsing `FRONTEND_URL` and `CLIENT_URL` (supporting comma-separated origin lists, falling back to `http://localhost:5173` only when `NODE_ENV !== 'production'`, keeping `credentials: true` with strict allowlist matching and never using `*`).
- **[tokenUtils.js](file:///D:/Sem%207/Capstone/SpaceOne/server/src/utils/tokenUtils.js):**
  - Added `resolveCookieSecurityOptions()` honoring explicit `COOKIE_SAME_SITE` (`lax` | `strict` | `none`), automatically selecting `SameSite=None; Secure` only in production when `FRONTEND_URL`/`CLIENT_URL` and `BACKEND_URL` origins differ, and defaulting to `SameSite=Lax` otherwise so top-level OAuth GET redirects carry `oauth_state` and `refreshToken` cookies cleanly.
  - Updated `refreshToken` cookie `path` from `/api/auth` to `/api` in both `setRefreshTokenCookie()` and `clearRefreshTokenCookie()` so both `/api/auth/*` and `/api/v1/auth/*` endpoints receive and clear cookies consistently.

---

## 6. Environment Variable Diagnostic Table

### Initial State (Root Cause at Start of Debug Task)
At initial inspection of `.env`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_CALLBACK_URL`, `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`, `GITHUB_CALLBACK_URL`, `FRONTEND_URL`, `BACKEND_URL`, `VITE_API_URL`, and `COOKIE_SAME_SITE` were all **absent** (`Present: No`); only `CLIENT_URL` was set.

### Current `.env` Status (Secrets Redacted)

| Variable | Present | Valid format | Purpose / Notes |
|---|---|---|---|
| `GOOGLE_CLIENT_ID` | Yes | Yes | Google OAuth Web Client ID |
| `GOOGLE_CLIENT_SECRET` | Yes | Yes | Google OAuth Client Secret (backend-only) |
| `GOOGLE_CALLBACK_URL` | Yes | Yes | `http://localhost:5000/api/v1/auth/google/callback` |
| `GITHUB_CLIENT_ID` | Yes | Yes | GitHub OAuth App Client ID |
| `GITHUB_CLIENT_SECRET` | Yes | Yes | GitHub OAuth App Client Secret (backend-only) |
| `GITHUB_CALLBACK_URL` | Yes | Yes | `http://localhost:5000/api/v1/auth/github/callback` |
| `FRONTEND_URL` | Yes | Yes | `http://localhost:5173` |
| `BACKEND_URL` | Yes | Yes | `http://localhost:5000` |
| `CLIENT_URL` | Yes | Yes | `http://localhost:5173` |
| `VITE_API_URL` | No | No | Optional; only required when frontend and backend use separate origins in production |
| `COOKIE_SAME_SITE` | No | No | Optional; defaults safely to `lax` locally and auto-detects cross-origin `none` in prod |

---

## 7. Google & GitHub Provider Setup & Callback URL Requirements

### Google Cloud Console
- **Authorized JavaScript origins (Local Dev):** `http://localhost:5173`, `http://localhost:5000`
- **Authorized redirect URI (Local Dev):** `http://localhost:5000/api/v1/auth/google/callback`
- **Authorized redirect URI (Production):** `https://<your-api-domain>/api/v1/auth/google/callback`
- **Scopes requested:** `openid email profile`

### GitHub OAuth App
- **Homepage URL (Local Dev):** `http://localhost:5173`
- **Authorization callback URL (Local Dev):** `http://localhost:5000/api/v1/auth/github/callback`
- **Authorization callback URL (Production):** `https://<your-api-domain>/api/v1/auth/github/callback`
- **Scopes requested:** `read:user user:email`

---

## 8. Local Development & Production Setup

### Local Development
1. Copy `.env.example` to `.env` and populate `GOOGLE_*`, `GITHUB_*`, `FRONTEND_URL=http://localhost:5173`, and `BACKEND_URL=http://localhost:5000`.
2. Start backend & Vite frontend (`npm run dev` from repo root). **Important:** Restart the backend server whenever `.env` changes (`nodemon` does not watch `.env`).
3. Visit `http://localhost:5173/login`; Vite proxies `/api/*` -> `http://localhost:5000`.

### Production Deployment
1. Set `NODE_ENV=production` and use strong HTTPS URLs for `FRONTEND_URL`, `CLIENT_URL`, `BACKEND_URL`, `GOOGLE_CALLBACK_URL`, and `GITHUB_CALLBACK_URL`.
2. Do not expose `GOOGLE_CLIENT_SECRET` or `GITHUB_CLIENT_SECRET` in any `VITE_*` variable (only `VITE_API_URL` is safe/intended for Vite client bundles).
3. If frontend and API reside on separate domains (e.g. `https://app.domain.com` and `https://api.domain.com`), set `VITE_API_URL=https://api.domain.com` during the frontend build; `resolveCookieSecurityOptions()` selects `SameSite=None; Secure` automatically (or set `COOKIE_SAME_SITE=none` explicitly). Never configure wildcard `*` CORS with `credentials: true`.

---

## 9. Automated & Live Verification Results

### Automated Verification (Post-Final-Edit)
- **OAuth & Stage 3/4 Suite (`npm --prefix server run test:oauth` — `task-4136`):** **11/11 passed** (`0` failed, `0` skipped), covering Google/GitHub initiation & callbacks, `/userinfo` + avatar/name sync, missing ID/secret/invalid callback `503` checks, `?error=access_denied` & safe browser redirect error codes, single-use state anti-replay, cookie-bound browser link mode + revoked link rejection, `/api` refresh & logout lifecycle, CORS allowlist enforcement, and real HTTP `refreshSessionSingleFlight` concurrency/failure-recovery/logout verification against `client/src/services/api.js`.
- **Coding API Suite (`npm --prefix server run test:coding` — `task-4146`):** **7/7 passed** standalone. *(Note: During sequential multi-suite run `task-4076`, tests `6–7` transiently failed when Atlas write latency exceeded `submissionService.js`'s 3000ms `DUPLICATE_DEBOUNCE_MS` window; no coding module code was modified.)*
- **Remaining Backend Suites (sequential run `task-4076`):**
  - `tests/identity.test.js`: **19/19 passed**
  - `tests/rbac.test.js`: **11/11 passed**
  - `tests/adminAudit.test.js`: **6/6 passed**
  - `tests/learning.test.js`: **10/10 passed**
  - `tests/tenantService.test.js`: **3/3 passed**
  - `tests/codingProblemBank.test.js`: **7/7 passed**
  - `tests/codingQuota.test.js`: **8/8 passed** (including `AT-6` 300-step randomized fault-injection test)
- **Frontend Lint (`npm --prefix client run lint`):** **0 errors** (`7` pre-existing warnings, `oxlint`, `287ms`).
- **Frontend Production Build (`npm --prefix client run build`):** **Passed** (`vite build`, `98` modules, `647ms`).

### Live-Provider Verification Status
- **Live Server Initiation Check (Google & GitHub):** Verified on the restarted running dev stack via Vite proxy (`http://localhost:5173/api/auth/google` and `http://localhost:5173/api/auth/github`): both returned `200`, `success: true`, valid `https://accounts.google.com/o/oauth2/v2/auth` and `https://github.com/login/oauth/authorize` URLs, `hasState: true`, and matching `http://localhost:5000/api/v1/auth/*/callback` redirect URIs.
- **Interactive Browser Provider Round-Trip:** **Pending manual user execution** (requires interactive sign-in with real Google/GitHub accounts in browser — see checklist below).

---

## 10. Manual Live-Provider Smoke Test Checklist

### Google Flow
1. Confirm `http://localhost:5000/api/v1/auth/google/callback` is registered in Google Cloud Console Authorized redirect URIs and `http://localhost:5173` / `http://localhost:5000` in Authorized JavaScript origins.
2. Open `http://localhost:5173/login` and click **Sign in with Google**.
3. Complete consent (and also test clicking Cancel/Deny once to confirm clean redirect back to `/oauth/callback` error banner).
4. Verify redirect to `/dashboard`, profile name + Google avatar image in `TopNavbar` and `/profile`, refresh browser (`F5`) to confirm session persists, then click **Log Out** and verify `/dashboard` is inaccessible.

### GitHub Flow
1. Confirm `http://localhost:5000/api/v1/auth/github/callback` is set as Authorization callback URL in the GitHub OAuth App.
2. Repeat steps above via **Sign in with GitHub**; verify GitHub display name and avatar load cleanly.
3. Also test a GitHub account whose primary email is set private (should link/register cleanly via `/user/emails` verified email; an account with zero verified emails must be blocked with `oauth_verified_email_required`).

### Account Linking Flow
1. Log in with an email/password SpaceOne account and open `/profile`.
2. Connect Google and GitHub under **Connected Social Accounts**.
3. Log out, sign back in via each linked provider, and confirm the same SpaceOne user account opens cleanly.

---

## 11. Remaining Manual Configuration & Known Limitations

- **Known Limitation — In-Memory OAuth Replay Cache:** `consumedOAuthStates` enforces single-use `stateId` tracking in Node process memory. Single-node deployments and dev/test environments prevent replay cleanly; multi-instance horizontal production deployments should move `consumedOAuthStates` to a shared store (Redis / MongoDB TTL collection) for cross-node replay rejection.
- **SMTP Verification Email Not Yet Configured:** `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, and `EMAIL_FROM` are unset in `.env` (`authService.js` issues tokens without outbound email transport yet).
- **Pre-existing Lint Warnings:** 7 non-OAuth warnings remain in untouched/existing client lines (`AssignmentDetailPage.jsx`, `ProfilePage.jsx` line 44, `AuthContext.jsx` `useAuth` Fast Refresh notice).
