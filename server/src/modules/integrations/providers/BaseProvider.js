/**
 * Base Integration Provider Contract
 *
 * Every external provider adapter extends BaseProvider and implements its normalized
 * lifecycle methods so IntegrationService and Controllers remain provider-agnostic.
 */

const { createHttpError } = require('../utils/provenance');

class BaseProvider {
  constructor(meta = {}) {
    this.id = meta.id;
    this.displayName = meta.displayName || meta.id;
    this.connectionMethod = meta.connectionMethod;
    this.defaultProvenance = meta.defaultProvenance;
    this.supportsAutoSync = Boolean(meta.supportsAutoSync);
  }

  getAvailability() {
    return {
      id: this.id,
      displayName: this.displayName,
      connectionMethod: this.connectionMethod,
      defaultProvenance: this.defaultProvenance,
      supportsAutoSync: this.supportsAutoSync,
      configured: true,
      status: 'READY'
    };
  }

  async connect() {
    throw createHttpError(`connect() not implemented for provider ${this.id}`, 501, 'NOT_IMPLEMENTED');
  }

  async disconnect() {
    return { disconnected: true };
  }

  async verifyOwnership() {
    throw createHttpError(`verifyOwnership() not supported for provider ${this.id}`, 400, 'VERIFICATION_UNSUPPORTED');
  }

  async fetchProfile() {
    throw createHttpError(`fetchProfile() not implemented for provider ${this.id}`, 501, 'NOT_IMPLEMENTED');
  }

  async fetchStats() {
    throw createHttpError(`fetchStats() not implemented for provider ${this.id}`, 501, 'NOT_IMPLEMENTED');
  }

  normalizeData({ connection, rawProfile, rawStats }) {
    return {
      provider: this.id,
      username: connection?.username || rawProfile?.username || '',
      profileUrl: connection?.profileUrl || rawProfile?.profileUrl || '',
      metrics: rawStats || {},
      skills: [],
      repositories: [],
      source: this.displayName,
      collectionMethod: this.defaultProvenance,
      capturedAt: new Date()
    };
  }

  async syncProfile() {
    throw createHttpError(`syncProfile() not supported for provider ${this.id}`, 400, 'SYNC_UNSUPPORTED');
  }
}

module.exports = BaseProvider;
