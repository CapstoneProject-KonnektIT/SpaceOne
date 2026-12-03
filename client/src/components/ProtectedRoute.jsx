import { Navigate, Outlet } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { usePermission } from '../hooks/usePermission';
import { useRole } from '../hooks/useRole';

const ProtectedRoute = ({
  requiredPermissions = [],
  requiredRoles = [],
  requiredPlatformRoles = [],
  requiredInstitutionRoles = [],
  requiredRecruiterRoles = [],
  requireAnyScope = false
}) => {
  const { user, isLoading, activeInstitutionId, activeRecruiterOrgId } = useAuth();
  const { hasAnyPermission } = usePermission();
  const { hasRole, hasPlatformRole, hasInstitutionRole, hasRecruiterRole } = useRole();

  if (isLoading) {
    return (
      <div className="spaceone-loading">
        <div className="spinner"></div>
        <p>Verifying authentication session...</p>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  const scopeTarget = requireAnyScope ? null : activeInstitutionId;
  const recScopeTarget = requireAnyScope ? null : activeRecruiterOrgId;

  const permsOk =
    requiredPermissions.length === 0 ||
    hasAnyPermission(requiredPermissions, scopeTarget, recScopeTarget);
  const rolesOk =
    requiredRoles.length === 0 || hasRole(requiredRoles, scopeTarget, recScopeTarget);
  const platOk =
    requiredPlatformRoles.length === 0 || hasPlatformRole(requiredPlatformRoles);
  const instOk =
    requiredInstitutionRoles.length === 0 || hasInstitutionRole(requiredInstitutionRoles, scopeTarget);
  const recOk =
    requiredRecruiterRoles.length === 0 || hasRecruiterRole(requiredRecruiterRoles, recScopeTarget);

  if (!permsOk || !rolesOk || !platOk || !instOk || !recOk) {
    return <Navigate to="/forbidden" replace />;
  }

  return <Outlet />;
};

export default ProtectedRoute;
