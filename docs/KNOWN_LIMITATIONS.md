# SpaceOne — Known Limitations & External Configuration Requirements

This document records external integrations, credentials, and environment-dependent capabilities identified during stabilization and verification.

## External Services Requiring Live Environment Configuration

Never store or log plaintext secrets in documentation or source control.

1. **Google OAuth (`GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_CALLBACK_URL`)**
   - Required for live Google Sign-In and account linking.
   - Without live Google Cloud OAuth credentials, live callback verification is `BLOCKED` (unit/mocked flows only).

2. **GitHub OAuth & GraphQL (`GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`, `GITHUB_CALLBACK_URL`, optional `GITHUB_INTEGRATION_CALLBACK_URL`)**
   - Required for live GitHub Sign-In and Career Passport `contributionsCollection.contributionCalendar` sync.
   - Without live GitHub OAuth app credentials, live sync is `BLOCKED`.

3. **LinkedIn Integration (`LINKEDIN_CLIENT_ID`, `LINKEDIN_CLIENT_SECRET`, `LINKEDIN_CALLBACK_URL`)**
   - Required for live LinkedIn profile connection.

4. **SMTP Email Delivery (`SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`)**
   - Required for live delivery of verification OTPs, account setup links, employer team invitations, and email notification channels.
   - Without SMTP configuration, email dispatch is bypassed or falls back cleanly in development/test mode; live delivery verification is `BLOCKED`.

5. **Code Execution Sandbox (`ONLINECOMPILER_API_KEY`, `ONLINECOMPILER_BASE_URL`)**
   - Required for live compilation/execution against OnlineCompiler.io.
   - Local Node/Python judging harness verifies problem bank tests offline; live provider execution is `BLOCKED` without an active API key.

6. **Cloud Media & Object Storage (`STORAGE_UPLOAD_ROOT`, custom cloud adapters / `CLOUDINARY_*`)**
   - Binary avatars, candidate resumes, and tenant verification documents route through `server/src/modules/storage/storageProvider.js` outside public webroots (`STORAGE_UPLOAD_ROOT` configurable for mounted persistent disks, plus `registerStorageProvider()` for custom S3/R2/GCS/Cloudinary adapters). Ephemeral single-container filesystems require configuring either `STORAGE_UPLOAD_ROOT` on a persistent volume or registering a cloud object storage adapter in production.

7. **AI Intelligence Provider (`GEMINI_API_KEY`, `AI_PROVIDER_MODEL`)**
   - Required for live Gemini generative explanations, roadmaps, and natural-language talent query refinement. Deterministic fallbacks and honest status notices apply when unconfigured.

8. **Codeforces Public API (`CODEFORCES_API_KEY`, `CODEFORCES_API_SECRET` optional)**
   - Public endpoints work without secrets subject to Codeforces rate limits (2s spacing); live external network sync in CI/offline environments is `BLOCKED` when external network access or handles are unavailable.
