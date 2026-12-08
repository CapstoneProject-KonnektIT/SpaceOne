/**
 * Central RBAC Evaluation Service
 *
 * Resolves effective platform and institution/tenant roles and permissions
 * directly from database records without trusting client-supplied claims.
 */

const mongoose = require('mongoose');
const Institution = require('../identity/models/Institution');
const InstitutionMembership = require('../identity/models/InstitutionMembership');
const Tenant = require('../../models/tenantModel');
const UserTenant = require('../../models/userTenantModel');
const {
  PLATFORM_ROLES,
  INSTITUTION_ROLES,
  RECRUITER_ROLES,
  ACCOUNT_TYPES,
  PLATFORM_ROLE_HIERARCHY,
  INSTITUTION_ROLE_HIERARCHY,
  RECRUITER_ROLE_HIERARCHY,
  normalizePlatformRole,
  normalizeInstitutionRole,
  normalizeRecruiterRole,
  isPlatformPrivilegedRole,
  isPlatformAdminRole,
  isSuperAdminRole
} = require('./roles');
const {
  PERMISSIONS,
  ALL_PERMISSIONS,
  ROLE_PERMISSIONS,
  RECRUITER_ASSIGNABLE_PERMISSIONS
} = require('./permissions');

const getRecruiterModels = () => {
  try {
    return {
      RecruiterMembership: require('../recruitment/models/RecruiterMembership'),
      RecruiterOrganization: require('../recruitment/models/RecruiterOrganization')
    };
  } catch {
    return { RecruiterMembership: null, RecruiterOrganization: null };
  }
};

const getPermissionsForRole = (normalizedRole) => {
  if (!normalizedRole) return [];
  if (normalizedRole === PLATFORM_ROLES.PLATFORM_SUPER_ADMIN) {
    return [...ALL_PERMISSIONS];
  }
  return ROLE_PERMISSIONS[normalizedRole] || [];
};

const getPlatformIdentity = (user) => {
  if (!user) {
    return {
      accountType: ACCOUNT_TYPES.INDIVIDUAL_USER,
      canonicalPlatformRole: null,
      rawPlatformRole: null,
      isPlatformPrivileged: false,
      isPlatformAdmin: false,
      isPlatformSuperAdmin: false
    };
  }

  const raw = user.platformRole || 'USER';
  const normalized = normalizePlatformRole(raw);
  const privileged = isPlatformPrivilegedRole(raw);

  return {
    accountType: privileged ? normalized : ACCOUNT_TYPES.INDIVIDUAL_USER,
    canonicalPlatformRole: privileged ? normalized : null,
    rawPlatformRole: raw,
    isPlatformPrivileged: privileged,
    isPlatformAdmin: isPlatformAdminRole(raw),
    isPlatformSuperAdmin: isSuperAdminRole(raw)
  };
};

const getExplicitGrantedPermissions = (user) => {
  if (!user || !Array.isArray(user.grantedPermissions) || user.grantedPermissions.length === 0) {
    return [];
  }
  const validSet = new Set(ALL_PERMISSIONS);
  return user.grantedPermissions.filter((perm) => typeof perm === 'string' && validSet.has(perm));
};

const getExplicitRevokedPermissions = (user) => {
  if (!user || !Array.isArray(user.revokedPermissions) || user.revokedPermissions.length === 0) {
    return [];
  }
  const validSet = new Set(ALL_PERMISSIONS);
  return user.revokedPermissions.filter((perm) => typeof perm === 'string' && validSet.has(perm));
};

const getPlatformPermissions = (user) => {
  const identity = getPlatformIdentity(user);
  if (identity.isPlatformSuperAdmin) {
    return [...ALL_PERMISSIONS];
  }

  const rolePerms = identity.canonicalPlatformRole
    ? getPermissionsForRole(identity.canonicalPlatformRole)
    : getPermissionsForRole(ACCOUNT_TYPES.INDIVIDUAL_USER);
  const explicitPerms = getExplicitGrantedPermissions(user);
  const revokedSet = new Set(getExplicitRevokedPermissions(user));
  const mode = user?.permissionMode === 'CUSTOM_ONLY' ? 'CUSTOM_ONLY' : 'ROLE_DEFAULT';

  const combined =
    mode === 'CUSTOM_ONLY'
      ? [...new Set(explicitPerms)]
      : [...new Set([...rolePerms, ...explicitPerms])];

  // Non-Super-Admins can never hold platform:manage_admins or users:manage_permissions or manage_admins escalation
  const restrictedForNonSuperAdmin = new Set([
    PERMISSIONS.PLATFORM_MANAGE_ADMINS,
    PERMISSIONS.USERS_MANAGE_PERMISSIONS
  ]);

  return combined.filter(
    (perm) => !revokedSet.has(perm) && !restrictedForNonSuperAdmin.has(perm)
  );
};

const getActiveInstitutionMembership = async (userId, institutionId) => {
  if (!userId || !institutionId || !mongoose.isValidObjectId(institutionId)) {
    return null;
  }
  const membership = await InstitutionMembership.findOne({
    userId,
    institutionId,
    status: 'ACTIVE'
  }).lean();
  if (!membership) return null;
  if (mongoose.connection.readyState === 1) {
    const activeInst = await Institution.findOne({ _id: institutionId, status: 'ACTIVE' })
      .select('_id')
      .lean();
    if (!activeInst) return null;
  }
  return membership;
};

const getActiveTenantMembership = async (userId, tenantId) => {
  if (!userId || !tenantId || !mongoose.isValidObjectId(tenantId)) {
    return null;
  }
  const membership = await UserTenant.findOne({
    userId,
    tenantId,
    membershipStatus: 'active'
  }).lean();
  if (!membership) return null;
  if (mongoose.connection.readyState === 1) {
    const tenant = await Tenant.findById(tenantId).select('status institutionId').lean();
    if (!tenant || tenant.status !== 'active') return null;
    if (tenant.institutionId) {
      const activeInst = await Institution.exists({ _id: tenant.institutionId, status: 'ACTIVE' });
      if (!activeInst) return null;
    }
  }
  return membership;
};

const listActiveInstitutionMemberships = async (userId) => {
  if (!userId) return [];
  const memberships = await InstitutionMembership.find({
    userId,
    status: 'ACTIVE'
  }).lean();
  if (memberships.length === 0) return [];
  if (mongoose.connection.readyState !== 1) return memberships;
  const instIds = [...new Set(memberships.map((m) => m.institutionId).filter(Boolean))];
  if (instIds.length === 0) return [];
  const activeInsts = await Institution.find({ _id: { $in: instIds }, status: 'ACTIVE' })
    .select('_id')
    .lean();
  const activeSet = new Set(activeInsts.map((i) => String(i._id)));
  return memberships.filter((m) => m.institutionId && activeSet.has(String(m.institutionId)));
};

const listActiveTenantMemberships = async (userId) => {
  if (!userId) return [];
  const memberships = await UserTenant.find({
    userId,
    membershipStatus: 'active'
  }).lean();
  if (memberships.length === 0) return [];
  if (mongoose.connection.readyState !== 1) return memberships;
  const tenantIds = [...new Set(memberships.map((m) => m.tenantId).filter(Boolean))];
  if (tenantIds.length === 0) return [];
  const activeTenants = await Tenant.find({ _id: { $in: tenantIds }, status: 'active' })
    .select('_id institutionId')
    .lean();
  const linkedInstIds = activeTenants.map((t) => t.institutionId).filter(Boolean);
  let activeInstSet = new Set();
  if (linkedInstIds.length > 0) {
    const activeInsts = await Institution.find({ _id: { $in: linkedInstIds }, status: 'ACTIVE' })
      .select('_id')
      .lean();
    activeInstSet = new Set(activeInsts.map((i) => String(i._id)));
  }
  const activeTenantSet = new Set(
    activeTenants
      .filter((t) => !t.institutionId || activeInstSet.has(String(t.institutionId)))
      .map((t) => String(t._id))
  );
  return memberships.filter((m) => m.tenantId && activeTenantSet.has(String(m.tenantId)));
};

const getInstitutionPermissions = async (user, institutionId) => {
  const platformPerms = getPlatformPermissions(user);
  if (!user || !institutionId) {
    return platformPerms;
  }

  const membership = await getActiveInstitutionMembership(user._id, institutionId);
  if (!membership) {
    return platformPerms;
  }

  const canonicalRole = normalizeInstitutionRole(membership.role);
  return [...new Set([...platformPerms, ...getPermissionsForRole(canonicalRole)])];
};

const getTenantPermissions = async (user, tenantId) => {
  const platformPerms = getPlatformPermissions(user);
  if (!user || !tenantId) {
    return platformPerms;
  }

  const membership = await getActiveTenantMembership(user._id, tenantId);
  if (!membership) {
    return platformPerms;
  }

  const canonicalRole = normalizeInstitutionRole(membership.role);
  return [...new Set([...platformPerms, ...getPermissionsForRole(canonicalRole)])];
};

const satisfiesPlatformRole = (userRole, allowedRoles, { exact = false } = {}) => {
  const normalizedUser = normalizePlatformRole(userRole);
  if (!normalizedUser) return false;

  const normalizedAllowed = allowedRoles
    .map((r) => normalizePlatformRole(r))
    .filter(Boolean);

  if (normalizedAllowed.includes(normalizedUser)) {
    return true;
  }

  if (exact) {
    return false;
  }

  const userRank = PLATFORM_ROLE_HIERARCHY[normalizedUser] || 0;
  if (userRank === 0) return false;

  return normalizedAllowed.some((allowed) => {
    const reqRank = PLATFORM_ROLE_HIERARCHY[allowed] || 0;
    return reqRank > 0 && userRank >= reqRank;
  });
};

const satisfiesInstitutionRole = (membershipRole, allowedRoles, { exact = false } = {}) => {
  const normalizedMember = normalizeInstitutionRole(membershipRole);
  if (!normalizedMember) return false;

  const normalizedAllowed = allowedRoles
    .map((r) => normalizeInstitutionRole(r))
    .filter(Boolean);

  if (normalizedAllowed.includes(normalizedMember)) {
    return true;
  }

  if (exact) {
    return false;
  }

  const memberRank = INSTITUTION_ROLE_HIERARCHY[normalizedMember] || 0;
  if (memberRank === 0) return false;

  return normalizedAllowed.some((allowed) => {
    const reqRank = INSTITUTION_ROLE_HIERARCHY[allowed] || 0;
    return reqRank > 0 && memberRank >= reqRank;
  });
};

const hasPermission = async (user, requiredPermission, scope = {}) => {
  if (!user || !requiredPermission) return false;

  // Never allow suspended or inactive accounts to pass via wildcard or cached roles
  if (user.status && user.status !== 'ACTIVE') {
    return false;
  }

  // Centralized Super Admin wildcard: automatically covers all registered & future permissions
  if (isSuperAdminRole(user.platformRole)) {
    return true;
  }

  const platformPerms = getPlatformPermissions(user);
  if (platformPerms.includes(requiredPermission)) {
    return true;
  }

  if (scope.institutionId) {
    const instPerms = await getInstitutionPermissions(user, scope.institutionId);
    if (instPerms.includes(requiredPermission)) {
      return true;
    }
  }

  if (scope.tenantId) {
    const tenantPerms = await getTenantPermissions(user, scope.tenantId);
    if (tenantPerms.includes(requiredPermission)) {
      return true;
    }
  }

  if (scope.recruiterOrganizationId) {
    const recPerms = await getRecruiterOrganizationPermissions(
      user,
      scope.recruiterOrganizationId
    );
    if (recPerms.includes(requiredPermission)) {
      return true;
    }
  }

  return false;
};

const resolveRecruiterMembershipPermissions = (membership) => {
  if (!membership) return [];
  const canonicalRole = normalizeRecruiterRole(membership.role);
  if (!canonicalRole) return [];
  const rolePerms = getPermissionsForRole(canonicalRole);
  if (canonicalRole === RECRUITER_ROLES.EMPLOYER_VIEWER) {
    return [...rolePerms];
  }
  if (
    (canonicalRole === RECRUITER_ROLES.RECRUITER ||
      canonicalRole === RECRUITER_ROLES.EMPLOYER_RECRUITER) &&
    Array.isArray(membership.assignedPermissions) &&
    membership.assignedPermissions.length > 0
  ) {
    const assignableSet = new Set(RECRUITER_ASSIGNABLE_PERMISSIONS);
    return [...new Set(membership.assignedPermissions.filter((perm) => assignableSet.has(perm)))];
  }
  return [...rolePerms];
};

const getActiveRecruiterMembership = async (userId, organizationId) => {
  if (!userId || !organizationId || !mongoose.isValidObjectId(organizationId)) {
    return null;
  }
  const { RecruiterMembership } = getRecruiterModels();
  if (!RecruiterMembership) return null;
  return RecruiterMembership.findOne({
    userId,
    organizationId,
    status: 'ACTIVE'
  }).lean();
};

const listActiveRecruiterMemberships = async (userId) => {
  if (!userId) return [];
  const { RecruiterMembership } = getRecruiterModels();
  if (!RecruiterMembership) return [];
  return RecruiterMembership.find({
    userId,
    status: 'ACTIVE'
  }).lean();
};

const getRecruiterOrganizationPermissions = async (user, organizationId) => {
  const platformPerms = getPlatformPermissions(user);
  if (!user || !organizationId) {
    return platformPerms;
  }
  const membership = await getActiveRecruiterMembership(user._id, organizationId);
  if (!membership) {
    return platformPerms;
  }
  return [...new Set([...platformPerms, ...resolveRecruiterMembershipPermissions(membership)])];
};

const satisfiesRecruiterRole = (membershipRole, allowedRoles, { exact = false } = {}) => {
  const normalizedMember = normalizeRecruiterRole(membershipRole);
  if (!normalizedMember) return false;

  const normalizedAllowed = allowedRoles
    .map((r) => normalizeRecruiterRole(r))
    .filter(Boolean);

  if (normalizedAllowed.includes(normalizedMember)) {
    return true;
  }
  if (exact) return false;

  const memberRank = RECRUITER_ROLE_HIERARCHY[normalizedMember] || 0;
  if (memberRank === 0) return false;

  return normalizedAllowed.some((allowed) => {
    const reqRank = RECRUITER_ROLE_HIERARCHY[allowed] || 0;
    return reqRank > 0 && memberRank >= reqRank;
  });
};

const hasAnyActiveRecruiterRole = async (userId, allowedRoles) => {
  if (!userId) return false;
  const memberships = await listActiveRecruiterMemberships(userId);
  return memberships.some((m) => satisfiesRecruiterRole(m.role, allowedRoles));
};

/**
 * Checks whether the user holds any active institution or tenant membership
 * matching one of the given canonical institution roles (for global non-inst-ID actions
 * such as creating a global course/exam as a verified instructor).
 */
const hasAnyActiveInstitutionRole = async (userId, allowedRoles) => {
  if (!userId) return false;
  const [instMemberships, tenantMemberships] = await Promise.all([
    listActiveInstitutionMemberships(userId),
    listActiveTenantMemberships(userId)
  ]);

  const allRoles = [
    ...instMemberships.map((m) => m.role),
    ...tenantMemberships.map((m) => m.role)
  ];

  return allRoles.some((r) => satisfiesInstitutionRole(r, allowedRoles));
};

/**
 * Builds the canonical authorization context exposed to /auth/me and middleware.
 */
const getEffectiveAuthorizationContext = async (user) => {
  const identity = getPlatformIdentity(user);
  const platformPermissions = getPlatformPermissions(user);

  const roleTemplateKey = identity.canonicalPlatformRole || ACCOUNT_TYPES.INDIVIDUAL_USER;
  const roleTemplatePermissions = getPermissionsForRole(roleTemplateKey);
  const permissionMode = user?.permissionMode === 'CUSTOM_ONLY' ? 'CUSTOM_ONLY' : 'ROLE_DEFAULT';
  const grantedPermissions = getExplicitGrantedPermissions(user);
  const revokedPermissions = getExplicitRevokedPermissions(user);

  if (!user || !user._id) {
    return {
      ...identity,
      permissionMode,
      roleTemplatePermissions,
      grantedPermissions,
      revokedPermissions,
      platformPermissions,
      institutionScopes: [],
      tenantScopes: [],
      recruiterScopes: []
    };
  }

  const [instMemberships, tenantMemberships, recruiterMemberships] = await Promise.all([
    listActiveInstitutionMemberships(user._id),
    listActiveTenantMemberships(user._id),
    listActiveRecruiterMemberships(user._id)
  ]);

  const institutionScopes = instMemberships.map((m) => {
    const canonicalRole = normalizeInstitutionRole(m.role);
    return {
      membershipId: m._id.toString(),
      institutionId: m.institutionId.toString(),
      rawRole: m.role,
      role: canonicalRole,
      permissions: getPermissionsForRole(canonicalRole)
    };
  });

  const tenantScopes = tenantMemberships.map((m) => {
    const canonicalRole = normalizeInstitutionRole(m.role);
    return {
      membershipId: m._id.toString(),
      tenantId: m.tenantId.toString(),
      rawRole: m.role,
      role: canonicalRole,
      permissions: getPermissionsForRole(canonicalRole)
    };
  });

  let orgMap = new Map();
  if (recruiterMemberships.length > 0) {
    const { RecruiterOrganization } = getRecruiterModels();
    if (RecruiterOrganization) {
      const orgIds = recruiterMemberships.map((m) => m.organizationId);
      const orgs = await RecruiterOrganization.find({ _id: { $in: orgIds } })
        .select('companyName slug verificationStatus logoUrl')
        .lean();
      orgMap = new Map(orgs.map((o) => [o._id.toString(), o]));
    }
  }

  const recruiterScopes = recruiterMemberships
    .filter((m) => {
      const org = orgMap.get(m.organizationId.toString());
      return !org || org.verificationStatus !== 'SUSPENDED';
    })
    .map((m) => {
      const canonicalRole = normalizeRecruiterRole(m.role);
      const org = orgMap.get(m.organizationId.toString());
      return {
        membershipId: m._id.toString(),
        organizationId: m.organizationId.toString(),
        organizationName: org?.companyName || '',
        organizationSlug: org?.slug || '',
        verificationStatus: org?.verificationStatus || 'PENDING',
        rawRole: m.role,
        role: canonicalRole,
        permissions: resolveRecruiterMembershipPermissions(m)
      };
    });

  return {
    ...identity,
    isSuperAdminWildcard: identity.isPlatformSuperAdmin,
    permissionMode,
    roleTemplatePermissions,
    grantedPermissions,
    revokedPermissions,
    platformPermissions,
    institutionScopes,
    tenantScopes,
    recruiterScopes
  };
};

module.exports = {
  PLATFORM_ROLES,
  INSTITUTION_ROLES,
  RECRUITER_ROLES,
  ACCOUNT_TYPES,
  PERMISSIONS,
  getPermissionsForRole,
  getPlatformIdentity,
  getExplicitGrantedPermissions,
  getExplicitRevokedPermissions,
  getPlatformPermissions,
  getActiveInstitutionMembership,
  getActiveTenantMembership,
  getActiveRecruiterMembership,
  listActiveInstitutionMemberships,
  listActiveTenantMemberships,
  listActiveRecruiterMemberships,
  getInstitutionPermissions,
  getTenantPermissions,
  getRecruiterOrganizationPermissions,
  resolveRecruiterMembershipPermissions,
  satisfiesPlatformRole,
  satisfiesInstitutionRole,
  satisfiesRecruiterRole,
  hasPermission,
  hasAnyActiveInstitutionRole,
  hasAnyActiveRecruiterRole,
  getEffectiveAuthorizationContext
};
