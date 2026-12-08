/**
 * Centralized Integration Provider Registry
 *
 * Allows registering new external platform providers cleanly without modifying controllers.
 */

const { PROVIDERS, createHttpError } = require('../utils/provenance');
const githubProvider = require('./github/githubProvider');
const codeforcesProvider = require('./codeforces/codeforcesProvider');
const linkedinProvider = require('./linkedin/linkedinProvider');
const { manualProviders } = require('./manual/manualProvider');

const registry = new Map();

const registerProvider = (adapter) => {
  if (!adapter || !adapter.id) {
    throw new Error('Provider adapter must expose an id');
  }
  registry.set(String(adapter.id).toLowerCase(), adapter);
};

registerProvider(githubProvider);
registerProvider(codeforcesProvider);
registerProvider(linkedinProvider);
registerProvider(manualProviders[PROVIDERS.LEETCODE]);
registerProvider(manualProviders[PROVIDERS.CODECHEF]);
registerProvider(manualProviders[PROVIDERS.HACKERRANK]);

const getProvider = (providerId) => {
  const key = String(providerId || '').trim().toLowerCase();
  const adapter = registry.get(key);
  if (!adapter) {
    throw createHttpError(`Unsupported integration provider: ${providerId}`, 400, 'UNSUPPORTED_PROVIDER');
  }
  return adapter;
};

const listProviders = () => Array.from(registry.values());

const getProviderCatalog = () => listProviders().map((provider) => provider.getAvailability());

module.exports = {
  registerProvider,
  getProvider,
  listProviders,
  getProviderCatalog
};
