const mongoose = require('mongoose');

const improvementAreaSchema = new mongoose.Schema(
  {
    skill: { type: String, required: true, trim: true, maxlength: 120 },
    category: { type: String, trim: true, maxlength: 60, default: 'DSA' },
    observation: { type: String, required: true, trim: true, maxlength: 500 },
    evidence: { type: String, required: true, trim: true, maxlength: 600 },
    sourcePlatform: { type: String, trim: true, maxlength: 120, default: 'SpaceOne' },
    confidence: { type: String, enum: ['LOW', 'MEDIUM', 'HIGH'], default: 'LOW' },
    recommendedAction: { type: String, trim: true, maxlength: 500, default: '' }
  },
  { _id: false }
);

const skillAssessmentSchema = new mongoose.Schema(
  {
    skill: { type: String, required: true, trim: true, maxlength: 120 },
    category: { type: String, trim: true, maxlength: 60, default: 'PROGRAMMING' },
    status: {
      type: String,
      enum: ['DEMONSTRATED', 'EMERGING', 'GAP', 'INSUFFICIENT_EVIDENCE'],
      default: 'EMERGING'
    },
    confidence: { type: String, enum: ['LOW', 'MEDIUM', 'HIGH'], default: 'LOW' },
    sources: { type: [String], default: [] },
    evidenceSummary: { type: String, trim: true, maxlength: 400, default: '' }
  },
  { _id: false }
);

const skillAnalysisSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true
    },
    analysisVersion: {
      type: Number,
      required: true,
      min: 1,
      default: 1
    },
    triggerReason: {
      type: String,
      trim: true,
      maxlength: 80,
      default: 'MANUAL_REQUEST'
    },
    analyzedSources: {
      type: [mongoose.Schema.Types.Mixed],
      default: []
    },
    summary: {
      type: String,
      trim: true,
      maxlength: 2000,
      default: ''
    },
    strengths: {
      type: [mongoose.Schema.Types.Mixed],
      default: []
    },
    improvementAreas: {
      type: [improvementAreaSchema],
      default: []
    },
    insufficientEvidence: {
      type: [mongoose.Schema.Types.Mixed],
      default: []
    },
    skillAssessments: {
      type: [skillAssessmentSchema],
      default: []
    },
    recommendations: {
      topics: { type: [String], default: [] },
      projects: { type: [mongoose.Schema.Types.Mixed], default: [] },
      spaceoneCourses: { type: [mongoose.Schema.Types.Mixed], default: [] },
      codingChallenges: { type: [mongoose.Schema.Types.Mixed], default: [] },
      externalResources: { type: [mongoose.Schema.Types.Mixed], default: [] },
      nextSteps: { type: [String], default: [] }
    },
    deterministicMetrics: {
      type: mongoose.Schema.Types.Mixed,
      default: {}
    },
    progressComparison: {
      type: mongoose.Schema.Types.Mixed,
      default: null
    },
    confidence: {
      type: String,
      enum: ['LOW', 'MEDIUM', 'HIGH'],
      default: 'LOW'
    },
    limitations: {
      type: [String],
      default: []
    },
    aiSource: {
      type: String,
      enum: ['GEMINI_HYBRID', 'DETERMINISTIC_ONLY'],
      default: 'DETERMINISTIC_ONLY'
    },
    aiStatus: {
      type: String,
      trim: true,
      maxlength: 40,
      default: 'OK'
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

skillAnalysisSchema.index({ userId: 1, analysisVersion: -1 });
skillAnalysisSchema.index({ userId: 1, createdAt: -1 });

const SkillAnalysis =
  mongoose.models.SkillAnalysis || mongoose.model('SkillAnalysis', skillAnalysisSchema);

module.exports = SkillAnalysis;
