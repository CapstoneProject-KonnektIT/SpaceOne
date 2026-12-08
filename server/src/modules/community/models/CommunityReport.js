const mongoose = require('mongoose');

const TARGET_TYPES = Object.freeze(['POST', 'COMMENT']);
const REPORT_REASONS = Object.freeze([
  'SPAM',
  'HARASSMENT',
  'OFF_TOPIC',
  'PLAGIARISM',
  'INAPPROPRIATE',
  'OTHER'
]);
const REPORT_STATUSES = Object.freeze(['OPEN', 'RESOLVED', 'DISMISSED']);

const communityReportSchema = new mongoose.Schema(
  {
    targetType: {
      type: String,
      enum: TARGET_TYPES,
      required: true
    },
    targetId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true
    },
    postId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'CommunityPost',
      required: true,
      index: true
    },
    institutionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Institution',
      default: null,
      index: true
    },
    reporterId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    reason: {
      type: String,
      enum: REPORT_REASONS,
      default: 'OTHER'
    },
    details: {
      type: String,
      trim: true,
      maxlength: 600,
      default: ''
    },
    status: {
      type: String,
      enum: REPORT_STATUSES,
      default: 'OPEN',
      index: true
    },
    resolutionNote: {
      type: String,
      trim: true,
      maxlength: 500,
      default: ''
    },
    reviewedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null
    },
    reviewedAt: {
      type: Date,
      default: null
    }
  },
  {
    timestamps: true
  }
);

communityReportSchema.index({ targetType: 1, targetId: 1, reporterId: 1 }, { unique: true });

const CommunityReport =
  mongoose.models.CommunityReport || mongoose.model('CommunityReport', communityReportSchema);

module.exports = CommunityReport;
module.exports.TARGET_TYPES = TARGET_TYPES;
module.exports.REPORT_REASONS = REPORT_REASONS;
module.exports.REPORT_STATUSES = REPORT_STATUSES;
