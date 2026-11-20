const mongoose = require('mongoose');

const assignmentSchema = new mongoose.Schema(
  {
    courseId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Course',
      required: [true, 'Course ID is required'],
      index: true
    },
    title: {
      type: String,
      required: [true, 'Assignment title is required'],
      trim: true,
      maxlength: [200, 'Title cannot exceed 200 characters']
    },
    instructions: {
      type: String,
      required: [true, 'Instructions are required']
    },
    dueAt: {
      type: Date,
      required: [true, 'Due date is required']
    },
    maxScore: {
      type: Number,
      required: true,
      default: 100,
      min: 1
    }
  },
  {
    timestamps: true
  }
);

assignmentSchema.index({ courseId: 1, dueAt: 1 });

const Assignment = mongoose.models.Assignment || mongoose.model('Assignment', assignmentSchema);

module.exports = Assignment;
