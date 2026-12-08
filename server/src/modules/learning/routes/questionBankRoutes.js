const express = require('express');
const router = express.Router();
const authenticate = require('../../../middleware/authMiddleware');
const { validateObjectId } = require('../../../middleware/validateObjectId');
const questionBankController = require('../controllers/questionBankController');
const {
  validateCreateQuestionBank,
  validateCreateQuestion
} = require('../validators/learningValidators');

router.post('/', authenticate, validateCreateQuestionBank, questionBankController.createQuestionBank);
router.get('/', authenticate, questionBankController.listQuestionBanks);

// Questions inside bank
router.post(
  '/:bankId/questions',
  authenticate,
  validateObjectId('bankId'),
  validateCreateQuestion,
  questionBankController.addQuestion
);
router.get('/:bankId/questions', authenticate, validateObjectId('bankId'), questionBankController.listQuestions);

module.exports = router;
