# 04. Database & UI Data Mapping Audit

**Repository:** `SpaceOne` (branch `develop`)  
**Audit Scope:** All Mongoose schemas (`server/src/models/` and `server/src/modules/*/models/`), backend routes/controllers/services DTO shaping, `client/src/services/api.js`, and all React pages/components in `client/src/`.  
**Audit Mode:** Static source inspection (read-only audit; `.env` secrets not inspected).

---

## 1. Executive Summary & Structural Counts

| Metric | Count | Notes |
| --- | ---: | --- |
| **Unique Mongoose Models (`mongoose.model(...)`)** | **34** | 6 Identity, 2 RBAC/Admin, 1 Notifications, 7 Tenant/Document Verification (`mydv`), 5 Coding, 13 Learning/Assessments |
| **Compatibility Re-export Files** | **6** | `server/src/models/{User,userModel,Institution,InstitutionMembership,RefreshSession,VerificationToken}.js` |
| **Model Index Aggregators** | **3** | `server/src/models/index.js`, `server/src/modules/coding/models/index.js`, `server/src/modules/learning/models/index.js` |
| **Unique Express Route Handlers Mapped** | **192** | 191 handlers across 21 route files + 1 `GET /api/health` in `server/src/app.js` (each top-level group mounted twice: `/api/v1/*` and `/api/*`; plus 5 nested mounts in `tenantRoutes.js`) |
| **Frontend API Client Methods (`client/src/services/api.js`)** | **136** | Grouped into `authAPI` (15), `adminAPI` (58), `userAPI` (3), `codingPlatformAPI` (5), `notificationAPI` (4), `learningAPI` (33), `codingAPI` (18) |
| **Frontend Page JSX Files Audited** | **38** | Routed user/learning/coding/admin views + 1 unrouted legacy page (`AdminDashboardPage.jsx`); 3 grouped admin files (`AdminModulesPages`, `AdminSecurityPages`, `AdminConfigPages`) export 8 sub-pages |
| **Confirmed Broken / Mismatched / Incomplete Bindings** | **16** | Critical bugs (`ExamPlayerPage`, `CodingProgressPage`, `adminInstitutionService`, `adminModuleService`, `adminDashboardService`), privacy risk, missing UIs, `X-Institution-Id` gap & unenforced flags (see Section 7) |

### Architectural Observations
1. **Dual API Prefix Mounting (`server/src/app.js`)**: Every top-level router is mounted under both `/api/v1/*` and `/api/*`. On the frontend (`client/src/services/api.js`), `authAPI` and `userAPI` call `/api/auth/*` and `/api/users/*`, whereas `codingPlatformAPI`, `notificationAPI`, `learningAPI`, `codingAPI`, and `adminAPI` call `/api/v1/*`.
2. **Dual Institution/Tenant Domain Split**:
   - **Modern Identity/RBAC domain**: `Institution` + `InstitutionMembership` (used by Auth, Learning, Coding, and most Admin routes).
   - **Legacy/MDV Verification domain**: `Tenant` + `UserTenant` + `TenantDocument` + `DocumentType` + `DocumentVerificationHistory` + `CustomField` + `CustomFieldValue` (`server/src/models/*Model.js`).
   - `adminInstitutionService.js` bridges `Institution` and `Tenant` by matching `slug` when querying `TenantDocument` records (`AdminInstitutionDetailPage`, `AdminDocumentsPage`).
3. **Strict Model Registry Caveat**: `server/src/models/index.js` exports Identity, RBAC, Notifications, Tenant/MDV, and `...require('../modules/learning/models')`, but **does not** re-export the 5 Coding models (`server/src/modules/coding/models/index.js`).

---

## 2. Complete Mongoose Schema Inventory

### 2.1 Compatibility Re-Exports & Index Aggregators

| File | Role | Target / Exports |
| --- | --- | --- |
| `server/src/models/User.js` | Compatibility re-export | `server/src/modules/identity/models/User.js` |
| `server/src/models/userModel.js` | Compatibility re-export | `server/src/modules/identity/models/User.js` |
| `server/src/models/Institution.js` | Compatibility re-export | `server/src/modules/identity/models/Institution.js` |
| `server/src/models/InstitutionMembership.js` | Compatibility re-export | `server/src/modules/identity/models/InstitutionMembership.js` |
| `server/src/models/RefreshSession.js` | Compatibility re-export | `server/src/modules/identity/models/RefreshSession.js` |
| `server/src/models/VerificationToken.js` | Compatibility re-export | `server/src/modules/identity/models/VerificationToken.js` |
| `server/src/models/index.js` | Barrel aggregator | Identity (6), RBAC (2), Notification (1), Tenant/MDV (7), Learning (13) |
| `server/src/modules/learning/models/index.js` | Module barrel | 13 Learning/Assessment models |
| `server/src/modules/coding/models/index.js` | Module barrel | 5 Coding models |

---

### 2.2 Unique Mongoose Model Schemas (All 34 Models)

#### Module A: Identity (`server/src/modules/identity/models/`) — 6 Models

##### 1. `User` (`User.js` | Collection: `users`)
*Schema options:* `timestamps: true`, `toJSON: { virtuals: true }` (`id` virtual).

| Field Name | Type | Required | Enum / Validation | Default | Indexed | Sensitive Flag |
| --- | --- | --- | --- | --- | --- | --- |
| `name` | String | Yes | `trim: true`, `maxlength: 100` | — | No | Public/Profile |
| `email` | String | Yes | `lowercase: true`, `trim: true`, regex `/^\S+@\S+\.\S+$/` | — | **Unique** | PII (Scoped) |
| `passwordHash` | String | No | `select: false` | `null` | No | **HIGH SECRET** (Never expose) |
| `authProviders` | Array\<Subdoc\> | No | Subfields: `provider` (`'local' \| 'google' \| 'github'`, required), `providerUserId` (String, default `null`), `email` (String, lowercase, trim, default `null`), `emailVerified` (Boolean, default `false`), `linkedAt` (Date, default `Date.now`) | `[]` | Compound index `{ 'authProviders.provider': 1, 'authProviders.providerUserId': 1 }` (sparse) | Internal (`providerUserId` omitted in `toSafeJSON`) |
| `platformRole` | String | No | `['USER', 'PLATFORM_SUPER_ADMIN', 'PLATFORM_ADMIN', 'PLATFORM_SUPPORT']` (plus legacy/setter/enum handling) | `'USER'` | **Yes** | RBAC Control |
| `status` | String | No | `['ACTIVE', 'SUSPENDED', 'PENDING_VERIFICATION']` | `'ACTIVE'` | **Yes** | Account Control |
| `emailVerified` | Boolean | No | — | `false` | No | Auth Gate |
| `emailVerifiedAt` | Date | No | — | `null` | No | Audit/Auth |
| `avatarUrl` | String | No | `trim: true` | `''` | No | Profile |
| `headline` | String | No | `trim: true`, `maxlength: 160` | `''` | No | Profile |
| `bio` | String | No | `maxlength: 1000` | `''` | No | Profile |
| `skills` | Array\<String\> | No | `trim: true` | `[]` | No | Profile |
| `socialLinks.github` | String | No | `trim: true` | `''` | No | Profile |
| `socialLinks.linkedin` | String | No | `trim: true` | `''` | No | Profile |
| `socialLinks.website` | String | No | `trim: true` | `''` | No | Profile |
| `lastLoginAt` | Date | No | — | `null` | No | Security/Audit |
| `lastActiveAt` | Date | No | — | `null` | No | Analytics/Audit |
| `tokenVersion` | Number | No | `min: 0` | `0` | No | **SECURITY INTERNAL** (Never expose) |
| `createdAt` / `updatedAt` | Date | Auto | `timestamps: true` | Auto | No | Metadata |

*Methods/Projection:* `toSafeJSON()` strips `passwordHash`, `__v`, `tokenVersion`, and `providerUserId` inside `authProviders`.

##### 2. `Institution` (`Institution.js` | Collection: `institutions`)
*Schema options:* `timestamps: true`.

| Field Name | Type | Required | Enum / Validation | Default | Indexed | Sensitive Flag |
| --- | --- | --- | --- | --- | --- | --- |
| `name` | String | Yes | `trim: true`, `maxlength: 150` | — | No | Public/Tenant |
| `slug` | String | Yes | `lowercase: true`, `trim: true`, regex `/^[a-z0-9-]+$/` | — | **Unique** | Public/Tenant |
| `institutionType` | String | No | `['UNIVERSITY', 'COLLEGE', 'COMPANY', 'BOOTCAMP', 'SCHOOL']` | `'UNIVERSITY'` | No | Public/Tenant |
| `description` | String | No | `maxlength: 2000` | `''` | No | Public/Tenant |
| `logoUrl` | String | No | — | `''` | No | Public/Tenant |
| `website` | String | No | — | `''` | No | Public/Tenant |
| `domains` | Array\<String\> | No | `lowercase: true`, `trim: true` | `[]` | No | Tenant Config |
| `status` | String | No | `['ACTIVE', 'SUSPENDED', 'PENDING']` | `'ACTIVE'` | **Yes** | Lifecycle Control |
| `metadata.contactEmail` | String | No | — | `''` | No | Admin/Contact |
| `metadata.location` | String | No | — | `''` | No | Metadata |
| `createdBy` | ObjectId (`User`) | No | Ref `'User'` | `null` | No | Audit |
| `createdAt` / `updatedAt` | Date | Auto | `timestamps: true` | Auto | No | Metadata |

##### 3. `InstitutionMembership` (`InstitutionMembership.js` | Collection: `institutionmemberships`)
*Schema options:* `timestamps: true`. Compound indexes: `{ userId: 1, institutionId: 1 }` (**unique**), `{ institutionId: 1, status: 1 }`.

| Field Name | Type | Required | Enum / Validation | Default | Indexed | Sensitive Flag |
| --- | --- | --- | --- | --- | --- | --- |
| `userId` | ObjectId (`User`) | Yes | Ref `'User'` | — | **Yes** (Compound Unique) | Internal/RBAC |
| `institutionId` | ObjectId (`Institution`) | Yes | Ref `'Institution'` | — | **Yes** (Compound Unique) | Internal/RBAC |
| `role` | String | No | `['INSTITUTION_ADMIN', 'INSTITUTION_MODERATOR', 'INSTITUTION_TEACHER', 'STUDENT', 'ALUMNI', 'EMPLOYEE']` | `'STUDENT'` | No | RBAC Control |
| `status` | String | No | `['INVITED', 'ACTIVE', 'SUSPENDED', 'COMPLETED', 'WITHDRAWN', 'REMOVED']` | `'ACTIVE'` | **Yes** | Lifecycle Control |
| `batch` | String | No | `trim: true`, `maxlength: 100` | `''` | No | Cohort/Targeting |
| `rollNumber` | String | No | `trim: true`, `maxlength: 60` | `''` | No | PII/Academic |
| `department` | String | No | `trim: true`, `maxlength: 120` | `''` | No | Academic |
| `invitedBy` | ObjectId (`User`) | No | Ref `'User'` | `null` | No | Audit |
| `joinedAt` | Date | No | — | `null` | No | Lifecycle |
| `completedAt` | Date | No | — | `null` | No | Lifecycle |
| `createdAt` / `updatedAt` | Date | Auto | `timestamps: true` | Auto | No | Metadata |

##### 4. `RefreshSession` (`RefreshSession.js` | Collection: `refreshsessions`)
*Schema options:* `timestamps: true`. Indexes: `{ expiresAt: 1 }` (`expireAfterSeconds: 0` TTL), `{ userId: 1, revokedAt: 1 }`.

| Field Name | Type | Required | Enum / Validation | Default | Indexed | Sensitive Flag |
| --- | --- | --- | --- | --- | --- | --- |
| `userId` | ObjectId (`User`) | Yes | Ref `'User'` | — | **Yes** | Internal |
| `tokenHash` | String | Yes | — | — | **Unique** | **HIGH SECRET** (Never expose) |
| `family` | String | Yes | Token rotation family ID | — | **Yes** | **SECURITY INTERNAL** (Never expose) |
| `userAgent` | String | No | — | `''` | No | Security/Admin View |
| `ipAddress` | String | No | — | `''` | No | Security/Admin View |
| `expiresAt` | Date | Yes | — | — | **Yes (TTL)** | Session Lifecycle |
| `revokedAt` | Date | No | — | `null` | **Yes** | Session Lifecycle |
| `replacedByTokenHash` | String | No | — | `null` | No | **HIGH SECRET** (Never expose) |
| `createdAt` / `updatedAt` | Date | Auto | `timestamps: true` | Auto | No | Metadata |

##### 5. `VerificationToken` (`VerificationToken.js` | Collection: `verificationtokens`)
*Schema options:* `timestamps: true`. Indexes: `{ expiresAt: 1 }` (`expireAfterSeconds: 0` TTL), `{ userId: 1, type: 1 }`, `{ email: 1, type: 1 }`.

| Field Name | Type | Required | Enum / Validation | Default | Indexed | Sensitive Flag |
| --- | --- | --- | --- | --- | --- | --- |
| `userId` | ObjectId (`User`) | No | Ref `'User'` | `null` | **Yes** | Internal |
| `email` | String | No | `lowercase: true`, `trim: true` | `null` | **Yes** | PII (Internal) |
| `type` | String | Yes | `['EMAIL_VERIFY', 'PASSWORD_RESET', 'EMAIL_OTP']` | — | **Yes** | Internal |
| `tokenHash` | String | Yes | — | — | **Unique** | **HIGH SECRET** (Never expose) |
| `attempts` | Number | No | — | `0` | No | **SECURITY INTERNAL** (Never expose) |
| `expiresAt` | Date | Yes | — | — | **Yes (TTL)** | Lifecycle |
| `usedAt` | Date | No | — | `null` | No | Lifecycle |
| `createdAt` / `updatedAt` | Date | Auto | `timestamps: true` | Auto | No | Metadata |

##### 6. `ExternalCodingPlatform` (`ExternalCodingPlatform.js` | Collection: `externalcodingplatforms`)
*Schema options:* `timestamps: true`. Compound indexes: `{ userId: 1, createdAt: -1 }`, `{ userId: 1, visibility: 1 }`.

| Field Name | Type | Required | Enum / Validation | Default | Indexed | Sensitive Flag |
| --- | --- | --- | --- | --- | --- | --- |
| `userId` | ObjectId (`User`) | Yes | Ref `'User'` | — | **Yes** | Owner/Profile |
| `platform` | String | Yes | `['leetcode', 'codeforces', 'codechef', 'hackerrank', 'geeksforgeeks', 'atcoder', 'github', 'other']`, `lowercase: true`, `trim: true` | — | No | Public/Scoped Profile |
| `customPlatformName` | String | No | `trim: true`, `maxlength: 60` | `''` | No | Public/Scoped Profile |
| `username` | String | Yes | `trim: true`, `maxlength: 120` | — | No | Public/Scoped Profile |
| `profileUrl` | String | Yes | `trim: true`, `maxlength: 500` | — | No | Public/Scoped Profile |
| `displayName` | String | No | `trim: true`, `maxlength: 100` | `''` | No | Public/Scoped Profile |
| `visibility` | String | No | `['public', 'institution', 'private']` | `'public'` | **Yes** | Privacy Control |
| `isVerified` | Boolean | No | — | `false` | No | Trust Indicator |
| `createdAt` / `updatedAt` | Date | Auto | `timestamps: true` | Auto | No | Metadata |

---

#### Module B: RBAC & Admin (`server/src/modules/rbac/models/`) — 2 Models

##### 7. `AuditLog` (`AuditLog.js` | Collection: `auditlogs`)
*Schema options:* `timestamps: true`. Compound indexes: `{ institutionId: 1, createdAt: -1 }`, `{ actorId: 1, createdAt: -1 }`, `{ action: 1, createdAt: -1 }`.

| Field Name | Type | Required | Enum / Validation | Default | Indexed | Sensitive Flag |
| --- | --- | --- | --- | --- | --- | --- |
| `actorId` | ObjectId (`User`) | No | Ref `'User'` | `null` | **Yes** | Admin/Audit |
| `targetUserId` | ObjectId (`User`) | No | Ref `'User'` | `null` | **Yes** | Admin/Audit |
| `institutionId` | ObjectId (`Institution`) | No | Ref `'Institution'` | `null` | **Yes** | Tenant Scope |
| `action` | String | Yes | `trim: true` | — | **Yes** | Admin/Audit |
| `status` | String | No | `['SUCCESS', 'DENIED', 'ERROR']` | `'SUCCESS'` | **Yes** | Security/Audit |
| `resourceType` | String | No | `trim: true` | `''` | No | Audit |
| `resourceId` | String | No | `trim: true` | `''` | No | Audit |
| `ipAddress` | String | No | — | `''` | No | **Admin-only PII** |
| `userAgent` | String | No | — | `''` | No | Admin-only Telemetry |
| `metadata` | Mixed | No | — | `{}` | No | Audit Context |
| `createdAt` / `updatedAt` | Date | Auto | `timestamps: true` | Auto | **Yes** | Audit Timestamp |

##### 8. `PlatformSetting` (`PlatformSetting.js` | Collection: `platformsettings`)
*Schema options:* `timestamps: true`. Singleton document keyed by `key: 'default'`.

| Field Name | Type | Required | Enum / Validation | Default | Indexed | Sensitive Flag |
| --- | --- | --- | --- | --- | --- | --- |
| `key` | String | Yes | — | `'default'` | **Unique** | Config Key |
| `platformName` | String | No | `trim: true`, `maxlength: 120` | `'SpaceOne'` | No | Public/Admin Config |
| `maintenanceMode` | Boolean | No | — | `false` | No | Platform Control |
| `registrationEnabled` | Boolean | No | — | `true` | No | Platform Control |
| `emailVerificationRequired` | Boolean | No | — | `true` | No | Platform Control |
| `featureFlags.coursesEnabled` | Boolean | No | — | `true` | No | Feature Flag |
| `featureFlags.assessmentsEnabled` | Boolean | No | — | `true` | No | Feature Flag |
| `featureFlags.codingEnabled` | Boolean | No | — | `true` | No | Feature Flag |
| `featureFlags.communityEnabled` | Boolean | No | — | `true` | No | Feature Flag |
| `featureFlags.hackathonsEnabled` | Boolean | No | — | `true` | No | Feature Flag |
| `defaultAccountPolicies.allowOAuthRegistration` | Boolean | No | — | `true` | No | Auth Policy |
| `defaultAccountPolicies.maxActiveSessionsPerUser` | Number | No | `min: 1`, `max: 50` | `10` | No | Security Policy |
| `defaultAccountPolicies.sessionLifetimeDays` | Number | No | `min: 1`, `max: 90` | `7` | No | Security Policy |
| `notificationSettings.securityAlertsEnabled` | Boolean | No | — | `true` | No | Admin Notification |
| `notificationSettings.adminDigestEnabled` | Boolean | No | — | `true` | No | Admin Notification |
| `notificationSettings.supportEmail` | String | No | `trim: true`, `lowercase: true` | `'support@spaceone.local'` | No | Config Contact |
| `updatedBy` | ObjectId (`User`) | No | Ref `'User'` | `null` | No | Audit |
| `createdAt` / `updatedAt` | Date | Auto | `timestamps: true` | Auto | No | Metadata |

---

#### Module C: Notifications (`server/src/modules/notifications/models/`) — 1 Model

##### 9. `Notification` (`Notification.js` | Collection: `notifications`)
*Schema options:* `timestamps: true`. Compound indexes: `{ recipientId: 1, readAt: 1, createdAt: -1 }`, `{ recipientId: 1, createdAt: -1 }`, `{ recipientId: 1, dedupeKey: 1 }` (**unique** where `dedupeKey` is a non-null string via `partialFilterExpression`).

| Field Name | Type | Required | Enum / Validation | Default | Indexed | Sensitive Flag |
| --- | --- | --- | --- | --- | --- | --- |
| `recipientId` | ObjectId (`User`) | Yes | Ref `'User'` | — | **Yes** | Owner-only |
| `senderId` | ObjectId (`User`) | No | Ref `'User'` | `null` | No | User Context |
| `institutionId` | ObjectId (`Institution`) | No | Ref `'Institution'` | `null` | **Yes** | Tenant Scope |
| `type` | String | Yes | `['ASSIGNMENT_CREATED', 'ASSIGNMENT_UPDATED', 'ASSIGNMENT_DEADLINE_CHANGED', 'ASSIGNMENT_CANCELLED', 'ASSIGNMENT_GRADED', 'COURSE_ANNOUNCEMENT', 'SYSTEM']` | — | No | Event Type |
| `title` | String | Yes | `trim: true`, `maxlength: 200` | — | No | UI Display |
| `message` | String | Yes | `trim: true`, `maxlength: 1000` | — | No | UI Display |
| `resourceType` | String | No | `['assignment', 'course', 'exam', 'submission', 'institution', 'system']` | `'assignment'` | No | Routing Metadata |
| `resourceId` | ObjectId | No | — | `null` | No | Routing Metadata |
| `actionUrl` | String | No | `trim: true`, `maxlength: 500` | `''` | No | Navigation Link |
| `dedupeKey` | String | No | `trim: true`, `maxlength: 180` | `null` | **Partial Unique** (`{ recipientId, dedupeKey }`) | **INTERNAL** (Idempotency) |
| `metadata` | Mixed | No | — | `{}` | No | UI Context |
| `readAt` | Date | No | — | `null` | **Yes** | Read State |
| `createdAt` / `updatedAt` | Date | Auto | `timestamps: true` | Auto | **Yes** | Metadata |

---

#### Module D: Tenant & Document Verification (`server/src/models/*Model.js`) — 7 Models

##### 10. `Tenant` (`tenantModel.js` | Collection: `tenants`)
*Schema options:* `timestamps: true`. Indexes: `{ slug: 1 }` (unique), `{ status: 1 }`, `{ verificationStatus: 1 }`, `{ type: 1 }`.

| Field Name | Type | Required | Enum / Validation | Default | Indexed | Sensitive Flag |
| --- | --- | --- | --- | --- | --- | --- |
| `name` | String | Yes | `trim: true`, `minlength: 2`, `maxlength: 120` | — | No | Public/Admin |
| `slug` | String | Yes | `trim: true`, `lowercase: true`, regex `/^[a-z0-9-]+$/`, `minlength: 2`, `maxlength: 80` | — | **Unique** | Public/Admin |
| `type` | String | Yes | `['school', 'college', 'university', 'company', 'institute']`, `lowercase: true`, `trim: true` | — | **Yes** | Public/Admin |
| `description` | String | No | `trim: true`, `maxlength: 1000` | `''` | No | Public/Admin |
| `contactEmail` | String | No | `trim: true`, `lowercase: true`, regex `/^[^\s@]+@[^\s@]+\.[^\s@]+$/` | `undefined` | No | Contact PII |
| `contactPhone` | String | No | `trim: true`, `maxlength: 30` | `''` | No | Contact PII |
| `website` | String | No | `trim: true`, `maxlength: 2048` | `''` | No | Public |
| `address.line1`, `line2`, `city`, `state`, `country`, `postalCode` | String | No | `trim: true`, max lengths (`200`, `200`, `100`, `100`, `100`, `30`) | `''` | No | Location Metadata |
| `status` | String | No | `['pending', 'active', 'suspended', 'archived']` | `'pending'` | **Yes** | Lifecycle |
| `verificationStatus` | String | No | `['unverified', 'pending_review', 'verified', 'rejected']` | `'unverified'` | **Yes** | Verification |
| `rejectionReason` | String | No | `trim: true`, `maxlength: 1000` | `''` | No | Admin Review Note |
| `verifiedAt` | Date | No | — | `null` | No | Audit |
| `verifiedBy` | ObjectId (`User`) | No | Ref `'User'` | `null` | No | Audit |
| `createdAt` / `updatedAt` | Date | Auto | `timestamps: true` | Auto | No | Metadata |

##### 11. `UserTenant` (`userTenantModel.js` | Collection: `usertenants`)
*Schema options:* `timestamps: true`. Indexes: `{ userId: 1, tenantId: 1 }` (**unique**), `{ tenantId: 1, role: 1 }`, `{ tenantId: 1, membershipStatus: 1 }`.

| Field Name | Type | Required | Enum / Validation | Default | Indexed | Sensitive Flag |
| --- | --- | --- | --- | --- | --- | --- |
| `userId` | ObjectId (`User`) | Yes | Ref `'User'` | — | **Yes** (Compound Unique) | Internal |
| `tenantId` | ObjectId (`Tenant`) | Yes | Ref `'Tenant'` | — | **Yes** (Compound Unique) | Internal |
| `role` | String | Yes | `['student', 'teacher', 'employee', 'tenant_admin', 'alumni']` | `'student'` | **Yes** | RBAC |
| `membershipStatus` | String | No | `['pending', 'active', 'inactive', 'graduated', 'alumni', 'removed']` | `'pending'` | **Yes** | Lifecycle |
| `memberCode` | String | No | `trim: true`, `maxlength: 60` | `''` | No | Academic/HR ID |
| `joinedAt` | Date | No | — | `null` | No | Lifecycle |
| `leftAt` | Date | No | — | `null` | No | Lifecycle |
| `createdAt` / `updatedAt` | Date | Auto | `timestamps: true` | Auto | No | Metadata |

##### 12. `DocumentType` (`documentTypeModel.js` | Collection: `documenttypes`)
*Schema options:* `timestamps: true`. Indexes: `{ code: 1 }` (**unique**), `{ isActive: 1 }`, `{ applicableTenantTypes: 1 }`.

| Field Name | Type | Required | Enum / Validation | Default | Indexed | Sensitive Flag |
| --- | --- | --- | --- | --- | --- | --- |
| `name` | String | Yes | `trim: true`, `minlength: 2`, `maxlength: 100` | — | No | Public/Admin |
| `code` | String | Yes | `trim: true`, `uppercase: true`, regex `/^[A-Z0-9_]+$/`, `minlength: 2`, `maxlength: 50` | — | **Unique** | Config Key |
| `description` | String | No | `trim: true`, `maxlength: 500` | `''` | No | Config |
| `applicableTenantTypes` | Array\<String\> | Yes | Non-empty array; each in `['school', 'college', 'university', 'company', 'institute']` | — | **Yes** | Config |
| `isRequiredForVerification` | Boolean | No | — | `false` | No | Verification Rule |
| `allowedMimeTypes` | Array\<String\> | Yes | Non-empty array | `['application/pdf', 'image/jpeg', 'image/png']` | No | Validation |
| `maxFileSizeMB` | Number | No | `min: 1`, `max: 50` | `5` | No | Validation |
| `isActive` | Boolean | No | — | `true` | **Yes** | Config |
| `createdAt` / `updatedAt` | Date | Auto | `timestamps: true` | Auto | No | Metadata |

##### 13. `TenantDocument` (`tenantDocumentModel.js` | Collection: `tenantdocuments`)
*Schema options:* `timestamps: true`. Compound indexes: `{ tenantId: 1, documentTypeId: 1 }` (**unique**), `{ tenantId: 1, verificationStatus: 1 }`.

| Field Name | Type | Required | Enum / Validation | Default | Indexed | Sensitive Flag |
| --- | --- | --- | --- | --- | --- | --- |
| `tenantId` | ObjectId (`Tenant`) | Yes | Ref `'Tenant'` | — | **Yes** (Compound Unique) | Tenant Scope |
| `documentTypeId` | ObjectId (`DocumentType`) | Yes | Ref `'DocumentType'` | — | **Yes** (Compound Unique) | Config Ref |
| `fileReference` | String | Yes | `trim: true`, `maxlength: 2048` | — | No | **Document Link** (Admin/Uploader) |
| `verificationStatus` | String | No | `['pending', 'verified', 'rejected']` | `'pending'` | **Yes** | Verification |
| `rejectionReason` | String | No | `trim: true`, `maxlength: 1000` | `''` | No | Admin Note |
| `uploadedBy` | ObjectId (`User`) | Yes | Ref `'User'` | — | No | Audit |
| `verifiedBy` | ObjectId (`User`) | No | Ref `'User'` | `null` | No | Audit |
| `verifiedAt` | Date | No | — | `null` | No | Audit |
| `submissionVersion` | Number | No | `min: 1` | `1` | No | Version Counter |
| `createdAt` / `updatedAt` | Date | Auto | `timestamps: true` | Auto | No | Metadata |

##### 14. `DocumentVerificationHistory` (`documentVerificationHistoryModel.js` | Collection: `documentverificationhistories`)
*Schema options:* `timestamps: true` + pre-hook preventing `updateOne`/`findOneAndUpdate`/`updateMany` (immutable append-only audit log). Compound indexes: `{ tenantDocumentId: 1, reviewedAt: -1 }`, `{ tenantDocumentId: 1, submissionVersion: 1 }`.

| Field Name | Type | Required | Enum / Validation | Default | Indexed | Sensitive Flag |
| --- | --- | --- | --- | --- | --- | --- |
| `tenantDocumentId` | ObjectId (`TenantDocument`) | Yes | Ref `'TenantDocument'` | — | **Yes** | Audit Ref |
| `submissionVersion` | Number | Yes | `min: 1` | — | **Yes** | Audit |
| `fileReference` | String | Yes | `trim: true`, `maxlength: 2048` | — | No | Document Link |
| `reviewerId` | ObjectId (`User`) | Yes | Ref `'User'` | — | No | Audit |
| `decision` | String | Yes | `['verified', 'rejected']` | — | No | Audit |
| `reason` | String | No | `trim: true`, `maxlength: 1000` | `''` | No | Audit Note |
| `reviewedAt` | Date | Yes | — | `Date.now` | **Yes** | Audit |
| `createdAt` / `updatedAt` | Date | Auto | `timestamps: true` | Auto | No | Metadata |

##### 15. `CustomField` (`customFieldModel.js` | Collection: `customfields`)
*Schema options:* `timestamps: true`. Indexes: `{ ownerScope: 1, scope: 1, key: 1 }` (**unique** partial where `ownerScope: 'global'`), `{ tenantId: 1, scope: 1, key: 1 }` (**unique** partial where `ownerScope: 'tenant'`), `{ tenantId: 1, scope: 1, isActive: 1 }`.

| Field Name | Type | Required | Enum / Validation | Default | Indexed | Sensitive Flag |
| --- | --- | --- | --- | --- | --- | --- |
| `name` | String | Yes | `trim: true`, `minlength: 2`, `maxlength: 100` | — | No | Config |
| `key` | String | Yes | `trim: true`, `lowercase: true`, regex `/^[a-z0-9_]+$/`, `minlength: 2`, `maxlength: 60` | — | **Partial Unique** | Config Key |
| `scope` | String | Yes | `['tenant_profile', 'user_profile', 'membership_profile']` | — | **Yes** | Config |
| `ownerScope` | String | Yes | `['global', 'tenant']` | `'tenant'` | **Yes** | Config |
| `tenantId` | ObjectId (`Tenant`) | Conditional | Required if `ownerScope === 'tenant'`; must be `null` if `'global'` | `null` | **Yes** | Tenant Scope |
| `fieldType` | String | Yes | `['text', 'textarea', 'number', 'date', 'boolean', 'select', 'multiselect', 'url', 'email']` | — | No | Validation |
| `isRequired` | Boolean | No | — | `false` | No | Validation |
| `isActive` | Boolean | No | — | `true` | **Yes** | Config |
| `appliesToRoles` | Array\<String\> | No | Each in `['student', 'teacher', 'employee', 'tenant_admin', 'alumni']` | `[]` | No | RBAC Rule |
| `options` | Array\<String\> | Conditional | Required if `fieldType` in `['select', 'multiselect']` | `[]` | No | Config |
| `validation.minLength` / `maxLength` / `min` / `max` / `pattern` | Mixed | No | Optional constraints (`Number` / `String`) | `null` | No | Validation |
| `description` | String | No | `trim: true`, `maxlength: 500` | `''` | No | Config |
| `createdBy` | ObjectId (`User`) | No | Ref `'User'` | `null` | No | Audit |
| `createdAt` / `updatedAt` | Date | Auto | `timestamps: true` | Auto | No | Metadata |

##### 16. `CustomFieldValue` (`customFieldValueModel.js` | Collection: `customfieldvalues`)
*Schema options:* `timestamps: true`. Compound indexes: `{ customFieldId: 1, targetType: 1, targetId: 1 }` (**unique**), `{ targetType: 1, targetId: 1 }`.

| Field Name | Type | Required | Enum / Validation | Default | Indexed | Sensitive Flag |
| --- | --- | --- | --- | --- | --- | --- |
| `customFieldId` | ObjectId (`CustomField`) | Yes | Ref `'CustomField'` | — | **Yes** (Compound Unique) | Metadata |
| `targetType` | String | Yes | `['tenant', 'user', 'membership']` | — | **Yes** | Metadata |
| `targetId` | ObjectId | Yes | Target doc ObjectId | — | **Yes** | Metadata |
| `value` | Mixed | Yes | Not `undefined` | — | No | Target Data (PII depends on field) |
| `createdAt` / `updatedAt` | Date | Auto | `timestamps: true` | Auto | No | Metadata |

---

#### Module E: Coding & Code Execution (`server/src/modules/coding/models/`) — 5 Models

##### 17. `CodingProblem` (`Problem.js` | Collection: `codingproblems`)
*Schema options:* `timestamps: true`. Indexes: `{ slug: 1 }` (**unique**), `{ scope: 1, status: 1, difficulty: 1 }`, `{ institutionId: 1, status: 1 }`, `{ createdBy: 1 }`, `{ tags: 1 }`.

| Field Name | Type | Required | Enum / Validation | Default | Indexed | Sensitive Flag |
| --- | --- | --- | --- | --- | --- | --- |
| `title` | String | Yes | `trim: true`, `maxlength: 180` | — | No | Public/Scoped |
| `slug` | String | Yes | `lowercase: true`, `trim: true` | — | **Unique** | Public/Scoped |
| `description` | String | Yes | `maxlength: 40000` | — | No | Public/Scoped |
| `difficulty` | String | No | `['EASY', 'MEDIUM', 'HARD']` | `'MEDIUM'` | **Yes** | Public/Scoped |
| `tags` | Array\<String\> | No | `trim: true`, `lowercase: true` | `[]` | **Yes** | Public/Scoped |
| `constraints` | String | No | `maxlength: 8000` | `''` | No | Public/Scoped |
| `inputFormat` | String | No | `maxlength: 4000` | `''` | No | Public/Scoped |
| `outputFormat` | String | No | `maxlength: 4000` | `''` | No | Public/Scoped |
| `sampleCases` | Array\<Subdoc\> | No | Subfields: `input` (`maxlength: 10000`, def `''`), `expectedOutput` (required, `maxlength: 10000`), `explanation` (`maxlength: 2000`, def `''`) | `[]` | No | Public/Scoped |
| `testCases` | Array\<Subdoc\> | No | `select: false`! Subfields: `input` (def `''`), `expectedOutput` (required), `weight` (Number, min `1`, def `1`), `isHidden` (Boolean, def `true`) | `[]` | No | **HIGH SECRET** (Hidden test I/O; never expose to learners) |
| `supportedLanguages` | Array\<String\> | No | Non-empty; each in `['python', 'javascript', 'cpp', 'java', 'c']` | `['python', 'javascript', 'cpp', 'java']` | No | Public/Config |
| `starterCode` | Map\<String\> | No | Keyed by language | `{}` | No | Public/Editor |
| `referenceSolutions` | Map\<String\> | No | `select: false`! Keyed by language | `{}` | No | **HIGH SECRET** (Author-only solution code) |
| `timeLimitSeconds` | Number | No | `min: 0.5`, `max: 15` | `2` | No | Runner Config |
| `memoryLimitMb` | Number | No | `min: 32`, `max: 512` | `256` | No | Runner Config |
| `scope` | String | No | `['global', 'institution']` | `'global'` | **Yes** | Tenancy |
| `institutionId` | ObjectId (`Institution`) | No | Ref `'Institution'` | `null` | **Yes** | Tenancy |
| `createdBy` | ObjectId (`User`) | Yes | Ref `'User'` | — | **Yes** | Author/RBAC |
| `status` | String | No | `['draft', 'published', 'archived']` | `'draft'` | **Yes** | Workflow |
| `sourceAttribution` | String | No | `maxlength: 300` | `''` | No | Author Metadata |
| `stats.totalSubmissions` | Number | No | — | `0` | No | Analytics |
| `stats.acceptedSubmissions` | Number | No | — | `0` | No | Analytics |
| `createdAt` / `updatedAt` | Date | Auto | `timestamps: true` | Auto | No | Metadata |

##### 18. `CodingSubmission` (`Submission.js` | Collection: `codingsubmissions`)
*Schema options:* `timestamps: true`. Compound indexes: `{ userId: 1, problemId: 1, createdAt: -1 }`, `{ userId: 1, verdict: 1 }`, `{ problemId: 1, verdict: 1 }`, `{ institutionId: 1, createdAt: -1 }`.

| Field Name | Type | Required | Enum / Validation | Default | Indexed | Sensitive Flag |
| --- | --- | --- | --- | --- | --- | --- |
| `userId` | ObjectId (`User`) | Yes | Ref `'User'` | — | **Yes** | Owner/RBAC |
| `problemId` | ObjectId (`CodingProblem`) | Yes | Ref `'CodingProblem'` | — | **Yes** | Problem Ref |
| `institutionId` | ObjectId (`Institution`) | No | Ref `'Institution'` | `null` | **Yes** | Tenancy |
| `language` | String | Yes | `['python', 'javascript', 'cpp', 'java', 'c']` | — | No | Submission |
| `sourceCode` | String | Yes | `maxlength: 65536` | — | No | Owner/Instructor Only |
| `verdict` | String | No | `['PENDING', 'RUNNING', 'ACCEPTED', 'WRONG_ANSWER', 'TIME_LIMIT_EXCEEDED', 'MEMORY_LIMIT_EXCEEDED', 'RUNTIME_ERROR', 'COMPILE_ERROR', 'OUTPUT_LIMIT_EXCEEDED', 'EXECUTION_INCOMPLETE', 'EXECUTION_UNCERTAIN', 'INTERNAL_ERROR']` | `'PENDING'` | **Yes** | Judging Result |
| `passedCount` | Number | No | — | `0` | No | Result Metric |
| `totalCount` | Number | No | — | `0` | No | Result Metric |
| `score` | Number | No | — | `0` | No | Result Metric |
| `executionTimeMs` | Number | No | — | `null` | No | Telemetry |
| `memoryKb` | Number | No | — | `null` | No | Telemetry |
| `compileOutput` | String | No | `maxlength: 8000` | `''` | No | Judge Output |
| `errorMessage` | String | No | `maxlength: 8000` | `''` | No | Judge Output |
| `testResults` | Array\<Subdoc\> | No | Subfields: `caseNumber`, `isHidden`, `passed`, `verdict`, `timeMs`, `memoryKb`, `actualOutput` (`maxlength: 4000`), `expectedOutput` (`maxlength: 4000`), `error` (`maxlength: 2000`) | `[]` | No | Partial Sensitive (Hidden cases masked in DTO) |
| `billingEvidence` | Mixed (Nested Object) | No | Contains `reservationId`, `dispatchToken`, `provider`, `dispatchedCalls`, `settledCalls`, `outcome`, `dispatchedAt`, `settledAt` | `{}` | No | **INTERNAL INFRA** (Never expose to learners) |
| `createdAt` / `updatedAt` | Date | Auto | `timestamps: true` | Auto | **Yes** | Metadata |

##### 19. `ExecutionReservation` (`ExecutionReservation.js` | Collection: `executionreservations`)
*Schema options:* `timestamps: true`. Compound indexes: `{ userId: 1, createdAt: -1 }`, `{ provider: 1, settledAt: -1 }`.

| Field Name | Type | Required | Enum / Validation | Default | Indexed | Sensitive Flag |
| --- | --- | --- | --- | --- | --- | --- |
| `userId` | ObjectId (`User`) | Yes | Ref `'User'` | — | **Yes** | Admin/Quota |
| `problemId` | ObjectId (`CodingProblem`) | No | Ref `'CodingProblem'` | `null` | No | Admin/Quota |
| `provider` | String | No | `['judge0-rapidapi']` | `'judge0-rapidapi'` | **Yes** | Infra |
| `mode` | String | Yes | `['run', 'submit']` | — | No | Infra |
| `dispatchToken` | String | Yes | — | — | **Unique** | **INTERNAL INFRA** |
| `reservedCalls` | Number | Yes | `min: 1` | — | No | Quota Accounting |
| `dispatchedCalls` | Number | No | `min: 0` | `0` | No | Quota Accounting |
| `settledCalls` | Number | No | `min: 0` | `0` | No | Quota Accounting |
| `outcome` | String | Yes | `['COMPLETED', 'PARTIAL', 'ABORTED', 'UNCERTAIN', 'SWEPT_ORPHAN', 'SWEPT_STALE_DISPATCH']` | — | No | Infra Audit |
| `reason` | String | No | `maxlength: 500` | `''` | No | Infra Audit |
| `reservedAt` | Date | Yes | — | `Date.now` | No | Infra Audit |
| `dispatchedAt` | Date | No | — | `null` | No | Infra Audit |
| `settledAt` | Date | Yes | — | `Date.now` | **Yes** | Infra Audit |
| `createdAt` / `updatedAt` | Date | Auto | `timestamps: true` | Auto | **Yes** | Metadata |

##### 20. `ProviderUsage` (`ProviderUsage.js` | Collection: `providerusages`)
*Schema options:* `timestamps: true`. Indexes: `{ provider: 1, month: 1 }` (**unique**).

| Field Name | Type | Required | Enum / Validation | Default | Indexed | Sensitive Flag |
| --- | --- | --- | --- | --- | --- | --- |
| `provider` | String | Yes | `['judge0-rapidapi']` | `'judge0-rapidapi'` | **Yes** (Compound Unique) | Admin Infra |
| `month` | String | Yes | `YYYY-MM` | — | **Yes** (Compound Unique) | Admin Infra |
| `monthlyRuns` | Number | No | `min: 0` | `0` | No | Quota Metric |
| `monthlyReserved` | Number | No | `min: 0` | `0` | No | Quota Metric |
| `days` | Map\<Subdoc\> | No | Key: `YYYY-MM-DD`; values `{ dailyRuns: Number (def 0), dailyReserved: Number (def 0), updatedAt: Date }` | `{}` | No | Quota Metric |
| `activeReservations` | Map\<Subdoc\> | No | Live reservations keyed by `reservationId`: `{ userId, problemId, mode, reservedCalls, dispatchedCalls, status ('RESERVED' \| 'DISPATCHING' \| 'UNCERTAIN'), dispatchToken, reservedAt, dispatchedAt, expiresAt }` | `{}` | No | **INTERNAL INFRA** (Live tokens/locks) |
| `lastDispatchedAt` | Date | No | — | `null` | No | Telemetry |
| `lastSettledAt` | Date | No | — | `null` | No | Telemetry |
| `lastSweepAt` | Date | No | — | `null` | No | Telemetry |
| `createdAt` / `updatedAt` | Date | Auto | `timestamps: true` | Auto | No | Metadata |

##### 21. `QuotaDiscrepancy` (`QuotaDiscrepancy.js` | Collection: `quotadiscrepancies`)
*Schema options:* `timestamps: true`. Indexes: `{ resolved: 1, createdAt: -1 }`.

| Field Name | Type | Required | Enum / Validation | Default | Indexed | Sensitive Flag |
| --- | --- | --- | --- | --- | --- | --- |
| `provider` | String | No | `['judge0-rapidapi']` | `'judge0-rapidapi'` | No | Admin Infra |
| `reservationId` | String | Yes | — | — | **Yes** | Admin Infra |
| `dispatchToken` | String | No | — | `''` | No | **INTERNAL INFRA** |
| `userId` | ObjectId (`User`) | No | Ref `'User'` | `null` | No | Admin Infra |
| `type` | String | Yes | `['STALE_RESERVATION_SWEEP', 'DISPATCH_CONSUME_FAILURE', 'UNCERTAIN_PROVIDER_CALL', 'ROLLBACK_FAILURE', 'SETTLEMENT_MISMATCH']` | — | No | Admin Infra |
| `reservedCalls` | Number | No | — | `0` | No | Admin Infra |
| `dispatchedCalls` | Number | No | — | `0` | No | Admin Infra |
| `details` | String | No | `maxlength: 2000` | `''` | No | Admin Infra |
| `resolved` | Boolean | No | — | `false` | **Yes** | Admin Workflow |
| `resolvedBy` | ObjectId (`User`) | No | Ref `'User'` | `null` | No | Audit |
| `resolvedAt` | Date | No | — | `null` | No | Audit |
| `createdAt` / `updatedAt` | Date | Auto | `timestamps: true` | Auto | **Yes** | Metadata |

---

#### Module F: Learning & Assessments (`server/src/modules/learning/models/`) — 13 Models

##### 22. `Course` (`Course.js` | Collection: `courses`)
*Schema options:* `timestamps: true`. Indexes: `{ slug: 1 }` (**unique**), `{ scope: 1, status: 1 }`, `{ institutionId: 1, status: 1 }`, `{ ownerId: 1 }`.

| Field Name | Type | Required | Enum / Validation | Default | Indexed | Sensitive Flag |
| --- | --- | --- | --- | --- | --- | --- |
| `title` | String | Yes | `trim: true`, `maxlength: 200` | — | No | Public/Scoped |
| `slug` | String | Yes | `lowercase: true`, `trim: true` | — | **Unique** | Public/Scoped |
| `description` | String | No | `maxlength: 5000` | `''` | No | Public/Scoped |
| `category` | String | No | `trim: true` | `'General'` | No | Public/Filter |
| `level` | String | No | `['beginner', 'intermediate', 'advanced']` | `'beginner'` | No | Public/Filter |
| `thumbnail` | String | No | `trim: true` | `''` | No | Public/UI |
| `tags` | Array\<String\> | No | `trim: true` | `[]` | No | Public/UI |
| `scope` | String | No | `['global', 'institution']` | `'global'` | **Yes** | Tenancy |
| `institutionId` | ObjectId (`Institution`) | No | Ref `'Institution'` | `null` | **Yes** | Tenancy |
| `ownerId` | ObjectId (`User`) | Yes | Ref `'User'` | — | **Yes** | Owner/RBAC |
| `instructors` | Array\<ObjectId (`User`)\> | No | Ref `'User'` | `[]` | No | Instructor RBAC |
| `status` | String | No | `['draft', 'published', 'archived']` | `'draft'` | **Yes** | Workflow |
| `averageRating` | Number | No | `min: 0`, `max: 5` | `0` | No | Computed Metric |
| `reviewCount` | Number | No | `min: 0` | `0` | No | Computed Metric |
| `publishedAt` | Date | No | — | `null` | No | Workflow Audit |
| `createdAt` / `updatedAt` | Date | Auto | `timestamps: true` | Auto | No | Metadata |

##### 23. `CourseModule` (`CourseModule.js` | Collection: `coursemodules`)
*Schema options:* `timestamps: true`. Compound index: `{ courseId: 1, order: 1 }`.

| Field Name | Type | Required | Enum / Validation | Default | Indexed | Sensitive Flag |
| --- | --- | --- | --- | --- | --- | --- |
| `courseId` | ObjectId (`Course`) | Yes | Ref `'Course'` | — | **Yes** | Hierarchy |
| `title` | String | Yes | `trim: true`, `maxlength: 200` | — | No | Public/Course |
| `description` | String | No | `maxlength: 1000` | `''` | No | Public/Course |
| `order` | Number | No | `min: 1` | `1` | **Yes** | Ordering |
| `createdAt` / `updatedAt` | Date | Auto | `timestamps: true` | Auto | No | Metadata |

##### 24. `Lesson` (`Lesson.js` | Collection: `lessons`)
*Schema options:* `timestamps: true`. Compound index: `{ moduleId: 1, order: 1 }`.

| Field Name | Type | Required | Enum / Validation | Default | Indexed | Sensitive Flag |
| --- | --- | --- | --- | --- | --- | --- |
| `courseId` | ObjectId (`Course`) | Yes | Ref `'Course'` | — | **Yes** | Hierarchy |
| `moduleId` | ObjectId (`CourseModule`) | Yes | Ref `'CourseModule'` | — | **Yes** | Hierarchy |
| `title` | String | Yes | `trim: true`, `maxlength: 200` | — | No | Public/Enrolled |
| `type` | String | No | `['video', 'text', 'quiz', 'coding_exercise']` | `'text'` | No | Content Type |
| `content` | String | No | Text body or media/video URL | `''` | No | Course Content |
| `durationMins` | Number | No | `min: 0` | `0` | No | Metadata |
| `order` | Number | No | `min: 1` | `1` | **Yes** | Ordering |
| `resources` | Array\<Subdoc\> | No | `{ title: String, url: String }` | `[]` | No | Course Content |
| `createdAt` / `updatedAt` | Date | Auto | `timestamps: true` | Auto | No | Metadata |

##### 25. `Enrollment` (`Enrollment.js` | Collection: `enrollments`)
*Schema options:* `timestamps: true`. Compound indexes: `{ userId: 1, courseId: 1 }` (**unique**), `{ courseId: 1, status: 1 }`.

| Field Name | Type | Required | Enum / Validation | Default | Indexed | Sensitive Flag |
| --- | --- | --- | --- | --- | --- | --- |
| `userId` | ObjectId (`User`) | Yes | Ref `'User'` | — | **Yes** (Compound Unique) | Owner/RBAC |
| `courseId` | ObjectId (`Course`) | Yes | Ref `'Course'` | — | **Yes** (Compound Unique) | Course Ref |
| `institutionId` | ObjectId (`Institution`) | No | Ref `'Institution'` | `null` | No | Tenancy |
| `batch` | String | No | `trim: true`, `maxlength: 100` | `''` | No | Cohort/Targeting |
| `status` | String | No | `['active', 'completed', 'dropped']` | `'active'` | **Yes** | Lifecycle |
| `enrolledAt` | Date | No | — | `Date.now` | No | Audit |
| `completedAt` | Date | No | — | `null` | No | Audit |
| `createdAt` / `updatedAt` | Date | Auto | `timestamps: true` | Auto | No | Metadata |

##### 26. `LearningProgress` (`LearningProgress.js` | Collection: `learningprogresses`)
*Schema options:* `timestamps: true`. Compound indexes: `{ userId: 1, courseId: 1 }`.

| Field Name | Type | Required | Enum / Validation | Default | Indexed | Sensitive Flag |
| --- | --- | --- | --- | --- | --- | --- |
| `enrollmentId` | ObjectId (`Enrollment`) | Yes | Ref `'Enrollment'` | — | **Unique** | Internal Ref |
| `userId` | ObjectId (`User`) | Yes | Ref `'User'` | — | **Yes** | Owner Only |
| `courseId` | ObjectId (`Course`) | Yes | Ref `'Course'` | — | **Yes** | Course Ref |
| `completedLessonIds` | Array\<ObjectId (`Lesson`)\> | No | Ref `'Lesson'` | `[]` | No | Progress State |
| `percent` | Number | No | `min: 0`, `max: 100` | `0` | No | Computed Metric |
| `lastLessonId` | ObjectId (`Lesson`) | No | Ref `'Lesson'` | `null` | No | Resume Pointer |
| `completedAt` | Date | No | — | `null` | No | Completion Audit |
| `createdAt` / `updatedAt` | Date | Auto | `timestamps: true` | Auto | No | Metadata |

##### 27. `Assignment` (`Assignment.js` | Collection: `assignments`)
*Schema options:* `timestamps: true`. Compound indexes: `{ courseId: 1, status: 1, dueAt: 1 }`, `{ institutionId: 1, status: 1, dueAt: 1 }`, `{ createdBy: 1, createdAt: -1 }`.

| Field Name | Type | Required | Enum / Validation | Default | Indexed | Sensitive Flag |
| --- | --- | --- | --- | --- | --- | --- |
| `courseId` | ObjectId (`Course`) | Yes | Ref `'Course'` | — | **Yes** | Hierarchy |
| `moduleId` | ObjectId (`CourseModule`) | No | Ref `'CourseModule'` | `null` | No | Hierarchy |
| `institutionId` | ObjectId (`Institution`) | No | Ref `'Institution'` | `null` | **Yes** | Tenancy |
| `createdBy` | ObjectId (`User`) | No | Ref `'User'` | `null` | **Yes** | Author/Audit |
| `title` | String | Yes | `trim: true`, `maxlength: 200` | — | No | Course/Student |
| `instructions` | String | Yes | `trim: true`, `maxlength: 10000` | — | No | Course/Student |
| `attachments` | Array\<Subdoc\> | No | `{ title: String (trim, max 160), url: String (trim, max 1000) }` | `[]` | No | Course/Student |
| `dueAt` | Date | Yes | — | — | **Yes** | Schedule/Deadline |
| `maxScore` | Number | No | `min: 1` | `100` | No | Grading Rule |
| `passingScore` | Number | No | `min: 0` | `null` | No | Grading Rule |
| `submissionType` | String | No | `['text', 'file_url', 'text_or_file', 'code_link']` | `'text_or_file'` | No | Validation |
| `allowLateSubmission` | Boolean | No | — | `false` | No | Submission Rule |
| `lateSubmissionCutoffAt` | Date | No | — | `null` | No | Submission Rule |
| `status` | String | No | `['draft', 'published', 'cancelled', 'archived']` | `'published'` | **Yes** | Workflow |
| `publishedAt` | Date | No | — | `null` | No | Workflow Audit |
| `cancelledAt` | Date | No | — | `null` | No | Workflow Audit |
| `cancelledBy` | ObjectId (`User`) | No | Ref `'User'` | `null` | No | Audit |
| `cancellationReason` | String | No | `trim: true`, `maxlength: 500` | `''` | No | Workflow Audit |
| `targetAudience.mode` | String | No | `['ALL_ENROLLED', 'BATCH', 'SPECIFIC_STUDENTS']` | `'ALL_ENROLLED'` | No | Audience Targeting |
| `targetAudience.batchName` | String | No | `trim: true`, `maxlength: 100` | `''` | No | Audience Targeting |
| `targetAudience.studentIds` | Array\<ObjectId (`User`)\> | No | Ref `'User'` | `[]` | No | **PRIVACY SENSITIVE** (Do not expose full student ID list to non-managers) |
| `notificationState` | Subdoc | No | `lastEvent`, `lastNotifiedAt`, `notifiedCount`, `pendingRetry`, `lastError` (`maxlength: 300`), `pendingPayload` (`Mixed`) | Defaults (`''`, `null`, `0`, `false`) | No | **INTERNAL DISPATCH** (`pendingPayload` contains recipientIds) |
| `createdAt` / `updatedAt` | Date | Auto | `timestamps: true` | Auto | **Yes** | Metadata |

##### 28. `AssignmentSubmission` (`AssignmentSubmission.js` | Collection: `assignmentsubmissions`)
*Schema options:* `timestamps: true`. Compound indexes: `{ assignmentId: 1, userId: 1 }` (**unique**), `{ userId: 1, submittedAt: -1 }`.

| Field Name | Type | Required | Enum / Validation | Default | Indexed | Sensitive Flag |
| --- | --- | --- | --- | --- | --- | --- |
| `assignmentId` | ObjectId (`Assignment`) | Yes | Ref `'Assignment'` | — | **Yes** (Compound Unique) | Ref |
| `userId` | ObjectId (`User`) | Yes | Ref `'User'` | — | **Yes** (Compound Unique) | Owner/PII |
| `content` | String | No | `maxlength: 20000` | `''` | No | Student Submission |
| `fileUrl` | String | No | `trim: true` | `''` | No | Student Submission |
| `submittedAt` | Date | No | — | `Date.now` | **Yes** | Timestamp |
| `grade.score` | Number | No | `min: 0` | `null` | No | Grade |
| `grade.feedback` | String | No | `maxlength: 2000` | `''` | No | Grade |
| `grade.gradedBy` | ObjectId (`User`) | No | Ref `'User'` | `null` | No | Audit |
| `grade.gradedAt` | Date | No | — | `null` | No | Audit |
| `createdAt` / `updatedAt` | Date | Auto | `timestamps: true` | Auto | No | Metadata |

##### 29. `CourseReview` (`CourseReview.js` | Collection: `coursereviews`)
*Schema options:* `timestamps: true`. Compound index: `{ courseId: 1, userId: 1 }` (**unique**).

| Field Name | Type | Required | Enum / Validation | Default | Indexed | Sensitive Flag |
| --- | --- | --- | --- | --- | --- | --- |
| `courseId` | ObjectId (`Course`) | Yes | Ref `'Course'` | — | **Yes** (Compound Unique) | Ref |
| `userId` | ObjectId (`User`) | Yes | Ref `'User'` | — | **Yes** (Compound Unique) | Author |
| `rating` | Number | Yes | `min: 1`, `max: 5` | — | No | Public Review |
| `comment` | String | No | `maxlength: 1000` | `''` | No | Public Review |
| `createdAt` / `updatedAt` | Date | Auto | `timestamps: true` | Auto | No | Metadata |

##### 30. `QuestionBank` (`QuestionBank.js` | Collection: `questionbanks`)
*Schema options:* `timestamps: true`. Index: `{ institutionId: 1, subject: 1 }`.

| Field Name | Type | Required | Enum / Validation | Default | Indexed | Sensitive Flag |
| --- | --- | --- | --- | --- | --- | --- |
| `title` | String | Yes | `trim: true`, `maxlength: 200` | — | No | Instructor/Admin |
| `subject` | String | No | `trim: true` | `'General'` | **Yes** | Instructor/Admin |
| `description` | String | No | `maxlength: 1000` | `''` | No | Instructor/Admin |
| `ownerId` | ObjectId (`User`) | Yes | Ref `'User'` | — | No | Author/RBAC |
| `institutionId` | ObjectId (`Institution`) | No | Ref `'Institution'` | `null` | **Yes** | Tenancy |
| `createdAt` / `updatedAt` | Date | Auto | `timestamps: true` | Auto | No | Metadata |

##### 31. `Question` (`Question.js` | Collection: `questions`)
*Schema options:* `timestamps: true`.

| Field Name | Type | Required | Enum / Validation | Default | Indexed | Sensitive Flag |
| --- | --- | --- | --- | --- | --- | --- |
| `bankId` | ObjectId (`QuestionBank`) | Yes | Ref `'QuestionBank'` | — | **Yes** | Bank Ref |
| `type` | String | No | `['MCQ', 'TRUE_FALSE', 'SHORT_ANSWER', 'CODING_REF']` | `'MCQ'` | No | Exam Content |
| `text` | String | Yes | `maxlength: 5000` | — | No | Exam Content |
| `options` | Array\<Subdoc\> | No | `{ _id: false }`; subfields `{ id: String (required), text: String (required) }` | `[]` | No | Exam Choices |
| `correctAnswer` | Mixed | Yes | `select: false`! | — | No | **HIGH SECRET** (Answer Key; only reveal post-submission if allowed) |
| `marks` | Number | No | `min: 0.5` | `1` | No | Scoring |
| `explanation` | String | No | `select: false`!; `maxlength: 2000` | `''` | No | **SECRET DURING EXAM** (Answer Key Rationale) |
| `difficulty` | String | No | `['EASY', 'MEDIUM', 'HARD']` | `'MEDIUM'` | No | Metadata |
| `tags` | Array\<String\> | No | — | `[]` | No | Metadata |
| `createdAt` / `updatedAt` | Date | Auto | `timestamps: true` | Auto | No | Metadata |

##### 32. `Exam` (`Exam.js` | Collection: `exams`)
*Schema options:* `timestamps: true`. Indexes: `{ scope: 1, status: 1 }`, `{ institutionId: 1, status: 1 }`.

| Field Name | Type | Required | Enum / Validation | Default | Indexed | Sensitive Flag |
| --- | --- | --- | --- | --- | --- | --- |
| `title` | String | Yes | `trim: true`, `maxlength: 200` | — | No | Public/Scoped |
| `description` | String | No | `maxlength: 2000` | `''` | No | Public/Scoped |
| `scope` | String | No | `['global', 'institution']` | `'global'` | **Yes** | Tenancy |
| `institutionId` | ObjectId (`Institution`) | No | Ref `'Institution'` | `null` | **Yes** | Tenancy |
| `courseId` | ObjectId (`Course`) | No | Ref `'Course'` | `null` | No | Course Link |
| `ownerId` | ObjectId (`User`) | Yes | Ref `'User'` | — | No | Author/RBAC |
| `durationMinutes` | Number | Yes | `min: 1` | `60` | No | Timer Rule |
| `window.opensAt` | Date | No | — | `null` | No | Window Gate |
| `window.closesAt` | Date | No | — | `null` | No | Window Gate |
| `sections` | Array\<Subdoc\> | No | Subfields: `title` (String, def `'General Section'`), `questionRefs` (`[ObjectId -> Question]`), `marks` (Number, def `10`) | `[]` | No | Exam Structure |
| `rules.shuffleQuestions` | Boolean | No | — | `false` | No | Delivery Rule |
| `rules.maxAttempts` | Number | No | `min: 1` | `1` | No | Attempt Gate |
| `rules.showResultImmediately` | Boolean | No | — | `true` | No | Result Policy |
| `status` | String | No | `['draft', 'published', 'archived']` | `'draft'` | **Yes** | Workflow |
| `createdAt` / `updatedAt` | Date | Auto | `timestamps: true` | Auto | No | Metadata |

##### 33. `ExamAttempt` (`ExamAttempt.js` | Collection: `examattempts`)
*Schema options:* `timestamps: true`. Compound index: `{ examId: 1, userId: 1 }`.

| Field Name | Type | Required | Enum / Validation | Default | Indexed | Sensitive Flag |
| --- | --- | --- | --- | --- | --- | --- |
| `examId` | ObjectId (`Exam`) | Yes | Ref `'Exam'` | — | **Yes** | Ref |
| `userId` | ObjectId (`User`) | Yes | Ref `'User'` | — | **Yes** | Owner/RBAC |
| `institutionId` | ObjectId (`Institution`) | No | Ref `'Institution'` | `null` | No | Tenancy |
| `status` | String | No | `['in_progress', 'submitted', 'timed_out', 'abandoned']` | `'in_progress'` | No | State Machine |
| `startedAt` | Date | Yes | — | `Date.now` | No | Timer Authority |
| `expiresAt` | Date | Yes | — | — | No | Timer Authority |
| `submittedAt` | Date | No | — | `null` | No | Submission Audit |
| `answers` | Array\<Subdoc\> | No | `{ _id: false }`; subfields `{ questionId: ObjectId ('Question', required), selectedOption: Mixed (def null), textAnswer: String (def ''), updatedAt: Date (def Date.now) }` | `[]` | No | Student Response |
| `createdAt` / `updatedAt` | Date | Auto | `timestamps: true` | Auto | No | Metadata |

##### 34. `ExamEvaluation` (`ExamEvaluation.js` | Collection: `examevaluations`)
*Schema options:* `timestamps: true`. Index: `{ examId: 1, userId: 1 }`.

| Field Name | Type | Required | Enum / Validation | Default | Indexed | Sensitive Flag |
| --- | --- | --- | --- | --- | --- | --- |
| `attemptId` | ObjectId (`ExamAttempt`) | Yes | Ref `'ExamAttempt'` | — | **Unique** | Ref |
| `examId` | ObjectId (`Exam`) | Yes | Ref `'Exam'` | — | **Yes** | Ref |
| `userId` | ObjectId (`User`) | Yes | Ref `'User'` | — | **Yes** | Owner/RBAC |
| `totalScore` | Number | No | — | `0` | No | Result |
| `maxScore` | Number | Yes | — | — | No | Result |
| `percentage` | Number | No | — | `0` | No | Result |
| `passed` | Boolean | No | — | `false` | No | Result |
| `questionBreakdown` | Array\<Subdoc\> | No | `{ _id: false }`; subfields `{ questionId: ObjectId ('Question'), awardedMarks: Number (def 0), maxMarks: Number, isCorrect: Boolean (def false), feedback: String (def '') }` | `[]` | No | Result Detail |
| `gradedAt` | Date | No | — | `Date.now` | No | Audit |
| `createdAt` / `updatedAt` | Date | Auto | `timestamps: true` | Auto | No | Metadata |

---

## 3. Page & Module Data Mapping (A / B / C)

### 3.1 Global Auth Context & Navigation Shell (`AuthContext.jsx`, `TopNavbar.jsx`, `Sidebar.jsx`, `ProtectedRoute.jsx`, `useRole.js`, `usePermission.js`)

- **Routes Wrapped**: All routes in `client/src/App.jsx`.
- **APIs Used**:
  - `GET /api/auth/me` (`authAPI.getMe`)
  - `GET /api/users/me/memberships` (`userAPI.getMyMemberships`)
  - `POST /api/auth/refresh` (`authAPI.refresh`)
  - `POST /api/auth/logout` (`authAPI.logout`)
  - `GET /api/v1/notifications` (`notificationAPI.list`)
  - `GET /api/v1/notifications/unread-count` (`notificationAPI.getUnreadCount`)
  - `PATCH /api/v1/notifications/read-all` (`notificationAPI.markAllAsRead`)
  - `PATCH /api/v1/notifications/:notificationId/read` (`notificationAPI.markAsRead`)

#### A. Data Displayed
| Field Name | Source Model / API | Data Type | Safe Representative Example | Required / Optional | Role-Dependent? |
| --- | --- | --- | --- | --- | --- |
| `user.name` | `User` via `/api/auth/me` | String | `"Aarav Sharma"` | Required | No (Authenticated) |
| `user.avatarUrl` | `User` via `/api/auth/me` | String (URL) | `"https://cdn.example/avatar.png"` (fallback: initial letter) | Optional | No |
| `user.platformRole` | `User` via `/api/auth/me` | String | `"PLATFORM_ADMIN"` | Required | **Yes** (Shows Admin portal link & role badge) |
| `user.emailVerified` | `User` via `/api/auth/me` | Boolean | `false` (triggers verification prompt badge in `TopNavbar`) | Required | No |
| `activeInstitutionId` / `institution.name` / `role` | `InstitutionMembership` via `/api/users/me/memberships` & `auth.rbac.institutionScopes` | Object / String | `"MIT Engineering"` (`INSTITUTION_ADMIN`) | Optional | **Yes** (`AdminLayout` institution switcher shows scopes where user is `INSTITUTION_ADMIN`) |
| `notifications[]` (`title`, `message`, `createdAt`, `readAt`, `actionUrl`) | `Notification` via `/api/v1/notifications` | Array\<Object\> | `"Assignment Published — Submit before Apr 15"` | Optional | No (Scoped to `recipientId`) |
| `unreadCount` | `Notification` count via `/unread-count` | Number | `3` | Required | No |

#### B. Data Collected from Users
| Form / Interactive Field | Input Type | Client + Server Validation Rules | Required / Optional | API Endpoint | DB Field | Editable After Submission? |
| --- | --- | --- | --- | --- | --- | --- |
| Institution Context Selector (`AdminLayout`) | `<select>` | Updates React state `activeInstitutionId` in `AuthContext` for client-side RBAC checks (`usePermission` / `useRole`); **not** persisted to `localStorage` and **not** automatically injected as `X-Institution-Id` header by `api.js` | Optional | Client-side state (`AuthContext`) | `InstitutionMembership.institutionId` (evaluated from `rbac.institutionScopes`) | Yes (anytime) |
| Notification Item Click / Mark All Read | Button | ObjectId validated on `:notificationId` | Optional | `PATCH /api/v1/notifications/:id/read`, `PATCH /api/v1/notifications/read-all` | `Notification.readAt` | One-way (`null` -> Date) |
| Sign Out button | Button | Clears `inMemoryAccessToken` & calls `/api/auth/logout` | — | `POST /api/auth/logout` | `RefreshSession.revokedAt` | N/A |

#### C. Data Used Internally
- **Permission/RBAC**: `useRole.js` & `usePermission.js` compute `isPlatformAdmin`, `isPlatformSuperAdmin`, `isPlatformSupport`, `isPlatformStaff`, `canAccessAdminPortal`, `isInstitutionTeacher`, `isInstitutionAdmin`, `isCourseCreator` from `user.platformRole` + `rbac.institutionScopes`.
- **Token/Refresh Lifecycle**: `api.js` uses native `fetch` with `inMemoryAccessToken` + `HttpOnly` refresh cookies (`credentials: 'include'`), deduplicates concurrent 401 refreshes via `inFlightRefreshPromise`, and clears token state on failure.
- **Security/Polling**: `TopNavbar` polls `notificationAPI.getUnreadCount()` periodically while authenticated.

---

### 3.2 Public, Authentication & Access-Control Pages

Includes: `HomePage.jsx` (`/`), `LoginPage.jsx` (`/login`), `RegisterPage.jsx` (`/register`), `VerifyEmailPage.jsx` (`/verify-email`), `OAuthCallbackPage.jsx` (`/oauth/callback`), `SocialAuthButtons.jsx`, `UnauthorizedPage.jsx` (`/unauthorized`), `ForbiddenPage.jsx` (`/forbidden`).

#### A. Data Displayed
- **HomePage**: Static marketing copy, capability pillars, role chips (`STUDENT`, `TEACHER`, `ADMIN`), CTA links (`/register`, `/courses`, `/coding`, `/dashboard` when authenticated). No backend data fetched.
- **LoginPage / RegisterPage**: Form labels, OAuth provider buttons (`Google`, `GitHub` via `SocialAuthButtons`), inline error/status alert messages.
- **VerifyEmailPage**: Prefilled/editable `email` (from query `?email=` or `user.email`), countdown timer for OTP resend (`cooldownSeconds`, default 60s), delivery `status` / `error` banners.
- **OAuthCallbackPage**: Transient loading spinner or error banner with links to `/login` or `/profile`.
- **UnauthorizedPage / ForbiddenPage**: Static 401/403 messaging (`location.state?.from` unused beyond redirect context) and navigation links.

#### B. Data Collected from Users
| Page | Form Field Name | Input Type | Client + Server Validation Rules | Required / Optional | API Endpoint | DB Field | Editable After? |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `LoginPage` | `email` | `email` | Client: trimmed; Server (`validateLogin`): valid email format, lowercase | Required | `POST /api/auth/login` | `User.email` (lookup) | Yes (in `/profile`? **No** — email is not editable in Profile) |
| `LoginPage` | `password` | `password` | Client: non-empty; Server: bcrypt compare against `User.passwordHash` | Required | `POST /api/auth/login` | `User.passwordHash` (verified) | Via `change-password` |
| `RegisterPage` | `name` | `text` | Client: minLength 2, maxLength 100; Server (`validateRegister`): string, 2–100 chars | Required | `POST /api/auth/register` | `User.name` | Yes (`/profile`) |
| `RegisterPage` | `email` | `email` | Client: email input; Server: valid email regex, unique check (409) | Required | `POST /api/auth/register` | `User.email` | **No** |
| `RegisterPage` | `password` | `password` | Client: minLength 8 + show/hide toggle; Server: min 8 chars, must include uppercase, lowercase, number/special | Required | `POST /api/auth/register` | `User.passwordHash` (bcrypt hashed) | Via `change-password` |
| `VerifyEmailPage` | `email` | `email` | Client: email; Server (`validateRequestEmailOtp` / `validateVerifyEmailOtp`): valid email | Conditional (Required if unauthenticated) | `POST /api/auth/request-email-verification` / `verify-email` | `VerificationToken.email` | No |
| `VerifyEmailPage` | `otp` | `text` (numeric OTP) | Client: trimmed 6-digit string; Server: 6 digits, hashed & matched against `VerificationToken.tokenHash` (`type: 'EMAIL_OTP'`), max attempts enforced | Required to verify | `POST /api/auth/verify-email` | `VerificationToken.usedAt`, `User.emailVerified = true`, `User.emailVerifiedAt` | One-time use |
| `SocialAuthButtons` | OAuth provider trigger | Button (`google` \| `github`) | Redirects to `GET /api/auth/:provider?origin=...&intent=...&mode=...` (with optional `token` when linking) | — | `GET /api/auth/google`, `GET /api/auth/github` | `User.authProviders` | Linked/unlinked in Profile |
| `OAuthCallbackPage` | `code`, `state`, `error` (query) | URL params | Exchanges OAuth code via backend callback | Required from OAuth | `GET/POST /api/auth/:provider/callback` | `User`, `User.authProviders`, `RefreshSession` | N/A |

#### C. Data Used Internally
- **Security / Anti-Enumeration**: `POST /api/auth/forgot-password` and `POST /api/auth/request-email-verification` limit per-IP and per-account OTP sends (`otpRequestIpLimiter`, `otpSendAccountRateLimiter`) and track `VerificationToken.attempts` and `expiresAt`.
- **Session Issuance**: Login, Register, and OAuth Callback return `{ accessToken, refreshToken, user, memberships }` and mint a `RefreshSession` (`tokenHash` = SHA-256 of refresh token, `family`, `userAgent`, `ipAddress`, `expiresAt`).
- **Redirect State**: `LoginPage` uses `location.state?.from` to redirect after sign-in; `ProtectedRoute` uses `user` & `hasAnyRole(...)`.

---

### 3.3 Core Workspace, Profile, Career Passport, Community & Hackathons

Includes: `DashboardPage.jsx` (`/dashboard`), `ProfilePage.jsx` (`/profile`), `CodingProfilesSection.jsx`, `CareerPassportPage.jsx` (`/career-passport`), `CommunityPage.jsx` (`/community`), `HackathonsPage.jsx` (`/hackathons`).

#### A. Data Displayed
| Page | Field Name | Source Model / API | Data Type | Safe Representative Example | Required / Optional | Role-Dependent? |
| --- | --- | --- | --- | --- | --- | --- |
| `DashboardPage` | `user.name`, `user.emailVerified`, `user.platformRole` | `User` (`AuthContext`) | String / Boolean | `"Aarav Sharma"` | Required | Admin quick-actions shown conditionally |
| `DashboardPage` | `enrolledCourses[]` (with `progressPercent`, `completedCount`, `enrolledAt`), `myAssignments[]`, `codingProgress`, `exams[]`, `memberships[]` | `learningAPI.listCourses({ limit: 8 })` (consumes server-enriched `myProgress`), `learningAPI.getMyAssignments()`, `codingAPI.getMyProgress()`, `learningAPI.listExams({ limit: 10 })`, `userAPI.getMyMemberships()` | Array\<Object\> / Object | `codingProgress: { solvedCount: 12, acceptanceRate: 64 }`, `myAssignments[]` | Optional | Student/Learner + `ASSIGNMENTS_CREATE` quick action |
| `ProfilePage` | `user.name`, `email`, `avatarUrl`, `headline`, `bio`, `skills[]`, `socialLinks.{github,linkedin,website}`, `emailVerified`, `platformRole`, `authProviders[]` | `User` via `GET /api/users/me` | Object | `skills: ["React", "Node.js"]`, `authProviders: [{ provider: "google", emailVerified: true }]` | Required/Optional | No |
| `ProfilePage` | `memberships[]` (`institutionId.{name,slug,institutionType}`, `role`, `status`, `batch`, `rollNumber`, `department`, `joinedAt`) | `InstitutionMembership` via `GET /api/users/me/memberships` | Array\<Object\> | `"MIT Engineering — STUDENT (ACTIVE)"` | Optional | Displays active/invited institution roles |
| `CodingProfilesSection` | `platforms[]` (`_id`, `platform`, `customPlatformName`, `username`, `profileUrl`, `displayName`, `visibility`, `isVerified`) | `ExternalCodingPlatform` via `GET /api/v1/profile/coding-platforms` | Array\<Object\> | `{ platform: "leetcode", username: "aarav_dev", visibility: "public" }` | Optional | Visibility badges shown (`public`, `institution`, `private`) |
| `CareerPassportPage` | `user.{name,headline,bio,skills,avatarUrl}`, `memberships[]`, `codingStats` (`solvedCount`, `totalSubmissions`, `acceptanceRate`), `externalProfiles[]` | `AuthContext` (`user`, `memberships`) + `codingAPI.getMyProgress()` + `codingPlatformAPI.listMine()` | Aggregated Client View | **Verified + Mock/Placeholder hybrid**: Passport badges/hackathons/certificates sections use static placeholder cards alongside live user/coding progress! | Mixed | No |
| `CommunityPage` | Static mock posts, leaderboard cards, study groups | **Hardcoded JSX mock data** (no API calls) | Static | `"System Design Cohort"` | N/A | No |
| `HackathonsPage` | Static mock hackathon cards & registration UI state | **Hardcoded JSX mock data** (no API calls) | Static | `"SpaceOne AI Hack 2026"` | N/A | No |

#### B. Data Collected from Users (`ProfilePage` + `CodingProfilesSection`)
| Section | Form Field Name | Input Type | Client + Server Validation Rules | Required / Optional | API Endpoint | DB Field | Editable After? |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Profile Edit | `name` | `text` | Client: trimmed; Server (`validateProfileUpdate`): `trim`, `maxlength: 100` | Required | `PATCH /api/users/me` | `User.name` | Yes |
| Profile Edit | `headline` | `text` | Server: `trim`, `maxlength: 160` | Optional | `PATCH /api/users/me` | `User.headline` | Yes |
| Profile Edit | `bio` | `textarea` | Server: `maxlength: 1000` | Optional | `PATCH /api/users/me` | `User.bio` | Yes |
| Profile Edit | `avatarUrl` | `url` | Server: valid URL / trimmed string | Optional | `PATCH /api/users/me` | `User.avatarUrl` | Yes |
| Profile Edit | `skills` | Comma-separated `text` -> Array | Split on `,`, trimmed, non-empty strings | Optional | `PATCH /api/users/me` | `User.skills` | Yes |
| Profile Edit | `socialLinks.{github,linkedin,website}` | `url` | Trimmed URL strings | Optional | `PATCH /api/users/me` | `User.socialLinks.*` | Yes |
| Password Change | `currentPassword`, `newPassword` | `password` | Server (`validateChangePassword`): `newPassword` min 8, upper/lower/number-special; checks `currentPassword` if local provider exists | Required | `POST /api/auth/change-password` | `User.passwordHash` | Yes |
| Connected Accounts | `provider` (`google` \| `github`) | Link / Unlink Button | Cannot unlink if it's the sole sign-in method (no password & 1 provider) | — | `GET /api/auth/:provider` (`mode=link`) / `DELETE /api/auth/providers/:provider` | `User.authProviders` | Yes |
| Coding Profiles | `platform`, `customPlatformName`, `username`, `profileUrl`, `displayName`, `visibility` | `<select>`, `text`, `url` | Client normalizes URL via `codingProfileLinks.js`; Server validates enum (`leetcode`, `codeforces`, `codechef`, `hackerrank`, `geeksforgeeks`, `atcoder`, `github`, `other`), `visibility` enum (`public`, `institution`, `private`), max lengths | `platform`, `username`, `profileUrl` (auto-derived if known platform) required | `POST /api/v1/profile/coding-platforms`, `PATCH /api/v1/profile/coding-platforms/:id`, `DELETE .../coding-platforms/:id` | `ExternalCodingPlatform.*` | Yes / Deletable |

#### C. Data Used Internally
- **Passwordless Account Protection**: `hasPassword` / `hasLocalProvider` is derived server-side in `authService.toSafeJSON(user)` so `ProfilePage` knows whether to ask for `currentPassword` or allow setting an initial password / guard unlinking the last OAuth provider.
- **Lazy Legacy Migration**: `externalCodingPlatformService.js` runs `migrateLegacyRecords(userId)` transparently on list/create to backfill legacy field names and drop obsolete unique indexes.

---

### 3.4 Learning & Assessments Pages

Includes: `CoursesPage.jsx` (`/courses`), `CourseDetailPage.jsx` (`/courses/:courseId`), `CoursePlayerPage.jsx` (`/courses/:courseId/learn`), `CourseBuilderPage.jsx` (`/courses/create`), `AssignmentCreatePage.jsx` (`/assignments/create`), `AssignmentDetailPage.jsx` (`/assignments/:assignmentId`), `ExamsListPage.jsx` (`/exams`), `ExamPlayerPage.jsx` (`/exams/:examId/attempt`).

#### A. Data Displayed
| Page | Field Name | Source Model / API | Data Type | Safe Representative Example | Required / Optional | Role-Dependent? |
| --- | --- | --- | --- | --- | --- | --- |
| `CoursesPage` | `courses[]` (`_id`, `title`, `slug`, `description`, `category`, `level`, `thumbnail`, `scope`, `institutionId`, `ownerId.name`, `averageRating`, `reviewCount`, `status`) | `Course` via `GET /api/v1/courses` | Array\<Object\> | `"DSA Foundations" (beginner, 4.7★)` | Optional list | Teachers/Admins see "Create Course" & "Create Assignment" buttons; institution-scoped courses filtered by active membership |
| `CourseDetailPage` | `course.*`, `modules[].{title,order,lessons[]}`, `reviews[]`, `assignments[]`, `isEnrolled`, `progress.percent` | `Course`, `CourseModule`, `Lesson`, `CourseReview`, `Assignment`, `Enrollment`, `LearningProgress` via `GET /courses/:id`, `/progress/me`, `/:id/assignments` | Nested Object | `progress.percent: 60`, `modules[0].lessons[0].durationMins: 15` | Mixed | Owner/Admin sees Draft/Publish badge & "+ Add Assignment" link; enrolled learners see Resume/Assignments |
| `CoursePlayerPage` | `lesson.{title,type,content,durationMins,resources[]}`, `completedLessonIds[]`, `percent`, `modules[]` | `Course`, `CourseModule`, `Lesson`, `LearningProgress` via `GET /lessons/:id`, `GET /courses/:id/progress/me` | Nested Object | Video/Text lesson content + completion progress bar | Required | Only enrolled learners (or instructors/admins) can mark lessons complete |
| `CourseBuilderPage` | `institutions[]` (`active` where teacher/admin), `course.{_id,title}`, `modules[].lessons[]` | `InstitutionMembership` + `Course` via `POST /courses`, `POST /courses/:id/modules`, `POST .../lessons` | Wizard State | Step-by-step created course/modules/lessons | Required | Restricted to `INSTITUTION_TEACHER`, `INSTITUTION_ADMIN`, or Platform Admin |
| `AssignmentCreatePage` | `context.canCreate`, `canPublish`, `institutions[]`, `courses[].{studentCount,batches[],students[]}` | `GET /api/v1/assignments/create-context` | Object | Eligible courses, batch tags, and student roster for targeting | Required | Restricted to authorized instructors/admins |
| `AssignmentDetailPage` | `assignment.{title,instructions,attachments[],dueAt,maxScore,passingScore,submissionType,allowLateSubmission,lateSubmissionCutoffAt,status,targetAudience,cancellationReason}`, `mySubmission.{content,fileUrl,submittedAt,grade}`, `submissions[]` (for instructors) | `Assignment` + `AssignmentSubmission` via `GET /assignments/:id`, `GET /assignments/:id/submissions` | Object / Array | `grade.score: 88 / 100` | Mixed | `canManage` unlocks Edit/Publish/Retry-Notifications/Delete & all student submissions grading table; students only see `mySubmission` |
| `ExamsListPage` | `exams[]` (`_id`, `title`, `description`, `scope`, `durationMinutes`, `status`, `rules.maxAttempts`) | `Exam` via `GET /api/v1/exams` | Array\<Object\> | `"Midterm Algorithms Exam — 60 mins"` | Optional list | Institution-scoped exams visible only to active members |
| `ExamPlayerPage` | `exam.{title,durationMinutes}`, `questions[]` (`_id`, `type`, `text`, `options[]`, `marks`), `attempt.{_id,expiresAt}`, `result.{totalScore,maxScore,percentage,passed,questionBreakdown[]}` | `Exam`, `Question`, `ExamAttempt`, `ExamEvaluation` via `GET /exams/:id`, `POST /exams/:id/attempts`, `POST /attempts/:id/submit` | Object / Array | Countdown timer + question palette + final scorecard | Required | Authenticated learners only (see **Section 7 Bug #1** on `opt._id` vs `opt.id` and `points` vs `marks`) |

#### B. Data Collected from Users
| Page | Form Field Name | Input Type | Client + Server Validation Rules | Required / Optional | API Endpoint | DB Field | Editable After? |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `CourseDetailPage` | `rating`, `comment` | Stars (`1..5`), `textarea` | Server (`validateCreateReview`): integer/num 1–5, user must be enrolled (`Enrollment` check); one review per user per course | `rating` req | `POST /api/v1/courses/:id/reviews` | `CourseReview.*` -> updates `Course.averageRating`, `reviewCount` | No UI edit |
| `CourseDetailPage` | Enroll action | Button | Course must be `published`; institution membership required if `scope === 'institution'` | — | `POST /api/v1/courses/:id/enrollments` | `Enrollment`, `LearningProgress` | No |
| `CoursePlayerPage` | Mark Complete | Button | Enrolled user only; idempotent push to `completedLessonIds` | — | `PUT /api/v1/lessons/:id/completion` | `LearningProgress.completedLessonIds`, `percent`, `completedAt`, `Enrollment.status` | No (one-way) |
| `CourseBuilderPage` | `title`, `description`, `category`, `level`, `thumbnail`, `tags`, `scope`, `institutionId`, `status` | Form inputs | Server (`validateCreateCourse`): `title` required, `scope` `'global' \| 'institution'`, creator privilege check | `title` req | `POST /api/v1/courses`, `PATCH /api/v1/courses/:id` | `Course.*` | Yes (`PATCH /courses/:id` not wired in UI edit page) |
| `CourseBuilderPage` | Module `title`, `description`; Lesson `title`, `type`, `content`, `durationMins` | Wizard inputs | Server (`validateCreateModule`, `validateCreateLesson`): enum types (`video`, `text`, `quiz`, `coding_exercise`) | `title` req | `POST /courses/:id/modules`, `POST .../lessons` | `CourseModule.*`, `Lesson.*` | Backend `PATCH /lessons/:id` exists; unused in UI |
| `AssignmentCreatePage` / `AssignmentDetailPage` | `courseId`, `title`, `instructions`, `attachments[]`, `dueAt`, `maxScore`, `passingScore`, `submissionType`, `allowLateSubmission`, `lateSubmissionCutoffAt`, `status`, `targetAudience.{mode,batchName,studentIds[]}` | Form inputs & multi-selects | Server (`validateCreateAssignment` + `assignmentService.validateAssignmentFields`): future `dueAt` if publishing, `passingScore <= maxScore`, valid http/https URLs (max 10 attachments), valid enrolled studentIds/batch | `courseId`, `title`, `instructions`, `dueAt` req | `POST /api/v1/assignments`, `PATCH /assignments/:id`, `POST /assignments/:id/publish`, `DELETE /assignments/:id` | `Assignment.*` | Yes (until cancelled/deleted; `PATCH` emits deadline/update notifications) |
| `AssignmentDetailPage` (Student) | `content`, `fileUrl` | `textarea`, `url` | Must be enrolled & targeted by `targetAudience`; cutoff enforced if `!allowLateSubmission` or past `lateSubmissionCutoffAt`; HTTP(S) URL validated | Per `submissionType` | `POST /api/v1/assignments/:id/submissions` | `AssignmentSubmission.content`, `fileUrl`, `submittedAt` | Yes (upsert overwrites prior submission) |
| `AssignmentDetailPage` (Instructor) | `score`, `feedback` | `number`, `textarea` | Server (`validateGradeSubmission`): `0 <= score <= assignment.maxScore` | `score` req | `PATCH /api/v1/assignment-submissions/:id/grade` | `AssignmentSubmission.grade.*` | Yes |
| `ExamPlayerPage` | `answers[]` (`questionId`, `selectedOption`, `textAnswer`) | Radio options (see Bug #1!) | Server checks attempt ownership, `status === 'in_progress'`, `Date.now() <= expiresAt` | Optional per question | `PUT /exams/attempts/:id/answers`, `POST .../submit` | `ExamAttempt.answers`, `ExamAttempt.status`, `ExamEvaluation.*` | Draft saved until `submit` |

#### C. Data Used Internally
- **Calculation Fields**: `LearningProgress.percent` = `round((completedLessonIds.length / totalLessons) * 100)`; `Course.averageRating` & `reviewCount` recalculated on review; `ExamEvaluation.totalScore`, `percentage`, `passed` (`>= 50%` or service threshold) computed strictly server-side from `Question.correctAnswer` + `Question.marks`.
- **Workflow / RBAC Fields**: `Assignment.targetAudience` resolves recipient IDs via `getEligibleStudentsForCourse` (intersecting `Enrollment` with `ACTIVE` `STUDENT` `InstitutionMembership`); `Assignment.notificationState` tracks `pendingRetry` & `pendingPayload` so instructors can trigger `POST /assignments/:id/retry-notifications`.
- **Events**: `learning.course.enrolled`, `learning.course.completed`, and bulk notifications (`ASSIGNMENT_CREATED`, `ASSIGNMENT_UPDATED`, `ASSIGNMENT_DEADLINE_CHANGED`, `ASSIGNMENT_CANCELLED`).

---

### 3.5 Coding & Code Execution Pages

Includes: `ProblemsPage.jsx` (`/coding`), `ProblemWorkspacePage.jsx` (`/coding/:idOrSlug`), `ProblemBuilderPage.jsx` (`/coding/new`, `/coding/:idOrSlug/edit`), `CodingProgressPage.jsx` (`/coding/progress`).

#### A. Data Displayed
| Page | Field Name | Source Model / API | Data Type | Safe Representative Example | Required / Optional | Role-Dependent? |
| --- | --- | --- | --- | --- | --- | --- |
| `ProblemsPage` | `problems[]` (`_id`, `title`, `slug`, `difficulty`, `tags[]`, `scope`, `status`, `stats`, `solved`) | `CodingProblem` + `CodingSubmission` (`solved` flag) via `GET /api/v1/coding/problems` | Array\<Object\> | `"Two Sum" (EASY, solved: true, acceptedSubmissions: 45)` | Optional | Creators/Admins see "Create Problem", Draft/Edit actions (`canEdit`) |
| `ProblemWorkspacePage` | `problem.{title,slug,description,difficulty,tags,constraints,inputFormat,outputFormat,sampleCases[],supportedLanguages,starterCode,timeLimitSeconds,memoryLimitMb}` | `CodingProblem` (`formatPublicProblemDTO`) via `GET /api/v1/coding/problems/:idOrSlug` | Object | `sampleCases[0] = { input, expectedOutput, explanation }` | Required | `testCases` & `referenceSolutions` strictly stripped from DTO! |
| `ProblemWorkspacePage` | Run/Submit Result (`verdict`, `passedCount`, `totalCount`, `score`, `executionTimeMs`, `memoryKb`, `compileOutput`, `errorMessage`, `testResults[]`), `mySubmissions[]` | `CodingSubmission` via `POST /run`, `POST /submissions`, `GET /submissions/me` | Object / Array | `testResults` masks `input`, `expectedOutput`, `actualOutput` when `isHidden: true` | Optional | Hidden case I/O redacted in DTO (`submissionService.js`) |
| `ProblemBuilderPage` | Author DTO (`_id`, `title`, `description`, `difficulty`, `tags`, `constraints`, `inputFormat`, `outputFormat`, `sampleCases`, `testCases[]`, `supportedLanguages`, `starterCode`, `referenceSolutions`, `timeLimitSeconds`, `memoryLimitMb`, `scope`, `institutionId`, `status`) | `CodingProblem` (`formatAuthorProblemDTO`) via `GET /api/v1/coding/problems/:idOrSlug/manage` | Object | Includes unmasked `testCases[]` and `referenceSolutions` | Required | **Author / Institution Admin / Platform Admin only** (`assertProblemManageAccess`) |
| `CodingProgressPage` | `summary.{solvedCount,attemptedCount,totalSubmissions,acceptedSubmissions,acceptanceRate}`, `difficultyBreakdown.{EASY,MEDIUM,HARD}`, `languageBreakdown[]`, `recentSubmissions[]` | Aggregated from `CodingSubmission` via `GET /api/v1/coding/progress/me` | Object | `solvedCount: 14, acceptanceRate: 62` | Required | Authenticated user (see **Section 7 Bugs #2 & #3**) |

#### B. Data Collected from Users
| Page | Form Field Name | Input Type | Client + Server Validation Rules | Required / Optional | API Endpoint | DB Field | Editable After? |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `ProblemWorkspacePage` | `language`, `sourceCode`, `customInput` | `<select>`, Code Editor, `textarea` | Server (`validateRunCode` / `validateSubmitCode`): `language` in `problem.supportedLanguages`, `sourceCode` non-empty <= `65536` chars; `executionRateLimiter` + `requireExecutionReady` + atomic quota reservation | `language`, `sourceCode` req | `POST /api/v1/coding/run`, `POST /api/v1/coding/submissions` | `CodingSubmission.*`, `ProviderUsage.*`, `ExecutionReservation.*` | Immutable once submitted |
| `ProblemBuilderPage` | `title`, `description`, `difficulty`, `tags`, `constraints`, `inputFormat`, `outputFormat`, `timeLimitSeconds`, `scope`, `institutionId`, `sampleCases[]`, `testCases[]` | Inputs / dynamic rows | Server (`validateCreateProblem`): `title`, `description`, at least 1 test case (`weight >= 1`), `timeLimitSeconds` (`0.5..15`), `memoryLimitMb` (`32..512`, missing in UI form!) | `title`, `description`, `testCases[0].expectedOutput` req | `POST /coding/problems`, `PATCH /coding/problems/:id`, `POST .../publish`, `POST .../archive` | `CodingProblem.*` | Yes (`PATCH` / Publish / Archive) |

#### C. Data Used Internally
- **Atomic Quota & Reservation Engine (`quotaService.js` + `judgingService.js`)**: Before dispatching to Judge0 RapidAPI, reserves estimated API calls in `ProviderUsage.activeReservations` with a UUID `dispatchToken`, enforces daily/monthly ceilings (`PROVIDER_DAILY_LIMIT` / `PROVIDER_MONTHLY_LIMIT`), settles into `ExecutionReservation` + `ProviderUsage.{monthlyRuns, days[date].dailyRuns}`, and records `QuotaDiscrepancy` on stale sweeps or dispatch mismatches.
- **Hidden Case Isolation**: `CodingSubmission.testResults` stores raw outputs internally, while DTO formatter omits hidden `actualOutput`/`expectedOutput` from non-privileged learners, and `CodingSubmission.billingEvidence` is never returned in public/learner responses.

---

### 3.6 Admin Portal (`AdminLayout.jsx` + `client/src/pages/admin/*`)

Includes: `AdminOverviewPage`, `AdminUsersPage`, `AdminUserDetailPage`, `AdminRolesPage`, `AdminPermissionsPage`, `AdminInstitutionsPage`, `AdminInstitutionDetailPage`, `AdminMembershipsPage`, `AdminDocumentsPage`, `AdminCoursesPage`, `AdminAssessmentsPage`, `AdminCodingPage` (`AdminModulesPages.jsx`), `AdminCodingQuotaPage.jsx`, `AdminSecurityEventsPage`, `AdminSessionsPage` (`AdminSecurityPages.jsx`), `AdminAuditLogsPage`, `AdminIntegrationsPage`, `AdminSettingsPage` (`AdminConfigPages.jsx`), plus unrouted legacy `AdminDashboardPage.jsx`.

#### A. Data Displayed
| Admin Page | Fields Displayed | Source Model / API | Role-Dependent? |
| --- | --- | --- | --- |
| `AdminOverviewPage` | `kpis.{totalUsers, activeUsers, suspendedUsers, pendingUsers, totalInstitutions, activeInstitutions, totalMemberships, pendingDocuments, totalCourses, publishedCourses, totalExams, totalCodingProblems, publishedCodingProblems, activeReservations, activeSessions}`, `quotaSnapshot` (see Bug #5), `recentEvents[]`, `moduleStats` | `GET /api/v1/admin/dashboard/overview`, `/activity`, `/module-statistics` | `PLATFORM_STAFF` (`PLATFORM_SUPER_ADMIN`, `PLATFORM_ADMIN`, `PLATFORM_SUPPORT`) |
| `AdminUsersPage` | Paginated `users[]` (`_id`, `name`, `email`, `platformRole`, `status`, `emailVerified`, `lastLoginAt`, `createdAt`, `membershipCount`, `activeSessionCount`, `institutionRoles[]`) | `GET /api/v1/admin/users` (`User`, `InstitutionMembership`, `RefreshSession`) | `PLATFORM_STAFF`; mutation controls hidden for `PLATFORM_SUPPORT` |
| `AdminUserDetailPage` | `user.*`, `memberships[]` (with `institutionId.{name,slug}`), `sessions[]` (`_id`, `userAgent`, `ipAddress`, `createdAt`, `expiresAt`, `revokedAt`), `auditLogs[]`, `roleOptions`, `availableInstitutions` | `GET /api/v1/admin/users/:userId`, `GET /admin/users/:userId/sessions` | Assigning `PLATFORM_SUPER_ADMIN` / `PLATFORM_ADMIN` restricted to `PLATFORM_SUPER_ADMIN` |
| `AdminRolesPage` & `AdminPermissionsPage` | Role definitions, hierarchy, permission bundles, permission matrix (`RBAC_MATRIX`), usage counts per role/permission | `GET /api/v1/admin/roles`, `/roles/:id`, `/permissions`, `/permissions/matrix`, `/permissions/usage` | `PLATFORM_STAFF` or `INSTITUTION_ADMIN` |
| `AdminInstitutionsPage` | `institutions[]` (`name`, `slug`, `institutionType`, `status`, `memberCount`, `pendingDocuments`, `createdAt`, `website`, `metadata`) | `GET /api/v1/admin/institutions` (`Institution` + `Tenant` via slug) | `PLATFORM_STAFF`; Create/Approve/Suspend/Delete restricted to Admins |
| `AdminInstitutionDetailPage` | `institution.*`, `tenant.*`, `members[]` (`userId.{name,email}`, `role`, `status`, `batch`, `rollNumber`, `department`), `documents[]` (`TenantDocument` + `DocumentType`), `verificationHistory[]` (see Bug #4!), `auditLogs[]` | `GET /admin/institutions/:id`, `/members`, `/audit-logs` | `PLATFORM_STAFF` / scoped `INSTITUTION_ADMIN` |
| `AdminMembershipsPage` | Cross-institution `memberships[]` (`userId`, `institutionId`, `role`, `status`, `batch`, `joinedAt`) | `GET /api/v1/admin/memberships` (`InstitutionMembership`) | `PLATFORM_STAFF` |
| `AdminDocumentsPage` | `documents[]` (`tenantId.{name,slug,verificationStatus}`, `documentTypeId.{name,code}`, `fileReference`, `verificationStatus`, `rejectionReason`, `submissionVersion`, `uploadedBy.name`, `verifiedBy.name`, `verifiedAt`) | `GET /api/v1/admin/documents` (`TenantDocument`) | `PLATFORM_STAFF`, `INSTITUTION_ADMIN`, `INSTITUTION_MODERATOR` |
| `AdminCoursesPage` (`AdminModulesPages`) | `courses[]` (`title`, `slug`, `scope`, `status`, `category`, `level`, `ownerId`, `institutionId`, `enrollmentCount`, `lessonCount`, `averageRating`) | `GET /api/v1/admin/learning/overview` | `PLATFORM_STAFF` |
| `AdminAssessmentsPage` (`AdminModulesPages`) | `exams[]` (`title`, `scope`, `status`, `durationMinutes`, `questionCount`, `totalMarks`, `attemptCount`, `gradedCount` — see Bug #6!) | `GET /api/v1/admin/assessments/overview` | `PLATFORM_STAFF` |
| `AdminCodingPage` (`AdminModulesPages`) | `problems[]` (`title`, `slug`, `difficulty`, `scope`, `status`, `totalSubmissions`, `acceptedSubmissions`, `acceptanceRate`, `institutionId`) | `GET /api/v1/admin/coding/overview` | `PLATFORM_STAFF` |
| `AdminCodingQuotaPage` | `provider`, `month`, `today`, `monthlyRuns`, `monthlyLimit`, `dailyRuns`, `dailyLimit`, `activeReservations[]`, `recentReservations[]`, `openDiscrepancies[]` | `GET /api/v1/coding/admin/quota`, `/admin/reservations`, `/admin/discrepancies` | `PLATFORM_ADMIN` / `PLATFORM_SUPER_ADMIN` |
| `AdminSecurityEventsPage` & `AdminSessionsPage` | Security events (`AuditLog` filtered to auth/rbac/security actions); Active `RefreshSession` rows (`userId.{name,email}`, `userAgent`, `ipAddress`, `expiresAt`, `createdAt`) | `GET /api/v1/admin/security/events`, `GET /api/v1/admin/sessions` | `PLATFORM_STAFF` |
| `AdminAuditLogsPage` | Paginated `AuditLog` entries (`actorId`, `targetUserId`, `institutionId`, `action`, `status`, `resourceType`, `resourceId`, `ipAddress`, `metadata`, `createdAt`) | `GET /api/v1/admin/audit-logs`, `GET /api/v1/admin/audit-logs/:auditId` | `PLATFORM_STAFF` |
| `AdminIntegrationsPage` | Integration readiness status (`Google OAuth`, `GitHub OAuth`, `SMTP Email`, `Judge0 Execution`, `Auth Cookie / JWT` health booleans/env modes — **no raw secrets**) | `GET /api/v1/admin/integrations` | `PLATFORM_STAFF` |
| `AdminSettingsPage` | `platformName`, `maintenanceMode`, `registrationEnabled`, `emailVerificationRequired`, `featureFlags.*`, `notificationSettings.supportEmail`, `updatedAt` | `GET /api/v1/admin/settings` (`PlatformSetting`) | Read: `PLATFORM_ADMINS`; Write: **`PLATFORM_SUPER_ADMIN` only** |

#### B. Data Collected from Users (Admin Mutations)
| Admin Page | Form / Action Inputs | API Endpoint | DB Mutation | Editable / Reversible? |
| --- | --- | --- | --- | --- |
| `AdminUsersPage` / `AdminUserDetailPage` | Create User (`name`, `email`, `password`, `platformRole`, `status`), Edit User, Role Change (`platformRole`, `reason`), Status Change (`ACTIVE`/`SUSPENDED`), Assign/Remove Institution Role (`institutionId`, `role`, `status`), Revoke Sessions, Delete User | `POST/PATCH/DELETE /admin/users/*`, `POST .../platform-role`, `POST .../institution-role`, `POST .../revoke-sessions` | `User`, `InstitutionMembership`, `RefreshSession`, `User.tokenVersion++`, `AuditLog` | Yes (except Delete User; `reason` recorded in `AuditLog`) |
| `AdminInstitutionsPage` / `AdminInstitutionDetailPage` | Create Institution (`name`, `slug`, `institutionType`, `description`, `website`, `contactEmail`, `location`), Edit Institution, Approve/Suspend/Activate/Delete, Invite/Add Member (`email`, `role`, `status`, `batch`, `rollNumber`, `department`), Update Member Role/Status, Remove Member | `POST/PATCH/DELETE /admin/institutions/*`, `.../approve`, `.../suspend`, `.../activate`, `.../members/*` | `Institution`, `InstitutionMembership`, `AuditLog`, `User.tokenVersion++` (on role/suspension) | Yes |
| `AdminDocumentsPage` / `AdminInstitutionDetailPage` | Verify/Reject (`decision`: `'verified' \| 'rejected'`, `reason`) | `PATCH /api/v1/admin/documents/:documentId/verify` | `TenantDocument.{verificationStatus,rejectionReason,verifiedBy,verifiedAt}`, `Tenant.{verificationStatus,verifiedAt,verifiedBy}` (if all verified), broken `DocumentVerificationHistory` write (Bug #4!) | Yes |
| `AdminCoursesPage` / `AdminAssessmentsPage` / `AdminCodingPage` | Moderate Status (`draft` / `published` / `archived`), Delete resource | `PATCH /admin/learning/courses/:id/status`, `/assessments/exams/:id/status`, `/coding/problems/:id/status`, `DELETE ...` | `Course.status`, `Exam.status`, `CodingProblem.status`, `AuditLog` | Status: Yes; Delete: Permanent |
| `AdminCodingQuotaPage` | Settle Reservation (`reservationId`, `outcome`, `dispatchedCalls`, `reason`), Sweep Stale Reservations | `POST /coding/admin/reservations/:id/settle`, `POST /coding/admin/quota/sweep` | `ProviderUsage`, `ExecutionReservation`, `QuotaDiscrepancy` | Settlement is terminal |
| `AdminSessionsPage` / `AdminUserDetailPage` | Revoke Single Session (`userId`, `sessionId`, `reason`) | `POST /admin/users/:userId/sessions/:sessionId/revoke` | `RefreshSession.revokedAt`, `AuditLog` | Terminal (`revokedAt`) |
| `AdminSettingsPage` | `platformName`, `maintenanceMode`, `registrationEnabled`, `emailVerificationRequired`, `featureFlags.*`, `notificationSettings.supportEmail` | `PATCH /api/v1/admin/settings` | `PlatformSetting` (`key: 'default'`), `AuditLog` | Yes (`PLATFORM_SUPER_ADMIN` only) |

#### C. Data Used Internally (Admin Portal)
- Every admin mutation increments `User.tokenVersion` (via `invalidateUserAuthorization`) when privilege/status decreases (`SUSPENDED`, role downgrade, institution role change/removal) and appends an immutable `AuditLog` record containing `actorId`, `targetUserId`, `institutionId`, `action`, `status`, `ipAddress`, `userAgent`, and `metadata`.
- `adminSettingsService.js` merges existing `PlatformSetting` subdocuments (`featureFlags`, `defaultAccountPolicies`, `notificationSettings`) cleanly with `req.body` and restricts writes to `PLATFORM_SUPER_ADMIN`.

---

## 4. End-to-End Field-Level Lineage Chains

Each chain traces a concrete field from MongoDB persistence through backend service/DTO shaping, frontend API client, React state, and rendered DOM element:

1. **Authenticated User Identity & Role Gate**
   - `User.platformRole` (`server/src/modules/identity/models/User.js`) -> `authService.toSafeJSON(user)` (`server/src/modules/identity/services/authService.js`) -> `GET /api/auth/me` -> `authAPI.getMe()` (`client/src/services/api.js`) -> `AuthContext.user.platformRole` (`client/src/context/AuthContext.jsx`) -> `useRole().canAccessAdminPortal` (`client/src/hooks/useRole.js`) -> `TopNavbar` "Admin Portal" `<Link to="/admin">` (`client/src/components/TopNavbar.jsx`) & `<ProtectedRoute allowedRoles={[...]} />` (`client/src/components/ProtectedRoute.jsx`).

2. **Active Institution Tenancy Context**
   - `InstitutionMembership.{institutionId, role, status}` (`server/src/modules/identity/models/InstitutionMembership.js`) -> `membershipService.getUserMemberships()` populating `institutionId` (`name, slug, institutionType, status`) -> `GET /api/users/me/memberships` -> `userAPI.getMyMemberships()` -> `AuthContext.memberships` + `rbac.institutionScopes` + `activeInstitutionId` (`client/src/context/AuthContext.jsx`) -> `AdminLayout` `<select>` switches `activeInstitutionId` in client state (`usePermission` / `useRole`). *(Backend `institutionContext` middleware in `server/src/middleware/institutionContext.js` also supports `X-Institution-Id` / `institutionId` params for server-side filtering — see Section 7 Item 16.)*

3. **External Coding Platform Profile Links**
   - `ExternalCodingPlatform.{platform, username, profileUrl, visibility, isVerified}` (`server/src/modules/identity/models/ExternalCodingPlatform.js`) -> `externalCodingPlatformService.formatDTO()` (runs lazy migration & checks visibility for public viewers) -> `GET /api/v1/profile/coding-platforms` / `POST /api/v1/profile/coding-platforms` -> `codingPlatformAPI.{listMine, create}()` -> `CodingProfilesSection` `profiles[]` state (`client/src/components/profile/CodingProfilesSection.jsx`) -> Platform card `<a>` link & visibility pill on `ProfilePage` and `CareerPassportPage`.

4. **Course Enrollment & Lesson Completion Progress**
   - `LearningProgress.{completedLessonIds, percent, lastLessonId}` (`server/src/modules/learning/models/LearningProgress.js`) -> `progressService.markLessonComplete()` (recalculates `percent` & promotes `Enrollment.status = 'completed'` at 100%) -> `PUT /api/v1/lessons/:lessonId/completion` -> `learningAPI.completeLesson(lessonId)` -> `CoursePlayerPage.progress` (`client/src/pages/learning/CoursePlayerPage.jsx`) -> Completion progress bar width `%` & lesson checkmarks in module sidebar.

5. **Targeted Assignment Creation & Notification Fan-Out**
   - `AssignmentCreatePage` form (`targetAudience.mode`, `batchName`, `studentIds`, `dueAt`, `maxScore`) (`client/src/pages/learning/AssignmentCreatePage.jsx`) -> `learningAPI.createAssignmentStandalone(payload)` -> `POST /api/v1/assignments` -> `assignmentService.createAssignment()` validates against `getEligibleStudentsForCourse()`, stores `Assignment`, calls `dispatchAssignmentNotifications()` -> bulk inserts `Notification` docs (`dedupeKey`, `actionUrl: '/assignments/:id'`) -> `TopNavbar` polls `notificationAPI.getUnreadCount()` & `notificationAPI.list()` and renders notification bell dropdown linking to `/assignments/:id`.

6. **Coding Submission Verdict & Hidden Case Redaction**
   - `CodingSubmission.{verdict, passedCount, totalCount, executionTimeMs, memoryKb, testResults}` (`server/src/modules/coding/models/Submission.js`) -> `judgingService.evaluateSubmission()` runs test cases (`Problem.testCases` with `select: false`) & writes result -> `submissionService.formatSubmissionDTO()` (strips `input`/`expectedOutput`/`actualOutput` where `testResults[i].isHidden === true`, omits `billingEvidence`) -> `POST /api/v1/coding/submissions` / `GET /api/v1/coding/submissions/:id` -> `codingAPI.submitSolution()` -> `ProblemWorkspacePage.executionResult` (`client/src/pages/coding/ProblemWorkspacePage.jsx`) -> Verdict badge, score counter, and per-case pass/fail cards.

7. **Platform Admin Quota & Discrepancy Inspection**
   - `ProviderUsage.{month, monthlyRuns, days, activeReservations}` & `ExecutionReservation` & `QuotaDiscrepancy` -> `quotaService.getQuotaSummary()` (`server/src/modules/coding/services/quotaService.js`) -> `GET /api/v1/coding/admin/quota` -> `codingAPI.getAdminQuota()` -> `AdminCodingQuotaPage` state (`client/src/pages/admin/AdminCodingQuotaPage.jsx`) -> Daily/monthly progress bars, active reservation table, and discrepancy resolve/sweep action buttons.

8. **Admin Verification of Tenant Documents**
   - `TenantDocument.{verificationStatus, rejectionReason, fileReference, verifiedBy}` (`server/src/models/tenantDocumentModel.js`) -> `adminInstitutionService.verifyDocument()` (`server/src/modules/rbac/services/adminInstitutionService.js`) -> `PATCH /api/v1/admin/documents/:documentId/verify` -> `adminAPI.verifyDocument()` -> `AdminDocumentsPage` / `AdminInstitutionDetailPage` -> Document status badge (`verified` / `rejected`) and rejection reason modal.

---

## 5. Sensitive Fields That MUST NEVER Appear in UI

| Model | Field(s) | Sensitivity Reason | Current Backend Protection | Audit Status / Risk |
| --- | --- | --- | --- | --- |
| `User` | `passwordHash` | Bcrypt password digest | `select: false`; explicitly stripped in `toSafeJSON()` | **Safe** (Never serialized in API DTOs) |
| `User` | `tokenVersion` | Session revocation generation counter | Stripped in `toSafeJSON()` & `adminUserService` projection | **Safe** (Verify no `.lean()` endpoint dumps raw `User` doc) |
| `User` | `authProviders[].providerUserId` | Third-party OAuth subject ID | Stripped in `authService.toSafeJSON()` | **Safe** for user routes; check `adminUserService` projections if raw user subdocs are returned |
| `RefreshSession` | `tokenHash`, `replacedByTokenHash`, `family` | Refresh token SHA-256 digests & rotation chain ID | `adminSecurityService` projects only `{ _id, userId, userAgent, ipAddress, createdAt, expiresAt, revokedAt }` | **Safe** |
| `VerificationToken` | `tokenHash`, `attempts`, `type`, `email` | Hashed OTP/reset token & brute-force attempt counter | Never returned by any controller or admin endpoint | **Safe** |
| `CodingProblem` | `testCases[]` (`input`, `expectedOutput`, `isHidden`) | Hidden grading suite; leaks answers if exposed to solvers | `select: false`; omitted by `formatPublicProblemDTO()` | **Safe for learners**; exposed ONLY on `/problems/:idOrSlug/manage` to authorized problem authors/admins |
| `CodingProblem` | `referenceSolutions` | Official reference solution code | `select: false`; omitted by `formatPublicProblemDTO()` | **Safe for learners**; exposed ONLY on `/manage` |
| `CodingSubmission` | `testResults[].{actualOutput, expectedOutput}` (when `isHidden: true`) | Exposes hidden test outputs | Masked by `submissionService` DTO formatter | **Safe** |
| `CodingSubmission` | `billingEvidence` (`dispatchToken`, `reservationId`) | Internal Judge0 call accounting & dispatch token | Omitted in learner submission DTO | **Safe** (Verify admin `coding/overview` does not return raw submissions) |
| `ProviderUsage` | `activeReservations[].dispatchToken` | Internal distributed lock / reservation idempotency key | Exposed only in coding quota admin endpoint? *[Verify `quotaService` activeReservations DTO if needed; restricted to `PLATFORM_ADMIN`]* | **Admin-Only Infra** |
| `ExecutionReservation` / `QuotaDiscrepancy` | `dispatchToken` | Internal execution lock token | Restricted to `PLATFORM_ADMIN` routes | **Admin-Only Infra** |
| `Question` | `correctAnswer`, `explanation` | Exam answer key & rationale | `select: false`; selected server-side only during `examService.submitAttempt()` | **Safe during active exam** (Returned inside `ExamEvaluation`/attempt result after submission when `showResultImmediately` or authorized) |
| `Assignment` | `notificationState.pendingPayload`, `targetAudience.studentIds` | Contains bulk recipient user IDs & internal retry payload | `assignmentService` masks or omits for students? *[See Section 7: `getAssignmentById` spreads `...assignment` via `.lean()`!]* | **⚠️ LOW/MEDIUM PRIVACY RISK**: `getAssignmentById` returns `...assignment.toObject()/lean()`, which includes `targetAudience.studentIds` and `notificationState.pendingPayload` to enrolled students! |
| Server Env / Secrets | `SMTP_PASS`, `GOOGLE_CLIENT_SECRET`, `GITHUB_CLIENT_SECRET`, `JWT_SECRET`, `RAPIDAPI_KEY` | Infrastructure & OAuth secrets | `adminSettingsService.getIntegrationsStatus()` returns only booleans (`configured: true/false`), never values | **Safe** |

---

## 6. Existing DB / API Fields Currently Not Displayed in UI

### 6.1 Identity & Account Lifecycle
- **`User`**: `lastActiveAt` (not rendered in `ProfilePage` or `AdminUsersPage`), `emailVerifiedAt` (not shown alongside `emailVerified`), `authProviders[].email` & `linkedAt` (UI only displays provider name / linked badge).
- **Password Reset Flow**: `POST /api/auth/forgot-password` and `POST /api/auth/reset-password` (+ `VerificationToken` `PASSWORD_RESET`) exist on backend and `emailService.js` emails `${frontendBase}/reset-password?token=...`, but **no frontend routes or pages exist** for `/forgot-password` or `/reset-password`.
- **Institution Invitation Acceptance**: `POST /api/institutions/:institutionId/memberships/accept` exists on backend, and `ProfilePage` tells users *"Invitations sent to your email appear here automatically"*, yet **no `acceptInvitation` API method or "Accept Invite" button exists** in `api.js` or `ProfilePage.jsx`!

### 6.2 Learning & Assessments
- **Question Banks & Exam Creation (Zero UI)**: `QuestionBank` (`POST/GET /question-banks`) and `Question` (`POST/GET /question-banks/:bankId/questions`, including `type`, `difficulty`, `tags`, `explanation`) and `POST /api/v1/exams` (`learningAPI.createExam` exists in `api.js`!) have **no frontend builder pages anywhere** in `client/src/pages/`.
- **`Exam` Fields Unused in UI**: `window.opensAt`, `window.closesAt`, `courseId`, `sections[].title`, `rules.shuffleQuestions`, `rules.showResultImmediately`.
- **`ExamAttempt` / `ExamEvaluation` Unused Route**: `learningAPI.getAttemptResult(attemptId)` (`GET /attempts/:attemptId/result`) is defined in `api.js` but **never called** by any page (`ExamPlayerPage` only shows inline result immediately from `submitAttempt` response).
- **`Course` / `Lesson` / `Enrollment` Fields Unused in UI**: `Course.tags`, `Course.instructors`, `Course.publishedAt`, `Course.slug` (edit); `Lesson.resources[]` (form creation/edit in `CourseBuilderPage` — `CourseBuilderPage` has no inputs for `resources[]`, and `PATCH /lessons/:lessonId` / `PATCH /courses/:courseId` have no UI edit flows); `Enrollment.batch` (used server-side for `BATCH` assignment targeting, but no UI exists to assign/edit a student's `batch` on `Enrollment`!).
- **`Assignment` Fields Unused in Student/List Views**: `Assignment.moduleId`, `Assignment.cancelledAt`, `Assignment.cancelledBy`.

### 6.3 Coding Module
- **`CodingProblem` Fields Missing in `ProblemBuilderPage`**: `memoryLimitMb` (schema `32..512`, backend accepts it, builder only renders `timeLimitSeconds`), `supportedLanguages` (no checkbox selector in builder; hardcodes default), `starterCode` (no per-language starter code editor in builder), `referenceSolutions` (no editor in builder), `sourceAttribution` (no input in builder), `sampleCases[].explanation` (displayed in `ProblemWorkspacePage`, missing input in `ProblemBuilderPage`), `stats.totalSubmissions` / `stats.acceptedSubmissions` (not displayed inside `ProblemWorkspacePage` header).

### 6.4 Admin & Legacy `mydv` Domain
- **`PlatformSetting` Fields Hidden in `AdminSettingsPage`**:
  - `defaultAccountPolicies.allowOAuthRegistration`
  - `defaultAccountPolicies.maxActiveSessionsPerUser`
  - `defaultAccountPolicies.sessionLifetimeDays`
  - `notificationSettings.securityAlertsEnabled`
  - `notificationSettings.adminDigestEnabled`
  - `updatedBy`
  - *(Note: `AdminSettingsPage` stores these in `settings` state from `GET /settings` and spreads `...settings` back in `PATCH /settings`, without exposing any form controls for them.)*
- **Legacy `mydv` Models & Endpoints (No UI)**:
  - All 34 routes across `/api/v1/tenants`, `/memberships`, `/document-types`, `/tenant-documents`, `/verification-history`, `/custom-fields`, `/custom-field-values` have **zero frontend API callers or UI pages** (`DocumentType` CRUD, `CustomField` & `CustomFieldValue` forms, `Tenant.address.*`, `Tenant.contactPhone`, `UserTenant.memberCode`).
  - `Institution.domains[]`, `Institution.logoUrl`, `Institution.createdBy` are omitted in `AdminInstitutionsPage` / `AdminInstitutionDetailPage` forms.

---

## 7. Incomplete, Uncertain, or Broken Data Mappings & Mismatched Bindings

The following issues were **directly verified** by cross-checking model schemas, backend services, `api.js`, and React JSX:

1. **[CRITICAL BUG] `ExamPlayerPage` Option Selection Uses `opt._id` Instead of `opt.id`**
   - **Files**: `server/src/modules/learning/models/Question.js` (L3–16: `optionSchema` sets `{ _id: false }` and defines `{ id: String, text: String }`) vs `client/src/pages/learning/ExamPlayerPage.jsx` (L335–355).
   - **Impact**: UI iterates `currentQ.options` and binds `key={opt._id}`, checks `answers[currentQ._id] === opt._id`, and calls `handleSelectOption(currentQ._id, opt._id)`. Because `opt._id` is `undefined`, clicking any option stores `undefined` and visually selects **all** options simultaneously!

2. **[CRITICAL BUG] `ExamPlayerPage` Hardcodes MCQ Badge & Reads `currentQ.points` Instead of `currentQ.marks`**
   - **Files**: `Question.js` (`type` enum `['MCQ', 'TRUE_FALSE', 'SHORT_ANSWER', 'CODING_REF']`, field `marks`) vs `ExamPlayerPage.jsx` (L324–326, L335).
   - **Impact**: Displays `{currentQ.points || 5} Pts` (`points` is always `undefined`, so every question displays `5 Pts` regardless of `Question.marks`), hardcodes `"Multiple Choice"` for every question type, and provides no text input for `SHORT_ANSWER` (`textAnswer`).

3. **[CRITICAL BUG] `CodingProgressPage` Treats `languageBreakdown` Array as Object Dictionary**
   - **Files**: `server/src/modules/coding/services/submissionService.js` (L368–371 returns `languageBreakdown: [{ language, submissions }]`) vs `client/src/pages/coding/CodingProgressPage.jsx` (L114–115, L169–173).
   - **Impact**: Page calls `Object.entries(languageBreakdown)` on an array, causing `lang` to render `"0"`, `"1"` (array indices) and `count` to be an object `{ language, submissions }` instead of a number (React crash or `[object Object]` rendering).

4. **[CRITICAL BUG] `CodingProgressPage` Verdict Name Mismatch (`COMPILATION_ERROR` vs `COMPILE_ERROR`)**
   - **Files**: `server/src/modules/coding/models/Submission.js` (`'COMPILE_ERROR'`) vs `CodingProgressPage.jsx` (L10 & L198: `'COMPILATION_ERROR'`).
   - **Impact**: Compilation error filter and badge styling never match backend submissions, and `OUTPUT_LIMIT_EXCEEDED`, `EXECUTION_INCOMPLETE`, `EXECUTION_UNCERTAIN`, `INTERNAL_ERROR` are missing from the page's verdict filter dropdown/map.

5. **[CRITICAL BUG] `adminInstitutionService` Reads/Writes Wrong Schema Fields on `DocumentVerificationHistory`**
   - **Files**: `server/src/models/documentVerificationHistoryModel.js` (schema has `tenantDocumentId, submissionVersion, fileReference, reviewerId, decision, reason, reviewedAt`) vs `server/src/modules/rbac/services/adminInstitutionService.js` (L219–224 queries `{ tenantId }` + `.populate('performedBy')`; L745–753 inserts `{ tenantDocumentId, tenantId, action, previousStatus, newStatus, performedBy, remarks }` and swallows validation error with `.catch(() => {})`) vs `client/src/pages/admin/AdminInstitutionDetailPage.jsx` (L651–659 renders `h.action`, `h.performedBy.name`, `h.remarks`).
   - **Impact**: Verification history writes silently fail Mongoose validation on every admin document decision, and `AdminInstitutionDetailPage` verification history timeline is permanently empty.

6. **[CRITICAL BUG] `adminModuleService` Queries Non-Existent Fields on `Exam` and `ExamAttempt`**
   - **Files**: `Exam.js` (`sections[].{questionRefs, marks}`, `status` enum `['draft', 'published', 'archived']`) & `ExamAttempt.js` (`status` enum `['in_progress', 'submitted', 'timed_out', 'abandoned']`) vs `server/src/modules/rbac/services/adminModuleService.js` (L169, L193–196, L235–236) vs `AdminModulesPages.jsx` (`AdminAssessmentsPage`, L352–372).
   - **Impact**: `adminModuleService` accesses `exam.questions` (non-existent -> `questionCount: 0`), `exam.totalMarks` (non-existent -> `0`), counts `ExamAttempt` with `{ status: 'graded' }` (`gradedCount: 0`; grading lives in `ExamEvaluation`), and allows `'closed'` status filter even though `Exam.status` has no `'closed'` enum value.

7. **[CRITICAL BUG] `adminDashboardService` Reads Non-Existent Fields on `ExecutionReservation` and `ProviderUsage`**
   - **Files**: `ExecutionReservation.js` (no `state` field; holds settled history) & `ProviderUsage.js` (`month`, `monthlyRuns`, `days[date].dailyRuns`) vs `server/src/modules/rbac/services/adminDashboardService.js` (L305–307 queries `ExecutionReservation.countDocuments({ state: ... })`; L338–344 reads `monthKey`, `monthlyUsed`, `dailyUsed`) vs `AdminOverviewPage.jsx`.
   - **Impact**: `activeReservations` KPI and `quotaSnapshot` numbers on `AdminOverviewPage` display `0` / stale fallbacks instead of live Judge0 usage (whereas `AdminCodingQuotaPage` uses `codingAPI.getAdminQuota()` -> `quotaService.js`, which reads the correct schema fields).

8. **[PRIVACY LEAK RISK] `Assignment` Internal Fields Exposed in `getAssignmentById` & `listMyAssignments`**
   - **Files**: `server/src/modules/learning/services/assignmentService.js` (L1108–1112, L1161–1164) & `Assignment.js`.
   - **Impact**: Spreading `.lean()` `assignment` directly returns `targetAudience.studentIds` (exposing which specific peer students were targeted) and `notificationState.pendingPayload` (containing all recipient user IDs if a prior notification dispatch failed) to regular student callers.

9. **[DEAD LINK / MISSING UI] Password Reset Flow Unimplemented in Frontend**
   - `emailService.js` sends password reset links to `${frontendBase}/reset-password?token=...`, and `POST /api/auth/forgot-password` + `POST /api/auth/reset-password` exist, yet `App.jsx` has no `/forgot-password` or `/reset-password` routes and `LoginPage` has no "Forgot password?" link.

10. **[MISSING WORKFLOW UI] Institution Invitation Acceptance Not Wired**
    - `POST /api/institutions/:institutionId/memberships/accept` exists in `institutionRoutes.js`, `ProfilePage.jsx` mentions incoming invitations, but neither `api.js` nor `ProfilePage.jsx` implements the accept action.

11. **[UNENFORCED CONFIG FLAGS] `PlatformSetting` Runtime Enforcement Missing**
    - `PlatformSetting` stores `maintenanceMode`, `registrationEnabled`, `emailVerificationRequired`, `featureFlags.*`, and `defaultAccountPolicies.*`, and `AdminSettingsPage` saves them, **but backend auth, course, exam, coding, and frontend route guards do not read or enforce these flags** (`CommunityPage` and `HackathonsPage` also remain static).

12. **[UNROUTED / MOCK PAGES] Static & Legacy Frontend Pages**
    - `CommunityPage.jsx` (`/community`) and `HackathonsPage.jsx` (`/hackathons`) render static hardcoded arrays with no backend models/APIs.
    - `CareerPassportPage.jsx` (`/career-passport`) blends live `user`/`codingProgress`/`externalCodingPlatforms` data with static placeholder certification/achievement blocks.
    - `AdminDashboardPage.jsx` is an obsolete unrouted legacy component (`App.jsx` routes `/admin/*` to `AdminLayout` + `pages/admin/*`), and it still references older `adminAPI` signatures.

13. **[UNUSED FRONTEND API METHODS & PARTIAL FILTERS]**
    - Exported client methods in `client/src/services/api.js` with no active UI callers: `learningAPI.createExam`, `learningAPI.getAttemptResult`, `learningAPI.getManagedAssignments`, `learningAPI.updateLesson`, `codingPlatformAPI.listForUser`, and legacy `adminAPI.{updateUserRole, updateUserStatus, inviteInstitutionMember, updateInstitutionMemberRole, updateInstitutionMemberStatus}` (left over from unrouted `AdminDashboardPage.jsx`). Conversely, `authAPI` omits `forgotPassword`/`resetPassword` methods entirely, and `AdminCodingPage` / `AdminAssessmentsPage` omit `scope` filter UI controls even though `adminModuleService` supports `scope` query params.

14. **[DUAL ROLE / TENANCY SYNC GAP] `Institution`/`InstitutionMembership` vs `Tenant`/`UserTenant`**
    - Two parallel tenant/membership schemas exist (`Institution`+`InstitutionMembership` with uppercase enums `UNIVERSITY`, `INSTITUTION_ADMIN`, `ACTIVE` vs `Tenant`+`UserTenant` with lowercase enums `university`, `tenant_admin`, `active`). `adminInstitutionService` bridges them solely by `slug` string match (`Institution.slug === Tenant.slug`); creating/updating a `Tenant` via `/api/v1/tenants` does not sync `Institution`, and vice versa.

15. **[LEGACY BACKEND CONTROLLER AUDIT NOTE — PARTIALLY VERIFIED]**
    - Route definitions and controller input contracts for the 7 legacy `mydv` resources (`tenantController`, `userTenantController`, `documentTypeController`, `tenantDocumentController`, `documentVerificationHistoryController`, `customFieldController`, `customFieldValueController`) were verified directly; their underlying `server/src/services/*Service.js` files were not read line-by-line beyond `documentVerificationHistory` & `tenantDocument` interactions in `adminInstitutionService`, and are flagged here as having no active UI consumer in `client/src/`.

16. **[MISSING TENANT HEADER PROPAGATION] `X-Institution-Id` Never Sent by Frontend**
    - Backend `server/src/middleware/institutionContext.js` reads `req.headers['x-institution-id']`, `req.params.institutionId`, or `req.query.institutionId`, and `codingAPI` accepts an optional `headers` argument, yet `client/src/services/api.js` and frontend coding/learning pages never pass `X-Institution-Id` from `AuthContext.activeInstitutionId`.
