
const mongoose = require('mongoose');

const DocumentVerificationHistory = require(
    '../models/documentVerificationHistoryModel'
);
const TenantDocument = require('../models/tenantDocumentModel');

const ALLOWED_DECISIONS = ['verified', 'rejected'];

const createError = (message, statusCode) => {
    const error = new Error(message);
    error.statusCode = statusCode;
    return error;
};

const handleDatabaseError = (error) => {
    if (error.statusCode) {
        throw error;
    }

    if (error.code === 11000) {
        throw createError(
            'A review record already exists for this submission version',
            409
        );
    }

    if (
        error.name === 'ValidationError' ||
        error.name === 'CastError'
    ) {
        throw createError(error.message, 400);
    }

    throw error;
};

// Create an immutable review-history record.
const createVerificationHistory = async ({
    tenantDocumentId,
    submissionVersion,
    fileReference,
    reviewerId,
    decision,
    reason = '',
}) => {
    if (!mongoose.isValidObjectId(tenantDocumentId)) {
        throw createError('Invalid tenant document ID', 400);
    }

    if (!mongoose.isValidObjectId(reviewerId)) {
        throw createError('Invalid reviewer ID', 400);
    }

    if (
        !Number.isInteger(submissionVersion) ||
        submissionVersion < 1
    ) {
        throw createError(
            'Submission version must be a positive whole number',
            400
        );
    }

    if (!ALLOWED_DECISIONS.includes(decision)) {
        throw createError('Invalid review decision', 400);
    }

    if (
        typeof fileReference !== 'string' ||
        !fileReference.trim() ||
        fileReference.trim().length > 1000
    ) {
        throw createError('Invalid file reference', 400);
    }

    if (typeof reason !== 'string' || reason.length > 1000) {
        throw createError(
            'Reason must be a string of at most 1000 characters',
            400
        );
    }

    if (decision === 'rejected' && !reason.trim()) {
        throw createError(
            'A rejection reason is required',
            400
        );
    }

    const document = await TenantDocument.findById(
        tenantDocumentId
    ).select('_id fileReference');

    if (!document) {
        throw createError('Tenant document not found', 404);
    }

    if (document.fileReference !== fileReference.trim()) {
        throw createError(
            'File reference does not match the current document submission',
            400
        );
    }

    try {
        return await DocumentVerificationHistory.create({
            tenantDocumentId,
            submissionVersion,
            fileReference: fileReference.trim(),
            reviewerId,
            decision,
            reason: reason.trim(),
            reviewedAt: new Date(),
        });
    } catch (error) {
        handleDatabaseError(error);
    }
};

// Fetch one review-history record by ID.
const getVerificationHistoryById = async (historyId) => {
    if (!mongoose.isValidObjectId(historyId)) {
        throw createError('Invalid verification history ID', 400);
    }

    const history = await DocumentVerificationHistory.findById(
        historyId
    );

    if (!history) {
        throw createError('Verification history not found', 404);
    }

    return history;
};

// Fetch the complete history for a document in chronological order.
const getVerificationHistoryByDocument = async (
    tenantDocumentId
) => {
    if (!mongoose.isValidObjectId(tenantDocumentId)) {
        throw createError('Invalid tenant document ID', 400);
    }

    const documentExists = await TenantDocument.exists({
        _id: tenantDocumentId,
    });

    if (!documentExists) {
        throw createError('Tenant document not found', 404);
    }

    return DocumentVerificationHistory.find({
        tenantDocumentId,
    }).sort({
        submissionVersion: 1,
        reviewedAt: 1,
        _id: 1,
    });
};

module.exports = {
    createVerificationHistory,
    getVerificationHistoryById,
    getVerificationHistoryByDocument,
};
