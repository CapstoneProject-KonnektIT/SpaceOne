# SpaceOne — AI UI Refinement & Personalized Learning Plan

## 1. Backend Enhancements (Reuse-First)
1. **Verified External Learning Catalog (`server/src/modules/ai/data/verifiedExternalResources.js`):**
   - Verified official platform & documentation links (Spring Guides, React Docs, MDN, Python Docs, freeCodeCamp, PostgreSQL Docs, MongoDB University, Kaggle Learn, AWS Skill Builder, Google Cloud Skills Boost, Microsoft Learn, Android Developers, Docker Docs, Kubernetes Tutorials, OWASP, Git Book, CS50).
   - Strict policy: never invent prices, ratings, durations, or unverified URLs.
2. **Persisted Course Recommendations (`AICourseRecommendation.js`):**
   - Stores `{ userId, goal, recommendations[], overview, generatedAt }`.
   - `GET /api/v1/ai/career/recommendations?savedOnly=true` reads persisted DB state with **zero Gemini calls**.
   - `POST /api/v1/ai/career/recommendations` explicitly computes SpaceOne catalog matches + verified external matches, generates concise relevance reasons via Gemini, saves to DB, and returns structured recommendations.
3. **User-Controlled Any-Topic Roadmaps (`AIRoadmap.js` + `studentAiService.js`):**
   - Supports any valid `topic`/`goal` string, optional `proficiency` (`BEGINNER` | `INTERMEDIATE` | `ADVANCED`), `objective`, `studyTimePerWeek`, and `durationWeeks`.
   - Each ordered stage includes topics, objectives, practical coding exercises, mini-project task, expected outcome, completion status, and verified internal/external learning resources.
   - Endpoints:
     - `GET /api/v1/ai/career/roadmaps` — Retrieve saved roadmaps (no Gemini call)
     - `POST /api/v1/ai/career/roadmaps` (& `/roadmap`) — Explicit roadmap generation
     - `PATCH /api/v1/ai/career/roadmaps/:roadmapId/progress` (& `/milestones/:milestoneId`) — Persist milestone toggle & return next recommended step
     - `POST /api/v1/ai/career/roadmaps/:roadmapId/regenerate` — Explicit regeneration

## 2. Frontend UI Refinements
1. **Zero Auto-Firing Calls:** Neither `/intelligence` nor `/passport` invokes Gemini automatically on mount or tab change.
2. **Clean Student Experience (`SpaceOneIntelligencePage.jsx`):**
   - **Analyze My Skills:** On-demand skill analysis showing Strong Skills, Skills to Improve, concise explanation, next actions, and expandable `<details>` evidence.
   - **Recommend Courses:** On-demand **Recommend Courses** + **Refresh Recommendations**, optional goal input, and post-generation source filter (**All** / **SpaceOne** / **External**), with distinct **View Course** (`/courses/:id`) and **Visit Course** (`target="_blank" rel="noopener noreferrer"`) buttons.
   - **Create Learning Roadmap:** **Create Your Learning Roadmap** form (`What do you want to learn?`, optional proficiency/objective/study time/duration), **Generate Roadmap**, resume saved roadmaps, interactive completion tracking with **Next Recommended Step**, collapsible per-stage resources, and explicit **Regenerate**.
   - **Ask AI:** Streamlined chat thread with formatted markdown-like blocks (headings, lists, code), starter prompt chips, **New Conversation** reset, and clean composer with no token/model clutter.
3. **Design System & Theme Compliance:** Uses SpaceOne light/dark CSS tokens with subtle borders, responsive flex/grid layouts, and zero extra dependencies.

## 3. Verification Plan
- Extend `server/tests/aiFeatures.test.js` for on-demand saved recommendations (`savedOnly=true` -> 0 provider calls, explicit `POST` -> both `SPACEONE` & `EXTERNAL` saved), arbitrary-topic roadmap creation, progress update, and explicit regeneration.
- Extend `client/tests/aiIntelligence.test.mjs` to assert zero auto-firing recommendation/readiness effects and presence of refined UX labels & controls.
- Run full backend test suite, full frontend test suite, `oxlint`, and `vite build`.
