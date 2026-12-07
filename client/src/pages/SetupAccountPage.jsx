import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Lock, User, KeyRound, Eye, EyeOff, CheckCircle2, AlertCircle, ArrowRight } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import BrandMark from '../components/ui/BrandMark';

const SetupAccountPage = () => {
  const [searchParams] = useSearchParams();
  const initialToken = searchParams.get('token') || '';

  const [token, setToken] = useState(initialToken);
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const { completeAccountSetup } = useAuth();
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!token.trim()) {
      setError('A valid account setup token is required.');
      return;
    }
    if (password.length < 8) {
      setError('Password must be at least 8 characters long.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setIsSubmitting(true);
    try {
      const payload = await completeAccountSetup({
        token: token.trim(),
        password,
        ...(name.trim() ? { name: name.trim() } : {})
      });
      setDone(true);
      const role = payload?.rbac?.platformRole || payload?.user?.platformRole;
      const instScopes = payload?.rbac?.institutionScopes || [];
      const recScopes = payload?.rbac?.recruiterScopes || [];
      let destination = '/dashboard';
      if (['PLATFORM_SUPER_ADMIN', 'PLATFORM_ADMIN', 'PLATFORM_SUPPORT'].includes(role)) {
        destination = '/admin';
      } else if (instScopes.some((s) => s.role === 'INSTITUTION_ADMIN')) {
        destination = '/institution-admin';
      } else if (recScopes.length > 0) {
        destination = '/recruiter';
      }
      setTimeout(() => {
        navigate(destination, { replace: true });
      }, 600);
    } catch (err) {
      setError(err?.message || 'Unable to complete account setup. Please verify your invitation link.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="so-auth-container">
      <div className="so-auth-card">
        <div className="so-auth-hairline" />

        <div className="so-auth-top">
          <div style={{ marginBottom: '0.85rem' }}>
            <BrandMark />
          </div>
          <h1 className="auth-title" style={{ marginTop: 0 }}>
            Complete your account setup
          </h1>
          <p className="auth-subtitle">Set your password to activate your invited SpaceOne account</p>
        </div>

        {error && (
          <div className="alert-banner alert-error" role="alert" style={{ marginBottom: '1rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <AlertCircle size={16} />
              <span>{error}</span>
            </div>
          </div>
        )}

        {done ? (
          <div className="alert-banner alert-success" style={{ marginBottom: '1rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <CheckCircle2 size={16} />
              <span>Account activated! Redirecting to your workspace...</span>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="auth-form">
            {!initialToken && (
              <div className="form-group">
                <label className="form-label" htmlFor="setup-token">
                  Setup Token
                </label>
                <div className="so-input-wrap">
                  <span className="so-input-icon-left">
                    <KeyRound size={16} />
                  </span>
                  <input
                    id="setup-token"
                    type="text"
                    className="form-input so-input-with-left"
                    value={token}
                    onChange={(e) => setToken(e.target.value)}
                    placeholder="Paste invitation token"
                    required
                    disabled={isSubmitting}
                  />
                </div>
              </div>
            )}

            <div className="form-group">
              <label className="form-label" htmlFor="setup-name">
                Full Name (optional)
              </label>
              <div className="so-input-wrap">
                <span className="so-input-icon-left">
                  <User size={16} />
                </span>
                <input
                  id="setup-name"
                  type="text"
                  className="form-input so-input-with-left"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Confirm your display name"
                  disabled={isSubmitting}
                />
              </div>
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="setup-password">
                Create Password
              </label>
              <div className="so-input-wrap">
                <span className="so-input-icon-left">
                  <Lock size={16} />
                </span>
                <input
                  id="setup-password"
                  type={showPassword ? 'text' : 'password'}
                  className="form-input so-input-with-left so-input-with-right"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="At least 8 characters"
                  autoComplete="new-password"
                  required
                  disabled={isSubmitting}
                />
                <button
                  type="button"
                  className="so-input-eye-btn"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="setup-confirm-password">
                Confirm Password
              </label>
              <div className="so-input-wrap">
                <span className="so-input-icon-left">
                  <Lock size={16} />
                </span>
                <input
                  id="setup-confirm-password"
                  type={showPassword ? 'text' : 'password'}
                  className="form-input so-input-with-left"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter password"
                  autoComplete="new-password"
                  required
                  disabled={isSubmitting}
                />
              </div>
            </div>

            <button type="submit" className="btn btn-primary btn-auth-submit" disabled={isSubmitting}>
              <span>{isSubmitting ? 'Activating account...' : 'Activate Account'}</span>
              {!isSubmitting && <ArrowRight size={16} />}
            </button>
          </form>
        )}

        <div className="so-auth-footer">
          Already activated?{' '}
          <Link to="/login" className="auth-link">
            Sign in
          </Link>
        </div>
      </div>
    </div>
  );
};

export default SetupAccountPage;
