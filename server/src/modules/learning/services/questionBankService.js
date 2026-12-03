const QuestionBank = require('../models/QuestionBank');
const Question = require('../models/Question');
const rbacService = require('../../rbac/rbacService');
const { INSTITUTION_ROLES } = require('../../rbac/roles');
const { isPlatformAdmin, assertCreatorPrivilege } = require('../utils/learningAuth');

/**
 * Create a new Question Bank
 */
const createQuestionBank = async (data, user, institutionHeaderId = null) => {
  const targetInstId = data.institutionId || institutionHeaderId || null;
  await assertCreatorPrivilege(
    user,
    targetInstId ? 'institution' : 'global',
    targetInstId,
    'question banks'
  );

  const bank = await QuestionBank.create({
    title: data.title,
    subject: data.subject,
    description: data.description || '',
    ownerId: user._id,
    institutionId: targetInstId
  });

  return bank;
};

/**
 * List Question Banks accessible to user
 */
const listQuestionBanks = async (user, institutionHeaderId = null) => {
  if (isPlatformAdmin(user)) {
    return QuestionBank.find().sort({ createdAt: -1 });
  }

  const filter = {
    $or: [{ ownerId: user._id }]
  };

  if (institutionHeaderId) {
    const membership = await rbacService.getActiveInstitutionMembership(
      user._id,
      institutionHeaderId
    );
    if (
      membership &&
      rbacService.satisfiesInstitutionRole(membership.role, [
        INSTITUTION_ROLES.INSTITUTION_TEACHER,
        INSTITUTION_ROLES.INSTITUTION_ADMIN
      ])
    ) {
      filter.$or.push({ institutionId: institutionHeaderId });
    }
  }

  return QuestionBank.find(filter).sort({ createdAt: -1 });
};

/**
 * Add question to a bank
 */
const addQuestion = async (bankId, data, user) => {
  const bank = await QuestionBank.findById(bankId);
  if (!bank) {
    const error = new Error('Question bank not found');
    error.statusCode = 404;
    throw error;
  }

  const isOwner = bank.ownerId.toString() === user._id.toString();

  if (!isOwner && !isPlatformAdmin(user)) {
    const error = new Error('Not authorized to add questions to this question bank');
    error.statusCode = 403;
    throw error;
  }

  const question = await Question.create({
    bankId: bank._id,
    type: data.type || 'MCQ',
    text: data.text,
    options: Array.isArray(data.options) ? data.options : [],
    correctAnswer: data.correctAnswer,
    marks: data.marks || 1,
    explanation: data.explanation || '',
    difficulty: data.difficulty || 'MEDIUM',
    tags: Array.isArray(data.tags) ? data.tags : []
  });

  return question;
};

/**
 * List questions in a question bank (instructor view)
 */
const listQuestions = async (bankId, user) => {
  const bank = await QuestionBank.findById(bankId);
  if (!bank) {
    const error = new Error('Question bank not found');
    error.statusCode = 404;
    throw error;
  }

  const isOwner = bank.ownerId.toString() === user._id.toString();

  if (!isOwner && !isPlatformAdmin(user)) {
    const error = new Error('Not authorized to view questions in this question bank');
    error.statusCode = 403;
    throw error;
  }

  // Include correctAnswer and explanation for authors
  const questions = await Question.find({ bankId })
    .select('+correctAnswer +explanation')
    .sort({ createdAt: 1 });

  return questions;
};

module.exports = {
  createQuestionBank,
  listQuestionBanks,
  addQuestion,
  listQuestions
};
