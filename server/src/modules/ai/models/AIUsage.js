const mongoose = require('mongoose');
const { AI_FEATURES } = require('./AIConversation');

const aiUsageSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true
    },
    tenantId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Institution',
      default: null,
      index: true
    },
    organizationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'RecruiterOrganization',
      default: null,
      index: true
    },
    roleCategory: {
      type: String,
      enum: ['student', 'teacher', 'recruiter', 'institutionAdmin', 'platformAdmin'],
      default: 'student'
    },
    feature: {
      type: String,
      enum: AI_FEATURES,
      required: true,
      index: true
    },
    provider: {
      type: String,
      default: 'gemini'
    },
    model: {
      type: String,
      default: ''
    },
    inputTokens: {
      type: Number,
      default: null
    },
    outputTokens: {
      type: Number,
      default: null
    },
    totalTokens: {
      type: Number,
      default: null
    },
    latencyMs: {
      type: Number,
      default: 0,
      min: 0
    },
    status: {
      type: String,
      enum: [
        'SUCCESS',
        'FALLBACK_DETERMINISTIC',
        'NOT_CONFIGURED',
        'DISABLED',
        'RATE_LIMITED',
        'QUOTA_EXCEEDED',
        'TIMEOUT',
        'PROVIDER_ERROR',
        'VALIDATION_ERROR',
        'BLOCKED'
      ],
      required: true,
      index: true
    },
    errorCode: {
      type: String,
      default: ''
    },
    estimatedCostUsd: {
      type: Number,
      default: null
    }
  },
  {
    timestamps: true
  }
);

aiUsageSchema.index({ userId: 1, createdAt: -1 });
aiUsageSchema.index({ tenantId: 1, createdAt: -1 });
aiUsageSchema.index({ feature: 1, status: 1, createdAt: -1 });

const AIUsage = mongoose.models.AIUsage || mongoose.model('AIUsage', aiUsageSchema);

module.exports = AIUsage;
