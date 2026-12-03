const mongoose = require('mongoose');

const externalCodingPlatformSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'User ID is required'],
      index: true
    },
    platformName: {
      type: String,
      required: [true, 'Platform name is required'],
      trim: true,
      minlength: [1, 'Platform name cannot be empty'],
      maxlength: [80, 'Platform name cannot exceed 80 characters']
    },
    profileUrl: {
      type: String,
      required: [true, 'Profile URL is required'],
      trim: true,
      maxlength: [500, 'Profile URL cannot exceed 500 characters']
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

// Fast chronological retrieval per user (multiple custom entries allowed)
externalCodingPlatformSchema.index({ userId: 1, createdAt: 1 });

const ExternalCodingPlatform =
  mongoose.models.ExternalCodingPlatform ||
  mongoose.model('ExternalCodingPlatform', externalCodingPlatformSchema);

module.exports = ExternalCodingPlatform;
