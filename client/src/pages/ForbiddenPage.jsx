import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useRole } from '../hooks/useRole';

const ForbiddenPage = () => {
  const { user } = useAuth();
  const { accountType, canonicalPlatformRole } = useRole();

  return (
    <div className="page-container" style={{ maxWidth: 640, margin: '3rem auto', textAlign: 'center' }}>
      <div className="card" style={{ padding: '2.5rem' }}>
        <div className="badge" style={{ marginBottom: '1rem' }}>403 Forbidden</div>
        <h1 style={{ marginBottom: '0.75rem' }}>Access Denied</h1>
        <p style={{ color: 'var(--text-muted)', marginBottom: '1.5rem' }}>
          You do not have the required role or permission to view this page or perform this action.
        </p>
        {user && (
          <p style={{ fontSize: '0.9rem', color: 'var(--text-muted)', marginBottom: '1.5rem' }}>
            Signed in as <strong>{user.email}</strong> ({canonicalPlatformRole || accountType})
          </p>
        )}
        <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'center', flexWrap: 'wrap' }}>
          <Link to={user ? '/dashboard' : '/'} className="btn btn-primary">
            Return Home
          </Link>
          <Link to="/profile" className="btn btn-outline">
            View My Roles &amp; Profile
          </Link>
        </div>
      </div>
    </div>
  );
};

export default ForbiddenPage;
