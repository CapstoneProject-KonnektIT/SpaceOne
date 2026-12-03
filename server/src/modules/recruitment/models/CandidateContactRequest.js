const mongoose = require('mongoose');

const CONTACT_REQUEST_STATUSES = Object.freeze([
  'PENDING',
  'ACCEPTED',
  'REJECTED',
  'REVOKED'
]);

const candidateContactRequestSchema = new mongoose.Schema(
  {
    organizationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'RecruiterOrganization',
      required: true,
      index: true
    },
    candidateId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true
    },
    requestedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    opportunityId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'JobOpportunity',
      default: null
    },
    message: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: ''
    },
    status: {
      type: String,
      enum: CONTACT_REQUEST_STATUSES,
      default: 'PENDING',
      index: true
    },
    respondedAt: {
      type: Date,
      default: null
    },
    revokedAt: {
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

candidateContactRequestSchema.index({ organizationId: 1, candidateId: 1, status: 1 });
candidateContactRequestSchema.index({ candidateId: 1, status: 1, createdAt: -1 });

const CandidateContactRequest =
  mongoose.models.CandidateContactRequest ||
  mongoose.model('CandidateContactRequest', candidateContactRequestSchema);

module.exports = CandidateContactRequest;
module.exports.CONTACT_REQUEST_STATUSES = CONTACT_REQUEST_STATUSES;
