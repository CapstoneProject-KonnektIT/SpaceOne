const express = require('express');
const router = express.Router();
const { authenticate, optionalAuthenticate } = require('../../../middleware/authMiddleware');
const { validateObjectId } = require('../../../middleware/validateObjectId');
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
router.get('/:courseId', optionalAuthenticate, validateObjectId('courseId'), courseController.getCourse);
router.patch('/:courseId', authenticate, validateObjectId('courseId'), courseController.updateCourse);

// Modules & Lessons nested
router.post('/:courseId/modules', authenticate, validateObjectId('courseId'), validateCreateModule, courseController.addModule);
router.post(
  '/:courseId/modules/:moduleId/lessons',
  authenticate,
  validateObjectId('courseId', 'moduleId'),
  validateCreateLesson,
  lessonController.createLesson
);

// Course Enrollment & Learner Progress
router.post('/:courseId/enrollments', authenticate, validateObjectId('courseId'), enrollmentController.enrollUser);
router.get('/:courseId/progress/me', authenticate, validateObjectId('courseId'), enrollmentController.getCourseProgress);

// Course Reviews
router.post('/:courseId/reviews', authenticate, validateObjectId('courseId'), validateCreateReview, courseController.addReview);

// Course Assignments
router.post(
  '/:courseId/assignments',
  authenticate,
  validateObjectId('courseId'),
  validateCreateAssignment,
  assignmentController.createAssignment
);
router.get('/:courseId/assignments', authenticate, validateObjectId('courseId'), assignmentController.listAssignments);

module.exports = router;
