const User = require('./User');
const Institution = require('./Institution');
const InstitutionMembership = require('./InstitutionMembership');
const RefreshSession = require('./RefreshSession');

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
  RefreshSession,

  // Tenant & Document Verification Module
  Tenant,
  UserTenant,
  TenantDocument,
  DocumentType,
  DocumentVerificationHistory,
  CustomField,
  CustomFieldValue
};
