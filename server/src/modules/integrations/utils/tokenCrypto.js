/**
 * Symmetric AES-256-GCM Encryption Helper for Server-Side OAuth Tokens
 *
 * Ensures third-party access/refresh tokens are encrypted at rest in MongoDB
 * and never returned to clients or serialized in logs.
 */

const crypto = require('crypto');

const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH = 12;

const deriveEncryptionKey = () => {
  const rawSecret =
    process.env.INTEGRATIONS_ENCRYPTION_KEY ||
    process.env.JWT_ACCESS_SECRET ||
    'dev-spaceone-integration-key-32-chars';
  return crypto.createHash('sha256').update(String(rawSecret)).digest();
};

const encryptSecret = (plaintext) => {
  if (!plaintext || typeof plaintext !== 'string') return '';
  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv(ALGORITHM, deriveEncryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('base64')}:${tag.toString('base64')}:${encrypted.toString('base64')}`;
};

const decryptSecret = (ciphertext) => {
  if (!ciphertext || typeof ciphertext !== 'string') return '';
  const parts = ciphertext.split(':');
  if (parts.length !== 3) return '';
  try {
    const [ivB64, tagB64, dataB64] = parts;
    const decipher = crypto.createDecipheriv(
      ALGORITHM,
      deriveEncryptionKey(),
      Buffer.from(ivB64, 'base64')
    );
    decipher.setAuthTag(Buffer.from(tagB64, 'base64'));
    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(dataB64, 'base64')),
      decipher.final()
    ]);
    return decrypted.toString('utf8');
  } catch {
    return '';
  }
};

module.exports = {
  encryptSecret,
  decryptSecret
};
