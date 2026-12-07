/**
 * Central RBAC Permission Registry & Role-to-Permission Matrix
 *
 * Defines fine-grained domain permissions, structured metadata catalog,
 * and least-privilege grants across platform roles, institution roles,
 * and baseline individual users.
 */

const {
  PLATFORM_ROLES,
  INSTITUTION_ROLES,
  RECRUITER_ROLES,
  ACCOUNT_TYPES,
  PLATFORM_ROLE_HIERARCHY,
  INSTITUTION_ROLE_HIERARCHY,
  RECRUITER_ROLE_HIERARCHY
} = require('./roles');

const PERMISSIONS = Object.freeze({
  // User management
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

  // Institution & multi-tenant management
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

  // Learning & courses
  LEARNING_READ: 'learning:read',
  LEARNING_READ_DRAFTS: 'learning:read_drafts',
  LEARNING_CREATE_COURSE: 'learning:create_course',
  LEARNING_UPDATE_COURSE: 'learning:update_course',
  LEARNING_DELETE_COURSE: 'learning:delete_course',
  LEARNING_ENROLL: 'learning:enroll',
  LEARNING_MANAGE_ASSIGNMENTS: 'learning:manage_assignments',

  // Assignments
  ASSIGNMENTS_CREATE: 'assignments:create',
  ASSIGNMENTS_READ: 'assignments:read',
  ASSIGNMENTS_UPDATE: 'assignments:update',
  ASSIGNMENTS_DELETE: 'assignments:delete',
  ASSIGNMENTS_PUBLISH: 'assignments:publish',
  ASSIGNMENTS_MANAGE: 'assignments:manage',

  // Assessments & exams
  ASSESSMENTS_READ: 'assessments:read',
  ASSESSMENTS_CREATE: 'assessments:create',
  ASSESSMENTS_UPDATE: 'assessments:update',
  ASSESSMENTS_DELETE: 'assessments:delete',
  ASSESSMENTS_ATTEMPT: 'assessments:attempt',
  ASSESSMENTS_GRADE: 'assessments:grade',
  ASSESSMENTS_MANAGE_QUESTION_BANK: 'assessments:manage_question_bank',

  // Coding arena
  CODING_READ: 'coding:read',
  CODING_SUBMIT: 'coding:submit',
  CODING_CREATE_PROBLEM: 'coding:create_problem',
  CODING_UPDATE_PROBLEM: 'coding:update_problem',
  CODING_READ_HIDDEN_TESTS: 'coding:read_hidden_tests',
  CODING_MANAGE_QUOTA: 'coding:manage_quota',

  // Hackathons & future modules
  HACKATHONS_READ: 'hackathons:read',
  HACKATHONS_PARTICIPATE: 'hackathons:participate',
  HACKATHONS_MANAGE: 'hackathons:manage',
  HACKATHONS_JUDGE: 'hackathons:judge',
  HACKATHONS_MANAGE_SUBMISSIONS: 'hackathons:manage_submissions',

  // Community & moderation
  COMMUNITY_READ: 'community:read',
  COMMUNITY_POST: 'community:post',
  COMMUNITY_MODERATE: 'community:moderate',
  COMMUNITY_MANAGE_REPORTS: 'community:manage_reports',

  // Career Passport (future module)
  CAREER_VERIFY_CREDENTIALS: 'career:verify_credentials',
  CAREER_VIEW_TALENT_POOL: 'career:view_talent_pool',

  // Security & session operations
  SECURITY_VIEW_EVENTS: 'security:view_events',
  SECURITY_REVOKE_SESSIONS: 'security:revoke_sessions',

  // External integrations
  INTEGRATIONS_READ: 'integrations:read',
  INTEGRATIONS_MANAGE: 'integrations:manage',

  // Platform operations, governance & audit
  PLATFORM_READ_METRICS: 'platform:read_metrics',
  PLATFORM_MANAGE_SETTINGS: 'platform:manage_settings',
  PLATFORM_MANAGE_INTEGRATIONS: 'platform:manage_integrations',
  PLATFORM_MANAGE_FEATURE_FLAGS: 'platform:manage_feature_flags',
  PLATFORM_VIEW_AUDIT_LOGS: 'platform:view_audit_logs',
  PLATFORM_MANAGE_ADMINS: 'platform:manage_admins',
  PLATFORM_GLOBAL_DATA_READ: 'platform:global_data_read',
  PLATFORM_GLOBAL_DATA_MANAGE: 'platform:global_data_manage',

  // Recruiter Organization & Talent Marketplace (Recruiter-scoped)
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

  // Student & Individual User Recruitment Marketplace
  RECRUITMENT_OPPORTUNITIES_READ: 'recruitment:opportunities_read',
  RECRUITMENT_APPLICATIONS_CREATE: 'recruitment:applications_create',
  RECRUITMENT_APPLICATIONS_READ_OWN: 'recruitment:applications_read_own',
  RECRUITMENT_APPLICATIONS_WITHDRAW: 'recruitment:applications_withdraw',
  RECRUITMENT_INVITATIONS_READ_OWN: 'recruitment:invitations_read_own',
  RECRUITMENT_INVITATIONS_RESPOND: 'recruitment:invitations_respond',
  RECRUITMENT_VISIBILITY_READ_OWN: 'recruitment:visibility_read_own',
  RECRUITMENT_VISIBILITY_MANAGE_OWN: 'recruitment:visibility_manage_own',

  // Platform Recruitment Governance
  RECRUITMENT_ADMIN_READ: 'recruitment:admin_read',
  RECRUITMENT_ADMIN_MANAGE: 'recruitment:admin_manage',

  // Fine-Grained Recruitment Access & Opportunity Management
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

  // Direct Employer Organization Management
  EMPLOYER_ORGANIZATION_VIEW: 'employer.organization.view',
  EMPLOYER_ORGANIZATION_UPDATE: 'employer.organization.update',
  EMPLOYER_ORGANIZATION_MANAGE_SETTINGS: 'employer.organization.manage_settings',
  EMPLOYER_TEAM_VIEW: 'employer.team.view',
  EMPLOYER_TEAM_INVITE: 'employer.team.invite',
  EMPLOYER_TEAM_MANAGE: 'employer.team.manage',
  EMPLOYER_TEAM_REMOVE: 'employer.team.remove',
  EMPLOYER_MEMBERSHIP_ASSIGN_ROLES: 'employer.membership.assign_roles',

  // Centralized AI Intelligence System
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

const ALL_PERMISSIONS = Object.freeze(Object.values(PERMISSIONS));

const STUDENT_RECRUITMENT_PERMISSIONS = Object.freeze([
  PERMISSIONS.RECRUITMENT_OPPORTUNITIES_READ,
  PERMISSIONS.RECRUITMENT_APPLICATIONS_CREATE,
  PERMISSIONS.RECRUITMENT_APPLICATIONS_READ_OWN,
  PERMISSIONS.RECRUITMENT_APPLICATIONS_WITHDRAW,
  PERMISSIONS.RECRUITMENT_INVITATIONS_READ_OWN,
  PERMISSIONS.RECRUITMENT_INVITATIONS_RESPOND,
  PERMISSIONS.RECRUITMENT_VISIBILITY_READ_OWN,
  PERMISSIONS.RECRUITMENT_VISIBILITY_MANAGE_OWN
]);

const BASELINE_INDIVIDUAL_PERMISSIONS = Object.freeze([
  PERMISSIONS.LEARNING_READ,
  PERMISSIONS.LEARNING_ENROLL,
  PERMISSIONS.ASSIGNMENTS_READ,
  PERMISSIONS.ASSESSMENTS_READ,
  PERMISSIONS.ASSESSMENTS_ATTEMPT,
  PERMISSIONS.CODING_READ,
  PERMISSIONS.CODING_SUBMIT,
  PERMISSIONS.HACKATHONS_READ,
  PERMISSIONS.HACKATHONS_PARTICIPATE,
  PERMISSIONS.COMMUNITY_READ,
  PERMISSIONS.COMMUNITY_POST,
  PERMISSIONS.AI_CAREER_COACH,
  PERMISSIONS.AI_STUDY_ASSISTANT,
  PERMISSIONS.AI_CODING_ASSISTANT,
  PERMISSIONS.AI_COMMUNITY_ASSISTANT,
  ...STUDENT_RECRUITMENT_PERMISSIONS
]);

const PLATFORM_SUPPORT_PERMISSIONS = Object.freeze([
  PERMISSIONS.USERS_READ,
  PERMISSIONS.USERS_VIEW_SESSIONS,
  PERMISSIONS.INSTITUTIONS_READ,
  PERMISSIONS.LEARNING_READ,
  PERMISSIONS.LEARNING_READ_DRAFTS,
  PERMISSIONS.ASSIGNMENTS_READ,
  PERMISSIONS.ASSESSMENTS_READ,
  PERMISSIONS.CODING_READ,
  PERMISSIONS.HACKATHONS_READ,
  PERMISSIONS.COMMUNITY_READ,
  PERMISSIONS.COMMUNITY_MODERATE,
  PERMISSIONS.SECURITY_VIEW_EVENTS,
  PERMISSIONS.INTEGRATIONS_READ,
  PERMISSIONS.PLATFORM_READ_METRICS,
  PERMISSIONS.PLATFORM_VIEW_AUDIT_LOGS,
  PERMISSIONS.RECRUITMENT_ADMIN_READ,
  PERMISSIONS.AI_ADMIN_INSIGHTS,
  PERMISSIONS.AI_USAGE_READ
]);

const PLATFORM_ADMIN_PERMISSIONS = Object.freeze([
  ...new Set([
    ...PLATFORM_SUPPORT_PERMISSIONS,
    PERMISSIONS.USERS_CREATE,
    PERMISSIONS.USERS_UPDATE,
    PERMISSIONS.USERS_DELETE,
    PERMISSIONS.USERS_MANAGE_ROLES,
    PERMISSIONS.USERS_SUSPEND,
    PERMISSIONS.USERS_ACTIVATE,
    PERMISSIONS.USERS_REVOKE_SESSIONS,
    PERMISSIONS.INSTITUTIONS_CREATE,
    PERMISSIONS.INSTITUTIONS_UPDATE,
    PERMISSIONS.INSTITUTIONS_DELETE,
    PERMISSIONS.INSTITUTIONS_APPROVE,
    PERMISSIONS.INSTITUTIONS_REVIEW_APPLICATIONS,
    PERMISSIONS.INSTITUTIONS_SUSPEND,
    PERMISSIONS.INSTITUTIONS_MANAGE_MEMBERS,
    PERMISSIONS.INSTITUTIONS_MANAGE_DOCUMENTS,
    PERMISSIONS.INSTITUTIONS_MANAGE_CUSTOM_FIELDS,
    PERMISSIONS.LEARNING_CREATE_COURSE,
    PERMISSIONS.LEARNING_UPDATE_COURSE,
    PERMISSIONS.LEARNING_DELETE_COURSE,
    PERMISSIONS.LEARNING_ENROLL,
    PERMISSIONS.LEARNING_MANAGE_ASSIGNMENTS,
    PERMISSIONS.ASSIGNMENTS_CREATE,
    PERMISSIONS.ASSIGNMENTS_UPDATE,
    PERMISSIONS.ASSIGNMENTS_DELETE,
    PERMISSIONS.ASSIGNMENTS_PUBLISH,
    PERMISSIONS.ASSIGNMENTS_MANAGE,
    PERMISSIONS.ASSESSMENTS_CREATE,
    PERMISSIONS.ASSESSMENTS_UPDATE,
    PERMISSIONS.ASSESSMENTS_DELETE,
    PERMISSIONS.ASSESSMENTS_ATTEMPT,
    PERMISSIONS.ASSESSMENTS_GRADE,
    PERMISSIONS.ASSESSMENTS_MANAGE_QUESTION_BANK,
    PERMISSIONS.CODING_SUBMIT,
    PERMISSIONS.CODING_CREATE_PROBLEM,
    PERMISSIONS.CODING_UPDATE_PROBLEM,
    PERMISSIONS.CODING_READ_HIDDEN_TESTS,
    PERMISSIONS.CODING_MANAGE_QUOTA,
    PERMISSIONS.HACKATHONS_PARTICIPATE,
    PERMISSIONS.HACKATHONS_MANAGE,
    PERMISSIONS.HACKATHONS_JUDGE,
    PERMISSIONS.HACKATHONS_MANAGE_SUBMISSIONS,
    PERMISSIONS.COMMUNITY_POST,
    PERMISSIONS.COMMUNITY_MANAGE_REPORTS,
    PERMISSIONS.CAREER_VERIFY_CREDENTIALS,
    PERMISSIONS.CAREER_VIEW_TALENT_POOL,
    PERMISSIONS.SECURITY_REVOKE_SESSIONS,
    PERMISSIONS.PLATFORM_MANAGE_SETTINGS,
    PERMISSIONS.RECRUITMENT_ADMIN_READ,
    PERMISSIONS.RECRUITMENT_ADMIN_MANAGE,
    PERMISSIONS.AI_CAREER_COACH,
    PERMISSIONS.AI_STUDY_ASSISTANT,
    PERMISSIONS.AI_CODING_ASSISTANT,
    PERMISSIONS.AI_TEACHER_ASSISTANT,
    PERMISSIONS.AI_INSTITUTION_INSIGHTS,
    PERMISSIONS.AI_COMMUNITY_ASSISTANT,
    PERMISSIONS.AI_SETTINGS_MANAGE
  ])
]);

// PLATFORM_SUPER_ADMIN receives all registered permissions automatically (central wildcard)
const PLATFORM_SUPER_ADMIN_PERMISSIONS = Object.freeze([...ALL_PERMISSIONS]);

const STUDENT_PERMISSIONS = Object.freeze([
  PERMISSIONS.INSTITUTIONS_READ,
  PERMISSIONS.LEARNING_READ,
  PERMISSIONS.LEARNING_ENROLL,
  PERMISSIONS.ASSIGNMENTS_READ,
  PERMISSIONS.ASSESSMENTS_READ,
  PERMISSIONS.ASSESSMENTS_ATTEMPT,
  PERMISSIONS.CODING_READ,
  PERMISSIONS.CODING_SUBMIT,
  PERMISSIONS.HACKATHONS_READ,
  PERMISSIONS.HACKATHONS_PARTICIPATE,
  PERMISSIONS.COMMUNITY_READ,
  PERMISSIONS.COMMUNITY_POST,
  PERMISSIONS.AI_CAREER_COACH,
  PERMISSIONS.AI_STUDY_ASSISTANT,
  PERMISSIONS.AI_CODING_ASSISTANT,
  PERMISSIONS.AI_COMMUNITY_ASSISTANT,
  ...STUDENT_RECRUITMENT_PERMISSIONS
]);

const RECRUITER_PERMISSIONS = Object.freeze([
  PERMISSIONS.RECRUITER_ORGANIZATION_READ,
  PERMISSIONS.RECRUITER_MEMBERS_READ,
  PERMISSIONS.RECRUITER_CANDIDATES_SEARCH,
  PERMISSIONS.RECRUITER_CANDIDATES_VIEW,
  PERMISSIONS.RECRUITER_CANDIDATES_SAVE,
  PERMISSIONS.RECRUITER_CANDIDATES_CONTACT,
  PERMISSIONS.RECRUITER_OPPORTUNITIES_READ,
  PERMISSIONS.RECRUITER_APPLICATIONS_READ,
  PERMISSIONS.RECRUITER_APPLICATIONS_MANAGE,
  PERMISSIONS.RECRUITER_INVITATIONS_CREATE,
  PERMISSIONS.RECRUITER_PIPELINE_MANAGE,
  PERMISSIONS.RECRUITER_AI_SEARCH,
  PERMISSIONS.AI_RECRUITER_INTELLIGENCE,
  PERMISSIONS.EMPLOYER_ORGANIZATION_VIEW,
  PERMISSIONS.EMPLOYER_TEAM_VIEW,
  PERMISSIONS.RECRUITMENT_ACCESS,
  PERMISSIONS.RECRUITMENT_VIEW,
  PERMISSIONS.RECRUITMENT_VIEW_APPLICANTS,
  PERMISSIONS.RECRUITMENT_MANAGE_APPLICATIONS
]);

const RECRUITER_ADMIN_PERMISSIONS = Object.freeze([
  ...new Set([
    ...RECRUITER_PERMISSIONS,
    PERMISSIONS.RECRUITER_ORGANIZATION_UPDATE,
    PERMISSIONS.RECRUITER_MEMBERS_MANAGE,
    PERMISSIONS.RECRUITER_OPPORTUNITIES_CREATE,
    PERMISSIONS.RECRUITER_OPPORTUNITIES_UPDATE,
    PERMISSIONS.RECRUITER_OPPORTUNITIES_PUBLISH,
    PERMISSIONS.EMPLOYER_ORGANIZATION_UPDATE,
    PERMISSIONS.EMPLOYER_ORGANIZATION_MANAGE_SETTINGS,
    PERMISSIONS.EMPLOYER_TEAM_INVITE,
    PERMISSIONS.EMPLOYER_TEAM_MANAGE,
    PERMISSIONS.EMPLOYER_TEAM_REMOVE,
    PERMISSIONS.EMPLOYER_MEMBERSHIP_ASSIGN_ROLES,
    PERMISSIONS.RECRUITMENT_CREATE,
    PERMISSIONS.RECRUITMENT_EDIT,
    PERMISSIONS.RECRUITMENT_PUBLISH,
    PERMISSIONS.RECRUITMENT_UNPUBLISH,
    PERMISSIONS.RECRUITMENT_CLOSE,
    PERMISSIONS.RECRUITMENT_ARCHIVE,
    PERMISSIONS.RECRUITMENT_ASSIGN,
    PERMISSIONS.RECRUITMENT_VIEW_ANALYTICS,
    PERMISSIONS.RECRUITMENT_MANAGE_ELIGIBILITY
  ])
]);

const EMPLOYER_ADMIN_PERMISSIONS = RECRUITER_ADMIN_PERMISSIONS;
const EMPLOYER_RECRUITER_PERMISSIONS = RECRUITER_PERMISSIONS;
const EMPLOYER_VIEWER_PERMISSIONS = Object.freeze([
  PERMISSIONS.RECRUITER_ORGANIZATION_READ,
  PERMISSIONS.RECRUITER_MEMBERS_READ,
  PERMISSIONS.RECRUITER_OPPORTUNITIES_READ,
  PERMISSIONS.RECRUITER_APPLICATIONS_READ,
  PERMISSIONS.EMPLOYER_ORGANIZATION_VIEW,
  PERMISSIONS.EMPLOYER_TEAM_VIEW,
  PERMISSIONS.RECRUITMENT_ACCESS,
  PERMISSIONS.RECRUITMENT_VIEW,
  PERMISSIONS.RECRUITMENT_VIEW_APPLICANTS,
  PERMISSIONS.RECRUITMENT_VIEW_ANALYTICS
]);

const RECRUITER_ASSIGNABLE_PERMISSIONS = Object.freeze([
  ...new Set([
    ...RECRUITER_PERMISSIONS,
    PERMISSIONS.RECRUITER_OPPORTUNITIES_CREATE,
    PERMISSIONS.RECRUITER_OPPORTUNITIES_UPDATE,
    PERMISSIONS.RECRUITER_OPPORTUNITIES_PUBLISH,
    PERMISSIONS.RECRUITMENT_CREATE,
    PERMISSIONS.RECRUITMENT_EDIT,
    PERMISSIONS.RECRUITMENT_PUBLISH,
    PERMISSIONS.RECRUITMENT_UNPUBLISH,
    PERMISSIONS.RECRUITMENT_CLOSE,
    PERMISSIONS.RECRUITMENT_ARCHIVE,
    PERMISSIONS.RECRUITMENT_ASSIGN,
    PERMISSIONS.RECRUITMENT_VIEW_ANALYTICS,
    PERMISSIONS.RECRUITMENT_MANAGE_ELIGIBILITY
  ])
]);

const PLACEMENT_HEAD_PERMISSIONS = Object.freeze([
  PERMISSIONS.INSTITUTIONS_READ,
  PERMISSIONS.LEARNING_READ,
  PERMISSIONS.CAREER_VIEW_TALENT_POOL,
  PERMISSIONS.AI_INSTITUTION_INSIGHTS,
  PERMISSIONS.RECRUITER_ORGANIZATION_READ,
  PERMISSIONS.RECRUITER_OPPORTUNITIES_READ,
  PERMISSIONS.RECRUITER_APPLICATIONS_READ,
  PERMISSIONS.RECRUITMENT_ACCESS,
  PERMISSIONS.RECRUITMENT_VIEW,
  PERMISSIONS.RECRUITMENT_CREATE,
  PERMISSIONS.RECRUITMENT_EDIT,
  PERMISSIONS.RECRUITMENT_PUBLISH,
  PERMISSIONS.RECRUITMENT_UNPUBLISH,
  PERMISSIONS.RECRUITMENT_CLOSE,
  PERMISSIONS.RECRUITMENT_ARCHIVE,
  PERMISSIONS.RECRUITMENT_ASSIGN,
  PERMISSIONS.RECRUITMENT_VIEW_APPLICANTS,
  PERMISSIONS.RECRUITMENT_MANAGE_APPLICATIONS,
  PERMISSIONS.RECRUITMENT_VIEW_ANALYTICS,
  PERMISSIONS.RECRUITMENT_MANAGE_ELIGIBILITY
]);

const INSTITUTION_MODERATOR_PERMISSIONS = Object.freeze([
  ...new Set([
    ...STUDENT_PERMISSIONS,
    PERMISSIONS.INSTITUTIONS_MANAGE_DOCUMENTS,
    PERMISSIONS.LEARNING_READ_DRAFTS,
    PERMISSIONS.LEARNING_MANAGE_ASSIGNMENTS,
    PERMISSIONS.ASSIGNMENTS_CREATE,
    PERMISSIONS.ASSIGNMENTS_UPDATE,
    PERMISSIONS.ASSIGNMENTS_DELETE,
    PERMISSIONS.ASSIGNMENTS_PUBLISH,
    PERMISSIONS.ASSIGNMENTS_MANAGE,
    PERMISSIONS.COMMUNITY_MODERATE,
    PERMISSIONS.COMMUNITY_MANAGE_REPORTS
  ])
]);

const INSTITUTION_TEACHER_PERMISSIONS = Object.freeze([
  ...new Set([
    ...STUDENT_PERMISSIONS,
    PERMISSIONS.LEARNING_READ_DRAFTS,
    PERMISSIONS.LEARNING_CREATE_COURSE,
    PERMISSIONS.LEARNING_UPDATE_COURSE,
    PERMISSIONS.LEARNING_DELETE_COURSE,
    PERMISSIONS.LEARNING_MANAGE_ASSIGNMENTS,
    PERMISSIONS.ASSIGNMENTS_CREATE,
    PERMISSIONS.ASSIGNMENTS_UPDATE,
    PERMISSIONS.ASSIGNMENTS_DELETE,
    PERMISSIONS.ASSIGNMENTS_PUBLISH,
    PERMISSIONS.ASSIGNMENTS_MANAGE,
    PERMISSIONS.ASSESSMENTS_CREATE,
    PERMISSIONS.ASSESSMENTS_UPDATE,
    PERMISSIONS.ASSESSMENTS_DELETE,
    PERMISSIONS.ASSESSMENTS_GRADE,
    PERMISSIONS.ASSESSMENTS_MANAGE_QUESTION_BANK,
    PERMISSIONS.CODING_CREATE_PROBLEM,
    PERMISSIONS.CODING_UPDATE_PROBLEM,
    PERMISSIONS.HACKATHONS_MANAGE,
    PERMISSIONS.HACKATHONS_JUDGE,
    PERMISSIONS.HACKATHONS_MANAGE_SUBMISSIONS,
    PERMISSIONS.AI_TEACHER_ASSISTANT
  ])
]);

const INSTITUTION_ADMIN_PERMISSIONS = Object.freeze([
  ...new Set([
    ...INSTITUTION_TEACHER_PERMISSIONS,
    ...INSTITUTION_MODERATOR_PERMISSIONS,
    PERMISSIONS.USERS_READ,
    PERMISSIONS.INSTITUTIONS_UPDATE,
    PERMISSIONS.INSTITUTIONS_MANAGE_MEMBERS,
    PERMISSIONS.INSTITUTIONS_MANAGE_DOCUMENTS,
    PERMISSIONS.INSTITUTIONS_MANAGE_CUSTOM_FIELDS,
    PERMISSIONS.CAREER_VERIFY_CREDENTIALS,
    PERMISSIONS.CAREER_VIEW_TALENT_POOL,
    PERMISSIONS.AI_INSTITUTION_INSIGHTS
  ])
]);

const ROLE_PERMISSIONS = Object.freeze({
  [PLATFORM_ROLES.PLATFORM_SUPER_ADMIN]: PLATFORM_SUPER_ADMIN_PERMISSIONS,
  [PLATFORM_ROLES.PLATFORM_ADMIN]: PLATFORM_ADMIN_PERMISSIONS,
  [PLATFORM_ROLES.PLATFORM_SUPPORT]: PLATFORM_SUPPORT_PERMISSIONS,
  [INSTITUTION_ROLES.INSTITUTION_ADMIN]: INSTITUTION_ADMIN_PERMISSIONS,
  [INSTITUTION_ROLES.PLACEMENT_HEAD]: PLACEMENT_HEAD_PERMISSIONS,
  [INSTITUTION_ROLES.INSTITUTION_TEACHER]: INSTITUTION_TEACHER_PERMISSIONS,
  [INSTITUTION_ROLES.INSTITUTION_MODERATOR]: INSTITUTION_MODERATOR_PERMISSIONS,
  [INSTITUTION_ROLES.STUDENT]: STUDENT_PERMISSIONS,
  [RECRUITER_ROLES.RECRUITER_ADMIN]: RECRUITER_ADMIN_PERMISSIONS,
  [RECRUITER_ROLES.RECRUITER]: RECRUITER_PERMISSIONS,
  [RECRUITER_ROLES.EMPLOYER_ADMIN]: EMPLOYER_ADMIN_PERMISSIONS,
  [RECRUITER_ROLES.EMPLOYER_RECRUITER]: EMPLOYER_RECRUITER_PERMISSIONS,
  [RECRUITER_ROLES.EMPLOYER_VIEWER]: EMPLOYER_VIEWER_PERMISSIONS,
  [ACCOUNT_TYPES.INDIVIDUAL_USER]: BASELINE_INDIVIDUAL_PERMISSIONS
});

const p = (key, module, label, description, sensitivity, scope, options = {}) =>
  Object.freeze({
    key,
    module,
    label,
    description,
    sensitivity,
    scope,
    assignable: options.assignable !== false,
    platformAdminOnly: Boolean(options.platformAdminOnly),
    usedBy: Object.freeze(options.usedBy || [])
  });

const PERMISSION_CATALOG = Object.freeze([
  // Users
  p(PERMISSIONS.USERS_READ, 'users', 'Read Users', 'View user directory, profiles, and account summaries', 'low', 'both', {
    usedBy: ['GET /api/v1/admin/users', 'GET /api/v1/admin/users/:userId']
  }),
  p(PERMISSIONS.USERS_CREATE, 'users', 'Create Users', 'Provision new platform user accounts', 'medium', 'platform', {
    platformAdminOnly: true,
    usedBy: ['Admin user provisioning']
  }),
  p(PERMISSIONS.USERS_UPDATE, 'users', 'Update Users', 'Edit permitted user profile fields and account metadata', 'high', 'platform', {
    platformAdminOnly: true,
    usedBy: ['PATCH /api/v1/admin/users/:userId', 'PATCH /api/v1/admin/users/:userId/status']
  }),
  p(PERMISSIONS.USERS_DELETE, 'users', 'Delete Users', 'Deactivate or remove user accounts', 'critical', 'platform', {
    platformAdminOnly: true,
    usedBy: ['PATCH /api/v1/admin/users/:userId/status']
  }),
  p(PERMISSIONS.USERS_MANAGE_ROLES, 'users', 'Manage User Roles', 'Assign or revoke platform roles for non-protected accounts', 'critical', 'platform', {
    platformAdminOnly: true,
    usedBy: ['PATCH /api/v1/admin/users/:userId/role', 'POST /api/v1/admin/users/:userId/platform-role']
  }),
  p(PERMISSIONS.USERS_SUSPEND, 'users', 'Suspend Users', 'Suspend active user accounts and invalidate active tokens', 'high', 'platform', {
    platformAdminOnly: true,
    usedBy: ['POST /api/v1/admin/users/:userId/suspend']
  }),
  p(PERMISSIONS.USERS_ACTIVATE, 'users', 'Activate Users', 'Reactivate suspended or deactivated user accounts', 'high', 'platform', {
    platformAdminOnly: true,
    usedBy: ['POST /api/v1/admin/users/:userId/activate']
  }),
  p(PERMISSIONS.USERS_VIEW_SESSIONS, 'users', 'View User Sessions', 'Inspect active and revoked refresh-token session metadata', 'medium', 'platform', {
    usedBy: ['GET /api/v1/admin/users/:userId/sessions', 'GET /api/v1/admin/sessions']
  }),
  p(PERMISSIONS.USERS_REVOKE_SESSIONS, 'users', 'Revoke User Sessions', 'Force logout of individual or all user sessions', 'high', 'platform', {
    platformAdminOnly: true,
    usedBy: ['POST /api/v1/admin/users/:userId/revoke-sessions', 'POST /api/v1/admin/users/:userId/sessions/:sessionId/revoke']
  }),

  // Institutions
  p(PERMISSIONS.INSTITUTIONS_READ, 'institutions', 'Read Institutions', 'Inspect institution profile and scoped directory', 'low', 'both', {
    usedBy: ['GET /api/v1/admin/institutions', 'GET /api/v1/admin/institutions/:institutionId', 'GET /api/v1/institutions/:institutionId']
  }),
  p(PERMISSIONS.INSTITUTIONS_CREATE, 'institutions', 'Create Institutions', 'Create new institutions on the platform', 'high', 'platform', {
    platformAdminOnly: true,
    usedBy: ['POST /api/v1/admin/institutions', 'POST /api/v1/institutions']
  }),
  p(PERMISSIONS.INSTITUTIONS_UPDATE, 'institutions', 'Update Institutions', 'Edit institution profile, metadata, and scoped settings', 'medium', 'both', {
    usedBy: ['PATCH /api/v1/admin/institutions/:institutionId']
  }),
  p(PERMISSIONS.INSTITUTIONS_DELETE, 'institutions', 'Delete Institutions', 'Deactivate or archive institution records', 'critical', 'platform', {
    platformAdminOnly: true,
    usedBy: ['POST /api/v1/admin/institutions/:institutionId/suspend']
  }),
  p(PERMISSIONS.INSTITUTIONS_APPROVE, 'institutions', 'Approve Institutions', 'Approve institution verification requests', 'high', 'platform', {
    platformAdminOnly: true,
    usedBy: ['POST /api/v1/admin/institutions/:institutionId/approve']
  }),
  p(PERMISSIONS.INSTITUTIONS_REVIEW_APPLICATIONS, 'institutions', 'Review Organization Applications', 'Inspect, note, approve, or reject public organization onboarding applications', 'high', 'platform', {
    platformAdminOnly: true,
    usedBy: [
      'GET /api/v1/admin/organization-applications',
      'POST /api/v1/admin/organization-applications/:applicationId/approve',
      'POST /api/v1/admin/organization-applications/:applicationId/reject'
    ]
  }),
  p(PERMISSIONS.USERS_MANAGE_PERMISSIONS, 'users', 'Manage Granular Permissions', 'Assign or revoke granular permission overrides on platform/admin accounts (Super Admin only)', 'critical', 'platform', {
    platformAdminOnly: true,
    usedBy: ['GET /api/v1/admin/users/:userId/permissions', 'PUT /api/v1/admin/users/:userId/permissions']
  }),
  p(PERMISSIONS.INSTITUTIONS_SUSPEND, 'institutions', 'Suspend Institutions', 'Suspend or reactivate institution accounts', 'high', 'platform', {
    platformAdminOnly: true,
    usedBy: ['POST /api/v1/admin/institutions/:institutionId/suspend', 'POST /api/v1/admin/institutions/:institutionId/activate']
  }),
  p(PERMISSIONS.INSTITUTIONS_MANAGE_MEMBERS, 'institutions', 'Manage Institution Members', 'Invite, assign scoped roles, and update institution memberships', 'high', 'both', {
    usedBy: [
      'GET /api/v1/admin/institutions/:institutionId/members',
      'POST /api/v1/admin/institutions/:institutionId/members',
      'PATCH /api/v1/admin/institutions/:institutionId/members/:membershipId',
      'DELETE /api/v1/admin/institutions/:institutionId/members/:membershipId'
    ]
  }),
  p(PERMISSIONS.INSTITUTIONS_MANAGE_DOCUMENTS, 'institutions', 'Manage Institution Documents', 'Review, verify, or reject tenant verification documents', 'high', 'both', {
    usedBy: ['GET /api/v1/admin/documents', 'PATCH /api/v1/admin/documents/:documentId/verify', 'POST /api/v1/tenant-documents/:id/verify']
  }),
  p(PERMISSIONS.INSTITUTIONS_MANAGE_CUSTOM_FIELDS, 'institutions', 'Manage Custom Fields', 'Create and administer institution custom field schemas', 'medium', 'both', {
    usedBy: ['POST /api/v1/custom-fields', 'PATCH /api/v1/custom-fields/:id']
  }),

  // Learning
  p(PERMISSIONS.LEARNING_READ, 'learning', 'Read Courses', 'Browse published courses, modules, and lessons', 'low', 'both', {
    usedBy: ['GET /api/v1/courses', 'GET /api/v1/admin/learning/overview']
  }),
  p(PERMISSIONS.LEARNING_READ_DRAFTS, 'learning', 'Read Course Drafts', 'Inspect unpublished draft courses and lessons within authorized scope', 'medium', 'both', {
    usedBy: ['GET /api/v1/courses?status=draft', 'GET /api/v1/admin/learning/overview']
  }),
  p(PERMISSIONS.LEARNING_CREATE_COURSE, 'learning', 'Create Courses', 'Author new courses within permitted scope', 'medium', 'both', {
    usedBy: ['POST /api/v1/courses']
  }),
  p(PERMISSIONS.LEARNING_UPDATE_COURSE, 'learning', 'Update Courses', 'Modify course content, curriculum, and publish status', 'medium', 'both', {
    usedBy: ['PATCH /api/v1/courses/:courseId', 'PATCH /api/v1/admin/learning/courses/:courseId/status']
  }),
  p(PERMISSIONS.LEARNING_DELETE_COURSE, 'learning', 'Delete Courses', 'Archive or remove courses within permitted scope', 'high', 'both', {
    usedBy: ['PATCH /api/v1/admin/learning/courses/:courseId/status']
  }),
  p(PERMISSIONS.LEARNING_ENROLL, 'learning', 'Enroll in Courses', 'Enroll in courses and track lesson completion', 'low', 'both', {
    usedBy: ['POST /api/v1/courses/:courseId/enrollments']
  }),
  p(PERMISSIONS.LEARNING_MANAGE_ASSIGNMENTS, 'learning', 'Manage Assignments', 'Create assignments and grade student submissions', 'medium', 'both', {
    usedBy: ['POST /api/v1/courses/:courseId/assignments', 'PATCH /api/v1/assignment-submissions/:id/grade']
  }),

  // Assignments
  p(PERMISSIONS.ASSIGNMENTS_CREATE, 'assignments', 'Create Assignments', 'Create draft or published assignments for authorized courses and student groups', 'medium', 'both', {
    usedBy: ['POST /api/v1/assignments', 'POST /api/v1/courses/:courseId/assignments']
  }),
  p(PERMISSIONS.ASSIGNMENTS_READ, 'assignments', 'Read Assignments', 'View published or authorized draft assignments', 'low', 'both', {
    usedBy: ['GET /api/v1/assignments', 'GET /api/v1/assignments/me', 'GET /api/v1/assignments/:assignmentId']
  }),
  p(PERMISSIONS.ASSIGNMENTS_UPDATE, 'assignments', 'Update Assignments', 'Edit assignment instructions, due dates, marks, or audience within scope', 'medium', 'both', {
    usedBy: ['PATCH /api/v1/assignments/:assignmentId']
  }),
  p(PERMISSIONS.ASSIGNMENTS_DELETE, 'assignments', 'Delete Assignments', 'Safely archive or delete assignments within authorized scope', 'high', 'both', {
    usedBy: ['DELETE /api/v1/assignments/:assignmentId']
  }),
  p(PERMISSIONS.ASSIGNMENTS_PUBLISH, 'assignments', 'Publish Assignments', 'Publish draft assignments to students and trigger student notifications', 'medium', 'both', {
    usedBy: ['POST /api/v1/assignments/:assignmentId/publish', 'POST /api/v1/assignments']
  }),
  p(PERMISSIONS.ASSIGNMENTS_MANAGE, 'assignments', 'Manage Assignments', 'Administer assignments, review student submissions, and retry failed notifications', 'medium', 'both', {
    usedBy: ['GET /api/v1/assignments/manage', 'GET /api/v1/assignments/:assignmentId/submissions', 'POST /api/v1/assignments/:assignmentId/retry-notifications']
  }),

  // Assessments
  p(PERMISSIONS.ASSESSMENTS_READ, 'assessments', 'Read Assessments', 'View published exams and assessment schedules', 'low', 'both', {
    usedBy: ['GET /api/v1/exams', 'GET /api/v1/admin/assessments/overview']
  }),
  p(PERMISSIONS.ASSESSMENTS_CREATE, 'assessments', 'Create Assessments', 'Create exams and assessment configurations', 'medium', 'both', {
    usedBy: ['POST /api/v1/exams']
  }),
  p(PERMISSIONS.ASSESSMENTS_UPDATE, 'assessments', 'Update Assessments', 'Modify exam metadata and lifecycle status', 'medium', 'both', {
    usedBy: ['PATCH /api/v1/exams/:examId']
  }),
  p(PERMISSIONS.ASSESSMENTS_DELETE, 'assessments', 'Delete Assessments', 'Archive or delete assessments within scope', 'high', 'both', {
    usedBy: ['DELETE /api/v1/exams/:examId']
  }),
  p(PERMISSIONS.ASSESSMENTS_ATTEMPT, 'assessments', 'Attempt Assessments', 'Start, save drafts, and submit exam attempts', 'low', 'both', {
    usedBy: ['POST /api/v1/exams/:examId/attempts']
  }),
  p(PERMISSIONS.ASSESSMENTS_GRADE, 'assessments', 'Grade Assessments', 'Evaluate and finalize exam submissions', 'medium', 'both', {
    usedBy: ['POST /api/v1/attempts/:attemptId/grade']
  }),
  p(PERMISSIONS.ASSESSMENTS_MANAGE_QUESTION_BANK, 'assessments', 'Manage Question Banks', 'Author and manage scoped question banks', 'medium', 'both', {
    usedBy: ['POST /api/v1/question-banks']
  }),

  // Coding
  p(PERMISSIONS.CODING_READ, 'coding', 'Read Coding Problems', 'Browse published coding problems and arena metadata', 'low', 'both', {
    usedBy: ['GET /api/v1/coding/problems', 'GET /api/v1/admin/coding/overview']
  }),
  p(PERMISSIONS.CODING_SUBMIT, 'coding', 'Submit Code', 'Run code and submit judge solutions in the Coding Arena', 'low', 'both', {
    usedBy: ['POST /api/v1/coding/run', 'POST /api/v1/coding/submissions']
  }),
  p(PERMISSIONS.CODING_CREATE_PROBLEM, 'coding', 'Create Coding Problems', 'Author new coding problems (teachers create drafts in scope)', 'medium', 'both', {
    usedBy: ['POST /api/v1/coding/problems']
  }),
  p(PERMISSIONS.CODING_UPDATE_PROBLEM, 'coding', 'Update Coding Problems', 'Edit coding problems and manage lifecycle status', 'medium', 'both', {
    usedBy: ['PATCH /api/v1/coding/problems/:idOrSlug', 'POST /api/v1/coding/problems/:idOrSlug/publish']
  }),
  p(PERMISSIONS.CODING_READ_HIDDEN_TESTS, 'coding', 'Read Hidden Test Cases', 'Inspect judge hidden test inputs/outputs for administration', 'critical', 'platform', {
    platformAdminOnly: true,
    usedBy: ['GET /api/v1/coding/problems/:idOrSlug/manage']
  }),
  p(PERMISSIONS.CODING_MANAGE_QUOTA, 'coding', 'Manage Coding Quota', 'Inspect execution quota ledger, settle reservations, trigger sweeps, and view discrepancies', 'critical', 'platform', {
    platformAdminOnly: true,
    usedBy: [
      'GET /api/v1/coding/admin/quota',
      'GET /api/v1/coding/admin/reservations',
      'POST /api/v1/coding/admin/reservations/:reservationId/settle',
      'POST /api/v1/coding/admin/quota/sweep',
      'GET /api/v1/coding/admin/discrepancies'
    ]
  }),

  // Hackathons (future module)
  p(PERMISSIONS.HACKATHONS_READ, 'hackathons', 'Read Hackathons', 'View hackathon announcements and tracks (future module)', 'low', 'both', {
    usedBy: ['Future Module 5']
  }),
  p(PERMISSIONS.HACKATHONS_PARTICIPATE, 'hackathons', 'Participate in Hackathons', 'Register teams and submit hackathon projects (future module)', 'low', 'both', {
    usedBy: ['Future Module 5']
  }),
  p(PERMISSIONS.HACKATHONS_MANAGE, 'hackathons', 'Manage Hackathons', 'Create and administer hackathon events (future module)', 'medium', 'both', {
    usedBy: ['Future Module 5']
  }),
  p(PERMISSIONS.HACKATHONS_JUDGE, 'hackathons', 'Judge Hackathons', 'Score and evaluate hackathon submissions (future module)', 'medium', 'both', {
    usedBy: ['Future Module 5']
  }),
  p(PERMISSIONS.HACKATHONS_MANAGE_SUBMISSIONS, 'hackathons', 'Manage Hackathon Submissions', 'Review and moderate hackathon entries (future module)', 'medium', 'both', {
    usedBy: ['Future Module 5']
  }),

  // Community (future module)
  p(PERMISSIONS.COMMUNITY_READ, 'community', 'Read Community', 'View community forums and peer reviews (future module)', 'low', 'both', {
    usedBy: ['Future Community Module']
  }),
  p(PERMISSIONS.COMMUNITY_POST, 'community', 'Post in Community', 'Create posts and comments in community discussions (future module)', 'low', 'both', {
    usedBy: ['Future Community Module']
  }),
  p(PERMISSIONS.COMMUNITY_MODERATE, 'community', 'Moderate Community', 'Moderate flagged community posts and discussions', 'medium', 'both', {
    usedBy: ['Future Community Moderation']
  }),
  p(PERMISSIONS.COMMUNITY_MANAGE_REPORTS, 'community', 'Manage Community Reports', 'Triage and resolve community moderation reports', 'medium', 'both', {
    usedBy: ['Future Community Moderation']
  }),

  // Career Passport (future module)
  p(PERMISSIONS.CAREER_VERIFY_CREDENTIALS, 'career', 'Verify Career Credentials', 'Verify institutional badges and credentials (future module)', 'high', 'both', {
    usedBy: ['Future Module 6']
  }),
  p(PERMISSIONS.CAREER_VIEW_TALENT_POOL, 'career', 'View Talent Pool', 'Browse verified institutional talent metrics (future module)', 'medium', 'both', {
    usedBy: ['Future Module 6']
  }),

  // Security
  p(PERMISSIONS.SECURITY_VIEW_EVENTS, 'security', 'View Security Events', 'Inspect security events, failed logins, and token reuse alerts', 'high', 'platform', {
    usedBy: ['GET /api/v1/admin/security/events']
  }),
  p(PERMISSIONS.SECURITY_REVOKE_SESSIONS, 'security', 'Revoke Security Sessions', 'Terminate suspicious or compromised user refresh sessions', 'critical', 'platform', {
    platformAdminOnly: true,
    usedBy: ['POST /api/v1/admin/users/:userId/revoke-sessions', 'POST /api/v1/admin/users/:userId/sessions/:sessionId/revoke']
  }),

  // Integrations
  p(PERMISSIONS.INTEGRATIONS_READ, 'integrations', 'View Integrations Status', 'Inspect non-secret status of OAuth, SMTP, and compiler providers', 'medium', 'platform', {
    usedBy: ['GET /api/v1/admin/integrations']
  }),
  p(PERMISSIONS.INTEGRATIONS_MANAGE, 'integrations', 'Manage Integrations', 'Configure integration toggles and operational policies', 'critical', 'platform', {
    platformAdminOnly: true,
    usedBy: ['PATCH /api/v1/admin/settings']
  }),

  // Platform operations
  p(PERMISSIONS.PLATFORM_READ_METRICS, 'platform', 'Read Platform Metrics', 'View platform-wide analytics, KPIs, and activity trends', 'medium', 'platform', {
    usedBy: ['GET /api/v1/admin/dashboard/overview', 'GET /api/v1/admin/dashboard/activity', 'GET /api/v1/admin/dashboard/module-statistics']
  }),
  p(PERMISSIONS.PLATFORM_MANAGE_SETTINGS, 'platform', 'Manage Platform Settings', 'Update persisted platform policies and operational settings', 'critical', 'platform', {
    platformAdminOnly: true,
    usedBy: ['GET /api/v1/admin/settings', 'PATCH /api/v1/admin/settings']
  }),
  p(PERMISSIONS.PLATFORM_MANAGE_INTEGRATIONS, 'platform', 'Manage Platform Integrations', 'Govern platform-level external provider availability flags', 'critical', 'platform', {
    platformAdminOnly: true,
    usedBy: ['PATCH /api/v1/admin/settings']
  }),
  p(PERMISSIONS.PLATFORM_MANAGE_FEATURE_FLAGS, 'platform', 'Manage Feature Flags', 'Toggle platform feature and module availability flags', 'critical', 'platform', {
    platformAdminOnly: true,
    usedBy: ['PATCH /api/v1/admin/settings']
  }),
  p(PERMISSIONS.PLATFORM_VIEW_AUDIT_LOGS, 'platform', 'View Audit Logs', 'Search and inspect append-only security audit trail', 'high', 'platform', {
    usedBy: ['GET /api/v1/admin/audit-logs', 'GET /api/v1/admin/audit-logs/:auditId']
  }),
  p(PERMISSIONS.PLATFORM_MANAGE_ADMINS, 'platform', 'Manage Platform Admins', 'Promote, demote, or suspend PLATFORM_ADMIN and PLATFORM_SUPER_ADMIN accounts', 'critical', 'platform', {
    platformAdminOnly: true,
    usedBy: ['POST /api/v1/admin/users/:userId/platform-role', 'PATCH /api/v1/admin/users/:userId/role', 'POST /api/v1/admin/users/:userId/suspend']
  }),
  p(PERMISSIONS.PLATFORM_GLOBAL_DATA_READ, 'platform', 'Inspect Global Platform Data', 'Search and read cross-tenant domain records in Super Admin Global Data Management', 'critical', 'platform', {
    platformAdminOnly: true,
    usedBy: ['GET /api/v1/admin/data/summary', 'GET /api/v1/admin/data/:domain']
  }),
  p(PERMISSIONS.PLATFORM_GLOBAL_DATA_MANAGE, 'platform', 'Manage Global Platform Data', 'Archive, suspend, or soft-delete platform records across domains (Super Admin only)', 'critical', 'platform', {
    platformAdminOnly: true,
    usedBy: ['PATCH /api/v1/admin/data/:domain/:recordId/status', 'DELETE /api/v1/admin/data/:domain/:recordId']
  }),

  // Recruiter Organization & Talent Marketplace
  p(PERMISSIONS.RECRUITER_ORGANIZATION_READ, 'recruitment', 'Read Recruiter Organization', 'View own recruiter organization profile and dashboard summary', 'low', 'recruiter', {
    usedBy: ['GET /api/v1/recruitment/recruiter/organization', 'GET /api/v1/recruitment/recruiter/overview']
  }),
  p(PERMISSIONS.RECRUITER_ORGANIZATION_UPDATE, 'recruitment', 'Update Recruiter Organization', 'Edit own recruiter organization profile and submit verification', 'high', 'recruiter', {
    usedBy: ['PATCH /api/v1/recruitment/recruiter/organization', 'POST /api/v1/recruitment/recruiter/verification']
  }),
  p(PERMISSIONS.RECRUITER_MEMBERS_READ, 'recruitment', 'Read Recruiter Team', 'View members belonging to own recruiter organization', 'low', 'recruiter', {
    usedBy: ['GET /api/v1/recruitment/recruiter/members']
  }),
  p(PERMISSIONS.RECRUITER_MEMBERS_MANAGE, 'recruitment', 'Manage Recruiter Team', 'Invite, update roles/permissions, and remove members of own recruiter org', 'high', 'recruiter', {
    usedBy: ['POST /api/v1/recruitment/recruiter/members', 'PATCH /api/v1/recruitment/recruiter/members/:memberId', 'DELETE /api/v1/recruitment/recruiter/members/:memberId']
  }),
  p(PERMISSIONS.RECRUITER_CANDIDATES_SEARCH, 'recruitment', 'Search Discoverable Candidates', 'Query discoverable student profiles within authorized filters', 'medium', 'recruiter', {
    usedBy: ['GET /api/v1/recruitment/recruiter/candidates']
  }),
  p(PERMISSIONS.RECRUITER_CANDIDATES_VIEW, 'recruitment', 'View Candidate Career Passport', 'Inspect consent-filtered candidate Career Passport profile', 'medium', 'recruiter', {
    usedBy: ['GET /api/v1/recruitment/recruiter/candidates/:candidateId']
  }),
  p(PERMISSIONS.RECRUITER_CANDIDATES_SAVE, 'recruitment', 'Shortlist Candidates', 'Save and manage candidate shortlists inside own recruiter org', 'low', 'recruiter', {
    usedBy: ['GET /api/v1/recruitment/recruiter/shortlists', 'POST /api/v1/recruitment/recruiter/shortlists']
  }),
  p(PERMISSIONS.RECRUITER_CANDIDATES_CONTACT, 'recruitment', 'Request Candidate Contact', 'Send consent-gated contact requests to discoverable candidates', 'high', 'recruiter', {
    usedBy: ['POST /api/v1/recruitment/recruiter/candidates/:candidateId/contact-requests']
  }),
  p(PERMISSIONS.RECRUITER_OPPORTUNITIES_CREATE, 'recruitment', 'Create Opportunities', 'Create draft jobs and internships for own recruiter organization', 'low', 'recruiter', {
    usedBy: ['POST /api/v1/recruitment/recruiter/opportunities']
  }),
  p(PERMISSIONS.RECRUITER_OPPORTUNITIES_READ, 'recruitment', 'Read Org Opportunities', 'View all opportunities owned by own recruiter organization', 'low', 'recruiter', {
    usedBy: ['GET /api/v1/recruitment/recruiter/opportunities']
  }),
  p(PERMISSIONS.RECRUITER_OPPORTUNITIES_UPDATE, 'recruitment', 'Update Org Opportunities', 'Edit, close, or archive opportunities owned by own recruiter org', 'medium', 'recruiter', {
    usedBy: ['PATCH /api/v1/recruitment/recruiter/opportunities/:opportunityId']
  }),
  p(PERMISSIONS.RECRUITER_OPPORTUNITIES_PUBLISH, 'recruitment', 'Publish Opportunities', 'Publish verified organization opportunities to candidates', 'medium', 'recruiter', {
    usedBy: ['POST /api/v1/recruitment/recruiter/opportunities/:opportunityId/publish']
  }),
  p(PERMISSIONS.RECRUITER_APPLICATIONS_READ, 'recruitment', 'Read Applications', 'View applications received for own recruiter org opportunities', 'medium', 'recruiter', {
    usedBy: ['GET /api/v1/recruitment/recruiter/applications']
  }),
  p(PERMISSIONS.RECRUITER_APPLICATIONS_MANAGE, 'recruitment', 'Manage Applications', 'Update application statuses and interview details', 'high', 'recruiter', {
    usedBy: ['PATCH /api/v1/recruitment/recruiter/applications/:applicationId/status']
  }),
  p(PERMISSIONS.RECRUITER_INVITATIONS_CREATE, 'recruitment', 'Invite Candidates', 'Send opportunity invitations to discoverable candidates', 'medium', 'recruiter', {
    usedBy: ['POST /api/v1/recruitment/recruiter/invitations']
  }),
  p(PERMISSIONS.RECRUITER_PIPELINE_MANAGE, 'recruitment', 'Manage Talent Pipeline', 'Move candidates through stages and record private org notes/decisions', 'high', 'recruiter', {
    usedBy: ['GET /api/v1/recruitment/recruiter/pipeline', 'PATCH /api/v1/recruitment/recruiter/pipeline/:entryId']
  }),
  p(PERMISSIONS.RECRUITER_AI_SEARCH, 'recruitment', 'AI Talent Search', 'Run structured natural-language candidate discovery backed by explainable scoring', 'medium', 'recruiter', {
    usedBy: ['POST /api/v1/recruitment/recruiter/ai/search']
  }),

  // Student & Learner Recruitment Marketplace
  p(PERMISSIONS.RECRUITMENT_OPPORTUNITIES_READ, 'recruitment', 'Browse Career Opportunities', 'Browse published opportunities and bookmark listings', 'low', 'global', {
    usedBy: ['GET /api/v1/recruitment/opportunities']
  }),
  p(PERMISSIONS.RECRUITMENT_APPLICATIONS_CREATE, 'recruitment', 'Apply to Opportunities', 'Submit applications using consented Career Passport data', 'low', 'global', {
    usedBy: ['POST /api/v1/recruitment/opportunities/:opportunityId/apply']
  }),
  p(PERMISSIONS.RECRUITMENT_APPLICATIONS_READ_OWN, 'recruitment', 'View Own Applications', 'Track own submitted applications and status history', 'low', 'global', {
    usedBy: ['GET /api/v1/recruitment/applications/me']
  }),
  p(PERMISSIONS.RECRUITMENT_APPLICATIONS_WITHDRAW, 'recruitment', 'Withdraw Own Applications', 'Withdraw active job or internship applications', 'low', 'global', {
    usedBy: ['POST /api/v1/recruitment/applications/:applicationId/withdraw']
  }),
  p(PERMISSIONS.RECRUITMENT_INVITATIONS_READ_OWN, 'recruitment', 'View Recruiter Invitations', 'Inspect recruiter invitations and contact requests', 'low', 'global', {
    usedBy: ['GET /api/v1/recruitment/invitations/me', 'GET /api/v1/recruitment/contact-requests/me']
  }),
  p(PERMISSIONS.RECRUITMENT_INVITATIONS_RESPOND, 'recruitment', 'Respond to Invitations', 'Accept or decline recruiter invitations and contact requests', 'low', 'global', {
    usedBy: ['POST /api/v1/recruitment/invitations/:invitationId/respond', 'POST /api/v1/recruitment/contact-requests/:requestId/respond']
  }),
  p(PERMISSIONS.RECRUITMENT_VISIBILITY_READ_OWN, 'recruitment', 'Read Career Visibility', 'View own recruiter discoverability settings and profile access audit history', 'low', 'global', {
    usedBy: ['GET /api/v1/recruitment/visibility/me', 'GET /api/v1/recruitment/visibility/me/access-history']
  }),
  p(PERMISSIONS.RECRUITMENT_VISIBILITY_MANAGE_OWN, 'recruitment', 'Manage Career Visibility', 'Update discoverability mode, section sharing toggles, and revoke consent', 'medium', 'global', {
    usedBy: ['PATCH /api/v1/recruitment/visibility/me', 'POST /api/v1/recruitment/visibility/me/revoke-org']
  }),

  // Platform Recruitment Governance
  p(PERMISSIONS.RECRUITMENT_ADMIN_READ, 'recruitment', 'Read Recruitment Governance', 'Inspect recruiter organizations, reported opportunities, and audit logs', 'medium', 'platform', {
    usedBy: ['GET /api/v1/admin/recruitment/overview', 'GET /api/v1/admin/recruitment/organizations']
  }),
  p(PERMISSIONS.RECRUITMENT_ADMIN_MANAGE, 'recruitment', 'Manage Recruitment Governance', 'Approve, reject, or suspend recruiter orgs, moderate jobs, and update recruitment settings', 'critical', 'platform', {
    platformAdminOnly: true,
    usedBy: ['PATCH /api/v1/admin/recruitment/organizations/:orgId/verification', 'PATCH /api/v1/admin/recruitment/opportunities/:opportunityId/moderate']
  }),
  p(PERMISSIONS.RECRUITMENT_ACCESS, 'recruitment', 'Access Recruitment Portal', 'See and enter the For Recruiters management portal within authorized scope', 'medium', 'both', {
    usedBy: ['GET /api/v1/recruitment/recruiter/overview', 'Sidebar For Recruiters visibility']
  }),
  p(PERMISSIONS.RECRUITMENT_VIEW, 'recruitment', 'View Recruitment Opportunities', 'Inspect drafted, published, closed, and archived opportunities within authorized scope', 'low', 'both', {
    usedBy: ['GET /api/v1/recruitment/recruiter/opportunities', 'GET /api/v1/recruitment/recruiter/opportunities/:opportunityId']
  }),
  p(PERMISSIONS.RECRUITMENT_CREATE, 'recruitment', 'Create Recruitment Opportunities', 'Create job, internship, or campus placement opportunities within authorized scope', 'medium', 'both', {
    usedBy: ['POST /api/v1/recruitment/recruiter/opportunities']
  }),
  p(PERMISSIONS.RECRUITMENT_EDIT, 'recruitment', 'Edit Recruitment Opportunities', 'Update opportunity details, deadlines, and descriptions within scope', 'medium', 'both', {
    usedBy: ['PATCH /api/v1/recruitment/recruiter/opportunities/:opportunityId']
  }),
  p(PERMISSIONS.RECRUITMENT_PUBLISH, 'recruitment', 'Publish / Unpublish Opportunities', 'Publish opportunities to eligible candidates or return them to draft', 'high', 'both', {
    usedBy: ['POST /api/v1/recruitment/recruiter/opportunities/:opportunityId/publish', 'POST /api/v1/recruitment/recruiter/opportunities/:opportunityId/unpublish']
  }),
  p(PERMISSIONS.RECRUITMENT_CLOSE, 'recruitment', 'Close Recruitment Opportunities', 'Close active opportunities to prevent new candidate applications', 'medium', 'both', {
    usedBy: ['POST /api/v1/recruitment/recruiter/opportunities/:opportunityId/close']
  }),
  p(PERMISSIONS.RECRUITMENT_ARCHIVE, 'recruitment', 'Archive Recruitment Opportunities', 'Archive historical recruitment opportunities', 'medium', 'both', {
    usedBy: ['POST /api/v1/recruitment/recruiter/opportunities/:opportunityId/archive']
  }),
  p(PERMISSIONS.RECRUITMENT_ASSIGN, 'recruitment', 'Assign Opportunity Recruiters', 'Assign authorized recruiters or placement coordinators to an opportunity', 'high', 'both', {
    usedBy: ['POST /api/v1/recruitment/recruiter/opportunities/:opportunityId/assign']
  }),
  p(PERMISSIONS.RECRUITMENT_VIEW_APPLICANTS, 'recruitment', 'View Opportunity Applicants', 'View applicant submissions and consented Career Passport summaries within scope', 'high', 'both', {
    usedBy: ['GET /api/v1/recruitment/recruiter/applications', 'GET /api/v1/recruitment/recruiter/opportunities/:opportunityId/applicants']
  }),
  p(PERMISSIONS.RECRUITMENT_MANAGE_APPLICATIONS, 'recruitment', 'Manage Applicant Statuses', 'Advance, shortlist, interview, select, or reject applicants within scope', 'high', 'both', {
    usedBy: ['PATCH /api/v1/recruitment/recruiter/applications/:applicationId/status']
  }),
  p(PERMISSIONS.RECRUITMENT_VIEW_ANALYTICS, 'recruitment', 'View Placement & Hiring Analytics', 'View scoped placement and hiring funnel analytics', 'medium', 'both', {
    usedBy: ['GET /api/v1/recruitment/recruiter/analytics']
  }),
  p(PERMISSIONS.RECRUITMENT_MANAGE_ELIGIBILITY, 'recruitment', 'Manage Opportunity Eligibility', 'Configure CGPA, department, graduation year, and partner organization eligibility rules', 'high', 'both', {
    usedBy: ['POST /api/v1/recruitment/recruiter/opportunities', 'PATCH /api/v1/recruitment/recruiter/opportunities/:opportunityId']
  }),
  p(PERMISSIONS.RECRUITMENT_MANAGE_ALL, 'recruitment', 'Manage Global Recruitment', 'Platform-wide recruitment and placement administration across all institutions and companies', 'critical', 'platform', {
    platformAdminOnly: true,
    usedBy: ['Platform-wide recruitment governance endpoints']
  }),
  p(PERMISSIONS.RECRUITMENT_UNPUBLISH, 'recruitment', 'Unpublish Opportunities', 'Return published opportunities back to draft status within authorized scope', 'medium', 'both', {
    usedBy: ['POST /api/v1/recruitment/recruiter/opportunities/:opportunityId/unpublish']
  }),
  p(PERMISSIONS.EMPLOYER_ORGANIZATION_VIEW, 'recruitment', 'View Employer Organization', 'Read own employer company profile and status', 'low', 'recruiter', {
    usedBy: ['GET /api/v1/recruitment/recruiter/organization']
  }),
  p(PERMISSIONS.EMPLOYER_ORGANIZATION_UPDATE, 'recruitment', 'Update Employer Organization', 'Edit employer company profile details and logo', 'high', 'recruiter', {
    usedBy: ['PATCH /api/v1/recruitment/recruiter/organization']
  }),
  p(PERMISSIONS.EMPLOYER_ORGANIZATION_MANAGE_SETTINGS, 'recruitment', 'Manage Employer Settings', 'Configure employer recruitment workflow preferences', 'high', 'recruiter', {
    usedBy: ['PATCH /api/v1/recruitment/recruiter/organization']
  }),
  p(PERMISSIONS.EMPLOYER_TEAM_VIEW, 'recruitment', 'View Employer Team', 'List employer team members and pending invitations', 'low', 'recruiter', {
    usedBy: ['GET /api/v1/recruitment/recruiter/members', 'GET /api/v1/recruitment/recruiter/invitations/team']
  }),
  p(PERMISSIONS.EMPLOYER_TEAM_INVITE, 'recruitment', 'Invite Employer Team Members', 'Send and revoke single-use email invitations for employer team members', 'high', 'recruiter', {
    usedBy: ['POST /api/v1/recruitment/recruiter/invitations/team', 'DELETE /api/v1/recruitment/recruiter/invitations/team/:invitationId']
  }),
  p(PERMISSIONS.EMPLOYER_TEAM_MANAGE, 'recruitment', 'Manage Employer Team', 'Suspend, reactivate, or update team member permissions within own employer org', 'high', 'recruiter', {
    usedBy: ['PATCH /api/v1/recruitment/recruiter/members/:memberId']
  }),
  p(PERMISSIONS.EMPLOYER_TEAM_REMOVE, 'recruitment', 'Remove Employer Team Members', 'Remove non-last team members from own employer organization', 'high', 'recruiter', {
    usedBy: ['DELETE /api/v1/recruitment/recruiter/members/:memberId']
  }),
  p(PERMISSIONS.EMPLOYER_MEMBERSHIP_ASSIGN_ROLES, 'recruitment', 'Assign Employer Team Roles', 'Assign EMPLOYER_ADMIN, EMPLOYER_RECRUITER, or EMPLOYER_VIEWER roles inside own employer org', 'high', 'recruiter', {
    usedBy: ['PATCH /api/v1/recruitment/recruiter/members/:memberId']
  }),

  // SpaceOne AI Intelligence System
  p(PERMISSIONS.AI_CAREER_COACH, 'ai', 'Use AI Career Coach', 'Access skill intelligence, career readiness, course recommendations, and learning roadmaps', 'low', 'global', {
    usedBy: ['GET /api/v1/ai/career/insights', 'POST /api/v1/ai/career/roadmap', 'GET /api/v1/ai/career/readiness']
  }),
  p(PERMISSIONS.AI_STUDY_ASSISTANT, 'ai', 'Use AI Study Assistant', 'Ask contextual concept and course questions outside active examinations', 'low', 'global', {
    usedBy: ['POST /api/v1/ai/study/assist']
  }),
  p(PERMISSIONS.AI_CODING_ASSISTANT, 'ai', 'Use AI Coding Assistant', 'Request progressive coding hints, error explanations, code reviews, and improvements', 'low', 'both', {
    usedBy: ['POST /api/v1/ai/coding/hint', 'POST /api/v1/ai/coding/explain-error', 'POST /api/v1/ai/coding/review']
  }),
  p(PERMISSIONS.AI_RECRUITER_INTELLIGENCE, 'ai', 'Use Recruiter AI Intelligence', 'Execute natural-language candidate search, opportunity matching, and candidate comparison', 'medium', 'recruiter', {
    usedBy: ['POST /api/v1/ai/recruiter/search', 'POST /api/v1/ai/recruiter/match', 'POST /api/v1/ai/recruiter/compare']
  }),
  p(PERMISSIONS.AI_TEACHER_ASSISTANT, 'ai', 'Use Teacher AI Academic Assistant', 'Generate draft assessments, course outlines, advisory feedback, and cohort performance insights', 'medium', 'institution', {
    usedBy: ['POST /api/v1/ai/teacher/generate-assessment', 'GET /api/v1/ai/teacher/performance', 'POST /api/v1/ai/teacher/assignment-feedback']
  }),
  p(PERMISSIONS.AI_INSTITUTION_INSIGHTS, 'ai', 'View Institution AI Insights', 'Access aggregated department skills, placement readiness, and training reports', 'high', 'institution', {
    usedBy: ['GET /api/v1/ai/institution/insights', 'POST /api/v1/ai/institution/reports']
  }),
  p(PERMISSIONS.AI_COMMUNITY_ASSISTANT, 'ai', 'Use Community & Hackathon AI', 'Generate hackathon project plans, team skill gap analysis, and advisory moderation triage', 'low', 'both', {
    usedBy: ['POST /api/v1/ai/community/hackathon-assistant', 'POST /api/v1/ai/community/moderation-triage']
  }),
  p(PERMISSIONS.AI_ADMIN_INSIGHTS, 'ai', 'View Platform AI Operational Insights', 'Inspect platform operational intelligence, anomaly alerts, and onboarding summaries', 'high', 'platform', {
    platformAdminOnly: true,
    usedBy: ['GET /api/v1/ai/admin/insights']
  }),
  p(PERMISSIONS.AI_USAGE_READ, 'ai', 'View AI Usage & Telemetry', 'Inspect AI token consumption, latency metrics, error rates, and anomaly flags', 'medium', 'platform', {
    platformAdminOnly: true,
    usedBy: ['GET /api/v1/ai/usage']
  }),
  p(PERMISSIONS.AI_SETTINGS_MANAGE, 'ai', 'Manage AI Governance Settings', 'Configure platform AI feature toggles, role daily limits, and retention policies', 'critical', 'platform', {
    platformAdminOnly: true,
    usedBy: ['PATCH /api/v1/admin/settings']
  })
]);

const PERMISSION_CATALOG_BY_KEY = Object.freeze(
  PERMISSION_CATALOG.reduce((acc, item) => {
    acc[item.key] = item;
    return acc;
  }, {})
);

const ROLE_CATALOG = Object.freeze([
  Object.freeze({
    key: PLATFORM_ROLES.PLATFORM_SUPER_ADMIN,
    label: 'Platform Super Admin',
    type: 'PLATFORM',
    scope: 'platform',
    hierarchyRank: PLATFORM_ROLE_HIERARCHY[PLATFORM_ROLES.PLATFORM_SUPER_ADMIN],
    description: 'Complete platform authority via centralized wildcard grant across all registered and future permissions while respecting authentication, account status, and security invariants.',
    systemProtected: true,
    wildcard: true,
    inheritsFrom: [PLATFORM_ROLES.PLATFORM_ADMIN]
  }),
  Object.freeze({
    key: PLATFORM_ROLES.PLATFORM_ADMIN,
    label: 'Platform Admin',
    type: 'PLATFORM',
    scope: 'platform',
    hierarchyRank: PLATFORM_ROLE_HIERARCHY[PLATFORM_ROLES.PLATFORM_ADMIN],
    description: 'Operational platform administrator for users, institutions, learning, assessments, coding problems, execution quotas, and recruitment governance. Cannot manage protected admin accounts or Super Admin privileges.',
    systemProtected: true,
    wildcard: false,
    inheritsFrom: [PLATFORM_ROLES.PLATFORM_SUPPORT]
  }),
  Object.freeze({
    key: PLATFORM_ROLES.PLATFORM_SUPPORT,
    label: 'Platform Support',
    type: 'PLATFORM',
    scope: 'platform',
    hierarchyRank: PLATFORM_ROLE_HIERARCHY[PLATFORM_ROLES.PLATFORM_SUPPORT],
    description: 'Read-only platform support visibility across users, institutions, metrics, recruitment governance, security events, and audit logs, plus community moderation.',
    systemProtected: true,
    wildcard: false,
    inheritsFrom: []
  }),
  Object.freeze({
    key: INSTITUTION_ROLES.INSTITUTION_ADMIN,
    label: 'Institution Admin',
    type: 'INSTITUTION',
    scope: 'institution',
    hierarchyRank: INSTITUTION_ROLE_HIERARCHY[INSTITUTION_ROLES.INSTITUTION_ADMIN],
    description: 'Full administrative control strictly scoped to active institution memberships, invitations, profile settings, documents, custom fields, and academic oversight.',
    systemProtected: true,
    wildcard: false,
    inheritsFrom: [INSTITUTION_ROLES.INSTITUTION_TEACHER, INSTITUTION_ROLES.INSTITUTION_MODERATOR]
  }),
  Object.freeze({
    key: INSTITUTION_ROLES.PLACEMENT_HEAD,
    label: 'Placement Head',
    type: 'INSTITUTION',
    scope: 'institution',
    hierarchyRank: INSTITUTION_ROLE_HIERARCHY[INSTITUTION_ROLES.PLACEMENT_HEAD],
    description: 'Institutional placement director strictly scoped to assigned institution(s) for managing campus recruitment opportunities, eligibility criteria, recruiter assignments, applications, and placement analytics.',
    systemProtected: true,
    wildcard: false,
    inheritsFrom: []
  }),
  Object.freeze({
    key: INSTITUTION_ROLES.INSTITUTION_TEACHER,
    label: 'Institution Teacher',
    type: 'INSTITUTION',
    scope: 'institution',
    hierarchyRank: INSTITUTION_ROLE_HIERARCHY[INSTITUTION_ROLES.INSTITUTION_TEACHER],
    description: 'Instructor role scoped to assigned institutions and owned resources for courses, lessons, assignments, grading, exams, question banks, and draft coding problems.',
    systemProtected: true,
    wildcard: false,
    inheritsFrom: [INSTITUTION_ROLES.STUDENT]
  }),
  Object.freeze({
    key: INSTITUTION_ROLES.INSTITUTION_MODERATOR,
    label: 'Institution Moderator',
    type: 'INSTITUTION',
    scope: 'institution',
    hierarchyRank: INSTITUTION_ROLE_HIERARCHY[INSTITUTION_ROLES.INSTITUTION_MODERATOR],
    description: 'Scoped reviewer and moderator for institution verification documents, draft reading, and community moderation.',
    systemProtected: true,
    wildcard: false,
    inheritsFrom: [INSTITUTION_ROLES.STUDENT]
  }),
  Object.freeze({
    key: INSTITUTION_ROLES.STUDENT,
    label: 'Student',
    type: 'INSTITUTION',
    scope: 'institution',
    hierarchyRank: INSTITUTION_ROLE_HIERARCHY[INSTITUTION_ROLES.STUDENT],
    description: 'Enrolled learner within an active institution scope with access to courses, assessments, coding submissions, and career marketplace participation.',
    systemProtected: true,
    wildcard: false,
    inheritsFrom: []
  }),
  Object.freeze({
    key: RECRUITER_ROLES.RECRUITER_ADMIN,
    label: 'Recruiter Admin',
    type: 'RECRUITER',
    scope: 'recruiter',
    hierarchyRank: RECRUITER_ROLE_HIERARCHY[RECRUITER_ROLES.RECRUITER_ADMIN],
    description: 'Organization administrator strictly scoped to an authorized recruiter organization for company settings, verification requests, team management, and hiring workflows.',
    systemProtected: true,
    wildcard: false,
    inheritsFrom: [RECRUITER_ROLES.RECRUITER]
  }),
  Object.freeze({
    key: RECRUITER_ROLES.RECRUITER,
    label: 'Recruiter',
    type: 'RECRUITER',
    scope: 'recruiter',
    hierarchyRank: RECRUITER_ROLE_HIERARCHY[RECRUITER_ROLES.RECRUITER],
    description: 'Recruiter team member scoped to an authorized recruiter organization for candidate discovery, opportunities, applications, shortlists, invitations, pipeline, and AI Talent Search.',
    systemProtected: true,
    wildcard: false,
    inheritsFrom: []
  }),
  Object.freeze({
    key: RECRUITER_ROLES.EMPLOYER_ADMIN,
    label: 'Employer Admin',
    type: 'RECRUITER',
    scope: 'recruiter',
    hierarchyRank: RECRUITER_ROLE_HIERARCHY[RECRUITER_ROLES.EMPLOYER_ADMIN],
    description: 'Direct employer organization administrator with full company profile, team invitation, role assignment, and hiring pipeline controls inside their employer tenant.',
    systemProtected: true,
    wildcard: false,
    inheritsFrom: [RECRUITER_ROLES.EMPLOYER_RECRUITER]
  }),
  Object.freeze({
    key: RECRUITER_ROLES.EMPLOYER_RECRUITER,
    label: 'Employer Recruiter',
    type: 'RECRUITER',
    scope: 'recruiter',
    hierarchyRank: RECRUITER_ROLE_HIERARCHY[RECRUITER_ROLES.EMPLOYER_RECRUITER],
    description: 'Direct employer recruiter scoped to assigned opportunities, candidate review, and application status management inside their employer organization.',
    systemProtected: true,
    wildcard: false,
    inheritsFrom: [RECRUITER_ROLES.EMPLOYER_VIEWER]
  }),
  Object.freeze({
    key: RECRUITER_ROLES.EMPLOYER_VIEWER,
    label: 'Employer Viewer',
    type: 'RECRUITER',
    scope: 'recruiter',
    hierarchyRank: RECRUITER_ROLE_HIERARCHY[RECRUITER_ROLES.EMPLOYER_VIEWER],
    description: 'Read-only access to authorized company recruitment metrics, opportunities, and applications inside their employer organization.',
    systemProtected: true,
    wildcard: false,
    inheritsFrom: []
  }),
  Object.freeze({
    key: ACCOUNT_TYPES.INDIVIDUAL_USER,
    label: 'Individual User',
    type: 'ACCOUNT_TYPE',
    scope: 'global',
    hierarchyRank: 0,
    description: 'Baseline non-privileged global identity (legacy alias: USER) with learner access to global courses, assessments, Coding Arena, and career marketplace participation.',
    systemProtected: true,
    wildcard: false,
    inheritsFrom: []
  })
]);

module.exports = {
  PERMISSIONS,
  ALL_PERMISSIONS,
  BASELINE_INDIVIDUAL_PERMISSIONS,
  PLATFORM_SUPPORT_PERMISSIONS,
  PLATFORM_ADMIN_PERMISSIONS,
  PLATFORM_SUPER_ADMIN_PERMISSIONS,
  STUDENT_PERMISSIONS,
  STUDENT_RECRUITMENT_PERMISSIONS,
  INSTITUTION_MODERATOR_PERMISSIONS,
  INSTITUTION_TEACHER_PERMISSIONS,
  INSTITUTION_ADMIN_PERMISSIONS,
  RECRUITER_PERMISSIONS,
  RECRUITER_ADMIN_PERMISSIONS,
  EMPLOYER_ADMIN_PERMISSIONS,
  EMPLOYER_RECRUITER_PERMISSIONS,
  EMPLOYER_VIEWER_PERMISSIONS,
  RECRUITER_ASSIGNABLE_PERMISSIONS,
  PLACEMENT_HEAD_PERMISSIONS,
  ROLE_PERMISSIONS,
  PERMISSION_CATALOG,
  PERMISSION_CATALOG_BY_KEY,
  ROLE_CATALOG
};
