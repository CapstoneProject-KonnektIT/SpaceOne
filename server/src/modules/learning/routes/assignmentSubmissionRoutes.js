const express = require('express');
const router = express.Router();
const authenticate = require('../../../middleware/authMiddleware');
const assignmentController = require('../controllers/assignmentController');
const { validateGradeSubmission } = require('../validators/learningValidators');

// Grade assignment submission (instructor)
router.patch('/:id/grade', authenticate, validateGradeSubmission, assignmentController.gradeSubmission);

module.exports = router;
