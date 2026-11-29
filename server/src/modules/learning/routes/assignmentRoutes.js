const express = require('express');
const router = express.Router();
const authenticate = require('../../../middleware/authMiddleware');
const { validateObjectId } = require('../../../middleware/validateObjectId');
const assignmentController = require('../controllers/assignmentController');
const {
  validateCreateAssignment,
  validateSubmitAssignment
} = require('../validators/learningValidators');

// Assignment creation form context (authorized institutions, courses, batches, eligible students)
router.get('/create-context', authenticate, assignmentController.getCreateContext);

// Student assigned work feed
router.get('/me', authenticate, assignmentController.listMyAssignments);

// Manager/Instructor assignments list
router.get('/manage', authenticate, assignmentController.listManagedAssignments);

// Create assignment (standalone entry point with courseId in body)
router.post('/', authenticate, validateCreateAssignment, assignmentController.createAssignmentStandalone);

// Assignment detail (enforces tenant, draft, and target-audience visibility)
router.get(
  '/:assignmentId',
  authenticate,
  validateObjectId('assignmentId'),
  assignmentController.getAssignment
);

// Update assignment (triggers deduplicated update/due-date/cancellation notifications)
router.patch(
  '/:assignmentId',
  authenticate,
  validateObjectId('assignmentId'),
  assignmentController.updateAssignment
);

// Publish draft assignment (idempotent notification trigger)
router.post(
  '/:assignmentId/publish',
  authenticate,
  validateObjectId('assignmentId'),
  assignmentController.publishAssignment
);

// Safely retry any failed notification delivery
router.post(
  '/:assignmentId/retry-notifications',
  authenticate,
  validateObjectId('assignmentId'),
  assignmentController.retryNotifications
);

// Safe delete / archive assignment
router.delete(
  '/:assignmentId',
  authenticate,
  validateObjectId('assignmentId'),
  assignmentController.deleteAssignment
);

// Submit assignment
router.post(
  '/:assignmentId/submissions',
  authenticate,
  validateObjectId('assignmentId'),
  validateSubmitAssignment,
  assignmentController.submitAssignment
);

// List submissions (authorized instructor/admin/moderator)
router.get(
  '/:assignmentId/submissions',
  authenticate,
  validateObjectId('assignmentId'),
  assignmentController.listSubmissions
);

module.exports = router;
