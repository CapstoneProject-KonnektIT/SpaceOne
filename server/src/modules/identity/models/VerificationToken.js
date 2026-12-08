const mongoose = require('mongoose');
const crypto = require('crypto');

const getOtpHmacSecret = () =>
  process.env.JWT_ACCESS_SECRET || 'dev-spaceone-access-secret-32-chars-min';

const verificationTokenSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      index: true
    },
    email: {
      type: String,
      lowercase: true,
      trim: true,
      default: null,
      index: true
    },
    purpose: {
      type: String,
      enum: {
        values: [
          'PASSWORD_RESET',
          'EMAIL_VERIFICATION',
          'ACCOUNT_SETUP',
          'EMPLOYER_EMAIL_OTP',
          'INSTITUTION_EMAIL_OTP'
        ],
        message: 'Invalid verification token purpose: {VALUE}'
      },
      required: [true, 'Token purpose is required']
    },
    tokenHash: {
      type: String,
      required: [true, 'Token hash is required'],
      index: true
    },
    attempts: {
      type: Number,
      default: 0,
      min: 0
    },
    maxAttempts: {
      type: Number,
      default: 5,
      min: 1
    },
    invalidatedAt: {
      type: Date,
      default: null
    },
    lastSentAt: {
      type: Date,
      default: null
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

// Compound indexes for lookup, cooldown enforcement, and single-use claiming
verificationTokenSchema.index({ tokenHash: 1, purpose: 1, usedAt: 1 });
verificationTokenSchema.index({ userId: 1, purpose: 1, createdAt: -1 });

// Helper to hash high-entropy token string (e.g., password reset tokens)
verificationTokenSchema.statics.hashToken = function (token) {
  return crypto.createHash('sha256').update(String(token)).digest('hex');
};

// Keyed, user-bound HMAC-SHA256 hash for 6-digit email verification OTPs (never store plaintext)
verificationTokenSchema.statics.hashOtp = function (userId, purposeOrOtp, maybeOtp) {
  const purpose = maybeOtp !== undefined ? String(purposeOrOtp) : 'EMAIL_VERIFICATION';
  const otp = maybeOtp !== undefined ? maybeOtp : purposeOrOtp;
  return crypto
    .createHmac('sha256', getOtpHmacSecret())
    .update(`${purpose}:${String(userId)}:${String(otp).trim()}`)
    .digest('hex');
};

// Constant-time OTP hash comparison
verificationTokenSchema.statics.verifyOtpHash = function (
  storedHash,
  userId,
  purposeOrOtp,
  maybeOtp
) {
  if (!storedHash || typeof storedHash !== 'string') {
    return false;
  }
  const expectedHash = this.hashOtp(userId, purposeOrOtp, maybeOtp);
  const storedBuf = Buffer.from(storedHash, 'hex');
  const expectedBuf = Buffer.from(expectedHash, 'hex');
  if (storedBuf.length === 0 || storedBuf.length !== expectedBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(storedBuf, expectedBuf);
};

const VerificationToken =
  mongoose.models.VerificationToken ||
  mongoose.model('VerificationToken', verificationTokenSchema);

module.exports = VerificationToken;
