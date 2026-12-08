const express = require('express');
const router = express.Router();
const authenticate = require('../../../middleware/authMiddleware');
const { validateObjectId } = require('../../../middleware/validateObjectId');
const communityController = require('../controllers/communityController');

router.use(authenticate);

router.get('/posts', communityController.listPosts);
router.post('/posts', communityController.createPost);
router.get('/posts/:postId', validateObjectId('postId'), communityController.getPostDetail);
router.patch('/posts/:postId', validateObjectId('postId'), communityController.updatePost);
router.delete('/posts/:postId', validateObjectId('postId'), communityController.deletePost);
router.post('/posts/:postId/comments', validateObjectId('postId'), communityController.addComment);
router.post('/posts/:postId/upvote', validateObjectId('postId'), communityController.toggleUpvote);
router.patch('/posts/:postId/moderate', validateObjectId('postId'), communityController.moderatePost);

router.post('/reports', communityController.reportContent);
router.get('/reports', communityController.listReports);
router.patch('/reports/:reportId/resolve', validateObjectId('reportId'), communityController.resolveReport);

module.exports = router;
