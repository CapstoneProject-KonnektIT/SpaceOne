import { useAuth } from '../context/AuthContext';
import { evaluateHasPermission } from '../constants/rbac';

export const usePermission = () => {
  const { rbac, activeInstitutionId, activeRecruiterOrgId } = useAuth();

  const hasPermission = (
    permission,
    institutionId = activeInstitutionId,
    recruiterOrgId = activeRecruiterOrgId
  ) => evaluateHasPermission(rbac, permission, institutionId, recruiterOrgId);

  const hasAnyPermission = (
    permissions = [],
    institutionId = activeInstitutionId,
    recruiterOrgId = activeRecruiterOrgId
  ) => {
    const list = Array.isArray(permissions) ? permissions : [permissions];
    if (list.length === 0) return true;
    return list.some((p) => evaluateHasPermission(rbac, p, institutionId, recruiterOrgId));
  };

  const hasAllPermissions = (
    permissions = [],
    institutionId = activeInstitutionId,
    recruiterOrgId = activeRecruiterOrgId
  ) => {
    const list = Array.isArray(permissions) ? permissions : [permissions];
    if (list.length === 0) return true;
    return list.every((p) => evaluateHasPermission(rbac, p, institutionId, recruiterOrgId));
  };

  return {
    hasPermission,
    hasAnyPermission,
    hasAllPermissions,
    platformPermissions: rbac?.platformPermissions || []
  };
};

export default usePermission;
