const mongoose = require('mongoose');

const PIPELINE_STAGES = Object.freeze([
  'DISCOVERED',
  'SHORTLISTED',
  'CONTACTED',
  'APPLICATION_RECEIVED',
  'SCREENING',
  'INTERVIEW',
  'SELECTED',
  'REJECTED'
]);

const DECISION_OUTCOMES = Object.freeze(['', 'PENDING', 'SELECTED', 'REJECTED', 'ON_HOLD']);

const privateNoteSchema = new mongoose.Schema(
  {
    authorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    content: {
      type: String,
      required: true,
      trim: true,
      maxlength: 2000
    },
    createdAt: {
      type: Date,
      default: Date.now
    }
  },
  { _id: true }
);

const stageHistorySchema = new mongoose.Schema(
  {
    fromStage: {
      type: String,
      default: ''
    },
    toStage: {
      type: String,
      enum: PIPELINE_STAGES,
      required: true
    },
    changedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    reason: {
      type: String,
      trim: true,
      maxlength: 600,
      default: ''
    },
    changedAt: {
      type: Date,
      default: Date.now
    }
  },
  { _id: false }
);

const recruitmentPipelineSchema = new mongoose.Schema(
  {
    organizationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'RecruiterOrganization',
      default: null,
      index: true
    },
    ownerInstitutionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Institution',
      default: null,
      index: true
    },
    opportunityId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'JobOpportunity',
      required: true,
      index: true
    },
    candidateId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true
    },
    applicationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'JobApplication',
      default: null
    },
    stage: {
      type: String,
      enum: PIPELINE_STAGES,
      default: 'DISCOVERED',
      index: true
    },
    assignedTo: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null
    },
    privateNotes: {
      type: [privateNoteSchema],
      default: []
    },
    stageHistory: {
      type: [stageHistorySchema],
      default: []
    },
    decision: {
      outcome: {
        type: String,
        enum: DECISION_OUTCOMES,
        default: ''
      },
      summary: {
        type: String,
        trim: true,
        maxlength: 1200,
        default: ''
      },
      decidedBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        default: null
      },
      decidedAt: {
        type: Date,
        default: null
      }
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

recruitmentPipelineSchema.index(
  { organizationId: 1, opportunityId: 1, candidateId: 1 },
  { unique: true }
);
recruitmentPipelineSchema.index({ organizationId: 1, stage: 1, updatedAt: -1 });

const RecruitmentPipeline =
  mongoose.models.RecruitmentPipeline ||
  mongoose.model('RecruitmentPipeline', recruitmentPipelineSchema);

module.exports = RecruitmentPipeline;
module.exports.PIPELINE_STAGES = PIPELINE_STAGES;
module.exports.DECISION_OUTCOMES = DECISION_OUTCOMES;
