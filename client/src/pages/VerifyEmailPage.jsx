import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

const getStoredCooldownSeconds = (email) => {
  if (!email || typeof window === 'undefined') return 0;
  try {
    const raw = window.sessionStorage.getItem(`spaceone_otp_cooldown_${email.toLowerCase()}`);
    if (!raw) return 0;
    const remaining = Math.ceil((Number(raw) - Date.now()) / 1000);
    return remaining > 0 ? remaining : 0;
  } catch {
    return 0;
  }
};

const persistCooldownSeconds = (email, seconds) => {
  if (!email || typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(
      `spaceone_otp_cooldown_${email.toLowerCase()}`,
      String(Date.now() + seconds * 1000)
    );
  } catch {
    // Ignore storage quota issues
  }
};

const VerifyEmailPage = () => {
  const { user, isLoading, requestEmailVerification, verifyEmail } = useAuth();
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();

  const routeEmail = searchParams.get('email') || location.state?.email || '';
  const [manualEmail, setManualEmail] = useState(routeEmail);
  const resolvedEmail = useMemo(
    () => (user?.email || routeEmail || manualEmail || '').trim().toLowerCase(),
    [manualEmail, routeEmail, user?.email]
  );

  const [otp, setOtp] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [statusMessage, setStatusMessage] = useState(() =>
    location.state?.verificationEmailSent
      ? 'We sent a 6-digit verification code to your email. It expires in 5 minutes.'
      : ''
  );
  const [isVerifying, setIsVerifying] = useState(false);
  const [isResending, setIsResending] = useState(false);
  const [cooldownSeconds, setCooldownSeconds] = useState(() => {
    const initialEmail = (user?.email || routeEmail || '').trim().toLowerCase();
    const fromStorage = getStoredCooldownSeconds(initialEmail);
    if (fromStorage > 0) return fromStorage;
    return location.state?.verificationEmailSent ? Number(location.state?.cooldownSeconds) || 60 : 0;
  });

  useEffect(() => {
    if (cooldownSeconds <= 0) return undefined;
    const timer = window.setInterval(() => {
      setCooldownSeconds((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldownSeconds]);

  const handleOtpChange = (e) => {
    const digitsOnly = e.target.value.replace(/\D/g, '').slice(0, 6);
    setOtp(digitsOnly);
  };

  const handleVerifySubmit = async (e) => {
    e.preventDefault();
    setErrorMessage('');
    setStatusMessage('');

    if (!resolvedEmail) {
      setErrorMessage('Please enter your registered email address.');
      return;
    }

    if (!/^\d{6}$/.test(otp)) {
      setErrorMessage('Please enter the 6-digit numeric verification code.');
      return;
    }

    setIsVerifying(true);
    const hadAuthenticatedSession = Boolean(user);
    try {
      const res = await verifyEmail({ email: resolvedEmail, otp });
      if (hadAuthenticatedSession || res?.data?.accessToken) {
        setStatusMessage('Email verified! Redirecting to your workspace...');
        navigate('/dashboard', { replace: true });
      } else {
        setStatusMessage('Email verified! You can now sign in with your account.');
        navigate('/login', { replace: true });
      }
    } catch (err) {
      const code = err.data?.code;
      if (code === 'OTP_EXPIRED') {
        setErrorMessage('Verification code expired (5-minute limit). Please request a new code.');
      } else if (code === 'OTP_MAX_ATTEMPTS') {
        setErrorMessage(
          'Maximum verification attempts reached (5/5). Please click Resend Code for a new code.'
        );
      } else {
        setErrorMessage(err.message || 'Verification failed. Please check your code and try again.');
      }
    } finally {
      setIsVerifying(false);
    }
  };

  const handleResendOtp = async () => {
    if (cooldownSeconds > 0 || isResending) return;
    setErrorMessage('');
    setStatusMessage('');

    if (!resolvedEmail) {
      setErrorMessage('Please enter your registered email address before requesting a code.');
      return;
    }

    setIsResending(true);
    try {
      const res = await requestEmailVerification({ email: resolvedEmail });
      const nextCooldown = Number(res.data?.cooldownSeconds) || 60;
      persistCooldownSeconds(resolvedEmail, nextCooldown);
      setCooldownSeconds(nextCooldown);
      setStatusMessage(res.message || 'A new 6-digit verification code has been sent.');
    } catch (err) {
      if (err.data?.retryAfterSeconds) {
        const retrySecs = Number(err.data.retryAfterSeconds);
        persistCooldownSeconds(resolvedEmail, retrySecs);
        setCooldownSeconds(retrySecs);
      }
      setErrorMessage(err.message || 'Unable to resend verification code.');
    } finally {
      setIsResending(false);
    }
  };

  if (isLoading && !routeEmail) {
    return (
      <div className="auth-page-wrapper">
        <div className="auth-card-modern" style={{ textAlign: 'center' }}>
          <div className="auth-logo-badge">SpaceOne</div>
          <h2 className="auth-title">Loading Verification...</h2>
          <div className="spinner" style={{ margin: '1.5rem auto' }} />
        </div>
      </div>
    );
  }

  if (user?.isEmailVerified) {
    return (
      <div className="auth-page-wrapper">
        <div className="auth-card-modern" style={{ textAlign: 'center' }}>
          <div className="auth-logo-badge">SpaceOne</div>
          <h2 className="auth-title">Email Already Verified</h2>
          <p className="auth-subtitle" style={{ marginBottom: '1.5rem' }}>
            Your email address (<strong>{user.email}</strong>) is already verified.
          </p>
          <Link to="/dashboard" className="btn btn-primary">
            Go to Dashboard →
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="auth-page-wrapper">
      <div className="auth-card-modern">
        <div className="auth-card-header">
          <div className="auth-logo-badge">SpaceOne Verification</div>
          <h2 className="auth-title">Verify Your Email</h2>
          <p className="auth-subtitle">
            {resolvedEmail
              ? `Enter the 6-digit code sent to ${resolvedEmail}`
              : 'Enter your registered email and 6-digit verification code'}
          </p>
        </div>

        {errorMessage && <div className="banner banner-error">{errorMessage}</div>}
        {statusMessage && <div className="banner banner-success">{statusMessage}</div>}

        <form onSubmit={handleVerifySubmit} className="auth-form-modern">
          {!user?.email && !routeEmail && (
            <div className="form-group">
              <label htmlFor="verify-email-address">Registered Email</label>
              <input
                id="verify-email-address"
                type="email"
                required
                value={manualEmail}
                onChange={(e) => setManualEmail(e.target.value)}
                placeholder="you@example.com"
                autoComplete="email"
                className="input-field"
              />
            </div>
          )}

          <div className="form-group">
            <label htmlFor="verify-otp-code">6-Digit Verification Code</label>
            <input
              id="verify-otp-code"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              required
              maxLength={6}
              value={otp}
              onChange={handleOtpChange}
              placeholder="000000"
              className="input-field"
              style={{
                textAlign: 'center',
                letterSpacing: '0.45em',
                fontSize: '1.35rem',
                fontWeight: 700
              }}
            />
          </div>

          <button
            type="submit"
            disabled={isVerifying || otp.length !== 6}
            className="btn-primary btn-auth-submit"
          >
            {isVerifying ? (
              <span className="btn-spinner-text">
                <span className="spinner-sm"></span> Verifying Code...
              </span>
            ) : (
              'Verify Email Address →'
            )}
          </button>
        </form>

        <div style={{ marginTop: '1rem', textAlign: 'center' }}>
          <button
            type="button"
            className="btn btn-outline"
            disabled={isResending || cooldownSeconds > 0}
            onClick={handleResendOtp}
            style={{ width: '100%' }}
          >
            {isResending
              ? 'Sending New Code...'
              : cooldownSeconds > 0
              ? `Resend Code in ${cooldownSeconds}s`
              : 'Resend Verification Code'}
          </button>
        </div>

        <div className="auth-card-footer">
          <p>
            Need to switch accounts?{' '}
            <Link to="/login" className="auth-link">
              Back to Sign In
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
};

export default VerifyEmailPage;
