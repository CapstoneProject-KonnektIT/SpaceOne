# SpaceOne — Administration Permission & Role Governance Guide

## 1. Eight Predefined Canonical Roles

SpaceOne maintains **eight system-protected roles** across three scopes (custom role editing is intentionally deferred until the base governance architecture is stabilized):

1. `PLATFORM_SUPER_ADMIN` (Platform, rank `30`, centralized wildcard)
2. `PLATFORM_ADMIN` (Platform, rank `20`)
3. `PLATFORM_SUPPORT` (Platform, rank `10`)
4. `INSTITUTION_ADMIN` (Institution, rank `40`)
5. `INSTITUTION_TEACHER` (Institution, rank `30`)
6. `INSTITUTION_MODERATOR` (Institution, rank `20`)
7. `STUDENT` (Institution, rank `10`)
8. `INDIVIDUAL_USER` (Default baseline global identity; legacy DB alias `USER`)

Legacy aliases normalize non-destructively in `server/src/modules/rbac/roles.js`:
- `USER` -> `INDIVIDUAL_USER`
- `TEACHER`, `faculty` -> `INSTITUTION_TEACHER`
- `tpo` -> `INSTITUTION_MODERATOR`
- `tenantAdmin` -> `INSTITUTION_ADMIN`
- Unknown strings -> `null` (fail-closed `403`).

## 2. Super Admin Wildcard Governance

In `server/src/modules/rbac/rbacService.js`:
- `hasPermission(user, requiredPermission, scope)` checks `user.status === 'ACTIVE'` first, then automatically grants `PLATFORM_SUPER_ADMIN` access to any registered (or newly added future) permission without requiring duplicated controller overrides.
- The wildcard **never** bypasses:
  - JWT signature/expiration verification (`authMiddleware.js`)
  - Account suspension (`status !== 'ACTIVE'`)
  - Monotonic `tokenVersion` session invalidation
  - Request payload & ObjectId validation
  - Resource existence checks (`404`)
  - Self-modification blocks (no administrator can demote or suspend themselves)

## 3. Protected Role Assignment Rules

- **No Self-Modification:** Administrators cannot change their own platform role, institution role, or suspend their own account (`403`).
- **Protected Administrator Accounts:** Only `PLATFORM_SUPER_ADMIN` may assign `PLATFORM_ADMIN`/`PLATFORM_SUPER_ADMIN` or modify/suspend/revoke sessions of existing `PLATFORM_ADMIN`/`PLATFORM_SUPER_ADMIN` accounts (`403` for `PLATFORM_ADMIN`).
- **Institution Admin Boundary:** `INSTITUTION_ADMIN` may manage members strictly within their own active institution (`403` on any other `institutionId`), can assign `STUDENT`, `INSTITUTION_MODERATOR`, and `INSTITUTION_TEACHER`, and cannot promote or modify another `INSTITUTION_ADMIN` without platform administrator authority.
- **Immediate Session Invalidation:** Every platform role change, account suspension, or membership update/removal increments `User.tokenVersion` and revokes active `RefreshSession` documents immediately.
