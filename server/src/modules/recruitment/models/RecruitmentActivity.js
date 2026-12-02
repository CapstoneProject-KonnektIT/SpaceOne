const mongoose = require('mongoose');

const VISIBILITY_SCOPES = Object.freeze(['ORG_ONLY', 'CANDIDATE_AUDIT', 'PLATFORM_ADMIN']);

const recruitmentActivitySchema = new mongoose.Schema(
  {
    organizationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'RecruiterOrganization',
      default: null,
      index: true
    },
    actorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    candidateId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      index: true
    },
    opportunityId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'JobOpportunity',
      default: null
    },
    action: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
      index: true
    },
    visibilityScope: {
      type: String,
      enum: VISIBILITY_SCOPES,
      default: 'ORG_ONLY',
      index: true
    },
    summary: {
      type: String,
      trim: true,
      maxlength: 500,
      default: ''
    },
    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: () => ({})
    }
  },
  {
    timestamps: true,
    toJSON: {
      transform(doc, ret) {
        delete ret.__v;
        return ret;
      }
    }
  }
);

recruitmentActivitySchema.index({ organizationId: 1, createdAt: -1 });
recruitmentActivitySchema.index({ candidateId: 1, visibilityScope: 1, createdAt: -1 });

const RecruitmentActivity =
  mongoose.models.RecruitmentActivity ||
  mongoose.model('RecruitmentActivity', recruitmentActivitySchema);

module.exports = RecruitmentActivity;
module.exports.VISIBILITY_SCOPES = VISIBILITY_SCOPES;
