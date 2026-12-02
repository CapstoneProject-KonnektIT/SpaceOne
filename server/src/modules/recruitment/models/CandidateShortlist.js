const mongoose = require('mongoose');

const candidateShortlistSchema = new mongoose.Schema(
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
    savedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    listName: {
      type: String,
      trim: true,
      maxlength: 80,
      default: 'Shortlist'
    },
    tags: {
      type: [{ type: String, trim: true, maxlength: 40 }],
      default: []
    },
    opportunityId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'JobOpportunity',
      default: null
    },
    privateNotes: {
      type: String,
      trim: true,
      maxlength: 1500,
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

candidateShortlistSchema.index(
  { organizationId: 1, candidateId: 1, listName: 1 },
  { unique: true }
);

const CandidateShortlist =
  mongoose.models.CandidateShortlist ||
  mongoose.model('CandidateShortlist', candidateShortlistSchema);

module.exports = CandidateShortlist;
