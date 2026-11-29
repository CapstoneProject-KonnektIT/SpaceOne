import { useAuth } from '../context/AuthContext';
import {
  PLATFORM_ROLES,
  INSTITUTION_ROLES,
  ACCOUNT_TYPES,
  normalizePlatformRole,
  evaluateHasRole,
  evaluateHasPlatformRole,
  evaluateHasInstitutionRole
} from '../constants/rbac';

export const useRole = () => {
  const { user, rbac, activeInstitutionId } = useAuth();

  const rawRole = rbac?.canonicalPlatformRole || user?.platformRole || null;
  const canonicalPlatformRole = normalizePlatformRole(rawRole);

  const hasRole = (roles, institutionId = activeInstitutionId) =>
    evaluateHasRole(rbac, user, roles, institutionId);

  const hasPlatformRole = (...roles) =>
    evaluateHasPlatformRole(rbac, user, roles.flat());

  const hasInstitutionRole = (roles, institutionId = activeInstitutionId) =>
    evaluateHasInstitutionRole(rbac, Array.isArray(roles) ? roles : [roles], institutionId);

  const isPlatformSuperAdmin =
    canonicalPlatformRole === PLATFORM_ROLES.PLATFORM_SUPER_ADMIN;
  const isPlatformAdmin =
    canonicalPlatformRole === PLATFORM_ROLES.PLATFORM_ADMIN || isPlatformSuperAdmin;
  const isPlatformSupport =
    canonicalPlatformRole === PLATFORM_ROLES.PLATFORM_SUPPORT;
  const isPlatformPrivileged = Boolean(
    rbac?.isPlatformPrivileged || isPlatformAdmin || isPlatformSupport
  );

  const isInstitutionAdmin = (institutionId = null) =>
    isPlatformAdmin ||
    evaluateHasInstitutionRole(rbac, [INSTITUTION_ROLES.INSTITUTION_ADMIN], institutionId);

  const isInstructorOrAdmin = (institutionId = null) =>
    isPlatformAdmin ||
    evaluateHasInstitutionRole(
      rbac,
      [INSTITUTION_ROLES.INSTITUTION_TEACHER, INSTITUTION_ROLES.INSTITUTION_ADMIN],
      institutionId
    );

  return {
    hasRole,
    hasPlatformRole,
    hasInstitutionRole,
    isPlatformSuperAdmin,
    isPlatformAdmin,
    isPlatformSupport,
    isPlatformPrivileged,
    isInstitutionAdmin,
    isInstructorOrAdmin,
    canonicalPlatformRole: rbac?.canonicalPlatformRole || null,
    accountType: rbac?.accountType || ACCOUNT_TYPES.INDIVIDUAL_USER,
    institutionScopes: rbac?.institutionScopes || []
  };
};

export default useRole;
