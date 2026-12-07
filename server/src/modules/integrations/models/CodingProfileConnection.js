const mongoose = require('mongoose');
const {
  SUPPORTED_PROVIDERS,
  CONNECTION_METHODS,
  OWNERSHIP_STATUS,
  CONNECTION_STATUS,
  SYNC_STATUS,
  VISIBILITY_VALUES,
  PROVENANCE
} = require('../utils/provenance');

const selectedRepoSchema = new mongoose.Schema(
  {
    repoId: { type: String, required: true, trim: true, maxlength: 80 },
    name: { type: String, required: true, trim: true, maxlength: 140 },
    fullName: { type: String, trim: true, maxlength: 220, default: '' },
    htmlUrl: { type: String, trim: true, maxlength: 500, default: '' },
    description: { type: String, trim: true, maxlength: 600, default: '' },
    language: { type: String, trim: true, maxlength: 80, default: '' },
    stargazersCount: { type: Number, min: 0, default: 0 },
    forksCount: { type: Number, min: 0, default: 0 },
    topics: { type: [String], default: [] },
    updatedAt: { type: Date, default: null }
  },
  { _id: false }
);

const codingProfileConnectionSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true
    },
    provider: {
      type: String,
      enum: SUPPORTED_PROVIDERS,
      required: true,
      lowercase: true,
      trim: true
    },
    externalUserId: {
      type: String,
      trim: true,
      maxlength: 160,
      default: ''
    },
    username: {
      type: String,
      trim: true,
      maxlength: 140,
      default: ''
    },
    profileUrl: {
      type: String,
      trim: true,
      maxlength: 500,
      default: ''
    },
    connectionMethod: {
      type: String,
      enum: Object.values(CONNECTION_METHODS),
      required: true
    },
    ownershipStatus: {
      type: String,
      enum: Object.values(OWNERSHIP_STATUS),
      default: OWNERSHIP_STATUS.UNVERIFIED
    },
    connectionStatus: {
      type: String,
      enum: Object.values(CONNECTION_STATUS),
      default: CONNECTION_STATUS.CONNECTED
    },
    syncStatus: {
      type: String,
      enum: Object.values(SYNC_STATUS),
      default: SYNC_STATUS.IDLE
    },
    visibility: {
      type: String,
      enum: VISIBILITY_VALUES,
      default: 'PRIVATE'
    },
    selectedRepositories: {
      type: [selectedRepoSchema],
      default: []
    },
    verificationChallenge: {
      token: { type: String, trim: true, maxlength: 120, default: '' },
      targetField: { type: String, trim: true, maxlength: 80, default: '' },
      instructions: { type: String, trim: true, maxlength: 400, default: '' },
      expiresAt: { type: Date, default: null }
    },
    // Server-only AES-256-GCM encrypted token container; never selected by default or serialized
    oauthCredentials: {
      type: new mongoose.Schema(
        {
          encryptedAccessToken: { type: String, default: '' },
          encryptedRefreshToken: { type: String, default: '' },
          tokenExpiresAt: { type: Date, default: null },
          scopes: { type: [String], default: [] }
        },
        { _id: false }
      ),
      select: false,
      default: undefined
    },
    manualStats: {
      reportedSolvedCount: { type: Number, min: 0, max: 50000, default: null },
      reportedRating: { type: Number, min: 0, max: 10000, default: null },
      notes: { type: String, trim: true, maxlength: 400, default: '' },
      updatedAt: { type: Date, default: null },
      provenance: { type: String, default: PROVENANCE.USER_REPORTED }
    },
    lastError: {
      type: String,
      trim: true,
      maxlength: 500,
      default: ''
    },
    connectedAt: {
      type: Date,
      default: Date.now
    },
    lastSyncedAt: {
      type: Date,
      default: null
    },
    nextSyncAt: {
      type: Date,
      default: null
    }
  },
  {
    timestamps: true,
    toJSON: {
      transform(doc, ret) {
        delete ret.oauthCredentials;
        delete ret.__v;
        return ret;
      }
    },
    toObject: {
      transform(doc, ret) {
        delete ret.oauthCredentials;
        delete ret.__v;
        return ret;
      }
    }
  }
);

codingProfileConnectionSchema.index({ userId: 1, provider: 1 }, { unique: true });
codingProfileConnectionSchema.index({ provider: 1, externalUserId: 1 });
codingProfileConnectionSchema.index({ userId: 1, connectionStatus: 1, visibility: 1 });

const CodingProfileConnection =
  mongoose.models.CodingProfileConnection ||
  mongoose.model('CodingProfileConnection', codingProfileConnectionSchema);

module.exports = CodingProfileConnection;
