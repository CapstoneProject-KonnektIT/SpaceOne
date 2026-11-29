const courseService = require('../services/courseService');

const resolveInstHeaderId = (req) =>
  (req.institution && req.institution.id) || req.headers['x-institution-id'] || null;

const createCourse = async (req, res, next) => {
  try {
    const course = await courseService.createCourse(
      req.body,
      req.user,
      resolveInstHeaderId(req)
    );
    res.status(201).json({
      success: true,
      data: course
    });
  } catch (err) {
    next(err);
  }
};

const listCourses = async (req, res, next) => {
  try {
    const result = await courseService.listCourses(
      req.query,
      req.user,
      resolveInstHeaderId(req)
    );
    res.status(200).json({
      success: true,
      data: result.courses,
      meta: result.meta
    });
  } catch (err) {
    next(err);
  }
};

const getCourse = async (req, res, next) => {
  try {
    const course = await courseService.getCourseById(req.params.courseId, req.user);
    res.status(200).json({
      success: true,
      data: course
    });
  } catch (err) {
    next(err);
  }
};

const updateCourse = async (req, res, next) => {
  try {
    const course = await courseService.updateCourse(req.params.courseId, req.body, req.user);
    res.status(200).json({
      success: true,
      data: course
    });
  } catch (err) {
    next(err);
  }
};

const addModule = async (req, res, next) => {
  try {
    const moduleDoc = await courseService.addModule(req.params.courseId, req.body, req.user);
    res.status(201).json({
      success: true,
      data: moduleDoc
    });
  } catch (err) {
    next(err);
  }
};

const addReview = async (req, res, next) => {
  try {
    const review = await courseService.addReview(req.params.courseId, req.user._id, req.body);
    res.status(201).json({
      success: true,
      data: review
    });
  } catch (err) {
    next(err);
  }
};

module.exports = {
  createCourse,
  listCourses,
  getCourse,
  updateCourse,
  addModule,
  addReview
};
