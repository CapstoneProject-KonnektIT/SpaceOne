const mongoose = require('mongoose');

const attachmentSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      trim: true,
      maxlength: [160, 'Attachment title cannot exceed 160 characters'],
      default: ''
    },
    url: {
      type: String,
      required: true,
      trim: true,
      maxlength: [1000, 'Attachment URL cannot exceed 1000 characters']
    }
  },
  { _id: false }
);

const targetAudienceSchema = new mongoose.Schema(
  {
    mode: {
      type: String,
      enum: ['ALL_ENROLLED', 'BATCH', 'SPECIFIC_STUDENTS'],
      default: 'ALL_ENROLLED'
    },
    batchName: {
      type: String,
      trim: true,
      maxlength: [100, 'Batch/group name cannot exceed 100 characters'],
      default: ''
    },
    studentIds: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User'
      }
    ]
  },
  { _id: false }
);

const notificationStateSchema = new mongoose.Schema(
  {
    lastEvent: {
      type: String,
      default: ''
    },
    lastNotifiedAt: {
      type: Date,
      default: null
    },
    notifiedCount: {
      type: Number,
      default: 0
    },
    pendingRetry: {
      type: Boolean,
      default: false
    },
    lastError: {
      type: String,
      default: ''
    },
    pendingPayload: {
      type: mongoose.Schema.Types.Mixed,
      default: null
    }
  },
  { _id: false }
);

const assignmentSchema = new mongoose.Schema(
  {
    courseId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Course',
      required: [true, 'Course ID is required'],
      index: true
    },
    institutionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Institution',
      default: null,
      index: true
    },
    departmentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Department',
      default: null,
      index: true
    },
    scope: {
      type: String,
      enum: ['global', 'institution'],
      default: 'global'
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      index: true
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null
    },
    title: {
      type: String,
      required: [true, 'Assignment title is required'],
      trim: true,
      maxlength: [200, 'Title cannot exceed 200 characters']
    },
    description: {
      type: String,
      trim: true,
      maxlength: [2000, 'Description cannot exceed 2000 characters'],
      default: ''
    },
    instructions: {
      type: String,
      required: [true, 'Instructions are required']
    },
    dueAt: {
      type: Date,
      required: [true, 'Due date is required']
    },
    maxScore: {
      type: Number,
      required: true,
      default: 100,
      min: [1, 'Maximum score must be at least 1']
    },
    passingScore: {
      type: Number,
      default: null,
      min: [0, 'Passing score cannot be negative']
    },
    submissionType: {
      type: String,
      enum: ['text', 'file_url', 'text_or_file', 'code_link'],
      default: 'text_or_file'
    },
    attachments: {
      type: [attachmentSchema],
      default: []
    },
    status: {
      type: String,
      enum: ['draft', 'published', 'cancelled', 'archived'],
      default: 'published',
      index: true
    },
    publishedAt: {
      type: Date,
      default: null
    },
    cancelledAt: {
      type: Date,
      default: null
    },
    targetAudience: {
      type: targetAudienceSchema,
      default: () => ({ mode: 'ALL_ENROLLED', batchName: '', studentIds: [] })
    },
    contentVersion: {
      type: Number,
      default: 1
    },
    statusVersion: {
      type: Number,
      default: 1
    },
    notificationState: {
      type: notificationStateSchema,
      default: () => ({
        lastEvent: '',
        lastNotifiedAt: null,
        notifiedCount: 0,
        pendingRetry: false,
        lastError: '',
        pendingPayload: null
      })
    }
  },
  {
    timestamps: true
  }
);

assignmentSchema.index({ courseId: 1, status: 1, dueAt: 1 });
assignmentSchema.index({ institutionId: 1, status: 1, dueAt: 1 });

const Assignment = mongoose.models.Assignment || mongoose.model('Assignment', assignmentSchema);

module.exports = Assignment;
