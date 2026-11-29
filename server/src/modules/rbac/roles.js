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
  INSTITUTION_TEACHER: 'INSTITUTION_TEACHER',
  INSTITUTION_MODERATOR: 'INSTITUTION_MODERATOR',
  STUDENT: 'STUDENT'
});

/**
 * Independent baseline identity / account type (never a privileged platform role).
 */
const ACCOUNT_TYPES = Object.freeze({
  INDIVIDUAL_USER: 'INDIVIDUAL_USER'
});

const PLATFORM_ROLE_VALUES = Object.freeze(Object.values(PLATFORM_ROLES));
const INSTITUTION_ROLE_VALUES = Object.freeze(Object.values(INSTITUTION_ROLES));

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
  [INSTITUTION_ROLES.STUDENT]: 10,
  [INSTITUTION_ROLES.INSTITUTION_MODERATOR]: 20,
  [INSTITUTION_ROLES.INSTITUTION_TEACHER]: 30,
  [INSTITUTION_ROLES.INSTITUTION_ADMIN]: 40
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
  INSTITUTION_ADMIN: INSTITUTION_ROLES.INSTITUTION_ADMIN,
  // Legacy UserTenant roles mapped into canonical institution scope
  student: INSTITUTION_ROLES.STUDENT,
  faculty: INSTITUTION_ROLES.INSTITUTION_TEACHER,
  tpo: INSTITUTION_ROLES.INSTITUTION_MODERATOR,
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

module.exports = {
  PLATFORM_ROLES,
  INSTITUTION_ROLES,
  ACCOUNT_TYPES,
  PLATFORM_ROLE_VALUES,
  INSTITUTION_ROLE_VALUES,
  USER_MODEL_ROLE_VALUES,
  MEMBERSHIP_MODEL_ROLE_VALUES,
  PLATFORM_ROLE_HIERARCHY,
  INSTITUTION_ROLE_HIERARCHY,
  LEGACY_PLATFORM_ROLE_MAP,
  LEGACY_INSTITUTION_ROLE_MAP,
  normalizePlatformRole,
  normalizeInstitutionRole,
  isPlatformPrivilegedRole,
  isPlatformAdminRole,
  isSuperAdminRole,
  isInstitutionRole
};
