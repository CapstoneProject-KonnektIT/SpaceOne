# SpaceOne — Implementation Master Plan

**Repository:** `CapstoneProject-KonnektIT/SpaceOne` (`develop`)  
**Audit Baseline:** `ea4ae7e` (`docs/SPACEONE_MASTER_PLATFORM_AUDIT_REPORT.txt`)  
**Status Legend:** `NOT STARTED` | `IN PROGRESS` | `IMPLEMENTED` | `TESTED` | `VERIFIED` | `BLOCKED` | `DEFERRED`

---

## Phase Checklist & Dependency Matrix

### Phase A — Critical Bugs, RBAC & Security
- **Status:** `VERIFIED`
- **Dependencies:** None (audit baseline `ea4ae7e`)
- **Items:**
  - `A1` (`BUG-001`): Institution invitation acceptance `[object Object]` fix + `validateObjectId` + lifecycle & state refresh — `VERIFIED`
  - `A2` (`BUG-002`): Complete `/recruiter/*` RBAC audit & alignment + scoped `PLACEMENT_HEAD` / `PLATFORM_SUPER_ADMIN` / `PLATFORM_ADMIN` support + frontend org selector & route guards — `VERIFIED`
  - `A3` (`BUG-003`): Cross-tenant opportunity publish notification leak fix (`PUBLIC`, `SELECTED_INSTITUTIONS`, `INVITATION_ONLY`, active users only) — `VERIFIED`
  - `A4` (`BUG-004`): Fix Dashboard `/institution` broken link -> `/institution-admin` & `/admin/documents` — `VERIFIED`
  - `A5` (`BUG-005`): Fix legacy `tpo` role normalization regression (`rbac.test.js` 11/11) — `VERIFIED`
  - `A6` (`BUG-007`): Harden `avatarUrl` HTTP/HTTPS validation & max length — `VERIFIED`
  - `A7`: Additional security hardening (employer category guard on institution approval, persistent MongoDB OTP rate limiting, resume upload 6 MB alias parity) — `VERIFIED`

### Phase B — Institution and Organization Workflows
- **Status:** `VERIFIED`
- **Dependencies:** Phase A (`BUG-001`, `BUG-005`, `BUG-007`, `A7`)
- **Items:**
  - `B1` (`BUG-006`): Organization application DTO fixes (`contactNumber`, `provisionedAdmin`, `alreadyProvisioned`) + employer category guard — `VERIFIED`
  - `B2`: Institution onboarding completeness (official email OTP verification, `NEEDS_INFO` / Request Additional Information flow) — `VERIFIED`
  - `B3`: Institution Departments entity, CRUD, associations & tenant isolation — `VERIFIED`
  - `B4`: Membership & invitations completion (`PLACEMENT_HEAD` filter, invite notifications/email, resend/revoke/expiry) — `VERIFIED`
  - `B5`: DB & API integrity (Institution/Tenant reconciliation, Mongoose `returnDocument: 'after'`, route ID validation) — `VERIFIED`

### Phase C — Recruitment and Placement Head Completion
- **Status:** `VERIFIED`
- **Dependencies:** Phase A (`BUG-002`, `BUG-003`) & Phase B (`B3` Departments)
- **Items:**
  - `C1`: Placement Head campus student directory — `VERIFIED`
  - `C2`: Real-data Placement Analytics dashboard — `VERIFIED`
  - `C3`: Structured Interview Scheduling (round, time, mode, link, interviewers, notifications, reschedule/cancel) — `VERIFIED`
  - `C4`: Recruitment Assessment Integration (linking existing SpaceOne Exam & Coding challenges safely) — `VERIFIED`
  - `C5`: Recruiter organization context switching refinement — `VERIFIED`
  - `C6`: Resume replacement cleanup & storage abstraction — `VERIFIED`

### Phase D — Profile Picture Editor, Targeted Notifications & Platform UX
- **Status:** `VERIFIED`
- **Dependencies:** Phase A (`BUG-003`, `BUG-007`) & Phase B (`B3` Departments)
- **Items:**
  - `D1` (Stage 6): Interactive Profile Picture Upload & Image Editor (crop, rotate, zoom, pan, reset, replace, remove; remove Avatar URL field; consistent across Sidebar/TopNavbar/Portals/Passport) — `VERIFIED`
  - `D2` (Stage 7): Intelligent Multi-Scope Targeted Notification System (`PLATFORM`, `INSTITUTION`, `DEPARTMENT`, `COURSE`, `BATCH`, `SELECTED_USERS`, `USER`), announcement composer UI/API, `/notifications` inbox, missing triggers (`ASSIGNMENT_GRADED`, `EXAM_PUBLISHED`, course/invite updates) — `VERIFIED`
  - `D3`: Notification chunking, delivery/failure tracking, reliability — `VERIFIED`
  - `D4`: UI cleanup (remove verified unused files, dead exports, fix Oxlint warnings, CSS harmonization, clean Coming Soon handling) — `VERIFIED`

### Phase E — Exams, Community, Hackathons & Persistent File Storage
- **Status:** `VERIFIED`
- **Dependencies:** Phase D (storage & notification infrastructure)
- **Items:**
  - `E1`: Frontend Exam Builder & Question Bank UI + `PATCH /api/v1/exams/:examId` — `VERIFIED`
  - `E2`: Community module (scoped posts, comments, reactions, moderation, reporting) — `VERIFIED`
  - `E3`: Hackathons module (events, registration, teams, submissions, judging, announcements) — `VERIFIED`
  - `E4`: Persistent Object Storage architecture for resumes & tenant documents (preserving existing references) — `VERIFIED`
  - `E5`: Admin Center integration for Community, Hackathons & Exams — `VERIFIED`
