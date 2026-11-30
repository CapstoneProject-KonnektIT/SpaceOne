import { useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  ShieldCheck,
  Eye,
  EyeOff,
  CheckCircle2,
  Circle,
  ArrowRight,
  KeyRound,
  AlertCircle
} from 'lucide-react';
import { authAPI } from '../services/api';

const ResetPasswordPage = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const initialToken = searchParams.get('token') || '';
  const [token, setToken] = useState(initialToken);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const checks = useMemo(() => {
    const hasLength = newPassword.length >= 8;
    const hasCase = /[a-z]/.test(newPassword) && /[A-Z]/.test(newPassword);
    const hasSpecial = /[0-9!@#$%^&*(),.?":{}|<>_\-+=\\/[\]~`]/.test(newPassword);
    let score = 0;
    if (newPassword.length > 0) {
      if (hasLength) score += 1;
      if (hasCase) score += 1;
      if (hasSpecial) score += 1;
      if (newPassword.length >= 12 && hasCase && hasSpecial) score += 1;
    }
    const labels = ['', 'Weak', 'Moderate', 'Strong', 'Very strong'];
    const tiers = ['', 'weak', 'moderate', 'strong', 'excellent'];
    return {
      hasLength,
      hasCase,
      hasSpecial,
      score,
      label: labels[score] || 'Pending',
      tier: tiers[score] || ''
    };
  }, [newPassword]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (!token.trim()) {
      setError('Reset token is required.');
      return;
    }
    if (newPassword.length < 8) {
      setError('New password must be at least 8 characters long.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await authAPI.resetPassword({
        token: token.trim(),
        newPassword
      });
      setSuccessMsg(res?.message || 'Password updated successfully. Redirecting to sign in...');
      setTimeout(() => {
        navigate('/login', { replace: true });
      }, 1400);
    } catch (err) {
      setError(err.message || 'Unable to reset password. The token may be invalid or expired.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="so-auth-container so-auth-wide">
      <div className="so-auth-card">
        <div className="so-auth-hairline" />

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '1.25rem' }}>
          <span className="so-auth-icon-badge" style={{ width: 32, height: 32, marginBottom: 0 }}>
            <ShieldCheck size={16} />
          </span>
          <span
            style={{
              fontSize: '0.72rem',
              fontWeight: 700,
              textTransform: 'uppercase',
              letterSpacing: '0.08em',
              color: 'var(--color-text-secondary)'
            }}
          >
            SpaceOne Security
          </span>
        </div>

        <h1 className="auth-title" style={{ marginTop: 0 }}>
          Set new password
        </h1>
        <p className="auth-subtitle" style={{ marginBottom: '1.25rem' }}>
          Must be at least 8 characters and combine uppercase, lowercase, and numbers or symbols.
        </p>

        {error && (
          <div className="alert-banner alert-error" role="alert" style={{ marginBottom: '1rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <AlertCircle size={16} style={{ flexShrink: 0 }} />
              <span>{error}</span>
            </div>
          </div>
        )}

        {successMsg && (
          <div className="alert-banner alert-success" role="status" style={{ marginBottom: '1rem' }}>
            {successMsg}
          </div>
        )}

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          {!initialToken && (
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label" htmlFor="reset-token">
                Reset Token
              </label>
              <div className="so-input-wrap">
                <span className="so-input-icon-left">
                  <KeyRound size={16} />
                </span>
                <input
                  id="reset-token"
                  type="text"
                  className="form-input so-input-with-left"
                  value={token}
                  onChange={(e) => setToken(e.target.value)}
                  placeholder="Paste the reset token from your email"
                  required
                  disabled={isSubmitting || Boolean(successMsg)}
                />
              </div>
            </div>
          )}

          <div className="form-group" style={{ marginBottom: 0 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <label className="form-label" htmlFor="reset-new-password">
                New Password
              </label>
              <span style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--color-text-secondary)' }}>
                {checks.label}
              </span>
            </div>
            <div className="so-input-wrap">
              <input
                id="reset-new-password"
                type={showNew ? 'text' : 'password'}
                className="form-input so-input-with-right"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Enter new password"
                autoComplete="new-password"
                required
                minLength={8}
                disabled={isSubmitting || Boolean(successMsg)}
              />
              <button
                type="button"
                className="so-input-eye-btn"
                onClick={() => setShowNew((p) => !p)}
                aria-label={showNew ? 'Hide password' : 'Show password'}
              >
                {showNew ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
            <div className="so-pw-meter-bars">
              {[1, 2, 3, 4].map((idx) => (
                <div
                  key={idx}
                  className={`so-pw-bar ${idx <= checks.score ? checks.tier : ''}`}
                />
              ))}
            </div>
          </div>

          <div className="so-pw-rules">
            <div className={`so-pw-pill ${checks.hasLength ? 'met' : ''}`}>
              {checks.hasLength ? <CheckCircle2 size={13} /> : <Circle size={13} />}
              <span>8+ chars</span>
            </div>
            <div className={`so-pw-pill ${checks.hasCase ? 'met' : ''}`}>
              {checks.hasCase ? <CheckCircle2 size={13} /> : <Circle size={13} />}
              <span>Case mix</span>
            </div>
            <div className={`so-pw-pill ${checks.hasSpecial ? 'met' : ''}`}>
              {checks.hasSpecial ? <CheckCircle2 size={13} /> : <Circle size={13} />}
              <span>Number / symbol</span>
            </div>
          </div>

          <div className="form-group" style={{ marginBottom: 0 }}>
            <label className="form-label" htmlFor="reset-confirm-password">
              Confirm New Password
            </label>
            <div className="so-input-wrap">
              <input
                id="reset-confirm-password"
                type={showConfirm ? 'text' : 'password'}
                className="form-input so-input-with-right"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter new password"
                autoComplete="new-password"
                required
                disabled={isSubmitting || Boolean(successMsg)}
              />
              <button
                type="button"
                className="so-input-eye-btn"
                onClick={() => setShowConfirm((p) => !p)}
                aria-label={showConfirm ? 'Hide password' : 'Show password'}
              >
                {showConfirm ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            className="btn btn-primary btn-auth-submit"
            disabled={isSubmitting || Boolean(successMsg)}
          >
            <span>{isSubmitting ? 'Updating password...' : 'Update Password & Sign In'}</span>
            {!isSubmitting && <ArrowRight size={16} />}
          </button>
        </form>

        <div className="so-auth-footer">
          <Link to="/login" style={{ color: 'var(--color-text-secondary)', fontWeight: 500 }}>
            Cancel and return to Sign In
          </Link>
        </div>
      </div>
    </div>
  );
};

export default ResetPasswordPage;
