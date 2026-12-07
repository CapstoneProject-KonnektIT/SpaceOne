const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const {
  USER_MODEL_ROLE_VALUES,
  normalizePlatformRole,
  isPlatformAdminRole,
  isPlatformPrivilegedRole
} = require('../../rbac/roles');

const authProviderSchema = new mongoose.Schema(
  {
    provider: {
      type: String,
      enum: ['google', 'github'],
      required: true
    },
    providerUserId: {
      type: String,
      required: true,
      trim: true
    },
    providerEmail: {
      type: String,
      lowercase: true,
      trim: true,
      default: ''
    },
    emailVerified: {
      type: Boolean,
      default: false
    },
    displayName: {
      type: String,
      trim: true,
      default: ''
    },
    avatarUrl: {
      type: String,
      trim: true,
      default: ''
    },
    linkedAt: {
      type: Date,
      default: Date.now
    }
  },
  { _id: false }
);

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Name is required'],
      trim: true,
      minlength: [2, 'Name must be at least 2 characters'],
      maxlength: [100, 'Name cannot exceed 100 characters']
    },
    email: {
      type: String,
      required: [true, 'Email is required'],
      unique: true,
      lowercase: true,
      trim: true,
      match: [
        /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)*$/,
        'Please provide a valid email address'
      ]
    },
    passwordHash: {
      type: String,
      required: [
        function isPasswordRequired() {
          return !Array.isArray(this.authProviders) || this.authProviders.length === 0;
        },
        'Password hash is required'
      ],
      default: null,
      select: false
    },
    avatarUrl: {
      type: String,
      trim: true,
      default: ''
    },
    bio: {
      type: String,
      trim: true,
      maxlength: [500, 'Bio cannot exceed 500 characters'],
      default: ''
    },
    careerProfile: {
      headline: { type: String, trim: true, maxlength: 160, default: '' },
      location: { type: String, trim: true, maxlength: 120, default: '' },
      phone: { type: String, trim: true, maxlength: 40, default: '' },
      graduationYear: { type: Number, min: 1980, max: 2040, default: null },
      experienceYears: { type: Number, min: 0, max: 60, default: 0 },
      skills: { type: [String], default: [] },
      education: {
        type: [
          {
            institution: { type: String, trim: true, maxlength: 160, default: '' },
            degree: { type: String, trim: true, maxlength: 120, default: '' },
            fieldOfStudy: { type: String, trim: true, maxlength: 120, default: '' },
            startYear: { type: Number, min: 1980, max: 2040, default: null },
            endYear: { type: Number, min: 1980, max: 2040, default: null },
            grade: { type: String, trim: true, maxlength: 40, default: '' }
          }
        ],
        default: []
      },
      experience: {
        type: [
          {
            title: { type: String, trim: true, maxlength: 140, default: '' },
            organization: { type: String, trim: true, maxlength: 140, default: '' },
            location: { type: String, trim: true, maxlength: 120, default: '' },
            startDate: { type: String, trim: true, maxlength: 30, default: '' },
            endDate: { type: String, trim: true, maxlength: 30, default: '' },
            current: { type: Boolean, default: false },
            description: { type: String, trim: true, maxlength: 1000, default: '' }
          }
        ],
        default: []
      },
      projects: {
        type: [
          {
            title: { type: String, trim: true, maxlength: 140, default: '' },
            description: { type: String, trim: true, maxlength: 1200, default: '' },
            techStack: { type: [String], default: [] },
            repoUrl: { type: String, trim: true, maxlength: 500, default: '' },
            liveUrl: { type: String, trim: true, maxlength: 500, default: '' }
          }
        ],
        default: []
      },
      achievements: {
        type: [
          {
            title: { type: String, trim: true, maxlength: 160, default: '' },
            issuer: { type: String, trim: true, maxlength: 140, default: '' },
            date: { type: String, trim: true, maxlength: 40, default: '' },
            description: { type: String, trim: true, maxlength: 600, default: '' }
          }
        ],
        default: []
      },
      certifications: {
        type: [
          {
            title: { type: String, trim: true, maxlength: 160, default: '' },
            issuer: { type: String, trim: true, maxlength: 140, default: '' },
            issueDate: { type: String, trim: true, maxlength: 40, default: '' },
            credentialUrl: { type: String, trim: true, maxlength: 500, default: '' }
          }
        ],
        default: []
      },
      resume: {
        resumeId: { type: String, trim: true, maxlength: 120, default: '' },
        fileName: { type: String, trim: true, maxlength: 180, default: '' },
        mimeType: { type: String, trim: true, maxlength: 100, default: '' },
        url: { type: String, trim: true, maxlength: 500, default: '' },
        sizeBytes: { type: Number, min: 0, max: 4194304, default: 0 },
        uploadedAt: { type: Date, default: null }
      }
    },
    platformRole: {
      type: String,
      enum: {
        values: USER_MODEL_ROLE_VALUES,
        message: 'Invalid platform role: {VALUE}'
      },
      default: 'USER'
    },
    grantedPermissions: {
      type: [String],
      default: []
    },
    revokedPermissions: {
      type: [String],
      default: []
    },
    permissionMode: {
      type: String,
      enum: {
        values: ['ROLE_DEFAULT', 'CUSTOM_ONLY'],
        message: 'Invalid permission mode: {VALUE}'
      },
      default: 'ROLE_DEFAULT'
    },
    status: {
      type: String,
      enum: {
        values: ['ACTIVE', 'SUSPENDED', 'DEACTIVATED'],
        message: 'Invalid account status: {VALUE}'
      },
      default: 'ACTIVE'
    },
    tokenVersion: {
      type: Number,
      default: 0,
      min: 0
    },
    isEmailVerified: {
      type: Boolean,
      default: false
    },
    emailVerifiedAt: {
      type: Date,
      default: null
    },
    lastLoginAt: {
      type: Date,
      default: null
    },
    authProviders: {
      type: [authProviderSchema],
      default: []
    },
    careerProfile: {
      headline: { type: String, trim: true, maxlength: 160, default: '' },
      location: { type: String, trim: true, maxlength: 120, default: '' },
      phone: { type: String, trim: true, maxlength: 40, default: '' },
      graduationYear: { type: Number, min: 1970, max: 2040, default: null },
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
              grade: { type: String, trim: true, maxlength: 40, default: '' }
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
              description: { type: String, trim: true, maxlength: 1000, default: '' }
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
              repoUrl: { type: String, trim: true, maxlength: 300, default: '' },
              liveUrl: { type: String, trim: true, maxlength: 300, default: '' }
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
              issuer: { type: String, trim: true, maxlength: 120, default: '' },
              date: { type: String, trim: true, maxlength: 40, default: '' },
              description: { type: String, trim: true, maxlength: 600, default: '' }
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
              issuer: { type: String, trim: true, maxlength: 120, default: '' },
              issueDate: { type: String, trim: true, maxlength: 40, default: '' },
              credentialUrl: { type: String, trim: true, maxlength: 300, default: '' }
            },
            { _id: false }
          )
        ],
        default: []
      }
    }
  },
  {
    timestamps: true,
    toJSON: {
      virtuals: true,
      transform(doc, ret) {
        delete ret.passwordHash;
        delete ret.__v;
        return ret;
      }
    },
    toObject: {
      virtuals: true,
      transform(doc, ret) {
        delete ret.passwordHash;
        delete ret.__v;
        return ret;
      }
    }
  }
);

// Virtuals for backward compatibility with firstName / lastName convention
userSchema.virtual('firstName').get(function () {
  return this.name ? this.name.split(' ')[0] : '';
}).set(function (fn) {
  const parts = (this.name || '').split(' ');
  const ln = parts.slice(1).join(' ');
  this.name = ln ? `${fn} ${ln}` : fn;
});

userSchema.virtual('lastName').get(function () {
  if (!this.name) return '';
  const parts = this.name.split(' ');
  return parts.slice(1).join(' ');
}).set(function (ln) {
  const fn = this.name ? this.name.split(' ')[0] : '';
  this.name = fn ? `${fn} ${ln}` : ln;
});

// Virtual for profilePicture alias
userSchema.virtual('profilePicture').get(function () {
  return this.avatarUrl || '';
}).set(function (url) {
  this.avatarUrl = url;
});

// Virtual for accountStatus alias
userSchema.virtual('accountStatus').get(function () {
  return (this.status || 'ACTIVE').toLowerCase();
}).set(function (s) {
  if (s) this.status = s.toUpperCase();
});

// Canonical normalized role & admin helper virtuals
userSchema.index({ 'authProviders.provider': 1, 'authProviders.providerUserId': 1 });

userSchema.virtual('canonicalPlatformRole').get(function () {
  return normalizePlatformRole(this.platformRole) || 'INDIVIDUAL_USER';
});

userSchema.virtual('accountType').get(function () {
  return isPlatformPrivilegedRole(this.platformRole)
    ? normalizePlatformRole(this.platformRole)
    : 'INDIVIDUAL_USER';
});

userSchema.virtual('isPlatformAdmin').get(function () {
  return isPlatformAdminRole(this.platformRole);
});

userSchema.pre('save', function syncEmailVerificationFlag() {
  if (this.emailVerifiedAt && !this.isEmailVerified) {
    this.isEmailVerified = true;
  }
});

// Compare password helper
userSchema.methods.comparePassword = async function (candidatePassword) {
  if (!this.passwordHash || !candidatePassword) {
    return false;
  }
  return bcrypt.compare(candidatePassword, this.passwordHash);
};

// Static helper to hash password
userSchema.statics.hashPassword = async function (plainPassword) {
  const salt = await bcrypt.genSalt(12);
  return bcrypt.hash(plainPassword, salt);
};

const User = mongoose.models.User || mongoose.model('User', userSchema);

module.exports = User;
