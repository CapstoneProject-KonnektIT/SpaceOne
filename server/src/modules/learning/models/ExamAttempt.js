const mongoose = require('mongoose');

const answerSchema = new mongoose.Schema(
  {
    questionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Question',
      required: true
    },
    response: {
      type: String,
      default: ''
    },
    savedAt: {
      type: Date,
      default: Date.now
    }
  },
  { _id: false }
);

const examAttemptSchema = new mongoose.Schema(
  {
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
    attemptNumber: {
      type: Number,
      default: 1
    },
    startedAt: {
      type: Date,
      default: Date.now
    },
    endsAt: {
      type: Date,
      required: true
    },
    status: {
      type: String,
      enum: ['in_progress', 'submitted', 'timed_out', 'abandoned'],
      default: 'in_progress'
    },
    submittedAt: {
      type: Date,
      default: null
    },
    answers: [answerSchema]
  },
  {
    timestamps: true
  }
);

examAttemptSchema.index({ examId: 1, userId: 1 });

const ExamAttempt = mongoose.models.ExamAttempt || mongoose.model('ExamAttempt', examAttemptSchema);

module.exports = ExamAttempt;
