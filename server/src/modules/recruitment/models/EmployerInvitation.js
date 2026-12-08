const crypto = require('crypto');
const mongoose = require('mongoose');
const { RECRUITER_ROLE_VALUES, RECRUITER_ROLES } = require('../../rbac/roles');

const INVITATION_STATUSES = Object.freeze(['PENDING', 'ACCEPTED', 'REVOKED', 'EXPIRED']);

const employerInvitationSchema = new mongoose.Schema(
  {
    organizationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'RecruiterOrganization',
      required: true,
      index: true
    },
    email: {
      type: String,
      required: [true, 'Invited employee email is required'],
      lowercase: true,
      trim: true,
      maxlength: 254,
      index: true
    },
    role: {
      type: String,
      enum: RECRUITER_ROLE_VALUES,
      default: RECRUITER_ROLES.EMPLOYER_RECRUITER
    },
    assignedPermissions: {
      type: [String],
      default: []
    },
    tokenHash: {
      type: String,
      required: true,
      unique: true,
      index: true
    },
    status: {
      type: String,
      enum: INVITATION_STATUSES,
      default: 'PENDING',
      index: true
    },
    invitedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    expiresAt: {
      type: Date,
      required: true,
      index: true
    },
    acceptedAt: {
      type: Date,
      default: null
    },
    acceptedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null
    },
    revokedAt: {
      type: Date,
      default: null
    },
    revokedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null
    }
  },
  {
    timestamps: true,
    toJSON: {
      transform(doc, ret) {
        delete ret.tokenHash;
        delete ret.__v;
        return ret;
      }
    }
  }
);

employerInvitationSchema.statics.hashToken = (rawToken) =>
  crypto.createHash('sha256').update(String(rawToken || '')).digest('hex');

employerInvitationSchema.index({ organizationId: 1, email: 1, status: 1 });

const EmployerInvitation =
  mongoose.models.EmployerInvitation ||
  mongoose.model('EmployerInvitation', employerInvitationSchema);

module.exports = EmployerInvitation;
module.exports.INVITATION_STATUSES = INVITATION_STATUSES;
