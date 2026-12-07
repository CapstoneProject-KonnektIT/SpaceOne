const mongoose = require('mongoose');

const roadmapTaskSchema = new mongoose.Schema(
  {
    id: { type: String, required: true, trim: true },
    title: { type: String, required: true, trim: true, maxlength: 240 },
    type: {
      type: String,
      enum: ['TOPIC', 'COURSE', 'CODING_CHALLENGE', 'PROJECT', 'EXTERNAL_RESOURCE'],
      default: 'TOPIC'
    },
    resourceUrl: { type: String, trim: true, maxlength: 500, default: '' },
    completed: { type: Boolean, default: false },
    completedAt: { type: Date, default: null }
  },
  { _id: false }
);

const roadmapPhaseSchema = new mongoose.Schema(
  {
    id: { type: String, required: true, trim: true },
    phaseNumber: { type: Number, required: true, min: 1, max: 12 },
    title: { type: String, required: true, trim: true, maxlength: 200 },
    focusArea: { type: String, trim: true, maxlength: 140, default: '' },
    topics: { type: [String], default: [] },
    tasks: { type: [roadmapTaskSchema], default: [] },
    projectIdea: { type: String, trim: true, maxlength: 500, default: '' },
    recommendedCourses: { type: [mongoose.Schema.Types.Mixed], default: [] },
    codingChallenges: { type: [mongoose.Schema.Types.Mixed], default: [] },
    externalResources: { type: [mongoose.Schema.Types.Mixed], default: [] },
    completed: { type: Boolean, default: false },
    completedAt: { type: Date, default: null }
  },
  { _id: false }
);

const learningRoadmapSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true
    },
    skillAnalysisId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'SkillAnalysis',
      default: null
    },
    roadmapTitle: {
      type: String,
      required: true,
      trim: true,
      maxlength: 200
    },
    objective: {
      type: String,
      trim: true,
      maxlength: 300,
      default: ''
    },
    skillGaps: {
      type: [String],
      default: []
    },
    phases: {
      type: [roadmapPhaseSchema],
      default: []
    },
    recommendedResources: {
      type: [mongoose.Schema.Types.Mixed],
      default: []
    },
    completionStatus: {
      type: String,
      enum: ['ACTIVE', 'COMPLETED', 'ARCHIVED'],
      default: 'ACTIVE',
      index: true
    },
    progress: {
      completedPhases: { type: Number, min: 0, default: 0 },
      totalPhases: { type: Number, min: 0, default: 0 },
      completedTasks: { type: Number, min: 0, default: 0 },
      totalTasks: { type: Number, min: 0, default: 0 },
      percent: { type: Number, min: 0, max: 100, default: 0 }
    },
    generatedSource: {
      type: String,
      enum: ['GEMINI_HYBRID', 'DETERMINISTIC_ONLY'],
      default: 'DETERMINISTIC_ONLY'
    },
    generatedAt: {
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

learningRoadmapSchema.index({ userId: 1, completionStatus: 1, updatedAt: -1 });

const LearningRoadmap =
  mongoose.models.LearningRoadmap || mongoose.model('LearningRoadmap', learningRoadmapSchema);

module.exports = LearningRoadmap;
