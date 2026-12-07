const mongoose = require('mongoose');

/**
 * Execute work inside a MongoDB transaction when supported (replica set / Atlas),
 * falling back cleanly to direct execution only when transactions are unsupported
 * by a standalone local topology.
 */
const runInTransaction = async (fn) => {
  if (mongoose.connection.readyState !== 1) {
    return fn(null);
  }
  const session = await mongoose.startSession();
  try {
    let result;
    await session.withTransaction(async () => {
      result = await fn(session);
    });
    return result;
  } catch (err) {
    const msg = String(err?.message || '');
    const isUnsupported =
      err?.code === 20 ||
      msg.includes('Transaction numbers are only allowed on a replica set member or mongos') ||
      msg.includes('replica set');
    if (isUnsupported) {
      return fn(null);
    }
    throw err;
  } finally {
    await session.endSession();
  }
};

const sessionOpts = (session) => (session ? { session } : {});

const createHttpError = (message, statusCode = 400, code = null) => {
  const err = new Error(message);
  err.statusCode = statusCode;
  if (code) err.code = code;
  return err;
};

const safeHttpUrl = (value, maxLen = 400) => {
  if (typeof value !== 'string') return '';
  const trimmed = value.trim().slice(0, maxLen);
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:' ? parsed.toString() : '';
  } catch {
    return '';
  }
};

module.exports = {
  runInTransaction,
  sessionOpts,
  createHttpError,
  safeHttpUrl
};
