/**
 * Session & Token Invalidation Security Helper
 *
 * Ensures role revocations, account suspensions, and password changes
 * invalidate both refresh sessions and active stateless JWT access tokens
 * via monotonic tokenVersion increments.
 */

const User = require('../identity/models/User');
const RefreshSession = require('../identity/models/RefreshSession');

const invalidateUserAuthorization = async (
  userId,
  reason = 'Authorization state changed'
) => {
  if (!userId) return null;

  const updatedUser = await User.findByIdAndUpdate(
    userId,
    { $inc: { tokenVersion: 1 } },
    { returnDocument: 'after' }
  );

  await RefreshSession.updateMany(
    { userId, isRevoked: false },
    {
      isRevoked: true,
      revokedAt: new Date(),
      revokedReason: reason
    }
  );

  return updatedUser;
};

module.exports = {
  invalidateUserAuthorization
};
