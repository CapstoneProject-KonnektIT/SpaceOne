const mongoose = require('mongoose');

const VERIFICATION_STATUSES = Object.freeze(['PENDING', 'VERIFIED', 'REJECTED', 'SUSPENDED']);
const ORGANIZATION_SIZES = Object.freeze([
  '1-10',
  '11-50',
  '51-200',
  '201-500',
  '501-1000',
  '1000+'
]);

const recruiterOrganizationSchema = new mongoose.Schema(
  {
    companyName: {
      type: String,
      required: [true, 'Company name is required'],
      trim: true,
      minlength: [2, 'Company name must be at least 2 characters'],
      maxlength: [160, 'Company name cannot exceed 160 characters']
    },
    slug: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      maxlength: 180
    },
    logoUrl: {
      type: String,
      trim: true,
      maxlength: 500,
      default: ''
    },
    website: {
      type: String,
      trim: true,
      maxlength: 300,
      default: ''
    },
    industry: {
      type: String,
      trim: true,
      maxlength: 120,
      default: ''
    },
    description: {
      type: String,
      trim: true,
      maxlength: 3000,
      default: ''
    },
    headquarters: {
      type: String,
      trim: true,
      maxlength: 180,
      default: ''
    },
    organizationSize: {
      type: String,
      enum: ORGANIZATION_SIZES,
      default: '11-50'
    },
    contactEmail: {
      type: String,
      trim: true,
      lowercase: true,
      maxlength: 254,
      default: ''
    },
    contactPhone: {
      type: String,
      trim: true,
      maxlength: 40,
      default: ''
    },
    verificationStatus: {
      type: String,
      enum: VERIFICATION_STATUSES,
      default: 'PENDING',
      index: true
    },
    verificationNotes: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: ''
    },
    settings: {
      defaultWorkMode: {
        type: String,
        enum: ['REMOTE', 'HYBRID', 'ON_SITE'],
        default: 'REMOTE'
      },
      autoCloseExpiredOpportunities: {
        type: Boolean,
        default: true
      },
      requireNoteOnRejection: {
        type: Boolean,
        default: false
      }
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    verifiedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null
    },
    verifiedAt: {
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

recruiterOrganizationSchema.index({ companyName: 1 });
recruiterOrganizationSchema.index({ createdBy: 1 });

const RecruiterOrganization =
  mongoose.models.RecruiterOrganization ||
  mongoose.model('RecruiterOrganization', recruiterOrganizationSchema);

module.exports = RecruiterOrganization;
module.exports.VERIFICATION_STATUSES = VERIFICATION_STATUSES;
module.exports.ORGANIZATION_SIZES = ORGANIZATION_SIZES;
