const mongoose = require('mongoose');

const courseModuleSchema = new mongoose.Schema(
  {
    courseId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Course',
      required: [true, 'Course ID is required'],
      index: true
    },
    title: {
      type: String,
      required: [true, 'Module title is required'],
      trim: true,
      maxlength: [200, 'Module title cannot exceed 200 characters']
    },
    description: {
      type: String,
      trim: true,
      default: ''
    },
    order: {
      type: Number,
      required: true,
      default: 1
    }
  },
  {
    timestamps: true
  }
);

courseModuleSchema.index({ courseId: 1, order: 1 });

const CourseModule = mongoose.models.CourseModule || mongoose.model('CourseModule', courseModuleSchema);

module.exports = CourseModule;
