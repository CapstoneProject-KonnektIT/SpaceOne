const mongoose = require('mongoose');

const departmentSchema = new mongoose.Schema(
  {
    institutionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Institution',
      required: [true, 'Institution ID is required'],
      index: true
    },
    name: {
      type: String,
      required: [true, 'Department name is required'],
      trim: true,
      minlength: [2, 'Department name must be at least 2 characters'],
      maxlength: [120, 'Department name cannot exceed 120 characters']
    },
    normalizedName: {
      type: String,
      required: true,
      lowercase: true,
      trim: true
    },
    code: {
      type: String,
      required: [true, 'Department code is required'],
      uppercase: true,
      trim: true,
      minlength: [2, 'Department code must be at least 2 characters'],
      maxlength: [24, 'Department code cannot exceed 24 characters'],
      match: [
        /^[A-Z0-9][A-Z0-9_-]*$/,
        'Department code may only contain uppercase letters, numbers, hyphens, and underscores'
      ]
    },
    description: {
      type: String,
      trim: true,
      maxlength: [500, 'Description cannot exceed 500 characters'],
      default: ''
    },
    headUserId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null
    },
    status: {
      type: String,
      enum: {
        values: ['ACTIVE', 'ARCHIVED'],
        message: 'Invalid department status: {VALUE}'
      },
      default: 'ACTIVE',
      index: true
    },
    createdBy: {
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

departmentSchema.pre('validate', function syncNormalizedFields() {
  if (typeof this.name === 'string') {
    this.normalizedName = this.name.trim().toLowerCase();
  }
  if (typeof this.code === 'string') {
    this.code = this.code.trim().toUpperCase();
  }
});

departmentSchema.index({ institutionId: 1, code: 1 }, { unique: true });
departmentSchema.index({ institutionId: 1, normalizedName: 1 }, { unique: true });
departmentSchema.index({ institutionId: 1, status: 1, name: 1 });

const Department =
  mongoose.models.Department || mongoose.model('Department', departmentSchema);

module.exports = Department;
