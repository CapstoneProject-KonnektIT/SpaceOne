const fs = require('fs');
const path = require('path');
const dotenv = require('dotenv');

const readEnvTestMongoUri = () => {
  if (process.env.TEST_MONGODB_URI) {
    return process.env.TEST_MONGODB_URI.trim();
  }

  const candidatePaths = [
    path.resolve(__dirname, '../../../.env'),
    path.resolve(__dirname, '../../.env')
  ];

  for (const envPath of candidatePaths) {
    if (fs.existsSync(envPath)) {
      const parsed = dotenv.parse(fs.readFileSync(envPath));
      if (parsed.TEST_MONGODB_URI && parsed.TEST_MONGODB_URI.trim()) {
        return parsed.TEST_MONGODB_URI.trim();
      }
    }
  }

  return '';
};

/**
 * Resolves an isolated per-suite MongoDB URI so concurrent `node --test`
 * workers never drop or mutate each other's test collections, while
 * preserving Atlas query parameters (`?retryWrites=true&w=majority`).
 */
const resolveTestDbUri = (suiteSuffix) => {
  const raw = readEnvTestMongoUri();
  if (!raw) {
    return `mongodb://localhost:27017/spaceone_${suiteSuffix}_test`;
  }

  const qIdx = raw.indexOf('?');
  const base = qIdx >= 0 ? raw.slice(0, qIdx) : raw;
  const query = qIdx >= 0 ? raw.slice(qIdx) : '';
  const trimmedBase = base.replace(/\/+$/, '');

  const schemeEnd = trimmedBase.indexOf('://');
  const lastSlash = trimmedBase.lastIndexOf('/');
  const hasDbName = lastSlash > (schemeEnd >= 0 ? schemeEnd + 2 : 0);

  const dbName = hasDbName ? trimmedBase.slice(lastSlash + 1) : 'spaceone_test';
  const hostPrefix = hasDbName ? trimmedBase.slice(0, lastSlash) : trimmedBase;

  const safeDb = dbName.includes('test')
    ? `${dbName}_${suiteSuffix}`
    : `${dbName}_test_${suiteSuffix}`;

  return `${hostPrefix}/${safeDb}${query}`;
};

module.exports = {
  resolveTestDbUri
};
