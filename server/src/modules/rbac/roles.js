/**
 * Central RBAC Role Definitions & Normalization
 *
 * Single source of truth for SpaceOne's platform-level, institution-level,
 * and baseline individual-user identities, plus non-destructive normalization
 * of legacy role strings across User, InstitutionMembership, and UserTenant.
 */

const PLATFORM_ROLES = Object.freeze({
  PLATFORM_SUPER_ADMIN: 'PLATFORM_SUPER_ADMIN',
  PLATFORM_ADMIN: 'PLATFORM_ADMIN',
  PLATFORM_SUPPORT: 'PLATFORM_SUPPORT'
});

const INSTITUTION_ROLES = Object.freeze({
  INSTITUTION_ADMIN: 'INSTITUTION_ADMIN',
  PLACEMENT_HEAD: 'PLACEMENT_HEAD',
  INSTITUTION_TEACHER: 'INSTITUTION_TEACHER',
  INSTITUTION_MODERATOR: 'INSTITUTION_MODERATOR',
  STUDENT: 'STUDENT'
});

const RECRUITER_ROLES = Object.freeze({
  RECRUITER_ADMIN: 'RECRUITER_ADMIN',
  RECRUITER: 'RECRUITER',
  EMPLOYER_ADMIN: 'EMPLOYER_ADMIN',
  EMPLOYER_RECRUITER: 'EMPLOYER_RECRUITER',
  EMPLOYER_VIEWER: 'EMPLOYER_VIEWER'
});

/**
 * Independent baseline identity / account type (never a privileged platform role).
 */
const ACCOUNT_TYPES = Object.freeze({
  INDIVIDUAL_USER: 'INDIVIDUAL_USER'
});

const PLATFORM_ROLE_VALUES = Object.freeze(Object.values(PLATFORM_ROLES));
const INSTITUTION_ROLE_VALUES = Object.freeze(Object.values(INSTITUTION_ROLES));
const RECRUITER_ROLE_VALUES = Object.freeze(Object.values(RECRUITER_ROLES));

/**
 * Persisted values accepted on User.platformRole (preserves legacy 'USER').
 */
const USER_MODEL_ROLE_VALUES = Object.freeze([
  'USER',
  ACCOUNT_TYPES.INDIVIDUAL_USER,
  ...PLATFORM_ROLE_VALUES
]);

/**
 * Persisted values accepted on InstitutionMembership.role (preserves legacy 'TEACHER').
 */
const MEMBERSHIP_MODEL_ROLE_VALUES = Object.freeze([
  INSTITUTION_ROLES.STUDENT,
  'TEACHER',
  INSTITUTION_ROLES.INSTITUTION_TEACHER,
  INSTITUTION_ROLES.INSTITUTION_MODERATOR,
  INSTITUTION_ROLES.PLACEMENT_HEAD,
  INSTITUTION_ROLES.INSTITUTION_ADMIN
]);

/**
 * Precedence ranks (higher = broader authority within that scope).
 */
const PLATFORM_ROLE_HIERARCHY = Object.freeze({
  [PLATFORM_ROLES.PLATFORM_SUPPORT]: 10,
  [PLATFORM_ROLES.PLATFORM_ADMIN]: 20,
  [PLATFORM_ROLES.PLATFORM_SUPER_ADMIN]: 30
});

const INSTITUTION_ROLE_HIERARCHY = Object.freeze({
  [INSTITUTION_ROLES.PLACEMENT_HEAD]: 0,
  [INSTITUTION_ROLES.STUDENT]: 10,
  [INSTITUTION_ROLES.INSTITUTION_MODERATOR]: 20,
  [INSTITUTION_ROLES.INSTITUTION_TEACHER]: 30,
  [INSTITUTION_ROLES.INSTITUTION_ADMIN]: 40
});

const RECRUITER_ROLE_HIERARCHY = Object.freeze({
  [RECRUITER_ROLES.EMPLOYER_VIEWER]: 10,
  [RECRUITER_ROLES.RECRUITER]: 20,
  [RECRUITER_ROLES.EMPLOYER_RECRUITER]: 20,
  [RECRUITER_ROLES.RECRUITER_ADMIN]: 30,
  [RECRUITER_ROLES.EMPLOYER_ADMIN]: 30
});

const LEGACY_RECRUITER_ROLE_MAP = Object.freeze({
  RECRUITER: RECRUITER_ROLES.RECRUITER,
  RECRUITER_ADMIN: RECRUITER_ROLES.RECRUITER_ADMIN,
  EMPLOYER_ADMIN: RECRUITER_ROLES.EMPLOYER_ADMIN,
  EMPLOYER_RECRUITER: RECRUITER_ROLES.EMPLOYER_RECRUITER,
  EMPLOYER_VIEWER: RECRUITER_ROLES.EMPLOYER_VIEWER
});

/**
 * Explicit normalization maps.
 * Legacy 'USER' and 'INDIVIDUAL_USER' NEVER map to any privileged platform role.
 */
const LEGACY_PLATFORM_ROLE_MAP = Object.freeze({
  USER: ACCOUNT_TYPES.INDIVIDUAL_USER,
  INDIVIDUAL_USER: ACCOUNT_TYPES.INDIVIDUAL_USER,
  PLATFORM_SUPPORT: PLATFORM_ROLES.PLATFORM_SUPPORT,
  PLATFORM_ADMIN: PLATFORM_ROLES.PLATFORM_ADMIN,
  PLATFORM_SUPER_ADMIN: PLATFORM_ROLES.PLATFORM_SUPER_ADMIN
});

const LEGACY_INSTITUTION_ROLE_MAP = Object.freeze({
  STUDENT: INSTITUTION_ROLES.STUDENT,
  TEACHER: INSTITUTION_ROLES.INSTITUTION_TEACHER,
  INSTITUTION_TEACHER: INSTITUTION_ROLES.INSTITUTION_TEACHER,
  INSTITUTION_MODERATOR: INSTITUTION_ROLES.INSTITUTION_MODERATOR,
  PLACEMENT_HEAD: INSTITUTION_ROLES.PLACEMENT_HEAD,
  INSTITUTION_ADMIN: INSTITUTION_ROLES.INSTITUTION_ADMIN,
  // Legacy UserTenant roles mapped into canonical institution scope
  student: INSTITUTION_ROLES.STUDENT,
  faculty: INSTITUTION_ROLES.INSTITUTION_TEACHER,
  tpo: INSTITUTION_ROLES.INSTITUTION_MODERATOR,
  placement_head: INSTITUTION_ROLES.PLACEMENT_HEAD,
  tenantAdmin: INSTITUTION_ROLES.INSTITUTION_ADMIN
});

/**
 * Normalize a persisted User.platformRole value.
 * Returns null for unknown strings so invalid values never gain default privileges,
 * while 'USER' safely normalizes to 'INDIVIDUAL_USER'.
 */
const normalizePlatformRole = (rawRole) => {
  if (!rawRole || typeof rawRole !== 'string') {
    return null;
  }
  const trimmed = rawRole.trim();
  if (Object.prototype.hasOwnProperty.call(LEGACY_PLATFORM_ROLE_MAP, trimmed)) {
    return LEGACY_PLATFORM_ROLE_MAP[trimmed];
  }
  const upper = trimmed.toUpperCase();
  if (Object.prototype.hasOwnProperty.call(LEGACY_PLATFORM_ROLE_MAP, upper)) {
    return LEGACY_PLATFORM_ROLE_MAP[upper];
  }
  return null;
};

/**
 * Normalize an InstitutionMembership or UserTenant role into a canonical INSTITUTION_ROLE.
 */
const normalizeInstitutionRole = (rawRole) => {
  if (!rawRole || typeof rawRole !== 'string') {
    return null;
  }
  const trimmed = rawRole.trim();
  if (Object.prototype.hasOwnProperty.call(LEGACY_INSTITUTION_ROLE_MAP, trimmed)) {
    return LEGACY_INSTITUTION_ROLE_MAP[trimmed];
  }
  const upper = trimmed.toUpperCase();
  if (Object.prototype.hasOwnProperty.call(LEGACY_INSTITUTION_ROLE_MAP, upper)) {
    return LEGACY_INSTITUTION_ROLE_MAP[upper];
  }
  return null;
};

const isPlatformPrivilegedRole = (role) => {
  const normalized = normalizePlatformRole(role);
  return normalized !== null && PLATFORM_ROLE_VALUES.includes(normalized);
};

const isPlatformAdminRole = (role) => {
  const normalized = normalizePlatformRole(role);
  return (
    normalized === PLATFORM_ROLES.PLATFORM_ADMIN ||
    normalized === PLATFORM_ROLES.PLATFORM_SUPER_ADMIN
  );
};

const isSuperAdminRole = (role) => {
  return normalizePlatformRole(role) === PLATFORM_ROLES.PLATFORM_SUPER_ADMIN;
};

const isInstitutionRole = (role) => {
  const normalized = normalizeInstitutionRole(role);
  return normalized !== null && INSTITUTION_ROLE_VALUES.includes(normalized);
};

const normalizeRecruiterRole = (rawRole) => {
  if (!rawRole || typeof rawRole !== 'string') {
    return null;
  }
  const upper = rawRole.trim().toUpperCase();
  if (Object.prototype.hasOwnProperty.call(LEGACY_RECRUITER_ROLE_MAP, upper)) {
    return LEGACY_RECRUITER_ROLE_MAP[upper];
  }
  return null;
};

const isRecruiterRole = (role) => {
  const normalized = normalizeRecruiterRole(role);
  return normalized !== null && RECRUITER_ROLE_VALUES.includes(normalized);
};

module.exports = {
  PLATFORM_ROLES,
  INSTITUTION_ROLES,
  RECRUITER_ROLES,
  ACCOUNT_TYPES,
  PLATFORM_ROLE_VALUES,
  INSTITUTION_ROLE_VALUES,
  RECRUITER_ROLE_VALUES,
  USER_MODEL_ROLE_VALUES,
  MEMBERSHIP_MODEL_ROLE_VALUES,
  PLATFORM_ROLE_HIERARCHY,
  INSTITUTION_ROLE_HIERARCHY,
  RECRUITER_ROLE_HIERARCHY,
  LEGACY_PLATFORM_ROLE_MAP,
  LEGACY_INSTITUTION_ROLE_MAP,
  LEGACY_RECRUITER_ROLE_MAP,
  normalizePlatformRole,
  normalizeInstitutionRole,
  normalizeRecruiterRole,
  isPlatformPrivilegedRole,
  isPlatformAdminRole,
  isSuperAdminRole,
  isInstitutionRole,
  isRecruiterRole
};
