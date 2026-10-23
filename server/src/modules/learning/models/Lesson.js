const mongoose = require('mongoose');

const resourceSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: true,
      trim: true
    },
    url: {
      type: String,
      required: true,
      trim: true
    },
    fileType: {
      type: String,
      default: 'document'
    }
  },
  { _id: true }
);

const lessonSchema = new mongoose.Schema(
  {
    courseId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Course',
      required: [true, 'Course ID is required'],
      index: true
    },
    moduleId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'CourseModule',
      required: [true, 'Module ID is required'],
      index: true
    },
    title: {
      type: String,
      required: [true, 'Lesson title is required'],
      trim: true,
      maxlength: [200, 'Lesson title cannot exceed 200 characters']
    },
    type: {
      type: String,
      enum: ['video', 'text', 'file', 'link'],
      default: 'text'
    },
    content: {
      type: String,
      default: ''
    },
    durationMins: {
      type: Number,
      default: 0
    },
    order: {
      type: Number,
      required: true,
      default: 1
    },
    resources: [resourceSchema]
  },
  {
    timestamps: true
  }
);

lessonSchema.index({ moduleId: 1, order: 1 });
lessonSchema.index({ courseId: 1, order: 1 });

const Lesson = mongoose.models.Lesson || mongoose.model('Lesson', lessonSchema);

module.exports = Lesson;
