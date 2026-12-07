import { useAuth } from '../context/AuthContext';
import {
  PLATFORM_ROLES,
  INSTITUTION_ROLES,
  RECRUITER_ROLES,
  ACCOUNT_TYPES,
  normalizePlatformRole,
  evaluateHasRole,
  evaluateHasPlatformRole,
  evaluateHasInstitutionRole,
  evaluateHasRecruiterRole
} from '../constants/rbac';

export const useRole = () => {
  const { user, rbac, activeInstitutionId, activeRecruiterOrgId } = useAuth();

  const rawRole = rbac?.canonicalPlatformRole || user?.platformRole || null;
  const canonicalPlatformRole = normalizePlatformRole(rawRole);

  const hasRole = (roles, institutionId = activeInstitutionId, recruiterOrgId = activeRecruiterOrgId) =>
    evaluateHasRole(rbac, user, roles, institutionId, recruiterOrgId);

  const hasPlatformRole = (...roles) =>
    evaluateHasPlatformRole(rbac, user, roles.flat());

  const hasInstitutionRole = (roles, institutionId = activeInstitutionId) =>
    evaluateHasInstitutionRole(rbac, Array.isArray(roles) ? roles : [roles], institutionId);

  const hasRecruiterRole = (roles, recruiterOrgId = activeRecruiterOrgId) =>
    evaluateHasRecruiterRole(rbac, Array.isArray(roles) ? roles : [roles], recruiterOrgId);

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

  const isPlacementHead = (institutionId = null) =>
    evaluateHasInstitutionRole(rbac, [INSTITUTION_ROLES.PLACEMENT_HEAD], institutionId);

  const isInstructorOrAdmin = (institutionId = null) =>
    isPlatformAdmin ||
    evaluateHasInstitutionRole(
      rbac,
      [INSTITUTION_ROLES.INSTITUTION_TEACHER, INSTITUTION_ROLES.INSTITUTION_ADMIN],
      institutionId
    );

  const recruiterScopes = rbac?.recruiterScopes || [];
  const isRecruiter = (recruiterOrgId = null) =>
    evaluateHasRecruiterRole(
      rbac,
      [
        RECRUITER_ROLES.EMPLOYER_VIEWER,
        RECRUITER_ROLES.RECRUITER,
        RECRUITER_ROLES.EMPLOYER_RECRUITER,
        RECRUITER_ROLES.RECRUITER_ADMIN,
        RECRUITER_ROLES.EMPLOYER_ADMIN
      ],
      recruiterOrgId
    );
  const isRecruiterAdmin = (recruiterOrgId = null) =>
    evaluateHasRecruiterRole(
      rbac,
      [RECRUITER_ROLES.RECRUITER_ADMIN, RECRUITER_ROLES.EMPLOYER_ADMIN],
      recruiterOrgId
    );

  return {
    hasRole,
    hasPlatformRole,
    hasInstitutionRole,
    hasRecruiterRole,
    isPlatformSuperAdmin,
    isPlatformAdmin,
    isPlatformSupport,
    isPlatformPrivileged,
    isInstitutionAdmin,
    isPlacementHead,
    isInstructorOrAdmin,
    isRecruiter,
    isRecruiterAdmin,
    canonicalPlatformRole: rbac?.canonicalPlatformRole || null,
    accountType: rbac?.accountType || ACCOUNT_TYPES.INDIVIDUAL_USER,
    institutionScopes: rbac?.institutionScopes || [],
    recruiterScopes
  };
};

export default useRole;
