# SpaceOne — Platform Administration API Reference

Base paths: `/api/v1/admin` (canonical) and `/api/admin` (backward-compatible alias).  
All endpoints require `Authorization: Bearer <accessToken>` (or valid session cookie flow via `/api/auth/refresh`), `User.status === 'ACTIVE'`, and matching `tokenVersion`.

## 1. Dashboard & Analytics
| Method | Endpoint | Roles / Permissions | Description |
|---|---|---|---|
| `GET` | `/dashboard/overview?days=30` | `PLATFORM_SUPPORT`+ / `platform:read_metrics` | MongoDB-aggregated user, institution, membership, learning, assessment, coding, document, security counts, and date-windowed metrics (`window`, `newInWindow`, `enrollmentsInWindow`, `submissionsInWindow`) |
| `GET` | `/dashboard/activity?days=30` | `PLATFORM_SUPPORT`+ / `platform:read_metrics` | Daily trends (`userRegistrations`, `institutionGrowth`, `learningEnrollments`, `codingSubmissions`, `examAttempts`) + recent 15 audit events |
| `GET` | `/dashboard/module-statistics` | `PLATFORM_SUPPORT`+ / `platform:read_metrics` | Module status breakdown including coding verdicts, quota summary, and `implemented: false` flags for future modules |

## 2. Users & Role Assignment
| Method | Endpoint | Roles / Permissions | Description |
|---|---|---|---|
| `GET` | `/users` | `PLATFORM_SUPPORT`+ / `users:read` | Paginated directory (`q`, `platformRole`, `status`, `isEmailVerified`, `institutionId`, `registeredFrom`, `registeredTo`, `sortBy`, `sortOrder`, `page`, `limit`) |
| `POST` | `/users` | `PLATFORM_ADMIN`+ / `users:create` | Create a new user account in MongoDB (only `PLATFORM_SUPER_ADMIN` can assign `PLATFORM_ADMIN` or `PLATFORM_SUPER_ADMIN`) |
| `GET` | `/users/:userId` | `PLATFORM_SUPPORT`+ / `users:read` | Safe profile, RBAC context, memberships, active session count, learning/coding activity, security & audit events |
| `PATCH` | `/users/:userId` | `PLATFORM_ADMIN`+ / `users:update` | Edit permitted profile fields (`name`, `bio`, `avatarUrl`) |
| `DELETE` | `/users/:userId` | `PLATFORM_SUPER_ADMIN` only / `users:delete` | Safe delete (`{ confirm: true, reason, hardDelete? }`): hard-deletes when `hardDelete: true` with zero dependent history, otherwise soft-deactivates, revokes sessions/tokens, removes memberships, and logs audit (self-delete blocked) |
| `POST` | `/users/:userId/platform-role` | `PLATFORM_ADMIN`+ / `users:manage_roles` | Assign platform role (`{ platformRole, confirm: true, reason }`); bumps `tokenVersion`, revokes sessions, logs audit |
| `PATCH` | `/users/:userId/role` | `PLATFORM_ADMIN`+ / `users:manage_roles` | Backward-compatible alias for platform role update |
| `POST` | `/users/:userId/suspend` | `PLATFORM_ADMIN`+ / `users:suspend` | Suspend account (`{ confirm: true, reason }`); invalidates active tokens/sessions |
| `POST` | `/users/:userId/activate` | `PLATFORM_ADMIN`+ / `users:activate` | Reactivate account (`{ reason }`) |
| `PATCH` | `/users/:userId/status` | `PLATFORM_ADMIN`+ / `users:update` | Direct status update (`ACTIVE`, `SUSPENDED`, `DEACTIVATED`) |
| `POST` | `/users/:userId/revoke-sessions` | `PLATFORM_ADMIN`+ / `users:revoke_sessions` | Revoke all active refresh sessions & increment `tokenVersion` |
| `POST` | `/users/:userId/institution-role` | `PLATFORM_ADMIN`+ or scoped `INSTITUTION_ADMIN` | Assign or update institution membership role (`{ institutionId, role, status, reason }`) |
| `DELETE` | `/users/:userId/institution-role` | `PLATFORM_ADMIN`+ or scoped `INSTITUTION_ADMIN` | Soft-remove membership (`status: 'REMOVED'`) & invalidate tokens |

## 3. Roles & Permission Explorer
| Method | Endpoint | Roles / Permissions | Description |
|---|---|---|---|
| `GET` | `/roles` | `PLATFORM_SUPPORT`+, `INSTITUTION_ADMIN` | All 8 system roles with MongoDB assignment counts and permission counts |
| `GET` | `/roles/:roleId` | `PLATFORM_SUPPORT`+, `INSTITUTION_ADMIN` | Role metadata + permissions grouped by module with inherited flag |
| `GET` | `/permissions` | `PLATFORM_SUPPORT`+, `INSTITUTION_ADMIN` | Searchable permission catalog (`q`, `module`, `scope`, `sensitivity`) |
| `GET` | `/permissions/matrix` | Authenticated | Full role-to-permission matrix + `permissionCatalog` + `roleCatalog` |
| `GET` | `/permissions/usage` | `PLATFORM_SUPPORT`+, `INSTITUTION_ADMIN` | Maps each permission key to predefined roles and backend operations |

## 4. Institutions, Memberships & Documents
| Method | Endpoint | Roles / Permissions | Description |
|---|---|---|---|
| `GET` | `/institutions` | `PLATFORM_SUPPORT`+ / `institutions:read` | Paginated institution directory with aggregated member role counts |
| `POST` | `/institutions` | `PLATFORM_ADMIN`+ / `institutions:create` | Create new institution |
| `GET` | `/institutions/:institutionId` | `PLATFORM_SUPPORT`+ or scoped `INSTITUTION_ADMIN` | Overview, invitations, analytics, linked tenant documents/history, custom fields, audit logs |
| `PATCH` | `/institutions/:institutionId` | `PLATFORM_ADMIN`+ or scoped `INSTITUTION_ADMIN` / `institutions:update` | Update institution profile/settings |
| `POST` | `/institutions/:institutionId/approve` | `PLATFORM_ADMIN`+ / `institutions:approve` | Mark `verificationStatus: 'VERIFIED'` |
| `POST` | `/institutions/:institutionId/suspend` | `PLATFORM_ADMIN`+ / `institutions:suspend` | Suspend institution (`{ confirm: true, reason }`) |
| `POST` | `/institutions/:institutionId/activate` | `PLATFORM_ADMIN`+ / `institutions:suspend` | Reactivate suspended institution |
| `DELETE` | `/institutions/:institutionId` | `PLATFORM_SUPER_ADMIN` only / `institutions:delete` | Safe delete (`{ confirm: true, reason, hardDelete? }`): hard-deletes when empty, otherwise archives (`INACTIVE`) and marks memberships `REMOVED` without deleting student accounts |
| `GET/POST` | `/institutions/:institutionId/members` | Scoped `INSTITUTION_ADMIN` or `PLATFORM_ADMIN`+ | List/filter or add/invite institution members |
| `PATCH/DELETE` | `/institutions/:institutionId/members/:membershipId` | Scoped `INSTITUTION_ADMIN` or `PLATFORM_ADMIN`+ | Update role/status (`confirm: true` for role) or soft-remove |
| `GET` | `/institutions/:institutionId/audit-logs` | Scoped `INSTITUTION_ADMIN` or `PLATFORM_ADMIN`+ | Audit events scoped strictly to `institutionId` |
| `GET` | `/memberships` | `PLATFORM_SUPPORT`+ / `users:read` | Platform-wide membership directory |
| `GET` | `/documents` | `PLATFORM_SUPPORT`+, scoped `INSTITUTION_ADMIN` / `INSTITUTION_MODERATOR` | List tenant verification documents |
| `PATCH` | `/documents/:documentId/verify` | `PLATFORM_ADMIN`+, scoped `INSTITUTION_ADMIN` / `INSTITUTION_MODERATOR` | Verify or reject document (`{ decision: 'verified' | 'rejected', rejectionReason }`) |

## 5. Module Administration, Security, Audit & Settings
| Method | Endpoint | Roles / Permissions | Description |
|---|---|---|---|
| `GET` | `/learning/overview` | `PLATFORM_SUPPORT`+ / `learning:read` | Paginated courses, enrollment/assignment counts |
| `PATCH` | `/learning/courses/:courseId/status` | `PLATFORM_ADMIN`+ / `learning:update_course` | Moderate course status (`draft`, `published`, `archived`) |
| `DELETE` | `/learning/courses/:courseId` | `PLATFORM_SUPER_ADMIN` only / `learning:delete_course` | Hard-delete if no enrollments/assignments/reviews, else archive (`{ confirm: true, reason }`) |
| `GET` | `/assessments/overview` | `PLATFORM_SUPPORT`+ / `assessments:read` | Exams, question bank counts, attempt stats (answer keys omitted) |
| `PATCH` | `/assessments/exams/:examId/status` | `PLATFORM_ADMIN`+ / `assessments:update` | Moderate exam status (`draft`, `published`, `archived`) |
| `DELETE` | `/assessments/exams/:examId` | `PLATFORM_SUPER_ADMIN` only / `assessments:delete` | Hard-delete if no attempts, else archive (`{ confirm: true, reason }`) |
| `GET` | `/coding/overview` | `PLATFORM_SUPPORT`+ / `coding:read` | Problems & submission/verdict stats (hidden tests omitted) |
| `PATCH` | `/coding/problems/:problemId/status` | `PLATFORM_ADMIN`+ / `coding:update_problem` | Moderate coding problem status (`DRAFT`, `PUBLISHED`, `ARCHIVED`) |
| `DELETE` | `/coding/problems/:problemId` | `PLATFORM_SUPER_ADMIN` only / `coding:update_problem` | Hard-delete if no submissions, else archive (`{ confirm: true, reason }`) |
| `GET` | `/security/events` | `PLATFORM_SUPPORT`+ / `security:view_events` | Security `AuditLog` events + `RefreshSession` token reuse alerts |
| `GET` | `/sessions` & `/users/:userId/sessions` | `PLATFORM_SUPPORT`+ / `users:view_sessions` | Safe session metadata (`tokenHash` omitted) |
| `POST` | `/users/:userId/sessions/:sessionId/revoke` | `PLATFORM_ADMIN`+ / `security:revoke_sessions` | Revoke individual session in MongoDB |
| `GET` | `/audit-logs` & `/audit-logs/:auditId` | `PLATFORM_SUPPORT`+ / `platform:view_audit_logs` | Append-only audit log search and inspection |
| `GET` | `/integrations` | `PLATFORM_SUPPORT`+ / `integrations:read` | Non-secret readiness status of OAuth, SMTP, OnlineCompiler, MongoDB, Storage |
| `GET` | `/settings` | `PLATFORM_ADMIN`+ / `platform:manage_settings` | Read MongoDB `PlatformSetting` singleton |
| `PATCH` | `/settings` | `PLATFORM_SUPER_ADMIN` only / `platform:manage_settings` | Persist settings & feature flag updates + audit log |
