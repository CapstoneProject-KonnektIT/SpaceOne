import { useAuth } from '../context/AuthContext';
import { evaluateHasPermission } from '../constants/rbac';

export const usePermission = () => {
  const { rbac, activeInstitutionId } = useAuth();

  const hasPermission = (permission, institutionId = activeInstitutionId) =>
    evaluateHasPermission(rbac, permission, institutionId);

  const hasAnyPermission = (permissions = [], institutionId = activeInstitutionId) => {
    const list = Array.isArray(permissions) ? permissions : [permissions];
    if (list.length === 0) return true;
    return list.some((p) => evaluateHasPermission(rbac, p, institutionId));
  };

  const hasAllPermissions = (permissions = [], institutionId = activeInstitutionId) => {
    const list = Array.isArray(permissions) ? permissions : [permissions];
    if (list.length === 0) return true;
    return list.every((p) => evaluateHasPermission(rbac, p, institutionId));
  };

  return {
    hasPermission,
    hasAnyPermission,
    hasAllPermissions,
    platformPermissions: rbac?.platformPermissions || []
  };
};

export default usePermission;
