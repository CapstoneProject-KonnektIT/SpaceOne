const mongoose = require('mongoose');

const AI_FEATURES = [
  'CAREER_INSIGHTS',
  'CAREER_READINESS',
  'SKILL_ANALYSIS',
  'COURSE_RECOMMENDATIONS',
  'LEARNING_ROADMAP',
  'STUDY_ASSISTANT',
  'CODING_HINT',
  'CODING_EXPLAIN_ERROR',
  'CODING_REVIEW',
  'CODING_IMPROVE',
  'RECRUITER_SEARCH',
  'RECRUITER_MATCH',
  'RECRUITER_COMPARE',
  'TEACHER_ASSESSMENT_GEN',
  'TEACHER_PERFORMANCE',
  'TEACHER_ASSIGNMENT_FEEDBACK',
  'TEACHER_COURSE_ASSISTANT',
  'INSTITUTION_INSIGHTS',
  'INSTITUTION_REPORT',
  'COMMUNITY_HACKATHON',
  'COMMUNITY_MODERATION',
  'ADMIN_INSIGHTS'
];

const aiConversationSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true
    },
    tenantId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Institution',
      default: null,
      index: true
    },
    organizationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'RecruiterOrganization',
      default: null,
      index: true
    },
    feature: {
      type: String,
      enum: AI_FEATURES,
      required: true,
      index: true
    },
    title: {
      type: String,
      trim: true,
      maxlength: 160,
      default: 'SpaceOne AI Session'
    },
    contextRef: {
      entityType: { type: String, trim: true, maxlength: 60, default: '' },
      entityId: { type: String, trim: true, maxlength: 80, default: '' }
    },
    status: {
      type: String,
      enum: ['ACTIVE', 'ARCHIVED'],
      default: 'ACTIVE'
    },
    expiresAt: {
      type: Date,
      default: () => new Date(Date.now() + 90 * 24 * 60 * 60 * 1000)
    }
  },
  {
    timestamps: true
  }
);

aiConversationSchema.index({ userId: 1, feature: 1, updatedAt: -1 });
aiConversationSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

const AIConversation =
  mongoose.models.AIConversation || mongoose.model('AIConversation', aiConversationSchema);

module.exports = {
  AIConversation,
  AI_FEATURES
};
