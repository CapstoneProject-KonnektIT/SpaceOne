const mongoose = require('mongoose');
const crypto = require('crypto');

const refreshSessionSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'User ID is required'],
      index: true
    },
    tokenHash: {
      type: String,
      required: [true, 'Token hash is required'],
      unique: true,
      index: true
    },
    family: {
      type: String,
      required: [true, 'Session family ID is required'],
      index: true
    },
    replacedByTokenHash: {
      type: String,
      default: null
    },
    isRevoked: {
      type: Boolean,
      default: false,
      index: true
    },
    revokedAt: {
      type: Date,
      default: null
    },
    revokedReason: {
      type: String,
      default: null
    },
    expiresAt: {
      type: Date,
      required: [true, 'Expiration date is required']
    },
    userAgent: {
      type: String,
      default: ''
    },
    ipAddress: {
      type: String,
      default: ''
    }
  },
  {
    timestamps: true,
    toJSON: {
      transform(doc, ret) {
        delete ret.tokenHash;
        delete ret.replacedByTokenHash;
        delete ret.__v;
        return ret;
      }
    }
  }
);

// TTL index to automatically remove expired refresh sessions
refreshSessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

// Helper to hash raw token string with SHA-256
refreshSessionSchema.statics.hashToken = function (token) {
  return crypto.createHash('sha256').update(token).digest('hex');
};

const RefreshSession = mongoose.model('RefreshSession', refreshSessionSchema);

module.exports = RefreshSession;
