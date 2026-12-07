const mongoose = require('mongoose');

const testResultSubSchema = new mongoose.Schema(
  {
    testIndex: { type: Number, required: true, min: 0 },
    verdict: { type: String, required: true },
    hidden: { type: Boolean, required: true },
    timeMs: { type: Number, default: null },
    memoryKb: { type: Number, default: null },
    output: { type: String, default: undefined },
    error: { type: String, default: undefined },
    truncated: { type: Boolean, default: undefined }
  },
  { _id: false }
);

const codingSubmissionSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    problemId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'CodingProblem',
      required: true
    },
    institutionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Institution',
      default: null
    },
    reservationId: {
      type: String
    },
    language: {
      type: String,
      required: true
    },
    compiler: {
      type: String,
      required: true
    },
    code: {
      type: String,
      required: true
    },
    verdict: {
      type: String,
      required: true,
      enum: [
        'ACCEPTED',
        'WRONG_ANSWER',
        'COMPILE_ERROR',
        'RUNTIME_ERROR',
        'TIME_LIMIT_EXCEEDED',
        'MEMORY_LIMIT_EXCEEDED',
        'OUTPUT_LIMIT_EXCEEDED',
        'EXECUTION_INCOMPLETE',
        'INTERNAL_ERROR',
        'EXECUTION_UNCERTAIN'
      ]
    },
    passedCount: {
      type: Number,
      default: 0,
      min: 0
    },
    totalCount: {
      type: Number,
      default: 0,
      min: 0
    },
    score: {
      type: Number,
      default: 0,
      min: 0
    },
    executionTimeMs: {
      type: Number,
      default: null
    },
    memoryKb: {
      type: Number,
      default: null
    },
    compileError: {
      type: String,
      default: null
    },
    testResults: {
      type: [testResultSubSchema],
      default: []
    },
    // Persisted BEFORE settle() when provider billing count is verified; null when UNCERTAIN.
    billingEvidence: {
      type: mongoose.Schema.Types.Mixed,
      default: null
    }
  },
  {
    timestamps: true,
    minimize: false
  }
);

codingSubmissionSchema.index({ reservationId: 1 }, { unique: true, sparse: true });
codingSubmissionSchema.index({ userId: 1, createdAt: -1 });
codingSubmissionSchema.index({ userId: 1, problemId: 1, createdAt: -1 });
codingSubmissionSchema.index({ reservationId: 1, createdAt: 1 });

module.exports =
  mongoose.models.CodingSubmission || mongoose.model('CodingSubmission', codingSubmissionSchema);
