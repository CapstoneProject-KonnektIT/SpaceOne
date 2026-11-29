import { Link } from 'react-router-dom';

const UnauthorizedPage = () => {
  return (
    <div className="page-container" style={{ maxWidth: 640, margin: '3rem auto', textAlign: 'center' }}>
      <div className="card" style={{ padding: '2.5rem' }}>
        <div className="badge" style={{ marginBottom: '1rem' }}>401 Unauthorized</div>
        <h1 style={{ marginBottom: '0.75rem' }}>Authentication Required</h1>
        <p style={{ color: 'var(--text-muted)', marginBottom: '1.5rem' }}>
          Your session may have expired or been invalidated. Please sign in again to continue.
        </p>
        <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'center' }}>
          <Link to="/login" className="btn btn-primary">
            Sign In
          </Link>
          <Link to="/" className="btn btn-outline">
            Home
          </Link>
        </div>
      </div>
    </div>
  );
};

export default UnauthorizedPage;
