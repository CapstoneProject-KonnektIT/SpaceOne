const mongoose = require('mongoose');

const optionSchema = new mongoose.Schema(
  {
    id: {
      type: String,
      required: true
    },
    text: {
      type: String,
      required: true,
      trim: true
    }
  },
  { _id: false }
);

const questionSchema = new mongoose.Schema(
  {
    bankId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'QuestionBank',
      required: [true, 'Bank ID is required'],
      index: true
    },
    type: {
      type: String,
      enum: ['MCQ', 'SHORT_ANSWER', 'TRUE_FALSE'],
      default: 'MCQ'
    },
    text: {
      type: String,
      required: [true, 'Question text is required'],
      trim: true
    },
    options: [optionSchema],
    correctAnswer: {
      type: String,
      required: [true, 'Correct answer is required'],
      // select: false ensures standard queries do not leak correct answer by default
      select: false
    },
    marks: {
      type: Number,
      required: true,
      default: 1,
      min: 1
    },
    explanation: {
      type: String,
      default: '',
      select: false
    },
    difficulty: {
      type: String,
      enum: ['EASY', 'MEDIUM', 'HARD'],
      default: 'MEDIUM'
    },
    tags: [
      {
        type: String,
        trim: true
      }
    ]
  },
  {
    timestamps: true
  }
);

questionSchema.index({ bankId: 1, difficulty: 1 });

const Question = mongoose.models.Question || mongoose.model('Question', questionSchema);

module.exports = Question;
