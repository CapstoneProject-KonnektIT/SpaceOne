const express = require('express');
const router = express.Router();
const { authenticate, optionalAuthenticate } = require('../../../middleware/authMiddleware');
const lessonController = require('../controllers/lessonController');

router.get('/:lessonId', optionalAuthenticate, lessonController.getLesson);
router.patch('/:lessonId', authenticate, lessonController.updateLesson);

// Idempotent lesson completion
router.put('/:lessonId/completion', authenticate, lessonController.markLessonComplete);

module.exports = router;
