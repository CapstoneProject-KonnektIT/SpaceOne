# SpaceOne — Google & GitHub OAuth 2.0 Setup & Security Guide

This document covers environment configuration, provider setup, security design, and testing for SpaceOne's Stage 4 (Individual User Identity) and Stage 5 (Google & GitHub OAuth 2.0) authentication architecture.

---

## 1. Environment Configuration (`.env`)

Add the following variables to your local `.env` (never commit real secrets or `.env` files to Git; templates are defined in `.env.example`):

```dotenv
FRONTEND_URL=http://localhost:5173
BACKEND_URL=http://localhost:5000

GOOGLE_CLIENT_ID=your-google-oauth-client-id.apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=your-google-oauth-client-secret
GOOGLE_CALLBACK_URL=http://localhost:5000/api/v1/auth/google/callback

GITHUB_CLIENT_ID=your-github-oauth-client-id
GITHUB_CLIENT_SECRET=your-github-oauth-client-secret
GITHUB_CALLBACK_URL=http://localhost:5000/api/v1/auth/github/callback

PLATFORM_OWNER_EMAIL=founder@yourdomain.edu
```

---

## 2. Google Cloud OAuth 2.0 Setup

1. Open [Google Cloud Console](https://console.cloud.google.com/) -> **APIs & Services** -> **OAuth consent screen**.
   - Select **External** (or **Internal** for Google Workspace-only deployments).
   - Add scopes: `openid`, `email`, `profile`.
2. Navigate to **Credentials** -> **Create Credentials** -> **OAuth client ID** -> **Web application**.
3. Configure **Authorized JavaScript origins**:
   - Local development: `http://localhost:5173`, `http://localhost:5000`
   - Production: `https://app.yourdomain.com`, `https://api.yourdomain.com`
4. Configure **Authorized redirect URIs**:
   - Local development: `http://localhost:5000/api/v1/auth/google/callback`
   - Production: `https://api.yourdomain.com/api/v1/auth/google/callback`
5. Copy the **Client ID** and **Client Secret** into `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`.

---

## 3. GitHub OAuth App Setup

1. Open GitHub -> **Settings** -> **Developer settings** -> **OAuth Apps** -> **New OAuth App**.
2. Configure fields:
   - **Homepage URL:** `http://localhost:5173` (or production frontend URL)
   - **Authorization callback URL:** `http://localhost:5000/api/v1/auth/github/callback` (or production API callback URL)
3. Click **Generate a new client secret**.
4. Copy the **Client ID** and **Client Secret** into `GITHUB_CLIENT_ID` and `GITHUB_CLIENT_SECRET`.

---

## 4. Production Deployment Configuration Notes

- Set `NODE_ENV=production`, `FRONTEND_URL` / `CLIENT_URL` to your HTTPS frontend origin(s) (comma-separated allowed for multi-domain web apps; wildcard CORS is never used with credentials), and `BACKEND_URL` plus `GOOGLE_CALLBACK_URL` / `GITHUB_CALLBACK_URL` to your HTTPS backend callback routes. Localhost fallback callback URLs are blocked when `NODE_ENV=production`.
- If frontend and backend live on separate domains/origins in production (e.g. `app.example.com` and `api.example.com`), set `VITE_API_URL=https://api.example.com` in the frontend build environment and either keep `FRONTEND_URL`/`BACKEND_URL` distinct (automatically selects `SameSite=None; Secure`) or set `COOKIE_SAME_SITE=none`.
- When frontend and backend share the same site/origin (or use a reverse proxy on `/api`), `SameSite=Lax; Secure` is used by default so top-level OAuth redirects retain `oauth_state` and `refreshToken` cookies (`Path=/api`).
- Ensure `JWT_ACCESS_SECRET` is a cryptographically strong random string (>= 32 characters).

---

## 5. Security Architecture & Account Linking Flows

Implemented across:
- `server/src/app.js` (`resolveAllowedCorsOrigins`)
- `server/src/utils/tokenUtils.js` (`resolveCookieSecurityOptions`, `/api`-scoped cookies)
- `server/src/modules/identity/models/User.js` (`authProviders[]`, conditional `passwordHash`, `isEmailVerified`, `accountType`)
- `server/src/modules/identity/services/authService.js` (`requestEmailVerification`, `verifyEmail`, `createSessionForUser`)
- `server/src/modules/identity/services/oauthService.js`
- `server/src/modules/identity/controllers/authController.js` & `modules/identity/routes/authRoutes.js`

### Security Guarantees
1. **Single Identity Model & Session Pipeline:** Google and GitHub OAuth create/authenticate standard `User` documents (`platformRole: 'USER'`, `accountType: 'INDIVIDUAL_USER'`) and issue the exact same SpaceOne JWT access tokens and rotating `RefreshSession` HttpOnly cookies as password logins.
2. **Signed Single-Use State & Nonce Protection:** Both flows issue a signed 10-minute `oauth_state` JWT (paired with an `HttpOnly` `oauth_state` cookie at `Path=/api`) encoding `{ purpose: 'oauth_state', provider, mode, linkUserId, stateId, nonce }`. Callbacks verify signature, expiry, provider match, single-use `stateId` consumption (anti-replay), and cookie consistency.
3. **Browser Safe Error Redirects & Frontend Deduplication:** Browser GET callback errors clear `oauth_state` and redirect to `/oauth/callback` using non-sensitive error codes (`oauth_access_denied`, `oauth_invalid_state`, `oauth_provider_error`, `oauth_account_link_failed`, `oauth_verified_email_required`, `oauth_configuration_error`, `oauth_authentication_failed`). The React client deduplicates concurrent session refresh calls (`refreshSessionSingleFlight` + `useCallback` + `<StrictMode>` guards) so token rotation never triggers false reuse alerts.
4. **Server-Side Verification Only:**
   - **Google:** Authorization code is exchanged server-side at `oauth2.googleapis.com/token` and the returned ID token is verified for valid `iss`, matching `aud === GOOGLE_CLIENT_ID`, unexpired `exp`, matching `nonce`, and non-empty `sub`.
   - **GitHub:** Authorization code is exchanged server-side at `github.com/login/oauth/access_token`, then profile and emails are fetched from `api.github.com/user` and `api.github.com/user/emails`. Only explicitly verified email records (`verified === true`) are accepted; private/unverified GitHub emails are rejected (`403 OAUTH_VERIFIED_EMAIL_REQUIRED`) and never guessed or merged automatically.
5. **Safe Account Linking & Pre-Hijack Mitigation:**
   - Verified provider emails matching an existing SpaceOne `User` link the provider safely without creating duplicate accounts.
   - If the matched SpaceOne account had not previously verified its email, existing tokens/sessions are revoked (`invalidateUserAuthorization`) before issuing the new OAuth session.
   - Authenticated users can initiate and complete explicit provider linking (`POST /api/auth/providers/link`) — including browser top-level GET callbacks bound by `oauth_state` + active `RefreshSession` cookies — and unlink providers (`DELETE /api/auth/providers/:provider`), while blocking unlinking of a passwordless user's sole login provider.
   - OAuth access/refresh tokens from Google/GitHub are never persisted in `User.authProviders`.

---

## 6. Testing

- **Automated Suite (`npm --prefix server run test:oauth`):** Uses `setOAuthTransport(...)` in `server/tests/oauth.test.js` with real Express middleware and MongoDB collections to test Google/GitHub flows, private/unverified email rejection, state/nonce/audience tampering, account linking, unlinking safety, email verification, refresh token rotation, and Stage 3 security fixes with **no live OAuth credentials required**.
- **Live Manual Verification:** Configure `.env` with real Google/GitHub credentials, start backend + frontend, call `GET /api/v1/auth/google?redirect=true` or `GET /api/v1/auth/github?redirect=true`, and inspect the returned session user via `GET /api/v1/auth/me`.
