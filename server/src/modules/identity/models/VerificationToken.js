const mongoose = require('mongoose');
const crypto = require('crypto');

const verificationTokenSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'User ID is required'],
      index: true
    },
    purpose: {
      type: String,
      enum: {
        values: ['PASSWORD_RESET', 'EMAIL_VERIFICATION'],
        message: 'Invalid verification token purpose: {VALUE}'
      },
      required: [true, 'Token purpose is required']
    },
    tokenHash: {
      type: String,
      required: [true, 'Token hash is required'],
      index: true
    },
    expiresAt: {
      type: Date,
      required: [true, 'Expiration date is required']
    },
    usedAt: {
      type: Date,
      default: null
    }
  },
  {
    timestamps: true
  }
);

// TTL index to automatically purge expired tokens from MongoDB
verificationTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

// Compound index for quick token lookup by hash and purpose
verificationTokenSchema.index({ tokenHash: 1, purpose: 1, usedAt: 1 });

// Helper to hash token string
verificationTokenSchema.statics.hashToken = function (token) {
  return crypto.createHash('sha256').update(token).digest('hex');
};

const VerificationToken =
  mongoose.models.VerificationToken ||
  mongoose.model('VerificationToken', verificationTokenSchema);

module.exports = VerificationToken;
