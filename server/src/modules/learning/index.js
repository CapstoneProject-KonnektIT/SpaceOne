const Course = require('./models/Course');
const Enrollment = require('./models/Enrollment');
const ExamEvaluation = require('./models/ExamEvaluation');
const { router } = require('./routes');

/**
 * Public Facade API for Module 2 (Learning & Assessment)
 * Other modules (Modules 3-6) consume these methods to avoid tight coupling.
 */

// Retrieve a safe summary of a course
const getCourseSummary = async (courseId) => {
  const course = await Course.findById(courseId);
  if (!course) return null;
  return {
    id: course._id.toString(),
    title: course.title,
    slug: course.slug,
    category: course.category,
    level: course.level,
    scope: course.scope,
    averageRating: course.averageRating,
    ratingsCount: course.ratingsCount,
    status: course.status
  };
};

// Check if a user has completed a specific course
const hasCompletedCourse = async (userId, courseId) => {
  const enrollment = await Enrollment.findOne({
    userId,
    courseId,
    status: 'completed'
  });
  return !!enrollment;
};

// Retrieve a user's active/completed course enrollments summary
const getUserEnrollments = async (userId) => {
  const enrollments = await Enrollment.find({ userId })
    .populate('courseId', 'title slug level category')
    .sort({ enrolledAt: -1 });

  return enrollments.map((e) => ({
    enrollmentId: e._id.toString(),
    courseId: e.courseId ? e.courseId._id.toString() : null,
    title: e.courseId ? e.courseId.title : 'Unknown Course',
    status: e.status,
    enrolledAt: e.enrolledAt,
    completedAt: e.completedAt
  }));
};

// Retrieve learner's exam statistics (consumed by Module 6 for XP / Badges / Certificates)
const getLearnerExamStats = async (userId) => {
  const evaluations = await ExamEvaluation.find({ userId });
  const totalExams = evaluations.length;
  const passedExams = evaluations.filter((ev) => ev.passed).length;
  const totalScorePercent =
    totalExams > 0
      ? evaluations.reduce((sum, ev) => sum + (ev.percentage || 0), 0) / totalExams
      : 0;

  return {
    totalExams,
    passedExams,
    passRate: totalExams > 0 ? Number(((passedExams / totalExams) * 100).toFixed(1)) : 0,
    averagePercentage: Number(totalScorePercent.toFixed(1))
  };
};

module.exports = {
  // Module Router
  router,

  // Public Facade
  getCourseSummary,
  hasCompletedCourse,
  getUserEnrollments,
  getLearnerExamStats
};
