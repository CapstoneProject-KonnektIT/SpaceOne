import { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { useRole } from '../hooks/useRole';
import { userAPI } from '../services/api';

const ProfilePage = () => {
  const {
    user,
    updateProfile,
    changePassword,
    startOAuthLink,
    unlinkOAuthProvider,
    requestEmailVerification,
    verifyEmail
  } = useAuth();
  const { canonicalPlatformRole, accountType } = useRole();

  // Profile edit state
  const [name, setName] = useState(user?.name || '');
  const [bio, setBio] = useState(user?.bio || '');
  const [avatarUrl, setAvatarUrl] = useState(user?.avatarUrl || '');
  const [profileMessage, setProfileMessage] = useState({ text: '', type: '' });
  const [isUpdatingProfile, setIsUpdatingProfile] = useState(false);

  // Password change state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [passwordMessage, setPasswordMessage] = useState({ text: '', type: '' });
  const [isChangingPassword, setIsChangingPassword] = useState(false);

  // Memberships state
  const [memberships, setMemberships] = useState([]);
  const [isLoadingMemberships, setIsLoadingMemberships] = useState(true);

  // Connected OAuth & email verification state
  const [socialMessage, setSocialMessage] = useState({ text: '', type: '' });
  const [verifTokenInput, setVerifTokenInput] = useState('');
  const [verifMessage, setVerifMessage] = useState({ text: '', type: '' });
  const [isSendingVerif, setIsSendingVerif] = useState(false);
  const [isVerifyingOtp, setIsVerifyingOtp] = useState(false);
  const [verifCooldown, setVerifCooldown] = useState(0);
  const [failedAvatarUrl, setFailedAvatarUrl] = useState(null);

  useEffect(() => {
    if (verifCooldown <= 0) return undefined;
    const timer = window.setInterval(() => {
      setVerifCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [verifCooldown]);

  useEffect(() => {
    if (user) {
      setName(user.name || '');
      setBio(user.bio || '');
      setAvatarUrl(user.avatarUrl || '');
    }
  }, [user]);

  useEffect(() => {
    let isMounted = true;
    const fetchMemberships = async () => {
      try {
        const res = await userAPI.getMyMemberships();
        if (isMounted && res.success && res.data) {
          setMemberships(res.data.memberships || []);
        }
      } catch (err) {
        console.error('Failed to load memberships:', err);
      } finally {
        if (isMounted) {
          setIsLoadingMemberships(false);
        }
      }
    };

    fetchMemberships();
    return () => {
      isMounted = false;
    };
  }, []);

  const handleProfileSubmit = async (e) => {
    e.preventDefault();
    setProfileMessage({ text: '', type: '' });
    setIsUpdatingProfile(true);

    try {
      await updateProfile({ name, bio, avatarUrl });
      setProfileMessage({ text: 'Profile updated successfully!', type: 'success' });
    } catch (err) {
      setProfileMessage({ text: err.message || 'Failed to update profile.', type: 'error' });
    } finally {
      setIsUpdatingProfile(false);
    }
  };

  const handlePasswordSubmit = async (e) => {
    e.preventDefault();
    setPasswordMessage({ text: '', type: '' });

    if (newPassword.length < 8) {
      setPasswordMessage({ text: 'New password must be at least 8 characters long.', type: 'error' });
      return;
    }

    if (newPassword !== confirmNewPassword) {
      setPasswordMessage({ text: 'New passwords do not match.', type: 'error' });
      return;
    }

    setIsChangingPassword(true);
    try {
      await changePassword(currentPassword, newPassword);
      setPasswordMessage({
        text: 'Password changed successfully! You will need to log in again.',
        type: 'success'
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
    } catch (err) {
      setPasswordMessage({ text: err.message || 'Failed to change password.', type: 'error' });
    } finally {
      setIsChangingPassword(false);
    }
  };

  const handleRequestEmailVerif = async () => {
    if (isSendingVerif || verifCooldown > 0) return;
    setVerifMessage({ text: '', type: '' });
    setIsSendingVerif(true);
    try {
      const res = await requestEmailVerification({ email: user?.email });
      setVerifCooldown(Number(res.data?.cooldownSeconds) || 60);
      setVerifMessage({
        text: res.message || 'Verification code sent to your email address.',
        type: 'success'
      });
    } catch (err) {
      if (err.data?.retryAfterSeconds) {
        setVerifCooldown(Number(err.data.retryAfterSeconds));
      }
      setVerifMessage({ text: err.message || 'Failed to send verification code.', type: 'error' });
    } finally {
      setIsSendingVerif(false);
    }
  };

  const handleConfirmEmailVerif = async (e) => {
    e.preventDefault();
    setVerifMessage({ text: '', type: '' });
    const cleanedOtp = verifTokenInput.replace(/\D/g, '').slice(0, 6);
    if (!/^\d{6}$/.test(cleanedOtp)) {
      setVerifMessage({ text: 'Please enter a valid 6-digit verification code.', type: 'error' });
      return;
    }
    setIsVerifyingOtp(true);
    try {
      await verifyEmail({ email: user?.email, otp: cleanedOtp });
      setVerifMessage({ text: 'Email verified successfully!', type: 'success' });
      setVerifTokenInput('');
    } catch (err) {
      setVerifMessage({ text: err.message || 'Verification failed.', type: 'error' });
    } finally {
      setIsVerifyingOtp(false);
    }
  };

  const handleLinkSocial = async (provider) => {
    setSocialMessage({ text: '', type: '' });
    try {
      await startOAuthLink(provider);
    } catch (err) {
      setSocialMessage({ text: err.message || `Failed to link ${provider}.`, type: 'error' });
    }
  };

  const handleUnlinkSocial = async (provider) => {
    setSocialMessage({ text: '', type: '' });
    try {
      await unlinkOAuthProvider(provider);
      setSocialMessage({ text: `Disconnected ${provider} account.`, type: 'success' });
    } catch (err) {
      setSocialMessage({ text: err.message || `Failed to disconnect ${provider}.`, type: 'error' });
    }
  };

  const linkedProviders = Array.isArray(user?.authProviders) ? user.authProviders : [];

  return (
    <div className="page-container profile-layout">
      <div className="profile-header-card card">
        <div className="profile-badge-row">
          <div className="avatar-placeholder">
            {avatarUrl && failedAvatarUrl !== avatarUrl ? (
              <img
                src={avatarUrl}
                alt={user?.name}
                className="avatar-img"
                referrerPolicy="no-referrer"
                onError={() => setFailedAvatarUrl(avatarUrl)}
              />
            ) : (
              <span>{user?.name ? user.name.charAt(0).toUpperCase() : 'U'}</span>
            )}
          </div>
          <div>
            <h2>{user?.name}</h2>
            <p className="profile-email">{user?.email}</p>
            <div className="tags-row">
              <span className="badge badge-role">{canonicalPlatformRole || accountType}</span>
              <span className={`badge badge-status-${user?.status?.toLowerCase()}`}>{user?.status}</span>
              <span className="badge">{user?.isEmailVerified ? 'Email Verified' : 'Email Unverified'}</span>
            </div>
          </div>
        </div>
      </div>

      <div className="profile-grid">
        {/* Profile Edit Card */}
        <div className="card">
          <h3>Edit Profile</h3>
          {profileMessage.text && (
            <div className={`alert alert-${profileMessage.type}`}>{profileMessage.text}</div>
          )}

          <form onSubmit={handleProfileSubmit} className="profile-form">
            <div className="form-group">
              <label htmlFor="prof-name">Full Name</label>
              <input
                id="prof-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>

            <div className="form-group">
              <label htmlFor="prof-bio">Bio</label>
              <textarea
                id="prof-bio"
                rows="3"
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder="Tell us about yourself..."
              />
            </div>

            <div className="form-group">
              <label htmlFor="prof-avatar">Avatar URL</label>
              <input
                id="prof-avatar"
                type="url"
                value={avatarUrl}
                onChange={(e) => setAvatarUrl(e.target.value)}
                placeholder="https://example.com/avatar.png"
              />
            </div>

            <button type="submit" className="btn btn-primary" disabled={isUpdatingProfile}>
              {isUpdatingProfile ? 'Saving...' : 'Save Profile'}
            </button>
          </form>
        </div>

        {/* Change Password Card */}
        <div className="card">
          <h3>Change Password</h3>
          {passwordMessage.text && (
            <div className={`alert alert-${passwordMessage.type}`}>{passwordMessage.text}</div>
          )}

          <form onSubmit={handlePasswordSubmit} className="profile-form">
            <div className="form-group">
              <label htmlFor="curr-pass">Current Password</label>
              <input
                id="curr-pass"
                type="password"
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="••••••••"
              />
            </div>

            <div className="form-group">
              <label htmlFor="new-pass">New Password (min 8 chars)</label>
              <input
                id="new-pass"
                type="password"
                required
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="••••••••"
              />
            </div>

            <div className="form-group">
              <label htmlFor="conf-new-pass">Confirm New Password</label>
              <input
                id="conf-new-pass"
                type="password"
                required
                value={confirmNewPassword}
                onChange={(e) => setConfirmNewPassword(e.target.value)}
                placeholder="••••••••"
              />
            </div>

            <button type="submit" className="btn btn-outline" disabled={isChangingPassword}>
              {isChangingPassword ? 'Updating...' : 'Update Password'}
            </button>
          </form>
        </div>
      </div>

      {/* Connected Social Accounts & Email Verification */}
      <div className="profile-grid" style={{ marginTop: '1.5rem' }}>
        <div className="card">
          <h3>Connected Social Accounts</h3>
          {socialMessage.text && (
            <div className={`alert alert-${socialMessage.type}`}>{socialMessage.text}</div>
          )}
          {['google', 'github'].map((provider) => {
            const linked = linkedProviders.find((p) => p.provider === provider);
            return (
              <div
                key={provider}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  padding: '0.75rem 0',
                  borderBottom: '1px solid var(--border-color)'
                }}
              >
                <div>
                  <strong style={{ textTransform: 'capitalize' }}>{provider}</strong>
                  <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                    {linked ? linked.providerEmail || `Connected (${linked.providerUserId})` : 'Not connected'}
                  </div>
                </div>
                {linked ? (
                  <button
                    type="button"
                    className="btn btn-outline"
                    onClick={() => handleUnlinkSocial(provider)}
                  >
                    Disconnect
                  </button>
                ) : (
                  <button
                    type="button"
                    className="btn btn-outline"
                    onClick={() => handleLinkSocial(provider)}
                  >
                    Connect
                  </button>
                )}
              </div>
            );
          })}
        </div>

        <div className="card">
          <h3>Email Verification</h3>
          {verifMessage.text && (
            <div className={`alert alert-${verifMessage.type}`}>{verifMessage.text}</div>
          )}
          {user?.isEmailVerified ? (
            <p style={{ color: 'var(--text-muted)' }}>
              Your email address (<strong>{user.email}</strong>) is verified.
            </p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
              <button
                type="button"
                className="btn btn-outline"
                disabled={isSendingVerif || verifCooldown > 0}
                onClick={handleRequestEmailVerif}
              >
                {isSendingVerif
                  ? 'Sending Code...'
                  : verifCooldown > 0
                  ? `Resend Code in ${verifCooldown}s`
                  : 'Send 6-Digit Verification Code'}
              </button>
              <form onSubmit={handleConfirmEmailVerif} style={{ display: 'flex', gap: '0.5rem' }}>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  value={verifTokenInput}
                  onChange={(e) => setVerifTokenInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="6-digit OTP"
                  className="input-field"
                  required
                />
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={isVerifyingOtp || verifTokenInput.length !== 6}
                >
                  {isVerifyingOtp ? 'Verifying...' : 'Verify'}
                </button>
              </form>
            </div>
          )}
        </div>
      </div>

      {/* Institution Memberships Card */}
      <div className="card memberships-card">
        <h3>My Institution Memberships</h3>
        {isLoadingMemberships ? (
          <p>Loading memberships...</p>
        ) : memberships.length === 0 ? (
          <p className="empty-notice">You are not currently enrolled in any institutions. Institutions can extend invitations to your email address.</p>
        ) : (
          <div className="memberships-list">
            {memberships.map((m) => (
              <div key={m.id || m._id} className="membership-item">
                <div>
                  <h4>{m.institution?.name || m.institutionId?.name || 'Institution'}</h4>
                  <p className="membership-meta">
                    Type: {m.institution?.type || m.institutionId?.institutionType || 'INSTITUTION'} | Role: <strong>{m.role}</strong>
                  </p>
                </div>
                <div>
                  <span className={`badge badge-status-${m.status?.toLowerCase()}`}>{m.status}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default ProfilePage;
