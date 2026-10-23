# SpaceOne Database Design — Module 1: Identity & Memberships

## 1. Entity-Relationship Overview

```
 [User] 1 <-----> N [InstitutionMembership] N <-----> 1 [Institution]
    |
    +---- 1 <-----> N [RefreshSession]
```

---

## 2. Collections & Schemas

### A. `users` Collection
Global user account. Exists independently of any institution.

| Field | Type | Attributes | Description |
|---|---|---|---|
| `_id` | ObjectId | Primary Key | Unique user identifier |
| `name` | String | Required, Trimmed | Full display name (2–100 chars) |
| `email` | String | Required, Lowercase, Unique | Primary email address |
| `passwordHash` | String | Required, Hidden (`select: false`) | Bcryptjs password hash with salt |
| `avatarUrl` | String | Optional, Trimmed | URL to profile avatar |
| `bio` | String | Optional, Max 500 chars | Brief developer/student bio |
| `platformRole`| String | Enum: `USER`, `PLATFORM_ADMIN` | Global platform authority |
| `status` | String | Enum: `ACTIVE`, `SUSPENDED`, `DEACTIVATED` | Account operational status |
| `emailVerifiedAt`| Date | Nullable | Verification timestamp |
| `createdAt` | Date | Timestamp | Account creation date |
| `updatedAt` | Date | Timestamp | Last update date |

**Indexes:**
- `{ email: 1 }` (Unique)

---

### B. `institutions` Collection
Represents an academic or organizational entity.

| Field | Type | Attributes | Description |
|---|---|---|---|
| `_id` | ObjectId | Primary Key | Unique institution identifier |
| `name` | String | Required, Trimmed | Formal name (2–150 chars) |
| `slug` | String | Required, Unique, Lowercase | Unique URL identifier |
| `institutionType` | String | Enum: `UNIVERSITY`, `COLLEGE`, `HIGH_SCHOOL`, `ORGANIZATION`, `OTHER` | Type |
| `status` | String | Enum: `ACTIVE`, `INACTIVE`, `SUSPENDED` | Operating status |
| `description` | String | Optional | Overview text |
| `website` | String | Optional | Institutional URL |
| `createdBy` | ObjectId | Ref: `User` | User who registered the institution |

**Indexes:**
- `{ slug: 1 }` (Unique)

---

### C. `institutionmemberships` Collection
Manages multi-tenant membership between a global `User` and an `Institution`.

| Field | Type | Attributes | Description |
|---|---|---|---|
| `_id` | ObjectId | Primary Key | Membership identifier |
| `userId` | ObjectId | Required, Ref: `User` | Global user reference |
| `institutionId` | ObjectId | Required, Ref: `Institution` | Target institution |
| `role` | String | Enum: `STUDENT`, `TEACHER`, `INSTITUTION_ADMIN` | Role within this institution |
| `status` | String | Enum: `INVITED`, `ACTIVE`, `SUSPENDED`, `COMPLETED`, `WITHDRAWN`, `REMOVED` | Status |
| `joinedAt` | Date | Nullable | Acceptance timestamp |
| `completedAt` | Date | Nullable | Graduation/completion timestamp |
| `invitedBy` | ObjectId | Ref: `User` | Administrator who issued invitation |

**Indexes:**
- `{ userId: 1, institutionId: 1 }` (Compound Unique)
- `{ institutionId: 1, status: 1 }` (Query optimization)

---

### D. `refreshsessions` Collection
Manages token rotation and session invalidation.

| Field | Type | Attributes | Description |
|---|---|---|---|
| `_id` | ObjectId | Primary Key | Session identifier |
| `userId` | ObjectId | Required, Ref: `User` | User identifier |
| `tokenHash` | String | Required, Unique | SHA-256 hash of refresh token |
| `family` | String | Required | UUID grouping rotation lineage |
| `replacedByTokenHash`| String | Nullable | Forward pointer for reuse detection |
| `isRevoked` | Boolean | Default: `false` | Revocation status |
| `revokedAt` | Date | Nullable | Revocation timestamp |
| `expiresAt` | Date | Required, TTL Index | Auto-purged after expiration |
| `userAgent` | String | Optional | Browser user agent |
| `ipAddress` | String | Optional | Client IP address |

**Indexes:**
- `{ tokenHash: 1 }` (Unique)
- `{ family: 1 }`
- `{ expiresAt: 1 }` (TTL index with `expireAfterSeconds: 0`)
