const mongoose = require('mongoose');

const aiMessageSchema = new mongoose.Schema(
  {
    conversationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'AIConversation',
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
      enum: ['user', 'assistant', 'system'],
      required: true
    },
    content: {
      type: String,
      required: true,
      maxlength: 12000
    },
    structuredData: {
      type: mongoose.Schema.Types.Mixed,
      default: null
    },
    metadata: {
      source: { type: String, default: '' },
      model: { type: String, default: '' },
      aiStatus: { type: String, default: '' },
      latencyMs: { type: Number, default: 0 },
      evidenceCount: { type: Number, default: 0 }
    },
    expiresAt: {
      type: Date,
      default: () => new Date(Date.now() + 90 * 24 * 60 * 60 * 1000)
    }
  },
  {
    timestamps: true
  }
);

aiMessageSchema.index({ conversationId: 1, createdAt: 1 });
aiMessageSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

const AIMessage = mongoose.models.AIMessage || mongoose.model('AIMessage', aiMessageSchema);

module.exports = AIMessage;
