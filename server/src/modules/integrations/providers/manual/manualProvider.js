/**
 * Manual Profile Link Provider (LeetCode, CodeChef, HackerRank)
 *
 * Strictly forbids scraping, undocumented endpoints, credential collection, or claiming live sync.
 * Validates domains & public HTTPS URLs, stores user-provided links, and tags optional manual stats
 * transparently as USER_REPORTED.
 */

const BaseProvider = require('../BaseProvider');
const {
  PROVIDERS,
  PROVENANCE,
  CONNECTION_METHODS,
  OWNERSHIP_STATUS,
  SYNC_STATUS,
  createHttpError
} = require('../../utils/provenance');
const { validateManualProfileInput } = require('../../utils/urlValidator');

class ManualProfileProvider extends BaseProvider {
  constructor(providerId, displayName) {
    super({
      id: providerId,
      displayName,
      connectionMethod: CONNECTION_METHODS.MANUAL_URL,
      defaultProvenance: PROVENANCE.USER_PROVIDED,
      supportsAutoSync: false
    });
  }

  getAvailability() {
    return {
      ...super.getAvailability(),
      configured: true,
      status: 'READY_MANUAL_ONLY',
      limitations: [
        `${this.displayName} is linked manually without scraping or undocumented APIs.`,
        'No live automatic statistics sync is performed; optional stats are labeled USER_REPORTED.'
      ]
    };
  }

  async connect({ username = '', profileUrl = '', manualStats = null }) {
    const validated = validateManualProfileInput({
      provider: this.id,
      username,
      profileUrl
    });

    const cleanManualStats = manualStats && typeof manualStats === 'object'
      ? {
          reportedSolvedCount:
            manualStats.reportedSolvedCount !== undefined && manualStats.reportedSolvedCount !== null && manualStats.reportedSolvedCount !== ''
              ? Math.max(0, Math.min(50000, Number(manualStats.reportedSolvedCount) || 0))
              : null,
          reportedRating:
            manualStats.reportedRating !== undefined && manualStats.reportedRating !== null && manualStats.reportedRating !== ''
              ? Math.max(0, Math.min(10000, Number(manualStats.reportedRating) || 0))
              : null,
          notes: String(manualStats.notes || '').trim().slice(0, 400),
          updatedAt: new Date(),
          provenance: PROVENANCE.USER_REPORTED
        }
      : {
          reportedSolvedCount: null,
          reportedRating: null,
          notes: '',
          updatedAt: null,
          provenance: PROVENANCE.USER_REPORTED
        };

    return {
      username: validated.username,
      profileUrl: validated.profileUrl,
      ownershipStatus: OWNERSHIP_STATUS.UNVERIFIED,
      syncStatus: SYNC_STATUS.MANUAL_ONLY,
      manualStats: cleanManualStats
    };
  }

  normalizeData({ connection }) {
    const stats = connection?.manualStats || {};
    const hasReported =
      stats.reportedSolvedCount !== null && stats.reportedSolvedCount !== undefined ||
      stats.reportedRating !== null && stats.reportedRating !== undefined;

    return {
      provider: this.id,
      username: connection?.username || '',
      profileUrl: connection?.profileUrl || '',
      metrics: {
        mode: 'MANUAL_LINK_ONLY',
        verified: false,
        manualStats: hasReported
          ? {
              reportedSolvedCount: stats.reportedSolvedCount ?? null,
              reportedRating: stats.reportedRating ?? null,
              notes: stats.notes || '',
              updatedAt: stats.updatedAt || connection?.updatedAt || null,
              provenance: PROVENANCE.USER_REPORTED
            }
          : null,
        limitations: [
          'Manually linked profile URL; statistics are not automatically synchronized or verified.'
        ],
        provenance: hasReported ? PROVENANCE.USER_REPORTED : PROVENANCE.USER_PROVIDED
      },
      skills: [],
      repositories: [],
      source: `${this.displayName} (Manual Profile)`,
      collectionMethod: hasReported ? PROVENANCE.USER_REPORTED : PROVENANCE.USER_PROVIDED,
      capturedAt: new Date()
    };
  }

  async syncProfile() {
    throw createHttpError(
      `${this.displayName} is a manual profile integration without automatic live sync.`,
      400,
      'MANUAL_SYNC_UNSUPPORTED'
    );
  }
}

const manualProviders = {
  [PROVIDERS.LEETCODE]: new ManualProfileProvider(PROVIDERS.LEETCODE, 'LeetCode'),
  [PROVIDERS.CODECHEF]: new ManualProfileProvider(PROVIDERS.CODECHEF, 'CodeChef'),
  [PROVIDERS.HACKERRANK]: new ManualProfileProvider(PROVIDERS.HACKERRANK, 'HackerRank')
};

module.exports = {
  ManualProfileProvider,
  manualProviders
};
