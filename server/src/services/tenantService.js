
const mongoose = require('mongoose');
const Tenant = require('../models/tenantModel');

// Allowed values defined by tenantModel.js.
const ALLOWED_TENANT_TYPES = [
    'college',
    'university',
    'organization'
];

const ALLOWED_TENANT_STATUSES = ['active', 'suspended'];

const ALLOWED_VERIFICATION_STATUSES = [
    'unverified',
    'pending',
    'verified',
    'rejected'
];

const TENANT_PROFILE_FIELDS = [
    'name',
    'email',
    'website',
    'contactPersonName',
    'contactPersonEmail',
    'contactPersonPhone',
    'address',
    'city',
    'state',
    'country',
    'postalCode',
    'logoUrl',
    'description'
];

const FIELD_MAX_LENGTHS = {
    name: 150,
    email: 254,
    website: 2048,
    contactPersonName: 150,
    contactPersonEmail: 254,
    contactPersonPhone: 30,
    address: 500,
    city: 100,
    state: 100,
    country: 100,
    postalCode: 20,
    logoUrl: 2048,
    description: 2000
};

const SLUG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Create an application error with an HTTP status code.
const createError = (message, statusCode) => {
    const error = new Error(message);
    error.statusCode = statusCode;
    return error;
};

// Validate a MongoDB document ID.
const validateTenantId = (tenantId) => {
    if (!tenantId) {
        throw createError('Tenant ID is required', 400);
    }

    if (!mongoose.isValidObjectId(tenantId)) {
        throw createError('Invalid tenant ID', 400);
    }
};

// Validate the admin ID supplied by the trusted caller.
const validateAdminId = (adminId) => {
    if (!adminId || !mongoose.isValidObjectId(adminId)) {
        throw createError('Valid admin ID is required', 400);
    }
};

// Normalize required text fields.
const normalizeRequiredString = (value, fieldName) => {
    if (typeof value !== 'string' || !value.trim()) {
        throw createError(`${fieldName} is required`, 400);
    }

    return value.trim();
};

// Normalize optional text fields.
// null and undefined mean "not provided"; an empty string can clear a field.
const normalizeOptionalString = (value, fieldName) => {
    if (value === undefined || value === null) {
        return undefined;
    }

    if (typeof value !== 'string') {
        throw createError(`${fieldName} must be a string`, 400);
    }

    return value.trim();
};

// Validate a field against its model length limit.
const validateFieldLength = (fieldName, value) => {
    const maxLength = FIELD_MAX_LENGTHS[fieldName];

    if (maxLength && value.length > maxLength) {
        throw createError(
            `${fieldName} cannot exceed ${maxLength} characters`,
            400
        );
    }
};

// Validate an optional email address.
const validateEmail = (email, fieldName = 'Email') => {
    if (email && !EMAIL_REGEX.test(email)) {
        throw createError(
            `Invalid ${fieldName.toLowerCase()} address`,
            400
        );
    }
};

// Validate an optional HTTP/HTTPS website URL.
const validateWebsite = (website) => {
    if (!website) {
        return;
    }

    try {
        const parsedUrl = new URL(website);

        if (
            !['http:', 'https:'].includes(parsedUrl.protocol) ||
            !parsedUrl.hostname
        ) {
            throw new Error('Invalid website URL');
        }
    } catch {
        throw createError('Invalid website URL', 400);
    }
};

// Validate and normalize a tenant slug.
const normalizeSlug = (slug) => {
    const normalized = normalizeRequiredString(
        slug,
        'Tenant slug'
    ).toLowerCase();

    if (
        normalized.length > 100 ||
        !SLUG_REGEX.test(normalized)
    ) {
        throw createError('Invalid tenant slug format', 400);
    }

    return normalized;
};

// Validate a tenant's optional profile fields.
const validateProfileData = (data) => {
    for (const [field, value] of Object.entries(data)) {
        if (value !== undefined) {
            validateFieldLength(field, value);
        }
    }

    if (Object.hasOwn(data, 'email')) {
        validateEmail(data.email);
    }

    if (Object.hasOwn(data, 'contactPersonEmail')) {
        validateEmail(data.contactPersonEmail, 'Contact email');
    }

    if (Object.hasOwn(data, 'website')) {
        validateWebsite(data.website);
    }
};

// Find a tenant or throw a 404 error.
const findTenantOrThrow = async (filter) => {
    const tenant = await Tenant.findOne(filter);

    if (!tenant) {
        throw createError('Tenant not found', 404);
    }

    return tenant;
};

// Create a tenant.
const createTenant = async ({
    name,
    slug,
    tenantType,
    email,
    website,
    contactPersonName,
    contactPersonEmail,
    contactPersonPhone,
    address,
    city,
    state,
    country,
    postalCode,
    logoUrl,
    description
} = {}) => {
    const normalizedName = normalizeRequiredString(
        name,
        'Tenant name'
    );

    validateFieldLength('name', normalizedName);

    const normalizedSlug = normalizeSlug(slug);

    const normalizedTenantType = normalizeRequiredString(
        tenantType,
        'Tenant type'
    ).toLowerCase();

    if (!ALLOWED_TENANT_TYPES.includes(normalizedTenantType)) {
        throw createError('Invalid tenant type', 400);
    }

    const optionalFields = {
        email,
        website,
        contactPersonName,
        contactPersonEmail,
        contactPersonPhone,
        address,
        city,
        state,
        country,
        postalCode,
        logoUrl,
        description
    };

    const normalizedFields = {};

    for (const [field, value] of Object.entries(optionalFields)) {
        const normalized = normalizeOptionalString(value, field);

        if (normalized !== undefined) {
            normalizedFields[field] = normalized;
        }
    }

    validateProfileData(normalizedFields);

    try {
        // The database unique index protects against duplicate slugs,
        // including concurrent create requests.
        return await Tenant.create({
            name: normalizedName,
            slug: normalizedSlug,
            tenantType: normalizedTenantType,
            ...normalizedFields
        });
    } catch (error) {
        if (error.code === 11000) {
            throw createError('Tenant slug is already in use', 409);
        }

        throw error;
    }
};

// Get a tenant by MongoDB ID.
const getTenantById = async (tenantId) => {
    validateTenantId(tenantId);

    return findTenantOrThrow({ _id: tenantId });
};

// Get a tenant by slug.
const getTenantBySlug = async (slug) => {
    const normalizedSlug = normalizeSlug(slug);

    return findTenantOrThrow({ slug: normalizedSlug });
};

// List tenants with pagination, search and optional filters.
const listTenants = async ({
    page = 1,
    limit = 10,
    search = '',
    status,
    tenantType,
    verificationStatus
} = {}) => {
    const pageNumber = Number(page);
    const pageSize = Number(limit);

    if (
        !Number.isInteger(pageNumber) ||
        pageNumber < 1 ||
        !Number.isInteger(pageSize) ||
        pageSize < 1 ||
        pageSize > 100
    ) {
        throw createError(
            'Page must be positive and limit must be between 1 and 100',
            400
        );
    }

    const filter = {};

    if (status !== undefined) {
        if (!ALLOWED_TENANT_STATUSES.includes(status)) {
            throw createError('Invalid tenant status filter', 400);
        }

        filter.status = status;
    }

    if (tenantType !== undefined) {
        if (typeof tenantType !== 'string') {
            throw createError('Invalid tenant type filter', 400);
        }

        const normalizedType = tenantType.trim().toLowerCase();

        if (!ALLOWED_TENANT_TYPES.includes(normalizedType)) {
            throw createError('Invalid tenant type filter', 400);
        }

        filter.tenantType = normalizedType;
    }

    if (verificationStatus !== undefined) {
        if (
            !ALLOWED_VERIFICATION_STATUSES.includes(verificationStatus)
        ) {
            throw createError(
                'Invalid verification status filter',
                400
            );
        }

        filter.verificationStatus = verificationStatus;
    }

    if (typeof search !== 'string') {
        throw createError('Search must be a string', 400);
    }

    const normalizedSearch = search.trim();

    if (normalizedSearch) {
        // Escape regex metacharacters so search text is treated literally.
        const escapedSearch = normalizedSearch.replace(
            /[.*+?^${}()|[\]\\]/g,
            '\\$&'
        );

        const searchRegex = new RegExp(escapedSearch, 'i');

        filter.$or = [
            { name: searchRegex },
            { slug: searchRegex },
            { email: searchRegex }
        ];
    }

    const skip = (pageNumber - 1) * pageSize;

    const [tenants, total] = await Promise.all([
        Tenant.find(filter)
            .sort({ createdAt: -1, _id: -1 })
            .skip(skip)
            .limit(pageSize),
        Tenant.countDocuments(filter)
    ]);

    return {
        tenants,
        pagination: {
            page: pageNumber,
            limit: pageSize,
            total,
            totalPages: Math.ceil(total / pageSize)
        }
    };
};

// Update tenant profile fields.
const updateTenant = async (tenantId, updates) => {
    validateTenantId(tenantId);

    if (
        !updates ||
        typeof updates !== 'object' ||
        Array.isArray(updates)
    ) {
        throw createError('Valid tenant updates are required', 400);
    }

    const updateKeys = Object.keys(updates);

    if (updateKeys.length === 0) {
        throw createError('No tenant updates provided', 400);
    }

    const invalidFields = updateKeys.filter(
        (field) => !TENANT_PROFILE_FIELDS.includes(field)
    );

    if (invalidFields.length > 0) {
        throw createError(
            `Unsupported tenant fields: ${invalidFields.join(', ')}`,
            400
        );
    }

    const updateData = {};

    for (const field of updateKeys) {
        if (field === 'name') {
            updateData.name = normalizeRequiredString(
                updates.name,
                'Tenant name'
            );
        } else {
            const normalizedValue = normalizeOptionalString(
                updates[field],
                field
            );

            // Empty string or null clears an optional field.
            updateData[field] = normalizedValue ?? '';
        }
    }

    validateProfileData(updateData);

    const tenant = await findTenantOrThrow({ _id: tenantId });

    Object.assign(tenant, updateData);

    await tenant.save();

    return tenant;
};

// Update tenant account status.
const updateTenantStatus = async (tenantId, status) => {
    validateTenantId(tenantId);

    if (!ALLOWED_TENANT_STATUSES.includes(status)) {
        throw createError('Invalid tenant status', 400);
    }

    const tenant = await findTenantOrThrow({ _id: tenantId });

    tenant.status = status;

    await tenant.save();

    return tenant;
};

// Mark a tenant as verified.
const verifyTenant = async (tenantId, adminId) => {
    validateTenantId(tenantId);
    validateAdminId(adminId);

    const tenant = await findTenantOrThrow({ _id: tenantId });

    tenant.verificationStatus = 'verified';
    tenant.verifiedAt = new Date();
    tenant.verifiedBy = adminId;

    await tenant.save();

    return tenant;
};

// Mark a tenant as rejected.
const rejectTenant = async (tenantId, adminId) => {
    validateTenantId(tenantId);
    validateAdminId(adminId);

    const tenant = await findTenantOrThrow({ _id: tenantId });

    tenant.verificationStatus = 'rejected';
    tenant.verifiedAt = null;
    tenant.verifiedBy = null;

    await tenant.save();

    return tenant;
};

module.exports = {
    createTenant,
    getTenantById,
    getTenantBySlug,
    listTenants,
    updateTenant,
    updateTenantStatus,
    verifyTenant,
    rejectTenant
};
