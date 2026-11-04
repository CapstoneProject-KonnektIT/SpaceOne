const mongoose = require('mongoose');

const sampleCaseSchema = new mongoose.Schema(
  {
    input: { type: String, default: '' },
    expectedOutput: { type: String, required: true },
    explanation: { type: String, default: '' }
  },
  { _id: false }
);

const testCaseSchema = new mongoose.Schema(
  {
    input: { type: String, default: '' },
    expectedOutput: { type: String, required: true },
    hidden: { type: Boolean, default: true },
    weight: { type: Number, default: 1, min: 1 }
  },
  { _id: false }
);

const codingProblemSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, 'Problem title is required'],
      trim: true,
      maxlength: 160
    },
    slug: {
      type: String,
      required: true,
      trim: true,
      lowercase: true
    },
    description: {
      type: String,
      default: ''
    },
    inputFormat: {
      type: String,
      default: ''
    },
    outputFormat: {
      type: String,
      default: ''
    },
    constraints: {
      type: String,
      default: ''
    },
    difficulty: {
      type: String,
      enum: ['EASY', 'MEDIUM', 'HARD'],
      default: 'EASY'
    },
    tags: {
      type: [String],
      default: []
    },
    scope: {
      type: String,
      enum: ['GLOBAL', 'INSTITUTION'],
      default: 'GLOBAL',
      required: true
    },
    institutionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Institution',
      default: null
    },
    status: {
      type: String,
      enum: ['DRAFT', 'PUBLISHED', 'ARCHIVED'],
      default: 'DRAFT',
      required: true
    },
    checker: {
      type: String,
      enum: ['trim', 'exact'],
      default: 'trim'
    },
    timeLimitSeconds: {
      type: Number,
      default: 2,
      min: 1,
      max: 30
    },
    memoryLimitMb: {
      type: Number,
      default: 256,
      min: 64,
      max: 512
    },
    supportedLanguages: {
      type: [String],
      default: ['python', 'javascript', 'cpp', 'java']
    },
    starterCode: {
      type: mongoose.Schema.Types.Mixed,
      default: () => ({})
    },
    sampleCases: {
      type: [sampleCaseSchema],
      default: []
    },
    // Server-side judging test suite (2..8 cases). Excluded by default from queries
    // and never included in public DTOs.
    testCases: {
      type: [testCaseSchema],
      default: [],
      select: false
    },
    // Server-side trusted reference solutions keyed by canonical language ID.
    // Excluded by default from queries and never returned in public DTOs.
    referenceSolutions: {
      type: mongoose.Schema.Types.Mixed,
      default: () => ({}),
      select: false
    },
    sourceAttribution: {
      type: String,
      trim: true,
      maxlength: 300,
      default: ''
    },
    stats: {
      totalSubmissions: { type: Number, default: 0, min: 0 },
      acceptedSubmissions: { type: Number, default: 0, min: 0 }
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    publishedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null
    },
    publishedAt: {
      type: Date,
      default: null
    }
  },
  {
    timestamps: true,
    minimize: false
  }
);

codingProblemSchema.index({ slug: 1 }, { unique: true });
codingProblemSchema.index({ scope: 1, institutionId: 1, status: 1 });

module.exports =
  mongoose.models.CodingProblem || mongoose.model('CodingProblem', codingProblemSchema);
