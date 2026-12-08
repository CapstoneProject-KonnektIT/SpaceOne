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
  PLACEMENT_HEAD: 'PLACEMENT_HEAD',
  INSTITUTION_TEACHER: 'INSTITUTION_TEACHER',
  INSTITUTION_MODERATOR: 'INSTITUTION_MODERATOR',
  STUDENT: 'STUDENT'
});

export const RECRUITER_ROLES = Object.freeze({
  RECRUITER_ADMIN: 'RECRUITER_ADMIN',
  RECRUITER: 'RECRUITER',
  EMPLOYER_ADMIN: 'EMPLOYER_ADMIN',
  EMPLOYER_RECRUITER: 'EMPLOYER_RECRUITER',
  EMPLOYER_VIEWER: 'EMPLOYER_VIEWER'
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
  USERS_MANAGE_PERMISSIONS: 'users:manage_permissions',
  USERS_SUSPEND: 'users:suspend',
  USERS_ACTIVATE: 'users:activate',
  USERS_VIEW_SESSIONS: 'users:view_sessions',
  USERS_REVOKE_SESSIONS: 'users:revoke_sessions',

  INSTITUTIONS_READ: 'institutions:read',
  INSTITUTIONS_CREATE: 'institutions:create',
  INSTITUTIONS_UPDATE: 'institutions:update',
  INSTITUTIONS_DELETE: 'institutions:delete',
  INSTITUTIONS_APPROVE: 'institutions:approve',
  INSTITUTIONS_REVIEW_APPLICATIONS: 'institutions:review_applications',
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
  PLATFORM_MANAGE_ADMINS: 'platform:manage_admins',
  PLATFORM_GLOBAL_DATA_READ: 'platform:global_data_read',
  PLATFORM_GLOBAL_DATA_MANAGE: 'platform:global_data_manage',

  RECRUITER_ORGANIZATION_READ: 'recruiter:organization_read',
  RECRUITER_ORGANIZATION_UPDATE: 'recruiter:organization_update',
  RECRUITER_MEMBERS_READ: 'recruiter:members_read',
  RECRUITER_MEMBERS_MANAGE: 'recruiter:members_manage',
  RECRUITER_CANDIDATES_SEARCH: 'recruiter:candidates_search',
  RECRUITER_CANDIDATES_VIEW: 'recruiter:candidates_view',
  RECRUITER_CANDIDATES_SAVE: 'recruiter:candidates_save',
  RECRUITER_CANDIDATES_CONTACT: 'recruiter:candidates_contact',
  RECRUITER_OPPORTUNITIES_CREATE: 'recruiter:opportunities_create',
  RECRUITER_OPPORTUNITIES_READ: 'recruiter:opportunities_read',
  RECRUITER_OPPORTUNITIES_UPDATE: 'recruiter:opportunities_update',
  RECRUITER_OPPORTUNITIES_PUBLISH: 'recruiter:opportunities_publish',
  RECRUITER_APPLICATIONS_READ: 'recruiter:applications_read',
  RECRUITER_APPLICATIONS_MANAGE: 'recruiter:applications_manage',
  RECRUITER_INVITATIONS_CREATE: 'recruiter:invitations_create',
  RECRUITER_PIPELINE_MANAGE: 'recruiter:pipeline_manage',
  RECRUITER_AI_SEARCH: 'recruiter:ai_search',

  RECRUITMENT_OPPORTUNITIES_READ: 'recruitment:opportunities_read',
  RECRUITMENT_APPLICATIONS_CREATE: 'recruitment:applications_create',
  RECRUITMENT_APPLICATIONS_READ_OWN: 'recruitment:applications_read_own',
  RECRUITMENT_APPLICATIONS_WITHDRAW: 'recruitment:applications_withdraw',
  RECRUITMENT_INVITATIONS_READ_OWN: 'recruitment:invitations_read_own',
  RECRUITMENT_INVITATIONS_RESPOND: 'recruitment:invitations_respond',
  RECRUITMENT_VISIBILITY_READ_OWN: 'recruitment:visibility_read_own',
  RECRUITMENT_VISIBILITY_MANAGE_OWN: 'recruitment:visibility_manage_own',

  RECRUITMENT_ADMIN_READ: 'recruitment:admin_read',
  RECRUITMENT_ADMIN_MANAGE: 'recruitment:admin_manage',

  RECRUITMENT_ACCESS: 'recruitment.access',
  RECRUITMENT_VIEW: 'recruitment.view',
  RECRUITMENT_CREATE: 'recruitment.create',
  RECRUITMENT_EDIT: 'recruitment.edit',
  RECRUITMENT_PUBLISH: 'recruitment.publish',
  RECRUITMENT_UNPUBLISH: 'recruitment.unpublish',
  RECRUITMENT_CLOSE: 'recruitment.close',
  RECRUITMENT_ARCHIVE: 'recruitment.archive',
  RECRUITMENT_ASSIGN: 'recruitment.assign',
  RECRUITMENT_VIEW_APPLICANTS: 'recruitment.view_applicants',
  RECRUITMENT_MANAGE_APPLICATIONS: 'recruitment.manage_applications',
  RECRUITMENT_VIEW_ANALYTICS: 'recruitment.view_analytics',
  RECRUITMENT_MANAGE_ELIGIBILITY: 'recruitment.manage_eligibility',
  RECRUITMENT_MANAGE_ALL: 'recruitment.manage_all',

  EMPLOYER_ORGANIZATION_VIEW: 'employer.organization.view',
  EMPLOYER_ORGANIZATION_UPDATE: 'employer.organization.update',
  EMPLOYER_ORGANIZATION_MANAGE_SETTINGS: 'employer.organization.manage_settings',
  EMPLOYER_TEAM_VIEW: 'employer.team.view',
  EMPLOYER_TEAM_INVITE: 'employer.team.invite',
  EMPLOYER_TEAM_MANAGE: 'employer.team.manage',
  EMPLOYER_TEAM_REMOVE: 'employer.team.remove',
  EMPLOYER_MEMBERSHIP_ASSIGN_ROLES: 'employer.membership.assign_roles',

  AI_CAREER_COACH: 'ai:career_coach',
  AI_STUDY_ASSISTANT: 'ai:study_assistant',
  AI_CODING_ASSISTANT: 'ai:coding_assistant',
  AI_RECRUITER_INTELLIGENCE: 'ai:recruiter_intelligence',
  AI_TEACHER_ASSISTANT: 'ai:teacher_assistant',
  AI_INSTITUTION_INSIGHTS: 'ai:institution_insights',
  AI_COMMUNITY_ASSISTANT: 'ai:community_assistant',
  AI_ADMIN_INSIGHTS: 'ai:admin_insights',
  AI_USAGE_READ: 'ai:usage_read',
  AI_SETTINGS_MANAGE: 'ai:settings_manage'
});

export const PLATFORM_ROLE_HIERARCHY = Object.freeze({
  [PLATFORM_ROLES.PLATFORM_SUPPORT]: 10,
  [PLATFORM_ROLES.PLATFORM_ADMIN]: 20,
  [PLATFORM_ROLES.PLATFORM_SUPER_ADMIN]: 30
});

export const INSTITUTION_ROLE_HIERARCHY = Object.freeze({
  [INSTITUTION_ROLES.PLACEMENT_HEAD]: 0,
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
  PLACEMENT_HEAD: INSTITUTION_ROLES.PLACEMENT_HEAD,
  INSTITUTION_ADMIN: INSTITUTION_ROLES.INSTITUTION_ADMIN,
  student: INSTITUTION_ROLES.STUDENT,
  faculty: INSTITUTION_ROLES.INSTITUTION_TEACHER,
  tpo: INSTITUTION_ROLES.INSTITUTION_MODERATOR,
  placement_head: INSTITUTION_ROLES.PLACEMENT_HEAD,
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

export const RECRUITER_ROLE_HIERARCHY = Object.freeze({
  [RECRUITER_ROLES.EMPLOYER_VIEWER]: 10,
  [RECRUITER_ROLES.RECRUITER]: 20,
  [RECRUITER_ROLES.EMPLOYER_RECRUITER]: 20,
  [RECRUITER_ROLES.RECRUITER_ADMIN]: 30,
  [RECRUITER_ROLES.EMPLOYER_ADMIN]: 30
});

const RECRUITER_ROLE_MAP = Object.freeze({
  RECRUITER: RECRUITER_ROLES.RECRUITER,
  RECRUITER_ADMIN: RECRUITER_ROLES.RECRUITER_ADMIN,
  EMPLOYER_ADMIN: RECRUITER_ROLES.EMPLOYER_ADMIN,
  EMPLOYER_RECRUITER: RECRUITER_ROLES.EMPLOYER_RECRUITER,
  EMPLOYER_VIEWER: RECRUITER_ROLES.EMPLOYER_VIEWER
});

export const normalizeRecruiterRole = (rawRole) => {
  if (!rawRole || typeof rawRole !== 'string') return null;
  const upper = rawRole.trim().toUpperCase();
  return Object.prototype.hasOwnProperty.call(RECRUITER_ROLE_MAP, upper)
    ? RECRUITER_ROLE_MAP[upper]
    : null;
};

export const evaluateHasPermission = (
  rbac,
  permission,
  institutionId = null,
  recruiterOrgId = null
) => {
  if (!rbac || !permission) return false;
  if (rbac.isPlatformSuperAdmin || rbac.isSuperAdminWildcard) return true;
  const platformPerms = Array.isArray(rbac.platformPermissions) ? rbac.platformPermissions : [];
  if (platformPerms.includes(permission)) return true;

  const scopes = Array.isArray(rbac.institutionScopes) ? rbac.institutionScopes : [];
  const instMatch = institutionId
    ? (() => {
        const scope = scopes.find((s) => String(s.institutionId) === String(institutionId));
        return Boolean(
          scope && Array.isArray(scope.permissions) && scope.permissions.includes(permission)
        );
      })()
    : scopes.some((s) => Array.isArray(s.permissions) && s.permissions.includes(permission));
  if (instMatch) return true;

  const recScopes = Array.isArray(rbac.recruiterScopes) ? rbac.recruiterScopes : [];
  if (recruiterOrgId) {
    const scope = recScopes.find((s) => String(s.organizationId) === String(recruiterOrgId));
    return Boolean(
      scope && Array.isArray(scope.permissions) && scope.permissions.includes(permission)
    );
  }
  return recScopes.some((s) => Array.isArray(s.permissions) && s.permissions.includes(permission));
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

export const evaluateHasRecruiterRole = (rbac, allowedRoles = [], recruiterOrgId = null) => {
  const scopes = Array.isArray(rbac?.recruiterScopes) ? rbac.recruiterScopes : [];
  if (scopes.length === 0) return false;

  const normalizedAllowed = allowedRoles.map(normalizeRecruiterRole).filter(Boolean);
  if (normalizedAllowed.length === 0) return false;

  const matchingScopes = recruiterOrgId
    ? scopes.filter((s) => String(s.organizationId) === String(recruiterOrgId))
    : scopes;

  return matchingScopes.some((scope) => {
    const role = normalizeRecruiterRole(scope.role || scope.rawRole);
    if (!role) return false;
    if (normalizedAllowed.includes(role)) return true;
    const rank = RECRUITER_ROLE_HIERARCHY[role] || 0;
    return normalizedAllowed.some((reqRole) => {
      const reqRank = RECRUITER_ROLE_HIERARCHY[reqRole] || 0;
      return reqRank > 0 && rank >= reqRank;
    });
  });
};

export const evaluateHasRole = (
  rbac,
  user,
  allowedRoles = [],
  institutionId = null,
  recruiterOrgId = null
) => {
  const list = Array.isArray(allowedRoles) ? allowedRoles : [allowedRoles];
  if (list.length === 0) return true;
  if (evaluateHasPlatformRole(rbac, user, list)) return true;
  if (evaluateHasInstitutionRole(rbac, list, institutionId)) return true;
  if (evaluateHasRecruiterRole(rbac, list, recruiterOrgId)) return true;
  return false;
};
