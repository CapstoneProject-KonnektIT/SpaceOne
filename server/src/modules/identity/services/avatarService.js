/**
 * Profile Picture (Avatar) Upload, Retrieval & Cleanup Service
 *
 * Stores validated PNG/JPEG/WEBP images via storageProvider outside webroots
 * and cleans up replaced or deleted avatar objects automatically.
 */

const path = require('path');
const crypto = require('crypto');
const User = require('../models/User');
const auditService = require('../../rbac/auditService');
const { getStorageProvider } = require('../../storage/storageProvider');

const MAX_AVATAR_BYTES = 2 * 1024 * 1024; // 2 MB
const AVATAR_ID_REGEX = /^[a-f0-9-]{16,80}$/i;

const EXT_TO_MIME = new Map([
  ['.png', 'image/png'],
  ['.jpg', 'image/jpeg'],
  ['.jpeg', 'image/jpeg'],
  ['.webp', 'image/webp']
]);

const MIME_TO_EXT = new Map([
  ['image/png', '.png'],
  ['image/jpeg', '.jpg'],
  ['image/jpg', '.jpg'],
  ['image/webp', '.webp']
]);

const createHttpError = (message, statusCode) => {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
};

/**
 * Validate binary magic bytes so disguised SVGs/HTML/executables cannot be stored as avatars.
 */
const hasValidImageMagicBytes = (buf, ext) => {
  if (!Buffer.isBuffer(buf) || buf.length < 12) return false;
  if (ext === '.png') {
    return (
      buf[0] === 0x89 &&
      buf[1] === 0x50 &&
      buf[2] === 0x4e &&
      buf[3] === 0x47 &&
      buf[4] === 0x0d &&
      buf[5] === 0x0a &&
      buf[6] === 0x1a &&
      buf[7] === 0x0a
    );
  }
  if (ext === '.jpg' || ext === '.jpeg') {
    return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  }
  if (ext === '.webp') {
    return (
      buf.slice(0, 4).toString('ascii') === 'RIFF' &&
      buf.slice(8, 12).toString('ascii') === 'WEBP'
    );
  }
  return false;
};

const safeDeleteStorageKey = async (storage, key) => {
  if (!key) return false;
  try {
    const res = await storage.deleteObject({ key });
    return Boolean(res?.deleted);
  } catch {
    return false;
  }
};

/**
 * Upload or replace a user's profile picture and clean up the prior avatar asset.
 */
const uploadAvatar = async ({
  userId,
  fileName = 'avatar.png',
  mimeType = '',
  contentBase64 = '',
  ipAddress = ''
}) => {
  if (!userId) {
    throw createHttpError('Authentication required', 401);
  }

  const cleanMime = String(mimeType || '').toLowerCase().split(';')[0].trim();
  if (cleanMime.includes('svg')) {
    throw createHttpError('SVG images are not permitted for profile pictures; use PNG, JPEG, or WEBP', 400);
  }

  const rawExt = path.extname(String(fileName || '')).toLowerCase();
  if (rawExt === '.svg' || rawExt === '.svgz' || rawExt === '.html') {
    throw createHttpError('SVG images are not permitted for profile pictures; use PNG, JPEG, or WEBP', 400);
  }

  const ext = MIME_TO_EXT.get(cleanMime) || (EXT_TO_MIME.has(rawExt) ? (rawExt === '.jpeg' ? '.jpg' : rawExt) : '');
  if (!ext || !EXT_TO_MIME.has(ext)) {
    throw createHttpError('Only PNG, JPEG, or WEBP profile pictures are supported', 400);
  }

  const dataUriPrefixMatch = String(contentBase64 || '').match(/^data:([^;]+);base64,/i);
  if (dataUriPrefixMatch && String(dataUriPrefixMatch[1]).toLowerCase().includes('svg')) {
    throw createHttpError('SVG images are not permitted for profile pictures; use PNG, JPEG, or WEBP', 400);
  }

  const base64Body = String(contentBase64 || '').replace(/^data:[^;]+;base64,/i, '').trim();
  if (!base64Body) {
    throw createHttpError('Profile picture image data is required', 400);
  }

  const buffer = Buffer.from(base64Body, 'base64');
  if (!buffer.length || buffer.length > MAX_AVATAR_BYTES) {
    throw createHttpError('Profile picture size must be between 1 byte and 2 MB', 400);
  }

  if (!hasValidImageMagicBytes(buffer, ext)) {
    throw createHttpError(`Invalid ${ext.slice(1).toUpperCase()} image file signature`, 400);
  }

  const user = await User.findById(userId);
  if (!user) {
    throw createHttpError('User not found', 404);
  }

  const previousKey = user.avatarStorageKey || '';
  const storage = getStorageProvider();
  const avatarId = crypto.randomUUID();
  const storageKey = `avatars/${String(user._id)}/${avatarId}${ext}`;
  const stored = await storage.putObject({
    key: storageKey,
    buffer,
    contentType: EXT_TO_MIME.get(ext)
  });

  const avatarUrl = `/api/v1/users/avatars/${avatarId}`;
  user.avatarUrl = avatarUrl;
  user.avatarStorageKey = stored.key;
  await user.save();

  if (previousKey && previousKey !== stored.key) {
    await safeDeleteStorageKey(storage, previousKey);
  }

  await auditService.recordAuditEvent({
    actorId: user._id,
    targetEntityType: 'User',
    targetEntityId: user._id.toString(),
    action: 'user.avatar.uploaded',
    ipAddress,
    status: 'SUCCESS',
    metadata: {
      avatarId,
      sizeBytes: buffer.length,
      mimeType: EXT_TO_MIME.get(ext),
      cleanedPrevious: Boolean(previousKey && previousKey !== stored.key)
    }
  });

  return { user, avatarUrl };
};

/**
 * Remove a user's current profile picture and delete its underlying object if stored internally.
 */
const deleteAvatar = async ({ userId, ipAddress = '' }) => {
  if (!userId) {
    throw createHttpError('Authentication required', 401);
  }

  const user = await User.findById(userId);
  if (!user) {
    throw createHttpError('User not found', 404);
  }

  const previousKey = user.avatarStorageKey || '';
  const hadAvatar = Boolean(user.avatarUrl || previousKey);

  user.avatarUrl = '';
  user.avatarStorageKey = '';
  await user.save();

  const storage = getStorageProvider();
  const cleanedFromStorage = previousKey ? await safeDeleteStorageKey(storage, previousKey) : false;

  await auditService.recordAuditEvent({
    actorId: user._id,
    targetEntityType: 'User',
    targetEntityId: user._id.toString(),
    action: 'user.avatar.removed',
    ipAddress,
    status: 'SUCCESS',
    metadata: {
      removed: hadAvatar,
      cleanedFromStorage
    }
  });

  return { user, removed: hadAvatar };
};

/**
 * Retrieve an uploaded profile picture buffer by avatarId for safe public delivery.
 */
const getAvatarFile = async ({ avatarId }) => {
  const cleanId = String(avatarId || '').trim();
  if (!AVATAR_ID_REGEX.test(cleanId)) {
    throw createHttpError('Invalid avatar identifier', 400);
  }

  const user = await User.findOne({ avatarUrl: `/api/v1/users/avatars/${cleanId}` })
    .select('_id avatarStorageKey')
    .lean();

  if (!user || !user.avatarStorageKey) {
    throw createHttpError('Avatar not found', 404);
  }

  const ext = path.extname(user.avatarStorageKey).toLowerCase();
  const contentType = EXT_TO_MIME.get(ext) || 'image/png';
  const storage = getStorageProvider();
  const buffer = await storage.getObject({ key: user.avatarStorageKey });

  return { buffer, contentType };
};

module.exports = {
  uploadAvatar,
  deleteAvatar,
  getAvatarFile,
  MAX_AVATAR_BYTES
};
