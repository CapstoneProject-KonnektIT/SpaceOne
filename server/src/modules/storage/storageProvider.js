const fs = require('fs');
const path = require('path');

const DEFAULT_UPLOAD_ROOT = path.resolve(__dirname, '../../../uploads');

const normalizeStorageKey = (rawKey) => {
  const clean = String(rawKey || '')
    .replace(/\\/g, '/')
    .replace(/^\/+/, '')
    .trim();
  if (!clean || clean.includes('..') || clean.includes('\0')) {
    const err = new Error('Invalid object storage key');
    err.statusCode = 400;
    throw err;
  }
  return clean;
};

const resolveSafePath = (rootDir, rawKey) => {
  const key = normalizeStorageKey(rawKey);
  const resolvedRoot = path.resolve(rootDir);
  const fullPath = path.resolve(resolvedRoot, key);
  if (!fullPath.startsWith(`${resolvedRoot}${path.sep}`)) {
    const err = new Error('Forbidden object storage path traversal');
    err.statusCode = 403;
    throw err;
  }
  return { key, fullPath };
};

/**
 * Creates a clean object storage abstraction backed by local filesystem storage
 * outside public webroots. Future cloud backends (S3 / R2 / GCS) can implement
 * this exact putObject/getObject/deleteObject/exists interface transparently.
 */
const createLocalStorageProvider = ({ rootDir = DEFAULT_UPLOAD_ROOT } = {}) => {
  const resolvedRoot = path.resolve(rootDir);

  return {
    providerName: 'local',
    rootDir: resolvedRoot,

    async putObject({ key, buffer }) {
      const { key: normalizedKey, fullPath } = resolveSafePath(resolvedRoot, key);
      if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
        const err = new Error('Non-empty file buffer is required');
        err.statusCode = 400;
        throw err;
      }
      await fs.promises.mkdir(path.dirname(fullPath), { recursive: true });
      await fs.promises.writeFile(fullPath, buffer);
      return {
        provider: 'local',
        key: normalizedKey,
        sizeBytes: buffer.length
      };
    },

    async getObject({ key }) {
      const { fullPath } = resolveSafePath(resolvedRoot, key);
      try {
        return await fs.promises.readFile(fullPath);
      } catch {
        const err = new Error('Object not found in storage');
        err.statusCode = 404;
        throw err;
      }
    },

    async deleteObject({ key }) {
      const { fullPath } = resolveSafePath(resolvedRoot, key);
      try {
        await fs.promises.unlink(fullPath);
        return { deleted: true };
      } catch (err) {
        if (err && err.code === 'ENOENT') {
          return { deleted: false };
        }
        throw err;
      }
    },

    async exists({ key }) {
      const { fullPath } = resolveSafePath(resolvedRoot, key);
      try {
        await fs.promises.access(fullPath);
        return true;
      } catch {
        return false;
      }
    },

    async statObject({ key }) {
      const { fullPath } = resolveSafePath(resolvedRoot, key);
      try {
        const stats = await fs.promises.stat(fullPath);
        return { exists: true, sizeBytes: stats.size };
      } catch {
        return { exists: false, sizeBytes: 0 };
      }
    }
  };
};

let defaultProvider = null;

const getStorageProvider = () => {
  if (!defaultProvider) {
    const configuredRoot = process.env.STORAGE_UPLOAD_ROOT
      ? path.resolve(process.env.STORAGE_UPLOAD_ROOT)
      : DEFAULT_UPLOAD_ROOT;
    defaultProvider = createLocalStorageProvider({ rootDir: configuredRoot });
  }
  return defaultProvider;
};

const registerStorageProvider = (provider) => {
  if (
    !provider ||
    typeof provider.putObject !== 'function' ||
    typeof provider.getObject !== 'function' ||
    typeof provider.deleteObject !== 'function'
  ) {
    throw new Error('Custom storage provider must implement putObject, getObject, and deleteObject');
  }
  defaultProvider = provider;
  return defaultProvider;
};

const resetStorageProvider = () => {
  defaultProvider = null;
};

module.exports = {
  createLocalStorageProvider,
  getStorageProvider,
  registerStorageProvider,
  resetStorageProvider,
  normalizeStorageKey,
  DEFAULT_UPLOAD_ROOT
};
