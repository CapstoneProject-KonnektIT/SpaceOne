const express = require('express');
const router = express.Router();
const { authenticate, optionalAuthenticate } = require('../../../middleware/authMiddleware');
const courseController = require('../controllers/courseController');
const lessonController = require('../controllers/lessonController');
const enrollmentController = require('../controllers/enrollmentController');
const assignmentController = require('../controllers/assignmentController');
const {
  validateCreateCourse,
  validateCreateModule,
  validateCreateLesson,
  validateCreateReview,
  validateCreateAssignment
} = require('../validators/learningValidators');

// Course CRUD & discovery
router.post('/', authenticate, validateCreateCourse, courseController.createCourse);
router.get('/', optionalAuthenticate, courseController.listCourses);
router.get('/:courseId', optionalAuthenticate, courseController.getCourse);
router.patch('/:courseId', authenticate, courseController.updateCourse);

// Modules & Lessons nested
router.post('/:courseId/modules', authenticate, validateCreateModule, courseController.addModule);
router.post(
  '/:courseId/modules/:moduleId/lessons',
  authenticate,
  validateCreateLesson,
  lessonController.createLesson
);

// Course Enrollment & Learner Progress
router.post('/:courseId/enrollments', authenticate, enrollmentController.enrollUser);
router.get('/:courseId/progress/me', authenticate, enrollmentController.getCourseProgress);

// Course Reviews
router.post('/:courseId/reviews', authenticate, validateCreateReview, courseController.addReview);

// Course Assignments
router.post(
  '/:courseId/assignments',
  authenticate,
  validateCreateAssignment,
  assignmentController.createAssignment
);
router.get('/:courseId/assignments', authenticate, assignmentController.listAssignments);

module.exports = router;
