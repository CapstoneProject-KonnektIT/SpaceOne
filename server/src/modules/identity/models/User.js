const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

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
      required: [true, 'Password hash is required'],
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
    platformRole: {
      type: String,
      enum: {
        values: ['USER', 'PLATFORM_ADMIN'],
        message: 'Invalid platform role: {VALUE}'
      },
      default: 'USER'
    },
    status: {
      type: String,
      enum: {
        values: ['ACTIVE', 'SUSPENDED', 'DEACTIVATED'],
        message: 'Invalid account status: {VALUE}'
      },
      default: 'ACTIVE'
    },
    emailVerifiedAt: {
      type: Date,
      default: null
    },
    lastLoginAt: {
      type: Date,
      default: null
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

// Compare password helper
userSchema.methods.comparePassword = async function (candidatePassword) {
  if (!this.passwordHash) {
    throw new Error('Password hash not loaded on user model');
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
