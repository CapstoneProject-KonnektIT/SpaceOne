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
  'EXPIRED',
  'ARCHIVED'
]);

const AUDIENCE_SCOPES = Object.freeze([
  'PUBLIC',
  'INSTITUTION_ONLY',
  'SELECTED_INSTITUTIONS',
  'INDIVIDUAL_AND_STUDENTS',
  'INVITATION_ONLY'
]);

const OPPORTUNITY_VISIBILITIES = Object.freeze([
  'PUBLIC',
  'SELECTED_INSTITUTIONS',
  'INVITATION_ONLY'
]);

const ALLOWED_ACCOUNT_TYPES = Object.freeze(['INDIVIDUAL_USER', 'STUDENT']);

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
      default: null,
      index: true
    },
    ownerInstitutionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Institution',
      default: null,
      index: true
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    companyName: {
      type: String,
      trim: true,
      maxlength: 160,
      default: ''
    },
    companyLogo: {
      type: String,
      trim: true,
      maxlength: 500,
      default: ''
    },
    companyDescription: {
      type: String,
      trim: true,
      maxlength: 3000,
      default: ''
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
    minCgpa: {
      type: Number,
      min: 0,
      max: 10,
      default: null
    },
    eligibleCourses: {
      type: [{ type: String, trim: true, maxlength: 120 }],
      default: []
    },
    eligibleDepartments: {
      type: [{ type: String, trim: true, maxlength: 120 }],
      default: []
    },
    eligibleGraduationYears: {
      type: [{ type: Number, min: 1970, max: 2045 }],
      default: []
    },
    eligibleOrganizations: {
      type: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Institution' }],
      default: []
    },
    audienceScope: {
      type: String,
      enum: AUDIENCE_SCOPES,
      default: 'PUBLIC',
      index: true
    },
    visibility: {
      type: String,
      enum: OPPORTUNITY_VISIBILITIES,
      default: 'PUBLIC',
      index: true
    },
    allowedAccountTypes: {
      type: [{ type: String, enum: ALLOWED_ACCOUNT_TYPES }],
      default: () => ['INDIVIDUAL_USER', 'STUDENT']
    },
    industry: {
      type: String,
      trim: true,
      maxlength: 80,
      default: '',
      index: true
    },
    additionalQualifications: {
      type: [{ type: String, trim: true, maxlength: 200 }],
      default: []
    },
    assignedRecruiters: {
      type: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
      default: []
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
    applicationOpenDate: {
      type: Date,
      default: null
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
    selectionProcess: {
      type: String,
      trim: true,
      maxlength: 2000,
      default: ''
    },
    contactInfo: {
      name: { type: String, trim: true, maxlength: 120, default: '' },
      email: { type: String, trim: true, lowercase: true, maxlength: 254, default: '' },
      phone: { type: String, trim: true, maxlength: 40, default: '' }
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
    },
    linkedAssessments: {
      examIds: {
        type: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Exam' }],
        default: []
      },
      codingProblemIds: {
        type: [{ type: mongoose.Schema.Types.ObjectId, ref: 'CodingProblem' }],
        default: []
      },
      instructions: {
        type: String,
        trim: true,
        maxlength: 1000,
        default: ''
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

jobOpportunitySchema.pre('validate', function syncVisibilityAndAudienceScope() {
  if (this.isModified('visibility') && this.visibility) {
    if (this.visibility === 'PUBLIC') {
      if (this.audienceScope !== 'INDIVIDUAL_AND_STUDENTS') {
        this.audienceScope = 'PUBLIC';
      }
    } else if (this.visibility === 'SELECTED_INSTITUTIONS') {
      if (this.audienceScope !== 'INSTITUTION_ONLY') {
        this.audienceScope = 'SELECTED_INSTITUTIONS';
      }
    } else if (this.visibility === 'INVITATION_ONLY') {
      this.audienceScope = 'INVITATION_ONLY';
    }
  } else {
    if (this.audienceScope === 'INSTITUTION_ONLY' || this.audienceScope === 'SELECTED_INSTITUTIONS') {
      this.visibility = 'SELECTED_INSTITUTIONS';
    } else if (this.audienceScope === 'INVITATION_ONLY') {
      this.visibility = 'INVITATION_ONLY';
    } else {
      this.visibility = 'PUBLIC';
    }
  }
});

jobOpportunitySchema.index({ organizationId: 1, status: 1, createdAt: -1 });
jobOpportunitySchema.index({ ownerInstitutionId: 1, status: 1, createdAt: -1 });
jobOpportunitySchema.index({ eligibleOrganizations: 1, status: 1 });
jobOpportunitySchema.index({ status: 1, visibility: 1, publishedAt: -1 });
jobOpportunitySchema.index({ status: 1, publishedAt: -1 });
jobOpportunitySchema.index({ requiredSkills: 1 });

const JobOpportunity =
  mongoose.models.JobOpportunity || mongoose.model('JobOpportunity', jobOpportunitySchema);

module.exports = JobOpportunity;
module.exports.OPPORTUNITY_TYPES = OPPORTUNITY_TYPES;
module.exports.WORK_MODES = WORK_MODES;
module.exports.OPPORTUNITY_STATUSES = OPPORTUNITY_STATUSES;
module.exports.AUDIENCE_SCOPES = AUDIENCE_SCOPES;
module.exports.OPPORTUNITY_VISIBILITIES = OPPORTUNITY_VISIBILITIES;
module.exports.ALLOWED_ACCOUNT_TYPES = ALLOWED_ACCOUNT_TYPES;
