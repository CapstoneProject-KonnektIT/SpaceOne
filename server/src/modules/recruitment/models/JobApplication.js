const mongoose = require('mongoose');

const APPLICATION_STATUSES = Object.freeze([
  'SUBMITTED',
  'APPLIED',
  'UNDER_REVIEW',
  'SHORTLISTED',
  'ASSESSMENT',
  'INTERVIEW',
  'INTERVIEW_SCHEDULED',
  'SELECTED',
  'REJECTED',
  'WITHDRAWN'
]);

const privateNoteSchema = new mongoose.Schema(
  {
    authorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    note: {
      type: String,
      required: true,
      trim: true,
      maxlength: 1500
    },
    createdAt: {
      type: Date,
      default: Date.now
    }
  },
  { _id: true }
);

const interviewRoundSchema = new mongoose.Schema(
  {
    roundNumber: {
      type: Number,
      min: 1,
      default: 1
    },
    roundName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120
    },
    scheduledAt: {
      type: Date,
      required: true
    },
    durationMinutes: {
      type: Number,
      min: 15,
      max: 480,
      default: 45
    },
    mode: {
      type: String,
      enum: ['VIDEO', 'PHONE', 'IN_PERSON', 'OTHER'],
      default: 'VIDEO'
    },
    meetingLink: {
      type: String,
      trim: true,
      maxlength: 400,
      default: ''
    },
    location: {
      type: String,
      trim: true,
      maxlength: 200,
      default: ''
    },
    interviewers: {
      type: [
        {
          name: { type: String, trim: true, maxlength: 100, default: '' },
          email: { type: String, trim: true, lowercase: true, maxlength: 160, default: '' },
          role: { type: String, trim: true, maxlength: 100, default: '' }
        }
      ],
      default: []
    },
    notes: {
      type: String,
      trim: true,
      maxlength: 800,
      default: ''
    },
    status: {
      type: String,
      enum: ['SCHEDULED', 'RESCHEDULED', 'COMPLETED', 'CANCELLED'],
      default: 'SCHEDULED'
    },
    cancelReason: {
      type: String,
      trim: true,
      maxlength: 400,
      default: ''
    },
    scheduledBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null
    }
  },
  { timestamps: true }
);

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
      default: null,
      index: true
    },
    ownerInstitutionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Institution',
      default: null,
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
      default: 'APPLIED',
      index: true
    },
    coverNote: {
      type: String,
      trim: true,
      maxlength: 2000,
      default: ''
    },
    resume: {
      source: {
        type: String,
        enum: ['PROFILE', 'LINK', 'UPLOAD', 'NONE'],
        default: 'NONE'
      },
      resumeId: { type: String, trim: true, maxlength: 120, default: '' },
      fileName: { type: String, trim: true, maxlength: 180, default: '' },
      mimeType: { type: String, trim: true, maxlength: 100, default: '' },
      url: { type: String, trim: true, maxlength: 500, default: '' },
      sizeBytes: { type: Number, min: 0, max: 4194304, default: 0 },
      uploadedAt: { type: Date, default: null }
    },
    applicantQualifications: {
      highestQualification: { type: String, trim: true, maxlength: 140, default: '' },
      experienceYears: { type: Number, min: 0, max: 60, default: null },
      headline: { type: String, trim: true, maxlength: 180, default: '' },
      portfolioUrl: { type: String, trim: true, maxlength: 400, default: '' },
      additionalNotes: { type: String, trim: true, maxlength: 1000, default: '' }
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
    interviews: {
      type: [interviewRoundSchema],
      default: []
    },
    privateNotes: {
      type: [privateNoteSchema],
      default: []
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
