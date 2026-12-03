import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import {
  Mail,
  ArrowLeft,
  ShieldCheck,
  Edit3,
  Clock,
  CheckCircle2,
  AlertCircle,
  Send
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import BrandMark from '../components/ui/BrandMark';

const OTP_LENGTH = 6;

const formatCountdown = (seconds) => {
  const safe = Math.max(0, Number(seconds) || 0);
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
};

const VerifyEmailPage = () => {
  const { user, verifyEmail, requestEmailVerification } = useAuth();
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();

  const urlToken = searchParams.get('token') || '';
  const initialEmail = location.state?.email || user?.email || '';

  const [email, setEmail] = useState(initialEmail);
  const [editingEmail, setEditingEmail] = useState(!initialEmail);
  const [digits, setDigits] = useState(Array(OTP_LENGTH).fill(''));
  const [isVerifying, setIsVerifying] = useState(Boolean(urlToken));
  const [isResending, setIsResending] = useState(false);
  const [error, setError] = useState('');
  const [statusMessage, setStatusMessage] = useState('');
  const [verifiedSuccess, setVerifiedSuccess] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(location.state?.otpSent ? 60 : 0);
  const [expiresInSeconds, setExpiresInSeconds] = useState(300);

  const inputRefs = useRef([]);
  const tokenAttemptedRef = useRef(false);

  const filledCount = digits.filter(Boolean).length;
  const otpString = digits.join('');

  // Token-based link verification
  useEffect(() => {
    if (!urlToken || tokenAttemptedRef.current) return;
    tokenAttemptedRef.current = true;
    (async () => {
      try {
        await verifyEmail({ token: urlToken });
        setVerifiedSuccess(true);
        setStatusMessage('Email verified successfully! Redirecting...');
        setTimeout(() => {
          navigate(user ? '/dashboard' : '/login', { replace: true });
        }, 1200);
      } catch (err) {
        setError(err.message || 'Verification link is invalid or expired.');
      } finally {
        setIsVerifying(false);
      }
    })();
  }, [urlToken, verifyEmail, navigate, user]);

  // Cooldown & expiry countdown timers
  useEffect(() => {
    if (resendCooldown <= 0 && expiresInSeconds <= 0) return undefined;
    const timer = setInterval(() => {
      setResendCooldown((prev) => (prev > 0 ? prev - 1 : 0));
      setExpiresInSeconds((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [resendCooldown, expiresInSeconds]);

  const handleDigitChange = (idx, rawValue) => {
    const cleaned = rawValue.replace(/\D/g, '');
    if (!cleaned) {
      setDigits((prev) => {
        const next = [...prev];
        next[idx] = '';
        return next;
      });
      return;
    }

    // Handle paste of full 6-digit code
    if (cleaned.length > 1) {
      const next = Array(OTP_LENGTH).fill('');
      cleaned
        .slice(0, OTP_LENGTH)
        .split('')
        .forEach((char, i) => {
          next[i] = char;
        });
      setDigits(next);
      const focusIdx = Math.min(cleaned.length, OTP_LENGTH - 1);
      inputRefs.current[focusIdx]?.focus();
      return;
    }

    setDigits((prev) => {
      const next = [...prev];
      next[idx] = cleaned;
      return next;
    });
    if (idx < OTP_LENGTH - 1) {
      inputRefs.current[idx + 1]?.focus();
    }
  };

  const handleDigitKeyDown = (idx, e) => {
    if (e.key === 'Backspace' && !digits[idx] && idx > 0) {
      inputRefs.current[idx - 1]?.focus();
    } else if (e.key === 'ArrowLeft' && idx > 0) {
      inputRefs.current[idx - 1]?.focus();
    } else if (e.key === 'ArrowRight' && idx < OTP_LENGTH - 1) {
      inputRefs.current[idx + 1]?.focus();
    }
  };

  const handleSubmitOtp = useCallback(
    async (e) => {
      e?.preventDefault?.();
      setError('');
      setStatusMessage('');

      const targetEmail = (email || user?.email || '').trim();
      if (!targetEmail) {
        setError('Please enter your account email address.');
        setEditingEmail(true);
        return;
      }
      if (otpString.length !== OTP_LENGTH) {
        setError('Please enter all 6 digits from your verification email.');
        return;
      }

      setIsVerifying(true);
      try {
        await verifyEmail({ email: targetEmail, otp: otpString });
        setVerifiedSuccess(true);
        setStatusMessage('Email verified! Redirecting...');
        setTimeout(() => {
          navigate(user ? '/dashboard' : '/login', { replace: true });
        }, 1200);
      } catch (err) {
        setError(err.message || 'Invalid or expired verification code.');
      } finally {
        setIsVerifying(false);
      }
    },
    [email, user, otpString, verifyEmail, navigate]
  );

  const handleResend = async () => {
    const targetEmail = (email || user?.email || '').trim();
    if (!targetEmail) {
      setError('Enter your email address first to receive a code.');
      setEditingEmail(true);
      return;
    }
    setError('');
    setStatusMessage('');
    setIsResending(true);
    try {
      const res = await requestEmailVerification({ email: targetEmail });
      setResendCooldown(res?.data?.resendCooldownSeconds || 60);
      setExpiresInSeconds((res?.data?.expiresInMinutes || 5) * 60);
      setStatusMessage(`A new 6-digit verification code was sent to ${targetEmail}.`);
      setEditingEmail(false);
    } catch (err) {
      setError(err.message || 'Unable to resend verification code right now.');
    } finally {
      setIsResending(false);
    }
  };

  return (
    <div className="so-auth-container so-auth-wide">
      <div className="so-auth-card">
        <div className="so-auth-hairline" />

        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.35rem' }}>
          <BrandMark compact />
          <span className="status-badge status-neutral">Email Verification</span>
        </div>

        {verifiedSuccess ? (
          <div style={{ textAlign: 'center', padding: '1rem 0' }}>
            <div
              className="so-auth-icon-badge"
              style={{
                background: 'var(--color-success-bg)',
                color: 'var(--color-success)',
                margin: '0 auto 1rem'
              }}
            >
              <CheckCircle2 size={24} />
            </div>
            <h1 className="auth-title" style={{ marginTop: 0 }}>
              Email Verified
            </h1>
            <p className="auth-subtitle" style={{ marginBottom: '1.25rem' }}>
              {statusMessage || 'Your SpaceOne email address has been verified.'}
            </p>
            <Link to={user ? '/dashboard' : '/login'} className="btn btn-primary btn-auth-submit">
              {user ? 'Go to Dashboard' : 'Continue to Sign In'}
            </Link>
          </div>
        ) : (
          <>
            <div style={{ textAlign: 'center', marginBottom: '1.25rem' }}>
              <div className="so-auth-icon-badge" style={{ margin: '0 auto 0.85rem' }}>
                <Mail size={22} />
              </div>
              <h1 className="auth-title" style={{ marginTop: 0 }}>
                Verify your email
              </h1>
              <p className="auth-subtitle">
                Enter the 6-digit code sent to{' '}
                {email && !editingEmail ? (
                  <strong style={{ color: 'var(--color-text-primary)' }}>{email}</strong>
                ) : (
                  'your SpaceOne email address'
                )}
              </p>

              {!user && (
                <button
                  type="button"
                  onClick={() => setEditingEmail((prev) => !prev)}
                  style={{
                    marginTop: '0.45rem',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.3rem',
                    border: 'none',
                    background: 'transparent',
                    color: 'var(--color-primary)',
                    fontSize: '0.82rem',
                    fontWeight: 600,
                    cursor: 'pointer'
                  }}
                >
                  <Edit3 size={13} />
                  <span>{editingEmail ? 'Hide email field' : 'Change email address'}</span>
                </button>
              )}
            </div>

            {error && (
              <div className="alert-banner alert-error" role="alert" style={{ marginBottom: '1rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <AlertCircle size={16} style={{ flexShrink: 0 }} />
                  <span>{error}</span>
                </div>
              </div>
            )}

            {statusMessage && (
              <div className="alert-banner alert-success" role="status" style={{ marginBottom: '1rem' }}>
                {statusMessage}
              </div>
            )}

            <form onSubmit={handleSubmitOtp} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              {editingEmail && (
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label className="form-label" htmlFor="verify-email-input">
                    Account Email
                  </label>
                  <input
                    id="verify-email-input"
                    type="email"
                    className="form-input"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@institution.edu"
                    required
                    disabled={isVerifying}
                  />
                </div>
              )}

              <div>
                <div className="otp-boxes-row" role="group" aria-label="6-digit verification code">
                  {digits.map((digit, idx) => (
                    <input
                      key={idx}
                      ref={(el) => {
                        inputRefs.current[idx] = el;
                      }}
                      type="text"
                      inputMode="numeric"
                      autoComplete={idx === 0 ? 'one-time-code' : 'off'}
                      maxLength={OTP_LENGTH}
                      className="otp-digit-box"
                      value={digit}
                      onChange={(e) => handleDigitChange(idx, e.target.value)}
                      onKeyDown={(e) => handleDigitKeyDown(idx, e)}
                      aria-label={`Digit ${idx + 1}`}
                      disabled={isVerifying}
                    />
                  ))}
                </div>

                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    marginTop: '0.6rem',
                    fontSize: '0.78rem',
                    color: 'var(--color-text-secondary)'
                  }}
                >
                  <span>
                    {filledCount} of {OTP_LENGTH} digits entered
                  </span>
                  <span
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.3rem',
                      fontFamily: 'var(--font-mono)',
                      fontWeight: 600
                    }}
                  >
                    <Clock size={13} />
                    {expiresInSeconds > 0
                      ? `Expires in ${formatCountdown(expiresInSeconds)}`
                      : 'Code expired — request a new one'}
                  </span>
                </div>
              </div>

              <button
                type="submit"
                className="btn btn-primary btn-auth-submit"
                disabled={isVerifying || otpString.length !== OTP_LENGTH}
              >
                <ShieldCheck size={16} />
                <span>{isVerifying ? 'Verifying...' : 'Verify Code'}</span>
              </button>
            </form>

            <div style={{ textAlign: 'center', marginTop: '1rem', fontSize: '0.84rem', color: 'var(--color-text-secondary)' }}>
              Didn&apos;t receive a code?{' '}
              {resendCooldown > 0 ? (
                <span style={{ fontFamily: 'var(--font-mono)', fontWeight: 600 }}>
                  Resend in {resendCooldown}s
                </span>
              ) : (
                <button
                  type="button"
                  onClick={handleResend}
                  disabled={isResending}
                  style={{
                    border: 'none',
                    background: 'transparent',
                    color: 'var(--color-primary)',
                    fontWeight: 600,
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.25rem'
                  }}
                >
                  <Send size={12} />
                  <span>{isResending ? 'Sending...' : 'Send / Resend Code'}</span>
                </button>
              )}
            </div>

            <div className="so-auth-footer">
              <Link
                to={user ? '/profile' : '/login'}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.35rem',
                  color: 'var(--color-text-secondary)',
                  fontWeight: 500
                }}
              >
                <ArrowLeft size={14} />
                <span>{user ? 'Back to Profile' : 'Back to Sign In'}</span>
              </Link>
            </div>
          </>
        )}
      </div>
    </div>
  );
};

export default VerifyEmailPage;
