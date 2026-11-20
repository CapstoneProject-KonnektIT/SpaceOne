import { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { userAPI } from '../services/api';

const ProfilePage = () => {
  const { user, updateProfile, changePassword } = useAuth();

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

  return (
    <div className="page-container profile-layout">
      <div className="profile-header-card card">
        <div className="profile-badge-row">
          <div className="avatar-placeholder">
            {avatarUrl ? (
              <img src={avatarUrl} alt={user?.name} className="avatar-img" />
            ) : (
              <span>{user?.name ? user.name.charAt(0).toUpperCase() : 'U'}</span>
            )}
          </div>
          <div>
            <h2>{user?.name}</h2>
            <p className="profile-email">{user?.email}</p>
            <div className="tags-row">
              <span className="badge badge-role">{user?.platformRole}</span>
              <span className={`badge badge-status-${user?.status?.toLowerCase()}`}>{user?.status}</span>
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
              <div key={m._id} className="membership-item">
                <div>
                  <h4>{m.institutionId?.name || 'Institution'}</h4>
                  <p className="membership-meta">
                    Type: {m.institutionId?.institutionType} | Role: <strong>{m.role}</strong>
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
