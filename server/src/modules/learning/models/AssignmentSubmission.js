const mongoose = require('mongoose');

const gradeSchema = new mongoose.Schema(
  {
    score: {
      type: Number,
      required: true,
      min: 0
    },
    feedback: {
      type: String,
      default: ''
    },
    gradedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    gradedAt: {
      type: Date,
      default: Date.now
    }
  },
  { _id: false }
);

const assignmentSubmissionSchema = new mongoose.Schema(
  {
    assignmentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Assignment',
      required: [true, 'Assignment ID is required'],
      index: true
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'User ID is required'],
      index: true
    },
    content: {
      type: String,
      default: ''
    },
    fileUrl: {
      type: String,
      default: ''
    },
    submittedAt: {
      type: Date,
      default: Date.now
    },
    grade: {
      type: gradeSchema,
      default: null
    }
  },
  {
    timestamps: true
  }
);

assignmentSubmissionSchema.index({ assignmentId: 1, userId: 1 }, { unique: true });

const AssignmentSubmission =
  mongoose.models.AssignmentSubmission ||
  mongoose.model('AssignmentSubmission', assignmentSubmissionSchema);

module.exports = AssignmentSubmission;
