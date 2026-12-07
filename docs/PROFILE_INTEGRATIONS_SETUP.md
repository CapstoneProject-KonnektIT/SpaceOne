# SpaceOne — External Profile Integrations & AI Skill Intelligence Setup

This guide covers environment configuration, OAuth app setup, approved scopes, API rate limits, and architectural boundaries for SpaceOne's Career Passport integrations.

---

## 1. Environment Variables (`server/.env`)

Copy placeholders from `server/.env.example` into your local `server/.env` (never commit real secrets):

| Variable | Required For | Local Development Example | Production Notes |
| --- | --- | --- | --- |
| `GITHUB_CLIENT_ID` | GitHub OAuth & Auth | `<from GitHub Developer Settings>` | Reused by both GitHub Login & Career Passport Connect |
| `GITHUB_CLIENT_SECRET` | GitHub OAuth & Auth | `<from GitHub Developer Settings>` | Keep server-side only |
| `GITHUB_CALLBACK_URL` | GitHub OAuth Callback | `http://localhost:5000/api/v1/auth/github/callback` | Shared callback URL on single GitHub OAuth App (also handles integration OAuth via signed `state.purpose`) |
| `GITHUB_INTEGRATION_CALLBACK_URL` | Optional Integration Override | _unset_ (defaults to `GITHUB_CALLBACK_URL`) | Set only if using a separate GitHub OAuth App for integrations |
| `LINKEDIN_CLIENT_ID` | LinkedIn OpenID Connect | `<from LinkedIn Developer Portal>` | Requires "Sign In with LinkedIn using OpenID Connect" product enabled |
| `LINKEDIN_CLIENT_SECRET` | LinkedIn OpenID Connect | `<from LinkedIn Developer Portal>` | Keep server-side only |
| `LINKEDIN_CALLBACK_URL` | LinkedIn Connect Callback | `http://localhost:5000/api/v1/integrations/oauth/linkedin/callback` | Must match Registered Redirect URL exactly |
| `INTEGRATIONS_ENCRYPTION_KEY` | AES-256-GCM token storage | `replace_with_32_plus_char_secret_in_production` | Falls back to `JWT_ACCESS_SECRET` if unset; set an independent key in production |
| `SKILL_REANALYSIS_SUBMISSION_THRESHOLD` | Continuous AI reanalysis prompt | `5` | Number of new Arena submissions before flagging recommended skill reanalysis |
| `GEMINI_API_KEY` | Centralized AI Gateway | `<from Google AI Studio>` | Deterministic analysis remains functional when unset |
| `CODEFORCES_API_KEY` | Codeforces API (Optional) | `<from codeforces.com/settings/api>` | Enables SHA-512 signed Codeforces API requests; unsigned public endpoints work when unset |
| `CODEFORCES_API_SECRET` | Codeforces API (Optional) | `<from codeforces.com/settings/api>` | Keep server-side only; used strictly to compute SHA-512 `apiSig` |

Note: **Codeforces uses public API endpoints (`user.info`, `user.rating`, `user.status`); optional `CODEFORCES_API_KEY` / `CODEFORCES_API_SECRET` enable official SHA-512 signed API calls.**

---

## 2. GitHub OAuth Setup

1. Open GitHub Settings -> Developer settings -> OAuth Apps -> New OAuth App (or reuse SpaceOne's existing GitHub OAuth App).
2. Set Authorization callback URL:
   - Local: `http://localhost:5000/api/v1/auth/github/callback` (matches `GITHUB_CALLBACK_URL`)
   - Production: `https://<your-api-domain>/api/v1/auth/github/callback`
   - SpaceOne inspects the signed single-use `state` JWT (`purpose: 'integration_oauth_state'` vs login `'oauth_state'`) and double-submit `oauth_state` HttpOnly cookie on `/api/v1/auth/github/callback` so both **GitHub Login** and **Career Passport Connect GitHub** work cleanly through a single registered callback URL without `redirect_uri_mismatch`.
   - If you prefer a dedicated GitHub OAuth App for Career Passport, set `GITHUB_INTEGRATION_CALLBACK_URL=https://<your-api-domain>/api/v1/integrations/oauth/github/callback`.
3. Requested scope: **`read:user`** only for Career Passport (login uses `read:user user:email`).
   - SpaceOne never requests private `repo` access for Career Passport and filters out any private repositories from snapshots.
4. Rate limits: Authenticated requests provide up to 5,000 requests/hour. HTTP `429` or `X-RateLimit-Remaining: 0` sets `syncStatus: RATE_LIMITED` with `nextSyncAt` populated from `X-RateLimit-Reset` / `Retry-After`.
5. Limitations: Repository language bytes and public activity events do not measure coding mastery or code quality.

---

## 3. Codeforces Public API & Ownership Challenge

1. Endpoints used:
   - `GET https://codeforces.com/api/user.info?handles=...`
   - `GET https://codeforces.com/api/user.rating?handle=...`
   - `GET https://codeforces.com/api/user.status?handle=...&from=1&count=500`
2. Optional API Key + Secret authorization:
   - If `CODEFORCES_API_KEY` and `CODEFORCES_API_SECRET` are set in `.env`, SpaceOne automatically appends `apiKey`, `time`, and Codeforces' SHA-512 `apiSig` (`<6-char rand><sha512(rand/method?sortedParams#secret)>`) server-side (the secret is never transmitted or exposed).
3. Rate limit & caching:
   - Codeforces enforces at most 1 request per 2 seconds per IP. SpaceOne runs `user.rating` and `user.status` sequentially with minimum 2,000ms host spacing and caches responses in memory (`5m` TTL).
4. Ownership verification:
   - Merely submitting a handle marks `ownershipStatus: UNVERIFIED`.
   - To verify ownership, generate a challenge token (`spaceone-verify-<hex>`), paste it temporarily into Codeforces **First Name** or **Organization** (`https://codeforces.com/settings/social`), and click **Verify Ownership**. SpaceOne bypasses cache for `user.info` during verification and updates `ownershipStatus` to `VERIFIED_CHALLENGE`.

---

## 4. LinkedIn OpenID Connect & Limitations

1. Create an app in the LinkedIn Developer Portal (`https://www.linkedin.com/developers/`).
2. Add the **Sign In with LinkedIn using OpenID Connect** product.
3. Add Authorized Redirect URL:
   - Local: `http://localhost:5000/api/v1/integrations/oauth/linkedin/callback`
   - Production: `https://<your-api-domain>/api/v1/integrations/oauth/linkedin/callback`
4. Scopes requested: **`openid profile email`**.
5. **Important API Limitations**:
   - Standard OpenID Connect returns only basic identity claims (`sub`, `name`, `picture`, `email`).
   - Full work experience, education history, skills, certifications, and projects require separate LinkedIn Partner / Member Data Portability approval.
   - SpaceOne does **not** scrape LinkedIn profiles. Users enter and maintain extended sections cleanly inside Career Passport (`ProfessionalProfile`, labeled `USER_PROVIDED`).
   - When `LINKEDIN_CLIENT_ID` / `LINKEDIN_CLIENT_SECRET` are unset, the UI displays `Awaiting Credentials` and `POST /api/v1/integrations/oauth/linkedin/initiate` returns HTTP `503 INTEGRATION_NOT_CONFIGURED`.

---

## 5. Manual Coding Profile Providers (LeetCode, CodeChef, HackerRank)

- Domain allowlist validation (`leetcode.com`, `codechef.com`, `hackerrank.com`) + strict SSRF rejection of private IPs/localhost/credentials.
- Zero scraping, zero undocumented APIs, and zero live-sync fabrication.
- Optional solved count / rating inputs are strictly labeled `USER_REPORTED` with explicit `updatedAt` timestamps and are never summed across platforms.

---

## 6. Security Controls Summary

- OAuth `state` tokens are short-lived signed JWTs (`10m`) bound to authenticated `userId` and tracked in a single-use replay store.
- Access/refresh tokens are encrypted at rest with AES-256-GCM (`tokenCrypto.js`) inside `CodingProfileConnection.oauthCredentials` (`select: false`) and stripped by schema transforms and `sanitizeConnectionForClient`.
- Every connect, disconnect, sync, ownership verification, and visibility change is recorded via `auditService.recordAuditEvent`.
- Recruiter endpoints enforce `RECRUITER_DISCOVERABLE`, organization revocation lists, per-section `CandidateVisibility.sharing` flags (`connectedProfiles`, `skillIntelligence`), and human-review disclaimers.
