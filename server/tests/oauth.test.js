const { describe, it, before, after, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const mongoose = require('mongoose');
const supertest = require('supertest');
const { resolveTestDbUri } = require('./helpers/testDbUri');

const TEST_DB_URI = resolveTestDbUri('oauth');

process.env.JWT_ACCESS_SECRET = 'test-jwt-secret-min-32-chars-for-testing';
process.env.NODE_ENV = 'test';
process.env.GOOGLE_CLIENT_ID = 'test-google-client-id.apps.googleusercontent.com';
process.env.GOOGLE_CLIENT_SECRET = 'test-google-client-secret';
process.env.GOOGLE_CALLBACK_URL = 'http://localhost:5000/api/v1/auth/google/callback';
process.env.GITHUB_CLIENT_ID = 'test-github-client-id';
process.env.GITHUB_CLIENT_SECRET = 'test-github-client-secret';
process.env.GITHUB_CALLBACK_URL = 'http://localhost:5000/api/v1/auth/github/callback';

const app = require('../src/app');
const request = supertest(app);

const {
  User,
  Institution,
  InstitutionMembership,
  VerificationToken,
  Course,
  CourseModule,
  Lesson
} = require('../src/models');
const oauthService = require('../src/modules/identity/services/oauthService');
const emailService = require('../src/modules/identity/services/emailService');
const authService = require('../src/modules/identity/services/authService');
const { generateAccessToken } = require('../src/utils/tokenUtils');

describe('Stage 3 Remediations, Stage 4 Individual Identity & Stage 5 OAuth (Google & GitHub)', () => {
  before(async () => {
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }
    await mongoose.connect(TEST_DB_URI);
    await mongoose.connection.db.dropDatabase();
  });

  afterEach(() => {
    oauthService.resetOAuthTransport();
    emailService.resetEmailTransporter();
    authService.clearAccountOtpRateTracking();
  });

  after(async () => {
    oauthService.resetOAuthTransport();
    emailService.resetEmailTransporter();
    authService.clearAccountOtpRateTracking();
    await mongoose.connection.db.dropDatabase();
    await mongoose.disconnect();
  });

  // =========================================================================
  // 1. STAGE 3 FINAL REVIEW REMEDIATIONS
  // =========================================================================

  it('1. Allows authenticated institution member & course instructor to read GET /api/lessons/:lessonId while blocking outsiders & drafts', async () => {
    const hash = await User.hashPassword('Password123!');
    const [teacher, student, outsider] = await User.create([
      { name: 'Lesson Teacher', email: 'lteacher@oauth.test', passwordHash: hash, status: 'ACTIVE' },
      { name: 'Lesson Student', email: 'lstudent@oauth.test', passwordHash: hash, status: 'ACTIVE' },
      { name: 'Lesson Outsider', email: 'loutsider@oauth.test', passwordHash: hash, status: 'ACTIVE' }
    ]);

    const inst = await Institution.create({
      name: 'Lesson Inst',
      slug: 'lesson-inst-oauth',
      status: 'ACTIVE'
    });

    const teacherMembership = await InstitutionMembership.create({
      userId: teacher._id,
      institutionId: inst._id,
      role: 'INSTITUTION_TEACHER',
      status: 'ACTIVE'
    });
    await InstitutionMembership.create({
      userId: student._id,
      institutionId: inst._id,
      role: 'STUDENT',
      status: 'ACTIVE'
    });

    const course = await Course.create({
      title: 'Inst Lesson Course',
      slug: 'inst-lesson-course-1',
      scope: 'institution',
      institutionId: inst._id,
      ownerId: teacher._id,
      instructors: [teacher._id],
      status: 'draft'
    });
    const mod = await CourseModule.create({ courseId: course._id, title: 'M1', order: 1 });
    const lesson = await Lesson.create({
      courseId: course._id,
      moduleId: mod._id,
      title: 'Week 1 Lesson',
      type: 'text',
      content: 'Lesson Content',
      order: 1
    });

    const teacherToken = generateAccessToken(teacher);
    const studentToken = generateAccessToken(student);
    const outsiderToken = generateAccessToken(outsider);

    // Draft lesson: instructor reads 200, student blocked 403
    assert.equal(
      (await request.get(`/api/lessons/${lesson._id}`).set('Authorization', `Bearer ${teacherToken}`)).status,
      200
    );
    assert.equal(
      (await request.get(`/api/lessons/${lesson._id}`).set('Authorization', `Bearer ${studentToken}`)).status,
      403
    );

    // Published institution lesson: student reads 200, outsider blocked 403
    await Course.findByIdAndUpdate(course._id, { status: 'published' });
    assert.equal(
      (await request.get(`/api/lessons/${lesson._id}`).set('Authorization', `Bearer ${studentToken}`)).status,
      200
    );
    assert.equal(
      (await request.get(`/api/lessons/${lesson._id}`).set('Authorization', `Bearer ${outsiderToken}`)).status,
      403
    );

    // Suspended teacher loses write permission on institution course even with fresh JWT
    await InstitutionMembership.findByIdAndUpdate(teacherMembership._id, { status: 'SUSPENDED' });
    const freshTeacherToken = generateAccessToken(await User.findById(teacher._id));
    assert.equal(
      (
        await request
          .patch(`/api/courses/${course._id}`)
          .set('Authorization', `Bearer ${freshTeacherToken}`)
          .send({ title: 'Should Be Blocked' })
      ).status,
      403
    );
    assert.equal(
      (
        await request
          .post(`/api/courses/${course._id}/modules`)
          .set('Authorization', `Bearer ${freshTeacherToken}`)
          .send({ title: 'Should Fail' })
      ).status,
      403
    );
  });

  it('2. Supports canonical INSTITUTION_TEACHER & INSTITUTION_MODERATOR invites and rejects malformed learning query filters', async () => {
    const hash = await User.hashPassword('Password123!');
    const [instAdmin, invitee1, invitee2] = await User.create([
      { name: 'Invite Admin', email: 'inv-admin@oauth.test', passwordHash: hash, status: 'ACTIVE' },
      { name: 'Canonical Teacher', email: 'inv-teacher@oauth.test', passwordHash: hash, status: 'ACTIVE' },
      { name: 'Canonical Mod', email: 'inv-mod@oauth.test', passwordHash: hash, status: 'ACTIVE' }
    ]);

    const inst = await Institution.create({
      name: 'Invite Inst',
      slug: 'invite-inst-oauth',
      status: 'ACTIVE'
    });
    await InstitutionMembership.create({
      userId: instAdmin._id,
      institutionId: inst._id,
      role: 'INSTITUTION_ADMIN',
      status: 'ACTIVE'
    });

    const adminToken = generateAccessToken(instAdmin);

    const inviteTeacher = await request
      .post(`/api/institutions/${inst._id}/memberships/invite`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ email: invitee1.email, role: 'INSTITUTION_TEACHER' });
    assert.equal(inviteTeacher.status, 201);
    assert.equal(inviteTeacher.body.data.membership.role, 'INSTITUTION_TEACHER');

    const inviteMod = await request
      .post(`/api/institutions/${inst._id}/memberships/invite`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ email: invitee2.email, role: 'INSTITUTION_MODERATOR' });
    assert.equal(inviteMod.status, 201);
    assert.equal(inviteMod.body.data.membership.role, 'INSTITUTION_MODERATOR');

    // Malformed query filters fail deterministically with 400
    assert.equal(
      (await request.get('/api/courses?status=invalid_status').set('Authorization', `Bearer ${adminToken}`)).status,
      400
    );
    assert.equal(
      (await request.get('/api/courses?scope=institution&institutionId=not-an-objectid').set('Authorization', `Bearer ${adminToken}`)).status,
      400
    );
  });

  // =========================================================================
  // 2. STAGE 4: INDIVIDUAL USER IDENTITY & EMAIL VERIFICATION
  // =========================================================================

  it('3. Executes SpaceOne 6-digit OTP email verification via mocked SMTP idempotently and rejects reused or invalid codes', async () => {
    const sentEmails = [];
    emailService.setEmailTransporter(async (mail) => {
      sentEmails.push(mail);
      return { messageId: 'oauth-suite-verif-1' };
    });

    const reg = await request.post('/api/auth/register').send({
      name: 'Verify User',
      email: 'verify-me@oauth.test',
      password: 'Password123!'
    });
    assert.equal(reg.status, 201);
    assert.equal(reg.body.data.requiresEmailVerification, true);
    assert.equal(reg.body.data.verificationEmailSent, true);
    assert.equal(sentEmails.length, 1);

    const token = reg.body.data.accessToken;
    const otpMatch = sentEmails[0].text.match(/\b(\d{6})\b/);
    assert.ok(otpMatch, 'Verification email must include a 6-digit OTP');
    const otp = otpMatch[1];

    // Never expose OTP in API responses
    assert.ok(!JSON.stringify(reg.body).includes(otp));

    // Cooldown enforced immediately after registration dispatch
    const immediateResend = await request
      .post('/api/auth/request-email-verification')
      .set('Authorization', `Bearer ${token}`)
      .send({ email: 'verify-me@oauth.test' });
    assert.equal(immediateResend.status, 429);
    assert.equal(immediateResend.body.code, 'OTP_RESEND_COOLDOWN');

    // Stored OTP hash must never store plaintext OTP
    const storedDoc = await VerificationToken.findOne({
      userId: reg.body.data.user._id,
      purpose: 'EMAIL_VERIFICATION'
    });
    assert.ok(storedDoc);
    assert.notEqual(storedDoc.tokenHash, otp);

    const verifyRes = await request
      .post('/api/auth/verify-email')
      .set('Authorization', `Bearer ${token}`)
      .send({ otp });
    assert.equal(verifyRes.status, 200);
    assert.equal(verifyRes.body.data.user.isEmailVerified, true);
    assert.ok(verifyRes.body.data.user.emailVerifiedAt);

    // Reuse must fail
    const reuseRes = await request
      .post('/api/auth/verify-email')
      .set('Authorization', `Bearer ${token}`)
      .send({ otp });
    assert.equal(reuseRes.status, 400);
    assert.equal(reuseRes.body.code, 'OTP_ALREADY_USED');
  });

  // =========================================================================
  // 3. STAGE 5: GOOGLE OAUTH 2.0 LOGIN, REGISTRATION & SECURITY CHECKS
  // =========================================================================

  it('4. Handles Google OAuth registration, repeat login without duplication, and rejects tampered state/nonce/aud/unverified email', async () => {
    const startRes = await request.get('/api/auth/google');
    assert.equal(startRes.status, 200);
    assert.ok(startRes.body.data.authUrl.includes('accounts.google.com/o/oauth2/v2/auth'));
    const { state } = startRes.body.data;
    const setCookies = startRes.headers['set-cookie'] || [];
    const oauthCookie = setCookies.find((c) => c.startsWith('oauth_state='));
    assert.ok(oauthCookie);

    const statePayload = oauthService.verifyOAuthState({ state, expectedProvider: 'google' });

    oauthService.setOAuthTransport(async ({ operation }) => {
      if (operation === 'google_exchange_code') {
        return { id_token: 'mock-google-id-token' };
      }
      if (operation === 'google_verify_id_token') {
        return {
          iss: 'https://accounts.google.com',
          aud: process.env.GOOGLE_CLIENT_ID,
          exp: Math.floor(Date.now() / 1000) + 3600,
          nonce: statePayload.nonce,
          sub: 'google-sub-1001',
          email: 'ada.google@oauth.test',
          email_verified: true,
          name: 'Ada Google',
          picture: 'https://example.com/ada.png'
        };
      }
      throw new Error(`Unexpected op ${operation}`);
    });

    const cbRes = await request
      .post('/api/auth/google/callback')
      .set('Cookie', [oauthCookie.split(';')[0]])
      .send({ code: 'auth-code-123', state });

    assert.equal(cbRes.status, 200);
    assert.equal(cbRes.body.data.isNewUser, true);
    assert.equal(cbRes.body.data.linkedProvider, 'google');
    assert.equal(cbRes.body.data.user.platformRole, 'USER');
    assert.equal(cbRes.body.data.user.accountType, 'INDIVIDUAL_USER');
    assert.equal(cbRes.body.data.user.isEmailVerified, true);
    assert.equal(cbRes.body.data.user.authProviders.length, 1);
    assert.equal(cbRes.body.data.user.authProviders[0].provider, 'google');
    assert.equal(cbRes.body.data.user.authProviders[0].providerUserId, 'google-sub-1001');
    assert.ok(cbRes.body.data.accessToken);

    const refreshCookie = (cbRes.headers['set-cookie'] || []).find((c) =>
      c.startsWith('refreshToken=')
    );
    assert.ok(refreshCookie);

    // Repeat Google login does NOT create duplicate account and works seamlessly with refresh/logout
    const startRes2 = await request.get('/api/auth/google');
    const state2 = startRes2.body.data.state;
    const payload2 = oauthService.verifyOAuthState({ state: state2, expectedProvider: 'google' });

    oauthService.setOAuthTransport(async ({ operation }) => {
      if (operation === 'google_exchange_code') return { id_token: 'mock-google-id-token-2' };
      return {
        iss: 'accounts.google.com',
        aud: process.env.GOOGLE_CLIENT_ID,
        exp: Math.floor(Date.now() / 1000) + 3600,
        nonce: payload2.nonce,
        sub: 'google-sub-1001',
        email: 'ada.google@oauth.test',
        email_verified: true,
        name: 'Ada Google'
      };
    });

    const cbRes2 = await request.post('/api/auth/google/callback').send({ code: 'code-2', state: state2 });
    assert.equal(cbRes2.status, 200);
    assert.equal(cbRes2.body.data.isNewUser, false);
    assert.equal(await User.countDocuments({ email: 'ada.google@oauth.test' }), 1);

    // Refresh works on OAuth-issued session cookie
    const refreshRes = await request
      .post('/api/auth/refresh')
      .set('Cookie', [refreshCookie.split(';')[0]]);
    assert.equal(refreshRes.status, 200);
    assert.ok(refreshRes.body.data.accessToken);

    // Password login on OAuth-only user fails cleanly without 500 error
    const passAttempt = await request.post('/api/auth/login').send({
      email: 'ada.google@oauth.test',
      password: 'Password123!'
    });
    assert.equal(passAttempt.status, 401);

    // Rejects invalid state, mismatched audience, and unverified Google email
    const badState = await request.post('/api/auth/google/callback').send({
      code: 'c',
      state: 'tampered.jwt.state'
    });
    assert.equal(badState.status, 401);

    const startRes3 = await request.get('/api/auth/google');
    oauthService.setOAuthTransport(async ({ operation }) => {
      if (operation === 'google_exchange_code') return { id_token: 'wrong-aud' };
      return {
        iss: 'https://accounts.google.com',
        aud: 'evil-other-client-id',
        exp: Math.floor(Date.now() / 1000) + 3600,
        sub: 'google-sub-evil',
        email: 'evil@oauth.test',
        email_verified: true
      };
    });
    assert.equal(
      (await request.post('/api/auth/google/callback').send({ code: 'x', state: startRes3.body.data.state })).status,
      401
    );

    const startRes4 = await request.get('/api/auth/google');
    oauthService.setOAuthTransport(async ({ operation }) => {
      if (operation === 'google_exchange_code') return { id_token: 'unverified' };
      return {
        iss: 'https://accounts.google.com',
        aud: process.env.GOOGLE_CLIENT_ID,
        exp: Math.floor(Date.now() / 1000) + 3600,
        sub: 'google-sub-unverified',
        email: 'unverified-google@oauth.test',
        email_verified: false
      };
    });
    const unverifiedRes = await request
      .post('/api/auth/google/callback')
      .send({ code: 'x', state: startRes4.body.data.state });
    assert.equal(unverifiedRes.status, 403);
    assert.equal(unverifiedRes.body.code, 'OAUTH_VERIFIED_EMAIL_REQUIRED');
    assert.equal(await User.findOne({ email: 'unverified-google@oauth.test' }), null);
  });

  // =========================================================================
  // 4. STAGE 5: GITHUB OAUTH & PRIVATE / UNVERIFIED EMAIL PROTECTION
  // =========================================================================

  it('5. Handles GitHub OAuth login via /user/emails verified primary email and blocks private/unverified GitHub accounts', async () => {
    const startRes = await request.get('/api/auth/github');
    assert.equal(startRes.status, 200);
    assert.ok(startRes.body.data.authUrl.includes('github.com/login/oauth/authorize'));
    const { state } = startRes.body.data;

    oauthService.setOAuthTransport(async ({ operation }) => {
      if (operation === 'github_exchange_code') return { access_token: 'gh-tok-1' };
      if (operation === 'github_get_user') {
        return {
          id: 987654,
          login: 'linus_gh',
          name: 'Linus GitHub',
          email: null, // private on profile
          avatar_url: 'https://avatars.githubusercontent.com/u/987654'
        };
      }
      if (operation === 'github_get_emails') {
        return [
          { email: 'secondary-unverified@oauth.test', verified: false, primary: false },
          { email: 'linus.verified@oauth.test', verified: true, primary: true }
        ];
      }
      throw new Error(`Unexpected op ${operation}`);
    });

    const ghRes = await request.post('/api/auth/github/callback').send({ code: 'gh-code-1', state });
    assert.equal(ghRes.status, 200);
    assert.equal(ghRes.body.data.isNewUser, true);
    assert.equal(ghRes.body.data.user.email, 'linus.verified@oauth.test');
    assert.equal(ghRes.body.data.user.isEmailVerified, true);
    assert.equal(ghRes.body.data.user.authProviders[0].provider, 'github');

    // Private GitHub account with NO verified emails (even with unverified email in /user) MUST fail 403
    const startNoEmail = await request.get('/api/auth/github');
    oauthService.setOAuthTransport(async ({ operation }) => {
      if (operation === 'github_exchange_code') return { access_token: 'gh-tok-2' };
      if (operation === 'github_get_user') {
        return {
          id: 112233,
          login: 'private_gh',
          name: 'Private User',
          email: 'spoofed-unverified@oauth.test'
        };
      }
      if (operation === 'github_get_emails') {
        return [{ email: 'spoofed-unverified@oauth.test', verified: false, primary: true }];
      }
      return {};
    });

    const blockedRes = await request
      .post('/api/auth/github/callback')
      .send({ code: 'gh-code-2', state: startNoEmail.body.data.state });
    assert.equal(blockedRes.status, 403);
    assert.equal(blockedRes.body.code, 'OAUTH_VERIFIED_EMAIL_REQUIRED');
    assert.equal(await User.findOne({ email: 'spoofed-unverified@oauth.test' }), null);
  });

  // =========================================================================
  // 5. SAFE ACCOUNT LINKING, PRE-HIJACK INVALIDATION & UNLINKING SAFETY
  // =========================================================================

  it('6. Safely links existing email/password account via verified OAuth, prevents cross-user provider theft, and guards unlink', async () => {
    // Pre-existing unverified email/password registration
    const reg = await request.post('/api/auth/register').send({
      name: 'Grace Hopper',
      email: 'grace@oauth.test',
      password: 'Password123!'
    });
    assert.equal(reg.status, 201);
    const oldToken = reg.body.data.accessToken;

    // Grace signs in via Google with verified email matching grace@oauth.test
    const gStart = await request.get('/api/auth/google');
    oauthService.setOAuthTransport(async ({ operation }) => {
      if (operation === 'google_exchange_code') return { id_token: 'grace-id-token' };
      return {
        iss: 'https://accounts.google.com',
        aud: process.env.GOOGLE_CLIENT_ID,
        exp: Math.floor(Date.now() / 1000) + 3600,
        sub: 'google-grace-sub',
        email: 'grace@oauth.test',
        email_verified: true,
        name: 'Grace Hopper'
      };
    });

    const gLinkLogin = await request
      .post('/api/auth/google/callback')
      .send({ code: 'grace-code', state: gStart.body.data.state });
    assert.equal(gLinkLogin.status, 200);
    assert.equal(gLinkLogin.body.data.isNewUser, false);
    assert.equal(gLinkLogin.body.data.accountLinked, true);
    assert.equal(gLinkLogin.body.data.user.isEmailVerified, true);
    assert.equal(gLinkLogin.body.data.user.authProviders.length, 1);

    // Pre-hijack token issued before verified linking is invalidated via tokenVersion bump
    const oldTokenMe = await request.get('/api/auth/me').set('Authorization', `Bearer ${oldToken}`);
    assert.equal(oldTokenMe.status, 401);

    const graceToken = gLinkLogin.body.data.accessToken;

    // Grace initiates explicit GitHub linking via POST /api/auth/providers/link
    const linkInit = await request
      .post('/api/auth/providers/link')
      .set('Authorization', `Bearer ${graceToken}`)
      .send({ provider: 'github' });
    assert.equal(linkInit.status, 200);
    const linkState = linkInit.body.data.state;

    // Another user's already-linked GitHub ID (987654 from Linus) MUST return 409 Conflict
    oauthService.setOAuthTransport(async ({ operation }) => {
      if (operation === 'github_exchange_code') return { access_token: 'gh-linus' };
      if (operation === 'github_get_user') return { id: 987654, login: 'linus_gh' };
      return [{ email: 'linus.verified@oauth.test', verified: true, primary: true }];
    });
    const stealAttempt = await request
      .post('/api/auth/providers/link')
      .set('Authorization', `Bearer ${graceToken}`)
      .send({ provider: 'github', code: 'x', state: linkState });
    assert.equal(stealAttempt.status, 409);

    // Linking Grace's own unique GitHub ID succeeds
    const linkInit2 = await request
      .post('/api/auth/providers/link')
      .set('Authorization', `Bearer ${graceToken}`)
      .send({ provider: 'github' });
    oauthService.setOAuthTransport(async ({ operation }) => {
      if (operation === 'github_exchange_code') return { access_token: 'gh-grace' };
      if (operation === 'github_get_user') return { id: 555666, login: 'grace_gh' };
      return [{ email: 'grace.gh@oauth.test', verified: true, primary: true }];
    });
    const linkSuccess = await request
      .post('/api/auth/providers/link')
      .set('Authorization', `Bearer ${graceToken}`)
      .send({ provider: 'github', code: 'gh-grace-code', state: linkInit2.body.data.state });
    assert.equal(linkSuccess.status, 200);
    assert.equal(linkSuccess.body.data.user.authProviders.length, 2);

    // Grace has a password so she can unlink both Google & GitHub safely
    assert.equal(
      (
        await request
          .delete('/api/auth/providers/github')
          .set('Authorization', `Bearer ${graceToken}`)
      ).status,
      200
    );

    // Passwordless OAuth-only user (Linus) CANNOT unlink his sole sign-in provider (400)
    const linus = await User.findOne({ email: 'linus.verified@oauth.test' });
    const linusToken = generateAccessToken(linus);
    const soleUnlink = await request
      .delete('/api/auth/providers/github')
      .set('Authorization', `Bearer ${linusToken}`);
    assert.equal(soleUnlink.status, 400);
  });

  // =========================================================================
  // 6. BROWSER OAUTH REDIRECTS, ERROR REDIRECTS, COOKIE PATH & LINK SESSION
  // =========================================================================

  it('7. Handles full Google browser GET callback, /api cookie path, refresh rotation, logout & CORS allowlist', async () => {
    const startRes = await request
      .get('/api/v1/auth/google')
      .set('Origin', 'http://localhost:5173');
    assert.equal(startRes.status, 200);
    assert.equal(startRes.headers['access-control-allow-origin'], 'http://localhost:5173');
    assert.equal(startRes.headers['access-control-allow-credentials'], 'true');

    const untrustedCors = await request
      .get('/api/v1/auth/google')
      .set('Origin', 'https://evil-cors.example.com');
    assert.equal(untrustedCors.headers['access-control-allow-origin'], undefined);

    const { state } = startRes.body.data;
    const startCookies = startRes.headers['set-cookie'] || [];
    const oauthCookie = startCookies.find((c) => c.startsWith('oauth_state='));
    assert.ok(oauthCookie);
    assert.ok(oauthCookie.includes('Path=/api'));

    const statePayload = oauthService.verifyOAuthState({ state, expectedProvider: 'google' });
    oauthService.setOAuthTransport(async ({ operation }) => {
      if (operation === 'google_exchange_code') return { id_token: 'browser-google-id' };
      return {
        iss: 'https://accounts.google.com',
        aud: process.env.GOOGLE_CLIENT_ID,
        exp: Math.floor(Date.now() / 1000) + 3600,
        nonce: statePayload.nonce,
        sub: 'google-browser-sub-1',
        email: 'browser.google@oauth.test',
        email_verified: true,
        name: 'Browser Google User'
      };
    });

    const cbRedirect = await request
      .get(`/api/v1/auth/google/callback?code=g-browser-code&state=${encodeURIComponent(state)}`)
      .set('Accept', 'text/html')
      .set('Cookie', [oauthCookie.split(';')[0]]);
    assert.equal(cbRedirect.status, 302);
    assert.equal(
      cbRedirect.headers.location,
      'http://localhost:5173/oauth/callback?provider=google&status=success'
    );

    const refreshCookie = (cbRedirect.headers['set-cookie'] || []).find((c) =>
      c.startsWith('refreshToken=')
    );
    assert.ok(refreshCookie);
    assert.ok(refreshCookie.includes('Path=/api'));
    assert.ok(!refreshCookie.includes('Path=/api/auth'));

    // Refresh works via both /api/v1/auth/refresh and /api/auth/refresh after OAuth redirect
    const refreshRes = await request
      .post('/api/v1/auth/refresh')
      .set('Cookie', [refreshCookie.split(';')[0]]);
    assert.equal(refreshRes.status, 200);
    assert.ok(refreshRes.body.data.accessToken);
    assert.equal(refreshRes.body.data.user.email, 'browser.google@oauth.test');

    const rotatedCookie = (refreshRes.headers['set-cookie'] || []).find((c) =>
      c.startsWith('refreshToken=')
    );
    assert.ok(rotatedCookie);

    const logoutRes = await request
      .post('/api/auth/logout')
      .set('Cookie', [rotatedCookie.split(';')[0]]);
    assert.equal(logoutRes.status, 200);

    const afterLogoutRefresh = await request
      .post('/api/auth/refresh')
      .set('Cookie', [rotatedCookie.split(';')[0]]);
    assert.equal(afterLogoutRefresh.status, 401);
  });

  it('8. Redirects browser OAuth callback failures with safe codes, clears cookies, prevents replay, and validates config', async () => {
    const startRes = await request.get('/api/auth/google');
    const oauthCookie = (startRes.headers['set-cookie'] || []).find((c) =>
      c.startsWith('oauth_state=')
    );

    const deniedRes = await request
      .get(
        `/api/v1/auth/google/callback?error=access_denied&error_description=User+cancelled&state=${encodeURIComponent(
          startRes.body.data.state
        )}`
      )
      .set('Accept', 'text/html')
      .set('Cookie', [oauthCookie.split(';')[0]]);
    assert.equal(deniedRes.status, 302);
    assert.ok(deniedRes.headers.location.startsWith('http://localhost:5173/oauth/callback?'));
    assert.ok(deniedRes.headers.location.includes('provider=google'));
    assert.ok(deniedRes.headers.location.includes('error=oauth_access_denied'));
    assert.ok(!deniedRes.headers.location.includes('User+cancelled'));
    const clearedDeniedCookie = (deniedRes.headers['set-cookie'] || []).find((c) =>
      c.startsWith('oauth_state=')
    );
    assert.ok(clearedDeniedCookie && clearedDeniedCookie.includes('oauth_state=;'));

    const ghProviderErr = await request
      .get('/api/v1/auth/github/callback?error=server_error&error_description=Internal+secret+detail')
      .set('Accept', 'text/html');
    assert.equal(ghProviderErr.status, 302);
    assert.ok(ghProviderErr.headers.location.includes('provider=github'));
    assert.ok(ghProviderErr.headers.location.includes('error=oauth_provider_error'));
    assert.ok(!ghProviderErr.headers.location.includes('Internal+secret+detail'));

    const badStateRedirect = await request
      .get('/api/v1/auth/github/callback?code=bad&state=tampered')
      .set('Accept', 'text/html');
    assert.equal(badStateRedirect.status, 302);
    assert.ok(badStateRedirect.headers.location.includes('provider=github'));
    assert.ok(badStateRedirect.headers.location.includes('error=oauth_invalid_state'));

    // Single-use state replay protection: replaying a previously verified OAuth callback state MUST fail
    const gReplayStart = await request.get('/api/auth/google');
    const replayState = gReplayStart.body.data.state;
    const replayCookie = (gReplayStart.headers['set-cookie'] || []).find((c) =>
      c.startsWith('oauth_state=')
    );
    const replayPayload = oauthService.verifyOAuthState({ state: replayState, expectedProvider: 'google' });
    oauthService.setOAuthTransport(async ({ operation }) => {
      if (operation === 'google_exchange_code') return { id_token: 'replay-id-tok' };
      return {
        iss: 'https://accounts.google.com',
        aud: process.env.GOOGLE_CLIENT_ID,
        exp: Math.floor(Date.now() / 1000) + 3600,
        nonce: replayPayload.nonce,
        sub: 'google-replay-sub',
        email: 'replay.google@oauth.test',
        email_verified: true,
        name: 'Replay Guard User'
      };
    });
    const firstUse = await request
      .post('/api/auth/google/callback')
      .set('Cookie', [replayCookie.split(';')[0]])
      .send({ code: 'once-code', state: replayState });
    assert.equal(firstUse.status, 200);
    const replayUse = await request
      .post('/api/auth/google/callback')
      .send({ code: 'once-code', state: replayState });
    assert.equal(replayUse.status, 401);

    const origEnv = {
      GOOGLE_CLIENT_ID: process.env.GOOGLE_CLIENT_ID,
      GOOGLE_CLIENT_SECRET: process.env.GOOGLE_CLIENT_SECRET,
      GOOGLE_CALLBACK_URL: process.env.GOOGLE_CALLBACK_URL,
      GITHUB_CLIENT_ID: process.env.GITHUB_CLIENT_ID,
      GITHUB_CLIENT_SECRET: process.env.GITHUB_CLIENT_SECRET,
      GITHUB_CALLBACK_URL: process.env.GITHUB_CALLBACK_URL,
      NODE_ENV: process.env.NODE_ENV
    };
    try {
      delete process.env.GOOGLE_CLIENT_ID;
      assert.equal((await request.get('/api/auth/google')).status, 503);
      process.env.GOOGLE_CLIENT_ID = origEnv.GOOGLE_CLIENT_ID;

      delete process.env.GOOGLE_CLIENT_SECRET;
      const gMissing = await request.get('/api/auth/google');
      assert.equal(gMissing.status, 503);
      assert.equal(gMissing.body.code, 'OAUTH_NOT_CONFIGURED');
      process.env.GOOGLE_CLIENT_SECRET = origEnv.GOOGLE_CLIENT_SECRET;

      process.env.GOOGLE_CALLBACK_URL = 'not-a-valid-callback-url';
      const gBadCb = await request.get('/api/auth/google');
      assert.equal(gBadCb.status, 503);
      assert.equal(gBadCb.body.code, 'OAUTH_CALLBACK_NOT_CONFIGURED');

      process.env.NODE_ENV = 'production';
      process.env.GOOGLE_CALLBACK_URL = 'http://localhost:5000/api/v1/auth/google/callback';
      const gProdLocalhost = await request.get('/api/auth/google');
      assert.equal(gProdLocalhost.status, 503);
      assert.equal(gProdLocalhost.body.code, 'OAUTH_CALLBACK_NOT_CONFIGURED');
      process.env.NODE_ENV = origEnv.NODE_ENV;
      process.env.GOOGLE_CALLBACK_URL = origEnv.GOOGLE_CALLBACK_URL;

      delete process.env.GITHUB_CLIENT_ID;
      assert.equal((await request.get('/api/auth/github')).status, 503);
      process.env.GITHUB_CLIENT_ID = origEnv.GITHUB_CLIENT_ID;

      delete process.env.GITHUB_CLIENT_SECRET;
      const ghMissing = await request.get('/api/auth/github');
      assert.equal(ghMissing.status, 503);
      assert.equal(ghMissing.body.code, 'OAUTH_NOT_CONFIGURED');
    } finally {
      Object.assign(process.env, origEnv);
    }

    // Invalid GitHub authorization code exchange returns 401 cleanly
    const ghStart = await request.get('/api/auth/github');
    oauthService.setOAuthTransport(async ({ operation }) => {
      if (operation === 'github_exchange_code') {
        const err = new Error('GitHub code exchange failed: bad_verification_code');
        err.statusCode = 401;
        throw err;
      }
      return {};
    });
    const ghBadCode = await request
      .post('/api/auth/github/callback')
      .send({ code: 'bad-gh-code', state: ghStart.body.data.state });
    assert.equal(ghBadCode.status, 401);
  });

  it('9. Completes GitHub browser GET login/link flows via cookies and rejects missing or logged-out link sessions', async () => {
    // Full GitHub browser GET login -> refresh -> logout
    const ghLoginStart = await request.get('/api/v1/auth/github');
    assert.equal(ghLoginStart.status, 200);
    const ghOauthCookie = (ghLoginStart.headers['set-cookie'] || []).find((c) =>
      c.startsWith('oauth_state=')
    );
    oauthService.setOAuthTransport(async ({ operation }) => {
      if (operation === 'github_exchange_code') return { access_token: 'gh-browser-tok' };
      if (operation === 'github_get_user') return { id: 223344, login: 'gh_browser', name: 'GH Browser' };
      return [{ email: 'gh.browser@oauth.test', verified: true, primary: true }];
    });
    const ghRedirect = await request
      .get(
        `/api/v1/auth/github/callback?code=gh-b-code&state=${encodeURIComponent(
          ghLoginStart.body.data.state
        )}`
      )
      .set('Accept', 'text/html')
      .set('Cookie', [ghOauthCookie.split(';')[0]]);
    assert.equal(ghRedirect.status, 302);
    assert.equal(
      ghRedirect.headers.location,
      'http://localhost:5173/oauth/callback?provider=github&status=success'
    );
    const ghRefreshCookie = (ghRedirect.headers['set-cookie'] || []).find((c) =>
      c.startsWith('refreshToken=')
    );
    assert.ok(ghRefreshCookie);

    const ghRefresh = await request
      .post('/api/v1/auth/refresh')
      .set('Cookie', [ghRefreshCookie.split(';')[0]]);
    assert.equal(ghRefresh.status, 200);
    assert.equal(ghRefresh.body.data.user.email, 'gh.browser@oauth.test');
    const ghRotated = (ghRefresh.headers['set-cookie'] || []).find((c) =>
      c.startsWith('refreshToken=')
    );
    assert.equal(
      (await request.post('/api/v1/auth/logout').set('Cookie', [ghRotated.split(';')[0]])).status,
      200
    );

    // Account linking via browser GET with oauth_state + refreshToken cookies
    await request.post('/api/auth/register').send({
      name: 'Cookie Link User',
      email: 'cookielink@oauth.test',
      password: 'Password123!'
    });
    const loginRes = await request.post('/api/auth/login').send({
      email: 'cookielink@oauth.test',
      password: 'Password123!'
    });
    assert.equal(loginRes.status, 200);
    const accessToken = loginRes.body.data.accessToken;
    const refreshCookie = (loginRes.headers['set-cookie'] || []).find((c) =>
      c.startsWith('refreshToken=')
    );
    assert.ok(refreshCookie);

    const linkInit = await request
      .post('/api/auth/providers/link')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ provider: 'github' });
    assert.equal(linkInit.status, 200);
    const oauthCookie = (linkInit.headers['set-cookie'] || []).find((c) =>
      c.startsWith('oauth_state=')
    );
    assert.ok(oauthCookie);

    oauthService.setOAuthTransport(async ({ operation }) => {
      if (operation === 'github_exchange_code') return { access_token: 'gh-cookie-link-tok' };
      if (operation === 'github_get_user') return { id: 777888, login: 'cookielink_gh', name: 'Cookie Link' };
      return [{ email: 'cookielink.gh@oauth.test', verified: true, primary: true }];
    });

    // Without refreshToken cookie, browser link callback must NOT succeed
    const blockedNoSession = await request
      .get(
        `/api/v1/auth/github/callback?code=gh-link-code&state=${encodeURIComponent(
          linkInit.body.data.state
        )}`
      )
      .set('Accept', 'text/html')
      .set('Cookie', [oauthCookie.split(';')[0]]);
    assert.equal(blockedNoSession.status, 302);
    assert.ok(blockedNoSession.headers.location.includes('error=oauth_account_link_failed'));

    // With both oauth_state + refreshToken HttpOnly cookies (and no Bearer header), browser link succeeds
    const linkInit2 = await request
      .post('/api/auth/providers/link')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ provider: 'github' });
    const oauthCookie2 = (linkInit2.headers['set-cookie'] || []).find((c) =>
      c.startsWith('oauth_state=')
    );

    const linkedRedirect = await request
      .get(
        `/api/v1/auth/github/callback?code=gh-link-code-2&state=${encodeURIComponent(
          linkInit2.body.data.state
        )}`
      )
      .set('Accept', 'text/html')
      .set('Cookie', [oauthCookie2.split(';')[0], refreshCookie.split(';')[0]]);
    assert.equal(linkedRedirect.status, 302);
    assert.equal(
      linkedRedirect.headers.location,
      'http://localhost:5173/oauth/callback?provider=github&status=success&mode=link'
    );

    const updatedUser = await User.findOne({ email: 'cookielink@oauth.test' });
    assert.equal(updatedUser.authProviders.length, 1);
    assert.equal(updatedUser.authProviders[0].provider, 'github');
    assert.equal(updatedUser.authProviders[0].providerUserId, '777888');

    // Revoked / logged-out session cannot authorize subsequent Google browser link
    const googleLinkInit = await request
      .post('/api/auth/providers/link')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ provider: 'google' });
    const gLinkCookie = (googleLinkInit.headers['set-cookie'] || []).find((c) =>
      c.startsWith('oauth_state=')
    );
    await request.post('/api/auth/logout').set('Cookie', [refreshCookie.split(';')[0]]);

    oauthService.setOAuthTransport(async ({ operation }) => {
      if (operation === 'google_exchange_code') return { id_token: 'g-revoked-link' };
      return {
        iss: 'https://accounts.google.com',
        aud: process.env.GOOGLE_CLIENT_ID,
        exp: Math.floor(Date.now() / 1000) + 3600,
        sub: 'google-revoked-link-sub',
        email: 'revoked.link@oauth.test',
        email_verified: true
      };
    });
    const blockedRevokedLink = await request
      .get(
        `/api/v1/auth/google/callback?code=g-link-revoked&state=${encodeURIComponent(
          googleLinkInit.body.data.state
        )}`
      )
      .set('Accept', 'text/html')
      .set('Cookie', [gLinkCookie.split(';')[0], refreshCookie.split(';')[0]]);
    assert.equal(blockedRevokedLink.status, 302);
    assert.ok(blockedRevokedLink.headers.location.includes('error=oauth_account_link_failed'));
  });

  it('10. Deduplicates simultaneous frontend refreshSessionSingleFlight calls against real refresh-token rotation and recovers after failure', async () => {
    const apiModuleUrl = pathToFileURL(
      path.resolve(__dirname, '../../client/src/services/api.js')
    ).href;
    const { apiRequest, buildApiUrl, refreshSessionSingleFlight, setAccessToken } = await import(
      apiModuleUrl
    );

    assert.equal(buildApiUrl('/api/auth/refresh'), '/api/auth/refresh');

    // Issue real OAuth session cookie
    const gStart = await request.get('/api/auth/google');
    const gState = gStart.body.data.state;
    const gCookie = (gStart.headers['set-cookie'] || []).find((c) => c.startsWith('oauth_state='));
    const gPayload = oauthService.verifyOAuthState({ state: gState, expectedProvider: 'google' });

    oauthService.setOAuthTransport(async ({ operation }) => {
      if (operation === 'google_exchange_code') return { id_token: 'singleflight-id-tok' };
      return {
        iss: 'https://accounts.google.com',
        aud: process.env.GOOGLE_CLIENT_ID,
        exp: Math.floor(Date.now() / 1000) + 3600,
        nonce: gPayload.nonce,
        sub: 'google-singleflight-sub',
        email: 'singleflight@oauth.test',
        email_verified: true,
        name: 'Single Flight User'
      };
    });

    const loginRes = await request
      .post('/api/auth/google/callback')
      .set('Cookie', [gCookie.split(';')[0]])
      .send({ code: 'sf-code', state: gState });
    assert.equal(loginRes.status, 200);

    let activeCookie = (loginRes.headers['set-cookie'] || [])
      .find((c) => c.startsWith('refreshToken='))
      .split(';')[0];

    // Boot real HTTP listener over Express app and bridge fetch() through it
    const server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const port = server.address().port;

    const origFetch = globalThis.fetch;
    let refreshCallCount = 0;
    const observedFetchCalls = [];

    globalThis.fetch = async (url, options = {}) => {
      const target = String(url).startsWith('http') ? String(url) : `http://127.0.0.1:${port}${url}`;
      observedFetchCalls.push({ url: String(url), credentials: options.credentials, headers: options.headers });
      if (String(url).startsWith('https://external-untrusted.example.com')) {
        return new Response(JSON.stringify({ ok: true }), { status: 200 });
      }
      if (target.includes('/api/auth/refresh')) {
        refreshCallCount += 1;
      }
      const nextHeaders = { ...(options.headers || {}) };
      if (activeCookie) {
        nextHeaders.Cookie = activeCookie;
      }
      const resp = await origFetch(target, { ...options, headers: nextHeaders });
      const setCookieHeader = resp.headers.get('set-cookie');
      if (setCookieHeader && setCookieHeader.includes('refreshToken=')) {
        const extracted = setCookieHeader.split(';')[0];
        if (!extracted.endsWith('=')) {
          activeCookie = extracted;
        }
      }
      return resp;
    };

    try {
      // Simulate StrictMode + OAuthCallbackPage calling refresh concurrently
      const [resA, resB] = await Promise.all([
        refreshSessionSingleFlight(),
        refreshSessionSingleFlight()
      ]);

      assert.equal(refreshCallCount, 1);
      assert.equal(resA.success, true);
      assert.equal(resB.success, true);
      assert.equal(resA.data.accessToken, resB.data.accessToken);
      assert.equal(resA.data.user.email, 'singleflight@oauth.test');

      // OAuth callback 401 MUST NOT trigger automatic refresh retry; unrelated external URL omits credentials
      await assert.rejects(
        () =>
          apiRequest('/api/auth/google/callback', {
            method: 'POST',
            body: JSON.stringify({ code: 'x', state: 'bad-state' })
          }),
        (err) => err.status === 401
      );
      assert.equal(refreshCallCount, 1);

      await apiRequest('https://external-untrusted.example.com/public', { method: 'GET' });
      const externalCall = observedFetchCalls.find((c) =>
        c.url.startsWith('https://external-untrusted.example.com')
      );
      assert.equal(externalCall.credentials, 'omit');
      assert.equal(externalCall.headers?.Authorization, undefined);

      // Failed refresh clears the single-flight promise so a subsequent valid refresh succeeds
      const savedCookie = activeCookie;
      activeCookie = 'refreshToken=invalid-revoked-token';
      await assert.rejects(() => refreshSessionSingleFlight(), (err) => err.status === 401);

      activeCookie = savedCookie;
      const recoveryRes = await refreshSessionSingleFlight();
      assert.equal(refreshCallCount, 3);
      assert.equal(recoveryRes.success, true);
      assert.equal(recoveryRes.data.user.email, 'singleflight@oauth.test');

      // Logout revokes the active rotated session
      const logoutRes = await request.post('/api/auth/logout').set('Cookie', [activeCookie]);
      assert.equal(logoutRes.status, 200);
      await assert.rejects(() => refreshSessionSingleFlight(), (err) => err.status === 401);
    } finally {
      setAccessToken(null);
      globalThis.fetch = origFetch;
      server.closeAllConnections?.();
      await new Promise((resolve) => server.close(resolve));
    }
  });

  it('11. Fetches & syncs user name and profile picture from Google (/userinfo fallback) and GitHub on initial and repeat logins', async () => {
    // Google login where ID token omits name/picture -> fetched from google_get_userinfo
    const g1Start = await request.get('/api/auth/google');
    const g1State = g1Start.body.data.state;
    const g1Payload = oauthService.verifyOAuthState({ state: g1State, expectedProvider: 'google' });

    oauthService.setOAuthTransport(async ({ operation }) => {
      if (operation === 'google_exchange_code') {
        return { id_token: 'g-no-pic-id', access_token: 'g-access-1' };
      }
      if (operation === 'google_verify_id_token') {
        return {
          iss: 'https://accounts.google.com',
          aud: process.env.GOOGLE_CLIENT_ID,
          exp: Math.floor(Date.now() / 1000) + 3600,
          nonce: g1Payload.nonce,
          sub: 'google-profile-sync-sub',
          email: 'profilesync.g@oauth.test',
          email_verified: true
        };
      }
      if (operation === 'google_get_userinfo') {
        return {
          sub: 'google-profile-sync-sub',
          name: 'Priya Google',
          picture: 'https://lh3.googleusercontent.com/a/priya-v1'
        };
      }
      throw new Error(`Unexpected op ${operation}`);
    });

    const g1Res = await request
      .post('/api/auth/google/callback')
      .send({ code: 'g-prof-1', state: g1State });
    assert.equal(g1Res.status, 200);
    assert.equal(g1Res.body.data.user.name, 'Priya Google');
    assert.equal(g1Res.body.data.user.avatarUrl, 'https://lh3.googleusercontent.com/a/priya-v1');
    assert.equal(
      g1Res.body.data.user.authProviders[0].avatarUrl,
      'https://lh3.googleusercontent.com/a/priya-v1'
    );

    // Repeat Google login updates name & profile picture on User & authProviders
    const g2Start = await request.get('/api/auth/google');
    const g2State = g2Start.body.data.state;
    const g2Payload = oauthService.verifyOAuthState({ state: g2State, expectedProvider: 'google' });

    oauthService.setOAuthTransport(async ({ operation }) => {
      if (operation === 'google_exchange_code') {
        return { id_token: 'g-updated-id', access_token: 'g-access-2' };
      }
      if (operation === 'google_verify_id_token') {
        return {
          iss: 'https://accounts.google.com',
          aud: process.env.GOOGLE_CLIENT_ID,
          exp: Math.floor(Date.now() / 1000) + 3600,
          nonce: g2Payload.nonce,
          sub: 'google-profile-sync-sub',
          email: 'profilesync.g@oauth.test',
          email_verified: true,
          name: 'Priya Updated',
          picture: 'https://lh3.googleusercontent.com/a/priya-v2'
        };
      }
      throw new Error(`Unexpected op ${operation}`);
    });

    const g2Res = await request
      .post('/api/auth/google/callback')
      .send({ code: 'g-prof-2', state: g2State });
    assert.equal(g2Res.status, 200);
    assert.equal(g2Res.body.data.user.name, 'Priya Updated');
    assert.equal(g2Res.body.data.user.avatarUrl, 'https://lh3.googleusercontent.com/a/priya-v2');
    assert.equal(g2Res.body.data.user.authProviders[0].displayName, 'Priya Updated');
    assert.equal(
      g2Res.body.data.user.authProviders[0].avatarUrl,
      'https://lh3.googleusercontent.com/a/priya-v2'
    );

    // GitHub login & repeat login sync updated name and avatar_url
    const gh1Start = await request.get('/api/auth/github');
    oauthService.setOAuthTransport(async ({ operation }) => {
      if (operation === 'github_exchange_code') return { access_token: 'gh-sync-1' };
      if (operation === 'github_get_user') {
        return {
          id: 991122,
          login: 'octo_dev',
          name: 'Octo One',
          avatar_url: 'https://avatars.githubusercontent.com/u/991122?v=1'
        };
      }
      return [{ email: 'octo.sync@oauth.test', verified: true, primary: true }];
    });
    const gh1Res = await request
      .post('/api/auth/github/callback')
      .send({ code: 'gh-prof-1', state: gh1Start.body.data.state });
    assert.equal(gh1Res.status, 200);
    assert.equal(gh1Res.body.data.user.name, 'Octo One');
    assert.equal(
      gh1Res.body.data.user.avatarUrl,
      'https://avatars.githubusercontent.com/u/991122?v=1'
    );

    const gh2Start = await request.get('/api/auth/github');
    oauthService.setOAuthTransport(async ({ operation }) => {
      if (operation === 'github_exchange_code') return { access_token: 'gh-sync-2' };
      if (operation === 'github_get_user') {
        return {
          id: 991122,
          login: 'octo_dev',
          name: 'Octo Two',
          avatar_url: 'https://avatars.githubusercontent.com/u/991122?v=2'
        };
      }
      return [{ email: 'octo.sync@oauth.test', verified: true, primary: true }];
    });
    const gh2Res = await request
      .post('/api/auth/github/callback')
      .send({ code: 'gh-prof-2', state: gh2Start.body.data.state });
    assert.equal(gh2Res.status, 200);
    assert.equal(gh2Res.body.data.user.name, 'Octo Two');
    assert.equal(
      gh2Res.body.data.user.avatarUrl,
      'https://avatars.githubusercontent.com/u/991122?v=2'
    );
    assert.equal(gh2Res.body.data.user.authProviders[0].displayName, 'Octo Two');
    assert.equal(
      gh2Res.body.data.user.authProviders[0].avatarUrl,
      'https://avatars.githubusercontent.com/u/991122?v=2'
    );
  });

  it('12. Clears legacy refreshToken cookie paths so browser OAuth login restores session cleanly via /api/auth/refresh', async () => {
    const { hashToken } = require('../src/utils/tokenUtils');
    const hash = await User.hashPassword('Password123!');
    const legacyUser = await User.create({
      name: 'Legacy Cookie User',
      email: 'legacy.cookie@oauth.test',
      passwordHash: hash,
      status: 'ACTIVE'
    });

    const staleRawToken = 'stale-legacy-revoked-refresh-token';
    await mongoose.connection.db.collection('refreshsessions').insertOne({
      userId: legacyUser._id,
      tokenHash: hashToken(staleRawToken),
      family: 'legacy-cookie-family-1',
      expiresAt: new Date(Date.now() + 86400000),
      isRevoked: true,
      revokedReason: 'Rotated'
    });

    // Minimal RFC 6265 cookie jar (keyed by name + exact path; longest matching path first)
    const rfcJar = new Map();
    const applySetCookies = (setCookieHeaders = []) => {
      for (const header of setCookieHeaders) {
        const parts = header.split(';').map((p) => p.trim());
        const eqIdx = parts[0].indexOf('=');
        const name = parts[0].slice(0, eqIdx);
        const value = parts[0].slice(eqIdx + 1);
        const pathAttr = parts.slice(1).find((p) => /^path=/i.test(p));
        const cookiePath = pathAttr ? pathAttr.slice(5) : '/';
        const expiresAttr = parts.slice(1).find((p) => /^expires=/i.test(p));
        const maxAgeAttr = parts.slice(1).find((p) => /^max-age=/i.test(p));
        const isExpired =
          (maxAgeAttr && Number(maxAgeAttr.slice(8)) <= 0) ||
          (expiresAttr && Date.parse(expiresAttr.slice(8)) <= Date.now());
        const key = `${name}::${cookiePath}`;
        if (isExpired) {
          rfcJar.delete(key);
        } else {
          rfcJar.set(key, { name, value, path: cookiePath });
        }
      }
    };
    const buildCookieHeader = (reqPath) =>
      [...rfcJar.values()]
        .filter((c) => reqPath === c.path || reqPath.startsWith(c.path === '/' ? '/' : `${c.path}/`) || c.path === reqPath)
        .sort((a, b) => b.path.length - a.path.length)
        .map((c) => `${c.name}=${c.value}`)
        .join('; ');

    // Simulate a browser holding a pre-migration cookie scoped to Path=/api/auth
    rfcJar.set('refreshToken::/api/auth', {
      name: 'refreshToken',
      value: staleRawToken,
      path: '/api/auth'
    });

    const startRes = await request.get('/api/auth/google');
    assert.equal(startRes.status, 200);
    applySetCookies(startRes.headers['set-cookie']);
    const state = startRes.body.data.state;
    const statePayload = oauthService.verifyOAuthState({ state, expectedProvider: 'google' });

    oauthService.setOAuthTransport(async ({ operation }) => {
      if (operation === 'google_exchange_code') {
        return { id_token: 'g-legacy-fix-id', access_token: 'g-legacy-fix-access' };
      }
      if (operation === 'google_verify_id_token') {
        return {
          iss: 'https://accounts.google.com',
          aud: process.env.GOOGLE_CLIENT_ID,
          exp: Math.floor(Date.now() / 1000) + 3600,
          nonce: statePayload.nonce,
          sub: 'google-legacy-cookie-sub',
          email: 'social.fresh@oauth.test',
          email_verified: true,
          name: 'Fresh Social User',
          picture: 'https://lh3.googleusercontent.com/a/fresh-social'
        };
      }
      throw new Error(`Unexpected op ${operation}`);
    });

    const cbRes = await request
      .get('/api/v1/auth/google/callback')
      .set('Accept', 'text/html')
      .set('Cookie', buildCookieHeader('/api/v1/auth/google/callback'))
      .query({ code: 'legacy-fix-code', state });

    assert.equal(cbRes.status, 302);
    assert.match(cbRes.headers.location, /\/oauth\/callback\?provider=google&status=success/);

    const cbSetCookies = cbRes.headers['set-cookie'] || [];
    const firstRefreshCookie = cbSetCookies.find((c) => c.startsWith('refreshToken='));
    assert.ok(cbSetCookies.some((c) => c.startsWith('oauth_state=;') && c.includes('Path=/api')));
    assert.ok(firstRefreshCookie && !firstRefreshCookie.startsWith('refreshToken=;'), 'Live Path=/api cookie should come before legacy clear headers');
    assert.ok(firstRefreshCookie.includes('Path=/api;'));
    assert.ok(
      cbSetCookies.some((c) => c.startsWith('refreshToken=;') && c.includes('Path=/api/auth')),
      'Legacy Path=/api/auth cookie should be cleared on OAuth callback'
    );
    assert.ok(
      cbSetCookies.some((c) => c.startsWith('refreshToken=;') && c.includes('Path=/api/v1/auth')),
      'Legacy Path=/api/v1/auth cookie should be cleared on OAuth callback'
    );
    assert.ok(
      cbSetCookies.some((c) => c.startsWith('refreshToken=;') && c.includes('Path=/;')),
      'Legacy Path=/ cookie should be cleared on OAuth callback'
    );

    applySetCookies(cbSetCookies);
    assert.equal(rfcJar.has('refreshToken::/api/auth'), false);
    assert.equal(rfcJar.has('refreshToken::/api'), true);

    // Subsequent POST /api/auth/refresh (matching OAuthCallbackPage) must succeed cleanly
    const refreshRes = await request
      .post('/api/auth/refresh')
      .set('Cookie', buildCookieHeader('/api/auth/refresh'))
      .send({});
    assert.equal(refreshRes.status, 200);
    assert.equal(refreshRes.body.success, true);
    assert.ok(refreshRes.body.data.accessToken);
    assert.equal(refreshRes.body.data.user.email, 'social.fresh@oauth.test');
    assert.equal(refreshRes.body.data.user.avatarUrl, 'https://lh3.googleusercontent.com/a/fresh-social');
  });

  it('13. Clears legacy refreshToken cookie paths on 401 cookie refresh failure without clearing /api', async () => {
    const { hashToken } = require('../src/utils/tokenUtils');
    const hash = await User.hashPassword('Password123!');
    const u = await User.create({
      name: 'Self Heal User',
      email: 'selfheal.cookie@oauth.test',
      passwordHash: hash,
      status: 'ACTIVE'
    });

    const staleRawToken = 'stale-revoked-self-heal-token';
    await mongoose.connection.db.collection('refreshsessions').insertOne({
      userId: u._id,
      tokenHash: hashToken(staleRawToken),
      family: 'self-heal-family-1',
      expiresAt: new Date(Date.now() + 86400000),
      isRevoked: true,
      revokedReason: 'Rotated'
    });

    const failRes = await request
      .post('/api/auth/refresh')
      .set('Cookie', [`refreshToken=${staleRawToken}`]);
    assert.equal(failRes.status, 401);

    const setCookies = failRes.headers['set-cookie'] || [];
    assert.ok(setCookies.some((c) => c.startsWith('refreshToken=;') && c.includes('Path=/api/auth')));
    assert.ok(setCookies.some((c) => c.startsWith('refreshToken=;') && c.includes('Path=/api/v1/auth')));
    assert.ok(setCookies.some((c) => c.startsWith('refreshToken=;') && c.includes('Path=/;')));
    assert.equal(
      setCookies.some((c) => c.startsWith('refreshToken=;') && c.includes('Path=/api;')),
      false,
      'Must NOT clear canonical Path=/api cookie on legacy 401 recovery'
    );
  });
});
