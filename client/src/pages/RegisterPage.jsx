import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import SocialAuthButtons from '../components/SocialAuthButtons';

const RegisterPage = () => {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const { register } = useAuth();
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMessage('');

    if (name.trim().length < 2) {
      setErrorMessage('Full name must be at least 2 characters.');
      return;
    }

    if (password.length < 8) {
      setErrorMessage('Password must be at least 8 characters long.');
      return;
    }

    if (password !== confirmPassword) {
      setErrorMessage('Passwords do not match.');
      return;
    }

    setIsSubmitting(true);
    try {
      const normalizedEmail = email.trim().toLowerCase();
      const regData = await register(name.trim(), normalizedEmail, password);
      const cooldown = Number(regData?.resendCooldownSeconds) || 60;
      if (typeof window !== 'undefined' && normalizedEmail) {
        try {
          window.sessionStorage.setItem(
            `spaceone_otp_cooldown_${normalizedEmail}`,
            String(Date.now() + cooldown * 1000)
          );
        } catch {
          // Ignore storage restrictions
        }
      }
      navigate(`/verify-email?email=${encodeURIComponent(normalizedEmail)}`, {
        state: {
          email: normalizedEmail,
          verificationEmailSent: Boolean(regData?.verificationEmailSent),
          cooldownSeconds: cooldown
        }
      });
    } catch (err) {
      setErrorMessage(err.message || 'Registration failed.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="auth-page-wrapper">
      <div className="auth-card-modern">
        <div className="auth-card-header">
          <div className="auth-logo-badge">SpaceOne</div>
          <h2 className="auth-title">Create Account</h2>
          <p className="auth-subtitle">Join the unified student & developer ecosystem</p>
        </div>

        {errorMessage && <div className="banner banner-error">{errorMessage}</div>}

        <form onSubmit={handleSubmit} className="auth-form-modern">
          <div className="form-group">
            <label htmlFor="reg-name">Full Name</label>
            <input
              id="reg-name"
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Alex Rivers"
              autoComplete="name"
              className="input-field"
            />
          </div>

          <div className="form-group">
            <label htmlFor="reg-email">Email Address</label>
            <input
              id="reg-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="alex@university.edu"
              autoComplete="email"
              className="input-field"
            />
          </div>

          <div className="form-group">
            <div className="label-row">
              <label htmlFor="reg-password">Password (min 8 chars)</label>
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="btn-toggle-pwd"
              >
                {showPassword ? 'Hide' : 'Show'}
              </button>
            </div>
            <input
              id="reg-password"
              type={showPassword ? 'text' : 'password'}
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Create a strong password"
              autoComplete="new-password"
              className="input-field"
            />
          </div>

          <div className="form-group">
            <label htmlFor="reg-confirm">Confirm Password</label>
            <input
              id="reg-confirm"
              type={showPassword ? 'text' : 'password'}
              required
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Confirm your password"
              autoComplete="new-password"
              className="input-field"
            />
          </div>

          <button type="submit" disabled={isSubmitting} className="btn-primary btn-auth-submit">
            {isSubmitting ? (
              <span className="btn-spinner-text">
                <span className="spinner-sm"></span> Creating Account...
              </span>
            ) : (
              'Create Account & Enter Platform →'
            )}
          </button>
        </form>

        <SocialAuthButtons onError={setErrorMessage} labelPrefix="Continue with" />

        <div className="auth-card-footer">
          <p>
            Already have an account?{' '}
            <Link to="/login" className="auth-link">
              Sign In
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
};

export default RegisterPage;
