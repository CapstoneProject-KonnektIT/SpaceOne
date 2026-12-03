
const documentVerificationHistoryService = require(
    '../services/documentVerificationHistoryService'
);

const createError = (message, statusCode) => {
    const error = new Error(message);
    error.statusCode = statusCode;
    return error;
};

const validateRequestBody = (body) => {
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
        throw createError(
            'Request body must be a valid JSON object',
            400
        );
    }
};

const getAuthenticatedUserId = (req) => {
    if (!req.user || !req.user.id) {
        throw createError('Authentication required', 401);
    }

    return req.user.id;
};

// Create an immutable verification-history record.
const createVerificationHistory = async (req, res, next) => {
    try {
        validateRequestBody(req.body);

        const reviewerId = getAuthenticatedUserId(req);

        const {
            tenantDocumentId,
            submissionVersion,
            fileReference,
            decision,
            reason,
        } = req.body;

        const history =
            await documentVerificationHistoryService
                .createVerificationHistory({
                    tenantDocumentId,
                    submissionVersion,
                    fileReference,
                    reviewerId,
                    decision,
                    reason,
                });

        return res.status(201).json({
            success: true,
            message: 'Verification history created successfully',
            data: history,
        });
    } catch (error) {
        return next(error);
    }
};

// Get a single history record.
const getVerificationHistoryById = async (req, res, next) => {
    try {
        const { id } = req.params;

        const history =
            await documentVerificationHistoryService
                .getVerificationHistoryById(id);

        return res.status(200).json({
            success: true,
            message: 'Verification history retrieved successfully',
            data: history,
        });
    } catch (error) {
        return next(error);
    }
};

// Get all history records for a specific tenant document.
const getVerificationHistoryByDocument = async (
    req,
    res,
    next
) => {
    try {
        const { tenantDocumentId } = req.params;

        const history =
            await documentVerificationHistoryService
                .getVerificationHistoryByDocument(tenantDocumentId);

        return res.status(200).json({
            success: true,
            message: 'Document verification history retrieved successfully',
            data: history,
        });
    } catch (error) {
        return next(error);
    }
};

module.exports = {
    createVerificationHistory,
    getVerificationHistoryById,
    getVerificationHistoryByDocument,
};
