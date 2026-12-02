import { useRole } from '../hooks/useRole';

const RoleGuard = ({
  roles = [],
  platformRoles = [],
  institutionRoles = [],
  recruiterRoles = [],
  institutionId = null,
  recruiterOrgId = null,
  fallback = null,
  children
}) => {
  const { hasRole, hasPlatformRole, hasInstitutionRole, hasRecruiterRole } = useRole();

  let allowed = true;
  const roleList = Array.isArray(roles) ? roles : [roles].filter(Boolean);
  const platformList = Array.isArray(platformRoles) ? platformRoles : [platformRoles].filter(Boolean);
  const instList = Array.isArray(institutionRoles) ? institutionRoles : [institutionRoles].filter(Boolean);
  const recList = Array.isArray(recruiterRoles) ? recruiterRoles : [recruiterRoles].filter(Boolean);

  if (roleList.length > 0) {
    allowed = hasRole(roleList, institutionId, recruiterOrgId);
  } else if (platformList.length > 0 || instList.length > 0 || recList.length > 0) {
    const platOk = platformList.length > 0 ? hasPlatformRole(platformList) : false;
    const instOk = instList.length > 0 ? hasInstitutionRole(instList, institutionId) : false;
    const recOk = recList.length > 0 ? hasRecruiterRole(recList, recruiterOrgId) : false;
    allowed = platOk || instOk || recOk;
  }

  return allowed ? children : fallback;
};

export default RoleGuard;
