const lessonService = require('../services/lessonService');
const progressService = require('../services/progressService');

const createLesson = async (req, res, next) => {
  try {
    const lesson = await lessonService.createLesson(req.params.moduleId, req.body, req.user);
    res.status(201).json({
      success: true,
      data: lesson
    });
  } catch (err) {
    next(err);
  }
};

const getLesson = async (req, res, next) => {
  try {
    const lesson = await lessonService.getLessonById(req.params.lessonId, req.user);
    res.status(200).json({
      success: true,
      data: lesson
    });
  } catch (err) {
    next(err);
  }
};

const updateLesson = async (req, res, next) => {
  try {
    const lesson = await lessonService.updateLesson(req.params.lessonId, req.body, req.user);
    res.status(200).json({
      success: true,
      data: lesson
    });
  } catch (err) {
    next(err);
  }
};

const markLessonComplete = async (req, res, next) => {
  try {
    const progress = await progressService.markLessonComplete(req.params.lessonId, req.user._id);
    res.status(200).json({
      success: true,
      data: progress
    });
  } catch (err) {
    next(err);
  }
};

module.exports = {
  createLesson,
  getLesson,
  updateLesson,
  markLessonComplete
};
