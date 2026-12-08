const mongoose = require('mongoose');

const CATEGORIES = Object.freeze(['QUESTION', 'DISCUSSION', 'CODE_REVIEW', 'RESOURCE', 'ANNOUNCEMENT']);
const SCOPES = Object.freeze(['GLOBAL', 'INSTITUTION']);
const POST_STATUSES = Object.freeze(['ACTIVE', 'LOCKED', 'HIDDEN', 'REMOVED']);

const communityPostSchema = new mongoose.Schema(
  {
    authorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 180
    },
    body: {
      type: String,
      required: true,
      trim: true,
      maxlength: 5000
    },
    category: {
      type: String,
      enum: CATEGORIES,
      default: 'DISCUSSION',
      index: true
    },
    tags: {
      type: [{ type: String, trim: true, maxlength: 40 }],
      default: []
    },
    scope: {
      type: String,
      enum: SCOPES,
      default: 'GLOBAL',
      index: true
    },
    institutionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Institution',
      default: null,
      index: true
    },
    status: {
      type: String,
      enum: POST_STATUSES,
      default: 'ACTIVE',
      index: true
    },
    pinned: {
      type: Boolean,
      default: false
    },
    upvotedBy: {
      type: [mongoose.Schema.Types.ObjectId],
      ref: 'User',
      default: []
    },
    upvoteCount: {
      type: Number,
      default: 0,
      min: 0
    },
    commentCount: {
      type: Number,
      default: 0,
      min: 0
    },
    reportCount: {
      type: Number,
      default: 0,
      min: 0
    },
    moderationReason: {
      type: String,
      trim: true,
      maxlength: 400,
      default: ''
    },
    moderatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null
    }
  },
  {
    timestamps: true
  }
);

communityPostSchema.index({ scope: 1, institutionId: 1, status: 1, createdAt: -1 });

const CommunityPost =
  mongoose.models.CommunityPost || mongoose.model('CommunityPost', communityPostSchema);

module.exports = CommunityPost;
module.exports.CATEGORIES = CATEGORIES;
module.exports.SCOPES = SCOPES;
module.exports.POST_STATUSES = POST_STATUSES;
