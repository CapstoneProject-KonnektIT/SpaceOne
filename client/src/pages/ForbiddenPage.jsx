import { Link } from 'react-router-dom';
import { ShieldAlert, ArrowLeft, UserCircle } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useRole } from '../hooks/useRole';
import { resolveDisplayRole } from '../utils/formatters';

const ForbiddenPage = () => {
  const { user } = useAuth();
  const { accountType, canonicalPlatformRole, institutionScopes, activeInstitutionId } = useRole();

  const roleLabel = resolveDisplayRole({
    canonicalPlatformRole,
    accountType,
    institutionScopes,
    activeInstitutionId
  });

  return (
    <div className="so-auth-container so-auth-wide">
      <div className="so-auth-card" style={{ textAlign: 'center' }}>
        <div className="so-auth-hairline" />
        <div
          className="so-auth-icon-badge"
          style={{ background: 'var(--color-error-bg)', color: 'var(--color-error)' }}
        >
          <ShieldAlert size={22} />
        </div>
        <span className="status-badge status-danger" style={{ marginBottom: '0.75rem' }}>
          403 Forbidden
        </span>
        <h1 className="auth-title" style={{ marginTop: 0 }}>
          Access Denied
        </h1>
        <p className="auth-subtitle" style={{ marginBottom: '1.25rem' }}>
          You do not have the required role or permission to view this page or perform this action.
        </p>
        {user && (
          <p style={{ fontSize: '0.86rem', color: 'var(--color-text-secondary)', marginBottom: '1.25rem' }}>
            Signed in as <strong>{user.email}</strong> ({roleLabel})
          </p>
        )}
        <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'center', flexWrap: 'wrap' }}>
          <Link to={user ? '/dashboard' : '/'} className="btn btn-primary">
            <ArrowLeft size={15} />
            <span>{user ? 'Back to Dashboard' : 'Return Home'}</span>
          </Link>
          {user && (
            <Link to="/profile" className="btn btn-outline">
              <UserCircle size={15} />
              <span>My Roles &amp; Profile</span>
            </Link>
          )}
        </div>
      </div>
    </div>
  );
};

export default ForbiddenPage;
