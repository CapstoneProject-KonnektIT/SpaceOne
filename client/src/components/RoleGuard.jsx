import { useRole } from '../hooks/useRole';

const RoleGuard = ({
  roles = [],
  platformRoles = [],
  institutionRoles = [],
  institutionId = null,
  fallback = null,
  children
}) => {
  const { hasRole, hasPlatformRole, hasInstitutionRole } = useRole();

  let allowed = true;
  const roleList = Array.isArray(roles) ? roles : [roles].filter(Boolean);
  const platformList = Array.isArray(platformRoles) ? platformRoles : [platformRoles].filter(Boolean);
  const instList = Array.isArray(institutionRoles) ? institutionRoles : [institutionRoles].filter(Boolean);

  if (roleList.length > 0) {
    allowed = hasRole(roleList, institutionId);
  } else if (platformList.length > 0 || instList.length > 0) {
    const platOk = platformList.length > 0 ? hasPlatformRole(platformList) : false;
    const instOk = instList.length > 0 ? hasInstitutionRole(instList, institutionId) : false;
    allowed = platOk || instOk;
  }

  return allowed ? children : fallback;
};

export default RoleGuard;
