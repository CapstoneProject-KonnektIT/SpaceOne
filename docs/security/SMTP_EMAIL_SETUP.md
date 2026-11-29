# SpaceOne — SMTP Email Delivery & OTP Verification Setup Guide

This guide explains how to configure Nodemailer SMTP email delivery for SpaceOne's 6-digit OTP email verification and password-reset flows in local development, local SMTP sandboxes, and Gmail App Password deployments.

> [!IMPORTANT]
> Never commit real SMTP credentials or App Passwords to Git. Always configure variables in your gitignored root `.env` file (templates are provided in [server/.env.example](../../server/.env.example) and [.env.example](../../.env.example)).

---

## 1. Required Environment Variables

Add the following variables to your local `.env`:

```dotenv
SMTP_HOST=
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=
SMTP_PASS=
SMTP_FROM_NAME=SpaceOne
SMTP_FROM_EMAIL=
```

| Variable | Required | Description |
|---|---|---|
| `SMTP_HOST` | Yes | Hostname of your SMTP relay (e.g., `smtp.gmail.com`, `sandbox.smtp.mailtrap.io`) |
| `SMTP_PORT` | Yes | Integer port (`465` for implicit TLS, `587` for STARTTLS, `2525` for Mailtrap) |
| `SMTP_SECURE` | Optional | `'true'` for port `465` (implicit TLS) or `'false'` for port `587` (STARTTLS). Defaults automatically to `true` on `465` and `false` otherwise |
| `SMTP_USER` | Yes | SMTP authentication username / email address |
| `SMTP_PASS` | Yes | SMTP authentication password or 16-character App Password (backend-only) |
| `SMTP_FROM_NAME` | Optional | Sender display name shown in recipient inboxes (defaults to `SpaceOne`) |
| `SMTP_FROM_EMAIL` | Yes | Verified sender email address (for Gmail SMTP, use the same address as `SMTP_USER`) |

---

## 2. Gmail App Password Setup (Step-by-Step)

Standard Gmail account passwords are rejected by Google's SMTP servers. To send real verification emails through a Gmail or Google Workspace account:

1. Sign in to [Google Account Security](https://myaccount.google.com/security).
2. Under **How you sign in to Google**, ensure **2-Step Verification** is turned **On**.
3. Open [Google App Passwords](https://myaccount.google.com/apppasswords) (or search **App passwords** inside your Google Account settings).
4. Enter an app name such as `SpaceOne Local Dev` and click **Create**.
5. Google will display a **16-character App Password**. Copy it (remove spaces) and configure `.env`:

### Option A — Implicit TLS on Port `465` (Recommended)
```dotenv
SMTP_HOST=smtp.gmail.com
SMTP_PORT=465
SMTP_SECURE=true
SMTP_USER=your-email@gmail.com
SMTP_PASS=your16charapppassword
SMTP_FROM_NAME=SpaceOne
SMTP_FROM_EMAIL=your-email@gmail.com
```

### Option B — STARTTLS on Port `587`
```dotenv
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=your-email@gmail.com
SMTP_PASS=your16charapppassword
SMTP_FROM_NAME=SpaceOne
SMTP_FROM_EMAIL=your-email@gmail.com
```

6. **Restart the SpaceOne backend server** (`nodemon` does not reload `.env` changes automatically until restarted).

---

## 3. Local SMTP Sandbox Testing (Without Sending External Mail)

For offline or sandboxed local testing without a real inbox:

### Option A — Mailpit / MailHog (Local Docker / Binary)
Run Mailpit locally (`docker run -d -p 1025:1025 -p 8025:8025 axllent/mailpit`) and set:
```dotenv
SMTP_HOST=127.0.0.1
SMTP_PORT=1025
SMTP_SECURE=false
SMTP_USER=spaceone-dev
SMTP_PASS=spaceone-dev
SMTP_FROM_NAME=SpaceOne
SMTP_FROM_EMAIL=no-reply@spaceone.local
```
Inspect captured SpaceOne HTML & plain-text OTP emails at `http://localhost:8025`.

### Option B — Mailtrap Email Sandbox
```dotenv
SMTP_HOST=sandbox.smtp.mailtrap.io
SMTP_PORT=2525
SMTP_SECURE=false
SMTP_USER=<your-mailtrap-inbox-user>
SMTP_PASS=<your-mailtrap-inbox-pass>
SMTP_FROM_NAME=SpaceOne
SMTP_FROM_EMAIL=no-reply@spaceone.edu
```

### Option C — Automated Mock-Transport Suite
Run the automated SMTP & OTP verification test suite (no external network or live credentials required):
```bash
npm --prefix server run test:smtp
```

---

## 4. Security Architecture Summary

- **CSPRNG 6-Digit OTP:** Generated server-side via Node `crypto.randomInt`.
- **Keyed HMAC-SHA256 Storage:** Plaintext OTPs are never stored in MongoDB, logged, or returned in API responses. `VerificationToken.hashOtp` binds each hash to `(purpose, userId, otp)` and compares hashes in constant time via `crypto.timingSafeEqual`.
- **Strict Lifecycle Controls:**
  - **Expiration:** 5 minutes (`300s`), backed by both active query checks, explicit expired-record cleanup, and a MongoDB TTL index (`expireAfterSeconds: 0`).
  - **Attempt Cap:** Maximum **5** verification attempts per OTP before automatic lockout (`429 OTP_MAX_ATTEMPTS`).
  - **Resend Cooldown & Invalidation:** **60-second** per-user resend cooldown (`429 OTP_RESEND_COOLDOWN` + `Retry-After` header); issuing a new OTP invalidates all prior unused OTPs.
  - **Rate Limiting:** IP-level (`express-rate-limit`) and per-account (`5` sends / `15m`) rate limits protect both OTP send and verify endpoints.
  - **Atomic Single-Use Verification:** Conditional MongoDB `findOneAndUpdate` (`usedAt: null`) prevents concurrent verification race conditions and replay attacks.
  - **Safe Registration Failure Handling:** If SMTP delivery fails during registration, unsent OTP tokens and half-created user records are rolled back cleanly so users are never left in an inconsistent state or falsely told an email was sent.
  - **OAuth Compatibility:** Verified Google and GitHub OAuth logins continue marking `isEmailVerified: true` directly on the unified SpaceOne `User` record without requiring a redundant OTP, while unverified GitHub emails remain rejected (`403 OAUTH_VERIFIED_EMAIL_REQUIRED`).
