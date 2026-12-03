/**
 * External Coding Profile Links Service
 *
 * Manages user-defined external coding and professional profile links.
 * Users provide any custom platform name and a validated HTTP/HTTPS profile URL.
 *
 * Security & privacy guarantees:
 * - No predefined platform registry or platform dropdown constraints.
 * - No scraping, crawling, iframe embedding, external APIs, or credential collection.
 * - Permits only safe http:// and https:// URLs without embedded credentials.
 * - Enforces strict ownership on create/update/delete and RBAC + tenant isolation on reads.
 * - Safely migrates legacy records (platform/customPlatformName/username) without data loss.
 */

const mongoose = require('mongoose');
const ExternalCodingPlatform = require('../models/ExternalCodingPlatform');
const User = require('../models/User');
const InstitutionMembership = require('../models/InstitutionMembership');
const rbacService = require('../../rbac/rbacService');
const auditService = require('../../rbac/auditService');
const { PERMISSIONS } = require('../../rbac/permissions');

const UNSAFE_HTML_CHARS_REGEX = /[<>`"\\]/;
const CONTROL_CHARS_REGEX = /[\u0000-\u001F\u007F]/;
const LEGACY_INDEX_NAMES = ['userId_1_platformKey_1', 'userId_1_visibility_1_createdAt_-1'];

let legacyIndexesChecked = false;

const createHttpError = (message, statusCode, code = null) => {
  const err = new Error(message);
  err.statusCode = statusCode;
  if (code) err.code = code;
  return err;
};

/**
 * Normalizes a free-text platform name provided by the user.
 */
const normalizePlatformName = (rawName) => {
  if (typeof rawName !== 'string' || !rawName.trim()) {
    throw createHttpError('Platform name is required', 400, 'INVALID_PLATFORM_NAME');
  }
  const clean = rawName.trim();
  if (clean.length > 80) {
    throw createHttpError('Platform name cannot exceed 80 characters', 400, 'INVALID_PLATFORM_NAME');
  }
  if (UNSAFE_HTML_CHARS_REGEX.test(clean) || CONTROL_CHARS_REGEX.test(clean)) {
    throw createHttpError('Platform name contains invalid characters', 400, 'INVALID_PLATFORM_NAME');
  }
  return clean;
};

/**
 * Validates profileUrl strictly:
 * - Only http:// or https:// protocols (blocks javascript:, data:, file:, vbscript:, etc.)
 * - Rejects embedded credentials, control characters, unsafe HTML chars, and malformed URLs
 * - Requires a valid domain name containing a dot
 */
const validateAndNormalizeProfileUrl = (rawUrl) => {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) {
    throw createHttpError('Profile URL is required', 400, 'INVALID_PROFILE_URL');
  }
  const trimmed = rawUrl.trim();
  if (
    trimmed.length > 500 ||
    CONTROL_CHARS_REGEX.test(trimmed) ||
    UNSAFE_HTML_CHARS_REGEX.test(trimmed)
  ) {
    throw createHttpError(
      'Profile URL contains invalid characters or exceeds 500 characters',
      400,
      'INVALID_PROFILE_URL'
    );
  }

  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw createHttpError(
      'Please provide a valid URL starting with https:// or http://',
      400,
      'INVALID_PROFILE_URL'
    );
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw createHttpError(
      'Only HTTP and HTTPS profile URLs are allowed',
      400,
      'UNSAFE_URL_SCHEME'
    );
  }

  if (!parsed.hostname || !parsed.hostname.includes('.')) {
    throw createHttpError(
      'Profile URL must include a valid domain name',
      400,
      'INVALID_PROFILE_URL'
    );
  }

  if (parsed.username || parsed.password) {
    throw createHttpError(
      'Profile URL must not include embedded credentials',
      400,
      'INVALID_PROFILE_URL'
    );
  }

  return parsed.toString();
};

/**
 * Derives a clean free-text platformName from a legacy document without losing links.
 */
const deriveLegacyPlatformName = (doc = {}) => {
  if (typeof doc.platformName === 'string' && doc.platformName.trim()) {
    return doc.platformName.trim().slice(0, 80);
  }
  if (typeof doc.customPlatformName === 'string' && doc.customPlatformName.trim()) {
    return doc.customPlatformName.trim().slice(0, 80);
  }
  if (typeof doc.displayName === 'string' && doc.displayName.trim()) {
    return doc.displayName.trim().slice(0, 80);
  }
  if (typeof doc.platform === 'string' && doc.platform.trim()) {
    const raw = doc.platform.trim();
    if (raw.toUpperCase() === 'OTHER') {
      try {
        const host = new URL(doc.profileUrl).hostname.replace(/^www\./i, '');
        return host.slice(0, 80);
      } catch {
        return 'External Profile';
      }
    }
    return raw
      .toLowerCase()
      .replace(/[_-]+/g, ' ')
      .replace(/\b\w/g, (ch) => ch.toUpperCase())
      .slice(0, 80);
  }
  return 'External Profile';
};

/**
 * Drops obsolete unique indexes from the previous schema so users can store
 * multiple custom links freely without duplicate-key collisions.
 */
const dropLegacyIndexesIfNeeded = async () => {
  if (legacyIndexesChecked) return;
  try {
    const collection = ExternalCodingPlatform.collection;
    const indexes = await collection.indexes();
    for (const idx of indexes) {
      if (LEGACY_INDEX_NAMES.includes(idx.name)) {
        await collection.dropIndex(idx.name).catch(() => {});
      }
    }
    legacyIndexesChecked = true;
  } catch (err) {
    // Collection may not exist yet on a fresh database
    if (err && (err.codeName === 'NamespaceNotFound' || err.code === 26)) {
      legacyIndexesChecked = true;
    }
  }
};

const resetMigrationStateForTest = () => {
  legacyIndexesChecked = false;
};

/**
 * Safely migrates legacy documents in MongoDB (which used platform enums / customPlatformName / username)
 * into the simplified { userId, platformName, profileUrl, timestamps } shape without losing any links.
 */
const migrateLegacyRecords = async ({ userId = null } = {}) => {
  await dropLegacyIndexesIfNeeded();

  const filter = {
    $or: [
      { platformName: { $exists: false } },
      { platformName: '' },
      { platform: { $exists: true } },
      { customPlatformName: { $exists: true } },
      { platformKey: { $exists: true } },
      { username: { $exists: true } },
      { displayName: { $exists: true } },
      { visibility: { $exists: true } }
    ]
  };
  if (userId) {
    filter.userId = new mongoose.Types.ObjectId(userId);
  }

  const legacyDocs = await ExternalCodingPlatform.collection.find(filter).toArray();
  let migratedCount = 0;

  for (const doc of legacyDocs) {
    const derivedName = deriveLegacyPlatformName(doc);
    await ExternalCodingPlatform.collection.updateOne(
      { _id: doc._id },
      {
        $set: {
          platformName: derivedName,
          updatedAt: doc.updatedAt || new Date()
        },
        $unset: {
          platform: '',
          customPlatformName: '',
          platformKey: '',
          username: '',
          displayName: '',
          visibility: ''
        }
      }
    );
    migratedCount += 1;
  }

  return { migratedCount };
};

const toSafeProfileLink = (doc) => ({
  _id: doc._id,
  userId: doc.userId,
  platformName: deriveLegacyPlatformName(doc),
  profileUrl: doc.profileUrl,
  createdAt: doc.createdAt,
  updatedAt: doc.updatedAt
});

/**
 * List the authenticated user's own saved coding profile links.
 */
const listMyCodingPlatforms = async (userId) => {
  await migrateLegacyRecords({ userId });

  const entries = await ExternalCodingPlatform.find({ userId })
    .sort({ createdAt: 1 })
    .lean();

  return entries.map(toSafeProfileLink);
};

/**
 * Create a new external coding profile link for the authenticated user.
 */
const addCodingPlatform = async (user, payload = {}, { ipAddress = '' } = {}) => {
  await dropLegacyIndexesIfNeeded();

  const platformName = normalizePlatformName(payload.platformName);
  const profileUrl = validateAndNormalizeProfileUrl(payload.profileUrl);

  const created = await ExternalCodingPlatform.create({
    userId: user._id,
    platformName,
    profileUrl
  });

  await auditService.recordAuditEvent({
    actorId: user._id,
    targetUserId: user._id,
    action: 'profile.coding_platform.created',
    ipAddress,
    status: 'SUCCESS',
    metadata: {
      profileLinkId: created._id.toString(),
      platformName: created.platformName
    }
  });

  return toSafeProfileLink(created.toJSON());
};

/**
 * Update an existing external coding profile link (strict ownership enforced).
 */
const updateCodingPlatform = async (user, entryId, payload = {}, { ipAddress = '' } = {}) => {
  if (!mongoose.isValidObjectId(entryId)) {
    throw createHttpError('Invalid profile link ID', 400);
  }

  await migrateLegacyRecords({ userId: user._id });

  const existing = await ExternalCodingPlatform.findById(entryId);
  if (!existing) {
    throw createHttpError('Coding profile link not found', 404);
  }

  if (String(existing.userId) !== String(user._id)) {
    throw createHttpError(
      'Forbidden: you can only modify your own coding profile links',
      403,
      'OWNERSHIP_REQUIRED'
    );
  }

  const nextPlatformName =
    payload.platformName !== undefined
      ? normalizePlatformName(payload.platformName)
      : existing.platformName;
  const nextProfileUrl =
    payload.profileUrl !== undefined
      ? validateAndNormalizeProfileUrl(payload.profileUrl)
      : existing.profileUrl;

  existing.platformName = nextPlatformName;
  existing.profileUrl = nextProfileUrl;

  await existing.save();

  await auditService.recordAuditEvent({
    actorId: user._id,
    targetUserId: user._id,
    action: 'profile.coding_platform.updated',
    ipAddress,
    status: 'SUCCESS',
    metadata: {
      profileLinkId: existing._id.toString(),
      platformName: existing.platformName
    }
  });

  return toSafeProfileLink(existing.toJSON());
};

/**
 * Remove an external coding profile link (strict ownership enforced).
 */
const removeCodingPlatform = async (user, entryId, { ipAddress = '' } = {}) => {
  if (!mongoose.isValidObjectId(entryId)) {
    throw createHttpError('Invalid profile link ID', 400);
  }

  const existing = await ExternalCodingPlatform.findById(entryId);
  if (!existing) {
    throw createHttpError('Coding profile link not found', 404);
  }

  if (String(existing.userId) !== String(user._id)) {
    throw createHttpError(
      'Forbidden: you can only remove your own coding profile links',
      403,
      'OWNERSHIP_REQUIRED'
    );
  }

  await ExternalCodingPlatform.deleteOne({ _id: existing._id });

  await auditService.recordAuditEvent({
    actorId: user._id,
    targetUserId: user._id,
    action: 'profile.coding_platform.deleted',
    ipAddress,
    status: 'SUCCESS',
    metadata: {
      profileLinkId: existing._id.toString(),
      platformName: existing.platformName
    }
  });

  return { id: existing._id.toString(), removed: true };
};

/**
 * Retrieve coding profile links for a target user strictly enforcing Career Passport
 * visibility, RBAC permissions, and institution tenant isolation.
 *
 * Authorization policy:
 * - Profile owner: always authorized to view their own links.
 * - Platform staff with `career:view_talent_pool` (PLATFORM_SUPER_ADMIN / PLATFORM_ADMIN):
 *   authorized to view active learners' Career Passport links.
 * - Institution staff with `career:view_talent_pool` in a SHARED ACTIVE institution
 *   (strict tenant isolation): authorized to view active members of their institution only.
 * - All other viewers (other students, individual users, cross-tenant staff, platform support):
 *   strictly denied with 403 Forbidden (private profiles are never exposed).
 */
const listVisibleCodingPlatformsForUser = async (targetUserId, requester) => {
  if (!mongoose.isValidObjectId(targetUserId)) {
    throw createHttpError('Invalid user ID', 400);
  }
  if (!requester || !requester._id) {
    throw createHttpError('Authentication required', 401);
  }

  const targetUser = await User.findById(targetUserId)
    .select('_id name status')
    .lean();

  if (!targetUser) {
    throw createHttpError('User not found', 404);
  }

  // Profile owner always sees their own coding profiles
  if (String(requester._id) === String(targetUser._id)) {
    return listMyCodingPlatforms(targetUser._id);
  }

  // Check platform-level Career Passport talent-pool authorization
  let isAuthorizedViewer = await rbacService.hasPermission(
    requester,
    PERMISSIONS.CAREER_VIEW_TALENT_POOL
  );

  // Otherwise check institution-scoped Career Passport authorization within a SHARED active tenant
  if (!isAuthorizedViewer) {
    const [requesterMemberships, targetMemberships] = await Promise.all([
      InstitutionMembership.find({ userId: requester._id, status: 'ACTIVE' }).lean(),
      InstitutionMembership.find({ userId: targetUser._id, status: 'ACTIVE' }).lean()
    ]);

    const targetInstSet = new Set(targetMemberships.map((m) => m.institutionId.toString()));
    const sharedInstIds = requesterMemberships
      .map((m) => m.institutionId.toString())
      .filter((id) => targetInstSet.has(id));

    for (const instId of sharedInstIds) {
      const hasInstPermission = await rbacService.hasPermission(
        requester,
        PERMISSIONS.CAREER_VIEW_TALENT_POOL,
        { institutionId: instId }
      );
      if (hasInstPermission) {
        isAuthorizedViewer = true;
        break;
      }
    }
  }

  if (!isAuthorizedViewer) {
    throw createHttpError(
      'Forbidden: you are not authorized to view this user’s coding profiles',
      403,
      'PROFILE_VISIBILITY_FORBIDDEN'
    );
  }

  // Never expose suspended or deactivated profiles to external viewers
  if (targetUser.status !== 'ACTIVE') {
    return [];
  }

  await migrateLegacyRecords({ userId: targetUser._id });

  const entries = await ExternalCodingPlatform.find({ userId: targetUser._id })
    .sort({ createdAt: 1 })
    .lean();

  return entries.map(toSafeProfileLink);
};

module.exports = {
  normalizePlatformName,
  validateAndNormalizeProfileUrl,
  deriveLegacyPlatformName,
  migrateLegacyRecords,
  resetMigrationStateForTest,
  listMyCodingPlatforms,
  addCodingPlatform,
  updateCodingPlatform,
  removeCodingPlatform,
  listVisibleCodingPlatformsForUser
};
