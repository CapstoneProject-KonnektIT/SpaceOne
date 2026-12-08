const mongoose = require('mongoose');
const { MEMBERSHIP_MODEL_ROLE_VALUES } = require('../../rbac/roles');

const institutionMembershipSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'User ID is required'],
      index: true
    },
    institutionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Institution',
      required: [true, 'Institution ID is required'],
      index: true
    },
    role: {
      type: String,
      enum: {
        values: MEMBERSHIP_MODEL_ROLE_VALUES,
        message: 'Invalid membership role: {VALUE}'
      },
      default: 'STUDENT',
      required: [true, 'Membership role is required']
    },
    status: {
      type: String,
      enum: {
        values: ['INVITED', 'ACTIVE', 'SUSPENDED', 'COMPLETED', 'WITHDRAWN', 'REMOVED'],
        message: 'Invalid membership status: {VALUE}'
      },
      default: 'INVITED',
      required: [true, 'Membership status is required']
    },
    joinedAt: {
      type: Date,
      default: null
    },
    completedAt: {
      type: Date,
      default: null
    },
    invitedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null
    },
    invitedAt: {
      type: Date,
      default: null
    },
    invitationExpiresAt: {
      type: Date,
      default: null
    },
    departmentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Department',
      default: null,
      index: true
    },
    batch: {
      type: String,
      trim: true,
      maxlength: 100,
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
    },
    toObject: {
      transform(doc, ret) {
        delete ret.__v;
        return ret;
      }
    }
  }
);

// Enforce unique relationship between a user and an institution
institutionMembershipSchema.index({ userId: 1, institutionId: 1 }, { unique: true });

// Compound index for fast queries by institution and status
institutionMembershipSchema.index({ institutionId: 1, status: 1 });
institutionMembershipSchema.index({ institutionId: 1, departmentId: 1, status: 1 });

const InstitutionMembership = mongoose.model('InstitutionMembership', institutionMembershipSchema);

module.exports = InstitutionMembership;
