
const mongoose = require('mongoose');

const documentVerificationHistorySchema = new mongoose.Schema(
    {
        // The document being reviewed
        tenantDocumentId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'TenantDocument',
            required: true,
        },

        // Version of the submitted file: 1, 2, 3, ...
        submissionVersion: {
            type: Number,
            required: true,
            min: 1,
            validate: {
                validator: Number.isInteger,
                message: 'Submission version must be a whole number.',
            },
        },

        // Exact file reference reviewed in this attempt
        fileReference: {
            type: String,
            required: true,
            trim: true,
            maxlength: 1000,
        },

        // User who reviewed the submission
        reviewerId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User',
            required: true,
        },

        // Final decision for this submission
        decision: {
            type: String,
            enum: ['verified', 'rejected'],
            required: true,
        },

        // Mandatory for rejection; optional for approval
        reason: {
            type: String,
            trim: true,
            default: '',
            maxlength: 1000,
            required: function () {
                return this.decision === 'rejected';
            },
            validate: {
                validator: function (value) {
                    if (this.decision === 'rejected') {
                        return typeof value === 'string' && value.trim().length > 0;
                    }

                    return true;
                },
                message: 'A rejection reason cannot be empty.',
            },
        },

        // When the review was completed
        reviewedAt: {
            type: Date,
            required: true,
            default: Date.now,
        },
    },
    {
        timestamps: true,
    }
);

// One review-history record per document submission version
documentVerificationHistorySchema.index(
    { tenantDocumentId: 1, submissionVersion: 1 },
    {
        unique: true,
        name: 'unique_document_review_per_submission',
    }
);

const DocumentVerificationHistory =
    mongoose.models.DocumentVerificationHistory ||
    mongoose.model(
        'DocumentVerificationHistory',
        documentVerificationHistorySchema
    );

module.exports = DocumentVerificationHistory;
