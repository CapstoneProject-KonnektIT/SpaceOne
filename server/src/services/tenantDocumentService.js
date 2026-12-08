
const mongoose = require('mongoose');
const path = require('path');
const crypto = require('crypto');

const TenantDocument = require('../models/tenantDocumentModel');
const Tenant = require('../models/tenantModel');
const DocumentType = require('../models/documentTypeModel');
const { getStorageProvider } = require('../modules/storage/storageProvider');

const ALLOWED_STATUSES = ['pending', 'verified', 'rejected'];
const MAX_TENANT_DOC_BYTES = 4 * 1024 * 1024;
const DOC_EXT_TO_MIME = new Map([
    ['.pdf', 'application/pdf'],
    ['.png', 'image/png'],
    ['.jpg', 'image/jpeg'],
    ['.jpeg', 'image/jpeg'],
]);
const DOC_MIME_TO_EXT = new Map([
    ['application/pdf', '.pdf'],
    ['image/png', '.png'],
    ['image/jpeg', '.jpg'],
    ['image/jpg', '.jpg'],
]);

const hasValidTenantDocMagic = (buf, ext) => {
    if (!Buffer.isBuffer(buf) || buf.length < 8) return false;
    if (ext === '.pdf') {
        return buf.slice(0, 5).toString('ascii') === '%PDF-';
    }
    if (ext === '.png') {
        return (
            buf[0] === 0x89 &&
            buf[1] === 0x50 &&
            buf[2] === 0x4e &&
            buf[3] === 0x47
        );
    }
    if (ext === '.jpg' || ext === '.jpeg') {
        return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
    }
    return false;
};

const createError = (message, statusCode) => {
    const error = new Error(message);
    error.statusCode = statusCode;
    return error;
};

const handleDatabaseError = (error) => {
    if (error.statusCode) {
        throw error;
    }

    if (
        error.name === 'ValidationError' ||
        error.name === 'CastError'
    ) {
        throw createError(error.message, 400);
    }

    throw error;
};

// Validate identifiers and ensure the tenant and document type exist.
const validateDocumentReferences = async ({
    tenantId,
    documentTypeId,
}) => {
    if (!mongoose.isValidObjectId(tenantId)) {
        throw createError('Invalid tenant ID', 400);
    }

    if (!mongoose.isValidObjectId(documentTypeId)) {
        throw createError('Invalid document type ID', 400);
    }

    const [tenant, documentType] = await Promise.all([
        Tenant.findById(tenantId).select('_id'),
        DocumentType.findById(documentTypeId),
    ]);

    if (!tenant) {
        throw createError('Tenant not found', 404);
    }

    if (!documentType) {
        throw createError('Document type not found', 404);
    }

    if (!documentType.isActive) {
        throw createError('Document type is inactive', 400);
    }

    if (
        documentType.scope === 'tenant' &&
        String(documentType.tenantId) !== String(tenantId)
    ) {
        throw createError(
            'Document type does not belong to this tenant',
            400
        );
    }

    if (!['platform', 'tenant'].includes(documentType.scope)) {
        throw createError('Invalid document type scope', 400);
    }
};

// Create a document record after its file is stored securely.
const createTenantDocument = async ({
    tenantId,
    documentTypeId,
    fileReference,
    uploadedBy,
}) => {
    if (!mongoose.isValidObjectId(uploadedBy)) {
        throw createError('Invalid uploader ID', 400);
    }

    if (
        typeof fileReference !== 'string' ||
        !fileReference.trim() ||
        fileReference.trim().length > 1000
    ) {
        throw createError('Invalid file reference', 400);
    }

    await validateDocumentReferences({ tenantId, documentTypeId });

    try {
        return await TenantDocument.create({
            tenantId,
            documentTypeId,
            fileReference: fileReference.trim(),
            uploadedBy,
            verificationStatus: 'pending',
            verifiedBy: null,
            verifiedAt: null,
            rejectionReason: '',
        });
    } catch (error) {
        handleDatabaseError(error);
    }
};

// Fetch one document by ID.
const getTenantDocumentById = async (documentId) => {
    if (!mongoose.isValidObjectId(documentId)) {
        throw createError('Invalid document ID', 400);
    }

    const document = await TenantDocument.findById(documentId);

    if (!document) {
        throw createError('Tenant document not found', 404);
    }

    return document;
};

// List documents with optional tenant and status filters.
const getTenantDocuments = async ({
    tenantId,
    verificationStatus,
} = {}) => {
    const filter = {};

    if (tenantId !== undefined) {
        if (!mongoose.isValidObjectId(tenantId)) {
            throw createError('Invalid tenant ID', 400);
        }

        filter.tenantId = tenantId;
    }

    if (verificationStatus !== undefined) {
        if (!ALLOWED_STATUSES.includes(verificationStatus)) {
            throw createError('Invalid verification status', 400);
        }

        filter.verificationStatus = verificationStatus;
    }

    return TenantDocument.find(filter).sort({ createdAt: -1 });
};

// Verify a pending document.
const verifyTenantDocument = async ({
    documentId,
    verifiedBy,
}) => {
    if (!mongoose.isValidObjectId(documentId)) {
        throw createError('Invalid document ID', 400);
    }

    if (!mongoose.isValidObjectId(verifiedBy)) {
        throw createError('Invalid reviewer ID', 400);
    }

    const document = await TenantDocument.findById(documentId);

    if (!document) {
        throw createError('Tenant document not found', 404);
    }

    if (document.verificationStatus !== 'pending') {
        throw createError(
            'Only pending documents can be verified',
            400
        );
    }

    document.verificationStatus = 'verified';
    document.verifiedBy = verifiedBy;
    document.verifiedAt = new Date();
    document.rejectionReason = '';

    try {
        await document.save();
        return document;
    } catch (error) {
        handleDatabaseError(error);
    }
};

// Reject a pending document with a reason.
const rejectTenantDocument = async ({
    documentId,
    verifiedBy,
    rejectionReason,
}) => {
    if (!mongoose.isValidObjectId(documentId)) {
        throw createError('Invalid document ID', 400);
    }

    if (!mongoose.isValidObjectId(verifiedBy)) {
        throw createError('Invalid reviewer ID', 400);
    }

    if (
        typeof rejectionReason !== 'string' ||
        !rejectionReason.trim() ||
        rejectionReason.trim().length > 1000
    ) {
        throw createError(
            'A rejection reason of at most 1000 characters is required',
            400
        );
    }

    const document = await TenantDocument.findById(documentId);

    if (!document) {
        throw createError('Tenant document not found', 404);
    }

    if (document.verificationStatus !== 'pending') {
        throw createError(
            'Only pending documents can be rejected',
            400
        );
    }

    document.verificationStatus = 'rejected';
    document.verifiedBy = verifiedBy;
    document.verifiedAt = new Date();
    document.rejectionReason = rejectionReason.trim();

    try {
        await document.save();
        return document;
    } catch (error) {
        handleDatabaseError(error);
    }
};

// Replace a file reference only while the document is pending.
const updateTenantDocumentFile = async ({
    documentId,
    fileReference,
}) => {
    if (!mongoose.isValidObjectId(documentId)) {
        throw createError('Invalid document ID', 400);
    }

    if (
        typeof fileReference !== 'string' ||
        !fileReference.trim() ||
        fileReference.trim().length > 1000
    ) {
        throw createError('Invalid file reference', 400);
    }

    const document = await TenantDocument.findById(documentId);

    if (!document) {
        throw createError('Tenant document not found', 404);
    }

    if (document.verificationStatus !== 'pending') {
        throw createError(
            'Only pending documents can have their file reference updated',
            400
        );
    }

    document.fileReference = fileReference.trim();

    try {
        await document.save();
        return document;
    } catch (error) {
        handleDatabaseError(error);
    }
};

const uploadTenantDocumentFile = async ({
    tenantId,
    documentTypeId,
    fileName = 'document.pdf',
    mimeType = '',
    contentBase64 = '',
    uploadedBy,
}) => {
    if (!mongoose.isValidObjectId(uploadedBy)) {
        throw createError('Invalid uploader ID', 400);
    }

    await validateDocumentReferences({ tenantId, documentTypeId });

    const safeFileName = path.basename(String(fileName || 'document.pdf')).replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 180) || 'document.pdf';
    const rawExt = path.extname(safeFileName).toLowerCase();
    const cleanMime = String(mimeType || '').toLowerCase().split(';')[0].trim();
    const ext = DOC_EXT_TO_MIME.has(rawExt) ? (rawExt === '.jpeg' ? '.jpg' : rawExt) : DOC_MIME_TO_EXT.get(cleanMime) || '';
    if (!ext || !DOC_EXT_TO_MIME.has(ext)) {
        throw createError('Only PDF, PNG, or JPEG tenant documents are supported', 400);
    }

    const base64Body = String(contentBase64 || '').replace(/^data:[^;]+;base64,/i, '').trim();
    if (!base64Body) {
        throw createError('Document file content is required', 400);
    }

    const buffer = Buffer.from(base64Body, 'base64');
    if (!buffer.length || buffer.length > MAX_TENANT_DOC_BYTES) {
        throw createError('Document size must be between 1 byte and 4 MB', 400);
    }

    if (!hasValidTenantDocMagic(buffer, ext)) {
        throw createError(`Invalid ${ext.slice(1).toUpperCase()} document signature`, 400);
    }

    const normalizedMime = DOC_EXT_TO_MIME.get(ext);
    const docId = new mongoose.Types.ObjectId();
    const storageKey = `tenant-documents/${String(tenantId)}/${crypto.randomUUID()}${ext}`;
    const storage = getStorageProvider();
    const stored = await storage.putObject({ key: storageKey, buffer, contentType: normalizedMime });

    try {
        return await TenantDocument.create({
            _id: docId,
            tenantId,
            documentTypeId,
            fileReference: `/api/v1/tenant-documents/${docId.toString()}/download`,
            storageKey: stored.key,
            storageProvider: stored.provider || storage.providerName || 'local',
            originalFileName: safeFileName.endsWith(ext) ? safeFileName : `${safeFileName}${ext}`,
            mimeType: normalizedMime,
            sizeBytes: buffer.length,
            uploadedBy,
            verificationStatus: 'pending',
            verifiedBy: null,
            verifiedAt: null,
            rejectionReason: '',
        });
    } catch (error) {
        await storage.deleteObject({ key: stored.key }).catch(() => {});
        handleDatabaseError(error);
    }
};

const getTenantDocumentFile = async (documentId) => {
    const document = await getTenantDocumentById(documentId);
    if (!document.storageKey) {
        throw createError('Document binary file is not stored in internal object storage', 404);
    }
    const storage = getStorageProvider();
    const buffer = await storage.getObject({ key: document.storageKey });
    return {
        buffer,
        mimeType: document.mimeType || 'application/octet-stream',
        originalFileName: document.originalFileName || 'document.pdf',
    };
};

module.exports = {
    createTenantDocument,
    uploadTenantDocumentFile,
    getTenantDocumentFile,
    getTenantDocumentById,
    getTenantDocuments,
    verifyTenantDocument,
    rejectTenantDocument,
    updateTenantDocumentFile,
};
