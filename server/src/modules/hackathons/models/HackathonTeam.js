const mongoose = require('mongoose');

const TEAM_STATUSES = Object.freeze(['ACTIVE', 'DISQUALIFIED']);

const hackathonTeamSchema = new mongoose.Schema(
  {
    hackathonId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Hackathon',
      required: true,
      index: true
    },
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100
    },
    inviteCode: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
      maxlength: 20
    },
    leaderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    memberIds: {
      type: [mongoose.Schema.Types.ObjectId],
      ref: 'User',
      default: []
    },
    track: {
      type: String,
      trim: true,
      maxlength: 80,
      default: ''
    },
    status: {
      type: String,
      enum: TEAM_STATUSES,
      default: 'ACTIVE'
    }
  },
  {
    timestamps: true
  }
);

hackathonTeamSchema.index({ hackathonId: 1, inviteCode: 1 }, { unique: true });

const HackathonTeam =
  mongoose.models.HackathonTeam || mongoose.model('HackathonTeam', hackathonTeamSchema);

module.exports = HackathonTeam;
module.exports.TEAM_STATUSES = TEAM_STATUSES;
