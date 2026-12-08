const mongoose = require('mongoose');

const NOTIFICATION_TYPES = Object.freeze([
  'ASSIGNMENT_PUBLISHED',
  'ASSIGNMENT_DUE_DATE_CHANGED',
  'ASSIGNMENT_UPDATED',
  'ASSIGNMENT_CANCELLED',
  'ASSIGNMENT_DELETED',
  'ASSIGNMENT_GRADED',
  'EXAM_PUBLISHED',
  'HACKATHON_UPDATE',
  'ANNOUNCEMENT',
  'SYSTEM',
  'RECRUITMENT_INVITATION_RECEIVED',
  'RECRUITMENT_INVITATION_RESPONDED',
  'RECRUITMENT_APPLICATION_RECEIVED',
  'RECRUITMENT_APPLICATION_STATUS',
  'RECRUITMENT_APPLICATION_WITHDRAWN',
  'RECRUITMENT_CONTACT_REQUESTED',
  'RECRUITMENT_CONTACT_RESPONDED',
  'RECRUITMENT_OPPORTUNITY_PUBLISHED',
  'RECRUITMENT_ORG_VERIFICATION',
  'INSTITUTION_INVITATION',
  'INSTITUTION_MEMBERSHIP_UPDATED',
  'RECRUITMENT_INTERVIEW_SCHEDULED',
  'RECRUITMENT_INTERVIEW_RESCHEDULED',
  'RECRUITMENT_INTERVIEW_CANCELLED',
  'RECRUITMENT_ASSESSMENT_ASSIGNED'
]);

const RESOURCE_TYPES = Object.freeze([
  'assignment',
  'course',
  'exam',
  'hackathon',
  'announcement',
  'system',
  'opportunity',
  'application',
  'invitation',
  'contact_request',
  'recruiter_org',
  'institution',
  'interview'
]);

const notificationSchema = new mongoose.Schema(
  {
    recipientId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Recipient user ID is required'],
      index: true
    },
    senderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null
    },
    institutionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Institution',
      default: null
    },
    type: {
      type: String,
      enum: NOTIFICATION_TYPES,
      required: [true, 'Notification type is required'],
      index: true
    },
    title: {
      type: String,
      required: [true, 'Notification title is required'],
      trim: true,
      maxlength: [200, 'Notification title cannot exceed 200 characters']
    },
    message: {
      type: String,
      required: [true, 'Notification message is required'],
      trim: true,
      maxlength: [1000, 'Notification message cannot exceed 1000 characters']
    },
    resourceType: {
      type: String,
      enum: RESOURCE_TYPES,
      required: [true, 'Resource type is required']
    },
    resourceId: {
      type: mongoose.Schema.Types.ObjectId,
      default: null,
      index: true
    },
    actionUrl: {
      type: String,
      trim: true,
      default: ''
    },
    dedupeKey: {
      type: String,
      trim: true,
      default: null
    },
    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: () => ({})
    },
    isRead: {
      type: Boolean,
      default: false
    },
    readAt: {
      type: Date,
      default: null
    }
  },
  {
    timestamps: true
  }
);

// Fast unread count and recipient inbox queries
notificationSchema.index({ recipientId: 1, isRead: 1, createdAt: -1 });
notificationSchema.index({ recipientId: 1, createdAt: -1 });

// Atomic duplicate prevention per recipient + event dedupeKey
notificationSchema.index(
  { recipientId: 1, dedupeKey: 1 },
  {
    unique: true,
    partialFilterExpression: { dedupeKey: { $type: 'string' } }
  }
);

const Notification =
  mongoose.models.Notification || mongoose.model('Notification', notificationSchema);

module.exports = Notification;
module.exports.NOTIFICATION_TYPES = NOTIFICATION_TYPES;
module.exports.RESOURCE_TYPES = RESOURCE_TYPES;
