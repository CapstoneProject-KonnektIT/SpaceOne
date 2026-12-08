const User = require('./User');
const Institution = require('./Institution');
const InstitutionMembership = require('./InstitutionMembership');
const Department = require('../modules/identity/models/Department');
const RefreshSession = require('./RefreshSession');
const VerificationToken = require('./VerificationToken');
const ExternalCodingPlatform = require('../modules/identity/models/ExternalCodingPlatform');
const AuditLog = require('../modules/rbac/models/AuditLog');
const PlatformSetting = require('../modules/rbac/models/PlatformSetting');
const Notification = require('../modules/notifications/models/Notification');
const NotificationDispatch = require('../modules/notifications/models/NotificationDispatch');
const CommunityPost = require('../modules/community/models/CommunityPost');
const CommunityComment = require('../modules/community/models/CommunityComment');
const CommunityReport = require('../modules/community/models/CommunityReport');
const Hackathon = require('../modules/hackathons/models/Hackathon');
const HackathonTeam = require('../modules/hackathons/models/HackathonTeam');
const HackathonSubmission = require('../modules/hackathons/models/HackathonSubmission');

// Tenant & Document Verification Models (from mydv)
const Tenant = require('./tenantModel');
const UserTenant = require('./userTenantModel');
const TenantDocument = require('./tenantDocumentModel');
const DocumentType = require('./documentTypeModel');
const DocumentVerificationHistory = require('./documentVerificationHistoryModel');
const CustomField = require('./customFieldModel');
const CustomFieldValue = require('./customFieldValueModel');

module.exports = {
  // Identity Module
  User,
  Institution,
  InstitutionMembership,
  Department,
  RefreshSession,
  VerificationToken,
  ExternalCodingPlatform,
  AuditLog,
  PlatformSetting,
  Notification,
  NotificationDispatch,
  CommunityPost,
  CommunityComment,
  CommunityReport,
  Hackathon,
  HackathonTeam,
  HackathonSubmission,

  // Tenant & Document Verification Module
  Tenant,
  UserTenant,
  TenantDocument,
  DocumentType,
  DocumentVerificationHistory,
  CustomField,
  CustomFieldValue,

  // Learning Module
  ...require('../modules/learning/models'),

  // Recruitment & Talent Marketplace Module
  ...require('../modules/recruitment/models'),

  // Centralized AI Intelligence Module
  ...require('../modules/ai/models')
};
