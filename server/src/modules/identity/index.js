const User = require('./models/User');
const InstitutionMembership = require('./models/InstitutionMembership');
const authRoutes = require('./routes/authRoutes');
const userRoutes = require('./routes/userRoutes');
const institutionRoutes = require('./routes/institutionRoutes');

/**
 * Safe public projection for a user
 */
const toSafeUserSummary = (user) => {
  if (!user) return null;
  return {
    id: user._id.toString(),
    name: user.name,
    displayName: user.name,
    avatarUrl: user.avatarUrl || user.profilePicture || '',
    platformRole: user.platformRole,
    status: user.status
  };
};

/**
 * Public Facade API for Module 1
 * Modules 2-6 consume these methods to avoid tight coupling with internal models.
 */

// Retrieve a single safe user summary by ID
const getUserSummary = async (userId) => {
  const user = await User.findById(userId);
  return toSafeUserSummary(user);
};

// Retrieve multiple safe user summaries by IDs (for rosters, standing tables, feeds)
const getUserSummaries = async (userIds = []) => {
  if (!Array.isArray(userIds) || userIds.length === 0) return [];
  const users = await User.find({ _id: { $in: userIds } });
  return users.map(toSafeUserSummary);
};

// Check if a user has an active membership in an institution
const getActiveMembership = async (userId, institutionId) => {
  const membership = await InstitutionMembership.findOne({
    userId,
    institutionId,
    status: 'ACTIVE'
  });

  if (!membership) return null;

  return {
    id: membership._id.toString(),
    role: membership.role,
    status: membership.status,
    joinedAt: membership.joinedAt
  };
};

// List all memberships for a user
const listMemberships = async (userId) => {
  const memberships = await InstitutionMembership.find({ userId })
    .populate('institutionId', 'name slug institutionType status')
    .sort({ createdAt: -1 });

  return memberships.map((m) => ({
    id: m._id.toString(),
    institution: m.institutionId ? {
      id: m.institutionId._id.toString(),
      name: m.institutionId.name,
      slug: m.institutionId.slug,
      type: m.institutionId.institutionType
    } : null,
    role: m.role,
    status: m.status,
    joinedAt: m.joinedAt,
    completedAt: m.completedAt
  }));
};

// Internal-only contact info lookup (for Module 6 Notification Service)
const getContactInfo = async (userId) => {
  const user = await User.findById(userId).select('name email status');
  if (!user) return null;
  return {
    id: user._id.toString(),
    name: user.name,
    email: user.email,
    status: user.status
  };
};

// Set user account status (e.g. suspension via Module 6 Moderation)
const setUserStatus = async (userId, status) => {
  const allowed = ['ACTIVE', 'SUSPENDED', 'DEACTIVATED'];
  if (!allowed.includes(status)) {
    throw new Error(`Invalid status: ${status}. Must be one of ${allowed.join(', ')}`);
  }

  const user = await User.findByIdAndUpdate(
    userId,
    { status },
    { new: true }
  );

  return toSafeUserSummary(user);
};

module.exports = {
  // Routes
  authRoutes,
  userRoutes,
  institutionRoutes,

  // Public Facade
  getUserSummary,
  getUserSummaries,
  getActiveMembership,
  listMemberships,
  getContactInfo,
  setUserStatus
};
