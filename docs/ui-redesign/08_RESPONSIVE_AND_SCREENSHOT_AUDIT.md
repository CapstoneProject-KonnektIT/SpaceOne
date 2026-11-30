# 08 — Responsive & Live Screen Inspection Audit

**Repository:** `D:\Sem 7\Capstone\SpaceOne` (`develop` branch)  
**Scope:** Static CSS/JSX breakpoint & theme audit across all stylesheets and page components + live local browser inspection against `http://localhost:5174/` (backed by Express API on `http://localhost:5000`).

---

## Executive Summary

| Category | Count | Severity Breakdown |
|---|---|---|
| Static & Live Responsive Issues | **18** | 7 High, 9 Medium, 2 Low |
| Light & Dark Theme Contrast / Token Issues | **14** | 4 Critical, 4 High, 4 Medium, 2 Low |
| **Total Responsive & Theme Defects** | **32** | **4 Critical, 11 High, 13 Medium, 4 Low** |

---

## 1. Live Local Browser Inspection (`http://localhost:5174/`)

### 1.1 Inspection Environment & Access Constraints
- **Frontend URL Visited:** `http://localhost:5174/` (host-verified origin).
- **Viewports Tested:** Desktop (`1440×900`) and Mobile (`390×844`).
- **Themes Tested:** Light Mode and Dark Mode (via theme toggle).
- **Host-Verified Screenshot Evidence Path:** `C:/Users/priya/.gemini/antigravity/brain/976a1293-130f-4e7b-ab93-d36b7a1119c6/browser_evidence/0f86ae02-b896-461b-aa00-59404e50b274/final_step_47.png`
- **Authentication Result:** Attempting login with the repository's seeded learner account (`demo@spaceone.edu` / `Password123!` from `server/src/scripts/seedDevData.js`) returned `POST /api/auth/login -> HTTP 403 Forbidden` with UI error `"Your account is deactivated. Please contact support."`. No new accounts were registered and no database mutations were performed.
- **Unauthenticated Guard Verification:** Direct navigation to `/dashboard`, `/profile`, `/coding/progress`, and `/admin` redirected cleanly to `/login`.

### 1.2 Visually Inspected Routes (Public & Guest Views)

| Route | Viewports & Themes | Horizontal Overflow / Clipping | Header / Sidebar / Mobile Behavior (`390px`) | Theme / Contrast Notes | Console & Network Errors (`>= 400`) |
|---|---|---|---|---|---|
| `/` (`HomePage`) | `1440×900` & `390×844` (Light & Dark) | Desktop: None. Mobile: **Severe header overflow & clipping** | `PublicLayout` single-row navbar has no mobile menu/drawer; `"Coding Arena"` wraps to 2 lines, `"Assessments"` clips at right edge (`"Assessmen"`), and theme toggle, `"Sign in"`, and `"Get started"` are pushed offscreen (`x > 1000px`). Hero & cards stack cleanly. | Clean Light & Dark hero/card contrast. | 0 console errors; expected `POST /api/auth/refresh -> 401`. |
| `/login` (`LoginPage`) | `1440×900` & `390×844` (Light & Dark) | None | Minimal `AuthLayout` header (`SpaceOne` brand + theme toggle) fits cleanly with no wrapping or clipping. | Clean Light & Dark styling; `403` error alert renders legibly. | 0 console errors; expected `401` on refresh (+ `403` on deactivated demo login). |
| `/register` (`RegisterPage`) | `1440×900` & `390×844` (Light & Dark) | None | Clean minimal `AuthLayout` header and responsive form card. | Clean Light & Dark styling. | 0 console errors; expected `401` on refresh. |
| `/courses` (`CoursesPage`) | `1440×900` & `390×844` (Light & Dark) | No document overflow; **mobile sidebar bleed** | Top search input compresses to ~2 characters (`"Q s"`), `"Log In"` / `"Sign Up"` wrap to 2 lines, and collapsed sidebar bleeds ~`20–28px` along the left edge (`x = -224.9` on `244px` width). Drawer opens/closes via backdrop tap. | Good card/filter contrast; minor low icon contrast on active item inside mobile drawer pill. | 0 console errors; expected `401` on refresh. |
| `/courses/6afc125ccab668af5b2f4dca` (`CourseDetailPage`) | `1440×900` & `390×844` (Light & Dark) | Desktop: None. Mobile: **Internal badge & tab clipping** | Mobile header squeeze (`"Q s"`, wrapped auth links). Category pill `"COMPUTER SCIENCE"` overflows right edge of card; `"Reviews & Ratings"` tab clips to `"Revie &..."`. | Light & Dark theme toggle works cleanly. | 0 console errors; expected `401` on refresh. |
| `/exams` (`ExamsListPage`) | `1440×900` & `390×844` (Light & Dark) | None | Mobile header squeeze (`"Se"`, 2-line auth links); card stacks vertically cleanly. | **Dark mode defect:** `"Passing Score 60%"` and `"Attempts 3"` inner boxes remain bright `#ffffff` inside dark assessment cards. | 0 console errors; expected `401` on refresh. |
| `/coding` (`ProblemsPage`) | `1440×900` & `390×844` (Light & Dark) | None at `390px` (narrower risk `<360px`) | Mobile header squeeze; filters and problem list render legibly at `390px`. | Clean Light & Dark table, difficulty badges, and topic pills. | 0 console errors; expected `401` on refresh. |
| `/coding/problems/shortest-path-unweighted-graph` (`ProblemWorkspacePage`) | `1440×900` & `390×844` (Light & Dark) | Desktop: Clean at `1440px`. Mobile: **Tab clipping** | Desktop shows 2-column split pane cleanly. Mobile stacks problem pane above editor; editor toolbar wraps cleanly into 3 rows; code scrolls horizontally in `.cm-scroller`. `"Submission Verdict"` tab clips to `"Submissi"` at `390px`. | CodeMirror remains dark (`oneDark`) in both modes; surrounding left pane & output tabs switch themes cleanly. | 0 console errors; expected `401` on refresh. |
| `/passport` (`CareerPassportPage` — guest) | `1440×900` & `390×844` (Light & Dark) | None | Guest prompt (`Sign in` / `Create account`) centers cleanly below AppShell header. | Clean Light & Dark contrast. | 0 console errors; expected `401` on refresh. |
| `/hackathons` & `/community` | `1440×900` & `390×844` (Light & Dark) | None | Render clean `"Coming soon"` feature preview stubs under AppShell. | Clean Light & Dark contrast. | 0 console errors; expected `401` on refresh. |

### 1.3 Routes Not Visually Inspected (Role & Auth Limitations)
Live rendering & screenshots were **not** captured for the following routes because the seeded `demo@spaceone.edu` account is deactivated (`403`) and no active student, teacher, moderator, institution-admin, or platform-admin credentials exist in non-secret config without seeding/mutating the database:
- **Auth Callback & Verification States:** `/verify-email` (authenticated/unverified prompt state), `/oauth/callback`, `/auth/callback/:provider`, `/forbidden`, `/unauthorized`.
- **Authenticated App Routes:** `/dashboard`, `/profile`, `/settings`, `/assignments/:assignmentId`, `/coding/progress`, `/passport` (authenticated view).
- **Focus Shell Routes:** `/courses/:courseId/learn`, `/exams/:examId/take`.
- **Teacher / Authoring Routes:** `/courses/create`, `/courses/:courseId/manage`, `/courses/:courseId/assignments/create`, `/assignments/create`, `/coding/problems/new`, `/coding/problems/:problemId/edit`.
- **Platform Admin & Institution Portal Routes:** `/admin/*` (all 19 routes) and `/institution-admin/*` (all 7 routes).

All structural, responsive, and theme issues on these unvisited screens are covered via the full static CSS/JSX audit below.

---

## 2. Static Responsive Audit (18 Issues Found)

1. **[HIGH] AppShell Breakpoint Gap (`961px–1024px`)** — `client/src/App.css:4085-4106` vs `client/src/styles/designSystem.css:178-188`
   - `App.css:4085` slides `.app-sidebar` off-screen (`translateX(-100%)`) at `max-width: 1024px`, while `designSystem.css` overrides `.app-main-wrapper { margin-left: var(--sidebar-width); }` and only resets `margin-left: 0 !important` at `max-width: 960px` (`designSystem.css:184`). Between `961px` and `1024px`, a `244px` blank left margin remains with no visible sidebar.
2. **[HIGH] `CoursePlayerPage` Split Layout Never Stacks on Mobile** — `client/src/App.css:903-1111`, `client/src/pages/learning/CoursePlayerPage.jsx:110-277`
   - `.player-layout`, `.player-body` (`display: flex; overflow: hidden`), and `.player-sidebar` (`width: 340px`, no `flex-shrink`, zero `@media` rules) stay locked side-by-side on mobile, squeezing `.player-content-area` (`padding: 2.5rem`) to ~`35px` or clipping it.
3. **[HIGH] `CoursePlayerPage` Header & Footer Controls Do Not Wrap** — `client/src/App.css:910-958, 983-988, 1075-1079`, `CoursePlayerPage.jsx:112-131, 139-147, 196-227`
   - `.player-header`, `.lesson-header-bar`, and `.lesson-footer-actions` lack `flex-wrap: wrap`; `.player-progress-bar` fixes `width: 140px`.
4. **[HIGH] `CourseBuilderPage` `.form-grid` Locked at 2 Columns** — `client/src/App.css:1472-1494, 1509-1514`, `CourseBuilderPage.jsx:305-422, 432, 451`
   - `.form-grid` (`grid-template-columns: repeat(2, 1fr)`) and `.full-width` (`grid-column: span 2`) have no responsive media query, cramping inputs into 2 narrow columns on `390px` screens. `.syllabus-header-row` and `.builder-module-top` also omit `flex-wrap: wrap`.
5. **[HIGH] `ProblemsPage` Table Clipping on Narrow Mobile** — `client/src/App.css:4879-4885`, `client/src/pages/coding/ProblemsPage.jsx:328-340`
   - `.prob-table-card` sets `overflow: hidden` without an `overflow-x: auto` wrapper around `<table className="prob-modern-table">` (unlike `CodingProgressPage.jsx:233`). Fixed `th` widths (`130px`, `130px`, `90px`) clip on narrow viewports.
6. **[HIGH] `ProblemWorkspacePage` Intermediate Overflow (`1025px–1156px`) & Submissions Table** — `client/src/App.css:2853-2896`, `ProblemWorkspacePage.jsx:382-409`
   - `.coding-workspace-grid` (`minmax(360px, 42%) minmax(480px, 58%)` = `856px` min width + `244px` sidebar + `56px` padding = `1156px`) overflows inside `overflow: hidden` between `1025px` and `1156px`. `<table className="coding-problems-table">` inside the Submissions tab lacks `overflow-x: auto`.
7. **[HIGH] `PublicLayout` Header Overflows Mobile Viewport (`390px`)** — `client/src/layouts/ShellLayouts.jsx:46-94` *(Confirmed Live)*
   - Single-row `60px` header with `BrandMark`, 3 nav links, `ThemeToggleButton`, `"Sign in"`, and `"Get started"` has no hamburger menu or wrap behavior, pushing right-hand CTAs offscreen.
8. **[MEDIUM] `TopNavbar` Mobile Search Squeeze & Auth Button Wrap** — `client/src/App.css:3725-3793, 4114-4116`, `TopNavbar.jsx:169-203` *(Confirmed Live)*
   - `.topbar-search-form` (`max-width: 440px`) stays inline with hamburger, theme toggle, and login/signup links on `<640px`, collapsing search to ~2 characters and wrapping buttons onto 2 lines.
9. **[MEDIUM] Collapsed Sidebar Bleeds Left on Mobile (`390px`)** — `client/src/App.css:4085-4100`, `Sidebar.jsx` *(Confirmed Live)*
   - Collapsed `.app-sidebar` protrudes ~`20–28px` into the left edge of the viewport on mobile (`x = -224.9` on `244px` width) rather than hiding completely off-canvas (`-100%`).
10. **[MEDIUM] `TopNavbar` Notification Dropdown Off-Canvas Left Risk** — `client/src/components/TopNavbar.jsx:275`, `client/src/App.css:3865-3875`
    - Fixed `style={{ width: '360px', maxWidth: '92vw' }}` anchored `right: 0` on the notification bell risks overhanging the left edge on `390px` screens.
11. **[MEDIUM] `AdminLayout` Mobile Sidebar Stacks Full Height + Un-truncated Email** — `client/src/styles/admin.css:49-61, 589-599`, `AdminLayout.jsx:565`
    - At `max-width: 900px`, `.adm-sidebar` converts to `width: 100%` above `.adm-main`, pushing admin tables far below the fold on mobile instead of using a toggleable drawer; `{user?.email}` has no `text-overflow: ellipsis`.
12. **[MEDIUM] `admin.css` `.adm-grid-2` Overflows Below `360px`** — `client/src/styles/admin.css:234, 310-315`
    - `minmax(320px, 1fr)` exceeds available content width (`<320px`) when `.adm-content` has `1.25rem` (`40px`) horizontal padding on `360px` viewports.
13. **[MEDIUM] `.courses-grid` & `.exams-grid` `minmax(320px, 1fr)` Horizontal Squeeze** — `client/src/App.css:452-462, 604-609, 4118-4120`
    - Inside `.app-page-content` (`32px` horiz. padding) + `.courses-page-container` (`48px` horiz. padding), inner width at `375px` is `295px < 320px`.
14. **[MEDIUM] `ExamPlayerPage` Inline 3-Column Results Grid & Unwrapped Headers** — `client/src/pages/learning/ExamPlayerPage.jsx:223`, `App.css:5187-5194, 5315-5321`
    - Hardcodes `gridTemplateColumns: 'repeat(3, 1fr)'` inline without mobile collapse; `.question-header` and `.question-footer` lack `flex-wrap: wrap`.
15. **[MEDIUM] `ExamsListPage` Inline `1fr 1fr` Card Grid** — `client/src/pages/learning/ExamsListPage.jsx:89`
    - Card metadata sub-cards remain 2 columns on all screen widths.
16. **[MEDIUM] `CourseDetailPage` Badge Overflow, Fixed Progress Width & Tab Clipping** — `client/src/App.css:707-711, 768-789, 837-842`, `CourseDetailPage.jsx:153, 185, 216` *(Confirmed Live)*
    - `.progress-bar-bg` uses fixed `width: 250px`; `.course-tabs-nav` clips `"Reviews & Ratings"` at `390px`; category badge overflows card right edge; `.course-meta-tags` and `.module-header` lack `flex-wrap: wrap`.
17. **[LOW] `AssignmentCreatePage` Attachment Grid & `ProblemsPage` Tabs/Search Clipping** — `client/src/pages/learning/AssignmentCreatePage.jsx:519`, `App.css:2900, 4771-4777, 4853` *(Confirmed Live on Coding Tabs)*
    - `gridTemplateColumns: '1fr 1.5fr auto'` never stacks on mobile; `.prob-cat-tabs-row` and `.coding-pane-tabs` (`height: 40px`) clip tab text (`"Submission Verdict"` → `"Submissi"`) without `overflow-x: auto` / compact mobile tabs; `.prob-search-box` enforces `min-width: 260px`.
18. **[LOW] `SocialAuthButtons` 2-Column Grid & `ProfilePage` / `CareerPassportPage` List Rows** — `client/src/components/SocialAuthButtons.jsx:36`, `client/src/styles/designSystem.css:693-700`
    - Inline `gridTemplateColumns: '1fr 1fr'` squeezes Google/GitHub buttons on narrow cards; `.so-section-list-row` lacks `flex-wrap: wrap` for long URLs/labels.

---

## 3. Light & Dark Theme Coverage Audit (14 Issues Found)

1. **[CRITICAL] `.page-title` Hardcoded White `#fff` Invisible in Light Mode** — `client/src/App.css:464-470`
   - Affects `ProblemBuilderPage.jsx:238`, `CourseBuilderPage.jsx:284`, `AssignmentCreatePage.jsx:233`, and `CodingProgressPage.jsx:122` on Light `#F8F9FA` backgrounds.
2. **[CRITICAL] `ExamPlayerPage` Hardcoded Light Inline Colors in Dark Mode** — `client/src/pages/learning/ExamPlayerPage.jsx:179-184, 214-234, 398`
   - Uses `#17152A`, `#77748B`, `#F4F2FC`, `#FAFAFD`, `#EAEAFF` inside dark `.dash-card-panel`, plus `#22A06B` background paired with `color: #0B192E !important` from `designSystem.css:893`.
3. **[CRITICAL] Active `ExamPlayerPage` CSS Classes Lack Dark Mode Overrides** — `client/src/App.css:5047-5314`
   - `.option-card` (`#FAFAFD` / `#F4F2FC`), `.exam-q-num-btn.*` (`#F7F6FC` / `#EAF8F1` / `#F0ECFD`), `.exam-timer-pill` (`#F4F1FE`), and `.question-marks-pill` (`#F7F6FC`) render bright white blocks inside Dark Mode exam screens.
4. **[CRITICAL] `CourseBuilderPage` Hardcoded Dark Navy Syllabus Cards in Light Mode** — `client/src/App.css:1502-1539`, `CourseBuilderPage.jsx:450-488`
   - `.builder-module-card` (`#0f172a`), `.builder-module-top h4` (`#fff`), `.builder-lesson-row` (`#1e293b`), and `.lesson-row-title` (`#e2e8f0`) sit inside a light container in Light Mode.
5. **[HIGH] `ExamsListPage` Hardcoded White Stat Boxes in Dark Mode** — `client/src/pages/learning/ExamsListPage.jsx:90-96` *(Confirmed Live)*
   - Hardcoded `background: '#FAFAFD'`, `border: '1px solid #EAEAFF'` stays stark white inside dark `.exam-card` containers.
6. **[HIGH] `AdminLayout` `.adm-btn-primary` Low Contrast in Dark Mode** — `client/src/styles/admin.css:370-374`, `client/src/styles/designSystem.css:786-796`
   - `--adm-accent` switches to pastel `#8AB4F8` while `.adm-btn-primary` keeps `color: #ffffff` (~2.1:1 contrast).
7. **[HIGH] `.btn-danger` White Text on Light Coral in Dark Mode** — `client/src/styles/designSystem.css:1202-1211`, `tokens.css:140`
   - Uses `--color-error` (`#F28B82`) with `#FFFFFF` (~2.4:1 contrast).
8. **[HIGH] `ProblemWorkspacePage` Permanent Dark Editor Pane in Light Mode** — `client/src/App.css:2876-3486`, `ProblemWorkspacePage.jsx:514` *(Confirmed Live)*
   - Toolbar, CodeMirror (`oneDark`), stdin/stdout console, and test pills remain hardcoded dark `#080d1a`/`#0b1120`/`#0f172a` even when Light Mode is active.
9. **[MEDIUM] Undefined `--color-surface-hover` & `--shadow-lg` in `designSystem.css`** — `client/src/styles/designSystem.css:1036, 1061, 1147, 1183, 1199`
   - Hover backgrounds on `.so-modal-close`, `.prob-cat-tab-btn`, `.prob-modern-table tbody tr`, and `.prob-secondary-btn` resolve to invalid values in both themes.
10. **[MEDIUM] `CourseDetailPage` & `CoursePlayerPage` Un-Themed Pastel Elements** — `client/src/App.css:502-538, 749-773, 851-897, 955, 1000, 1027, 1097, 1170-1178`
    - `.enrolled-action-box`, `.lesson-item`, `.video-placeholder`, progress tracks, active sidebar lesson pills, and course metadata badges retain light hex fills in Dark Mode.
11. **[MEDIUM] Difficulty & Verdict Badges Retain Light Pastel Backgrounds in Dark Mode** — `client/src/App.css:2728-2761, 4971-4984`
    - `.prob-diff-badge` and `.coding-diff-*` hardcode `#EAF8F1`, `#FEF6EB`, `#FDECEC`.
12. **[MEDIUM] Dashboard Date Badge, `.dash-soon-pill`, and `.dash-course-item` Hover Flash** — `client/src/App.css:4178, 4285-4303, 4379-4386`
    - Hovering `.dash-course-item` in Dark Mode flashes `#F4F2FC` (light lavender) due to missing dark `:hover` override.
13. **[LOW] Duplicate `:root` Systems (`index.css` vs `tokens.css`)** — `client/src/index.css:3-47` vs `tokens.css:7-167`
    - Purple legacy `--accent` (`#6338e8`) coexists alongside Google Blue `--color-primary` (`#1A73E8`).
14. **[LOW] `TopNavbar` Unread Indicator & Mobile Drawer Active Icon Contrast** — `client/src/components/TopNavbar.jsx:289` *(Confirmed Live)*
    - Notification dot uses `#6366F1` instead of `--color-primary`; mobile drawer active nav pill icon has low contrast in Dark Mode.

---

## 4. Phase 3 Visual & Screenshot Capture Checklist

Before signing off the upcoming redesign, run local servers with active seeded accounts for **all 8 roles** and capture desktop (`1440×900`) and mobile (`390×844`) screenshots in both Light and Dark themes for:
1. **Guest / Public:** `/`, `/login`, `/register`, `/verify-email`, `/courses`, `/courses/:id`, `/exams`, `/coding`, `/coding/problems/:id`, `/passport`, `/forbidden`.
2. **Student / Individual Learner (`STUDENT`, `INDIVIDUAL_USER`):** `/dashboard`, `/courses/:id/learn`, `/exams/:id/take`, `/assignments/:id`, `/coding/progress`, `/profile`, `/passport`.
3. **Teacher (`INSTITUTION_TEACHER`):** `/courses/create`, `/courses/:id/manage`, `/assignments/create`, `/coding/problems/new`, `/coding/problems/:id/edit`.
4. **Moderator & Institution Admin (`INSTITUTION_MODERATOR`, `INSTITUTION_ADMIN`):** `/institution-admin`, `/institution-admin/members`, `/institution-admin/documents`, `/institution-admin/custom-fields`, `/institution-admin/settings`, `/admin/documents`.
5. **Platform Staff (`PLATFORM_SUPPORT`, `PLATFORM_ADMIN`, `PLATFORM_SUPER_ADMIN`):** `/admin`, `/admin/users`, `/admin/users/:id`, `/admin/institutions`, `/admin/institutions/:id`, `/admin/roles`, `/admin/permissions`, `/admin/learning`, `/admin/assessments`, `/admin/coding`, `/admin/coding/quota`, `/admin/security`, `/admin/sessions`, `/admin/audit-logs`, `/admin/settings`, `/admin/integrations`.
