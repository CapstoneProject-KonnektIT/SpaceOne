const mongoose = require('mongoose');

const HACKATHON_SCOPES = Object.freeze(['GLOBAL', 'INSTITUTION']);
const HACKATHON_STATUSES = Object.freeze([
  'DRAFT',
  'REGISTRATION_OPEN',
  'IN_PROGRESS',
  'JUDGING',
  'COMPLETED',
  'ARCHIVED'
]);

const announcementSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 180 },
    message: { type: String, required: true, trim: true, maxlength: 1000 },
    postedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    postedAt: { type: Date, default: Date.now }
  },
  { _id: true }
);

const hackathonSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 180
    },
    slug: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true
    },
    summary: {
      type: String,
      trim: true,
      maxlength: 500,
      default: ''
    },
    description: {
      type: String,
      trim: true,
      maxlength: 5000,
      default: ''
    },
    theme: {
      type: String,
      trim: true,
      maxlength: 160,
      default: ''
    },
    tracks: {
      type: [{ type: String, trim: true, maxlength: 80 }],
      default: []
    },
    scope: {
      type: String,
      enum: HACKATHON_SCOPES,
      default: 'GLOBAL',
      index: true
    },
    institutionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Institution',
      default: null,
      index: true
    },
    organizerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    status: {
      type: String,
      enum: HACKATHON_STATUSES,
      default: 'DRAFT',
      index: true
    },
    registrationOpensAt: { type: Date, default: null },
    registrationClosesAt: { type: Date, default: null },
    startsAt: { type: Date, default: null },
    endsAt: { type: Date, default: null },
    minTeamSize: { type: Number, default: 1, min: 1, max: 10 },
    maxTeamSize: { type: Number, default: 4, min: 1, max: 10 },
    maxParticipants: { type: Number, default: 0, min: 0 },
    judges: {
      type: [mongoose.Schema.Types.ObjectId],
      ref: 'User',
      default: []
    },
    announcements: {
      type: [announcementSchema],
      default: []
    }
  },
  {
    timestamps: true
  }
);

hackathonSchema.index({ scope: 1, institutionId: 1, status: 1, createdAt: -1 });

const Hackathon = mongoose.models.Hackathon || mongoose.model('Hackathon', hackathonSchema);

module.exports = Hackathon;
module.exports.HACKATHON_SCOPES = HACKATHON_SCOPES;
module.exports.HACKATHON_STATUSES = HACKATHON_STATUSES;
