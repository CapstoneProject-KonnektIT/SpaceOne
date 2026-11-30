import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Mail, ArrowLeft, ArrowRight, CheckCircle2, AlertCircle } from 'lucide-react';
import { authAPI } from '../services/api';
import BrandMark from '../components/ui/BrandMark';

const ForgotPasswordPage = () => {
  const location = useLocation();
  const [email, setEmail] = useState(location.state?.email || '');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState('');
  const [statusMessage, setStatusMessage] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    const cleanEmail = email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setError('Please enter a valid email address.');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await authAPI.forgotPassword({ email: cleanEmail });
      setStatusMessage(
        res?.message ||
          'If an account exists for that email address, a password reset link has been sent.'
      );
      setSubmitted(true);
    } catch (err) {
      setError(err.message || 'Unable to process password reset request.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="so-auth-container">
      <div className="so-auth-card">
        <div className="so-auth-hairline" />

        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.35rem' }}>
          <BrandMark compact />
          <Link
            to="/login"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.3rem',
              fontSize: '0.8rem',
              color: 'var(--color-text-secondary)',
              fontWeight: 500
            }}
          >
            <ArrowLeft size={14} />
            Back to Sign In
          </Link>
        </div>

        {!submitted ? (
          <>
            <div style={{ marginBottom: '1.25rem' }}>
              <h1 className="auth-title" style={{ marginTop: 0 }}>
                Reset your password
              </h1>
              <p className="auth-subtitle">
                Enter the email address associated with your SpaceOne account and we will send a recovery link.
              </p>
            </div>

            {error && (
              <div className="alert-banner alert-error" role="alert" style={{ marginBottom: '1rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <AlertCircle size={16} style={{ flexShrink: 0 }} />
                  <span>{error}</span>
                </div>
              </div>
            )}

            <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label className="form-label" htmlFor="forgot-email">
                  Account Email
                </label>
                <div className="so-input-wrap">
                  <span className="so-input-icon-left">
                    <Mail size={16} />
                  </span>
                  <input
                    id="forgot-email"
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

              <button type="submit" className="btn btn-primary btn-auth-submit" disabled={isSubmitting}>
                <span>{isSubmitting ? 'Sending link...' : 'Send Reset Link'}</span>
                {!isSubmitting && <ArrowRight size={16} />}
              </button>
            </form>
          </>
        ) : (
          <div>
            <div className="so-auth-icon-badge" style={{ background: 'var(--color-success-bg)', color: 'var(--color-success)' }}>
              <CheckCircle2 size={22} />
            </div>
            <h1 className="auth-title" style={{ marginTop: 0 }}>
              Check your inbox
            </h1>
            <p className="auth-subtitle" style={{ marginBottom: '1rem' }}>
              {statusMessage}
            </p>
            <p style={{ fontSize: '0.84rem', color: 'var(--color-text-secondary)', marginBottom: '1.25rem' }}>
              Target address: <strong>{email.trim()}</strong>
            </p>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
              <button
                type="button"
                className="btn btn-outline btn-auth-submit"
                onClick={handleSubmit}
                disabled={isSubmitting}
              >
                {isSubmitting ? 'Resending...' : 'Resend Reset Link'}
              </button>
              <Link to="/reset-password" className="btn btn-ghost" style={{ justifyContent: 'center' }}>
                Already have a reset token? Enter it here
              </Link>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default ForgotPasswordPage;
