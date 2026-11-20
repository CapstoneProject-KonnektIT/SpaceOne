const User = require('../models/User');

/**
 * Retrieve user profile by user ID
 */
const getUserProfile = async (userId) => {
  const user = await User.findById(userId);
  if (!user) {
    const error = new Error('User not found');
    error.statusCode = 404;
    throw error;
  }
  return user;
};

/**
 * Update permitted profile fields with strict mass-assignment protection
 */
const updateUserProfile = async (userId, updates = {}) => {
  const user = await User.findById(userId);
  if (!user) {
    const error = new Error('User not found');
    error.statusCode = 404;
    throw error;
  }

  // Strictly permit only safe user-editable fields
  if (typeof updates.name === 'string' && updates.name.trim().length >= 2) {
    user.name = updates.name.trim();
  }

  if (typeof updates.bio === 'string') {
    user.bio = updates.bio.trim();
  }

  if (typeof updates.avatarUrl === 'string') {
    user.avatarUrl = updates.avatarUrl.trim();
  }

  await user.save();
  return user;
};

module.exports = {
  getUserProfile,
  updateUserProfile
};
