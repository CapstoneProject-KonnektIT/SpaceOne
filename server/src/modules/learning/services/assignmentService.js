const Assignment = require('../models/Assignment');
const AssignmentSubmission = require('../models/AssignmentSubmission');
const Course = require('../models/Course');
const Enrollment = require('../models/Enrollment');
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
    const error = new Error('Not authorized: instructor privilege required');
    error.statusCode = 403;
    throw error;
  }

  return course;
};

/**
 * Create an assignment for a course
 */
const createAssignment = async (courseId, data, user) => {
  await checkInstructorPermission(courseId, user);

  const assignment = await Assignment.create({
    courseId,
    title: data.title,
    instructions: data.instructions,
    dueAt: new Date(data.dueAt),
    maxScore: data.maxScore || 100
  });

  return assignment;
};

/**
 * List assignments for a course
 */
const listAssignments = async (courseId) => {
  const assignments = await Assignment.find({ courseId }).sort({ dueAt: 1 });
  return assignments;
};

/**
 * Submit an assignment
 */
const submitAssignment = async (assignmentId, data, user) => {
  const assignment = await Assignment.findById(assignmentId);
  if (!assignment) {
    const error = new Error('Assignment not found');
    error.statusCode = 404;
    throw error;
  }

  // Check enrollment
  const enrollment = await Enrollment.findOne({
    courseId: assignment.courseId,
    userId: user._id,
    status: { $in: ['active', 'completed'] }
  });

  if (!enrollment) {
    const error = new Error('Must be enrolled in the course to submit an assignment');
    error.statusCode = 403;
    throw error;
  }

  const submission = await AssignmentSubmission.findOneAndUpdate(
    { assignmentId: assignment._id, userId: user._id },
    {
      content: data.content || '',
      fileUrl: data.fileUrl || '',
      submittedAt: new Date()
    },
    { new: true, upsert: true, setDefaultsOnInsert: true }
  );

  return submission;
};

/**
 * List all submissions for an assignment (instructor view)
 */
const listSubmissions = async (assignmentId, user) => {
  const assignment = await Assignment.findById(assignmentId);
  if (!assignment) {
    const error = new Error('Assignment not found');
    error.statusCode = 404;
    throw error;
  }

  await checkInstructorPermission(assignment.courseId, user);

  const submissions = await AssignmentSubmission.find({ assignmentId })
    .populate('userId', 'name email avatarUrl')
    .sort({ submittedAt: -1 });

  return submissions;
};

/**
 * Grade a student assignment submission
 */
const gradeSubmission = async (submissionId, { score, feedback }, user) => {
  const submission = await AssignmentSubmission.findById(submissionId);
  if (!submission) {
    const error = new Error('Submission not found');
    error.statusCode = 404;
    throw error;
  }

  const assignment = await Assignment.findById(submission.assignmentId);
  if (!assignment) {
    const error = new Error('Associated assignment not found');
    error.statusCode = 404;
    throw error;
  }

  await checkInstructorPermission(assignment.courseId, user);

  if (score > assignment.maxScore) {
    const error = new Error(`Score cannot exceed maximum allowed score of ${assignment.maxScore}`);
    error.statusCode = 400;
    throw error;
  }

  submission.grade = {
    score,
    feedback: feedback || '',
    gradedBy: user._id,
    gradedAt: new Date()
  };

  await submission.save();
  return submission;
};

module.exports = {
  createAssignment,
  listAssignments,
  submitAssignment,
  listSubmissions,
  gradeSubmission
};
