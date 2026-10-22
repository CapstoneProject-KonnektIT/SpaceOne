# SpaceOne Architecture — Module 1: Identity, Authentication & User Management

## 1. Overview & Responsibilities

Module 1 serves as the central identity, authentication, and authorization backbone for **SpaceOne** (“All In One”). It manages:
- **Global User Accounts**: Independent, persistent accounts for all platform members.
- **Authentication Lifecycle**: Secure registration, login, token refresh with rotation, and session management.
- **Security Protections**: Bcryptjs password hashing, short-lived JWT access tokens, HttpOnly refresh cookies, token reuse detection, and rate limiting.
- **Authorization Framework**: Platform-level roles (`USER`, `PLATFORM_ADMIN`) and multi-tenant institution memberships (`STUDENT`, `TEACHER`, `INSTITUTION_ADMIN`).

---

## 2. Authentication Lifecycle

```
[Browser / Client]                                    [SpaceOne Backend]
        |                                                     |
        |--- 1. POST /api/auth/login (email, password) ------>| (verify hash)
        |<-- 2. HTTP 200 (access token + HttpOnly cookie) ----| (creates session in DB)
        |                                                     |
        |--- 3. GET /api/users/me (Bearer <access-token>) --->| (verifies JWT)
        |<-- 4. HTTP 200 (user profile data) -----------------|
        |                                                     |
     [Access token expires (15m)]                             |
        |                                                     |
        |--- 5. POST /api/auth/refresh (HttpOnly cookie) ---->| (hashes token)
        |                                                     | (verifies session & family)
        |                                                     | (rotates: marks old session used)
        |<-- 6. HTTP 200 (new access token + new cookie) -----| (creates new session)
        |                                                     |
        |--- 7. POST /api/auth/logout (HttpOnly cookie) ----->| (revokes DB session)
        |<-- 8. HTTP 200 (clears cookie) ---------------------|
```

### Refresh Token Rotation & Reuse Detection
- Every refresh token is stored as a **SHA-256 hash** in MongoDB (`RefreshSession` collection).
- When a refresh request is made, the current session is marked as `isRevoked: true` with `replacedByTokenHash = newHash`.
- **Reuse Detection**: If a revoked or already-replaced refresh token is received, the system recognizes a potential token theft and immediately revokes **all sessions belonging to that user's session family**.

---

## 3. Cookie & CORS Configuration

- **Refresh Token Storage**: Stored exclusively in an `HttpOnly`, `SameSite` cookie (`path: '/api/auth'`).
- **Access Token Storage**: Stored exclusively in client-side memory (`AuthContext`). It is never persisted to `localStorage` or `sessionStorage` to mitigate XSS vulnerabilities.
- **CORS**: Explicitly configured for `CLIENT_URL` (default: `http://localhost:5173`) with `credentials: true`.

---

## 4. How Future Modules Use Identity Middleware

Future business modules (Learning, Assessment, Coding, Hackathons, Social, Community, Recognition) can protect their endpoints by reusing the shared middlewares:

### A. Authentication Guard (`authenticate`)
Validates the caller's JWT access token and attaches the authenticated `req.user` model to the request object.
```javascript
const authenticate = require('../middleware/authMiddleware');

router.get('/courses', authenticate, courseController.listCourses);
```

### B. Platform Role Guard (`authorizePlatformRole`)
Restricts endpoints to specific platform-wide roles:
```javascript
const authenticate = require('../middleware/authMiddleware');
const { authorizePlatformRole } = require('../middleware/roleMiddleware');

router.post('/admin/system-settings', authenticate, authorizePlatformRole('PLATFORM_ADMIN'), adminController.updateSettings);
```

### C. Institution Role Guard (`authorizeInstitution`)
Verifies that the user has an **ACTIVE** membership in the specified institution (via `req.params.institutionId`) and matches the required membership role (or is a platform administrator):
```javascript
const authenticate = require('../middleware/authMiddleware');
const { authorizeInstitution } = require('../middleware/institutionAuthMiddleware');

// Only Teachers or Institution Admins can create exams for this institution
router.post(
  '/institutions/:institutionId/exams',
  authenticate,
  authorizeInstitution(['TEACHER', 'INSTITUTION_ADMIN']),
  examController.createExam
);
```

---

## 5. Known Limitations & Future Enhancements

- **Email Delivery & Verification**: Currently, `emailVerifiedAt` is supported in the schema and defaults to `null`. Production email transport (e.g. SendGrid / AWS SES) and activation token generation are reserved for future integration.
- **OAuth / Social Login**: Architecture is prepared for third-party OAuth providers, but not enabled in Module 1.
- **Password Reset Flow**: Secure in-app password changes are fully functional; forgotten password token delivery via email is planned for future phases.
