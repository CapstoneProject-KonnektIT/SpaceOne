
const mongoose = require('mongoose');

const userTenantSchema = new mongoose.Schema(
    {
        // Global user account
        userId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User',
            required: true,
        },

        // College or organization
        tenantId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Tenant',
            required: true,
        },

        // Role within this specific tenant
        role: {
            type: String,
            enum: ['student', 'faculty', 'tpo', 'tenantAdmin'],
            required: true,
        },

        // Membership lifecycle
        membershipStatus: {
            type: String,
            enum: ['pending', 'active', 'suspended', 'rejected', 'completed'],
            default: 'pending',
            required: true,
        },

        // Tenant-specific member identifier
        memberCode: {
            type: String,
            trim: true,
            default: '',
            maxlength: 100,
        },
    },
    {
        timestamps: true,
    }
);

// One membership record per user per tenant.
userTenantSchema.index(
    { userId: 1, tenantId: 1 },
    {
        unique: true,
        name: 'unique_user_membership_per_tenant',
    }
);

// A user can have only one active student membership across tenants.
userTenantSchema.index(
    { userId: 1 },
    {
        unique: true,
        partialFilterExpression: {
            role: 'student',
            membershipStatus: 'active',
        },
        name: 'one_active_student_enrollment_per_user',
    }
);

const UserTenant =
    mongoose.models.UserTenant ||
    mongoose.model('UserTenant', userTenantSchema);

module.exports = UserTenant;
