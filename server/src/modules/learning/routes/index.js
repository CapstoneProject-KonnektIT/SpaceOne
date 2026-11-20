const express = require('express');
const router = express.Router();

const courseRoutes = require('./courseRoutes');
const lessonRoutes = require('./lessonRoutes');
const assignmentRoutes = require('./assignmentRoutes');
const assignmentSubmissionRoutes = require('./assignmentSubmissionRoutes');
const questionBankRoutes = require('./questionBankRoutes');
const examRoutes = require('./examRoutes');
const attemptsRoutes = require('./attemptsRoutes');

router.use('/courses', courseRoutes);
router.use('/lessons', lessonRoutes);
router.use('/assignments', assignmentRoutes);
router.use('/assignment-submissions', assignmentSubmissionRoutes);
router.use('/question-banks', questionBankRoutes);
router.use('/exams', examRoutes);
router.use('/attempts', attemptsRoutes);

module.exports = {
  router,
  courseRoutes,
  lessonRoutes,
  assignmentRoutes,
  assignmentSubmissionRoutes,
  questionBankRoutes,
  examRoutes,
  attemptsRoutes
};
