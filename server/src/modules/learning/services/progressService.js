const Lesson = require('../models/Lesson');
const Enrollment = require('../models/Enrollment');
const LearningProgress = require('../models/LearningProgress');
const { emitActivity } = require('../../../events');

/**
 * Mark a lesson as completed (idempotent)
 */
const markLessonComplete = async (lessonId, userId) => {
  const lesson = await Lesson.findById(lessonId);
  if (!lesson) {
    const error = new Error('Lesson not found');
    error.statusCode = 404;
    throw error;
  }

  const enrollment = await Enrollment.findOne({
    courseId: lesson.courseId,
    userId,
    status: { $in: ['active', 'completed'] }
  });

  if (!enrollment) {
    const error = new Error('User is not enrolled in the course associated with this lesson');
    error.statusCode = 403;
    throw error;
  }

  let progress = await LearningProgress.findOne({ enrollmentId: enrollment._id });
  if (!progress) {
    progress = await LearningProgress.create({
      enrollmentId: enrollment._id,
      userId,
      courseId: lesson.courseId,
      completedLessonIds: [],
      percent: 0
    });
  }

  // Idempotent completion check
  const alreadyCompleted = progress.completedLessonIds.some(
    (id) => id.toString() === lesson._id.toString()
  );

  if (!alreadyCompleted) {
    progress.completedLessonIds.push(lesson._id);
  }

  progress.lastLessonId = lesson._id;

  // Recalculate percent
  const totalLessons = await Lesson.countDocuments({ courseId: lesson.courseId });
  const completedCount = progress.completedLessonIds.length;
  progress.percent = totalLessons > 0 ? Math.min(100, Math.round((completedCount / totalLessons) * 100)) : 100;

  // Check if course completed
  let courseJustCompleted = false;
  if (progress.percent === 100 && !progress.completedAt) {
    const now = new Date();
    progress.completedAt = now;
    enrollment.status = 'completed';
    enrollment.completedAt = now;
    await enrollment.save();
    courseJustCompleted = true;
  }

  await progress.save();

  // Emit completion event if 100% finished
  if (courseJustCompleted) {
    emitActivity('learning.course.completed', {
      userId: userId.toString(),
      courseId: lesson.courseId.toString(),
      completedAt: progress.completedAt
    });
  }

  return progress;
};

module.exports = {
  markLessonComplete
};
