const express = require('express');
const router = express.Router();
const { authenticate, optionalAuthenticate } = require('../../../middleware/authMiddleware');
const { validateObjectId } = require('../../../middleware/validateObjectId');
const examController = require('../controllers/examController');
const { validateCreateExam } = require('../validators/learningValidators');

router.post('/', authenticate, validateCreateExam, examController.createExam);
router.get('/', optionalAuthenticate, examController.listExams);
router.get('/:examId', optionalAuthenticate, validateObjectId('examId'), examController.getExam);
router.patch('/:examId', authenticate, validateObjectId('examId'), examController.updateExam);
router.post('/:examId/publish', authenticate, validateObjectId('examId'), examController.publishExam);
router.post('/:examId/attempts', authenticate, validateObjectId('examId'), examController.startAttempt);

// Attempt actions under exams prefix
router.put('/attempts/:attemptId/answers', authenticate, validateObjectId('attemptId'), examController.saveDraftAnswers);
router.post('/attempts/:attemptId/submit', authenticate, validateObjectId('attemptId'), examController.submitAttempt);
router.get('/attempts/:attemptId/result', authenticate, validateObjectId('attemptId'), examController.getAttemptResult);

module.exports = router;
