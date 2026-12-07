import { useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { Building2, CheckCircle2, AlertCircle, KeyRound, ArrowRight } from 'lucide-react';
import { employerOnboardingAPI } from '../services/api';
import { useAuth } from '../context/AuthContext';
import BrandMark from '../components/ui/BrandMark';

const AcceptEmployerInvitePage = () => {
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { isAuthenticated, user, refreshSession } = useAuth();

  const [token, setToken] = useState(() => searchParams.get('token') || '');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [acceptedData, setAcceptedData] = useState(null);

  const handleAccept = async (e) => {
    if (e) e.preventDefault();
    setError('');
    if (!token.trim()) {
      setError('A valid employer team invitation token is required.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await employerOnboardingAPI.acceptTeamInvitation(token.trim());
      setAcceptedData(res?.data || {});
      if (typeof refreshSession === 'function') {
        await refreshSession().catch(() => {});
      }
      setTimeout(() => {
        navigate('/recruiter', { replace: true });
      }, 900);
    } catch (err) {
      setError(err?.message || 'Unable to accept employer invitation.');
    } finally {
      setSubmitting(false);
    }
  };

  const loginRedirect = `/login?redirect=${encodeURIComponent(location.pathname + location.search)}`;

  return (
    <div className="so-auth-container so-auth-wide">
      <div className="so-auth-card" style={{ maxWidth: '540px' }}>
        <div className="so-auth-hairline" />

        <div className="so-auth-top">
          <div style={{ marginBottom: '0.85rem' }}>
            <BrandMark />
          </div>
          <h1 className="auth-title" style={{ marginTop: 0 }}>
            Join Employer Team
          </h1>
          <p className="auth-subtitle">
            Accept your direct employer organization invitation without duplicating your account
          </p>
        </div>

        {!isAuthenticated ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <div className="alert-banner">
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: '0.55rem' }}>
                <Building2 size={17} style={{ marginTop: '0.15rem', flexShrink: 0 }} />
                <div style={{ fontSize: '0.88rem', lineHeight: 1.5 }}>
                  Sign in with the SpaceOne account matching your invited work email to join
                  your employer organization.
                </div>
              </div>
            </div>
            <Link to={loginRedirect} className="btn btn-primary btn-auth-submit" style={{ textDecoration: 'none' }}>
              <span>Sign In to Accept Invitation</span>
              <ArrowRight size={16} />
            </Link>
            <div className="so-auth-footer">
              New to SpaceOne?{' '}
              <Link to="/register" className="auth-link">
                Create an account first
              </Link>
            </div>
          </div>
        ) : acceptedData ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
            <div className="alert-banner" style={{ borderColor: 'rgba(34, 197, 94, 0.4)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', color: 'var(--success, #22c55e)' }}>
                <CheckCircle2 size={18} />
                <strong>
                  Joined {acceptedData.organization?.companyName || 'Employer Organization'}!
                </strong>
              </div>
            </div>
            <p style={{ margin: 0, fontSize: '0.9rem', color: 'var(--text-secondary)' }}>
              Role granted: <strong>{acceptedData.membership?.role || 'Member'}</strong>.
              Redirecting to Employer Recruitment Workspace...
            </p>
          </div>
        ) : (
          <form onSubmit={handleAccept} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            {error && (
              <div className="alert-banner alert-error" role="alert">
                <AlertCircle size={16} /> <span>{error}</span>
              </div>
            )}

            <div className="alert-banner">
              <span style={{ fontSize: '0.88rem' }}>
                Signed in as <strong>{user?.email}</strong>
              </span>
            </div>

            <div>
              <label className="form-label" htmlFor="invite-token-input">
                Invitation Token
              </label>
              <div className="so-input-wrap">
                <span className="so-input-icon-left">
                  <KeyRound size={16} />
                </span>
                <input
                  id="invite-token-input"
                  type="text"
                  className="form-input so-input-with-left"
                  value={token}
                  onChange={(e) => setToken(e.target.value)}
                  placeholder="Paste invitation token from email"
                  required
                />
              </div>
            </div>

            <button type="submit" className="btn btn-primary btn-auth-submit" disabled={submitting}>
              <span>{submitting ? 'Joining Organization...' : 'Accept Team Invitation'}</span>
              {!submitting && <ArrowRight size={16} />}
            </button>
          </form>
        )}
      </div>
    </div>
  );
};

export default AcceptEmployerInvitePage;
