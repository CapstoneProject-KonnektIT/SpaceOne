/**
 * External Coding Profile Links — Client Validation & Safe URL Helpers
 *
 * Pure free-text platform name + safe HTTP/HTTPS URL helpers.
 * No predefined platform list, no iframe embedding, no external scraping.
 */

const UNSAFE_HTML_CHARS_REGEX = /[<>`"\\]/;

const hasControlChars = (value) => {
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if (code <= 31 || code === 127) return true;
  }
  return false;
};

/**
 * Checks whether a URL is a safe http:// or https:// link suitable for <a href>.
 */
export const isSafeExternalUrl = (rawUrl) => {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) return false;
  try {
    const parsed = new URL(rawUrl.trim());
    return (
      (parsed.protocol === 'https:' || parsed.protocol === 'http:') &&
      Boolean(parsed.hostname) &&
      parsed.hostname.includes('.') &&
      !parsed.username &&
      !parsed.password
    );
  } catch {
    return false;
  }
};

/**
 * Formats an external URL cleanly for display (strips protocol & trailing slash).
 */
export const formatDisplayUrl = (rawUrl = '') => {
  const trimmed = String(rawUrl || '').trim();
  return trimmed.replace(/^https?:\/\//i, '').replace(/\/+$/, '');
};

/**
 * Validates the two required fields for an external coding profile link:
 * 1. platformName (free-text)
 * 2. profileUrl (safe http:// or https:// URL)
 */
export const validateCodingProfileLink = ({ platformName = '', profileUrl = '' } = {}) => {
  const errors = {};

  const cleanName = typeof platformName === 'string' ? platformName.trim() : '';
  if (!cleanName) {
    errors.platformName = 'Platform name is required.';
  } else if (cleanName.length > 80) {
    errors.platformName = 'Platform name cannot exceed 80 characters.';
  } else if (UNSAFE_HTML_CHARS_REGEX.test(cleanName) || hasControlChars(cleanName)) {
    errors.platformName = 'Platform name contains invalid characters.';
  }

  const cleanUrl = typeof profileUrl === 'string' ? profileUrl.trim() : '';
  let normalizedUrl = cleanUrl;
  if (!cleanUrl) {
    errors.profileUrl = 'Profile URL is required.';
  } else if (
    cleanUrl.length > 500 ||
    UNSAFE_HTML_CHARS_REGEX.test(cleanUrl) ||
    hasControlChars(cleanUrl)
  ) {
    errors.profileUrl = 'Profile URL contains invalid characters or exceeds 500 characters.';
  } else {
    try {
      const parsed = new URL(cleanUrl);
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
        errors.profileUrl = 'Only HTTP and HTTPS links are allowed.';
      } else if (!parsed.hostname || !parsed.hostname.includes('.')) {
        errors.profileUrl = 'Please enter a valid domain name (for example, https://example.com/profile).';
      } else if (parsed.username || parsed.password) {
        errors.profileUrl = 'Profile URL must not include embedded credentials.';
      } else {
        normalizedUrl = parsed.toString();
      }
    } catch {
      errors.profileUrl = 'Please enter a valid URL starting with https:// or http://.';
    }
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
    normalized: {
      platformName: cleanName,
      profileUrl: normalizedUrl
    }
  };
};
