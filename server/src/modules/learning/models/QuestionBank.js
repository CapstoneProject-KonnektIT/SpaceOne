const mongoose = require('mongoose');

const questionBankSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, 'Question bank title is required'],
      trim: true,
      maxlength: [200, 'Title cannot exceed 200 characters']
    },
    subject: {
      type: String,
      required: [true, 'Subject is required'],
      trim: true
    },
    description: {
      type: String,
      trim: true,
      default: ''
    },
    ownerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Owner ID is required'],
      index: true
    },
    institutionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Institution',
      default: null,
      index: true
    }
  },
  {
    timestamps: true
  }
);

questionBankSchema.index({ ownerId: 1, subject: 1 });

const QuestionBank = mongoose.models.QuestionBank || mongoose.model('QuestionBank', questionBankSchema);

module.exports = QuestionBank;
