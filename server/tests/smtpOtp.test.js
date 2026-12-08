const { describe, it, before, after, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const supertest = require('supertest');
const { resolveTestDbUri } = require('./helpers/testDbUri');

const TEST_DB_URI = resolveTestDbUri('smtp_otp');

process.env.NODE_ENV = 'test';
process.env.JWT_ACCESS_SECRET = 'test-jwt-secret-min-32-chars-for-testing';
process.env.GOOGLE_CLIENT_ID = 'test-google-client-id.apps.googleusercontent.com';
process.env.GOOGLE_CLIENT_SECRET = 'test-google-client-secret';
process.env.GOOGLE_CALLBACK_URL = 'http://localhost:5000/api/v1/auth/google/callback';
process.env.GITHUB_CLIENT_ID = 'test-github-client-id';
process.env.GITHUB_CLIENT_SECRET = 'test-github-client-secret';
process.env.GITHUB_CALLBACK_URL = 'http://localhost:5000/api/v1/auth/github/callback';

const app = require('../src/app');
const request = supertest(app);

const { User, VerificationToken, RefreshSession } = require('../src/models');
const emailService = require('../src/modules/identity/services/emailService');
const notificationsEmailService = require('../src/modules/notifications/services/emailService');
const emailTemplates = require('../src/modules/notifications/templates');
const authService = require('../src/modules/identity/services/authService');
const oauthService = require('../src/modules/identity/services/oauthService');
const AuditLog = require('../src/modules/rbac/models/AuditLog');

const extractSixDigitOtp = (mail) => {
  const match = String(mail?.text || '').match(/\b(\d{6})\b/);
  return match ? match[1] : null;
};

describe('SMTP Email Delivery & Hashed 6-Digit OTP Verification Suite', () => {
  before(async () => {
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }
    await mongoose.connect(TEST_DB_URI);
    await mongoose.connection.db.dropDatabase();
  });

  beforeEach(async () => {
    emailService.resetMailTransport();
    oauthService.resetOAuthTransport();
    authService.clearAccountOtpRateTracking();
    await User.deleteMany({});
    await VerificationToken.deleteMany({});
    await RefreshSession.deleteMany({});
    if (AuditLog) {
      await AuditLog.collection.deleteMany({});
    }
  });

  afterEach(() => {
    emailService.resetMailTransport();
    oauthService.resetOAuthTransport();
    authService.clearAccountOtpRateTracking();
  });

  after(async () => {
    emailService.resetMailTransport();
    oauthService.resetOAuthTransport();
    await mongoose.connection.db.dropDatabase();
    await mongoose.disconnect();
  });

  it('1. Validates SMTP environment configuration strictly and rejects missing or malformed variables', () => {
    assert.throws(
      () => emailService.getSmtpConfig({ rawEnv: {} }),
      (err) => err.statusCode === 503 && err.code === 'SMTP_NOT_CONFIGURED'
    );

    assert.throws(
      () =>
        emailService.getSmtpConfig({
          rawEnv: {
            SMTP_HOST: 'smtp.gmail.com',
            SMTP_PORT: '99999',
            SMTP_USER: 'mailer@example.com',
            SMTP_PASS: 'app-pass-secret',
            SMTP_FROM_EMAIL: 'mailer@example.com'
          }
        }),
      (err) => err.statusCode === 503 && err.code === 'SMTP_INVALID_CONFIG'
    );

    assert.throws(
      () =>
        emailService.getSmtpConfig({
          rawEnv: {
            SMTP_HOST: 'smtp.gmail.com',
            SMTP_PORT: '587',
            SMTP_SECURE: 'invalid-bool',
            SMTP_USER: 'mailer@example.com',
            SMTP_PASS: 'app-pass-secret',
            SMTP_FROM_EMAIL: 'mailer@example.com'
          }
        }),
      (err) => err.statusCode === 503 && err.code === 'SMTP_INVALID_CONFIG'
    );

    assert.throws(
      () =>
        emailService.getSmtpConfig({
          rawEnv: {
            SMTP_HOST: 'smtp.gmail.com',
            SMTP_PORT: '587',
            SMTP_USER: 'mailer@example.com',
            SMTP_PASS: 'app-pass-secret',
            SMTP_FROM_EMAIL: 'not-an-email'
          }
        }),
      (err) => err.statusCode === 503 && err.code === 'SMTP_INVALID_CONFIG'
    );

    const validTls = emailService.getSmtpConfig({
      rawEnv: {
        SMTP_HOST: 'smtp.gmail.com',
        SMTP_PORT: '465',
        SMTP_SECURE: 'true',
        SMTP_USER: 'mailer@example.com',
        SMTP_PASS: 'sixteen-char-pass',
        SMTP_FROM_NAME: 'SpaceOne Security',
        SMTP_FROM_EMAIL: 'no-reply@spaceone.edu'
      }
    });
    assert.equal(validTls.host, 'smtp.gmail.com');
    assert.equal(validTls.port, 465);
    assert.equal(validTls.secure, true);
    assert.equal(validTls.formattedFrom, '"SpaceOne Security" <no-reply@spaceone.edu>');
  });

  it('2. Verifies SMTP connection, renders branded HTML + plain-text OTP template safely, and redacts SMTP failures', async () => {
    const sentMessages = [];
    let verifyCalled = false;

    emailService.setMailTransport({
      async verify() {
        verifyCalled = true;
        return true;
      },
      async sendMail(mail) {
        sentMessages.push(mail);
        return { messageId: '<msg-otp-1@spaceone.edu>' };
      }
    });

    const connRes = await emailService.verifySmtpConnection();
    assert.equal(connRes.ok, true);
    assert.equal(verifyCalled, true);

    const sendRes = await emailService.sendVerificationOtpEmail({
      to: 'student@spaceone.edu',
      name: 'Alex <script>alert(1)</script>',
      otp: '482915',
      expiresInMinutes: 5,
      rawEnv: {
        SMTP_FROM_NAME: 'SpaceOne',
        SMTP_FROM_EMAIL: 'verify@spaceone.edu'
      }
    });

    assert.equal(sendRes.sent, true);
    assert.equal(sendRes.messageId, '<msg-otp-1@spaceone.edu>');
    assert.equal(sentMessages.length, 1);

    const mail = sentMessages[0];
    assert.equal(mail.to, 'student@spaceone.edu');
    assert.ok(mail.subject.includes('SpaceOne'));
    assert.ok(mail.html.includes('SpaceOne'));
    assert.ok(mail.html.includes('Email Verification'));
    assert.ok(mail.html.includes('482915'));
    assert.ok(mail.html.includes('5 minutes'));
    assert.ok(mail.html.includes('safely ignore this email'));
    assert.ok(mail.html.includes('&lt;script&gt;alert(1)&lt;/script&gt;'));
    assert.ok(!mail.html.includes('<script>alert(1)</script>'));
    assert.ok(mail.text.includes('482915'));
    assert.ok(mail.text.includes('5 minutes'));
    assert.ok(mail.text.includes('ignore this email'));

    // Connection failure & secret redaction check
    emailService.setMailTransport({
      async verify() {
        throw new Error('535 Authentication failed for secretPass999');
      },
      async sendMail() {
        throw new Error('Connection reset while sending 482915 with secretPass999');
      }
    });

    await assert.rejects(
      () => emailService.verifySmtpConnection(),
      (err) =>
        err.statusCode === 502 &&
        err.code === 'SMTP_CONNECTION_FAILED' &&
        !err.message.includes('secretPass999')
    );

    await assert.rejects(
      () =>
        emailService.sendVerificationOtpEmail({
          to: 'student@spaceone.edu',
          name: 'Alex',
          otp: '482915'
        }),
      (err) =>
        err.statusCode === 502 &&
        err.code === 'EMAIL_DELIVERY_FAILED' &&
        !err.message.includes('482915') &&
        !err.message.includes('secretPass999')
    );
  });

  it('3. Registers unverified user, hashes OTP in DB without plaintext exposure, and verifies via 6-digit OTP', async () => {
    const outbox = [];
    emailService.setMailTransport(async (mail) => {
      outbox.push(mail);
      return { messageId: '<reg-otp@spaceone.edu>' };
    });

    const regRes = await request.post('/api/v1/auth/register').send({
      name: 'Nadia Learner',
      email: 'nadia@spaceone.edu',
      password: 'Password123!'
    });

    assert.equal(regRes.status, 201);
    assert.equal(regRes.body.success, true);
    assert.equal(regRes.body.data.requiresEmailVerification, true);
    assert.equal(regRes.body.data.verificationEmailSent, true);
    assert.equal(regRes.body.data.verificationExpiresInSeconds, 300);
    assert.equal(regRes.body.data.resendCooldownSeconds, 60);
    assert.equal(regRes.body.data.user.isEmailVerified, false);

    // Ensure OTP is NEVER leaked in registration HTTP payload
    assert.equal(outbox.length, 1);
    const otp = extractSixDigitOtp(outbox[0]);
    assert.match(otp, /^\d{6}$/);
    assert.ok(!JSON.stringify(regRes.body).includes(otp));

    // Verify DB stores keyed HMAC hash, never plaintext OTP, with 5-minute expiry
    const userDoc = await User.findOne({ email: 'nadia@spaceone.edu' });
    const tokenDoc = await VerificationToken.findOne({
      userId: userDoc._id,
      purpose: 'EMAIL_VERIFICATION'
    });
    assert.ok(tokenDoc);
    assert.notEqual(tokenDoc.tokenHash, otp);
    assert.match(tokenDoc.tokenHash, /^[a-f0-9]{64}$/);
    assert.equal(
      tokenDoc.tokenHash,
      VerificationToken.hashOtp(userDoc._id, 'EMAIL_VERIFICATION', otp)
    );
    const otherUserId = new mongoose.Types.ObjectId();
    assert.notEqual(
      tokenDoc.tokenHash,
      VerificationToken.hashOtp(otherUserId, 'EMAIL_VERIFICATION', otp)
    );
    const ttlMs = tokenDoc.expiresAt.getTime() - tokenDoc.createdAt.getTime();
    assert.ok(ttlMs >= 295000 && ttlMs <= 305000);

    // Submit valid OTP -> marks isEmailVerified = true
    const verifyRes = await request
      .post('/api/v1/auth/verify-email')
      .set('Authorization', `Bearer ${regRes.body.data.accessToken}`)
      .send({ otp });

    assert.equal(verifyRes.status, 200);
    assert.equal(verifyRes.body.data.user.isEmailVerified, true);
    assert.ok(verifyRes.body.data.user.emailVerifiedAt);

    // Requesting verification again when already verified is idempotent and sends no email
    const repeatReq = await request
      .post('/api/v1/auth/request-email-verification')
      .set('Authorization', `Bearer ${regRes.body.data.accessToken}`)
      .send({});
    assert.equal(repeatReq.status, 200);
    assert.equal(repeatReq.body.data.alreadyVerified, true);
    assert.equal(repeatReq.body.data.sent, false);
    assert.equal(outbox.length, 1);
  });

  it('4. Handles SMTP delivery failure safely during registration without leaving inconsistent half-created accounts', async () => {
    emailService.setMailTransport(async () => {
      throw new Error('ECONNREFUSED 127.0.0.1:587');
    });

    const failedReg = await request.post('/api/v1/auth/register').send({
      name: 'Rollback User',
      email: 'rollback@spaceone.edu',
      password: 'Password123!'
    });

    assert.equal(failedReg.status, 502);
    assert.equal(failedReg.body.success, false);
    assert.equal(failedReg.body.code, 'EMAIL_DELIVERY_FAILED');

    // User and unsent OTP were cleanly rolled back so retry works idempotently once SMTP recovers
    assert.equal(await User.countDocuments({ email: 'rollback@spaceone.edu' }), 0);
    assert.equal(await VerificationToken.countDocuments({}), 0);

    const delivered = [];
    emailService.setMailTransport(async (mail) => {
      delivered.push(mail);
      return { messageId: '<recovered@spaceone.edu>' };
    });

    const retryReg = await request.post('/api/v1/auth/register').send({
      name: 'Rollback User',
      email: 'rollback@spaceone.edu',
      password: 'Password123!'
    });
    assert.equal(retryReg.status, 201);
    assert.equal(retryReg.body.data.verificationEmailSent, true);
    assert.equal(delivered.length, 1);
  });

  it('5. Enforces incorrect OTP tracking, maximum 5 attempts, and 5-minute OTP expiration', async () => {
    const outbox = [];
    emailService.setMailTransport(async (mail) => {
      outbox.push(mail);
      return { messageId: '<attempts@spaceone.edu>' };
    });

    const regRes = await request.post('/api/v1/auth/register').send({
      name: 'Attempt User',
      email: 'attempts@spaceone.edu',
      password: 'Password123!'
    });
    const accessToken = regRes.body.data.accessToken;
    const realOtp = extractSixDigitOtp(outbox[0]);
    const wrongOtp = realOtp === '111111' ? '222222' : '111111';

    // Attempts 1..4 return 400 OTP_INVALID with decremented attemptsRemaining
    for (let expectedRemaining = 4; expectedRemaining >= 1; expectedRemaining -= 1) {
      const badRes = await request
        .post('/api/v1/auth/verify-email')
        .set('Authorization', `Bearer ${accessToken}`)
        .send({ otp: wrongOtp });
      assert.equal(badRes.status, 400);
      assert.equal(badRes.body.code, 'OTP_INVALID');
      assert.equal(badRes.body.attemptsRemaining, expectedRemaining);
    }

    // 5th wrong attempt hits OTP_MAX_ATTEMPTS (429) with 0 remaining
    const fifthBad = await request
      .post('/api/v1/auth/verify-email')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ otp: wrongOtp });
    assert.equal(fifthBad.status, 429);
    assert.equal(fifthBad.body.code, 'OTP_MAX_ATTEMPTS');
    assert.equal(fifthBad.body.attemptsRemaining, 0);

    // Even the real OTP is now rejected once maxAttempts (5) is exhausted
    const sixthWithReal = await request
      .post('/api/v1/auth/verify-email')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ otp: realOtp });
    assert.equal(sixthWithReal.status, 429);
    assert.equal(sixthWithReal.body.code, 'OTP_MAX_ATTEMPTS');

    const unverifiedUser = await User.findOne({ email: 'attempts@spaceone.edu' });
    assert.equal(unverifiedUser.isEmailVerified, false);

    // Test 5-minute expiration on a second user
    const expReg = await request.post('/api/v1/auth/register').send({
      name: 'Expired User',
      email: 'expired@spaceone.edu',
      password: 'Password123!'
    });
    const expOtp = extractSixDigitOtp(outbox[1]);
    const expUser = await User.findOne({ email: 'expired@spaceone.edu' });

    await VerificationToken.updateMany(
      { userId: expUser._id, purpose: 'EMAIL_VERIFICATION' },
      {
        $set: {
          expiresAt: new Date(Date.now() - 10 * 1000),
          lastSentAt: new Date(Date.now() - 65 * 1000)
        }
      }
    );

    const expiredAttempt = await request
      .post('/api/v1/auth/verify-email')
      .set('Authorization', `Bearer ${expReg.body.data.accessToken}`)
      .send({ otp: expOtp });
    assert.equal(expiredAttempt.status, 400);
    assert.equal(expiredAttempt.body.code, 'OTP_EXPIRED');

    // Requesting a new OTP cleans up the expired OTP record and issues a fresh valid one
    const resendRes = await request
      .post('/api/v1/auth/request-email-verification')
      .set('Authorization', `Bearer ${expReg.body.data.accessToken}`)
      .send({});
    assert.equal(resendRes.status, 200);
    assert.equal(
      await VerificationToken.countDocuments({
        userId: expUser._id,
        expiresAt: { $lte: new Date() }
      }),
      0
    );
  });

  it('6. Enforces 60-second resend cooldown, invalidates prior OTPs on resend, and enforces per-account rate limit', async () => {
    const outbox = [];
    emailService.setMailTransport(async (mail) => {
      outbox.push(mail);
      return { messageId: `<cooldown-${outbox.length}@spaceone.edu>` };
    });

    const regRes = await request.post('/api/v1/auth/register').send({
      name: 'Cooldown User',
      email: 'cooldown@spaceone.edu',
      password: 'Password123!'
    });
    const token = regRes.body.data.accessToken;
    const firstOtp = extractSixDigitOtp(outbox[0]);

    // Immediate resend within 60s must fail with 429 OTP_RESEND_COOLDOWN + retryAfterSeconds
    const earlyResend = await request
      .post('/api/v1/auth/request-email-verification')
      .set('Authorization', `Bearer ${token}`)
      .send({});
    assert.equal(earlyResend.status, 429);
    assert.equal(earlyResend.body.code, 'OTP_RESEND_COOLDOWN');
    assert.ok(earlyResend.body.retryAfterSeconds > 0 && earlyResend.body.retryAfterSeconds <= 60);
    assert.ok(earlyResend.headers['retry-after']);

    // Simulate 61 seconds elapsed -> resend succeeds and invalidates firstOtp
    const userDoc = await User.findOne({ email: 'cooldown@spaceone.edu' });
    await VerificationToken.updateMany(
      { userId: userDoc._id, purpose: 'EMAIL_VERIFICATION' },
      { $set: { lastSentAt: new Date(Date.now() - 61 * 1000) } }
    );

    const validResend = await request
      .post('/api/v1/auth/request-email-verification')
      .set('Authorization', `Bearer ${token}`)
      .send({});
    assert.equal(validResend.status, 200);
    assert.equal(outbox.length, 2);
    const secondOtp = extractSixDigitOtp(outbox[1]);

    if (firstOtp !== secondOtp) {
      const oldOtpTry = await request
        .post('/api/v1/auth/verify-email')
        .set('Authorization', `Bearer ${token}`)
        .send({ otp: firstOtp });
      assert.equal(oldOtpTry.status, 400);
    }

    // Exhaust remaining per-account 15-minute send quota (max 5 sends per 15m; 2 already sent)
    for (let i = 0; i < 3; i += 1) {
      await VerificationToken.updateMany(
        { userId: userDoc._id, purpose: 'EMAIL_VERIFICATION' },
        { $set: { lastSentAt: new Date(Date.now() - 61 * 1000) } }
      );
      const okSend = await request
        .post('/api/v1/auth/request-email-verification')
        .set('Authorization', `Bearer ${token}`)
        .send({});
      assert.equal(okSend.status, 200);
    }

    await VerificationToken.updateMany(
      { userId: userDoc._id, purpose: 'EMAIL_VERIFICATION' },
      { $set: { lastSentAt: new Date(Date.now() - 61 * 1000) } }
    );
    const rateLimited = await request
      .post('/api/v1/auth/request-email-verification')
      .set('Authorization', `Bearer ${token}`)
      .send({});
    assert.equal(rateLimited.status, 429);
    assert.equal(rateLimited.body.code, 'OTP_ACCOUNT_RATE_LIMITED');

    // Latest issued OTP still verifies cleanly
    const latestOtp = extractSixDigitOtp(outbox[outbox.length - 1]);
    const finalVerify = await request
      .post('/api/v1/auth/verify-email')
      .set('Authorization', `Bearer ${token}`)
      .send({ otp: latestOtp });
    assert.equal(finalVerify.status, 200);
    assert.equal(finalVerify.body.data.user.isEmailVerified, true);
  });

  it('7. Prevents concurrent OTP verification races and blocks reused OTP replay', async () => {
    const outbox = [];
    emailService.setMailTransport(async (mail) => {
      outbox.push(mail);
      return { messageId: '<race@spaceone.edu>' };
    });

    const regRes = await request.post('/api/v1/auth/register').send({
      name: 'Concurrent User',
      email: 'concurrent@spaceone.edu',
      password: 'Password123!'
    });
    const token = regRes.body.data.accessToken;
    const otp = extractSixDigitOtp(outbox[0]);

    // Fire 3 simultaneous verification requests with the same valid OTP
    const results = await Promise.all([
      request.post('/api/v1/auth/verify-email').set('Authorization', `Bearer ${token}`).send({ otp }),
      request.post('/api/v1/auth/verify-email').set('Authorization', `Bearer ${token}`).send({ otp }),
      request.post('/api/v1/auth/verify-email').set('Authorization', `Bearer ${token}`).send({ otp })
    ]);

    const successes = results.filter((r) => r.status === 200);
    const rejections = results.filter((r) => r.status === 400);

    assert.equal(successes.length, 1);
    assert.equal(rejections.length, 2);
    for (const rej of rejections) {
      assert.equal(rej.body.code, 'OTP_ALREADY_USED');
    }

    // Sequential replay after verification also fails with 400 OTP_ALREADY_USED
    const replay = await request
      .post('/api/v1/auth/verify-email')
      .set('Authorization', `Bearer ${token}`)
      .send({ otp });
    assert.equal(replay.status, 400);
    assert.equal(replay.body.code, 'OTP_ALREADY_USED');
  });

  it('8. Preserves Google & GitHub OAuth verified-email bypass without requiring second OTP and rejects unverified GitHub email', async () => {
    const outbox = [];
    emailService.setMailTransport(async (mail) => {
      outbox.push(mail);
      return { messageId: '<oauth-compat@spaceone.edu>' };
    });

    // Google OAuth verified user signs in directly with isEmailVerified=true and 0 OTP emails sent
    const gStart = await request.get('/api/v1/auth/google');
    const gPayload = oauthService.verifyOAuthState({
      state: gStart.body.data.state,
      expectedProvider: 'google'
    });
    oauthService.setOAuthTransport(async ({ operation }) => {
      if (operation === 'google_exchange_code') return { id_token: 'g-verified-id' };
      return {
        iss: 'https://accounts.google.com',
        aud: process.env.GOOGLE_CLIENT_ID,
        exp: Math.floor(Date.now() / 1000) + 3600,
        nonce: gPayload.nonce,
        sub: 'google-otp-compat-1',
        email: 'gverified@spaceone.edu',
        email_verified: true,
        name: 'Google Verified'
      };
    });

    const gLogin = await request
      .post('/api/v1/auth/google/callback')
      .send({ code: 'g-code', state: gStart.body.data.state });
    assert.equal(gLogin.status, 200);
    assert.equal(gLogin.body.data.user.isEmailVerified, true);
    assert.equal(outbox.length, 0);

    // GitHub account with unverified email is still blocked (never marked verified)
    const ghStart = await request.get('/api/v1/auth/github');
    oauthService.setOAuthTransport(async ({ operation }) => {
      if (operation === 'github_exchange_code') return { access_token: 'gh-unv-tok' };
      if (operation === 'github_get_user') return { id: 445566, login: 'unv_gh', name: 'Unverified GH' };
      return [{ email: 'unverified.gh@spaceone.edu', verified: false, primary: true }];
    });

    const ghBlocked = await request
      .post('/api/v1/auth/github/callback')
      .send({ code: 'gh-unv-code', state: ghStart.body.data.state });
    assert.equal(ghBlocked.status, 403);
    assert.equal(ghBlocked.body.code, 'OAUTH_VERIFIED_EMAIL_REQUIRED');
    assert.equal(await User.findOne({ email: 'unverified.gh@spaceone.edu' }), null);
  });

  it('9. Enforces Express IP-based and per-account OTP rate-limit middlewares cleanly', async () => {
    process.env.REQUIRE_STRICT_RATE_LIMIT_IN_TEST = 'true';
    try {
      let sawAllowedSend = false;
      let sendBlockedRes = null;
      for (let i = 0; i < 15; i += 1) {
        const res = await request
          .post('/api/v1/auth/request-email-verification')
          .send({ email: `ipprobe-${i}@spaceone.edu` });
        if (res.status === 200) {
          sawAllowedSend = true;
        } else {
          sendBlockedRes = res;
          break;
        }
      }
      assert.equal(sawAllowedSend, true);
      assert.ok(sendBlockedRes);
      assert.equal(sendBlockedRes.status, 429);
      assert.equal(sendBlockedRes.body.code, 'OTP_RATE_LIMITED');

      let verifyBlockedRes = null;
      for (let i = 0; i < 22; i += 1) {
        const res = await request
          .post('/api/v1/auth/verify-email')
          .send({ email: 'verifyprobe@spaceone.edu', otp: '123456' });
        if (res.status === 429) {
          verifyBlockedRes = res;
          break;
        }
        assert.equal(res.status, 400);
      }
      assert.ok(verifyBlockedRes);
      assert.equal(verifyBlockedRes.status, 429);
      assert.equal(verifyBlockedRes.body.code, 'OTP_VERIFY_RATE_LIMITED');
    } finally {
      delete process.env.REQUIRE_STRICT_RATE_LIMIT_IN_TEST;
    }
  });

  it('10. Renders clean white-canvas SpaceOne branding, first-name greeting, actual OTP, concurrent duplicate send guard, and reusable transactional templates', async () => {
    const outbox = [];
    emailService.setMailTransport(async (mail) => {
      await new Promise((resolve) => setTimeout(resolve, 40));
      outbox.push(mail);
      return { messageId: `<branded-${outbox.length}@spaceone.edu>` };
    });

    // Registration sends branded SpaceOne email with user's first name, All In One tagline, heading, and actual OTP
    const regRes = await request.post('/api/v1/auth/register').send({
      name: 'Priyanshu Sharma',
      email: 'priyanshu.template@spaceone.edu',
      password: 'Password123!'
    });
    assert.equal(regRes.status, 201);
    assert.equal(outbox.length, 1);

    const regMail = outbox[0];
    const otp = extractSixDigitOtp(regMail);
    assert.match(otp, /^\d{6}$/);
    assert.equal(regMail.subject, 'Verify your SpaceOne email address');
    assert.ok(regMail.html.includes('SpaceOne'));
    assert.ok(regMail.html.includes('All In One'));
    assert.ok(regMail.html.includes('Verify your email'));
    assert.ok(regMail.html.includes('Hi <strong style="color:#202124;">Priyanshu</strong>'));
    assert.ok(regMail.html.includes(otp));
    assert.ok(regMail.html.includes('5 minutes'));
    assert.ok(regMail.html.includes('safely ignore this email'));
    assert.ok(regMail.html.includes('Never share your verification code with anyone'));
    assert.ok(regMail.html.includes('#F8F9FA')); // clean neutral outer canvas
    assert.ok(regMail.html.includes('#FFFFFF')); // crisp white card container
    assert.ok(!regMail.html.includes('<script')); // no JS dependency
    assert.ok(!regMail.html.includes('<link ')); // no external stylesheet
    assert.ok(!regMail.html.includes('<img ')); // no broken external image dependency
    assert.ok(regMail.text.includes('Hi Priyanshu,'));
    assert.ok(regMail.text.includes(otp));
    assert.ok(regMail.text.includes('SpaceOne — All In One'));

    // Concurrent duplicate resend requests send ONLY ONE email
    const userDoc = await User.findOne({ email: 'priyanshu.template@spaceone.edu' });
    await VerificationToken.updateMany(
      { userId: userDoc._id, purpose: 'EMAIL_VERIFICATION' },
      { $set: { lastSentAt: new Date(Date.now() - 65 * 1000) } }
    );
    const [r1, r2] = await Promise.all([
      request
        .post('/api/v1/auth/request-email-verification')
        .set('Authorization', `Bearer ${regRes.body.data.accessToken}`)
        .send({}),
      request
        .post('/api/v1/auth/request-email-verification')
        .set('Authorization', `Bearer ${regRes.body.data.accessToken}`)
        .send({})
    ]);
    const statuses = [r1.status, r2.status].sort();
    assert.deepEqual(statuses, [200, 429]);
    assert.equal(outbox.length, 2);
    assert.ok(outbox[1].html.includes('Verify your email'));

    // Password reset & reusable transactional templates send through the same single SMTP service
    const resetRes = await emailService.sendPasswordResetEmail({
      to: 'priyanshu.template@spaceone.edu',
      userName: 'Priyanshu Sharma',
      resetToken: 'reset-tok-xyz',
      expiryMinutes: 30
    });
    assert.equal(resetRes.sent, true);
    assert.equal(outbox.length, 3);
    assert.ok(outbox[2].html.includes('Reset Your Password'));
    assert.ok(outbox[2].html.includes('30 minutes'));
    assert.ok(outbox[2].html.includes('All In One'));

    // Additional reusable templates (password changed, institution invite, assignment published)
    const pwChanged = emailTemplates.buildPasswordChangedTemplate({ userName: 'Priyanshu Sharma' });
    assert.ok(pwChanged.html.includes('Password Changed') && pwChanged.text.includes('Priyanshu'));

    const inv = emailTemplates.buildInstitutionInvitationTemplate({
      userName: 'Priyanshu Sharma',
      institutionName: 'Alpha University',
      role: 'INSTITUTION_TEACHER',
      inviterName: 'Admin One',
      inviteUrl: 'https://spaceone.dev/invite/abc'
    });
    assert.ok(inv.html.includes('Alpha University') && inv.html.includes('INSTITUTION_TEACHER'));

    const assignRes = await notificationsEmailService.sendAssignmentPublishedEmail({
      to: 'priyanshu.template@spaceone.edu',
      userName: 'Priyanshu Sharma',
      assignmentTitle: 'Graph Algorithms Lab',
      courseTitle: 'CS301 Algorithms',
      creatorName: 'Prof. Ada',
      dueDate: 'Dec 10, 2026',
      actionUrl: 'https://spaceone.dev/assignments/123'
    });
    assert.equal(assignRes.sent, true);
    assert.equal(outbox.length, 4);
    assert.ok(outbox[3].html.includes('Graph Algorithms Lab'));
    assert.ok(outbox[3].html.includes('CS301 Algorithms'));
  });
});
