const mongoose = require('mongoose');

const SUBMISSION_STATUSES = Object.freeze(['SUBMITTED', 'UNDER_REVIEW', 'SCORED']);

const judgeScoreSchema = new mongoose.Schema(
  {
    judgeId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    innovation: { type: Number, required: true, min: 0, max: 10 },
    execution: { type: Number, required: true, min: 0, max: 10 },
    impact: { type: Number, required: true, min: 0, max: 10 },
    total: { type: Number, required: true, min: 0, max: 30 },
    feedback: { type: String, trim: true, maxlength: 1000, default: '' },
    scoredAt: { type: Date, default: Date.now }
  },
  { _id: false }
);

const hackathonSubmissionSchema = new mongoose.Schema(
  {
    hackathonId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Hackathon',
      required: true,
      index: true
    },
    teamId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'HackathonTeam',
      required: true
    },
    submittedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    projectTitle: {
      type: String,
      required: true,
      trim: true,
      maxlength: 160
    },
    summary: {
      type: String,
      required: true,
      trim: true,
      maxlength: 2000
    },
    repoUrl: {
      type: String,
      trim: true,
      maxlength: 500,
      default: ''
    },
    demoUrl: {
      type: String,
      trim: true,
      maxlength: 500,
      default: ''
    },
    track: {
      type: String,
      trim: true,
      maxlength: 80,
      default: ''
    },
    techStack: {
      type: [{ type: String, trim: true, maxlength: 40 }],
      default: []
    },
    status: {
      type: String,
      enum: SUBMISSION_STATUSES,
      default: 'SUBMITTED'
    },
    scores: {
      type: [judgeScoreSchema],
      default: []
    },
    averageScore: {
      type: Number,
      default: 0,
      min: 0
    },
    submittedAt: {
      type: Date,
      default: Date.now
    }
  },
  {
    timestamps: true
  }
);

hackathonSubmissionSchema.index({ hackathonId: 1, teamId: 1 }, { unique: true });

const HackathonSubmission =
  mongoose.models.HackathonSubmission ||
  mongoose.model('HackathonSubmission', hackathonSubmissionSchema);

module.exports = HackathonSubmission;
module.exports.SUBMISSION_STATUSES = SUBMISSION_STATUSES;
