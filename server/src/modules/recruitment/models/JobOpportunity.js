const mongoose = require('mongoose');

const OPPORTUNITY_TYPES = Object.freeze([
  'INTERNSHIP',
  'FULL_TIME',
  'PART_TIME',
  'CONTRACT',
  'APPRENTICESHIP',
  'GRADUATE_PROGRAM',
  'OTHER'
]);

const WORK_MODES = Object.freeze(['REMOTE', 'HYBRID', 'ON_SITE']);

const OPPORTUNITY_STATUSES = Object.freeze([
  'DRAFT',
  'PENDING_APPROVAL',
  'PUBLISHED',
  'CLOSED',
  'ARCHIVED'
]);

const reportSchema = new mongoose.Schema(
  {
    reportedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    reason: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120
    },
    details: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: ''
    },
    status: {
      type: String,
      enum: ['OPEN', 'DISMISSED', 'ACTIONED'],
      default: 'OPEN'
    },
    createdAt: {
      type: Date,
      default: Date.now
    }
  },
  { _id: true }
);

const jobOpportunitySchema = new mongoose.Schema(
  {
    organizationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'RecruiterOrganization',
      required: true,
      index: true
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    title: {
      type: String,
      required: [true, 'Opportunity title is required'],
      trim: true,
      minlength: [3, 'Title must be at least 3 characters'],
      maxlength: [180, 'Title cannot exceed 180 characters']
    },
    slug: {
      type: String,
      trim: true,
      lowercase: true,
      maxlength: 220,
      index: true
    },
    opportunityType: {
      type: String,
      enum: OPPORTUNITY_TYPES,
      default: 'INTERNSHIP',
      index: true
    },
    description: {
      type: String,
      required: [true, 'Description is required'],
      trim: true,
      maxlength: 8000
    },
    responsibilities: {
      type: [{ type: String, trim: true, maxlength: 400 }],
      default: []
    },
    requiredSkills: {
      type: [{ type: String, trim: true, maxlength: 60 }],
      default: []
    },
    preferredSkills: {
      type: [{ type: String, trim: true, maxlength: 60 }],
      default: []
    },
    eligibilityCriteria: {
      type: String,
      trim: true,
      maxlength: 2000,
      default: ''
    },
    educationRequirement: {
      type: String,
      trim: true,
      maxlength: 300,
      default: ''
    },
    experienceRequirement: {
      type: String,
      trim: true,
      maxlength: 300,
      default: ''
    },
    minGraduationYear: {
      type: Number,
      min: 1970,
      max: 2045,
      default: null
    },
    maxGraduationYear: {
      type: Number,
      min: 1970,
      max: 2045,
      default: null
    },
    location: {
      type: String,
      trim: true,
      maxlength: 160,
      default: ''
    },
    workMode: {
      type: String,
      enum: WORK_MODES,
      default: 'REMOTE'
    },
    compensation: {
      min: { type: Number, min: 0, default: null },
      max: { type: Number, min: 0, default: null },
      currency: { type: String, trim: true, maxlength: 10, default: 'USD' },
      period: {
        type: String,
        enum: ['HOURLY', 'MONTHLY', 'YEARLY', 'STIPEND'],
        default: 'YEARLY'
      },
      visible: { type: Boolean, default: false }
    },
    applicationDeadline: {
      type: Date,
      default: null
    },
    openings: {
      type: Number,
      min: 1,
      max: 1000,
      default: 1
    },
    applicationInstructions: {
      type: String,
      trim: true,
      maxlength: 1500,
      default: ''
    },
    status: {
      type: String,
      enum: OPPORTUNITY_STATUSES,
      default: 'DRAFT',
      index: true
    },
    publishedAt: {
      type: Date,
      default: null
    },
    closedAt: {
      type: Date,
      default: null
    },
    reports: {
      type: [reportSchema],
      default: []
    },
    reportedCount: {
      type: Number,
      default: 0,
      min: 0,
      index: true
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

jobOpportunitySchema.index({ organizationId: 1, status: 1, createdAt: -1 });
jobOpportunitySchema.index({ status: 1, publishedAt: -1 });
jobOpportunitySchema.index({ requiredSkills: 1 });

const JobOpportunity =
  mongoose.models.JobOpportunity || mongoose.model('JobOpportunity', jobOpportunitySchema);

module.exports = JobOpportunity;
module.exports.OPPORTUNITY_TYPES = OPPORTUNITY_TYPES;
module.exports.WORK_MODES = WORK_MODES;
module.exports.OPPORTUNITY_STATUSES = OPPORTUNITY_STATUSES;
