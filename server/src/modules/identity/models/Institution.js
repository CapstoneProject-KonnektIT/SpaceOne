const mongoose = require('mongoose');

const institutionSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Institution name is required'],
      trim: true,
      minlength: [2, 'Name must be at least 2 characters'],
      maxlength: [150, 'Name cannot exceed 150 characters']
    },
    slug: {
      type: String,
      required: [true, 'Institution slug is required'],
      unique: true,
      lowercase: true,
      trim: true,
      match: [
        /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
        'Slug can only contain lowercase alphanumeric characters separated by single hyphens'
      ]
    },
    institutionType: {
      type: String,
      enum: {
        values: ['UNIVERSITY', 'COLLEGE', 'HIGH_SCHOOL', 'ORGANIZATION', 'OTHER'],
        message: 'Invalid institution type: {VALUE}'
      },
      default: 'UNIVERSITY'
    },
    status: {
      type: String,
      enum: {
        values: ['ACTIVE', 'INACTIVE', 'SUSPENDED'],
        message: 'Invalid institution status: {VALUE}'
      },
      default: 'ACTIVE'
    },
    description: {
      type: String,
      trim: true,
      maxlength: [1000, 'Description cannot exceed 1000 characters'],
      default: ''
    },
    website: {
      type: String,
      trim: true,
      default: ''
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
    },
    toObject: {
      transform(doc, ret) {
        delete ret.__v;
        return ret;
      }
    }
  }
);

const Institution = mongoose.model('Institution', institutionSchema);

module.exports = Institution;
