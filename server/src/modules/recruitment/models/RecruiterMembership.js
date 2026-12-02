const mongoose = require('mongoose');
const { RECRUITER_ROLE_VALUES, RECRUITER_ROLES } = require('../../rbac/roles');

const MEMBERSHIP_STATUSES = Object.freeze(['INVITED', 'ACTIVE', 'REMOVED', 'SUSPENDED']);

const recruiterMembershipSchema = new mongoose.Schema(
  {
    organizationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'RecruiterOrganization',
      required: true,
      index: true
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true
    },
    role: {
      type: String,
      enum: RECRUITER_ROLE_VALUES,
      default: RECRUITER_ROLES.RECRUITER
    },
    status: {
      type: String,
      enum: MEMBERSHIP_STATUSES,
      default: 'ACTIVE',
      index: true
    },
    assignedPermissions: {
      type: [String],
      default: []
    },
    invitedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null
    },
    joinedAt: {
      type: Date,
      default: Date.now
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

recruiterMembershipSchema.index({ organizationId: 1, userId: 1 }, { unique: true });
recruiterMembershipSchema.index({ userId: 1, status: 1 });

const RecruiterMembership =
  mongoose.models.RecruiterMembership ||
  mongoose.model('RecruiterMembership', recruiterMembershipSchema);

module.exports = RecruiterMembership;
module.exports.MEMBERSHIP_STATUSES = MEMBERSHIP_STATUSES;
