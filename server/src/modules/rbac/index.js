/**
 * Central RBAC Module Public Facade
 */

const roles = require('./roles');
const permissions = require('./permissions');
const rbacService = require('./rbacService');
const auditService = require('./auditService');

module.exports = {
  ...roles,
  ...permissions,
  ...rbacService,
  ...auditService
};
