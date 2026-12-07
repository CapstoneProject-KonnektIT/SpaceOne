const mongoose = require('mongoose');
const { PROVENANCE_VALUES } = require('../utils/provenance');

const skillEvidenceSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true
    },
    skill: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120
    },
    category: {
      type: String,
      enum: ['DSA', 'PROGRAMMING', 'DEVELOPMENT', 'PROFESSIONAL'],
      required: true,
      index: true
    },
    evidenceType: {
      type: String,
      trim: true,
      maxlength: 80,
      required: true
    },
    sourceProvider: {
      type: String,
      trim: true,
      maxlength: 80,
      required: true
    },
    provenance: {
      type: String,
      enum: PROVENANCE_VALUES,
      required: true
    },
    sourceReference: {
      type: String,
      trim: true,
      maxlength: 300,
      default: ''
    },
    evidenceDescription: {
      type: String,
      trim: true,
      maxlength: 500,
      required: true
    },
    confidence: {
      type: String,
      enum: ['LOW', 'MEDIUM', 'HIGH'],
      default: 'LOW'
    },
    collectedAt: {
      type: Date,
      default: Date.now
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

skillEvidenceSchema.index({ userId: 1, category: 1, skill: 1 });
skillEvidenceSchema.index({ userId: 1, sourceProvider: 1, collectedAt: -1 });

const SkillEvidence =
  mongoose.models.SkillEvidence || mongoose.model('SkillEvidence', skillEvidenceSchema);

module.exports = SkillEvidence;
