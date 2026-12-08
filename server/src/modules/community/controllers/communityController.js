const communityService = require('../services/communityService');

const getIp = (req) =>
  req.ip || req.headers['x-forwarded-for'] || req.connection?.remoteAddress || '';

const listPosts = async (req, res, next) => {
  try {
    const data = await communityService.listPosts({ actor: req.user, query: req.query });
    res.status(200).json({ success: true, data });
  } catch (err) {
    next(err);
  }
};

const getPostDetail = async (req, res, next) => {
  try {
    const data = await communityService.getPostDetail({
      postId: req.params.postId,
      actor: req.user
    });
    res.status(200).json({ success: true, data });
  } catch (err) {
    next(err);
  }
};

const createPost = async (req, res, next) => {
  try {
    const post = await communityService.createPost({
      actor: req.user,
      payload: req.body || {}
    });
    res.status(201).json({ success: true, data: { post } });
  } catch (err) {
    next(err);
  }
};

const updatePost = async (req, res, next) => {
  try {
    const post = await communityService.updatePost({
      postId: req.params.postId,
      actor: req.user,
      payload: req.body || {}
    });
    res.status(200).json({ success: true, data: { post } });
  } catch (err) {
    next(err);
  }
};

const deletePost = async (req, res, next) => {
  try {
    const data = await communityService.deletePost({
      postId: req.params.postId,
      actor: req.user,
      ipAddress: getIp(req)
    });
    res.status(200).json({ success: true, data });
  } catch (err) {
    next(err);
  }
};

const addComment = async (req, res, next) => {
  try {
    const comment = await communityService.addComment({
      postId: req.params.postId,
      actor: req.user,
      body: req.body?.body
    });
    res.status(201).json({ success: true, data: { comment } });
  } catch (err) {
    next(err);
  }
};

const toggleUpvote = async (req, res, next) => {
  try {
    const data = await communityService.togglePostUpvote({
      postId: req.params.postId,
      actor: req.user
    });
    res.status(200).json({ success: true, data });
  } catch (err) {
    next(err);
  }
};

const reportContent = async (req, res, next) => {
  try {
    const report = await communityService.reportContent({
      actor: req.user,
      payload: req.body || {}
    });
    res.status(201).json({ success: true, data: { report } });
  } catch (err) {
    next(err);
  }
};

const listReports = async (req, res, next) => {
  try {
    const data = await communityService.listReports({ actor: req.user, query: req.query });
    res.status(200).json({ success: true, data });
  } catch (err) {
    next(err);
  }
};

const resolveReport = async (req, res, next) => {
  try {
    const report = await communityService.resolveReport({
      reportId: req.params.reportId,
      actor: req.user,
      payload: req.body || {},
      ipAddress: getIp(req)
    });
    res.status(200).json({ success: true, data: { report } });
  } catch (err) {
    next(err);
  }
};

const moderatePost = async (req, res, next) => {
  try {
    const post = await communityService.moderatePost({
      postId: req.params.postId,
      actor: req.user,
      payload: req.body || {},
      ipAddress: getIp(req)
    });
    res.status(200).json({ success: true, data: { post } });
  } catch (err) {
    next(err);
  }
};

module.exports = {
  listPosts,
  getPostDetail,
  createPost,
  updatePost,
  deletePost,
  addComment,
  toggleUpvote,
  reportContent,
  listReports,
  resolveReport,
  moderatePost
};
