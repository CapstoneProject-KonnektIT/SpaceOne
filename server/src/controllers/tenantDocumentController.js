
const tenantDocumentService = require('../services/tenantDocumentService');

// Create an application error with an HTTP status code.
const createError = (message, statusCode) => {
    const error = new Error(message);
    error.statusCode = statusCode;
    return error;
};

// Validate that the request body is a JSON object.
const validateRequestBody = (body) => {
    if (
        !body ||
        typeof body !== 'object' ||
        Array.isArray(body)
    ) {
        throw createError(
            'Request body must be a valid JSON object',
            400
        );
    }
};

// Require authentication.
// The authentication middleware must populate req.user.id.
const getAuthenticatedUserId = (req) => {
    if (!req.user || !req.user.id) {
        throw createError('Authentication required', 401);
    }

    return req.user.id;
};

// Create a tenant document record.
// The actual file must already have been securely stored.
// Only the trusted authenticated user's ID is used as uploader.
const createTenantDocument = async (req, res, next) => {
    try {
        validateRequestBody(req.body);

        const uploadedBy = getAuthenticatedUserId(req);

        const {
            tenantId,
            documentTypeId,
            fileReference
        } = req.body;

        const document =
            await tenantDocumentService.createTenantDocument({
                tenantId,
                documentTypeId,
                fileReference,
                uploadedBy
            });

        return res.status(201).json({
            success: true,
            message: 'Tenant document created successfully',
            data: document
        });
    } catch (error) {
        return next(error);
    }
};

// Get one tenant document by ID.
// Access must be restricted by the route's authorization policy.
const getTenantDocumentById = async (req, res, next) => {
    try {
        const { id } = req.params;

        const document =
            await tenantDocumentService.getTenantDocumentById(id);

        return res.status(200).json({
            success: true,
            message: 'Tenant document retrieved successfully',
            data: document
        });
    } catch (error) {
        return next(error);
    }
};

// List documents using optional filters.
// Tenant-level access must be enforced before exposing this endpoint.
const getTenantDocuments = async (req, res, next) => {
    try {
        const { tenantId, verificationStatus } = req.query;

        const documents =
            await tenantDocumentService.getTenantDocuments({
                tenantId,
                verificationStatus
            });

        return res.status(200).json({
            success: true,
            message: 'Tenant documents retrieved successfully',
            data: documents
        });
    } catch (error) {
        return next(error);
    }
};

// Verify a pending document.
// Admin/reviewer authorization must be enforced by the route.
const verifyTenantDocument = async (req, res, next) => {
    try {
        const verifiedBy = getAuthenticatedUserId(req);
        const { id } = req.params;

        const document =
            await tenantDocumentService.verifyTenantDocument({
                documentId: id,
                verifiedBy
            });

        return res.status(200).json({
            success: true,
            message: 'Tenant document verified successfully',
            data: document
        });
    } catch (error) {
        return next(error);
    }
};

// Reject a pending document with a reason.
// Admin/reviewer authorization must be enforced by the route.
const rejectTenantDocument = async (req, res, next) => {
    try {
        validateRequestBody(req.body);

        const verifiedBy = getAuthenticatedUserId(req);
        const { id } = req.params;
        const { rejectionReason } = req.body;

        const document =
            await tenantDocumentService.rejectTenantDocument({
                documentId: id,
                verifiedBy,
                rejectionReason
            });

        return res.status(200).json({
            success: true,
            message: 'Tenant document rejected successfully',
            data: document
        });
    } catch (error) {
        return next(error);
    }
};

// Update a pending document's file reference.
// The new file must already be stored securely.
const updateTenantDocumentFile = async (req, res, next) => {
    try {
        validateRequestBody(req.body);
        getAuthenticatedUserId(req);

        const { id } = req.params;
        const { fileReference } = req.body;

        const document =
            await tenantDocumentService.updateTenantDocumentFile({
                documentId: id,
                fileReference
            });

        return res.status(200).json({
            success: true,
            message: 'Tenant document file reference updated successfully',
            data: document
        });
    } catch (error) {
        return next(error);
    }
};

module.exports = {
    createTenantDocument,
    getTenantDocumentById,
    getTenantDocuments,
    verifyTenantDocument,
    rejectTenantDocument,
    updateTenantDocumentFile
};
