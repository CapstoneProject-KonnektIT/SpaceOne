const mongoose = require('mongoose');

/**
 * Immutable, insert-only post-settlement history projection.
 * Written ONLY after ProviderUsage.activeReservations[id].status === 'SETTLED'.
 * Never updated and never treated as an accounting authority while activeReservations[id] exists.
 */
const terminalSubSchema = new mongoose.Schema(
  {
    settlementId: { type: String, required: true },
    billedRuns: { type: Number, required: true, min: 0, max: 8 },
    refundedRuns: { type: Number, required: true, min: 0, max: 8 },
    basis: {
      type: String,
      required: true,
      enum: [
        'NOT_DISPATCHED',
        'PROVIDER_REJECTED',
        'PROVIDER_VERIFIED',
        'CONSERVATIVE_UNVERIFIED',
        'ADMIN_VERIFIED'
      ]
    },
    dispatched: { type: Boolean, required: true },
    committedBy: { type: String, required: true },
    committedAt: { type: Date, required: true }
  },
  { _id: false }
);

const executionReservationSchema = new mongoose.Schema(
  {
    _id: {
      type: String,
      required: true
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    problemId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'CodingProblem',
      default: null
    },
    type: {
      type: String,
      required: true,
      enum: ['RUN', 'SUBMISSION']
    },
    reservedRuns: {
      type: Number,
      required: true,
      min: 1,
      max: 8
    },
    month: {
      type: String,
      required: true
    },
    date: {
      type: String,
      required: true
    },
    createdAt: {
      type: Date,
      required: true
    },
    dispatchedAt: {
      type: Date,
      default: null
    },
    terminal: {
      type: terminalSubSchema,
      required: true
    }
  },
  {
    timestamps: false,
    versionKey: false
  }
);

executionReservationSchema.index({ month: 1, createdAt: -1 });
executionReservationSchema.index({ userId: 1, createdAt: -1 });

module.exports =
  mongoose.models.ExecutionReservation ||
  mongoose.model('ExecutionReservation', executionReservationSchema);
