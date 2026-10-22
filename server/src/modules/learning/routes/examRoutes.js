const express = require('express');
const router = express.Router();
const { authenticate, optionalAuthenticate } = require('../../../middleware/authMiddleware');
const examController = require('../controllers/examController');
const { validateCreateExam } = require('../validators/learningValidators');

router.post('/', authenticate, validateCreateExam, examController.createExam);
router.get('/', optionalAuthenticate, examController.listExams);
router.get('/:examId', optionalAuthenticate, examController.getExam);
router.post('/:examId/attempts', authenticate, examController.startAttempt);

// Attempt actions under exams prefix
router.put('/attempts/:attemptId/answers', authenticate, examController.saveDraftAnswers);
router.post('/attempts/:attemptId/submit', authenticate, examController.submitAttempt);
router.get('/attempts/:attemptId/result', authenticate, examController.getAttemptResult);

module.exports = router;
