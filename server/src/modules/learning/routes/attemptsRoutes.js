const express = require('express');
const router = express.Router();
const authenticate = require('../../../middleware/authMiddleware');
const examController = require('../controllers/examController');

router.put('/:attemptId/answers', authenticate, examController.saveDraftAnswers);
router.post('/:attemptId/submit', authenticate, examController.submitAttempt);
router.get('/:attemptId/result', authenticate, examController.getAttemptResult);

module.exports = router;
