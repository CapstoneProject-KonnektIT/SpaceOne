const mongoose = require('mongoose');
const { AI_FEATURES } = require('./AIConversation');

const aiFeedbackSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true
    },
    feature: {
      type: String,
      enum: AI_FEATURES,
      required: true,
      index: true
    },
    messageId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'AIMessage',
      default: null
    },
    responseId: {
      type: String,
      trim: true,
      maxlength: 120,
      default: ''
    },
    rating: {
      type: String,
      enum: ['helpful', 'not_helpful', 'inaccurate'],
      required: true
    },
    comment: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: ''
    }
  },
  {
    timestamps: true
  }
);

aiFeedbackSchema.index({ feature: 1, rating: 1, createdAt: -1 });

const AIFeedback = mongoose.models.AIFeedback || mongoose.model('AIFeedback', aiFeedbackSchema);

module.exports = AIFeedback;
