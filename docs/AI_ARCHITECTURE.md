# SpaceOne — AI Intelligence System Architecture

> Branch: `develop` | Stack: MERN (JavaScript, Node.js 24, Express 5, Mongoose 9, React 19, Vite 8)  
> Primary AI Provider: **Google Gemini API** (default model `gemini-2.5-flash` via `GEMINI_MODEL`)

---

## 1. Core Architectural Principle

**Deterministic application logic owns facts, permissions, calculations, eligibility, scores, grades, and verdicts.**  
**Gemini provides reasoning, explanations, contextual learning guidance, and structured synthesis.**

At every layer (backend DTOs, database persistence, and React UI), **Verified SpaceOne Records** (submissions, enrollments, grades, verified Career Passport fields) are kept visibly separate from **AI-Generated Guidance** (`verifiedData` vs `aiInsights` + `aiMeta`). When Gemini is unconfigured, disabled, timed out, rate-limited, or returns invalid JSON, SpaceOne returns deterministic facts cleanly and signals unavailability transparently (`aiMeta.status`) — it never fabricates fake AI text.

---

## 2. Repository Audit — Existing Reusable Assets

### 2.1 Authentication, Identity & RBAC
- `server/src/middleware/authMiddleware.js` — JWT access token authentication (`req.user`).
- `server/src/modules/rbac/roles.js` — Canonical roles across Platform (`PLATFORM_SUPER_ADMIN`, `PLATFORM_ADMIN`, `PLATFORM_SUPPORT`), Institution (`INSTITUTION_ADMIN`, `INSTITUTION_TEACHER`, `INSTITUTION_MODERATOR`, `STUDENT`), Recruiter (`RECRUITER_ADMIN`, `RECRUITER`), and Individual (`INDIVIDUAL_USER`).
- `server/src/modules/rbac/permissions.js` & `client/src/constants/rbac.js` — Central `domain:action` permission registry & `PERMISSION_CATALOG`.
- `server/src/middleware/rbacMiddleware.js` — `requirePlatformRole`, `requireInstitutionRole`, `requireRecruiterAccess`, `requirePermission`, `requireOwnership`.
- `server/src/modules/rbac/models/PlatformSetting.js` & `services/adminSettingsService.js` — Persisted platform feature flags, provider settings, and integration status.
- `server/src/modules/rbac/auditService.js` — Append-only security & administrative audit logging (`recordAuditEvent`).

### 2.2 Reusable Domain Models & Data Sources
| Domain | Existing Mongoose Models (`server/src/modules/`) | AI Relevance |
|---|---|---|
| Identity & Career Passport | `User` (`careerProfile`: skills, education, experience, projects, achievements, certifications), `Institution`, `InstitutionMembership`, `ExternalCodingPlatform` | Student skill analysis, career readiness, institution cohort analytics, user-provided external coding handles |
| Learning & Courses | `Course`, `CourseModule`, `Lesson`, `Enrollment`, `LearningProgress`, `CourseReview` | Real catalog course recommendations, study assistant grounding, teacher course studio |
| Assignments | `Assignment`, `AssignmentSubmission` | Advisory teacher assignment feedback, struggling-student signals |
| Assessments & Exams | `QuestionBank`, `Question`, `Exam`, `ExamAttempt`, `ExamEvaluation` | Draft question generation, student performance insights, **active-exam AI lock check** |
| Coding Arena | `CodingProblem` (with `select: false` `testCases` & `referenceSolutions`), `CodingSubmission` | Skill proficiency, weak coding tags, progressive hints, error explanation, code review |
| Recruitment Marketplace | `RecruiterOrganization`, `RecruiterMembership`, `RecruiterVerification`, `CandidateVisibility`, `JobOpportunity`, `JobApplication`, `CandidateShortlist`, `CandidateInvitation`, `RecruitmentPipeline`, `CandidateContactRequest`, `RecruitmentActivity` | Natural-language talent search, deterministic candidate match scoring, opportunity matching, candidate comparison |
| Governance & Notifications | `PlatformSetting`, `AuditLog`, `Notification` (`notificationService`) | Feature enablement, rate/quota governance, operational insights |
| Community & Hackathons | *Frontend preview pages only (`CommunityPage.jsx`, `HackathonsPage.jsx`)* | No backend forum/hackathon collections exist yet; AI features in Phase 7 operate strictly on real user skills/inputs and moderation review text without inventing non-existent events |

---

## 3. Centralized AI Module (`server/src/modules/ai/`)

```text
server/src/modules/ai/
├── index.js                         # Module barrel exporting AI router & services
├── providers/
│   └── geminiProvider.js            # Single Google Gemini v1beta REST boundary (reuses/replaces aiProviderService)
├── prompts/
│   ├── careerCoachPrompts.js
│   ├── codingAssistantPrompts.js
│   ├── recruiterPrompts.js
│   ├── teacherAssistantPrompts.js
│   ├── institutionInsightsPrompts.js
│   └── platformCommunityPrompts.js
├── services/
│   ├── aiPermissionService.js       # RBAC + feature flag + tenant + org verification + active-exam checks
│   ├── aiUsageService.js            # Token/latency/status/cost telemetry + daily per-user/tenant quotas + anomalies
│   ├── aiGateway.js                 # Express rate limiting + central request lifecycle wrapper
│   ├── promptService.js             # Prompt registry, strict untrusted-data framing (<UNTRUSTED_DATA>)
│   ├── responseValidator.js         # Declarative schema validator, text sanitization, standard DTO builder
│   ├── contextService.js            # Least-privilege MongoDB context loaders (no hidden tests / no raw PII)
│   ├── recommendationService.js     # Pure deterministic analytics, scoring, cohort & candidate calculations
│   └── aiOrchestrator.js            # Coordinates prompts, Gemini provider, short-TTL cache, safe fallbacks
├── models/
│   ├── index.js
│   ├── AIConversation.js            # Scoped AI conversation threads with TTL retention
│   ├── AIMessage.js                 # Sanitized conversation turns with provenance metadata
│   ├── AIUsage.js                   # Request, token, latency, status & estimated cost logs
│   ├── AIFeedback.js                # User ratings (helpful / not_helpful / inaccurate)
│   └── AIRoadmap.js                 # Persistent adaptive learning roadmaps & milestone completion state
├── validators/
│   └── aiValidators.js              # Request payload validation helpers
├── controllers/
│   └── aiController.js              # Thin HTTP controllers delegating to gateway + domain handlers
└── routes/
    └── aiRoutes.js                  # Mounted at /api/v1/ai and /api/ai
```

Backward compatibility: `server/src/services/aiProviderService.js` becomes a thin facade re-exporting from `server/src/modules/ai/providers/geminiProvider.js`, and `server/src/modules/recruitment/services/aiTalentService.js` delegates its Gemini calls, deterministic scoring, and usage accounting through the centralized AI core.

---

## 4. Google Gemini API Integration Design

Verified against Google Gemini API documentation (2025–2026):
- **Endpoint & Protocol:** Official Google Gemini `v1beta` `models/{model}:generateContent` HTTPS API over Node 24 native `fetch`, matching the capabilities of `@google/genai` without adding heavyweight client bundles.
- **Authentication:** Server-side HTTP header `x-goog-api-key: <GEMINI_API_KEY>` (API key is never placed in URL query strings, frontend bundles, logs, or Vite `VITE_*` vars).
- **Default Model:** `gemini-2.5-flash` (configured strictly via `GEMINI_MODEL`, default `'gemini-2.5-flash'`, changeable without editing feature code).
- **Structured Outputs:** Uses `generationConfig.responseMimeType = 'application/json'` and `generationConfig.responseSchema` (OpenAPI 3.0 subset types: `OBJECT`, `ARRAY`, `STRING`, `NUMBER`, `INTEGER`, `BOOLEAN`) so responses conform natively to expected schemas before our local `responseValidator.js` runs secondary validation.
- **Timeouts & Retries:** Controlled by `GEMINI_TIMEOUT_MS` (default `12000`, clamped `1500..60000`) via `AbortController`, with bounded exponential backoff (max 2 retries) strictly on transient `429`, `502`, `503`, `504` responses.
- **Telemetry:** Reads `usageMetadata` (`promptTokenCount`, `candidatesTokenCount`, `totalTokenCount`) to populate `AIUsage` cleanly without storing raw prompts or secrets.
- **Data Handling Note:** Per Gemini API Additional Terms of Service, Unpaid/Free Tier requests may be used by Google for model improvement/human review; production deployments of SpaceOne handling student/recruiter data **must** use a billing-enabled Paid Tier Google Cloud / AI Studio project so inputs/outputs are excluded from training.

---

## 5. Frontend Integration Architecture

- **Central Entry Point:** `/intelligence` (`SpaceOneIntelligencePage.jsx`) linked in `Sidebar.jsx` (`SpaceOne Intelligence`, visible to signed-in users and displaying strictly permitted tabs).
- **Reusable AI UI Kit (`client/src/components/ai/`):**
  - `AiDisclaimerBanner.jsx` — Shows Verified Data vs AI Guidance distinction + live Gemini readiness badge.
  - `AiEvidencePanel.jsx` — Displays underlying facts, metrics, and provenance sources.
  - `AiFeedbackControls.jsx` — Captures Helpful / Not Helpful / Report Inaccuracy ratings.
  - `AiOutputCard.jsx` — Structured narrative/action presentation with loading, empty, error, and retry UI.
- **Contextual Module Integrations:**
  1. `CareerPassportPage.jsx` — Live AI Career Coach readiness & recommendation summary widget.
  2. `ProblemWorkspacePage.jsx` — Collapsible **AI Assistant** drawer (Levels 1–4 hints, Error Explanation, Code Review, Approach Improvement) preserving existing IDE layout, 4 console tabs, CodeMirror 6, OnlineCompiler.io, and zero-metadata rules.
  3. `RecruiterAiSearchPage.jsx` — Multi-tab Recruiter Intelligence hub (NL Search + Refinement, Opportunity Matching, Candidate Comparison) preserving the 9-item `RecruiterLayout` sidebar contract.
  4. `CourseBuilderPage.jsx` & `AssignmentDetailPage.jsx` — Teacher Draft Course Assistant & Advisory Assignment Feedback modal helper.
  5. `AdminInstitutionDetailPage.jsx` — Institution AI Insights section preserving the 5-item `INSTITUTION_NAV_ITEMS` sidebar contract.
  6. `AdminAiUsagePage.jsx` — Platform Admin AI Telemetry & Anomaly Monitor mounted under `AdminLayout` Settings hub (`/admin/ai-usage`), preserving the exact 4-group / 8-item `PLATFORM_NAV_GROUPS` contract.
