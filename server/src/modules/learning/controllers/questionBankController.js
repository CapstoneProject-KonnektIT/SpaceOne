const questionBankService = require('../services/questionBankService');

const resolveInstHeaderId = (req) =>
  (req.institution && req.institution.id) || req.headers['x-institution-id'] || null;

const createQuestionBank = async (req, res, next) => {
  try {
    const bank = await questionBankService.createQuestionBank(
      req.body,
      req.user,
      resolveInstHeaderId(req)
    );
    res.status(201).json({
      success: true,
      data: bank
    });
  } catch (err) {
    next(err);
  }
};

const listQuestionBanks = async (req, res, next) => {
  try {
    const banks = await questionBankService.listQuestionBanks(
      req.user,
      resolveInstHeaderId(req)
    );
    res.status(200).json({
      success: true,
      data: banks
    });
  } catch (err) {
    next(err);
  }
};

const addQuestion = async (req, res, next) => {
  try {
    const question = await questionBankService.addQuestion(
      req.params.bankId,
      req.body,
      req.user
    );
    res.status(201).json({
      success: true,
      data: question
    });
  } catch (err) {
    next(err);
  }
};

const listQuestions = async (req, res, next) => {
  try {
    const questions = await questionBankService.listQuestions(req.params.bankId, req.user);
    res.status(200).json({
      success: true,
      data: questions
    });
  } catch (err) {
    next(err);
  }
};

module.exports = {
  createQuestionBank,
  listQuestionBanks,
  addQuestion,
  listQuestions
};
