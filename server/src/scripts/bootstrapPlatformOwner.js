/**
 * CLI Entrypoint: Secure Platform Owner Bootstrap
 *
 * Usage:
 *   PLATFORM_OWNER_EMAIL=founder@institution.edu node src/scripts/bootstrapPlatformOwner.js
 */

const mongoose = require('mongoose');
const dotenv = require('dotenv');
const path = require('path');

dotenv.config({ path: path.resolve(__dirname, '../../../.env') });
dotenv.config();

const { bootstrapPlatformOwner } = require('../modules/rbac/bootstrapOwner');

const run = async () => {
  let exitCode = 0;
  const mongoUri = process.env.MONGODB_URI;

  try {
    if (!mongoUri) {
      throw new Error('Missing MONGODB_URI environment variable.');
    }

    await mongoose.connect(mongoUri, { serverSelectionTimeoutMS: 10000 });
    await bootstrapPlatformOwner({
      ownerEmail: process.env.PLATFORM_OWNER_EMAIL,
      actorLabel: 'CLI:bootstrapPlatformOwner',
      logger: console
    });
  } catch (err) {
    console.error('[RBAC Bootstrap Error]', err.message);
    exitCode = 1;
  } finally {
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }
    process.exit(exitCode);
  }
};

run();
