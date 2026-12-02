const mongoose = require('mongoose');

const APPLICATION_STATUSES = Object.freeze([
  'SUBMITTED',
  'UNDER_REVIEW',
  'SHORTLISTED',
  'INTERVIEW',
  'SELECTED',
  'REJECTED',
  'WITHDRAWN'
]);

const statusHistorySchema = new mongoose.Schema(
  {
    status: {
      type: String,
      enum: APPLICATION_STATUSES,
      required: true
    },
    changedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null
    },
    note: {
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

const jobApplicationSchema = new mongoose.Schema(
  {
    opportunityId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'JobOpportunity',
      required: true,
      index: true
    },
    organizationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'RecruiterOrganization',
      required: true,
      index: true
    },
    candidateId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true
    },
    status: {
      type: String,
      enum: APPLICATION_STATUSES,
      default: 'SUBMITTED',
      index: true
    },
    coverNote: {
      type: String,
      trim: true,
      maxlength: 2000,
      default: ''
    },
    careerPassportSnapshot: {
      type: mongoose.Schema.Types.Mixed,
      default: () => ({})
    },
    statusHistory: {
      type: [statusHistorySchema],
      default: []
    },
    interviewDetails: {
      scheduledAt: { type: Date, default: null },
      mode: {
        type: String,
        enum: ['VIDEO', 'PHONE', 'IN_PERSON', 'OTHER', ''],
        default: ''
      },
      meetingLink: { type: String, trim: true, maxlength: 400, default: '' },
      location: { type: String, trim: true, maxlength: 200, default: '' },
      notes: { type: String, trim: true, maxlength: 800, default: '' }
    },
    withdrawnAt: {
      type: Date,
      default: null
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

jobApplicationSchema.index({ opportunityId: 1, candidateId: 1 }, { unique: true });
jobApplicationSchema.index({ organizationId: 1, status: 1, createdAt: -1 });
jobApplicationSchema.index({ candidateId: 1, createdAt: -1 });

const JobApplication =
  mongoose.models.JobApplication || mongoose.model('JobApplication', jobApplicationSchema);

module.exports = JobApplication;
module.exports.APPLICATION_STATUSES = APPLICATION_STATUSES;
