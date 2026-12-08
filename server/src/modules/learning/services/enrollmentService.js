const Course = require('../models/Course');
const Enrollment = require('../models/Enrollment');
const LearningProgress = require('../models/LearningProgress');
const identityFacade = require('../../identity');
const notificationService = require('../../notifications/services/notificationService');
const { isPlatformAdminRole } = require('../../rbac/roles');
const { emitActivity } = require('../../../events');

/**
 * Enrol a user in a course
 */
const enrollUser = async (courseId, user) => {
  const course = await Course.findById(courseId);
  if (!course) {
    const error = new Error('Course not found');
    error.statusCode = 404;
    throw error;
  }

  if (course.status !== 'published') {
    const error = new Error('Cannot enroll in an unpublished course');
    error.statusCode = 400;
    throw error;
  }

  // Tenancy verification: if institution-scoped, user must be an active member
  if (course.scope === 'institution' && course.institutionId) {
    const membership = await identityFacade.getActiveMembership(user._id, course.institutionId);
    if (!membership && !isPlatformAdminRole(user.platformRole)) {
      const error = new Error('You must be an active member of this institution to enroll in this course');
      error.statusCode = 403;
      throw error;
    }
  }

  // Check existing enrollment
  let enrollment = await Enrollment.findOne({ courseId: course._id, userId: user._id });
  let progress = null;

  if (enrollment) {
    progress = await LearningProgress.findOne({ enrollmentId: enrollment._id });
    return { enrollment, progress, alreadyEnrolled: true };
  }

  // Create enrollment
  enrollment = await Enrollment.create({
    userId: user._id,
    courseId: course._id,
    institutionId: course.institutionId,
    status: 'active',
    enrolledAt: new Date()
  });

  // Initialize learning progress
  progress = await LearningProgress.create({
    enrollmentId: enrollment._id,
    userId: user._id,
    courseId: course._id,
    completedLessonIds: [],
    percent: 0,
    lastLessonId: null
  });

  // Emit event to shared event bus
  emitActivity('learning.course.enrolled', {
    userId: user._id.toString(),
    courseId: course._id.toString(),
    institutionId: course.institutionId ? course.institutionId.toString() : null,
    enrolledAt: enrollment.enrolledAt
  });

  try {
    await notificationService.createBulkNotifications({
      recipientIds: [user._id],
      institutionId: course.institutionId || null,
      type: 'ANNOUNCEMENT',
      title: `Enrolled in ${course.title}`,
      message: `You are now enrolled in "${course.title}". Start learning whenever you're ready.`,
      resourceType: 'course',
      resourceId: course._id,
      actionUrl: `/courses/${course._id}`,
      dedupeKey: `course:enrolled:${course._id.toString()}:${user._id.toString()}`
    });
  } catch {
    // Non-blocking enrollment notification
  }

  return { enrollment, progress, alreadyEnrolled: false };
};

/**
 * Get all enrollments for a user
 */
const getUserEnrollments = async (userId) => {
  const enrollments = await Enrollment.find({ userId })
    .populate({
      path: 'courseId',
      select: 'title slug category level thumbnail averageRating'
    })
    .sort({ enrolledAt: -1 });

  return enrollments;
};

/**
 * Get learner's current progress in a course
 */
const getCourseProgress = async (courseId, userId) => {
  const enrollment = await Enrollment.findOne({ courseId, userId });
  if (!enrollment) {
    const error = new Error('You are not enrolled in this course');
    error.statusCode = 404;
    throw error;
  }

  const progress = await LearningProgress.findOne({ enrollmentId: enrollment._id })
    .populate('completedLessonIds', 'title type order')
    .populate('lastLessonId', 'title type order');

  return {
    enrollment,
    progress
  };
};

module.exports = {
  enrollUser,
  getUserEnrollments,
  getCourseProgress
};
