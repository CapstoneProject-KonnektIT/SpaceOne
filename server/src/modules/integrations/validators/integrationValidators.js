/**
 * Integration Request Validators
 */

const { PROVIDERS, VISIBILITY_VALUES, createHttpError } = require('../utils/provenance');
const { normalizeTimeZone } = require('../utils/activityCalendarBuilder');

const validateProviderParam = (provider) => {
  const clean = String(provider || '').trim().toLowerCase();
  if (!Object.values(PROVIDERS).includes(clean)) {
    throw createHttpError(`Unsupported integration provider: ${provider}`, 400, 'UNSUPPORTED_PROVIDER');
  }
  return clean;
};

const validateVisibilityBody = (body = {}) => {
  const visibility = String(body.visibility || '').trim().toUpperCase();
  if (!VISIBILITY_VALUES.includes(visibility)) {
    throw createHttpError(
      `Invalid visibility. Allowed values: ${VISIBILITY_VALUES.join(', ')}`,
      400,
      'INVALID_VISIBILITY'
    );
  }
  return visibility;
};

const validateCodeforcesConnectBody = (body = {}) => {
  const username = String(body.username || body.handle || '').trim();
  if (!username) {
    throw createHttpError('Codeforces handle is required', 400, 'CODEFORCES_HANDLE_REQUIRED');
  }
  return username;
};

const validateSelectedReposBody = (body = {}) => {
  const repoIds = body.repoIds;
  if (!Array.isArray(repoIds)) {
    throw createHttpError('repoIds must be an array of repository IDs or names', 400, 'INVALID_REPO_SELECTION');
  }
  return repoIds.map((id) => String(id).trim()).filter(Boolean).slice(0, 6);
};

const validateCalendarQuery = (query = {}, { minYear = 2008 } = {}) => {
  const rawYear = query.year === undefined || query.year === null ? '' : String(query.year).trim();
  const refresh = query.refresh === 'true' || query.refresh === '1' || query.refresh === true;
  const timeZone = normalizeTimeZone(query.tz);

  if (!rawYear || rawYear.toLowerCase() === 'last') {
    return { year: null, refresh, timeZone };
  }

  if (!/^\d{4}$/.test(rawYear)) {
    throw createHttpError('year must be a 4-digit calendar year or "last"', 400, 'INVALID_YEAR');
  }

  const yearNum = Number(rawYear);
  const maxYear = new Date().getUTCFullYear();
  if (!Number.isInteger(yearNum) || yearNum < minYear || yearNum > maxYear) {
    throw createHttpError(`year must be between ${minYear} and ${maxYear}`, 400, 'INVALID_YEAR');
  }

  return { year: yearNum, refresh, timeZone };
};

const validateGitHubContributionsQuery = (query = {}) => validateCalendarQuery(query, { minYear: 2008 });

module.exports = {
  validateProviderParam,
  validateVisibilityBody,
  validateCodeforcesConnectBody,
  validateSelectedReposBody,
  validateCalendarQuery,
  validateGitHubContributionsQuery
};
