const mongoose = require('mongoose');

const DISCOVERABILITY_MODES = Object.freeze([
  'PRIVATE',
  'INSTITUTION_ONLY',
  'RECRUITER_DISCOVERABLE'
]);

const candidateVisibilitySchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
      index: true
    },
    discoverability: {
      type: String,
      enum: DISCOVERABILITY_MODES,
      default: 'PRIVATE',
      index: true
    },
    allowedInstitutionIds: {
      type: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Institution' }],
      default: []
    },
    sharing: {
      basicProfile: { type: Boolean, default: true },
      education: { type: Boolean, default: true },
      skills: { type: Boolean, default: true },
      projects: { type: Boolean, default: true },
      achievements: { type: Boolean, default: true },
      certifications: { type: Boolean, default: true },
      codingActivity: { type: Boolean, default: true },
      externalCodingLinks: { type: Boolean, default: true },
      connectedProfiles: { type: Boolean, default: true },
      skillIntelligence: { type: Boolean, default: true },
      learningAchievements: { type: Boolean, default: true },
      contactInfo: { type: Boolean, default: false }
    },
    opportunityNotificationsEnabled: {
      type: Boolean,
      default: false
    },
    preferredOpportunityTypes: {
      type: [{ type: String, trim: true, maxlength: 40 }],
      default: []
    },
    preferredSkills: {
      type: [{ type: String, trim: true, maxlength: 60 }],
      default: []
    },
    revokedOrganizationIds: {
      type: [{ type: mongoose.Schema.Types.ObjectId, ref: 'RecruiterOrganization' }],
      default: []
    },
    consentUpdatedAt: {
      type: Date,
      default: Date.now
    }
  },
  {
    timestamps: true,
    toJSON: {
      transform(doc, ret) {
        delete ret.__v;
        return ret;
      }
    }
  }
);

const CandidateVisibility =
  mongoose.models.CandidateVisibility ||
  mongoose.model('CandidateVisibility', candidateVisibilitySchema);

module.exports = CandidateVisibility;
module.exports.DISCOVERABILITY_MODES = DISCOVERABILITY_MODES;
