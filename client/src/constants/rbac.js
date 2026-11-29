/**
 * Frontend RBAC Constants & Evaluation Helpers
 *
 * Mirrors the canonical roles and permission registry enforced by the backend
 * (server/src/modules/rbac/roles.js & permissions.js) without trusting UI checks
 * as a security boundary.
 */

export const PLATFORM_ROLES = Object.freeze({
  PLATFORM_SUPER_ADMIN: 'PLATFORM_SUPER_ADMIN',
  PLATFORM_ADMIN: 'PLATFORM_ADMIN',
  PLATFORM_SUPPORT: 'PLATFORM_SUPPORT'
});

export const INSTITUTION_ROLES = Object.freeze({
  INSTITUTION_ADMIN: 'INSTITUTION_ADMIN',
  INSTITUTION_TEACHER: 'INSTITUTION_TEACHER',
  INSTITUTION_MODERATOR: 'INSTITUTION_MODERATOR',
  STUDENT: 'STUDENT'
});

export const ACCOUNT_TYPES = Object.freeze({
  INDIVIDUAL_USER: 'INDIVIDUAL_USER'
});

export const PERMISSIONS = Object.freeze({
  USERS_READ: 'users:read',
  USERS_CREATE: 'users:create',
  USERS_UPDATE: 'users:update',
  USERS_DELETE: 'users:delete',
  USERS_MANAGE_ROLES: 'users:manage_roles',
  USERS_SUSPEND: 'users:suspend',
  USERS_ACTIVATE: 'users:activate',
  USERS_VIEW_SESSIONS: 'users:view_sessions',
  USERS_REVOKE_SESSIONS: 'users:revoke_sessions',

  INSTITUTIONS_READ: 'institutions:read',
  INSTITUTIONS_CREATE: 'institutions:create',
  INSTITUTIONS_UPDATE: 'institutions:update',
  INSTITUTIONS_DELETE: 'institutions:delete',
  INSTITUTIONS_APPROVE: 'institutions:approve',
  INSTITUTIONS_SUSPEND: 'institutions:suspend',
  INSTITUTIONS_MANAGE_MEMBERS: 'institutions:manage_members',
  INSTITUTIONS_MANAGE_DOCUMENTS: 'institutions:manage_documents',
  INSTITUTIONS_MANAGE_CUSTOM_FIELDS: 'institutions:manage_custom_fields',

  LEARNING_READ: 'learning:read',
  LEARNING_READ_DRAFTS: 'learning:read_drafts',
  LEARNING_CREATE_COURSE: 'learning:create_course',
  LEARNING_UPDATE_COURSE: 'learning:update_course',
  LEARNING_DELETE_COURSE: 'learning:delete_course',
  LEARNING_ENROLL: 'learning:enroll',
  LEARNING_MANAGE_ASSIGNMENTS: 'learning:manage_assignments',

  ASSIGNMENTS_CREATE: 'assignments:create',
  ASSIGNMENTS_READ: 'assignments:read',
  ASSIGNMENTS_UPDATE: 'assignments:update',
  ASSIGNMENTS_DELETE: 'assignments:delete',
  ASSIGNMENTS_PUBLISH: 'assignments:publish',
  ASSIGNMENTS_MANAGE: 'assignments:manage',

  ASSESSMENTS_READ: 'assessments:read',
  ASSESSMENTS_CREATE: 'assessments:create',
  ASSESSMENTS_UPDATE: 'assessments:update',
  ASSESSMENTS_DELETE: 'assessments:delete',
  ASSESSMENTS_ATTEMPT: 'assessments:attempt',
  ASSESSMENTS_GRADE: 'assessments:grade',
  ASSESSMENTS_MANAGE_QUESTION_BANK: 'assessments:manage_question_bank',

  CODING_READ: 'coding:read',
  CODING_SUBMIT: 'coding:submit',
  CODING_CREATE_PROBLEM: 'coding:create_problem',
  CODING_UPDATE_PROBLEM: 'coding:update_problem',
  CODING_READ_HIDDEN_TESTS: 'coding:read_hidden_tests',
  CODING_MANAGE_QUOTA: 'coding:manage_quota',

  HACKATHONS_READ: 'hackathons:read',
  HACKATHONS_PARTICIPATE: 'hackathons:participate',
  HACKATHONS_MANAGE: 'hackathons:manage',
  HACKATHONS_JUDGE: 'hackathons:judge',
  HACKATHONS_MANAGE_SUBMISSIONS: 'hackathons:manage_submissions',

  COMMUNITY_READ: 'community:read',
  COMMUNITY_POST: 'community:post',
  COMMUNITY_MODERATE: 'community:moderate',
  COMMUNITY_MANAGE_REPORTS: 'community:manage_reports',

  CAREER_VERIFY_CREDENTIALS: 'career:verify_credentials',
  CAREER_VIEW_TALENT_POOL: 'career:view_talent_pool',

  SECURITY_VIEW_EVENTS: 'security:view_events',
  SECURITY_REVOKE_SESSIONS: 'security:revoke_sessions',

  INTEGRATIONS_READ: 'integrations:read',
  INTEGRATIONS_MANAGE: 'integrations:manage',

  PLATFORM_READ_METRICS: 'platform:read_metrics',
  PLATFORM_MANAGE_SETTINGS: 'platform:manage_settings',
  PLATFORM_MANAGE_INTEGRATIONS: 'platform:manage_integrations',
  PLATFORM_MANAGE_FEATURE_FLAGS: 'platform:manage_feature_flags',
  PLATFORM_VIEW_AUDIT_LOGS: 'platform:view_audit_logs',
  PLATFORM_MANAGE_ADMINS: 'platform:manage_admins'
});

export const PLATFORM_ROLE_HIERARCHY = Object.freeze({
  [PLATFORM_ROLES.PLATFORM_SUPPORT]: 10,
  [PLATFORM_ROLES.PLATFORM_ADMIN]: 20,
  [PLATFORM_ROLES.PLATFORM_SUPER_ADMIN]: 30
});

export const INSTITUTION_ROLE_HIERARCHY = Object.freeze({
  [INSTITUTION_ROLES.STUDENT]: 10,
  [INSTITUTION_ROLES.INSTITUTION_MODERATOR]: 20,
  [INSTITUTION_ROLES.INSTITUTION_TEACHER]: 30,
  [INSTITUTION_ROLES.INSTITUTION_ADMIN]: 40
});

const PLATFORM_ROLE_MAP = Object.freeze({
  USER: ACCOUNT_TYPES.INDIVIDUAL_USER,
  INDIVIDUAL_USER: ACCOUNT_TYPES.INDIVIDUAL_USER,
  PLATFORM_SUPPORT: PLATFORM_ROLES.PLATFORM_SUPPORT,
  PLATFORM_ADMIN: PLATFORM_ROLES.PLATFORM_ADMIN,
  PLATFORM_SUPER_ADMIN: PLATFORM_ROLES.PLATFORM_SUPER_ADMIN
});

const INSTITUTION_ROLE_MAP = Object.freeze({
  STUDENT: INSTITUTION_ROLES.STUDENT,
  TEACHER: INSTITUTION_ROLES.INSTITUTION_TEACHER,
  INSTITUTION_TEACHER: INSTITUTION_ROLES.INSTITUTION_TEACHER,
  INSTITUTION_MODERATOR: INSTITUTION_ROLES.INSTITUTION_MODERATOR,
  INSTITUTION_ADMIN: INSTITUTION_ROLES.INSTITUTION_ADMIN,
  student: INSTITUTION_ROLES.STUDENT,
  faculty: INSTITUTION_ROLES.INSTITUTION_TEACHER,
  tpo: INSTITUTION_ROLES.INSTITUTION_MODERATOR,
  tenantAdmin: INSTITUTION_ROLES.INSTITUTION_ADMIN
});

export const normalizePlatformRole = (rawRole) => {
  if (!rawRole || typeof rawRole !== 'string') return null;
  const trimmed = rawRole.trim();
  if (Object.prototype.hasOwnProperty.call(PLATFORM_ROLE_MAP, trimmed)) {
    return PLATFORM_ROLE_MAP[trimmed];
  }
  const upper = trimmed.toUpperCase();
  if (Object.prototype.hasOwnProperty.call(PLATFORM_ROLE_MAP, upper)) {
    return PLATFORM_ROLE_MAP[upper];
  }
  return null;
};

export const normalizeInstitutionRole = (rawRole) => {
  if (!rawRole || typeof rawRole !== 'string') return null;
  const trimmed = rawRole.trim();
  if (Object.prototype.hasOwnProperty.call(INSTITUTION_ROLE_MAP, trimmed)) {
    return INSTITUTION_ROLE_MAP[trimmed];
  }
  const upper = trimmed.toUpperCase();
  if (Object.prototype.hasOwnProperty.call(INSTITUTION_ROLE_MAP, upper)) {
    return INSTITUTION_ROLE_MAP[upper];
  }
  return null;
};

export const evaluateHasPermission = (rbac, permission, institutionId = null) => {
  if (!rbac || !permission) return false;
  if (rbac.isPlatformSuperAdmin || rbac.isSuperAdminWildcard) return true;
  const platformPerms = Array.isArray(rbac.platformPermissions) ? rbac.platformPermissions : [];
  if (platformPerms.includes(permission)) return true;

  const scopes = Array.isArray(rbac.institutionScopes) ? rbac.institutionScopes : [];
  if (institutionId) {
    const scope = scopes.find((s) => String(s.institutionId) === String(institutionId));
    return Boolean(scope && Array.isArray(scope.permissions) && scope.permissions.includes(permission));
  }

  return scopes.some(
    (s) => Array.isArray(s.permissions) && s.permissions.includes(permission)
  );
};

export const evaluateHasPlatformRole = (rbac, user, allowedRoles = []) => {
  if (!Array.isArray(allowedRoles) || allowedRoles.length === 0) return false;
  const rawRole = rbac?.canonicalPlatformRole || rbac?.rawPlatformRole || user?.platformRole;
  const normalizedUser = normalizePlatformRole(rawRole);
  if (!normalizedUser) return false;

  const normalizedAllowed = allowedRoles.map(normalizePlatformRole).filter(Boolean);
  if (normalizedAllowed.includes(normalizedUser)) return true;

  const userRank = PLATFORM_ROLE_HIERARCHY[normalizedUser] || 0;
  if (userRank === 0) return false;
  return normalizedAllowed.some((reqRole) => {
    const reqRank = PLATFORM_ROLE_HIERARCHY[reqRole] || 0;
    return reqRank > 0 && userRank >= reqRank;
  });
};

export const evaluateHasInstitutionRole = (rbac, allowedRoles = [], institutionId = null) => {
  const scopes = Array.isArray(rbac?.institutionScopes) ? rbac.institutionScopes : [];
  if (scopes.length === 0) return false;

  const normalizedAllowed = allowedRoles.map(normalizeInstitutionRole).filter(Boolean);
  if (normalizedAllowed.length === 0) return false;

  const matchingScopes = institutionId
    ? scopes.filter((s) => String(s.institutionId) === String(institutionId))
    : scopes;

  return matchingScopes.some((scope) => {
    const role = normalizeInstitutionRole(scope.role || scope.rawRole);
    if (!role) return false;
    if (normalizedAllowed.includes(role)) return true;
    const rank = INSTITUTION_ROLE_HIERARCHY[role] || 0;
    return normalizedAllowed.some((reqRole) => {
      const reqRank = INSTITUTION_ROLE_HIERARCHY[reqRole] || 0;
      return reqRank > 0 && rank >= reqRank;
    });
  });
};

export const evaluateHasRole = (rbac, user, allowedRoles = [], institutionId = null) => {
  const list = Array.isArray(allowedRoles) ? allowedRoles : [allowedRoles];
  if (list.length === 0) return true;
  if (evaluateHasPlatformRole(rbac, user, list)) return true;
  if (evaluateHasInstitutionRole(rbac, list, institutionId)) return true;
  return false;
};
