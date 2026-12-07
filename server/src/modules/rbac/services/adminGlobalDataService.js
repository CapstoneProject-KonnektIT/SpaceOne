/**
 * Super Admin Global Data Management Service
 *
 * Provides a centralized, secret-stripped, paginated viewer and safe status /
 * soft-delete governance interface across core platform domains.
 * Audit logs remain strictly append-only (no status mutation or deletion).
 */

const User = require('../../identity/models/User');
const Institution = require('../../identity/models/Institution');
const OrganizationApplication = require('../../identity/models/OrganizationApplication');
const { assertNotLastActiveSuperAdmin } = require('../../identity');
const Course = require('../../learning/models/Course');
const Enrollment = require('../../learning/models/Enrollment');
const Exam = require('../../learning/models/Exam');
const Assignment = require('../../learning/models/Assignment');
const Problem = require('../../coding/models/Problem');
const Submission = require('../../coding/models/Submission');
const RecruiterOrganization = require('../../recruitment/models/RecruiterOrganization');
const ProfessionalProfile = require('../../integrations/models/ProfessionalProfile');
const CodingProfileConnection = require('../../integrations/models/CodingProfileConnection');
const AuditLog = require('../models/AuditLog');
const { recordAuditEvent } = require('../auditService');
const { invalidateUserAuthorization } = require('../sessionSecurity');

const SENSITIVE_KEYS = new Set([
  'passwordHash',
  'tokenHash',
  'encryptedAccessToken',
  'encryptedRefreshToken',
  'accessTokenEncrypted',
  'refreshTokenEncrypted',
  'oauthCredentials',
  'oauthTokens',
  'secret',
  'testCases',
  'hiddenTestCases',
  'referenceSolution',
  'referenceSolutions',
  'sourceCode',
  'code',
  'verificationChallenge',
  'testResults',
  'starterCode',
  'sampleCases'
]);

const createServiceError = (message, statusCode = 400, code = null) => {
  const err = new Error(message);
  err.statusCode = statusCode;
  if (code) err.code = code;
  return err;
};

const escapeRegex = (value = '') => String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const DOMAIN_CONFIGS = Object.freeze({
  users: {
    key: 'users',
    label: 'Users & Accounts',
    entityType: 'User',
    model: User,
    statusField: 'status',
    allowedStatuses: ['ACTIVE', 'SUSPENDED', 'DELETED'],
    softDeleteStatus: 'DELETED',
    mutable: true,
    deletable: true,
    searchFields: ['name', 'email', 'platformRole'],
    defaultSort: { createdAt: -1 }
  },
  organizations: {
    key: 'organizations',
    label: 'Organizations & Institutions',
    entityType: 'Institution',
    model: Institution,
    statusField: 'status',
    allowedStatuses: ['ACTIVE', 'INACTIVE', 'SUSPENDED'],
    softDeleteStatus: 'SUSPENDED',
    mutable: true,
    deletable: true,
    searchFields: ['name', 'slug', 'officialDomain', 'officialEmail'],
    defaultSort: { createdAt: -1 }
  },
  applications: {
    key: 'applications',
    label: 'Organization Applications',
    entityType: 'OrganizationApplication',
    model: OrganizationApplication,
    statusField: 'status',
    allowedStatuses: ['PENDING', 'UNDER_REVIEW', 'APPROVED', 'REJECTED', 'SUSPENDED'],
    softDeleteStatus: 'SUSPENDED',
    mutable: true,
    deletable: true,
    searchFields: ['organizationName', 'officialEmail', 'officialDomain', 'contactEmail', 'industry', 'applicationCategory'],
    defaultSort: { createdAt: -1 }
  },
  courses: {
    key: 'courses',
    label: 'Courses',
    entityType: 'Course',
    model: Course,
    statusField: 'status',
    allowedStatuses: ['draft', 'published', 'archived'],
    softDeleteStatus: 'archived',
    mutable: true,
    deletable: true,
    searchFields: ['title', 'slug', 'category'],
    defaultSort: { createdAt: -1 }
  },
  enrollments: {
    key: 'enrollments',
    label: 'Enrollments',
    entityType: 'Enrollment',
    model: Enrollment,
    statusField: 'status',
    allowedStatuses: ['active', 'completed', 'dropped'],
    softDeleteStatus: 'dropped',
    mutable: true,
    deletable: true,
    searchFields: ['status'],
    defaultSort: { createdAt: -1 }
  },
  'coding-problems': {
    key: 'coding-problems',
    label: 'Coding Problems',
    entityType: 'Problem',
    model: Problem,
    statusField: 'status',
    allowedStatuses: ['DRAFT', 'PUBLISHED', 'ARCHIVED'],
    softDeleteStatus: 'ARCHIVED',
    mutable: true,
    deletable: true,
    searchFields: ['title', 'slug', 'difficulty'],
    defaultSort: { createdAt: -1 }
  },
  'coding-submissions': {
    key: 'coding-submissions',
    label: 'Coding Submissions',
    entityType: 'Submission',
    model: Submission,
    statusField: 'verdict',
    allowedStatuses: [],
    softDeleteStatus: null,
    mutable: false,
    deletable: false,
    searchFields: ['language', 'verdict'],
    defaultSort: { createdAt: -1 }
  },
  exams: {
    key: 'exams',
    label: 'Exams & Assessments',
    entityType: 'Exam',
    model: Exam,
    statusField: 'status',
    allowedStatuses: ['draft', 'published', 'archived'],
    softDeleteStatus: 'archived',
    mutable: true,
    deletable: true,
    searchFields: ['title'],
    defaultSort: { createdAt: -1 }
  },
  assignments: {
    key: 'assignments',
    label: 'Assignments',
    entityType: 'Assignment',
    model: Assignment,
    statusField: 'status',
    allowedStatuses: ['draft', 'published', 'cancelled', 'archived'],
    softDeleteStatus: 'archived',
    mutable: true,
    deletable: true,
    searchFields: ['title'],
    defaultSort: { createdAt: -1 }
  },
  recruiters: {
    key: 'recruiters',
    label: 'Recruiter Organizations',
    entityType: 'RecruiterOrganization',
    model: RecruiterOrganization,
    statusField: 'verificationStatus',
    allowedStatuses: ['PENDING', 'VERIFIED', 'REJECTED', 'SUSPENDED'],
    softDeleteStatus: 'SUSPENDED',
    mutable: true,
    deletable: true,
    searchFields: ['companyName', 'slug', 'industry', 'contactEmail'],
    defaultSort: { createdAt: -1 }
  },
  'career-passports': {
    key: 'career-passports',
    label: 'Career Passports',
    entityType: 'ProfessionalProfile',
    model: ProfessionalProfile,
    statusField: null,
    allowedStatuses: [],
    softDeleteStatus: null,
    mutable: false,
    deletable: false,
    searchFields: ['headline', 'location', 'careerGoals'],
    defaultSort: { updatedAt: -1 }
  },
  integrations: {
    key: 'integrations',
    label: 'External Integrations',
    entityType: 'CodingProfileConnection',
    model: CodingProfileConnection,
    statusField: 'connectionStatus',
    allowedStatuses: ['CONNECTED', 'DISCONNECTED', 'ERROR', 'EXPIRED', 'NEEDS_REAUTH'],
    softDeleteStatus: 'DISCONNECTED',
    mutable: true,
    deletable: true,
    searchFields: ['provider', 'username', 'connectionStatus'],
    defaultSort: { updatedAt: -1 }
  },
  'audit-logs': {
    key: 'audit-logs',
    label: 'Audit Logs (Immutable)',
    entityType: 'AuditLog',
    model: AuditLog,
    statusField: 'status',
    allowedStatuses: [],
    softDeleteStatus: null,
    mutable: false,
    deletable: false,
    searchFields: ['action', 'actorRole', 'targetEntityType', 'targetEntityId'],
    defaultSort: { createdAt: -1 }
  }
});

const stripSensitiveFieldsDeep = (value, depth = 0) => {
  if (value === null || value === undefined || typeof value !== 'object') {
    return value;
  }
  if (value instanceof Date) {
    return value;
  }
  if (depth > 4) {
    return undefined;
  }
  if (Array.isArray(value)) {
    return value.map((item) => stripSensitiveFieldsDeep(item, depth + 1));
  }
  if (value._bsontype === 'ObjectId' || typeof value.toHexString === 'function') {
    return String(value);
  }

  const sanitized = {};
  for (const [k, v] of Object.entries(value)) {
    if (SENSITIVE_KEYS.has(k) || k === '__v') {
      continue;
    }
    const stripped = stripSensitiveFieldsDeep(v, depth + 1);
    if (stripped !== undefined) {
      sanitized[k] = stripped;
    }
  }
  return sanitized;
};

const getRecordStatus = (config, record) => {
  if (!config?.statusField) return 'ACTIVE';
  return record?.[config.statusField] ?? 'UNKNOWN';
};

const getRecordDisplay = (domain, record) => {
  switch (domain) {
    case 'users':
      return {
        primaryLabel: record.name || record.email || String(record._id),
        secondaryLabel: `${record.email || ''} • ${record.platformRole || 'USER'}`
      };
    case 'organizations':
      return {
        primaryLabel: record.name || record.slug || String(record._id),
        secondaryLabel: `${record.slug || ''} • ${record.type || ''} • ${record.officialDomain || 'no domain'}`
      };
    case 'applications':
      return {
        primaryLabel: record.organizationName || String(record._id),
        secondaryLabel: `${record.officialEmail || ''} • ${record.organizationType || ''}`
      };
    case 'courses':
    case 'coding-problems':
    case 'exams':
    case 'assignments':
      return {
        primaryLabel: record.title || record.slug || String(record._id),
        secondaryLabel: record.difficulty || record.scope || record.category || ''
      };
    case 'coding-submissions':
      return {
        primaryLabel: `${record.language || 'unknown'} • ${record.verdict || 'UNKNOWN'}`,
        secondaryLabel: `Score ${record.score ?? 0} (${record.passedCount ?? 0}/${record.totalCount ?? 0})`
      };
    case 'recruiters':
      return {
        primaryLabel: record.companyName || record.slug || String(record._id),
        secondaryLabel: `${record.industry || 'Recruiter'} • ${record.contactEmail || ''}`
      };
    case 'career-passports':
      return {
        primaryLabel: record.headline || `User ${record.userId || ''}`,
        secondaryLabel: record.location || record.careerGoals || ''
      };
    case 'integrations':
      return {
        primaryLabel: `${record.provider || 'provider'}: ${record.username || record.externalUserId || 'linked'}`,
        secondaryLabel: `${record.connectionMethod || ''} • ${record.ownershipStatus || ''}`
      };
    case 'audit-logs':
      return {
        primaryLabel: record.action || String(record._id),
        secondaryLabel: `${record.actorRole || 'UNKNOWN'} -> ${record.targetEntityType || 'System'} (${record.status || ''})`
      };
    default:
      return {
        primaryLabel: record.name || record.title || String(record._id),
        secondaryLabel: ''
      };
  }
};

const sanitizeRecord = (domain, doc) => {
  const config = DOMAIN_CONFIGS[domain];
  const plain =
    doc && typeof doc.toObject === 'function'
      ? doc.toObject({ getters: false, virtuals: false })
      : { ...(doc || {}) };

  const cleaned = stripSensitiveFieldsDeep(plain);
  if (domain === 'coding-problems' && Array.isArray(plain.testCases)) {
    cleaned.testCaseCount = plain.testCases.length;
  }
  const display = getRecordDisplay(domain, cleaned);

  return {
    ...cleaned,
    _domain: domain,
    _displayTitle: display.primaryLabel,
    _displaySubtitle: display.secondaryLabel,
    _status: getRecordStatus(config, cleaned)
  };
};

const assertValidDomain = (domain) => {
  const key = String(domain || '').trim().toLowerCase();
  const config = DOMAIN_CONFIGS[key];
  if (!config) {
    throw createServiceError(`Unsupported global data domain: ${domain}`, 400, 'INVALID_DOMAIN');
  }
  return config;
};

const getGlobalDataSummary = async () => {
  const entries = await Promise.all(
    Object.values(DOMAIN_CONFIGS).map(async (config) => {
      const count = await config.model.countDocuments({});
      return {
        key: config.key,
        label: config.label,
        entityType: config.entityType,
        count,
        mutable: config.mutable,
        deletable: config.deletable,
        statusField: config.statusField,
        allowedStatuses: config.allowedStatuses
      };
    })
  );

  return {
    domains: entries,
    totalRecords: entries.reduce((sum, item) => sum + item.count, 0)
  };
};

const listGlobalDomainRecords = async (
  domain,
  { page = 1, limit = 20, search = '', status = '' } = {}
) => {
  const config = assertValidDomain(domain);
  const safePage = Math.max(1, Number(page) || 1);
  const safeLimit = Math.min(100, Math.max(1, Number(limit) || 20));
  const filter = {};

  if (status && config.statusField) {
    filter[config.statusField] = String(status).trim();
  }

  if (search && String(search).trim() && config.searchFields.length > 0) {
    const regex = new RegExp(escapeRegex(String(search).trim()), 'i');
    filter.$or = config.searchFields.map((field) => ({ [field]: regex }));
  }

  const [rows, total] = await Promise.all([
    config.model
      .find(filter)
      .sort(config.defaultSort)
      .skip((safePage - 1) * safeLimit)
      .limit(safeLimit)
      .lean(),
    config.model.countDocuments(filter)
  ]);

  return {
    domain: config.key,
    label: config.label,
    entityType: config.entityType,
    mutable: config.mutable,
    deletable: config.deletable,
    statusField: config.statusField,
    allowedStatuses: config.allowedStatuses,
    items: rows.map((row) => sanitizeRecord(config.key, row)),
    pagination: {
      page: safePage,
      limit: safeLimit,
      total,
      totalPages: Math.max(1, Math.ceil(total / safeLimit))
    }
  };
};

const updateGlobalDomainRecordStatus = async (
  domain,
  recordId,
  { status, reason = '' },
  actor,
  ipAddress = ''
) => {
  const config = assertValidDomain(domain);
  if (config.key === 'audit-logs') {
    throw createServiceError(
      'Audit logs are strictly append-only and cannot be modified.',
      403,
      'AUDIT_LOG_IMMUTABLE'
    );
  }
  if (!config.mutable || !config.statusField) {
    throw createServiceError(
      `${config.label} records cannot have status modified via global data explorer.`,
      400,
      'DOMAIN_READ_ONLY'
    );
  }

  const normalizedStatus = String(status || '').trim();
  if (!config.allowedStatuses.includes(normalizedStatus)) {
    throw createServiceError(
      `Invalid status "${normalizedStatus}" for ${config.label}. Allowed: ${config.allowedStatuses.join(', ')}`,
      400,
      'INVALID_STATUS'
    );
  }

  const doc = await config.model.findById(recordId);
  if (!doc) {
    throw createServiceError(`${config.entityType} record not found`, 404, 'RECORD_NOT_FOUND');
  }

  if (config.key === 'users') {
    if (String(doc._id) === String(actor._id)) {
      throw createServiceError('You cannot modify your own account status here.', 400, 'SELF_ACTION_BLOCKED');
    }
    if (doc.platformRole === 'PLATFORM_SUPER_ADMIN' && normalizedStatus !== 'ACTIVE') {
      await assertNotLastActiveSuperAdmin(doc);
    }
  }

  const previousStatus = doc[config.statusField];
  doc[config.statusField] = normalizedStatus;
  await doc.save();

  if (config.key === 'users') {
    await invalidateUserAuthorization(doc._id);
  }

  await recordAuditEvent({
    actorId: actor._id,
    actorRole: actor.platformRole,
    targetUserId: config.key === 'users' ? doc._id : doc.userId || null,
    targetEntityType: config.entityType,
    targetEntityId: String(doc._id),
    action: 'admin.global_data.status_updated',
    ipAddress,
    status: 'SUCCESS',
    before: { [config.statusField]: previousStatus },
    after: { [config.statusField]: normalizedStatus },
    reason: String(reason || '').trim().slice(0, 500),
    metadata: { domain: config.key }
  });

  return sanitizeRecord(config.key, doc);
};

const softDeleteGlobalDomainRecord = async (
  domain,
  recordId,
  { reason = '' } = {},
  actor,
  ipAddress = ''
) => {
  const config = assertValidDomain(domain);
  if (config.key === 'audit-logs') {
    throw createServiceError(
      'Audit logs are strictly append-only and cannot be deleted.',
      403,
      'AUDIT_LOG_IMMUTABLE'
    );
  }
  if (!config.deletable || !config.softDeleteStatus || !config.statusField) {
    throw createServiceError(
      `${config.label} records do not support archive/soft-delete actions.`,
      400,
      'DOMAIN_DELETE_DISABLED'
    );
  }

  const doc = await config.model.findById(recordId);
  if (!doc) {
    throw createServiceError(`${config.entityType} record not found`, 404, 'RECORD_NOT_FOUND');
  }

  if (config.key === 'users') {
    if (String(doc._id) === String(actor._id)) {
      throw createServiceError('You cannot soft-delete your own account.', 400, 'SELF_ACTION_BLOCKED');
    }
    if (doc.platformRole === 'PLATFORM_SUPER_ADMIN') {
      await assertNotLastActiveSuperAdmin(doc);
    }
  }

  const previousStatus = doc[config.statusField];
  doc[config.statusField] = config.softDeleteStatus;
  await doc.save();

  if (config.key === 'users') {
    await invalidateUserAuthorization(doc._id);
  }

  await recordAuditEvent({
    actorId: actor._id,
    actorRole: actor.platformRole,
    targetUserId: config.key === 'users' ? doc._id : doc.userId || null,
    targetEntityType: config.entityType,
    targetEntityId: String(doc._id),
    action: 'admin.global_data.soft_deleted',
    ipAddress,
    status: 'SUCCESS',
    before: { [config.statusField]: previousStatus },
    after: { [config.statusField]: config.softDeleteStatus },
    reason: String(reason || 'Archived by Super Admin').trim().slice(0, 500),
    metadata: { domain: config.key }
  });

  return sanitizeRecord(config.key, doc);
};

module.exports = {
  DOMAIN_CONFIGS,
  SENSITIVE_KEYS,
  sanitizeRecord,
  getGlobalDataSummary,
  listGlobalDomainRecords,
  updateGlobalDomainRecordStatus,
  softDeleteGlobalDomainRecord
};
