const express = require('express');
const router = express.Router();
const authenticate = require('../../../middleware/authMiddleware');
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
  validateCreateQuestion,
  questionBankController.addQuestion
);
router.get('/:bankId/questions', authenticate, questionBankController.listQuestions);

module.exports = router;
