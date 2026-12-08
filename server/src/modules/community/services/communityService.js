const mongoose = require('mongoose');
const CommunityPost = require('../models/CommunityPost');
const CommunityComment = require('../models/CommunityComment');
const CommunityReport = require('../models/CommunityReport');
const Institution = require('../../identity/models/Institution');
const InstitutionMembership = require('../../identity/models/InstitutionMembership');
const auditService = require('../../rbac/auditService');
const { isPlatformAdminRole, INSTITUTION_ROLES } = require('../../rbac/roles');

const MODERATOR_INSTITUTION_ROLES = [
  INSTITUTION_ROLES.INSTITUTION_ADMIN,
  INSTITUTION_ROLES.INSTITUTION_MODERATOR
];

const createHttpError = (message, statusCode) => {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
};

const getActorMemberships = async (actor) => {
  if (!actor || !actor._id) return [];
  const memberships = await InstitutionMembership.find({
    userId: actor._id,
    status: 'ACTIVE'
  })
    .select('institutionId role')
    .lean();
  if (memberships.length === 0) return [];
  const activeInsts = await Institution.find({
    _id: { $in: memberships.map((m) => m.institutionId).filter(Boolean) },
    status: 'ACTIVE'
  })
    .select('_id')
    .lean();
  const activeSet = new Set(activeInsts.map((i) => String(i._id)));
  return memberships.filter((m) => m.institutionId && activeSet.has(String(m.institutionId)));
};

const assertInstitutionReadWriteAccess = async (actor, institutionId) => {
  if (isPlatformAdminRole(actor?.platformRole)) return;
  if (!institutionId || !mongoose.isValidObjectId(institutionId)) {
    throw createHttpError('Valid institutionId is required for institution-scoped posts', 400);
  }
  const [institution, membership] = await Promise.all([
    Institution.findById(institutionId).select('status').lean(),
    InstitutionMembership.findOne({
      userId: actor._id,
      institutionId,
      status: 'ACTIVE'
    })
      .select('_id')
      .lean()
  ]);
  if (!institution || institution.status !== 'ACTIVE' || !membership) {
    throw createHttpError('Forbidden: you must be an active member of an active institution', 403);
  }
};

const assertCommunityModerator = async (actor, institutionId = null) => {
  if (isPlatformAdminRole(actor?.platformRole)) {
    return { isPlatAdmin: true, modInstIds: [] };
  }
  const actorMemberships = await getActorMemberships(actor);
  const modInstIds = actorMemberships
    .filter((m) => MODERATOR_INSTITUTION_ROLES.includes(m.role))
    .map((m) => String(m.institutionId));
  if (institutionId) {
    if (!modInstIds.includes(String(institutionId))) {
      throw createHttpError('Forbidden: moderation restricted to authorized institution moderators or platform admins', 403);
    }
  } else if (modInstIds.length === 0) {
    throw createHttpError('Forbidden: community moderation privileges required', 403);
  }

  return { isPlatAdmin: false, modInstIds };
};

const formatPostDto = (post, actorId) => {
  const idStr = actorId ? String(actorId) : '';
  const upvoted = Array.isArray(post.upvotedBy)
    ? post.upvotedBy.some((u) => String(u) === idStr)
    : false;
  const { upvotedBy: _omit, ...rest } = post;
  return {
    ...rest,
    hasUpvoted: upvoted
  };
};

const listPosts = async ({ actor, query = {} }) => {
  const page = Math.max(parseInt(query.page, 10) || 1, 1);
  const limit = Math.min(Math.max(parseInt(query.limit, 10) || 20, 1), 50);
  const skip = (page - 1) * limit;

  const isPlatAdmin = isPlatformAdminRole(actor?.platformRole);
  const memberships = await getActorMemberships(actor);
  const activeInstIds = memberships.map((m) => m.institutionId);
  const modInstIds = memberships
    .filter((m) => MODERATOR_INSTITUTION_ROLES.includes(m.role))
    .map((m) => String(m.institutionId));

  const includeHidden = query.includeHidden === 'true' && (isPlatAdmin || modInstIds.length > 0);
  const filter = {
    status: includeHidden ? { $ne: 'REMOVED' } : { $in: ['ACTIVE', 'LOCKED'] }
  };

  if (query.scope === 'INSTITUTION') {
    filter.scope = 'INSTITUTION';
    if (query.institutionId) {
      await assertInstitutionReadWriteAccess(actor, query.institutionId);
      filter.institutionId = query.institutionId;
    } else if (!isPlatAdmin) {
      filter.institutionId = { $in: activeInstIds };
    }
  } else if (query.scope === 'GLOBAL') {
    filter.scope = 'GLOBAL';
  } else if (!isPlatAdmin) {
    filter.$or = [
      { scope: 'GLOBAL' },
      { scope: 'INSTITUTION', institutionId: { $in: activeInstIds } }
    ];
  }

  if (query.category && CommunityPost.CATEGORIES.includes(query.category)) {
    filter.category = query.category;
  }

  if (query.q && String(query.q).trim()) {
    const escaped = String(query.q).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(escaped, 'i');
    filter.$and = [...(filter.$and || []), { $or: [{ title: regex }, { body: regex }, { tags: regex }] }];
  }

  const [rows, total] = await Promise.all([
    CommunityPost.find(filter)
      .populate('authorId', 'name avatarUrl platformRole')
      .populate('institutionId', 'name code')
      .sort({ pinned: -1, createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    CommunityPost.countDocuments(filter)
  ]);

  return {
    posts: rows.map((p) => formatPostDto(p, actor?._id)),
    meta: { page, limit, total, pages: Math.ceil(total / limit) || 1 }
  };
};

const getPostDetail = async ({ postId, actor }) => {
  const post = await CommunityPost.findById(postId)
    .populate('authorId', 'name avatarUrl platformRole')
    .populate('institutionId', 'name code')
    .lean();

  if (!post || post.status === 'REMOVED') {
    throw createHttpError('Community post not found', 404);
  }

  if (post.scope === 'INSTITUTION') {
    await assertInstitutionReadWriteAccess(actor, post.institutionId?._id || post.institutionId);
  }

  const isPlatAdmin = isPlatformAdminRole(actor?.platformRole);
  if (post.status === 'HIDDEN' && !isPlatAdmin) {
    const memberships = await getActorMemberships(actor);
    const isInstMod =
      post.institutionId &&
      memberships.some(
        (m) =>
          String(m.institutionId) === String(post.institutionId._id || post.institutionId) &&
          MODERATOR_INSTITUTION_ROLES.includes(m.role)
      );
    if (!isInstMod && String(post.authorId?._id || post.authorId) !== String(actor._id)) {
      throw createHttpError('This post has been hidden by moderation', 404);
    }
  }

  const comments = await CommunityComment.find({ postId: post._id, status: 'ACTIVE' })
    .populate('authorId', 'name avatarUrl platformRole')
    .sort({ createdAt: 1 })
    .lean();

  return {
    post: formatPostDto(post, actor?._id),
    comments
  };
};

const createPost = async ({ actor, payload = {} }) => {
  const title = String(payload.title || '').trim();
  const body = String(payload.body || '').trim();
  const scope = payload.scope === 'INSTITUTION' ? 'INSTITUTION' : 'GLOBAL';
  const category = CommunityPost.CATEGORIES.includes(payload.category)
    ? payload.category
    : 'DISCUSSION';
  const tags = Array.isArray(payload.tags)
    ? payload.tags.map((t) => String(t || '').trim().slice(0, 40)).filter(Boolean).slice(0, 8)
    : [];

  if (title.length < 3) {
    throw createHttpError('Post title must be at least 3 characters', 400);
  }
  if (body.length < 3) {
    throw createHttpError('Post body must be at least 3 characters', 400);
  }

  let institutionId = null;
  if (scope === 'INSTITUTION') {
    institutionId = payload.institutionId;
    await assertInstitutionReadWriteAccess(actor, institutionId);
    const instExists = await Institution.exists({ _id: institutionId });
    if (!instExists) {
      throw createHttpError('Institution not found', 404);
    }
  }

  const post = await CommunityPost.create({
    authorId: actor._id,
    title: title.slice(0, 180),
    body: body.slice(0, 5000),
    category,
    tags,
    scope,
    institutionId
  });

  const populated = await CommunityPost.findById(post._id)
    .populate('authorId', 'name avatarUrl platformRole')
    .populate('institutionId', 'name code')
    .lean();

  return formatPostDto(populated, actor._id);
};

const updatePost = async ({ postId, actor, payload = {} }) => {
  const post = await CommunityPost.findById(postId);
  if (!post || post.status === 'REMOVED') {
    throw createHttpError('Community post not found', 404);
  }

  const isAuthor = String(post.authorId) === String(actor._id);
  if (!isAuthor) {
    await assertCommunityModerator(actor, post.institutionId);
  }

  if (typeof payload.title === 'string' && payload.title.trim().length >= 3) {
    post.title = payload.title.trim().slice(0, 180);
  }
  if (typeof payload.body === 'string' && payload.body.trim().length >= 3) {
    post.body = payload.body.trim().slice(0, 5000);
  }
  if (CommunityPost.CATEGORIES.includes(payload.category)) {
    post.category = payload.category;
  }
  if (Array.isArray(payload.tags)) {
    post.tags = payload.tags
      .map((t) => String(t || '').trim().slice(0, 40))
      .filter(Boolean)
      .slice(0, 8);
  }

  await post.save();
  return formatPostDto(post.toObject(), actor._id);
};

const deletePost = async ({ postId, actor, ipAddress = '' }) => {
  const post = await CommunityPost.findById(postId);
  if (!post || post.status === 'REMOVED') {
    throw createHttpError('Community post not found', 404);
  }

  const isAuthor = String(post.authorId) === String(actor._id);
  if (!isAuthor) {
    await assertCommunityModerator(actor, post.institutionId);
  }

  post.status = 'REMOVED';
  post.moderatedBy = actor._id;
  await post.save();

  if (!isAuthor) {
    await auditService.recordAuditEvent({
      actorId: actor._id,
      targetEntityType: 'CommunityPost',
      targetEntityId: post._id.toString(),
      action: 'community.post.removed',
      ipAddress,
      status: 'SUCCESS'
    });
  }

  return { removed: true, postId: post._id.toString() };
};

const addComment = async ({ postId, actor, body = '' }) => {
  const post = await CommunityPost.findById(postId);
  if (!post || post.status === 'REMOVED' || post.status === 'HIDDEN') {
    throw createHttpError('Community post not found', 404);
  }
  if (post.status === 'LOCKED') {
    throw createHttpError('This thread is locked; new comments are disabled', 400);
  }

  if (post.scope === 'INSTITUTION') {
    await assertInstitutionReadWriteAccess(actor, post.institutionId);
  }

  const cleanBody = String(body || '').trim();
  if (cleanBody.length < 1) {
    throw createHttpError('Comment cannot be empty', 400);
  }

  const comment = await CommunityComment.create({
    postId: post._id,
    authorId: actor._id,
    body: cleanBody.slice(0, 2500)
  });

  await CommunityPost.findByIdAndUpdate(post._id, { $inc: { commentCount: 1 } });

  return CommunityComment.findById(comment._id)
    .populate('authorId', 'name avatarUrl platformRole')
    .lean();
};

const togglePostUpvote = async ({ postId, actor }) => {
  const post = await CommunityPost.findById(postId);
  if (!post || post.status === 'REMOVED' || post.status === 'HIDDEN') {
    throw createHttpError('Community post not found', 404);
  }
  if (post.scope === 'INSTITUTION') {
    await assertInstitutionReadWriteAccess(actor, post.institutionId);
  }

  const actorIdStr = String(actor._id);
  const existsIdx = post.upvotedBy.findIndex((id) => String(id) === actorIdStr);
  let hasUpvoted;
  if (existsIdx >= 0) {
    post.upvotedBy.splice(existsIdx, 1);
    hasUpvoted = false;
  } else {
    post.upvotedBy.push(actor._id);
    hasUpvoted = true;
  }
  post.upvoteCount = post.upvotedBy.length;
  await post.save();

  return { upvoteCount: post.upvoteCount, hasUpvoted };
};

const reportContent = async ({ actor, payload = {} }) => {
  const targetType = payload.targetType === 'COMMENT' ? 'COMMENT' : 'POST';
  const targetId = payload.targetId;
  if (!targetId || !mongoose.isValidObjectId(targetId)) {
    throw createHttpError('Valid targetId is required', 400);
  }

  let post;
  if (targetType === 'POST') {
    post = await CommunityPost.findById(targetId);
  } else {
    const comment = await CommunityComment.findById(targetId);
    if (!comment || comment.status === 'REMOVED') {
      throw createHttpError('Comment not found', 404);
    }
    post = await CommunityPost.findById(comment.postId);
  }

  if (!post || post.status === 'REMOVED') {
    throw createHttpError('Target post not found', 404);
  }

  if (post.scope === 'INSTITUTION') {
    await assertInstitutionReadWriteAccess(actor, post.institutionId);
  }

  const reason = CommunityReport.REPORT_REASONS.includes(payload.reason)
    ? payload.reason
    : 'OTHER';

  try {
    const report = await CommunityReport.create({
      targetType,
      targetId,
      postId: post._id,
      institutionId: post.institutionId || null,
      reporterId: actor._id,
      reason,
      details: String(payload.details || '').trim().slice(0, 600)
    });

    await CommunityPost.findByIdAndUpdate(post._id, { $inc: { reportCount: 1 } });
    return report.toObject();
  } catch (err) {
    if (err && err.code === 11000) {
      throw createHttpError('You have already reported this item', 409);
    }
    throw err;
  }
};

const listReports = async ({ actor, query = {} }) => {
  const { isPlatAdmin, modInstIds } = await assertCommunityModerator(actor);

  const filter = {};
  if (query.status && CommunityReport.REPORT_STATUSES.includes(query.status)) {
    filter.status = query.status;
  }
  if (!isPlatAdmin) {
    filter.institutionId = { $in: modInstIds };
  }

  const reports = await CommunityReport.find(filter)
    .populate('reporterId', 'name email')
    .populate('postId', 'title status scope institutionId')
    .populate('reviewedBy', 'name email')
    .sort({ createdAt: -1 })
    .limit(50)
    .lean();

  return { reports };
};

const resolveReport = async ({ reportId, actor, payload = {}, ipAddress = '' }) => {
  const report = await CommunityReport.findById(reportId);
  if (!report) {
    throw createHttpError('Community report not found', 404);
  }

  await assertCommunityModerator(actor, report.institutionId);

  const nextStatus = payload.status === 'DISMISSED' ? 'DISMISSED' : 'RESOLVED';
  report.status = nextStatus;
  report.resolutionNote = String(payload.resolutionNote || '').trim().slice(0, 500);
  report.reviewedBy = actor._id;
  report.reviewedAt = new Date();
  await report.save();

  if (payload.hideContent && nextStatus === 'RESOLVED') {
    if (report.targetType === 'POST') {
      await CommunityPost.findByIdAndUpdate(report.targetId, {
        $set: {
          status: 'HIDDEN',
          moderationReason: report.resolutionNote || 'Hidden following moderation review',
          moderatedBy: actor._id
        }
      });
    } else {
      await CommunityComment.findByIdAndUpdate(report.targetId, {
        $set: { status: 'HIDDEN' }
      });
    }
  }

  await auditService.recordAuditEvent({
    actorId: actor._id,
    targetEntityType: 'CommunityReport',
    targetEntityId: report._id.toString(),
    action: 'community.report.resolved',
    ipAddress,
    status: 'SUCCESS',
    metadata: {
      nextStatus,
      hideContent: Boolean(payload.hideContent),
      targetType: report.targetType,
      targetId: report.targetId.toString()
    }
  });

  return report.toObject();
};

const moderatePost = async ({ postId, actor, payload = {}, ipAddress = '' }) => {
  const post = await CommunityPost.findById(postId);
  if (!post) {
    throw createHttpError('Community post not found', 404);
  }

  await assertCommunityModerator(actor, post.institutionId);

  if (payload.status !== undefined) {
    if (!CommunityPost.POST_STATUSES.includes(payload.status)) {
      throw createHttpError('Invalid post status', 400);
    }
    post.status = payload.status;
  }
  if (payload.pinned !== undefined) {
    post.pinned = Boolean(payload.pinned);
  }
  if (typeof payload.moderationReason === 'string') {
    post.moderationReason = payload.moderationReason.trim().slice(0, 400);
  }
  post.moderatedBy = actor._id;
  await post.save();

  await auditService.recordAuditEvent({
    actorId: actor._id,
    targetEntityType: 'CommunityPost',
    targetEntityId: post._id.toString(),
    action: 'community.post.moderated',
    ipAddress,
    status: 'SUCCESS',
    metadata: {
      status: post.status,
      pinned: post.pinned,
      reason: post.moderationReason
    }
  });

  return formatPostDto(post.toObject(), actor._id);
};

module.exports = {
  listPosts,
  getPostDetail,
  createPost,
  updatePost,
  deletePost,
  addComment,
  togglePostUpvote,
  reportContent,
  listReports,
  resolveReport,
  moderatePost
};
