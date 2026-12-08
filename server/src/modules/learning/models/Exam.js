const mongoose = require('mongoose');

const sectionSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: true,
      trim: true
    },
    questionRefs: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Question'
      }
    ],
    marks: {
      type: Number,
      default: 0
    }
  },
  { _id: true }
);

const examSchema = new mongoose.Schema(
  {
    courseId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Course',
      default: null,
      index: true
    },
    title: {
      type: String,
      required: [true, 'Exam title is required'],
      trim: true,
      maxlength: [200, 'Title cannot exceed 200 characters']
    },
    description: {
      type: String,
      trim: true,
      default: ''
    },
    durationMinutes: {
      type: Number,
      required: [true, 'Duration in minutes is required'],
      min: [1, 'Minimum duration is 1 minute']
    },
    window: {
      opensAt: {
        type: Date,
        default: null
      },
      closesAt: {
        type: Date,
        default: null
      }
    },
    attemptsAllowed: {
      type: Number,
      default: 1,
      min: 1
    },
    passingPercentage: {
      type: Number,
      default: 50,
      min: 0,
      max: 100
    },
    sections: [sectionSchema],
    status: {
      type: String,
      enum: ['draft', 'published', 'archived'],
      default: 'draft'
    },
    scope: {
      type: String,
      enum: ['institution', 'global'],
      default: 'global'
    },
    institutionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Institution',
      default: null
    },
    departmentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Department',
      default: null,
      index: true
    },
    ownerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Owner ID is required'],
      index: true
    }
  },
  {
    timestamps: true
  }
);

examSchema.index({ status: 1, scope: 1, institutionId: 1 });

const Exam = mongoose.models.Exam || mongoose.model('Exam', examSchema);

module.exports = Exam;
