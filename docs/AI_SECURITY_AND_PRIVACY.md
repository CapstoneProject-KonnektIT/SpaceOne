# SpaceOne — AI Security, Privacy & Responsible AI Specification

> Mandatory governance baseline for all SpaceOne AI features (`server/src/modules/ai/`).

---

## 1. The 15 Mandatory Security & Privacy Controls

1. **Server-Side API Key Protection:** `GEMINI_API_KEY` is read exclusively by `server/src/modules/ai/providers/geminiProvider.js` and transmitted via `x-goog-api-key`. Never present in `client/`, `VITE_*` variables, API responses, error messages, or logs.
2. **Granular RBAC Enforcement:** Every AI endpoint enforces `authenticate`, active account checks, domain permissions, and `ai:*` permissions before running DB context queries or Gemini calls.
3. **Strict Tenant Isolation:** Institution teachers and institution admins can query only institutions/courses where they hold active authorized scope (`InstitutionMembership.status === 'ACTIVE'` or course ownership/instructor). Cross-tenant IDs return `403`.
4. **Candidate Privacy & Discoverability:** Recruiter AI features query only `CandidateVisibility.discoverability === 'RECRUITER_DISCOVERABLE'` records where the querying `organizationId` is not in `revokedOrganizationIds`, and only for **verified** recruiter organizations (`verificationStatus === 'VERIFIED'`).
5. **User Consent & Revocation:** Hidden Career Passport sections (`sharing.skills`, `sharing.projects`, `sharing.education`, `sharing.codingActivity`, `sharing.achievements`) are stripped before scoring or sending to Gemini. Revoking visibility or org access immediately excludes the student.
6. **Prompt Injection Defenses:** All user text, course text, candidate project titles, and compiler outputs are wrapped in explicit `<UNTRUSTED_DATA>` blocks. System prompts instruct Gemini to treat `<UNTRUSTED_DATA>` purely as data and ignore embedded directives.
7. **Context Sanitization & Minimization:** Context loaders project whitelisted fields only. Passwords, JWTs, refresh sessions, SMTP secrets, private addresses/phones, hidden `CodingProblem.testCases`, `CodingProblem.referenceSolutions`, and unpublished `Question.correctAnswer` / active exam keys are never loaded into AI context.
8. **Output Validation & Sanitization:** `responseValidator.js` enforces strict JSON shape/types/bounds, strips HTML/control chars, rejects malformed output cleanly, and marks `aiMeta.status = 'INVALID_OUTPUT'` rather than surfacing unvalidated model output.
9. **Rate Limiting & Abuse Prevention:** Express per-user burst rate limiter + daily per-user/role quotas tracked in `AIUsage` prevent runaway cost and prompt-spamming (`429 AI_DAILY_QUOTA_EXCEEDED`).
10. **Usage & Anomaly Monitoring:** All calls log status, model, latency, token counts (`usageMetadata`), and estimated cost without storing sensitive prompts or student PII. Admin monitoring detects error spikes and quota saturation.
11. **Active Exam & Assessment Integrity Lock:** Both Study Assistant (`/api/v1/ai/study/assist`) and Coding Arena AI (`/api/v1/ai/coding/*`) check for an active `ExamAttempt` (`status: 'in_progress'`, `endsAt > now`) and block solution/concept requests while an exam is live (`403 ACTIVE_EXAM_AI_RESTRICTED`).
12. **Coding Arena Anti-Cheat Guardrails:** Progressive hints (Levels 1–4) never expose hidden test cases, reference solutions, or drop-in full solutions at Levels 1–3; AI cannot alter `CodingSubmission.verdict` or bypass OnlineCompiler.io execution quota.
13. **Teacher & Grading Safeguards:** AI assessment generation creates `DRAFT` artifacts only (explicit `status: 'draft'`, never auto-published). AI assignment feedback is read-only advisory guidance and never mutates `AssignmentSubmission.grade`.
14. **Cohort Aggregation Thresholds:** Institution AI insights enforce a minimum cohort size (`MIN_COHORT_SIZE = 5`) before rendering subgroup/skill-band breakdowns to reduce individual student re-identification risk.
15. **Human-in-the-Loop & Non-Discrimination:** Recruiter ranking uses deterministic criteria strictly over disclosed technical evidence (never inferring traits from names, avatars, gender, age, religion, etc.) and includes a mandatory human-review notice. Platform Admin & Community Moderation AI flag items strictly for human review and never auto-ban, suspend, or delete accounts/institutions.

---

## 2. Environment Variables & Retention Policy

| Variable | Purpose | Default | Security Note |
|---|---|---|---|
| `GEMINI_API_KEY` | Google Gemini API credential | *(unset)* | Server-only; never committed to git or prefixed with `VITE_` |
| `GEMINI_MODEL` | Active Gemini model ID | `gemini-2.5-flash` | Configurable without code changes |
| `GEMINI_TIMEOUT_MS` | Provider HTTP timeout (ms) | `12000` | Clamped to `1500..60000` |
| `AI_ENABLED` | Master server kill-switch | `true` | Combined with DB `PlatformSetting.featureFlags.aiEnabled` |

- **Data Retention:** `AIConversation` and `AIMessage` carry `expiresAt` indexed with MongoDB TTL (`expireAfterSeconds: 0`) defaulting to `PlatformSetting.aiSettings.conversationRetentionDays` (default `90` days, configurable `7..365`).

---

## 3. Gemini API Tier Guidance

- **Paid Tier (Recommended for Production):** Billing-enabled Gemini API project contractually excludes prompts/responses from Google ML model training and human reviewer annotation (logged briefly only for automated abuse/legal compliance).
- **Free Tier (Development Only):** Subject to Google product-improvement/training terms — never use Free Tier keys with confidential institution records or private student/candidate data.
