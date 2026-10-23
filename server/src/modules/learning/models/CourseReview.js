const mongoose = require('mongoose');

const courseReviewSchema = new mongoose.Schema(
  {
    courseId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Course',
      required: [true, 'Course ID is required'],
      index: true
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'User ID is required'],
      index: true
    },
    rating: {
      type: Number,
      required: [true, 'Rating is required'],
      min: [1, 'Minimum rating is 1'],
      max: [5, 'Maximum rating is 5']
    },
    comment: {
      type: String,
      trim: true,
      maxlength: [1000, 'Review cannot exceed 1000 characters'],
      default: ''
    }
  },
  {
    timestamps: true
  }
);

courseReviewSchema.index({ courseId: 1, userId: 1 }, { unique: true });

const CourseReview = mongoose.models.CourseReview || mongoose.model('CourseReview', courseReviewSchema);

module.exports = CourseReview;
