const express = require('express');
const router = express.Router();
const { authenticate, optionalAuthenticate } = require('../../../middleware/authMiddleware');
const { validateObjectId } = require('../../../middleware/validateObjectId');
const lessonController = require('../controllers/lessonController');

router.get('/:lessonId', optionalAuthenticate, validateObjectId('lessonId'), lessonController.getLesson);
router.patch('/:lessonId', authenticate, validateObjectId('lessonId'), lessonController.updateLesson);

// Idempotent lesson completion
router.put('/:lessonId/completion', authenticate, validateObjectId('lessonId'), lessonController.markLessonComplete);

module.exports = router;
