const mongoose = require('mongoose');

const internalNoteSchema = new mongoose.Schema(
  {
    note: {
      type: String,
      required: true,
      trim: true,
      maxlength: [1000, 'Note cannot exceed 1000 characters']
    },
    authorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    createdAt: {
      type: Date,
      default: Date.now
    }
  },
  { _id: false }
);

const supportingDocSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 160 },
    url: { type: String, trim: true, maxlength: 500, default: '' },
    mimeType: { type: String, trim: true, maxlength: 80, default: '' }
  },
  { _id: false }
);

const organizationApplicationSchema = new mongoose.Schema(
  {
    organizationName: {
      type: String,
      required: [true, 'Organization name is required'],
      trim: true,
      minlength: [2, 'Organization name must be at least 2 characters'],
      maxlength: [160, 'Organization name cannot exceed 160 characters']
    },
    officialEmail: {
      type: String,
      required: [true, 'Official organization email is required'],
      lowercase: true,
      trim: true
    },
    website: {
      type: String,
      trim: true,
      maxlength: [300, 'Website cannot exceed 300 characters'],
      default: ''
    },
    organizationType: {
      type: String,
      enum: {
        values: ['UNIVERSITY', 'COLLEGE', 'HIGH_SCHOOL', 'ORGANIZATION', 'EMPLOYER', 'OTHER'],
        message: 'Invalid organization type: {VALUE}'
      },
      default: 'UNIVERSITY'
    },
    applicationCategory: {
      type: String,
      enum: {
        values: ['INSTITUTION', 'EMPLOYER'],
        message: 'Invalid application category: {VALUE}'
      },
      default: 'INSTITUTION',
      index: true
    },
    industry: {
      type: String,
      trim: true,
      maxlength: [120, 'Industry cannot exceed 120 characters'],
      default: ''
    },
    companySize: {
      type: String,
      trim: true,
      maxlength: [40, 'Company size cannot exceed 40 characters'],
      default: ''
    },
    headquarters: {
      type: String,
      trim: true,
      maxlength: [180, 'Headquarters cannot exceed 180 characters'],
      default: ''
    },
    logoUrl: {
      type: String,
      trim: true,
      maxlength: [500, 'Logo URL cannot exceed 500 characters'],
      default: ''
    },
    contactDesignation: {
      type: String,
      trim: true,
      maxlength: [120, 'Designation cannot exceed 120 characters'],
      default: ''
    },
    officialEmailVerified: {
      type: Boolean,
      default: false
    },
    officialDomain: {
      type: String,
      lowercase: true,
      trim: true,
      maxlength: [160, 'Domain cannot exceed 160 characters'],
      default: ''
    },
    contactPersonName: {
      type: String,
      required: [true, 'Contact person name is required'],
      trim: true,
      maxlength: [120, 'Contact name cannot exceed 120 characters']
    },
    contactEmail: {
      type: String,
      required: [true, 'Contact email is required'],
      lowercase: true,
      trim: true
    },
    contactNumber: {
      type: String,
      trim: true,
      maxlength: [40, 'Contact number cannot exceed 40 characters'],
      default: ''
    },
    address: {
      type: String,
      trim: true,
      maxlength: [300, 'Address cannot exceed 300 characters'],
      default: ''
    },
    country: {
      type: String,
      trim: true,
      maxlength: [100, 'Country cannot exceed 100 characters'],
      default: ''
    },
    description: {
      type: String,
      trim: true,
      maxlength: [1500, 'Description cannot exceed 1500 characters'],
      default: ''
    },
    supportingDocuments: {
      type: [supportingDocSchema],
      default: []
    },
    status: {
      type: String,
      enum: {
        values: ['PENDING', 'UNDER_REVIEW', 'NEEDS_INFO', 'APPROVED', 'REJECTED', 'SUSPENDED'],
        message: 'Invalid application status: {VALUE}'
      },
      default: 'PENDING',
      index: true
    },
    expectedUserCount: {
      type: Number,
      min: 1,
      default: null
    },
    internalNotes: {
      type: [internalNoteSchema],
      default: []
    },
    reviewDecisionReason: {
      type: String,
      trim: true,
      maxlength: [1000, 'Reason cannot exceed 1000 characters'],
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
    },
    additionalInfoRequestNote: {
      type: String,
      trim: true,
      maxlength: [1000, 'Request note cannot exceed 1000 characters'],
      default: ''
    },
    additionalInfoRequestedAt: {
      type: Date,
      default: null
    },
    additionalInfoResponse: {
      type: String,
      trim: true,
      maxlength: [2000, 'Response cannot exceed 2000 characters'],
      default: ''
    },
    additionalInfoSubmittedAt: {
      type: Date,
      default: null
    },
    provisionedInstitutionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Institution',
      default: null
    },
    provisionedEmployerOrgId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'RecruiterOrganization',
      default: null
    },
    provisionedAdminUserId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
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

organizationApplicationSchema.index({ status: 1, createdAt: -1 });
organizationApplicationSchema.index({ applicationCategory: 1, status: 1, createdAt: -1 });
organizationApplicationSchema.index({ officialEmail: 1, status: 1 });
organizationApplicationSchema.index({ officialDomain: 1, status: 1 });

const OrganizationApplication =
  mongoose.models.OrganizationApplication ||
  mongoose.model('OrganizationApplication', organizationApplicationSchema);

module.exports = OrganizationApplication;
