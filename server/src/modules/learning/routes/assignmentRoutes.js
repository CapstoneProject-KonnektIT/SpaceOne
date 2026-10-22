const express = require('express');
const router = express.Router();
const authenticate = require('../../../middleware/authMiddleware');
const assignmentController = require('../controllers/assignmentController');
const {
  validateSubmitAssignment,
  validateGradeSubmission
} = require('../validators/learningValidators');

// Submit assignment
router.post(
  '/:assignmentId/submissions',
  authenticate,
  validateSubmitAssignment,
  assignmentController.submitAssignment
);

// List submissions (instructor)
router.get('/:assignmentId/submissions', authenticate, assignmentController.listSubmissions);

module.exports = router;
