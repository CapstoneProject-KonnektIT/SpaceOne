import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

const OAUTH_ERROR_MESSAGES = {
  oauth_access_denied: 'You cancelled the social sign-in request before completing authentication.',
  access_denied: 'You cancelled the social sign-in request before completing authentication.',
  oauth_invalid_state:
    'Your sign-in verification state expired or was already used. Please try signing in again.',
  oauth_provider_error: 'The identity provider could not complete authorization. Please try again.',
  oauth_account_link_failed:
    'Could not link this social account to your profile. Verify your session and ensure the account is not already linked elsewhere.',
  oauth_verified_email_required:
    'A verified email address from Google or GitHub is required to sign in to SpaceOne.',
  oauth_configuration_error:
    'Social authentication is not configured completely on the server. Please contact an administrator.',
  oauth_authentication_failed: 'Social authentication failed. Please try signing in again.'
};

const resolveOAuthErrorMessage = (rawError) => {
  if (!rawError) return '';
  const normalized = String(rawError).trim();
  if (OAUTH_ERROR_MESSAGES[normalized]) {
    return OAUTH_ERROR_MESSAGES[normalized];
  }
  const lower = normalized.toLowerCase();
  if (OAUTH_ERROR_MESSAGES[lower]) {
    return OAUTH_ERROR_MESSAGES[lower];
  }
  if (normalized.length <= 160 && !normalized.includes('\n')) {
    return normalized;
  }
  return OAUTH_ERROR_MESSAGES.oauth_authentication_failed;
};

const OAuthCallbackPage = () => {
  const { provider: paramProvider } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { user, isLoading, completeOAuthCallback, refreshSession } = useAuth();

  const provider = (paramProvider || searchParams.get('provider') || '').toLowerCase();
  const code = searchParams.get('code');
  const state = searchParams.get('state');
  const status = searchParams.get('status');
  const mode = searchParams.get('mode');
  const queryError =
    searchParams.get('error_code') || searchParams.get('error') || searchParams.get('error_description');

  const [error, setError] = useState(() => resolveOAuthErrorMessage(queryError));
  const exchangePromiseRef = useRef(null);
  const refreshPromiseRef = useRef(null);

  useEffect(() => {
    if (queryError) {
      return undefined;
    }

    let mounted = true;
    const finalize = async () => {
      try {
        if (code && state && (provider === 'google' || provider === 'github')) {
          const exchangeKey = `${provider}:${code}:${state}`;
          if (!exchangePromiseRef.current || exchangePromiseRef.current.key !== exchangeKey) {
            exchangePromiseRef.current = {
              key: exchangeKey,
              promise: completeOAuthCallback(provider, { code, state })
            };
          }
          const res = await exchangePromiseRef.current.promise;
          if (!mounted) return;
          if (!res?.success || !res?.data?.user) {
            setError(OAUTH_ERROR_MESSAGES.oauth_authentication_failed);
            return;
          }
          if (mode === 'link' || res?.data?.accountLinked === true) {
            navigate('/profile', { replace: true });
          } else {
            navigate('/dashboard', { replace: true });
          }
          return;
        }

        if (status === 'success') {
          if (isLoading) {
            return;
          }
          if (user) {
            navigate(mode === 'link' ? '/profile' : '/dashboard', { replace: true });
            return;
          }
          if (!refreshPromiseRef.current) {
            refreshPromiseRef.current = refreshSession();
          }
          const restoredUser = await refreshPromiseRef.current;
          if (!mounted) return;
          if (!restoredUser) {
            setError('Could not restore authenticated session after social login.');
            return;
          }
          navigate(mode === 'link' ? '/profile' : '/dashboard', { replace: true });
          return;
        }

        setError('Missing OAuth authorization callback parameters.');
      } catch (err) {
        if (mounted) {
          setError(err.message || OAUTH_ERROR_MESSAGES.oauth_authentication_failed);
        }
      }
    };

    finalize();
    return () => {
      mounted = false;
    };
  }, [
    code,
    completeOAuthCallback,
    isLoading,
    mode,
    navigate,
    provider,
    queryError,
    refreshSession,
    state,
    status,
    user
  ]);

  return (
    <div className="so-auth-container so-auth-wide">
      <div className="so-auth-card" style={{ textAlign: 'center' }}>
        <div className="so-auth-hairline" />
        <div style={{ display: 'inline-flex', marginBottom: '1rem' }}>
          <span className="status-badge status-primary">SpaceOne OAuth</span>
        </div>
        {error ? (
          <>
            <h1 className="auth-title" style={{ marginTop: 0 }}>
              Authentication Failed
            </h1>
            <div className="alert-banner alert-error" style={{ marginTop: '0.85rem', textAlign: 'left' }}>
              {error}
            </div>
            <div style={{ marginTop: '1.25rem', display: 'flex', gap: '0.75rem', justifyContent: 'center', flexWrap: 'wrap' }}>
              <Link to="/login" className="btn btn-primary">
                Back to Sign In
              </Link>
              <Link to="/profile" className="btn btn-outline">
                Profile
              </Link>
            </div>
          </>
        ) : (
          <>
            <h1 className="auth-title" style={{ marginTop: 0 }}>
              {mode === 'link' ? 'Completing Account Link...' : 'Completing Sign In...'}
            </h1>
            <p className="auth-subtitle">
              Verifying identity and establishing your SpaceOne session.
            </p>
            <div className="spinner" style={{ margin: '1.5rem auto 0.25rem' }} />
          </>
        )}
      </div>
    </div>
  );
};

export default OAuthCallbackPage;
