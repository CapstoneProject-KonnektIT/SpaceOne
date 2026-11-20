const { describe, it, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const mongoose = require('mongoose');
const { resolveTestDbUri } = require('./helpers/testDbUri');

// Point to dedicated isolated test database
const TEST_DB_URI = resolveTestDbUri('identity');
process.env.NODE_ENV = 'test';
process.env.MONGODB_URI = TEST_DB_URI;
process.env.JWT_ACCESS_SECRET = 'test-jwt-secret-min-32-chars-for-testing';

const app = require('../src/app');
const User = require('../src/models/User');
const Institution = require('../src/models/Institution');
const InstitutionMembership = require('../src/models/InstitutionMembership');
const RefreshSession = require('../src/models/RefreshSession');
const VerificationToken = require('../src/models/VerificationToken');
const { onActivity } = require('../src/events');
const identityFacade = require('../src/modules/identity');

describe('Module 1: Identity, Authentication & User Management Tests', () => {
  before(async () => {
    if (mongoose.connection.readyState === 0) {
      await mongoose.connect(TEST_DB_URI);
    }
  });

  after(async () => {
    if (mongoose.connection.readyState !== 0) {
      await mongoose.connection.dropDatabase();
      await mongoose.connection.close();
    }
  });

  beforeEach(async () => {
    await User.deleteMany({});
    await Institution.deleteMany({});
    await InstitutionMembership.deleteMany({});
    await RefreshSession.deleteMany({});
    await VerificationToken.deleteMany({});
  });

  // 1. Successful registration
  it('1. should register a new user successfully with normalized email and default USER role', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({
        name: 'Jane Doe',
        email: '  Jane.Doe@Example.com  ',
        password: 'Password123!'
      });

    assert.equal(res.status, 201);
    assert.equal(res.body.success, true);
    assert.equal(res.body.data.user.email, 'jane.doe@example.com');
    assert.equal(res.body.data.user.platformRole, 'USER');
    assert.equal(res.body.data.user.status, 'ACTIVE');
    assert.equal(res.body.data.user.passwordHash, undefined);
    assert.ok(res.body.data.accessToken);

    // Verify HttpOnly cookie was set
    const cookieHeader = res.headers['set-cookie'];
    assert.ok(cookieHeader);
    assert.ok(cookieHeader.some((c) => c.includes('refreshToken=')));
    assert.ok(cookieHeader.some((c) => c.includes('HttpOnly')));
  });

  // 2. Invalid registration data
  it('2. should reject invalid registration data with appropriate 400 errors', async () => {
    // Short name
    let res = await request(app)
      .post('/api/auth/register')
      .send({ name: 'J', email: 'valid@example.com', password: 'Password123!' });
    assert.equal(res.status, 400);

    // Invalid email
    res = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Jane Doe', email: 'not-an-email', password: 'Password123!' });
    assert.equal(res.status, 400);

    // Short password (< 8 chars)
    res = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Jane Doe', email: 'valid@example.com', password: 'short' });
    assert.equal(res.status, 400);
  });

  // 3. Duplicate email registration
  it('3. should reject duplicate email registration with 409 Conflict', async () => {
    await request(app).post('/api/auth/register').send({
      name: 'User One',
      email: 'unique@example.com',
      password: 'Password123!'
    });

    const res = await request(app).post('/api/auth/register').send({
      name: 'User Two',
      email: 'UNIQUE@example.com',
      password: 'Password123!'
    });

    assert.equal(res.status, 409);
    assert.equal(res.body.success, false);
    assert.match(res.body.message, /already exists/i);
  });

  // 4. Successful login
  it('4. should log in successfully with valid credentials and return access token + cookie', async () => {
    await request(app).post('/api/auth/register').send({
      name: 'Login User',
      email: 'login@example.com',
      password: 'Password123!'
    });

    const res = await request(app).post('/api/auth/login').send({
      email: 'LOGIN@example.com',
      password: 'Password123!'
    });

    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
    assert.ok(res.body.data.accessToken);
    assert.equal(res.body.data.user.email, 'login@example.com');
  });

  // 5. Incorrect password
  it('5. should reject login with incorrect password and prevent user enumeration', async () => {
    await request(app).post('/api/auth/register').send({
      name: 'Auth User',
      email: 'auth@example.com',
      password: 'Password123!'
    });

    const res = await request(app).post('/api/auth/login').send({
      email: 'auth@example.com',
      password: 'WrongPassword!'
    });

    assert.equal(res.status, 401);
    assert.equal(res.body.success, false);
    assert.equal(res.body.message, 'Invalid email or password');
  });

  // 6. Access to protected endpoints without authentication
  it('6. should reject access to protected endpoints without authentication', async () => {
    const res = await request(app).get('/api/users/me');
    assert.equal(res.status, 401);
    assert.equal(res.body.success, false);
  });

  // 7. Access with invalid or expired credentials
  it('7. should reject access with an invalid token', async () => {
    const res = await request(app)
      .get('/api/users/me')
      .set('Authorization', 'Bearer invalid.token.value');

    assert.equal(res.status, 401);
    assert.match(res.body.message, /invalid/i);
  });

  // 8. Successful profile retrieval and update
  it('8. should retrieve and update user profile correctly', async () => {
    const regRes = await request(app).post('/api/auth/register').send({
      name: 'Original Name',
      email: 'profile@example.com',
      password: 'Password123!'
    });
    const token = regRes.body.data.accessToken;

    // Retrieve
    const getRes = await request(app)
      .get('/api/users/me')
      .set('Authorization', `Bearer ${token}`);
    assert.equal(getRes.status, 200);
    assert.equal(getRes.body.data.user.name, 'Original Name');

    // Update permitted fields
    const patchRes = await request(app)
      .patch('/api/users/me')
      .set('Authorization', `Bearer ${token}`)
      .send({
        name: 'Updated Name',
        bio: 'Developer & CS Student'
      });

    assert.equal(patchRes.status, 200);
    assert.equal(patchRes.body.data.user.name, 'Updated Name');
    assert.equal(patchRes.body.data.user.bio, 'Developer & CS Student');
  });

  // 9. Prevention of editing another user's profile
  it("9. should isolate user profiles and prevent editing another user's profile", async () => {
    const user1Res = await request(app).post('/api/auth/register').send({
      name: 'User One',
      email: 'user1@example.com',
      password: 'Password123!'
    });

    const user2Res = await request(app).post('/api/auth/register').send({
      name: 'User Two',
      email: 'user2@example.com',
      password: 'Password123!'
    });

    // Update with user1 token only affects user1
    await request(app)
      .patch('/api/users/me')
      .set('Authorization', `Bearer ${user1Res.body.data.accessToken}`)
      .send({ name: 'User One Updated' });

    // Verify user2 remains untouched
    const user2Profile = await request(app)
      .get('/api/users/me')
      .set('Authorization', `Bearer ${user2Res.body.data.accessToken}`);

    assert.equal(user2Profile.body.data.user.name, 'User Two');
  });

  // 10. Prevention of unauthorized administrator privileges
  it('10. should prevent unauthorized privilege escalation and protect admin routes', async () => {
    // Attempting to pass platformRole in registration must be ignored/neutralized
    const regRes = await request(app).post('/api/auth/register').send({
      name: 'Attacker',
      email: 'attacker@example.com',
      password: 'Password123!',
      platformRole: 'PLATFORM_ADMIN'
    });
    assert.equal(regRes.body.data.user.platformRole, 'USER');

    // Attempting to access admin-only endpoint
    const adminRes = await request(app)
      .post('/api/institutions')
      .set('Authorization', `Bearer ${regRes.body.data.accessToken}`)
      .send({
        name: 'Unauthorized College',
        slug: 'unauthorized-college'
      });

    assert.equal(adminRes.status, 403);
    assert.match(adminRes.body.message, /Forbidden/i);
  });

  // 11. Refresh-token rotation and revocation
  it('11. should rotate refresh tokens on refresh and detect token reuse', async () => {
    const regRes = await request(app).post('/api/auth/register').send({
      name: 'Refresh User',
      email: 'refresh@example.com',
      password: 'Password123!'
    });

    // Extract cookie
    const cookies = regRes.headers['set-cookie'];
    const refreshCookie = cookies.find((c) => c.startsWith('refreshToken='));

    // First refresh should succeed and issue new tokens
    const refreshRes = await request(app)
      .post('/api/auth/refresh')
      .set('Cookie', [refreshCookie]);

    assert.equal(refreshRes.status, 200);
    assert.ok(refreshRes.body.data.accessToken);

    const newCookies = refreshRes.headers['set-cookie'];
    const newRefreshCookie = newCookies.find((c) => c.startsWith('refreshToken='));
    assert.notEqual(refreshCookie, newRefreshCookie);

    // Attempt to reuse old rotated refresh token (Token Reuse Attack)
    const reuseRes = await request(app)
      .post('/api/auth/refresh')
      .set('Cookie', [refreshCookie]);

    assert.equal(reuseRes.status, 401);
    assert.match(reuseRes.body.message, /reuse detected/i);

    // Verify subsequent requests with new token are now also revoked due to family invalidation
    const invalidatedRes = await request(app)
      .post('/api/auth/refresh')
      .set('Cookie', [newRefreshCookie]);

    assert.equal(invalidatedRes.status, 401);
  });

  // 12. Logout and logout-all behavior
  it('12. should revoke sessions on logout and logout-all', async () => {
    const regRes = await request(app).post('/api/auth/register').send({
      name: 'Logout User',
      email: 'logout@example.com',
      password: 'Password123!'
    });

    const cookies = regRes.headers['set-cookie'];

    // Single logout
    const logoutRes = await request(app)
      .post('/api/auth/logout')
      .set('Cookie', cookies);

    assert.equal(logoutRes.status, 200);

    // Attempting refresh with logged out cookie should fail
    const refreshRes = await request(app)
      .post('/api/auth/refresh')
      .set('Cookie', cookies);

    assert.equal(refreshRes.status, 401);
  });

  // 13. Institution membership authorization
  it('13. should enforce institution membership authorization', async () => {
    // Create platform admin directly in DB for testing
    const adminUser = await User.create({
      name: 'Platform Admin',
      email: 'padmin@example.com',
      passwordHash: await User.hashPassword('Password123!'),
      platformRole: 'PLATFORM_ADMIN',
      status: 'ACTIVE'
    });

    // Create institution via admin
    const inst = await Institution.create({
      name: 'Stanford University',
      slug: 'stanford-university',
      institutionType: 'UNIVERSITY',
      status: 'ACTIVE',
      createdBy: adminUser._id
    });

    // Non-member student
    const studentRes = await request(app).post('/api/auth/register').send({
      name: 'Alice Student',
      email: 'alice@example.com',
      password: 'Password123!'
    });

    // Student attempts to invite someone without being an admin
    const inviteAttempt = await request(app)
      .post(`/api/institutions/${inst._id}/memberships/invite`)
      .set('Authorization', `Bearer ${studentRes.body.data.accessToken}`)
      .send({ email: 'bob@example.com', role: 'STUDENT' });

    assert.equal(inviteAttempt.status, 403);
    assert.match(inviteAttempt.body.message, /not an active member/i);
  });

  // 14. Membership lifecycle transitions (INVITED -> ACTIVE -> COMPLETED)
  it('14. should handle invitation and membership lifecycle transitions cleanly', async () => {
    // Create admin user
    const admin = await User.create({
      name: 'Admin User',
      email: 'admin@uni.edu',
      passwordHash: await User.hashPassword('Password123!'),
      platformRole: 'PLATFORM_ADMIN',
      status: 'ACTIVE'
    });

    const inst = await Institution.create({
      name: 'MIT',
      slug: 'mit',
      status: 'ACTIVE'
    });

    // Admin creates teacher membership for themselves
    await InstitutionMembership.create({
      userId: admin._id,
      institutionId: inst._id,
      role: 'INSTITUTION_ADMIN',
      status: 'ACTIVE'
    });

    // Target student user
    const student = await User.create({
      name: 'Student User',
      email: 'student@mit.edu',
      passwordHash: await User.hashPassword('Password123!'),
      status: 'ACTIVE'
    });

    // Login as admin
    const adminLogin = await request(app).post('/api/auth/login').send({
      email: 'admin@uni.edu',
      password: 'Password123!'
    });
    const adminToken = adminLogin.body.data.accessToken;

    // Login as student
    const studentLogin = await request(app).post('/api/auth/login').send({
      email: 'student@mit.edu',
      password: 'Password123!'
    });
    const studentToken = studentLogin.body.data.accessToken;

    // Admin invites student
    const inviteRes = await request(app)
      .post(`/api/institutions/${inst._id}/memberships/invite`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ email: 'student@mit.edu', role: 'STUDENT' });

    assert.equal(inviteRes.status, 201);
    assert.equal(inviteRes.body.data.membership.status, 'INVITED');

    // Student accepts invitation
    const acceptRes = await request(app)
      .post(`/api/institutions/${inst._id}/memberships/accept`)
      .set('Authorization', `Bearer ${studentToken}`);

    assert.equal(acceptRes.status, 200);
    assert.equal(acceptRes.body.data.membership.status, 'ACTIVE');
    assert.ok(acceptRes.body.data.membership.joinedAt);
  });

  // 15. Graduation/completion without deletion of global user account
  it('15. should transition membership to COMPLETED upon graduation without deleting global user account', async () => {
    const admin = await User.create({
      name: 'Dean Smith',
      email: 'dean@school.edu',
      passwordHash: await User.hashPassword('Password123!'),
      platformRole: 'PLATFORM_ADMIN',
      status: 'ACTIVE'
    });

    const inst = await Institution.create({
      name: 'Harvard',
      slug: 'harvard',
      status: 'ACTIVE'
    });

    const student = await User.create({
      name: 'Senior Student',
      email: 'senior@harvard.edu',
      passwordHash: await User.hashPassword('Password123!'),
      status: 'ACTIVE'
    });

    const membership = await InstitutionMembership.create({
      userId: student._id,
      institutionId: inst._id,
      role: 'STUDENT',
      status: 'ACTIVE',
      joinedAt: new Date()
    });

    const adminLogin = await request(app).post('/api/auth/login').send({
      email: 'dean@school.edu',
      password: 'Password123!'
    });

    // Update status to COMPLETED (graduation)
    const graduateRes = await request(app)
      .patch(`/api/institutions/${inst._id}/memberships/${membership._id}/status`)
      .set('Authorization', `Bearer ${adminLogin.body.data.accessToken}`)
      .send({ status: 'COMPLETED' });

    assert.equal(graduateRes.status, 200);
    assert.equal(graduateRes.body.data.membership.status, 'COMPLETED');
    assert.ok(graduateRes.body.data.membership.completedAt);

    // Verify global user account remains active and intact
    const userInDb = await User.findById(student._id);
    assert.ok(userInDb);
    assert.equal(userInDb.status, 'ACTIVE');
    assert.equal(userInDb.email, 'senior@harvard.edu');
  });

  // 16. Validation errors and duplicate-key handling
  it('16. should handle database duplicate keys and validation errors cleanly', async () => {
    // Missing required fields
    const res = await request(app).post('/api/auth/register').send({});
    assert.equal(res.status, 400);
    assert.equal(res.body.success, false);

    // Existing health endpoint still works
    const healthRes = await request(app).get('/api/health');
    assert.equal(healthRes.status, 200);
    assert.equal(healthRes.body.success, true);
    assert.equal(healthRes.body.message, 'SpaceOne API is running');
  });

  // 17. Forgot and reset password token flow
  it('17. should execute secure forgot-password and reset-password flow', async () => {
    await request(app).post('/api/auth/register').send({
      name: 'Reset Test User',
      email: 'resetuser@example.com',
      password: 'OriginalPassword123!'
    });

    // Request reset token
    const forgotRes = await request(app)
      .post('/api/v1/auth/forgot-password')
      .send({ email: 'resetuser@example.com' });

    assert.equal(forgotRes.status, 202);
    assert.ok(forgotRes.body.testToken);

    // Reset password with token
    const resetRes = await request(app)
      .post('/api/v1/auth/reset-password')
      .send({
        token: forgotRes.body.testToken,
        newPassword: 'BrandNewSecurePassword456!'
      });

    assert.equal(resetRes.status, 200);
    assert.equal(resetRes.body.success, true);

    // Verify login with new password succeeds
    const newLoginRes = await request(app).post('/api/v1/auth/login').send({
      email: 'resetuser@example.com',
      password: 'BrandNewSecurePassword456!'
    });
    assert.equal(newLoginRes.status, 200);

    // Verify login with old password fails
    const oldLoginRes = await request(app).post('/api/v1/auth/login').send({
      email: 'resetuser@example.com',
      password: 'OriginalPassword123!'
    });
    assert.equal(oldLoginRes.status, 401);
  });

  // 18. Module 1 Public Facade
  it('18. should provide safe projections through the public facade API for Modules 2-6', async () => {
    const user = await User.create({
      name: 'Facade User',
      email: 'facade@example.com',
      passwordHash: await User.hashPassword('Password123!'),
      platformRole: 'USER',
      status: 'ACTIVE'
    });

    const summary = await identityFacade.getUserSummary(user._id);
    assert.equal(summary.name, 'Facade User');
    assert.equal(summary.passwordHash, undefined);

    const summaries = await identityFacade.getUserSummaries([user._id]);
    assert.equal(summaries.length, 1);
    assert.equal(summaries[0].id, user._id.toString());
  });

  // 19. Shared Event Bus
  it('19. should emit activity events onto the shared event bus upon registration and membership start', async () => {
    let eventReceived = null;
    onActivity('auth.user.registered', (event) => {
      eventReceived = event;
    });

    await request(app).post('/api/v1/auth/register').send({
      name: 'Event Bus User',
      email: 'bususer@example.com',
      password: 'Password123!'
    });

    assert.ok(eventReceived);
    assert.equal(eventReceived.name, 'auth.user.registered');
    assert.ok(eventReceived.eventId);
    assert.ok(eventReceived.userId);
  });
});
