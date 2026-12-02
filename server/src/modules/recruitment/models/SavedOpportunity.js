const mongoose = require('mongoose');

const savedOpportunitySchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true
    },
    opportunityId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'JobOpportunity',
      required: true,
      index: true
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

savedOpportunitySchema.index({ userId: 1, opportunityId: 1 }, { unique: true });

const SavedOpportunity =
  mongoose.models.SavedOpportunity || mongoose.model('SavedOpportunity', savedOpportunitySchema);

module.exports = SavedOpportunity;
