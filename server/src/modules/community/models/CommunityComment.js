const mongoose = require('mongoose');

const COMMENT_STATUSES = Object.freeze(['ACTIVE', 'HIDDEN', 'REMOVED']);

const communityCommentSchema = new mongoose.Schema(
  {
    postId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'CommunityPost',
      required: true,
      index: true
    },
    authorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    body: {
      type: String,
      required: true,
      trim: true,
      maxlength: 2500
    },
    status: {
      type: String,
      enum: COMMENT_STATUSES,
      default: 'ACTIVE'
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
    }
  },
  {
    timestamps: true
  }
);

communityCommentSchema.index({ postId: 1, status: 1, createdAt: 1 });

const CommunityComment =
  mongoose.models.CommunityComment || mongoose.model('CommunityComment', communityCommentSchema);

module.exports = CommunityComment;
module.exports.COMMENT_STATUSES = COMMENT_STATUSES;
