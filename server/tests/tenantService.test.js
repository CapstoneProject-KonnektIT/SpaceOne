const { describe, it, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const { resolveTestDbUri } = require('./helpers/testDbUri');

const TEST_DB_URI = resolveTestDbUri('tenant');
process.env.NODE_ENV = 'test';

const Tenant = require('../src/models/tenantModel');
const { createTenant } = require('../src/services/tenantService');

describe('Tenant Service Tests (mydv)', () => {
  before(async () => {
    if (mongoose.connection.readyState === 0) {
      await mongoose.connect(TEST_DB_URI);
    }
  });

  beforeEach(async () => {
    await Tenant.deleteMany({});
  });

  after(async () => {
    if (mongoose.connection.readyState !== 0) {
      await mongoose.connection.dropDatabase();
      await mongoose.connection.close();
    }
  });

  it('creates a tenant with valid data', async () => {
    const tenant = await createTenant({
      name: '  SpaceOne College  ',
      slug: 'SPACEONE-COLLEGE',
      tenantType: 'COLLEGE',
      email: 'admin@example.com',
      website: 'https://example.com'
    });

    assert.equal(tenant.name, 'SpaceOne College');
    assert.equal(tenant.slug, 'spaceone-college');
    assert.equal(tenant.tenantType, 'college');
    assert.equal(tenant.email, 'admin@example.com');
    assert.equal(tenant.status, 'active');
    assert.equal(tenant.verificationStatus, 'unverified');

    const savedTenant = await Tenant.findById(tenant._id);
    assert.notEqual(savedTenant, null);
  });

  it('rejects a tenant with a missing name', async () => {
    await assert.rejects(
      () =>
        createTenant({
          slug: 'missing-name',
          tenantType: 'college'
        }),
      (err) => err.statusCode === 400
    );

    assert.equal(await Tenant.countDocuments(), 0);
  });

  it('rejects duplicate tenant slugs', async () => {
    const tenantData = {
      name: 'SpaceOne College',
      slug: 'spaceone-college',
      tenantType: 'college'
    };

    await createTenant(tenantData);

    await assert.rejects(
      () =>
        createTenant({
          ...tenantData,
          name: 'Another College'
        }),
      (err) => err.statusCode === 409
    );

    assert.equal(await Tenant.countDocuments(), 1);
  });
});
