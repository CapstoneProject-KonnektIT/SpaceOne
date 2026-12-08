const mongoose = require('mongoose');
const { PROVENANCE, PROVENANCE_VALUES } = require('../utils/provenance');

const professionalProfileSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
      index: true
    },
    headline: { type: String, trim: true, maxlength: 180, default: '' },
    summary: { type: String, trim: true, maxlength: 1200, default: '' },
    location: { type: String, trim: true, maxlength: 120, default: '' },
    careerGoals: { type: String, trim: true, maxlength: 300, default: '' },
    graduationYear: { type: Number, min: 1970, max: 2045, default: null },
    experienceYears: { type: Number, min: 0, max: 60, default: 0 },
    skills: {
      type: [{ type: String, trim: true, maxlength: 60 }],
      default: []
    },
    education: {
      type: [
        new mongoose.Schema(
          {
            institution: { type: String, trim: true, maxlength: 160, default: '' },
            degree: { type: String, trim: true, maxlength: 120, default: '' },
            fieldOfStudy: { type: String, trim: true, maxlength: 120, default: '' },
            startYear: { type: Number, min: 1970, max: 2040, default: null },
            endYear: { type: Number, min: 1970, max: 2045, default: null },
            grade: { type: String, trim: true, maxlength: 40, default: '' },
            provenance: { type: String, enum: PROVENANCE_VALUES, default: PROVENANCE.USER_PROVIDED }
          },
          { _id: false }
        )
      ],
      default: []
    },
    experience: {
      type: [
        new mongoose.Schema(
          {
            title: { type: String, trim: true, maxlength: 140, default: '' },
            organization: { type: String, trim: true, maxlength: 160, default: '' },
            location: { type: String, trim: true, maxlength: 120, default: '' },
            startDate: { type: String, trim: true, maxlength: 40, default: '' },
            endDate: { type: String, trim: true, maxlength: 40, default: '' },
            current: { type: Boolean, default: false },
            description: { type: String, trim: true, maxlength: 1000, default: '' },
            provenance: { type: String, enum: PROVENANCE_VALUES, default: PROVENANCE.USER_PROVIDED }
          },
          { _id: false }
        )
      ],
      default: []
    },
    certifications: {
      type: [
        new mongoose.Schema(
          {
            title: { type: String, trim: true, maxlength: 160, default: '' },
            issuer: { type: String, trim: true, maxlength: 140, default: '' },
            issueDate: { type: String, trim: true, maxlength: 40, default: '' },
            credentialUrl: { type: String, trim: true, maxlength: 400, default: '' },
            provenance: { type: String, enum: PROVENANCE_VALUES, default: PROVENANCE.USER_PROVIDED }
          },
          { _id: false }
        )
      ],
      default: []
    },
    projects: {
      type: [
        new mongoose.Schema(
          {
            title: { type: String, trim: true, maxlength: 160, default: '' },
            description: { type: String, trim: true, maxlength: 1200, default: '' },
            techStack: { type: [{ type: String, trim: true, maxlength: 50 }], default: [] },
            repoUrl: { type: String, trim: true, maxlength: 400, default: '' },
            liveUrl: { type: String, trim: true, maxlength: 400, default: '' },
            provenance: { type: String, enum: PROVENANCE_VALUES, default: PROVENANCE.USER_PROVIDED }
          },
          { _id: false }
        )
      ],
      default: []
    },
    achievements: {
      type: [
        new mongoose.Schema(
          {
            title: { type: String, trim: true, maxlength: 160, default: '' },
            issuer: { type: String, trim: true, maxlength: 140, default: '' },
            date: { type: String, trim: true, maxlength: 40, default: '' },
            description: { type: String, trim: true, maxlength: 600, default: '' },
            provenance: { type: String, enum: PROVENANCE_VALUES, default: PROVENANCE.USER_PROVIDED }
          },
          { _id: false }
        )
      ],
      default: []
    },
    linkedinBasics: {
      connected: { type: Boolean, default: false },
      sub: { type: String, trim: true, maxlength: 160, default: '' },
      name: { type: String, trim: true, maxlength: 140, default: '' },
      email: { type: String, trim: true, maxlength: 160, default: '' },
      avatarUrl: { type: String, trim: true, maxlength: 500, default: '' },
      syncedAt: { type: Date, default: null },
      provenance: { type: String, default: PROVENANCE.OAUTH_PROFILE }
    },
    provenance: {
      type: String,
      enum: PROVENANCE_VALUES,
      default: PROVENANCE.USER_PROVIDED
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

const ProfessionalProfile =
  mongoose.models.ProfessionalProfile ||
  mongoose.model('ProfessionalProfile', professionalProfileSchema);

module.exports = ProfessionalProfile;
