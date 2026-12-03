const mongoose = require('mongoose');

/**
 * Append-only conflict / discrepancy record for quota reconciliation and recovery.
 * Uses deterministic _id ("${reservationId}:${code}:${sha256}") for idempotent recording.
 */
const quotaDiscrepancySchema = new mongoose.Schema(
  {
    _id: {
      type: String,
      required: true
    },
    reservationId: {
      type: String,
      required: true
    },
    month: {
      type: String,
      required: true
    },
    code: {
      type: String,
      required: true
    },
    details: {
      type: mongoose.Schema.Types.Mixed,
      required: true
    },
    status: {
      type: String,
      enum: ['OPEN', 'RESOLVED'],
      default: 'OPEN'
    },
    resolvedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null
    },
    resolvedAt: {
      type: Date,
      default: null
    },
    resolutionNote: {
      type: String,
      default: null
    }
  },
  {
    timestamps: true,
    minimize: false,
    versionKey: false
  }
);

quotaDiscrepancySchema.index({ status: 1, createdAt: 1 });
quotaDiscrepancySchema.index({ reservationId: 1 });

module.exports =
  mongoose.models.QuotaDiscrepancy || mongoose.model('QuotaDiscrepancy', quotaDiscrepancySchema);
