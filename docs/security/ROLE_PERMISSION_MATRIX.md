# SpaceOne — Role & Permission Matrix

Generated from canonical definitions in:
- `server/src/modules/rbac/roles.js`
- `server/src/modules/rbac/permissions.js`

Legend:
- **G**: Global / Platform-wide grant
- **I**: Scoped strictly to active `InstitutionMembership` or `UserTenant` membership (`institutionId` / `tenantId`)
- **O**: Creator/Owner or active verified instructor scope (e.g., global courses created by verified institution instructors)
- **—**: Denied (returns `403 Forbidden`)

---

## 1. Canonical Permission Matrix

| Permission Key | `PLATFORM_SUPER_ADMIN` | `PLATFORM_ADMIN` | `PLATFORM_SUPPORT` | `INSTITUTION_ADMIN` | `INSTITUTION_TEACHER` | `INSTITUTION_MODERATOR` | `STUDENT` | `INDIVIDUAL_USER` (`USER`) |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **Users** | | | | | | | | |
| `users:read` | G | G | G | I | — | — | — | — |
| `users:create` | G | G | — | — | — | — | — | — |
| `users:update` | G | G | — | — | — | — | — | — |
| `users:delete` | G | G | — | — | — | — | — | — |
| `users:manage_roles` | G | G | — | — | — | — | — | — |
| **Institutions & Multi-Tenancy** | | | | | | | | |
| `institutions:read` | G | G | G | I | I | I | I | — |
| `institutions:create` | G | G | — | — | — | — | — | — |
| `institutions:update` | G | G | — | I | — | — | — | — |
| `institutions:delete` | G | G | — | — | — | — | — | — |
| `institutions:manage_members` | G | G | — | I | — | — | — | — |
| `institutions:manage_documents` | G | G | — | I | — | I | — | — |
| `institutions:manage_custom_fields` | G | G | — | I | — | — | — | — |
| **Learning & Courses** | | | | | | | | |
| `learning:read` | G | G | G | I | I | I | I | G |
| `learning:read_drafts` | G | G | G | I | I | I | — | — |
| `learning:create_course` | G | G | — | O / I | O / I | — | — | — |
| `learning:update_course` | G | G | — | O / I | O / I | — | — | — |
| `learning:delete_course` | G | G | — | O / I | O / I | — | — | — |
| `learning:enroll` | G | G | — | I | I | I | I | G |
| `learning:manage_assignments` | G | G | — | O / I | O / I | — | — | — |
| **Assessments & Exams** | | | | | | | | |
| `assessments:read` | G | G | G | I | I | I | I | G |
| `assessments:create` | G | G | — | O / I | O / I | — | — | — |
| `assessments:update` | G | G | — | O / I | O / I | — | — | — |
| `assessments:delete` | G | G | — | O / I | O / I | — | — | — |
| `assessments:attempt` | G | G | — | I | I | I | I | G |
| `assessments:grade` | G | G | — | O / I | O / I | — | — | — |
| `assessments:manage_question_bank` | G | G | — | O / I | O / I | — | — | — |
| **Coding Arena** | | | | | | | | |
| `coding:read` | G | G | G | I | I | I | I | G |
| `coding:submit` | G | G | — | I | I | I | I | G |
| `coding:create_problem` | G | G | — | I | I (Draft only) | — | — | — |
| `coding:update_problem` | G | G | — | I | I (Own Draft) | — | — | — |
| `coding:read_hidden_tests` | G | G | — | — | — | — | — | — |
| `coding:manage_quota` | G | G | — | — | — | — | — | — |
| **Hackathons & Community** | | | | | | | | |
| `hackathons:read` | G | G | G | I | I | I | I | G |
| `hackathons:participate` | G | G | — | I | I | I | I | G |
| `hackathons:manage` | G | G | — | I | I | — | — | — |
| `community:read` | G | G | G | I | I | I | I | G |
| `community:post` | G | G | — | I | I | I | I | G |
| `community:moderate` | G | G | G | I | — | I | — | — |
| **Platform Operations** | | | | | | | | |
| `platform:read_metrics` | G | G | G | — | — | — | — | — |
| `platform:view_audit_logs` | G | G | G | — | — | — | — | — |
| `platform:manage_settings` | G | G | — | — | — | — | — | — |
| `platform:manage_integrations` | G | — | — | — | — | — | — | — |
| `platform:manage_feature_flags` | G | — | — | — | — | — | — | — |
| `platform:manage_admins` | G | — | — | — | — | — | — | — |
| **Security & Sessions** | | | | | | | | |
| `users:suspend` | G | G | — | — | — | — | — | — |
| `users:activate` | G | G | — | — | — | — | — | — |
| `users:view_sessions` | G | G | G | — | — | — | — | — |
| `users:revoke_sessions` | G | G | — | — | — | — | — | — |
| `security:view_events` | G | G | G | — | — | — | — | — |
| `security:revoke_sessions` | G | G | — | — | — | — | — | — |
| **Integrations & Governance** | | | | | | | | |
| `institutions:approve` | G | G | — | — | — | — | — | — |
| `institutions:suspend` | G | G | — | — | — | — | — | — |
| `integrations:read` | G | G | G | — | — | — | — | — |
| `integrations:manage` | G | — | — | — | — | — | — | — |
| `community:manage_reports` | G | G | — | I | — | I | — | — |
| `hackathons:judge` | G | G | — | I | I | — | — | — |
| `hackathons:manage_submissions` | G | G | — | I | I | — | — | — |
| `career:verify_credentials` | G | G | — | I | — | — | — | — |
| `career:view_talent_pool` | G | G | — | I | — | — | — | — |

---

## 2. Hardened Endpoint Authorization Summary

| Route Group / Endpoint | Enforcement Policy |
| :--- | :--- |
| `POST /api/institutions` | `requirePlatformRole('PLATFORM_ADMIN')` (permits `PLATFORM_ADMIN` & `PLATFORM_SUPER_ADMIN`) |
| `GET /api/institutions/:institutionId` | `requireInstitutionAccess({ allowPlatformSupport: true })` (active members, `PLATFORM_SUPPORT`, admins) |
| `POST /api/institutions/:institutionId/memberships/invite` & `PATCH .../status` | `authorizeInstitution(['INSTITUTION_ADMIN'])` (or platform admins) |
| `GET/PUT/PATCH/DELETE /api/custom-field-values*` | `assertCustomFieldTargetAccess`: self-only on `user` targets, active member read / `tenantAdmin` write on `tenant` targets, self or `tenantAdmin` on `membership` targets, nested `:tenantId` binding |
| `POST /api/tenant-documents` & `GET /api/tenant-documents/:id` | Active `UserTenant` membership required on upload; read limited to uploader, tenant `tpo`/`tenantAdmin`, or platform admins (`tenantAuthorization.js`) |
| `GET /api/memberships/:id` | `assertMembershipRecordAccess`: owner, same-tenant `tpo`/`tenantAdmin`, or platform admins |
| `/api/tenants/:tenantId/{documents,custom-field-values,members}` | `validateObjectId('tenantId')`, `bindScopedTenant`, `requireInstitutionAccess({ scopeType: 'tenant' })`, router `mergeParams: true` |
| `POST /api/{courses,exams,question-banks}` | `assertCreatorPrivilege`: verified `INSTITUTION_TEACHER`/`INSTITUTION_ADMIN` (for target institution or active verified instructor globally) or platform admins; `STUDENT` and `INDIVIDUAL_USER` denied (`403`) |
| `GET /api/{courses,exams}` (`?status=draft`, `?scope=institution`) | `resolveUnpublishedListFilter` & `resolveAuthorizedInstitutionListFilter`: draft listing restricted to instructors/moderators/admins scoped to owned/managed entities; institution queries require active membership |
| `GET /api/courses/:courseId`, `GET /api/lessons/:id`, `GET /api/exams/:id`, `GET /api/courses/:courseId/assignments`, `POST /api/exams/:id/attempts` | `assertCanReadLearningResource` & `assertInstitutionMembershipIfScoped`: enforces both draft visibility and active institution membership |
| `/api/coding/admin/quota/*` | `authorizePlatformRole('PLATFORM_ADMIN')` (only `PLATFORM_ADMIN` and `PLATFORM_SUPER_ADMIN`) |
| `GET /api/v1/admin/permissions/matrix` | Any authenticated user (`authenticate`) |
| `GET /api/v1/admin/users` & `GET /api/v1/admin/users/:userId` | `requirePlatformRole('PLATFORM_SUPPORT', 'PLATFORM_ADMIN', 'PLATFORM_SUPER_ADMIN')` + `requirePermission('users:read')` |
| `PATCH /api/v1/admin/users/:userId/role` | `requirePlatformRole('PLATFORM_ADMIN', 'PLATFORM_SUPER_ADMIN')` + `requirePermission('users:manage_roles')` + `confirm: true` + non-self + super-admin-only admin assignment |
| `PATCH /api/v1/admin/users/:userId/status` | `requirePlatformRole('PLATFORM_ADMIN', 'PLATFORM_SUPER_ADMIN')` + `requirePermission('users:update')` + non-self + super-admin-only admin modification |
| `GET /api/v1/admin/institutions/:institutionId/members` & `PATCH .../memberships/:membershipId/role` | `requireInstitutionRole('INSTITUTION_ADMIN')` (or platform admin) + `confirm: true` + non-self |
| `GET /api/v1/admin/audit-logs` | `requirePlatformRole('PLATFORM_SUPPORT', 'PLATFORM_ADMIN', 'PLATFORM_SUPER_ADMIN')` + `requirePermission('platform:view_audit_logs')` |
