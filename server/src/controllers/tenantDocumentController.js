
const tenantDocumentService = require('../services/tenantDocumentService');
const {
    assertTenantDocumentUploadAccess,
    assertTenantDocumentReadAccess
} = require('../modules/rbac/tenantAuthorization');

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

        const scopedTenantId = req.scopedTenantId || req.params?.tenantId || null;
        const effectiveTenantId = await assertTenantDocumentUploadAccess({
            user: req.user,
            tenantId,
            scopedTenantId
        });

        const document =
            await tenantDocumentService.createTenantDocument({
                tenantId: effectiveTenantId,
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
        const scopedTenantId = req.scopedTenantId || req.params?.tenantId || null;

        const document =
            await tenantDocumentService.getTenantDocumentById(id);

        await assertTenantDocumentReadAccess({
            user: req.user,
            document,
            scopedTenantId
        });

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
        const scopedTenantId = req.scopedTenantId || req.params?.tenantId || null;

        if (scopedTenantId && tenantId && String(tenantId) !== String(scopedTenantId)) {
            throw createError('Forbidden: tenant ID mismatch with route scope', 403);
        }

        const documents =
            await tenantDocumentService.getTenantDocuments({
                tenantId: scopedTenantId || tenantId,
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

const assertDocumentMatchesScopedTenant = async (req, documentId) => {
    const scopedTenantId = req.scopedTenantId || req.params?.tenantId || null;
    if (!scopedTenantId) return;

    const existingDoc = await tenantDocumentService.getTenantDocumentById(documentId);
    if (String(existingDoc.tenantId) !== String(scopedTenantId)) {
        throw createError('Forbidden: document does not belong to scoped tenant', 403);
    }
};

// Verify a pending document.
// Admin/reviewer authorization must be enforced by the route.
const verifyTenantDocument = async (req, res, next) => {
    try {
        const verifiedBy = getAuthenticatedUserId(req);
        const { id } = req.params;
        await assertDocumentMatchesScopedTenant(req, id);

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
        await assertDocumentMatchesScopedTenant(req, id);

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
        await assertDocumentMatchesScopedTenant(req, id);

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

const uploadTenantDocument = async (req, res, next) => {
    try {
        validateRequestBody(req.body);

        const uploadedBy = getAuthenticatedUserId(req);
        const {
            tenantId,
            documentTypeId,
            fileName,
            mimeType,
            contentBase64
        } = req.body;

        const scopedTenantId = req.scopedTenantId || req.params?.tenantId || null;
        const effectiveTenantId = await assertTenantDocumentUploadAccess({
            user: req.user,
            tenantId,
            scopedTenantId
        });

        const document = await tenantDocumentService.uploadTenantDocumentFile({
            tenantId: effectiveTenantId,
            documentTypeId,
            fileName,
            mimeType,
            contentBase64,
            uploadedBy
        });

        return res.status(201).json({
            success: true,
            message: 'Tenant document uploaded to persistent object storage successfully',
            data: document
        });
    } catch (error) {
        return next(error);
    }
};

const downloadTenantDocument = async (req, res, next) => {
    try {
        const { id } = req.params;
        const scopedTenantId = req.scopedTenantId || req.params?.tenantId || null;

        const document = await tenantDocumentService.getTenantDocumentById(id);
        await assertTenantDocumentReadAccess({
            user: req.user,
            document,
            scopedTenantId
        });

        const { buffer, mimeType, originalFileName } =
            await tenantDocumentService.getTenantDocumentFile(id);

        res.setHeader('Content-Type', mimeType);
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader(
            'Content-Disposition',
            `attachment; filename="${String(originalFileName || 'document.pdf').replace(/"/g, '')}"`
        );
        return res.status(200).send(buffer);
    } catch (error) {
        return next(error);
    }
};

module.exports = {
    createTenantDocument,
    uploadTenantDocument,
    downloadTenantDocument,
    getTenantDocumentById,
    getTenantDocuments,
    verifyTenantDocument,
    rejectTenantDocument,
    updateTenantDocumentFile
};
