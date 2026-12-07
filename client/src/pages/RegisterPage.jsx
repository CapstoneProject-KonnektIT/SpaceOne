import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Eye,
  EyeOff,
  Lock,
  Mail,
  User,
  ArrowRight,
  CheckCircle2,
  Circle,
  AlertCircle,
  Building2,
  Briefcase,
  GraduationCap
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import BrandMark from '../components/ui/BrandMark';

const GoogleMark = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
    <path
      fill="#4285F4"
      d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
    />
    <path
      fill="#34A853"
      d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
    />
    <path
      fill="#FBBC05"
      d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
    />
    <path
      fill="#EA4335"
      d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
    />
  </svg>
);

const GitHubMark = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path d="M12 0C5.37 0 0 5.37 0 12c0 5.31 3.435 9.795 8.205 11.385.6.105.825-.255.825-.57 0-.285-.015-1.23-.015-2.235-3.015.555-3.795-.735-4.035-1.41-.135-.345-.72-1.41-1.23-1.695-.42-.225-1.02-.78-.015-.795.945-.015 1.62.87 1.845 1.23 1.08 1.815 2.805 1.305 3.495.99.105-.78.42-1.305.765-1.605-2.67-.3-5.46-1.335-5.46-5.925 0-1.305.465-2.385 1.23-3.225-.12-.3-.54-1.53.12-3.18 0 0 1.005-.315 3.3 1.23.96-.27 1.98-.405 3-.405s2.04.135 3 .405c2.295-1.56 3.3-1.23 3.3-1.23.66 1.65.24 2.88.12 3.18.765.84 1.23 1.905 1.23 3.225 0 4.605-2.805 5.625-5.475 5.925.435.375.81 1.095.81 2.22 0 1.605-.015 2.895-.015 3.3 0 .315.225.69.825.57A12.02 12.02 0 0 0 24 12c0-6.63-5.37-12-12-12Z" />
  </svg>
);

const REGISTRATION_MODES = [
  { id: 'INDIVIDUAL', label: 'Individual', icon: User },
  { id: 'INSTITUTION', label: 'Student / Institution', icon: GraduationCap },
  { id: 'EMPLOYER', label: 'Employer / Company', icon: Briefcase }
];

const RegisterPage = () => {
  const [accountMode, setAccountMode] = useState('INDIVIDUAL');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [oauthProvider, setOauthProvider] = useState('');

  const { register, startOAuthLogin } = useAuth();
  const navigate = useNavigate();

  const rules = useMemo(
    () => ({
      length: password.length >= 8,
      caseMix: /[a-z]/.test(password) && /[A-Z]/.test(password),
      numberOrSymbol: /[0-9!@#$%^&*(),.?":{}|<>_\-+=\\/[\]~`]/.test(password)
    }),
    [password]
  );

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (password.length < 8) {
      setError('Password must be at least 8 characters long.');
      return;
    }

    setIsSubmitting(true);
    try {
      const cleanEmail = email.trim();
      const resData = await register(name.trim(), cleanEmail, password);
      if (resData?.requiresEmailVerification || resData?.user?.isEmailVerified === false) {
        navigate('/verify-email', {
          replace: true,
          state: {
            email: resData?.user?.email || cleanEmail,
            fromRegistration: true,
            otpSent: Boolean(resData?.otpSent)
          }
        });
        return;
      }
      navigate('/dashboard', { replace: true });
    } catch (err) {
      setError(err.message || 'Registration failed');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleOAuth = async (provider) => {
    setError('');
    setOauthProvider(provider);
    try {
      await startOAuthLogin(provider);
    } catch (err) {
      setError(err.message || `Unable to start ${provider} sign up.`);
      setOauthProvider('');
    }
  };

  return (
    <div className="so-auth-container so-auth-wide">
      <div className="so-auth-card">
        <div className="so-auth-hairline" />

        <div className="so-auth-top">
          <div style={{ marginBottom: '0.85rem' }}>
            <BrandMark />
          </div>
          <h1 className="auth-title" style={{ marginTop: 0 }}>
            Create your SpaceOne account
          </h1>
          <p className="auth-subtitle">Join the unified developer &amp; learning platform</p>
        </div>

        {error && accountMode === 'INDIVIDUAL' && (
          <div className="alert-banner alert-error" role="alert" style={{ marginBottom: '1rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <AlertCircle size={16} style={{ flexShrink: 0 }} />
              <span>{error}</span>
            </div>
          </div>
        )}

        <div
          role="tablist"
          aria-label="Account registration type"
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
            gap: '0.45rem',
            marginBottom: '1.1rem'
          }}
        >
          {REGISTRATION_MODES.map((mode) => {
            const Icon = mode.icon;
            const active = accountMode === mode.id;
            return (
              <button
                key={mode.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  setAccountMode(mode.id);
                  setError('');
                }}
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: '0.3rem',
                  padding: '0.6rem 0.45rem',
                  borderRadius: '10px',
                  border: active
                    ? '1.5px solid var(--accent-primary, #6366f1)'
                    : '1px solid var(--border-color, rgba(255,255,255,0.12))',
                  background: active ? 'rgba(99, 102, 241, 0.12)' : 'transparent',
                  color: 'inherit',
                  fontSize: '0.78rem',
                  fontWeight: active ? 600 : 500,
                  cursor: 'pointer'
                }}
              >
                <Icon size={15} />
                <span>{mode.label}</span>
              </button>
            );
          })}
        </div>

        {accountMode === 'INSTITUTION' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem', marginBottom: '0.5rem' }}>
            <div className="alert-banner" style={{ marginBottom: 0 }}>
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: '0.55rem' }}>
                <Building2 size={17} style={{ marginTop: '0.15rem', flexShrink: 0 }} />
                <div style={{ fontSize: '0.88rem', lineHeight: 1.5 }}>
                  <strong>Universities, Colleges &amp; Training Institutes:</strong> Academic
                  organizations must submit a verification request before provisioning campus
                  admins, faculty, placement heads, and students.
                </div>
              </div>
            </div>
            <Link to="/organizations/apply" className="btn btn-primary btn-auth-submit" style={{ textDecoration: 'none' }}>
              <span>Apply to Register Institution</span>
              <ArrowRight size={16} />
            </Link>
            <div style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', textAlign: 'center' }}>
              Already invited by your campus administrator or placement office?{' '}
              <Link to="/login" className="auth-link">
                Sign in with your campus account
              </Link>
            </div>
          </div>
        )}

        {accountMode === 'EMPLOYER' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem', marginBottom: '0.5rem' }}>
            <div className="alert-banner" style={{ marginBottom: 0 }}>
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: '0.55rem' }}>
                <Briefcase size={17} style={{ marginTop: '0.15rem', flexShrink: 0 }} />
                <div style={{ fontSize: '0.88rem', lineHeight: 1.5 }}>
                  <strong>Direct Employers &amp; Companies Only:</strong> Software companies,
                  product firms, financial institutions, and consulting organizations hiring
                  directly can verify their corporate domain email and apply for employer access.
                  Third-party recruitment agencies are not permitted.
                </div>
              </div>
            </div>
            <Link to="/employer/register" className="btn btn-primary btn-auth-submit" style={{ textDecoration: 'none' }}>
              <span>Register Direct Employer Company</span>
              <ArrowRight size={16} />
            </Link>
            <div style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', textAlign: 'center' }}>
              Have an employer team invitation token?{' '}
              <Link to="/employer/invitations/accept" className="auth-link">
                Accept Team Invitation
              </Link>
            </div>
          </div>
        )}

        {accountMode === 'INDIVIDUAL' && (
          <>
            <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <div className="form-group" style={{ marginBottom: 0 }}>
            <label className="form-label" htmlFor="register-name">
              Full Name
            </label>
            <div className="so-input-wrap">
              <span className="so-input-icon-left">
                <User size={16} />
              </span>
              <input
                id="register-name"
                type="text"
                className="form-input so-input-with-left"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Alex Mercer"
                autoComplete="name"
                required
                disabled={isSubmitting}
              />
            </div>
          </div>

          <div className="form-group" style={{ marginBottom: 0 }}>
            <label className="form-label" htmlFor="register-email">
              Academic or Work Email
            </label>
            <div className="so-input-wrap">
              <span className="so-input-icon-left">
                <Mail size={16} />
              </span>
              <input
                id="register-email"
                type="email"
                className="form-input so-input-with-left"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@institution.edu"
                autoComplete="email"
                required
                disabled={isSubmitting}
              />
            </div>
          </div>

          <div className="form-group" style={{ marginBottom: 0 }}>
            <label className="form-label" htmlFor="register-password">
              Password
            </label>
            <div className="so-input-wrap">
              <span className="so-input-icon-left">
                <Lock size={16} />
              </span>
              <input
                id="register-password"
                type={showPassword ? 'text' : 'password'}
                className="form-input so-input-with-left so-input-with-right"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimum 8 characters"
                autoComplete="new-password"
                required
                minLength={8}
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

            <div className="so-pw-rules" aria-live="polite">
              <div className={`so-pw-pill ${rules.length ? 'met' : ''}`}>
                {rules.length ? <CheckCircle2 size={13} /> : <Circle size={13} />}
                <span>8+ chars</span>
              </div>
              <div className={`so-pw-pill ${rules.caseMix ? 'met' : ''}`}>
                {rules.caseMix ? <CheckCircle2 size={13} /> : <Circle size={13} />}
                <span>Case mix</span>
              </div>
              <div className={`so-pw-pill ${rules.numberOrSymbol ? 'met' : ''}`}>
                {rules.numberOrSymbol ? <CheckCircle2 size={13} /> : <Circle size={13} />}
                <span>Number / symbol</span>
              </div>
            </div>
          </div>

          <button
            type="submit"
            className="btn btn-primary btn-auth-submit"
            disabled={isSubmitting || Boolean(oauthProvider)}
          >
            <span>{isSubmitting ? 'Creating account...' : 'Create Account'}</span>
            {!isSubmitting && <ArrowRight size={16} />}
          </button>
        </form>

        <div className="so-auth-divider">or sign up with</div>

        <div className="so-oauth-row">
          <button
            type="button"
            className="so-oauth-btn"
            onClick={() => handleOAuth('google')}
            disabled={isSubmitting || Boolean(oauthProvider)}
          >
            <GoogleMark />
            <span>{oauthProvider === 'google' ? 'Redirecting...' : 'Google'}</span>
          </button>
          <button
            type="button"
            className="so-oauth-btn"
            onClick={() => handleOAuth('github')}
            disabled={isSubmitting || Boolean(oauthProvider)}
          >
              <GitHubMark />
              <span>{oauthProvider === 'github' ? 'Redirecting...' : 'GitHub'}</span>
            </button>
          </div>
          </>
        )}

        <div className="so-auth-footer">
          Already have an account?{' '}
          <Link to="/login" className="auth-link">
            Sign in
          </Link>
        </div>
      </div>
    </div>
  );
};

export default RegisterPage;
