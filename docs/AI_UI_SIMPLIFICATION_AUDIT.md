# SpaceOne — AI Intelligence UI Simplification & Refinement Audit

> Scope: Refine existing AI Intelligence UI/UX cleanly around minimal SaaS ergonomics, zero auto-firing Gemini requests on load, explicit on-demand recommendations (internal SpaceOne + verified external), user-controlled any-topic learning roadmaps, and clean Light/Dark theme consistency.

---

## 1. Existing AI Components Audited

| Surface / File | Current State | Issues Identified | Action |
|---|---|---|---|
| `client/src/pages/ai/SpaceOneIntelligencePage.jsx` | Mounts auto-calling `loadCareerSuite()` (`getCareerInsights`, `getCareerReadiness`, `getCourseRecommendations`) and `teacherPerformance()` on tab switch | Auto-invokes Gemini without explicit user request; exposes `Daily Quota` pill; mixes 3 stacked stat boxes (`Coding Solved`, `Course Avg`, `Projects Recorded`), permanent 7-bar readiness gauge, arbitrary `% fit` scores, and predefined roadmap tracks | **Redesign:** Split into 4 user-triggered primary actions (`Analyze My Skills`, `Recommend Courses`, `Create Learning Roadmap`, `Ask AI`); remove auto-calls on mount/tab switch; move evidence into collapsed `<details>`; replace static quota/model badges |
| `client/src/pages/CareerPassportPage.jsx` | Auto-calls `aiAPI.getCareerReadiness()` in `useEffect` on page mount | Triggers unnecessary AI readiness computation/calls every time a student views their Career Passport; shows readiness badge automatically | **Simplify:** Remove `aiAPI.getCareerReadiness()` from `useEffect`; render a lightweight **"AI Career Coach"** launcher card linking to `/intelligence` |
| `client/src/components/ai/AiDisclaimerBanner.jsx` | Always displays `Verified SpaceOne Facts`, `Deterministic Mode (...)`, and `Gemini Reasoning (<model>)` tags | Exposes internal provider status codes and model names (`gemini-3.5-flash-lite`) directly to students | **Simplify:** Hide provider/model metadata in default student views; only show a subtle, helpful fallback notice when AI is temporarily unavailable (with `showTechnical` opt-in for Admin/Recruiter views) |
| `client/src/components/ai/AiEvidencePanel.jsx` | Permanently expands bullet list inside every card | Visual clutter when evidence isn't requested | **Simplify:** Add `collapsible` support (`<details>`) so detailed evidence expands on demand |
| `client/src/components/ai/AiOutputCard.jsx` | Wraps outputs with prominent sparkles header + disclaimer + feedback strip | Excessive badges/framing on student views | **Simplify:** Streamline header and remove mandatory banner clutter when `showMeta={false}` |
| `server/src/modules/ai/services/studentAiService.js` | `getCourseRecommendations` only queries SpaceOne `Course` catalog and does not persist generated results; `createRoadmap` builds generic DSA/weak-topic tracks | Recommendations regenerate on re-visit instead of restoring saved lists; external courses aren't supported; roadmaps aren't deeply tailored to any arbitrary topic + beginner/intermediate/advanced proficiency | **Enhance:** Add `AICourseRecommendation` persistence + `GET ?savedOnly=true` + explicit `POST /career/recommendations`; add `verifiedExternalResources.js`; upgrade `AIRoadmap` & `createRoadmap`/`regenerateRoadmap` for arbitrary topics & proficiencies |

---

## 2. Specific Elements Removed from Student UI

- **Removed:** Automatic execution of `getCareerInsights()`, `getCareerReadiness()`, `getCourseRecommendations()`, and `teacherPerformance()` inside `useEffect`.
- **Removed:** Header `Daily Quota: X / Y` badge, model identifiers (`gemini-3.5-flash-lite`), and `GEMINI_HYBRID` / `DETERMINISTIC_ONLY` technical labels from student cards.
- **Removed:** Duplicate student summary boxes (`Coding Solved`, `Course Avg Progress`, `Projects Recorded`) inside Career Coach (already shown in Dashboard/Career Passport).
- **Removed:** Permanent 7-dimension progress bars and `overallScore/100` card inside the default Career Coach view and Career Passport page.
- **Removed:** Arbitrary `% fit` pill on Course Recommendation cards.
- **Preserved:** All backend telemetry (`AIUsage`), token/latency/cost tracking, `AdminAiUsagePage.jsx` admin diagnostics, Recruiter audit/review notices, Coding Arena security guards, RBAC, and tenant isolation.
