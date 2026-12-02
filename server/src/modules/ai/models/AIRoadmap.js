const mongoose = require('mongoose');

const stageResourceSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 200 },
    sourceType: { type: String, enum: ['SPACEONE', 'EXTERNAL'], required: true },
    platform: { type: String, trim: true, maxlength: 100, default: '' },
    url: { type: String, required: true, trim: true, maxlength: 500 },
    courseId: { type: mongoose.Schema.Types.ObjectId, ref: 'Course', default: null }
  },
  { _id: false }
);

const roadmapMilestoneSchema = new mongoose.Schema(
  {
    id: {
      type: String,
      required: true
    },
    stageNumber: {
      type: Number,
      min: 1,
      max: 24,
      default: 1
    },
    week: {
      type: Number,
      required: true,
      min: 1,
      max: 24
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 180
    },
    objectives: {
      type: [String],
      default: []
    },
    topics: {
      type: [String],
      default: []
    },
    codingTasks: {
      type: [String],
      default: []
    },
    courseId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Course',
      default: null
    },
    courseTitle: {
      type: String,
      trim: true,
      maxlength: 200,
      default: ''
    },
    projectIdea: {
      type: String,
      trim: true,
      maxlength: 500,
      default: ''
    },
    expectedOutcome: {
      type: String,
      trim: true,
      maxlength: 300,
      default: ''
    },
    resources: {
      type: [stageResourceSchema],
      default: []
    },
    completed: {
      type: Boolean,
      default: false
    },
    completedAt: {
      type: Date,
      default: null
    }
  },
  { _id: false }
);

const aiRoadmapSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true
    },
    topic: {
      type: String,
      trim: true,
      maxlength: 200,
      default: ''
    },
    goal: {
      type: String,
      required: true,
      trim: true,
      maxlength: 200
    },
    proficiency: {
      type: String,
      enum: ['BEGINNER', 'INTERMEDIATE', 'ADVANCED'],
      default: 'BEGINNER'
    },
    objective: {
      type: String,
      trim: true,
      maxlength: 300,
      default: ''
    },
    studyTimePerWeek: {
      type: String,
      trim: true,
      maxlength: 60,
      default: ''
    },
    targetTrack: {
      type: String,
      trim: true,
      maxlength: 80,
      default: 'CUSTOM_TOPIC'
    },
    durationWeeks: {
      type: Number,
      min: 1,
      max: 24,
      default: 6
    },
    summary: {
      type: String,
      trim: true,
      maxlength: 2000,
      default: ''
    },
    generatedSource: {
      type: String,
      enum: ['GEMINI_HYBRID', 'DETERMINISTIC_ONLY'],
      default: 'DETERMINISTIC_ONLY'
    },
    recommendedCourseIds: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Course'
      }
    ],
    milestones: {
      type: [roadmapMilestoneSchema],
      default: []
    },
    progressPercent: {
      type: Number,
      min: 0,
      max: 100,
      default: 0
    },
    status: {
      type: String,
      enum: ['ACTIVE', 'COMPLETED', 'ARCHIVED'],
      default: 'ACTIVE',
      index: true
    }
  },
  {
    timestamps: true
  }
);

aiRoadmapSchema.index({ userId: 1, status: 1, updatedAt: -1 });

const AIRoadmap = mongoose.models.AIRoadmap || mongoose.model('AIRoadmap', aiRoadmapSchema);

module.exports = AIRoadmap;
