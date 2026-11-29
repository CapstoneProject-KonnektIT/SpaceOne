/**
 * Secure Platform Owner Bootstrap Service
 *
 * Idempotently and auditably promotes ONE explicitly configured,
 * verified, active user account (PLATFORM_OWNER_EMAIL) to PLATFORM_SUPER_ADMIN.
 * Never promotes arbitrary accounts and never runs automatically on server startup.
 */

const User = require('../identity/models/User');
const { PLATFORM_ROLES, normalizePlatformRole } = require('./roles');
const { invalidateUserAuthorization } = require('./sessionSecurity');
const { emitActivity } = require('../../events');

const bootstrapPlatformOwner = async ({
  ownerEmail = process.env.PLATFORM_OWNER_EMAIL,
  actorLabel = 'rbac.bootstrapPlatformOwner',
  logger = console
} = {}) => {
  const normalizedEmail = typeof ownerEmail === 'string' ? ownerEmail.trim().toLowerCase() : '';

  if (!normalizedEmail) {
    const err = new Error(
      'PLATFORM_OWNER_EMAIL must be explicitly configured to bootstrap platform owner'
    );
    err.statusCode = 400;
    throw err;
  }

  const user = await User.findOne({ email: normalizedEmail });
  if (!user) {
    const err = new Error(
      `Platform owner account (${normalizedEmail}) does not exist. Register and verify the account before bootstrapping.`
    );
    err.statusCode = 404;
    throw err;
  }

  if (user.status !== 'ACTIVE') {
    const err = new Error(
      `Cannot bootstrap platform owner: account status is ${user.status}`
    );
    err.statusCode = 403;
    throw err;
  }

  const isVerified = Boolean(user.isEmailVerified || user.emailVerifiedAt);
  if (!isVerified) {
    const err = new Error(
      'Cannot bootstrap platform owner: target account email must be verified first'
    );
    err.statusCode = 403;
    throw err;
  }

  const previousRole = user.platformRole;
  const previousCanonical = normalizePlatformRole(previousRole);

  if (previousCanonical === PLATFORM_ROLES.PLATFORM_SUPER_ADMIN) {
    if (logger && typeof logger.log === 'function') {
      logger.log(
        `[RBAC Bootstrap] Account ${normalizedEmail} is already PLATFORM_SUPER_ADMIN (idempotent no-op).`
      );
    }
    return {
      action: 'unchanged',
      userId: user._id.toString(),
      email: user.email,
      platformRole: user.platformRole,
      audit: null
    };
  }

  user.platformRole = PLATFORM_ROLES.PLATFORM_SUPER_ADMIN;
  await user.save();

  // Invalidate prior tokens so subsequent logins/requests reflect the elevated role cleanly
  await invalidateUserAuthorization(
    user._id,
    'Bootstrapped to PLATFORM_SUPER_ADMIN'
  );

  const auditRecord = {
    event: 'rbac.owner.bootstrapped',
    actor: actorLabel,
    targetUserId: user._id.toString(),
    targetEmail: user.email,
    previousRole,
    newRole: PLATFORM_ROLES.PLATFORM_SUPER_ADMIN,
    timestamp: new Date().toISOString()
  };

  emitActivity('rbac.owner.bootstrapped', auditRecord);

  if (logger && typeof logger.log === 'function') {
    logger.log(
      `[RBAC Bootstrap Audit] ${JSON.stringify(auditRecord)}`
    );
  }

  return {
    action: 'promoted',
    userId: user._id.toString(),
    email: user.email,
    platformRole: user.platformRole,
    audit: auditRecord
  };
};

module.exports = {
  bootstrapPlatformOwner
};
