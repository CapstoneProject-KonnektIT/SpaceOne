import { Link } from 'react-router-dom';
import { Lock, LogIn, Home } from 'lucide-react';

const UnauthorizedPage = () => {
  return (
    <div className="so-auth-container so-auth-wide">
      <div className="so-auth-card" style={{ textAlign: 'center' }}>
        <div className="so-auth-hairline" />
        <div className="so-auth-icon-badge">
          <Lock size={22} />
        </div>
        <span className="status-badge status-warning" style={{ marginBottom: '0.75rem' }}>
          401 Unauthorized
        </span>
        <h1 className="auth-title" style={{ marginTop: 0 }}>
          Authentication Required
        </h1>
        <p className="auth-subtitle" style={{ marginBottom: '1.5rem' }}>
          Please sign in with your SpaceOne account to access this protected page.
        </p>
        <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'center', flexWrap: 'wrap' }}>
          <Link to="/login" className="btn btn-primary">
            <LogIn size={15} />
            <span>Sign In</span>
          </Link>
          <Link to="/" className="btn btn-outline">
            <Home size={15} />
            <span>Return Home</span>
          </Link>
        </div>
      </div>
    </div>
  );
};

export default UnauthorizedPage;
