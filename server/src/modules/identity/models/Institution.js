const mongoose = require('mongoose');

const institutionSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Institution name is required'],
      trim: true,
      minlength: [2, 'Name must be at least 2 characters'],
      maxlength: [150, 'Name cannot exceed 150 characters']
    },
    slug: {
      type: String,
      required: [true, 'Institution slug is required'],
      unique: true,
      lowercase: true,
      trim: true,
      match: [
        /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
        'Slug can only contain lowercase alphanumeric characters separated by single hyphens'
      ]
    },
    institutionType: {
      type: String,
      enum: {
        values: ['UNIVERSITY', 'COLLEGE', 'HIGH_SCHOOL', 'ORGANIZATION', 'OTHER'],
        message: 'Invalid institution type: {VALUE}'
      },
      default: 'UNIVERSITY'
    },
    organizationType: {
      type: String,
      enum: {
        values: ['INSTITUTION', 'EMPLOYER'],
        message: 'Invalid organization classification: {VALUE}'
      },
      default: 'INSTITUTION',
      index: true
    },
    status: {
      type: String,
      enum: {
        values: ['ACTIVE', 'INACTIVE', 'SUSPENDED'],
        message: 'Invalid institution status: {VALUE}'
      },
      default: 'ACTIVE'
    },
    verificationStatus: {
      type: String,
      enum: {
        values: ['PENDING', 'VERIFIED', 'REJECTED'],
        message: 'Invalid institution verification status: {VALUE}'
      },
      default: 'PENDING'
    },
    approvedAt: {
      type: Date,
      default: null
    },
    approvedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null
    },
    suspendedAt: {
      type: Date,
      default: null
    },
    suspensionReason: {
      type: String,
      trim: true,
      maxlength: [500, 'Suspension reason cannot exceed 500 characters'],
      default: ''
    },
    description: {
      type: String,
      trim: true,
      maxlength: [1000, 'Description cannot exceed 1000 characters'],
      default: ''
    },
    website: {
      type: String,
      trim: true,
      default: ''
    },
    officialEmail: {
      type: String,
      lowercase: true,
      trim: true,
      default: ''
    },
    officialDomain: {
      type: String,
      lowercase: true,
      trim: true,
      default: ''
    },
    contactPersonName: {
      type: String,
      trim: true,
      maxlength: [120, 'Contact name cannot exceed 120 characters'],
      default: ''
    },
    contactEmail: {
      type: String,
      lowercase: true,
      trim: true,
      default: ''
    },
    contactPhone: {
      type: String,
      trim: true,
      maxlength: [40, 'Contact phone cannot exceed 40 characters'],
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
    createdBy: {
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
    },
    toObject: {
      transform(doc, ret) {
        delete ret.__v;
        return ret;
      }
    }
  }
);

institutionSchema.index({ status: 1, createdAt: -1 });
institutionSchema.index({ verificationStatus: 1 });
institutionSchema.index({ officialDomain: 1 });

const Institution = mongoose.models.Institution || mongoose.model('Institution', institutionSchema);

module.exports = Institution;
