const mongoose = require('mongoose');

const manualScoreSchema = new mongoose.Schema(
  {
    questionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Question',
      required: true
    },
    score: {
      type: Number,
      required: true,
      default: 0
    },
    feedback: {
      type: String,
      default: ''
    }
  },
  { _id: false }
);

const examEvaluationSchema = new mongoose.Schema(
  {
    attemptId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ExamAttempt',
      required: [true, 'Attempt ID is required'],
      unique: true,
      index: true
    },
    examId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Exam',
      required: [true, 'Exam ID is required'],
      index: true
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'User ID is required'],
      index: true
    },
    autoScore: {
      type: Number,
      default: 0
    },
    manualScores: [manualScoreSchema],
    totalScore: {
      type: Number,
      default: 0
    },
    maxScore: {
      type: Number,
      default: 0
    },
    percentage: {
      type: Number,
      default: 0
    },
    passed: {
      type: Boolean,
      default: false
    },
    evaluatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null
    },
    publishedAt: {
      type: Date,
      default: Date.now
    }
  },
  {
    timestamps: true
  }
);

examEvaluationSchema.index({ examId: 1, userId: 1 });

const ExamEvaluation =
  mongoose.models.ExamEvaluation || mongoose.model('ExamEvaluation', examEvaluationSchema);

module.exports = ExamEvaluation;
