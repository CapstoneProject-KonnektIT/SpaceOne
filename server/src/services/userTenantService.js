const mongoose = require('mongoose');
const UserTenant = require('../models/userTenantModel');
const { invalidateUserAuthorization } = require('../modules/rbac/sessionSecurity');

const ALLOWED_ROLES = [
    'student',
    'faculty',
    'tpo',
    'tenantAdmin'
];

const ALLOWED_MEMBERSHIP_STATUSES = [
    'pending',
    'active',
    'suspended',
    'rejected',
    'completed'
];

// creating the error function to handle the error in this service
const createError = (message, statusCode) => {
    const error = new Error(message);
    error.statusCode = statusCode;
    return error;
}

// Create Membership to link the user to the tenant
const createMembership = async ({ userId, tenantId, role, membershipStatus, memberCode }) => {

    // validating the UserID
    if (!userId || !mongoose.isValidObjectId(userId)) {
        throw createError("UserId is required or invalid", 400);
    }

    // validating the tenantID
    if (!tenantId || !mongoose.isValidObjectId(tenantId)) {
        throw createError("TenantId is required or invalid", 400);
    }

    // validating and checking weather the entered role is valid or not
    if (!role || !ALLOWED_ROLES.includes(role)) {
        throw createError("Entered Role is not valid", 400);
    }

    // validating the membership status if the given membership status is valid or not
    if (membershipStatus !== 'undefined' && (typeof membershipStatus !== 'string' || !ALLOWED_MEMBERSHIP_STATUSES.includes(membershipStatus))) {
        throw createError("Membership Status is not valid", 400);
    }

    // checking the membercode and validating it that the code is clean and valid
    if (
        memberCode !== undefined &&
        typeof memberCode !== 'string'
    ) {
        throw createError('Member code must be a string', 400);
    }

    // cleaning the membercode
    if (memberCode !== undefined && memberCode.trim().length > 100) {
        throw createError(
            'Member code cannot exceed 100 characters',
            400
        );
    }


    // Create the memberShip
    try {

        const memberShip = await UserTenant.create({
            userId,
            tenantId,
            role,
            ...(membershipStatus !== undefined && { membershipStatus }),
            ...(memberCode !== undefined && { memberCode: memberCode.trim() })
        })
        return memberShip

    } catch (error) {
        if (error.code === 11000) {
            if (error.message.includes('one_active_student_enrollment_per_user')) {
                throw createError(
                    'User already has an active student enrollment',
                    409
                );
            }
            throw createError(
                'User already has a membership in this tenant',
                409
            );
        }

        // handling errors other than error.code == 11000
        throw error;
    }
}

// fetching the membership details
const getMembershipById = async (membershipId) => {
    if (!membershipId || !mongoose.isValidObjectId(membershipId)) {
        throw createError('Valid membership ID is required', 400);
    }

    const membership = await UserTenant.findById(membershipId);

    if (!membership) {
        throw createError('Membership not found', 404);
    }

    return membership;
};


const getUserMemberships = async (userId) => {
    if (!userId || !mongoose.isValidObjectId(userId)) {
        throw createError('Valid user ID is required', 400);
    }

    return UserTenant.find({ userId })
        .sort({ createdAt: -1 });
};




const updateMembershipStatus = async (membershipId, membershipStatus) => {
    if (
        !membershipId ||
        !mongoose.isValidObjectId(membershipId)
    ) {
        throw createError('Valid membership ID is required', 400);
    }

    if (
        typeof membershipStatus !== 'string' ||
        !ALLOWED_MEMBERSHIP_STATUSES.includes(membershipStatus)
    ) {
        throw createError('Invalid membership status', 400);
    }

    const membership = await UserTenant.findById(membershipId);

    if (!membership) {
        throw createError('Membership not found', 404);
    }

    membership.membershipStatus = membershipStatus;

    const saved = await membership.save();
    if (membershipStatus !== 'active') {
        await invalidateUserAuthorization(
            membership.userId,
            `Tenant membership status changed to ${membershipStatus}`
        );
    }
    return saved;
};

const updateMembershipRole = async (membershipId, role) => {
    if (
        !membershipId ||
        !mongoose.isValidObjectId(membershipId)
    ) {
        throw createError('Valid membership ID is required', 400);
    }

    if (
        typeof role !== 'string' ||
        !ALLOWED_ROLES.includes(role)
    ) {
        throw createError('Invalid membership role', 400);
    }

    const membership = await UserTenant.findById(membershipId);

    if (!membership) {
        throw createError('Membership not found', 404);
    }

    membership.role = role;

    const saved = await membership.save();
    await invalidateUserAuthorization(
        membership.userId,
        `Tenant membership role changed to ${role}`
    );
    return saved;
};



const updateMemberCode = async (membershipId, memberCode) => {
    if (
        !membershipId ||
        !mongoose.isValidObjectId(membershipId)
    ) {
        throw createError('Valid membership ID is required', 400);
    }

    if (typeof memberCode !== 'string') {
        throw createError('Member code must be a string', 400);
    }

    const normalizedMemberCode = memberCode.trim();

    if (normalizedMemberCode.length > 100) {
        throw createError(
            'Member code cannot exceed 100 characters',
            400
        );
    }

    const membership = await UserTenant.findById(membershipId);

    if (!membership) {
        throw createError('Membership not found', 404);
    }

    membership.memberCode = normalizedMemberCode;

    return membership.save();
};

const deleteMembership = async (membershipId) => {
    if (
        !membershipId ||
        !mongoose.isValidObjectId(membershipId)
    ) {
        throw createError('Valid membership ID is required', 400);
    }

    const membership = await UserTenant.findById(membershipId);

    if (!membership) {
        throw createError('Membership not found', 404);
    }

    const userId = membership.userId;
    await membership.deleteOne();
    await invalidateUserAuthorization(userId, 'Tenant membership deleted');

    return {
        success: true,
        message: 'Membership deleted successfully'
    };
};


module.exports = {
    createMembership,
    getMembershipById,
    getUserMemberships,
    updateMembershipStatus,
    updateMembershipRole,
    updateMemberCode,
    deleteMembership
}