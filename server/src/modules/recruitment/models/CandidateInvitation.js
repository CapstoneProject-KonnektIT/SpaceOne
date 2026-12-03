const mongoose = require('mongoose');

const INVITATION_STATUSES = Object.freeze(['PENDING', 'ACCEPTED', 'DECLINED', 'CANCELLED']);

const candidateInvitationSchema = new mongoose.Schema(
  {
    organizationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'RecruiterOrganization',
      required: true,
      index: true
    },
    opportunityId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'JobOpportunity',
      required: true,
      index: true
    },
    candidateId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true
    },
    sentBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    message: {
      type: String,
      trim: true,
      maxlength: 1500,
      default: ''
    },
    status: {
      type: String,
      enum: INVITATION_STATUSES,
      default: 'PENDING',
      index: true
    },
    respondedAt: {
      type: Date,
      default: null
    },
    responseNote: {
      type: String,
      trim: true,
      maxlength: 800,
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

candidateInvitationSchema.index({ organizationId: 1, opportunityId: 1, candidateId: 1 });
candidateInvitationSchema.index({ candidateId: 1, status: 1, createdAt: -1 });

const CandidateInvitation =
  mongoose.models.CandidateInvitation ||
  mongoose.model('CandidateInvitation', candidateInvitationSchema);

module.exports = CandidateInvitation;
module.exports.INVITATION_STATUSES = INVITATION_STATUSES;
