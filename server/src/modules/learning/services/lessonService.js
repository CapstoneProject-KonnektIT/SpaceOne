const Lesson = require('../models/Lesson');
const CourseModule = require('../models/CourseModule');
const Course = require('../models/Course');
const identityFacade = require('../../identity');

const checkInstructorPermission = async (courseId, user) => {
  const course = await Course.findById(courseId);
  if (!course) {
    const error = new Error('Course not found');
    error.statusCode = 404;
    throw error;
  }

  const isOwner = course.ownerId.toString() === user._id.toString();
  const isInstructor = course.instructors.some((inst) => inst.toString() === user._id.toString());
  const isPlatformAdmin = user.platformRole === 'PLATFORM_ADMIN';

  if (!isOwner && !isInstructor && !isPlatformAdmin) {
    const error = new Error('Not authorized to modify course lessons');
    error.statusCode = 403;
    throw error;
  }

  return course;
};

/**
 * Create a new lesson inside a module
 */
const createLesson = async (moduleId, data, user) => {
  const moduleDoc = await CourseModule.findById(moduleId);
  if (!moduleDoc) {
    const error = new Error('Course module not found');
    error.statusCode = 404;
    throw error;
  }

  const course = await checkInstructorPermission(moduleDoc.courseId, user);

  let order = data.order;
  if (!order) {
    const lastLesson = await Lesson.findOne({ moduleId }).sort({ order: -1 });
    order = lastLesson ? lastLesson.order + 1 : 1;
  }

  const lesson = await Lesson.create({
    courseId: course._id,
    moduleId,
    title: data.title,
    type: data.type || 'text',
    content: data.content || '',
    durationMins: data.durationMins || 0,
    order,
    resources: Array.isArray(data.resources) ? data.resources : []
  });

  return lesson;
};

/**
 * Get lesson details
 */
const getLessonById = async (lessonId, user = null) => {
  const lesson = await Lesson.findById(lessonId);
  if (!lesson) {
    const error = new Error('Lesson not found');
    error.statusCode = 404;
    throw error;
  }

  const course = await Course.findById(lesson.courseId);
  if (course && course.scope === 'institution' && course.institutionId) {
    if (!user) {
      const error = new Error('Authentication required');
      error.statusCode = 401;
      throw error;
    }
    const membership = await identityFacade.getActiveMembership(user._id, course.institutionId);
    if (!membership && user.platformRole !== 'PLATFORM_ADMIN') {
      const error = new Error('Access forbidden: you must belong to this institution');
      error.statusCode = 403;
      throw error;
    }
  }

  return lesson;
};

/**
 * Update lesson
 */
const updateLesson = async (lessonId, updates, user) => {
  const lesson = await Lesson.findById(lessonId);
  if (!lesson) {
    const error = new Error('Lesson not found');
    error.statusCode = 404;
    throw error;
  }

  await checkInstructorPermission(lesson.courseId, user);

  const allowedFields = ['title', 'type', 'content', 'durationMins', 'order', 'resources'];
  allowedFields.forEach((field) => {
    if (updates[field] !== undefined) {
      lesson[field] = updates[field];
    }
  });

  await lesson.save();
  return lesson;
};

module.exports = {
  createLesson,
  getLessonById,
  updateLesson
};
