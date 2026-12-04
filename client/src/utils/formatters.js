/**
 * SpaceOne — Human-Readable UI Formatters
 *
 * Translates internal enums, role keys, status codes, feature flags,
 * audit actions, and user agents into clean, accessible display text
 * without altering underlying backend contracts or stored data.
 */

const ROLE_LABELS = Object.freeze({
  PLATFORM_SUPER_ADMIN: 'Super Admin',
  PLATFORM_ADMIN: 'Platform Admin',
  PLATFORM_SUPPORT: 'Support',
  INSTITUTION_ADMIN: 'Institution Admin',
  INSTITUTION_TEACHER: 'Teacher',
  INSTITUTION_MODERATOR: 'Moderator',
  RECRUITER_ADMIN: 'Recruiter Admin',
  RECRUITER: 'Recruiter',
  STUDENT: 'Student',
  INDIVIDUAL_USER: 'Learner',
  USER: 'Learner',
  TEACHER: 'Teacher'
});

const STATUS_LABELS = Object.freeze({
  ACTIVE: 'Active',
  INACTIVE: 'Inactive',
  SUSPENDED: 'Suspended',
  DEACTIVATED: 'Deactivated',
  PENDING: 'Pending',
  PENDING_APPROVAL: 'Pending Approval',
  VERIFIED: 'Verified',
  REJECTED: 'Rejected',
  INVITED: 'Invited',
  COMPLETED: 'Completed',
  REMOVED: 'Removed',
  DRAFT: 'Draft',
  PUBLISHED: 'Published',
  CLOSED: 'Closed',
  ARCHIVED: 'Archived',
  CANCELLED: 'Cancelled',
  PRIVATE: 'Private',
  INSTITUTION_ONLY: 'Institution Only',
  RECRUITER_DISCOVERABLE: 'Discoverable',
  SUBMITTED: 'Submitted',
  UNDER_REVIEW: 'Under Review',
  SHORTLISTED: 'Shortlisted',
  INTERVIEW: 'Interview',
  SELECTED: 'Selected',
  WITHDRAWN: 'Withdrawn',
  DISCOVERED: 'Discovered',
  CONTACTED: 'Contacted',
  APPLICATION_RECEIVED: 'Applied',
  SCREENING: 'Screening',
  ACCEPTED: 'Accepted',
  DECLINED: 'Declined',
  REVOKED: 'Revoked',
  INTERNSHIP: 'Internship',
  FULL_TIME: 'Full Time',
  PART_TIME: 'Part Time',
  CONTRACT: 'Contract',
  APPRENTICESHIP: 'Apprenticeship',
  GRADUATE_PROGRAM: 'Graduate Program',
  OTHER: 'Other',
  REMOTE: 'Remote',
  HYBRID: 'Hybrid',
  ON_SITE: 'On-Site',
  CONFIGURED: 'Configured',
  NOT_CONFIGURED: 'Not Configured',
  CONNECTED: 'Connected',
  DISCONNECTED: 'Disconnected',
  SUCCESS: 'Success',
  FAILURE: 'Failed',
  OPEN: 'Open',
  RESERVED: 'Reserved',
  UNCERTAIN: 'Uncertain',
  SETTLED: 'Settled'
});

const FEATURE_FLAG_LABELS = Object.freeze({
  googleOAuthEnabled: 'Google Sign-In',
  githubOAuthEnabled: 'GitHub Sign-In',
  learningEnabled: 'Learning & Courses',
  assessmentsEnabled: 'Assessments & Exams',
  codingArenaEnabled: 'Coding Arena',
  communityEnabled: 'Community',
  hackathonsEnabled: 'Hackathons & Events',
  careerPassportEnabled: 'Career Passport',
  recruitmentEnabled: 'Recruitment & Talent Marketplace',
  aiEnabled: 'SpaceOne Intelligence (AI)'
});

const DETAIL_KEY_LABELS = Object.freeze({
  readyState: 'Connection State',
  dbName: 'Database',
  host: 'Host',
  port: 'Port',
  secure: 'TLS / SSL',
  fromName: 'Sender Name',
  fromEmail: 'Sender Email',
  callbackUrl: 'Callback URL',
  apiUrl: 'API Endpoint',
  monthlyQuota: 'Monthly Quota',
  dailyLimit: 'Daily Limit',
  timezone: 'Timezone',
  provider: 'Provider',
  reason: 'Status Detail'
});

export const formatRoleLabel = (rawRole) => {
  if (!rawRole) return 'Learner';
  const key = String(rawRole).trim().toUpperCase();
  if (ROLE_LABELS[key]) return ROLE_LABELS[key];
  return key
    .toLowerCase()
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
};

export const formatStatusLabel = (rawStatus) => {
  if (!rawStatus) return '—';
  const key = String(rawStatus).trim().toUpperCase();
  if (STATUS_LABELS[key]) return STATUS_LABELS[key];
  return key
    .toLowerCase()
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
};

export const formatAuditAction = (rawAction) => {
  if (!rawAction) return 'System event';
  const parts = String(rawAction)
    .trim()
    .replace(/[_-]+/g, ' ')
    .split('.')
    .filter(Boolean);
  if (parts.length === 0) return 'System event';
  const joined = parts.join(' ');
  return joined.charAt(0).toUpperCase() + joined.slice(1);
};

export const formatFeatureFlagLabel = (key) => {
  if (!key) return '';
  if (FEATURE_FLAG_LABELS[key]) return FEATURE_FLAG_LABELS[key];
  return String(key)
    .replace(/Enabled$/i, '')
    .replace(/([A-Z])/g, ' $1')
    .replace(/^./, (ch) => ch.toUpperCase())
    .trim();
};

export const formatDetailKey = (key) => {
  if (!key) return '';
  if (DETAIL_KEY_LABELS[key]) return DETAIL_KEY_LABELS[key];
  return String(key)
    .replace(/([A-Z])/g, ' $1')
    .replace(/^./, (ch) => ch.toUpperCase())
    .trim();
};

export const formatUserAgent = (ua) => {
  if (!ua || typeof ua !== 'string') return 'Unknown device';
  const s = ua.trim();
  if (!s) return 'Unknown device';

  let browser = 'Browser';
  if (/Edg\//i.test(s)) browser = 'Edge';
  else if (/Chrome\//i.test(s) && !/Chromium/i.test(s)) browser = 'Chrome';
  else if (/Firefox\//i.test(s)) browser = 'Firefox';
  else if (/Safari\//i.test(s) && !/Chrome/i.test(s)) browser = 'Safari';
  else if (/curl|node|superagent|axios/i.test(s)) browser = 'API Client';

  let os = '';
  if (/Windows NT/i.test(s)) os = 'Windows';
  else if (/Mac OS X|Macintosh/i.test(s)) os = 'macOS';
  else if (/Android/i.test(s)) os = 'Android';
  else if (/iPhone|iPad|iOS/i.test(s)) os = 'iOS';
  else if (/Linux/i.test(s)) os = 'Linux';

  return os ? `${browser} on ${os}` : browser;
};

export const formatDate = (val) => {
  if (!val) return '—';
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
};

const HONORIFIC_PREFIXES = new Set(['dr', 'dr.', 'prof', 'prof.', 'mr', 'mr.', 'mrs', 'mrs.', 'ms', 'ms.']);

export const getUserInitials = (name = '', email = '') => {
  const source = String(name || email || 'U').trim();
  const rawParts = source.split(/\s+/).filter(Boolean);
  const parts =
    rawParts.length > 1 && HONORIFIC_PREFIXES.has(rawParts[0].toLowerCase())
      ? rawParts.slice(1)
      : rawParts;
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return (parts[0] || source).slice(0, 2).toUpperCase();
};

export const getWelcomeName = (name = '') => {
  const clean = String(name || '').trim();
  if (!clean) return 'Developer';
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length >= 2 && HONORIFIC_PREFIXES.has(parts[0].toLowerCase())) {
    return `${parts[0]} ${parts[1]}`;
  }
  return parts[0];
};

export const isObjectIdLike = (value) => /^[a-f0-9]{24}$/i.test(String(value || '').trim());

/**
 * Resolves the clearest human-readable active role for a user:
 * prefers canonicalPlatformRole (Super Admin / Platform Admin / Support),
 * otherwise falls back to their active institution role before defaulting to Learner.
 */
export const resolveDisplayRole = ({
  canonicalPlatformRole = null,
  accountType = null,
  institutionScopes = [],
  activeInstitutionId = null,
  recruiterScopes = [],
  activeRecruiterOrgId = null
} = {}) => {
  if (canonicalPlatformRole) {
    return formatRoleLabel(canonicalPlatformRole);
  }
  const activeScope =
    (activeInstitutionId &&
      institutionScopes.find((s) => String(s.institutionId) === String(activeInstitutionId))) ||
    institutionScopes[0];
  if (activeScope?.role) {
    return formatRoleLabel(activeScope.role);
  }
  const activeRecScope =
    (activeRecruiterOrgId &&
      recruiterScopes.find((s) => String(s.organizationId) === String(activeRecruiterOrgId))) ||
    recruiterScopes[0];
  if (activeRecScope?.role) {
    return formatRoleLabel(activeRecScope.role);
  }
  return formatRoleLabel(accountType || 'INDIVIDUAL_USER');
};
