const mongoose = require('mongoose');
const { VERIFICATION_STATUSES } = require('./RecruiterOrganization');

const recruiterVerificationSchema = new mongoose.Schema(
  {
    organizationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'RecruiterOrganization',
      required: true,
      index: true
    },
    submittedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    status: {
      type: String,
      enum: VERIFICATION_STATUSES,
      default: 'PENDING',
      index: true
    },
    businessEmailDomain: {
      type: String,
      trim: true,
      lowercase: true,
      maxlength: 120,
      default: ''
    },
    registrationNumber: {
      type: String,
      trim: true,
      maxlength: 120,
      default: ''
    },
    supportingLinks: {
      type: [{ type: String, trim: true, maxlength: 400 }],
      default: []
    },
    notes: {
      type: String,
      trim: true,
      maxlength: 1500,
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
    reviewComment: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: ''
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

recruiterVerificationSchema.index({ organizationId: 1, createdAt: -1 });

const RecruiterVerification =
  mongoose.models.RecruiterVerification ||
  mongoose.model('RecruiterVerification', recruiterVerificationSchema);

module.exports = RecruiterVerification;
