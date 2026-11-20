# SpaceOne API Specification — Module 1: Identity & User Management

## 1. Authentication Endpoints

### `POST /api/auth/register`
Creates a new global user account.
- **Auth Required:** No (Rate limited)
- **Request Body:**
  ```json
  {
    "name": "Jane Doe",
    "email": "jane@example.com",
    "password": "Password123!"
  }
  ```
- **Response (201 Created):**
  ```json
  {
    "success": true,
    "message": "User registered successfully",
    "data": {
      "user": {
        "_id": "6715f...",
        "name": "Jane Doe",
        "email": "jane@example.com",
        "platformRole": "USER",
        "status": "ACTIVE",
        "avatarUrl": "",
        "bio": ""
      },
      "accessToken": "eyJhbGci..."
    }
  }
  ```
- **Cookies:** Sets HttpOnly `refreshToken` cookie.

---

### `POST /api/auth/login`
Authenticates an existing user.
- **Auth Required:** No (Rate limited)
- **Request Body:**
  ```json
  {
    "email": "jane@example.com",
    "password": "Password123!"
  }
  ```
- **Response (200 OK):**
  ```json
  {
    "success": true,
    "message": "Login successful",
    "data": {
      "user": { ... },
      "accessToken": "eyJhbGci..."
    }
  }
  ```
- **Cookies:** Sets HttpOnly `refreshToken` cookie.

---

### `POST /api/auth/refresh`
Rotates the refresh token and returns a new access token.
- **Auth Required:** HttpOnly cookie (`refreshToken`)
- **Response (200 OK):**
  ```json
  {
    "success": true,
    "message": "Access token refreshed successfully",
    "data": {
      "accessToken": "eyJhbGci...",
      "user": { ... }
    }
  }
  ```

---

### `POST /api/auth/logout`
Revokes the current session and clears the cookie.
- **Auth Required:** No (uses refresh token cookie)
- **Response (200 OK):**
  ```json
  {
    "success": true,
    "message": "Logged out successfully"
  }
  ```

---

### `POST /api/auth/logout-all`
Revokes all active sessions across all devices for the authenticated user.
- **Auth Required:** Yes (Bearer Token)
- **Response (200 OK):**
  ```json
  {
    "success": true,
    "message": "Logged out from all sessions successfully"
  }
  ```

---

### `POST /api/auth/change-password`
Changes password with mandatory current password verification.
- **Auth Required:** Yes (Bearer Token)
- **Request Body:**
  ```json
  {
    "currentPassword": "OldPassword123!",
    "newPassword": "NewSecurePassword456!"
  }
  ```
- **Response (200 OK):**
  ```json
  {
    "success": true,
    "message": "Password changed successfully. All sessions have been logged out."
  }
  ```

---

## 2. User Profile Endpoints

### `GET /api/users/me`
Retrieves authenticated user profile.
- **Auth Required:** Yes (Bearer Token)
- **Response (200 OK):**
  ```json
  {
    "success": true,
    "data": {
      "user": {
        "_id": "6715f...",
        "name": "Jane Doe",
        "email": "jane@example.com",
        "platformRole": "USER",
        "status": "ACTIVE",
        "bio": "CS Student",
        "avatarUrl": ""
      }
    }
  }
  ```

---

### `PATCH /api/users/me`
Updates permitted user profile fields (`name`, `bio`, `avatarUrl`). Prevents mass assignment of email, role, or status.
- **Auth Required:** Yes (Bearer Token)
- **Request Body:**
  ```json
  {
    "name": "Jane Updated",
    "bio": "Software developer & student",
    "avatarUrl": "https://example.com/avatar.png"
  }
  ```
- **Response (200 OK):** Returns updated user object.

---

### `GET /api/users/me/memberships`
Retrieves all institution memberships for the current user.
- **Auth Required:** Yes (Bearer Token)
- **Response (200 OK):**
  ```json
  {
    "success": true,
    "data": {
      "memberships": [
        {
          "_id": "6715g...",
          "role": "STUDENT",
          "status": "ACTIVE",
          "institutionId": {
            "_id": "6715h...",
            "name": "MIT",
            "slug": "mit",
            "institutionType": "UNIVERSITY"
          }
        }
      ]
    }
  }
  ```

---

## 3. Institution & Membership Endpoints

### `POST /api/institutions`
Creates an institution.
- **Auth Required:** Yes (`PLATFORM_ADMIN` only)
- **Request Body:**
  ```json
  {
    "name": "Stanford University",
    "slug": "stanford-university",
    "institutionType": "UNIVERSITY"
  }
  ```

---

### `GET /api/institutions/:institutionId`
Retrieves institution profile.
- **Auth Required:** Yes

---

### `GET /api/institutions/:institutionId/memberships/me`
Retrieves caller's membership status in the given institution.
- **Auth Required:** Yes

---

### `POST /api/institutions/:institutionId/memberships/invite`
Extends an invitation to a registered user.
- **Auth Required:** Yes (`INSTITUTION_ADMIN` or `PLATFORM_ADMIN`)
- **Request Body:**
  ```json
  {
    "email": "student@example.com",
    "role": "STUDENT"
  }
  ```

---

### `POST /api/institutions/:institutionId/memberships/accept`
Accepts a pending invitation.
- **Auth Required:** Yes (User must match invitation)

---

### `PATCH /api/institutions/:institutionId/memberships/:membershipId/status`
Updates membership lifecycle (e.g., graduation/`COMPLETED`, `SUSPENDED`, `REMOVED`).
- **Auth Required:** Yes (`INSTITUTION_ADMIN` or `PLATFORM_ADMIN`)
- **Request Body:**
  ```json
  {
    "status": "COMPLETED"
  }
  ```
- **Crucial Rule:** Updating or completing a membership never alters or deletes the user's global SpaceOne account.
