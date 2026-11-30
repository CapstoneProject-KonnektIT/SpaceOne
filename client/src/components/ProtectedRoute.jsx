import { Navigate, Outlet } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { usePermission } from '../hooks/usePermission';
import { useRole } from '../hooks/useRole';

const ProtectedRoute = ({
  requiredPermissions = [],
  requiredRoles = [],
  requiredPlatformRoles = [],
  requiredInstitutionRoles = [],
  requireAnyScope = false
}) => {
  const { user, isLoading, activeInstitutionId } = useAuth();
  const { hasAnyPermission } = usePermission();
  const { hasRole, hasPlatformRole, hasInstitutionRole } = useRole();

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

  const permsOk =
    requiredPermissions.length === 0 || hasAnyPermission(requiredPermissions, scopeTarget);
  const rolesOk =
    requiredRoles.length === 0 || hasRole(requiredRoles, scopeTarget);
  const platOk =
    requiredPlatformRoles.length === 0 || hasPlatformRole(requiredPlatformRoles);
  const instOk =
    requiredInstitutionRoles.length === 0 || hasInstitutionRole(requiredInstitutionRoles, scopeTarget);

  if (!permsOk || !rolesOk || !platOk || !instOk) {
    return <Navigate to="/forbidden" replace />;
  }

  return <Outlet />;
};

export default ProtectedRoute;
