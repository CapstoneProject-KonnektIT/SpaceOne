const mongoose = require('mongoose');
const { NOTIFICATION_TYPES } = require('./Notification');

const TARGET_SCOPES = Object.freeze([
  'PLATFORM',
  'INSTITUTION',
  'DEPARTMENT',
  'COURSE',
  'BATCH',
  'SELECTED_USERS',
  'USER'
]);

const DISPATCH_PRIORITIES = Object.freeze(['NORMAL', 'HIGH', 'URGENT']);
const DISPATCH_STATUSES = Object.freeze(['PENDING', 'COMPLETED', 'PARTIAL', 'FAILED']);

const notificationDispatchSchema = new mongoose.Schema(
  {
    senderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true
    },
    institutionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Institution',
      default: null,
      index: true
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 200
    },
    message: {
      type: String,
      required: true,
      trim: true,
      maxlength: 1000
    },
    type: {
      type: String,
      enum: NOTIFICATION_TYPES,
      default: 'ANNOUNCEMENT'
    },
    priority: {
      type: String,
      enum: DISPATCH_PRIORITIES,
      default: 'NORMAL'
    },
    actionUrl: {
      type: String,
      trim: true,
      maxlength: 500,
      default: ''
    },
    targetScope: {
      type: String,
      enum: TARGET_SCOPES,
      required: true,
      index: true
    },
    targetFilters: {
      institutionId: { type: mongoose.Schema.Types.ObjectId, ref: 'Institution', default: null },
      departmentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Department', default: null },
      courseId: { type: mongoose.Schema.Types.ObjectId, ref: 'Course', default: null },
      batch: { type: String, trim: true, maxlength: 80, default: '' },
      roleFilter: { type: String, trim: true, maxlength: 60, default: '' },
      userIds: { type: [mongoose.Schema.Types.ObjectId], ref: 'User', default: [] }
    },
    delivery: {
      totalRecipients: { type: Number, default: 0, min: 0 },
      deliveredCount: { type: Number, default: 0, min: 0 },
      skippedCount: { type: Number, default: 0, min: 0 },
      failedCount: { type: Number, default: 0, min: 0 },
      chunkSize: { type: Number, default: 500, min: 1 },
      chunksProcessed: { type: Number, default: 0, min: 0 },
      status: {
        type: String,
        enum: DISPATCH_STATUSES,
        default: 'PENDING'
      },
      errors: { type: [String], default: [] },
      completedAt: { type: Date, default: null }
    }
  },
  {
    timestamps: true
  }
);

notificationDispatchSchema.index({ senderId: 1, createdAt: -1 });
notificationDispatchSchema.index({ institutionId: 1, createdAt: -1 });

const NotificationDispatch =
  mongoose.models.NotificationDispatch ||
  mongoose.model('NotificationDispatch', notificationDispatchSchema);

module.exports = NotificationDispatch;
module.exports.TARGET_SCOPES = TARGET_SCOPES;
module.exports.DISPATCH_PRIORITIES = DISPATCH_PRIORITIES;
module.exports.DISPATCH_STATUSES = DISPATCH_STATUSES;
