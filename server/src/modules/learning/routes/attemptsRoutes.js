const express = require('express');
const router = express.Router();
const authenticate = require('../../../middleware/authMiddleware');
const { validateObjectId } = require('../../../middleware/validateObjectId');
const examController = require('../controllers/examController');

router.put('/:attemptId/answers', authenticate, validateObjectId('attemptId'), examController.saveDraftAnswers);
router.post('/:attemptId/submit', authenticate, validateObjectId('attemptId'), examController.submitAttempt);
router.get('/:attemptId/result', authenticate, validateObjectId('attemptId'), examController.getAttemptResult);

module.exports = router;
