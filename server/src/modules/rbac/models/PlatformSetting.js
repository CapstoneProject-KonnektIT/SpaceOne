const mongoose = require('mongoose');

const platformSettingSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      required: true,
      unique: true,
      default: 'default',
      trim: true
    },
    platformName: {
      type: String,
      trim: true,
      minlength: 2,
      maxlength: 120,
      default: 'SpaceOne'
    },
    platformDescription: {
      type: String,
      trim: true,
      maxlength: 500,
      default: 'Unified Academic, Assessment & Competitive Coding Platform'
    },
    maintenanceMode: {
      type: Boolean,
      default: false
    },
    registrationEnabled: {
      type: Boolean,
      default: true
    },
    emailVerificationRequired: {
      type: Boolean,
      default: true
    },
    defaultAccountPolicies: {
      allowOAuthRegistration: {
        type: Boolean,
        default: true
      },
      maxActiveSessionsPerUser: {
        type: Number,
        min: 1,
        max: 50,
        default: 10
      },
      sessionLifetimeDays: {
        type: Number,
        min: 1,
        max: 30,
        default: 7
      }
    },
    featureFlags: {
      googleOAuthEnabled: { type: Boolean, default: true },
      githubOAuthEnabled: { type: Boolean, default: true },
      learningEnabled: { type: Boolean, default: true },
      assessmentsEnabled: { type: Boolean, default: true },
      codingArenaEnabled: { type: Boolean, default: true },
      communityEnabled: { type: Boolean, default: false },
      hackathonsEnabled: { type: Boolean, default: false },
      careerPassportEnabled: { type: Boolean, default: false }
    },
    notificationSettings: {
      securityAlertsEnabled: { type: Boolean, default: true },
      adminDigestEnabled: { type: Boolean, default: false },
      supportEmail: { type: String, trim: true, maxlength: 254, default: '' }
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null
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

const PlatformSetting =
  mongoose.models.PlatformSetting || mongoose.model('PlatformSetting', platformSettingSchema);

module.exports = PlatformSetting;
