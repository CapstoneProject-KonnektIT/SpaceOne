/**
 * Admin Role & Permission Governance Service
 *
 * Exposes read-only inspection of the 8 predefined SpaceOne roles,
 * real MongoDB assignment counts, inherited vs direct permissions,
 * and searchable permission catalog + endpoint usage explorer.
 */

const User = require('../../identity/models/User');
const InstitutionMembership = require('../../identity/models/InstitutionMembership');
const RecruiterMembership = require('../../recruitment/models/RecruiterMembership');
const {
  normalizePlatformRole,
  normalizeInstitutionRole,
  normalizeRecruiterRole
} = require('../roles');
const {
  ROLE_PERMISSIONS,
  PERMISSION_CATALOG,
  PERMISSION_CATALOG_BY_KEY,
  ROLE_CATALOG
} = require('../permissions');

const getRoleAssignmentCounts = async () => {
  const [userCounts, membershipCounts, recruiterCounts] = await Promise.all([
    User.aggregate([{ $group: { _id: '$platformRole', count: { $sum: 1 } } }]),
    InstitutionMembership.aggregate([
      { $match: { status: 'ACTIVE' } },
      { $group: { _id: '$role', count: { $sum: 1 } } }
    ]),
    RecruiterMembership.aggregate([
      { $match: { status: 'ACTIVE' } },
      { $group: { _id: '$role', count: { $sum: 1 } } }
    ])
  ]);

  const counts = {};
  for (const roleMeta of ROLE_CATALOG) {
    counts[roleMeta.key] = 0;
  }

  for (const row of userCounts) {
    const canonical = normalizePlatformRole(row._id);
    if (canonical && Object.prototype.hasOwnProperty.call(counts, canonical)) {
      counts[canonical] += row.count;
    }
  }

  for (const row of membershipCounts) {
    const canonical = normalizeInstitutionRole(row._id);
    if (canonical && Object.prototype.hasOwnProperty.call(counts, canonical)) {
      counts[canonical] += row.count;
    }
  }

  for (const row of recruiterCounts) {
    const canonical = normalizeRecruiterRole(row._id);
    if (canonical && Object.prototype.hasOwnProperty.call(counts, canonical)) {
      counts[canonical] += row.count;
    }
  }

  return counts;
};

const listRoles = async () => {
  const counts = await getRoleAssignmentCounts();

  return ROLE_CATALOG.map((meta) => {
    const perms = ROLE_PERMISSIONS[meta.key] || [];
    return {
      id: meta.key,
      ...meta,
      assignedUsersCount: counts[meta.key] || 0,
      permissionCount: perms.length
    };
  });
};

const getRoleDetail = async (roleId) => {
  const normalized = String(roleId || '').trim().toUpperCase();
  const meta = ROLE_CATALOG.find((r) => r.key === normalized);
  if (!meta) {
    const err = new Error(`Role not found: ${roleId}`);
    err.statusCode = 404;
    throw err;
  }

  const counts = await getRoleAssignmentCounts();
  const allPermKeys = ROLE_PERMISSIONS[meta.key] || [];

  const inheritedSet = new Set();
  for (const parentKey of meta.inheritsFrom || []) {
    for (const pk of ROLE_PERMISSIONS[parentKey] || []) {
      inheritedSet.add(pk);
    }
  }

  const groupedByModule = {};
  for (const permKey of allPermKeys) {
    const info = PERMISSION_CATALOG_BY_KEY[permKey] || {
      key: permKey,
      module: permKey.split(':')[0] || 'other',
      label: permKey,
      description: '',
      sensitivity: 'low',
      scope: meta.scope,
      assignable: true,
      platformAdminOnly: false,
      usedBy: []
    };
    if (!groupedByModule[info.module]) {
      groupedByModule[info.module] = [];
    }
    groupedByModule[info.module].push({
      ...info,
      inherited: inheritedSet.has(permKey)
    });
  }

  return {
    id: meta.key,
    ...meta,
    assignedUsersCount: counts[meta.key] || 0,
    permissionCount: allPermKeys.length,
    permissions: allPermKeys,
    inheritedPermissions: [...inheritedSet],
    directPermissions: allPermKeys.filter((k) => !inheritedSet.has(k)),
    permissionsByModule: groupedByModule
  };
};

const listPermissions = (query = {}) => {
  const { q, module: mod, scope, sensitivity } = query;
  const search = typeof q === 'string' ? q.trim().toLowerCase() : '';

  const rolesByPermission = {};
  for (const [roleKey, perms] of Object.entries(ROLE_PERMISSIONS)) {
    for (const perm of perms) {
      if (!rolesByPermission[perm]) rolesByPermission[perm] = [];
      rolesByPermission[perm].push(roleKey);
    }
  }

  const filtered = PERMISSION_CATALOG.filter((item) => {
    if (mod && item.module !== mod) return false;
    if (scope && item.scope !== scope) return false;
    if (sensitivity && item.sensitivity !== sensitivity) return false;
    if (search) {
      const hay = `${item.key} ${item.label} ${item.description} ${item.module}`.toLowerCase();
      if (!hay.includes(search)) return false;
    }
    return true;
  }).map((item) => ({
    ...item,
    roles: rolesByPermission[item.key] || []
  }));

  const modules = [...new Set(PERMISSION_CATALOG.map((i) => i.module))];

  return {
    permissions: filtered,
    modules,
    total: filtered.length
  };
};

const getPermissionUsage = () => {
  const { permissions } = listPermissions({});
  return {
    usage: permissions.map((item) => ({
      key: item.key,
      module: item.module,
      label: item.label,
      sensitivity: item.sensitivity,
      scope: item.scope,
      roles: item.roles,
      usedBy: item.usedBy
    }))
  };
};

module.exports = {
  listRoles,
  getRoleDetail,
  listPermissions,
  getPermissionUsage
};
