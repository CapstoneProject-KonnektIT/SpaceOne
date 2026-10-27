
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');

const Tenant = require('../src/models/tenantModel');
const { createTenant } = require('../src/services/tenantService');

let mongoServer;


beforeAll(async () => {
    try {
        console.log('[TEST] Starting MongoDB Memory Server...');

        mongoServer = await MongoMemoryServer.create();

        console.log('[TEST] MongoDB URI:', mongoServer.getUri());
        console.log('[TEST] Connecting Mongoose...');

        await mongoose.connect(mongoServer.getUri(), {
            runtimeAdapters: {
                os: require('os'),
            },
        });

        console.log('[TEST] Mongoose connected successfully.');
    } catch (error) {
        console.error('[TEST] Database setup failed:', error);
        throw error;
    }
}, 60000);


afterEach(async () => {
    await Tenant.deleteMany({});
});

afterAll(async () => {
    await mongoose.disconnect();

    if (mongoServer) {
        await mongoServer.stop();
    }
});

describe('createTenant', () => {
    test('creates a tenant with valid data', async () => {
        const tenant = await createTenant({
            name: '  SpaceOne College  ',
            slug: 'SPACEONE-COLLEGE',
            tenantType: 'COLLEGE',
            email: 'admin@example.com',
            website: 'https://example.com'
        });

        expect(tenant.name).toBe('SpaceOne College');
        expect(tenant.slug).toBe('spaceone-college');
        expect(tenant.tenantType).toBe('college');
        expect(tenant.email).toBe('admin@example.com');
        expect(tenant.status).toBe('active');
        expect(tenant.verificationStatus).toBe('unverified');

        const savedTenant = await Tenant.findById(tenant._id);

        expect(savedTenant).not.toBeNull();
    });

    test('rejects a tenant with a missing name', async () => {
        await expect(
            createTenant({
                slug: 'missing-name',
                tenantType: 'college'
            })
        ).rejects.toMatchObject({
            statusCode: 400
        });

        expect(await Tenant.countDocuments()).toBe(0);
    });

    test('rejects duplicate tenant slugs', async () => {
        const tenantData = {
            name: 'SpaceOne College',
            slug: 'spaceone-college',
            tenantType: 'college'
        };

        await createTenant(tenantData);

        await expect(
            createTenant({
                ...tenantData,
                name: 'Another College'
            })
        ).rejects.toMatchObject({
            statusCode: 409
        });

        expect(await Tenant.countDocuments()).toBe(1);
    });
});
