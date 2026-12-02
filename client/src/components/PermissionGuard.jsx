import { usePermission } from '../hooks/usePermission';

const PermissionGuard = ({
  permission = null,
  permissions = [],
  requireAll = false,
  institutionId = null,
  recruiterOrgId = null,
  fallback = null,
  children
}) => {
  const { hasPermission, hasAnyPermission, hasAllPermissions } = usePermission();

  let allowed = true;
  if (permission) {
    allowed = hasPermission(permission, institutionId, recruiterOrgId);
  } else if (Array.isArray(permissions) && permissions.length > 0) {
    allowed = requireAll
      ? hasAllPermissions(permissions, institutionId, recruiterOrgId)
      : hasAnyPermission(permissions, institutionId, recruiterOrgId);
  }

  return allowed ? children : fallback;
};

export default PermissionGuard;
