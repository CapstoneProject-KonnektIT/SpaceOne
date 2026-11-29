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
  ACCOUNT_TYPES,
  PLATFORM_ROLE_HIERARCHY,
  INSTITUTION_ROLE_HIERARCHY
} = require('./roles');

const PERMISSIONS = Object.freeze({
  // User management
  USERS_READ: 'users:read',
  USERS_CREATE: 'users:create',
  USERS_UPDATE: 'users:update',
  USERS_DELETE: 'users:delete',
  USERS_MANAGE_ROLES: 'users:manage_roles',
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
  PLATFORM_MANAGE_ADMINS: 'platform:manage_admins'
});

const ALL_PERMISSIONS = Object.freeze(Object.values(PERMISSIONS));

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
  PERMISSIONS.COMMUNITY_POST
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
  PERMISSIONS.PLATFORM_VIEW_AUDIT_LOGS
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
    PERMISSIONS.PLATFORM_MANAGE_SETTINGS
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
  PERMISSIONS.COMMUNITY_POST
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
    PERMISSIONS.HACKATHONS_MANAGE_SUBMISSIONS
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
    PERMISSIONS.CAREER_VIEW_TALENT_POOL
  ])
]);

const ROLE_PERMISSIONS = Object.freeze({
  [PLATFORM_ROLES.PLATFORM_SUPER_ADMIN]: PLATFORM_SUPER_ADMIN_PERMISSIONS,
  [PLATFORM_ROLES.PLATFORM_ADMIN]: PLATFORM_ADMIN_PERMISSIONS,
  [PLATFORM_ROLES.PLATFORM_SUPPORT]: PLATFORM_SUPPORT_PERMISSIONS,
  [INSTITUTION_ROLES.INSTITUTION_ADMIN]: INSTITUTION_ADMIN_PERMISSIONS,
  [INSTITUTION_ROLES.INSTITUTION_TEACHER]: INSTITUTION_TEACHER_PERMISSIONS,
  [INSTITUTION_ROLES.INSTITUTION_MODERATOR]: INSTITUTION_MODERATOR_PERMISSIONS,
  [INSTITUTION_ROLES.STUDENT]: STUDENT_PERMISSIONS,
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
    description: 'Operational platform administrator for users, institutions, learning, assessments, coding problems, and execution quotas. Cannot manage protected admin accounts or Super Admin privileges.',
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
    description: 'Read-only platform support visibility across users, institutions, metrics, security events, and audit logs, plus community moderation.',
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
    description: 'Enrolled learner within an active institution scope with access to courses, assessments, coding submissions, and learner modules.',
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
    description: 'Baseline non-privileged global identity (legacy alias: USER) with learner access to global courses, assessments, and the Coding Arena.',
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
  INSTITUTION_MODERATOR_PERMISSIONS,
  INSTITUTION_TEACHER_PERMISSIONS,
  INSTITUTION_ADMIN_PERMISSIONS,
  ROLE_PERMISSIONS,
  PERMISSION_CATALOG,
  PERMISSION_CATALOG_BY_KEY,
  ROLE_CATALOG
};
