/**
 * Client-Side Integration Validation & Provenance Formatting Utilities
 */

export const MANUAL_HOST_MAP = {
  leetcode: ['leetcode.com', 'www.leetcode.com'],
  codechef: ['codechef.com', 'www.codechef.com'],
  hackerrank: ['hackerrank.com', 'www.hackerrank.com']
};

export const PROVENANCE_LABELS = {
  OFFICIAL_API: 'Official API',
  OAUTH_PROFILE: 'OAuth Profile',
  USER_PROVIDED: 'User Provided',
  USER_REPORTED: 'User Reported',
  SPACEONE_INTERNAL: 'SpaceOne Verified'
};

export const OWNERSHIP_LABELS = {
  VERIFIED_OAUTH: 'Verified (OAuth)',
  VERIFIED_CHALLENGE: 'Verified (Challenge)',
  PENDING_VERIFICATION: 'Verification Pending',
  UNVERIFIED: 'Unverified'
};

export const formatProvenanceLabel = (code) => PROVENANCE_LABELS[code] || 'External';

export const formatOwnershipLabel = (code) => OWNERSHIP_LABELS[code] || 'Unverified';

export const validateManualProfileUrlClient = ({ provider, username = '', profileUrl = '' }) => {
  const cleanUser = String(username || '').trim();
  const cleanUrl = String(profileUrl || '').trim();

  if (!cleanUser && !cleanUrl) {
    return { valid: false, message: 'Enter either a username/handle or a public profile URL.' };
  }

  if (cleanUser && !/^[a-zA-Z0-9._-]{2,64}$/.test(cleanUser)) {
    return {
      valid: false,
      message: 'Handle may contain only letters, numbers, dots, underscores, and hyphens (2–64 chars).'
    };
  }

  if (!cleanUrl) {
    return { valid: true, message: '' };
  }

  let parsed;
  try {
    parsed = new URL(cleanUrl);
  } catch {
    return { valid: false, message: 'Please enter a complete URL (for example https://...).' };
  }

  if (!['http:', 'https:'].includes(parsed.protocol)) {
    return { valid: false, message: 'Only HTTP or HTTPS URLs are permitted.' };
  }

  if (parsed.username || parsed.password) {
    return { valid: false, message: 'URLs with embedded credentials are not allowed.' };
  }

  const host = parsed.hostname.toLowerCase();
  const allowedHosts = MANUAL_HOST_MAP[String(provider || '').toLowerCase()] || [];
  if (allowedHosts.length > 0 && !allowedHosts.includes(host)) {
    return {
      valid: false,
      message: `Domain "${host}" is not supported for ${provider}. Allowed: ${allowedHosts.join(', ')}`
    };
  }

  if (parsed.pathname === '/' || parsed.pathname.trim() === '') {
    return { valid: false, message: 'Include your full profile path in the URL.' };
  }

  return { valid: true, message: '' };
};
