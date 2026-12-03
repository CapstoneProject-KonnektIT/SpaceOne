const mongoose = require('mongoose');

const recommendedCourseItemSchema = new mongoose.Schema(
  {
    id: { type: String, required: true },
    sourceType: {
      type: String,
      enum: ['SPACEONE', 'EXTERNAL'],
      required: true
    },
    courseId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Course',
      default: null
    },
    title: { type: String, required: true, trim: true, maxlength: 220 },
    platform: { type: String, required: true, trim: true, maxlength: 120 },
    url: { type: String, required: true, trim: true, maxlength: 500 },
    level: { type: String, trim: true, maxlength: 40, default: '' },
    duration: { type: String, trim: true, maxlength: 60, default: '' },
    topic: { type: String, trim: true, maxlength: 120, default: '' },
    reason: { type: String, trim: true, maxlength: 400, default: '' }
  },
  { _id: false }
);

const aiCourseRecommendationSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
      index: true
    },
    goal: {
      type: String,
      trim: true,
      maxlength: 200,
      default: ''
    },
    overview: {
      type: String,
      trim: true,
      maxlength: 800,
      default: ''
    },
    recommendations: {
      type: [recommendedCourseItemSchema],
      default: []
    },
    generatedAt: {
      type: Date,
      default: Date.now
    }
  },
  { timestamps: true }
);

const AICourseRecommendation =
  mongoose.models.AICourseRecommendation ||
  mongoose.model('AICourseRecommendation', aiCourseRecommendationSchema);

module.exports = AICourseRecommendation;
