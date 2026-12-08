const mongoose = require('mongoose');
const { SUPPORTED_PROVIDERS, PROVENANCE_VALUES } = require('../utils/provenance');

const snapshotSkillSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 100 },
    category: { type: String, trim: true, maxlength: 60, default: 'PROGRAMMING' },
    evidenceSummary: { type: String, trim: true, maxlength: 300, default: '' },
    confidence: { type: String, enum: ['LOW', 'MEDIUM', 'HIGH'], default: 'LOW' }
  },
  { _id: false }
);

const codingProfileSnapshotSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true
    },
    connectionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'CodingProfileConnection',
      required: true,
      index: true
    },
    provider: {
      type: String,
      enum: SUPPORTED_PROVIDERS,
      required: true
    },
    metrics: {
      type: mongoose.Schema.Types.Mixed,
      default: {}
    },
    skills: {
      type: [snapshotSkillSchema],
      default: []
    },
    repositories: {
      type: [mongoose.Schema.Types.Mixed],
      default: []
    },
    source: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120
    },
    collectionMethod: {
      type: String,
      enum: PROVENANCE_VALUES,
      required: true
    },
    capturedAt: {
      type: Date,
      default: Date.now,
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

codingProfileSnapshotSchema.index({ userId: 1, provider: 1, capturedAt: -1 });
codingProfileSnapshotSchema.index({ connectionId: 1, capturedAt: -1 });

const CodingProfileSnapshot =
  mongoose.models.CodingProfileSnapshot ||
  mongoose.model('CodingProfileSnapshot', codingProfileSnapshotSchema);

module.exports = CodingProfileSnapshot;
