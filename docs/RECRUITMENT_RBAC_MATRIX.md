# SpaceOne — Recruitment & Talent Marketplace RBAC Matrix

**Source of Truth:** `server/src/modules/rbac/roles.js`, `permissions.js`, `rbacService.js`, `server/src/middleware/rbacMiddleware.js`, `client/src/constants/rbac.js`

---

## 1. Roles Overview

| Role Key | Scope | Description |
|---|---|---|
| `RECRUITER_ADMIN` | Recruiter Organization (`RecruiterMembership`) | Full control of their authorized recruiter organization: company profile, team invitations & role/permission management, verification submissions, and all recruiter workflows. No platform admin or institution admin access. |
| `RECRUITER` | Recruiter Organization (`RecruiterMembership`) | Standard recruiter within an authorized organization: candidate discovery, Career Passport inspection, shortlists, opportunities, applications, invitations, pipeline stages/notes, and AI Talent Search (subject to org verification and member `assignedPermissions`). |
| `STUDENT` / `INDIVIDUAL_USER` | Global / Institution Learner | Browse eligible opportunities, bookmark & apply with Career Passport, track/withdraw own applications, respond to invitations & contact requests, and control discoverability/visibility & audit history. |
| `PLATFORM_SUPPORT` | Platform (`User.platformRole`) | Read-only governance visibility across recruiter organizations, opportunities, and recruitment audit logs. |
| `PLATFORM_ADMIN` / `PLATFORM_SUPER_ADMIN` | Platform (`User.platformRole`) | Full recruitment platform governance: approve/reject/suspend organizations, moderate/close reported opportunities, view audit trails, manage recruitment platform flags & policies. |

> **Explicit Isolation:** `INSTITUTION_ADMIN`, `INSTITUTION_TEACHER`, and `INSTITUTION_MODERATOR` receive **no** recruiter organization privileges and **no** platform-wide recruitment governance permissions.

---

## 2. Permission Registry (`domain:action` Convention)

| Permission Key | Domain Mapping (Spec Alias) | Description | Granted Roles |
|---|---|---|---|
| `recruiter:organization_read` | `recruiter.organization.read` | View own recruiter organization profile & overview | `RECRUITER`, `RECRUITER_ADMIN` |
| `recruiter:organization_update` | `recruiter.organization.update` | Update own org profile & submit verification requests | `RECRUITER_ADMIN` |
| `recruiter:members_read` | `recruiter.members.read` | View team members in own recruiter organization | `RECRUITER`, `RECRUITER_ADMIN` |
| `recruiter:members_manage` | `recruiter.members.manage` | Invite, update roles/permissions, and remove org members | `RECRUITER_ADMIN` |
| `recruiter:candidates_search` | `recruiter.candidates.search` | Search discoverable candidates (requires `VERIFIED` org) | `RECRUITER`, `RECRUITER_ADMIN` |
| `recruiter:candidates_view` | `recruiter.candidates.view` | View consent-filtered candidate Career Passport | `RECRUITER`, `RECRUITER_ADMIN` |
| `recruiter:candidates_save` | `recruiter.candidates.save` | Save/shortlist candidates within own org | `RECRUITER`, `RECRUITER_ADMIN` |
| `recruiter:candidates_contact` | `recruiter.candidates.contact` | Request candidate contact access (requires `VERIFIED` org) | `RECRUITER`, `RECRUITER_ADMIN` |
| `recruiter:opportunities_create` | `recruiter.opportunities.create` | Create draft opportunities for own org | `RECRUITER`, `RECRUITER_ADMIN` |
| `recruiter:opportunities_read` | `recruiter.opportunities.read` | View own org opportunities (all statuses) | `RECRUITER`, `RECRUITER_ADMIN` |
| `recruiter:opportunities_update` | `recruiter.opportunities.update` | Edit/close/archive own org opportunities | `RECRUITER`, `RECRUITER_ADMIN` |
| `recruiter:opportunities_publish` | `recruiter.opportunities.publish` | Publish own org opportunities (requires `VERIFIED` org) | `RECRUITER`, `RECRUITER_ADMIN` |
| `recruiter:applications_read` | `recruiter.applications.read` | View applications submitted to own org opportunities | `RECRUITER`, `RECRUITER_ADMIN` |
| `recruiter:applications_manage` | `recruiter.applications.manage` | Update application status & interview schedule in own org | `RECRUITER`, `RECRUITER_ADMIN` |
| `recruiter:invitations_create` | `recruiter.invitations.create` | Invite discoverable candidates to own org opportunities | `RECRUITER`, `RECRUITER_ADMIN` |
| `recruiter:pipeline_manage` | `recruiter.pipeline.manage` | Manage stages, private notes & decisions in own org pipeline | `RECRUITER`, `RECRUITER_ADMIN` |
| `recruiter:ai_search` | `recruiter.ai.search` | Run AI Talent Intelligence queries (requires `VERIFIED` org) | `RECRUITER`, `RECRUITER_ADMIN` |
| `recruitment:opportunities_read` | `recruitment.opportunities.read` | Browse published opportunities & save bookmarks | `INDIVIDUAL_USER`, `STUDENT` (+ inherited roles) |
| `recruitment:applications_create` | `recruitment.applications.create` | Apply to eligible published opportunities | `INDIVIDUAL_USER`, `STUDENT` (+ inherited roles) |
| `recruitment:applications_read_own` | `recruitment.applications.read.own` | Track own application status & timeline | `INDIVIDUAL_USER`, `STUDENT` (+ inherited roles) |
| `recruitment:applications_withdraw` | `recruitment.applications.withdraw` | Withdraw own active applications | `INDIVIDUAL_USER`, `STUDENT` (+ inherited roles) |
| `recruitment:invitations_read_own` | `recruitment.invitations.read.own` | View recruiter opportunity invitations & contact requests | `INDIVIDUAL_USER`, `STUDENT` (+ inherited roles) |
| `recruitment:invitations_respond` | `recruitment.invitations.respond` | Accept/decline invitations & contact requests | `INDIVIDUAL_USER`, `STUDENT` (+ inherited roles) |
| `recruitment:visibility_read_own` | `recruitment.visibility.read.own` | Read own discoverability settings & access audit history | `INDIVIDUAL_USER`, `STUDENT` (+ inherited roles) |
| `recruitment:visibility_manage_own` | `recruitment.visibility.manage.own` | Update visibility sections & revoke org consent | `INDIVIDUAL_USER`, `STUDENT` (+ inherited roles) |
| `recruitment:admin_read` | `recruitment.admin.read` | Inspect recruiter orgs, opportunities & audit trail | `PLATFORM_SUPPORT`, `PLATFORM_ADMIN`, `PLATFORM_SUPER_ADMIN` |
| `recruitment:admin_manage` | `recruitment.admin.manage` | Approve/reject/suspend orgs, moderate jobs, set policies | `PLATFORM_ADMIN`, `PLATFORM_SUPER_ADMIN` |

---

## 3. Effective Permission Overrides for Organization Members

Within a `RecruiterMembership`:
- `RECRUITER_ADMIN` holds all `RECRUITER_ADMIN_PERMISSIONS`.
- `RECRUITER` defaults to `RECRUITER_PERMISSIONS`. If an admin configures an explicit subset on `membership.assignedPermissions` (non-empty array), the server intersects it with `RECRUITER_PERMISSIONS` so least-privilege restrictions are strictly enforced in middleware without ever allowing privilege escalation beyond `RECRUITER_PERMISSIONS`.
