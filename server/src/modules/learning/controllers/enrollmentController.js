const enrollmentService = require('../services/enrollmentService');

const enrollUser = async (req, res, next) => {
  try {
    const result = await enrollmentService.enrollUser(req.params.courseId, req.user);
    res.status(result.alreadyEnrolled ? 200 : 201).json({
      success: true,
      message: result.alreadyEnrolled
        ? 'Already enrolled in course'
        : 'Successfully enrolled in course',
      data: result
    });
  } catch (err) {
    next(err);
  }
};

const getUserEnrollments = async (req, res, next) => {
  try {
    const enrollments = await enrollmentService.getUserEnrollments(req.user._id);
    res.status(200).json({
      success: true,
      data: enrollments
    });
  } catch (err) {
    next(err);
  }
};

const getCourseProgress = async (req, res, next) => {
  try {
    const result = await enrollmentService.getCourseProgress(req.params.courseId, req.user._id);
    res.status(200).json({
      success: true,
      data: result
    });
  } catch (err) {
    next(err);
  }
};

module.exports = {
  enrollUser,
  getUserEnrollments,
  getCourseProgress
};
