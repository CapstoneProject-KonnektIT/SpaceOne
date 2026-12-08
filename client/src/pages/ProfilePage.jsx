import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  User,
  Code2,
  SlidersHorizontal,
  Shield,
  MailCheck,
  Building2,
  CheckCircle2,
  AlertCircle,
  Sun,
  Moon,
  LogOut,
  Eye,
  EyeOff,
  Save,
  Link2,
  Unlink,
  Camera
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { useRole } from '../hooks/useRole';
import { userAPI } from '../services/api';
import { formatDate, formatRoleLabel, resolveDisplayRole } from '../utils/formatters';
import CodingProfilesSection from '../components/profile/CodingProfilesSection';
import AvatarEditorModal from '../components/profile/AvatarEditorModal';
import StatusBadge from '../components/ui/StatusBadge';
import UserAvatar from '../components/ui/UserAvatar';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import LoadingState from '../components/ui/LoadingState';

const TABS = [
  { id: 'info', label: 'Profile Information', icon: User },
  { id: 'coding', label: 'Coding Profiles', icon: Code2 },
  { id: 'preferences', label: 'Account Preferences', icon: SlidersHorizontal },
  { id: 'security', label: 'Security & Sessions', icon: Shield }
];

const extractInstitutionId = (membership) => {
  if (!membership || typeof membership !== 'object') return '';
  const candidate = membership.institutionId ?? membership.institution ?? null;
  if (typeof candidate === 'string') return candidate.trim();
  if (candidate && typeof candidate === 'object') {
    const id = candidate._id || candidate.id || '';
    return typeof id === 'string' ? id.trim() : id ? String(id).trim() : '';
  }
  return '';
};

const ProfilePage = () => {
  const {
    user,
    rbac,
    activeInstitutionId,
    setActiveInstitutionId,
    updateProfile,
    uploadAvatar,
    deleteAvatar,
    changePassword,
    logoutAll,
    refreshSession,
    startOAuthLink,
    unlinkOAuthProvider,
    requestEmailVerification
  } = useAuth();
  const { theme, setTheme } = useTheme();
  const { accountType, canonicalPlatformRole, institutionScopes } = useRole();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const initialTab = TABS.some((t) => t.id === searchParams.get('tab'))
    ? searchParams.get('tab')
    : 'info';
  const [activeTab, setActiveTab] = useState(initialTab);

  // Profile Information State
  const [prevUser, setPrevUser] = useState(user);
  const [name, setName] = useState(user?.name || '');
  const [bio, setBio] = useState(user?.bio || '');
  if (user !== prevUser) {
    setPrevUser(user);
    setName(user?.name || '');
    setBio(user?.bio || '');
  }
  const [avatarEditorOpen, setAvatarEditorOpen] = useState(false);
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileNotice, setProfileNotice] = useState('');
  const [profileError, setProfileError] = useState('');

  // Memberships State
  const [memberships, setMemberships] = useState([]);
  const [loadingMemberships, setLoadingMemberships] = useState(true);
  const [acceptingInstId, setAcceptingInstId] = useState('');
  const [renderNowMs] = useState(() => Date.now());

  // Coding Profile Count (from backend child component)
  const [codingCount, setCodingCount] = useState(null);

  // Security & Sessions State
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrentPw, setShowCurrentPw] = useState(false);
  const [showNewPw, setShowNewPw] = useState(false);
  const [pwSaving, setPwSaving] = useState(false);
  const [pwNotice, setPwNotice] = useState('');
  const [pwError, setPwError] = useState('');

  const [unlinkProvider, setUnlinkProvider] = useState('');
  const [unlinking, setUnlinking] = useState(false);
  const [confirmLogoutAll, setConfirmLogoutAll] = useState(false);
  const [loggingOutAll, setLoggingOutAll] = useState(false);
  const [sendingVerifyOtp, setSendingVerifyOtp] = useState(false);

  const loadMemberships = useCallback(async () => {
    setLoadingMemberships(true);
    try {
      const res = await userAPI.getMyMemberships();
      const rows = res?.data?.memberships || res?.data || [];
      setMemberships(Array.isArray(rows) ? rows : []);
    } catch {
      setMemberships(Array.isArray(institutionScopes) ? institutionScopes : []);
    } finally {
      setLoadingMemberships(false);
    }
  }, [institutionScopes]);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) loadMemberships();
    });
    return () => {
      active = false;
    };
  }, [loadMemberships]);

  const switchTab = (tabId) => {
    setActiveTab(tabId);
    setSearchParams({ tab: tabId }, { replace: true });
  };

  const displayRole = useMemo(
    () =>
      resolveDisplayRole({
        canonicalPlatformRole,
        accountType,
        institutionScopes,
        activeInstitutionId
      }),
    [canonicalPlatformRole, accountType, institutionScopes, activeInstitutionId]
  );

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setProfileError('');
    setProfileNotice('');
    setProfileSaving(true);
    try {
      await updateProfile({
        name: name.trim(),
        bio: bio.trim()
      });
      setProfileNotice('Profile information saved.');
    } catch (err) {
      setProfileError(err.message || 'Unable to update profile.');
    } finally {
      setProfileSaving(false);
    }
  };

  const handleAvatarSave = async (payload) => {
    await uploadAvatar(payload);
    setProfileError('');
    setProfileNotice('Profile picture updated.');
  };

  const handleAvatarRemove = async () => {
    await deleteAvatar();
    setProfileError('');
    setProfileNotice('Profile picture removed.');
  };

  const handleAcceptInvitation = async (institutionId) => {
    const cleanId =
      typeof institutionId === 'string'
        ? institutionId.trim()
        : institutionId && typeof institutionId === 'object'
          ? String(institutionId._id || institutionId.id || '').trim()
          : '';
    if (!cleanId || cleanId === '[object Object]') {
      setProfileError('Invalid institution identifier on this invitation.');
      return;
    }
    setProfileError('');
    setProfileNotice('');
    setAcceptingInstId(cleanId);
    try {
      await userAPI.acceptInvitation(cleanId);
      setProfileNotice('Institution invitation accepted.');
      await Promise.all([loadMemberships(), refreshSession()]);
    } catch (err) {
      setProfileError(err.message || 'Unable to accept invitation.');
    } finally {
      setAcceptingInstId('');
    }
  };

  const handleVerifyEmailShortcut = async () => {
    setProfileError('');
    setSendingVerifyOtp(true);
    try {
      await requestEmailVerification({ email: user?.email });
      navigate('/verify-email', { state: { email: user?.email, otpSent: true } });
    } catch (err) {
      setProfileError(err.message || 'Could not send verification email.');
      setSendingVerifyOtp(false);
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    setPwError('');
    setPwNotice('');
    if (newPassword.length < 8) {
      setPwError('New password must be at least 8 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwError('New password and confirmation do not match.');
      return;
    }
    setPwSaving(true);
    try {
      await changePassword(currentPassword, newPassword);
      setPwNotice('Password changed. Please sign in again.');
      navigate('/login', { replace: true });
    } catch (err) {
      setPwError(err.message || 'Unable to change password.');
    } finally {
      setPwSaving(false);
    }
  };

  const linkedProviders = useMemo(() => {
    const raw = user?.authProviders || [];
    return new Set(raw.map((p) => String(p.provider || '').toLowerCase()));
  }, [user]);

  const handleConfirmUnlink = async () => {
    if (!unlinkProvider) return;
    setUnlinking(true);
    setPwError('');
    try {
      await unlinkOAuthProvider(unlinkProvider);
      setPwNotice(`Unlinked ${unlinkProvider} login provider.`);
      setUnlinkProvider('');
    } catch (err) {
      setPwError(err.message || `Could not unlink ${unlinkProvider}.`);
    } finally {
      setUnlinking(false);
    }
  };

  const handleConfirmLogoutAll = async () => {
    setLoggingOutAll(true);
    try {
      await logoutAll();
      navigate('/login', { replace: true });
    } finally {
      setLoggingOutAll(false);
      setConfirmLogoutAll(false);
    }
  };

  return (
    <div className="so-profile-shell">
      {/* Compact Stitch Profile Header Card */}
      <section className="card so-profile-summary">
        <div className="so-profile-identity">
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.4rem' }}>
            <UserAvatar user={user} size={64} className="profile-avatar-large" />
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setAvatarEditorOpen(true)}
              style={{ fontSize: '0.72rem', padding: '0.25rem 0.55rem' }}
            >
              <Camera size={12} />
              <span>{user?.avatarUrl ? 'Edit Photo' : 'Add Photo'}</span>
            </button>
          </div>
          <div style={{ minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', flexWrap: 'wrap' }}>
              <h1 style={{ margin: 0, fontSize: '1.25rem', fontWeight: 700, color: 'var(--color-text-primary)' }}>
                {user?.name || 'SpaceOne Member'}
              </h1>
              <span className="status-badge status-primary">{displayRole}</span>
              {user?.isEmailVerified ? (
                <span className="status-badge status-success">
                  <CheckCircle2 size={12} />
                  <span>Verified</span>
                </span>
              ) : (
                <span className="status-badge status-warning">Unverified</span>
              )}
            </div>
            <div className="so-profile-email-row">
              <span>{user?.email}</span>
              {user?.createdAt && <span>• Member since {formatDate(user.createdAt)}</span>}
              {codingCount !== null && <span>• {codingCount} coding profiles linked</span>}
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
          {!user?.isEmailVerified && (
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={handleVerifyEmailShortcut}
              disabled={sendingVerifyOtp}
            >
              <MailCheck size={14} />
              <span>{sendingVerifyOtp ? 'Sending code...' : 'Verify Email'}</span>
            </button>
          )}
          <Link to="/passport" className="btn btn-outline btn-sm">
            View Career Passport
          </Link>
        </div>
      </section>

      {/* 4-Tab Strip */}
      <div>
        <div className="so-tabs-strip" role="tablist" aria-label="Account and profile sections">
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                className={`so-tab-btn ${isActive ? 'active' : ''}`}
                onClick={() => switchTab(tab.id)}
              >
                <Icon size={15} />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* TAB 1: Profile Information & Institution Memberships */}
      {activeTab === 'info' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          <section className="card" style={{ padding: '1.5rem' }}>
            <div style={{ marginBottom: '1rem' }}>
              <h2 style={{ margin: 0, fontSize: '1.08rem', fontWeight: 700, color: 'var(--color-text-primary)' }}>
                Personal Details
              </h2>
              <p style={{ margin: '0.15rem 0 0', fontSize: '0.84rem', color: 'var(--color-text-secondary)' }}>
                Update your display name, avatar image URL, and technical biography.
              </p>
            </div>

            {profileError && (
              <div className="alert-banner alert-error" role="alert" style={{ marginBottom: '1rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <AlertCircle size={16} />
                  <span>{profileError}</span>
                </div>
              </div>
            )}

            {profileNotice && (
              <div className="alert-banner alert-success" role="status" style={{ marginBottom: '1rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <CheckCircle2 size={16} />
                  <span>{profileNotice}</span>
                </div>
              </div>
            )}

            <form onSubmit={handleSaveProfile} className="profile-form" style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '1rem' }}>
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label className="form-label" htmlFor="prof-name">
                    Full Name
                  </label>
                  <input
                    id="prof-name"
                    type="text"
                    className="form-input"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    required
                    minLength={2}
                    maxLength={100}
                    disabled={profileSaving}
                  />
                </div>

                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label className="form-label" htmlFor="prof-email">
                    Account Email
                  </label>
                  <input
                    id="prof-email"
                    type="email"
                    className="form-input"
                    value={user?.email || ''}
                    disabled
                    readOnly
                  />
                </div>
              </div>

              <div className="form-group" style={{ marginBottom: 0 }}>
                <label className="form-label">Profile Picture</label>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem', flexWrap: 'wrap' }}>
                  <UserAvatar user={user} size={48} />
                  <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => setAvatarEditorOpen(true)}
                      disabled={profileSaving}
                    >
                      <Camera size={14} />
                      <span>{user?.avatarUrl ? 'Edit / Replace Photo' : 'Upload Photo'}</span>
                    </button>
                    {user?.avatarUrl && (
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={handleAvatarRemove}
                        disabled={profileSaving}
                        style={{ color: 'var(--color-danger, #dc2626)' }}
                      >
                        Remove Photo
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <div className="form-group" style={{ marginBottom: 0 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <label className="form-label" htmlFor="prof-bio">
                    Bio / Technical Focus
                  </label>
                  <span style={{ fontSize: '0.75rem', fontFamily: 'var(--font-mono)', color: 'var(--color-text-muted)' }}>
                    {bio.length} / 500
                  </span>
                </div>
                <textarea
                  id="prof-bio"
                  rows={3}
                  className="form-input"
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  maxLength={500}
                  placeholder="Share your engineering focus, coursework, or research areas..."
                  disabled={profileSaving}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                <button type="submit" className="btn btn-primary" disabled={profileSaving}>
                  <Save size={15} />
                  <span>{profileSaving ? 'Saving...' : 'Save Profile Changes'}</span>
                </button>
              </div>
            </form>
          </section>

          <section className="card" style={{ padding: '1.5rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', marginBottom: '1rem' }}>
              <Building2 size={18} style={{ color: 'var(--color-primary)' }} />
              <div>
                <h2 style={{ margin: 0, fontSize: '1.08rem', fontWeight: 700, color: 'var(--color-text-primary)' }}>
                  Institution Memberships
                </h2>
                <p style={{ margin: '0.15rem 0 0', fontSize: '0.84rem', color: 'var(--color-text-secondary)' }}>
                  Academic institutions you belong to or have been invited to join.
                </p>
              </div>
            </div>

            {loadingMemberships ? (
              <LoadingState message="Loading memberships..." />
            ) : memberships.length === 0 ? (
              <p style={{ margin: 0, fontSize: '0.88rem', color: 'var(--color-text-secondary)' }}>
                No institutional memberships yet. You are using an individual SpaceOne account.
              </p>
            ) : (
              <div>
                {memberships.map((m) => {
                  const instId = extractInstitutionId(m);
                  const instName =
                    m.institutionName ||
                    m.institutionId?.name ||
                    m.institution?.name ||
                    rbac?.institutionScopes?.find((s) => String(s.institutionId) === String(instId))?.institutionName ||
                    'Institution Workspace';
                  const status = String(m.status || 'ACTIVE').toUpperCase();
                  const expiry = m.invitationExpiresAt || m.expiresAt;
                  const isExpired = Boolean(
                    status === 'INVITED' && expiry && new Date(expiry).getTime() < renderNowMs
                  );
                  return (
                    <div key={`${instId || m._id}-${m.role}`} className="so-section-list-row">
                      <div>
                        <div style={{ fontWeight: 600, color: 'var(--color-text-primary)' }}>{instName}</div>
                        <div style={{ fontSize: '0.82rem', color: 'var(--color-text-secondary)', marginTop: '0.15rem' }}>
                          Role: <strong>{formatRoleLabel(m.role)}</strong>
                          {m.departmentId?.name ? ` • ${m.departmentId.name}` : ''}
                          {status === 'INVITED' && expiry && (
                            <span style={{ marginLeft: '0.45rem', color: isExpired ? 'var(--color-error)' : 'var(--color-text-muted)' }}>
                              {isExpired
                                ? '• Invitation Expired'
                                : `• Expires ${new Date(expiry).toLocaleDateString()}`}
                            </span>
                          )}
                        </div>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
                        <StatusBadge status={isExpired ? 'EXPIRED' : status} />
                        {status === 'INVITED' && (
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            onClick={() => handleAcceptInvitation(instId)}
                            disabled={!instId || isExpired || acceptingInstId === String(instId)}
                          >
                            {isExpired
                              ? 'Expired'
                              : acceptingInstId === String(instId)
                              ? 'Accepting...'
                              : 'Accept Invitation'}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB 2: Coding Profiles */}
      {activeTab === 'coding' && <CodingProfilesSection onCountChange={setCodingCount} />}

      {/* TAB 3: Account Preferences */}
      {activeTab === 'preferences' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          <section className="card" style={{ padding: '1.5rem' }}>
            <h2 style={{ margin: 0, fontSize: '1.08rem', fontWeight: 700, color: 'var(--color-text-primary)' }}>
              Interface Theme
            </h2>
            <p style={{ margin: '0.2rem 0 1rem', fontSize: '0.84rem', color: 'var(--color-text-secondary)' }}>
              Switch between SpaceOne Light and Carbon Dark Studio across every module.
            </p>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '0.85rem' }}>
              <button
                type="button"
                className={`card ${theme === 'light' ? 'active' : ''}`}
                onClick={() => setTheme('light')}
                style={{
                  padding: '1rem 1.15rem',
                  textAlign: 'left',
                  cursor: 'pointer',
                  borderColor: theme === 'light' ? 'var(--color-primary)' : 'var(--color-border)',
                  background: theme === 'light' ? 'var(--color-primary-light)' : 'var(--color-card)'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.35rem' }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem', fontWeight: 700 }}>
                    <Sun size={16} />
                    Light Studio
                  </span>
                  {theme === 'light' && <span className="status-badge status-primary">Active</span>}
                </div>
                <p style={{ margin: 0, fontSize: '0.8rem', color: 'var(--color-text-secondary)' }}>
                  Crisp high-key workspace canvas (#F9F9FF) for daytime study.
                </p>
              </button>

              <button
                type="button"
                className={`card ${theme === 'dark' ? 'active' : ''}`}
                onClick={() => setTheme('dark')}
                style={{
                  padding: '1rem 1.15rem',
                  textAlign: 'left',
                  cursor: 'pointer',
                  borderColor: theme === 'dark' ? 'var(--color-primary)' : 'var(--color-border)',
                  background: theme === 'dark' ? 'var(--color-primary-light)' : 'var(--color-card)'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.35rem' }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem', fontWeight: 700 }}>
                    <Moon size={16} />
                    Carbon Dark
                  </span>
                  {theme === 'dark' && <span className="status-badge status-primary">Active</span>}
                </div>
                <p style={{ margin: 0, fontSize: '0.8rem', color: 'var(--color-text-secondary)' }}>
                  Low-glare charcoal surface (#0D1117) engineered for coding &amp; exams.
                </p>
              </button>
            </div>
          </section>

          {Array.isArray(institutionScopes) && institutionScopes.length > 0 && (
            <section className="card" style={{ padding: '1.5rem' }}>
              <h2 style={{ margin: 0, fontSize: '1.08rem', fontWeight: 700, color: 'var(--color-text-primary)' }}>
                Active Institution Scope
              </h2>
              <p style={{ margin: '0.2rem 0 1rem', fontSize: '0.84rem', color: 'var(--color-text-secondary)' }}>
                Select which active institutional workspace applies to authoring and tenant-scoped views.
              </p>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                {institutionScopes.map((scope) => {
                  const selected = String(scope.institutionId) === String(activeInstitutionId);
                  return (
                    <label
                      key={scope.institutionId}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '0.75rem',
                        padding: '0.75rem 1rem',
                        borderRadius: 'var(--radius-md)',
                        border: `1px solid ${selected ? 'var(--color-primary)' : 'var(--color-border)'}`,
                        background: selected ? 'var(--color-primary-light)' : 'var(--color-surface-subtle)',
                        cursor: 'pointer'
                      }}
                    >
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.6rem' }}>
                        <input
                          type="radio"
                          name="active-institution"
                          checked={selected}
                          onChange={() => setActiveInstitutionId(scope.institutionId)}
                        />
                        <span style={{ fontWeight: 600, color: 'var(--color-text-primary)' }}>
                          {scope.institutionName || 'Institution Workspace'}
                        </span>
                      </span>
                      <span className="status-badge status-neutral">{formatRoleLabel(scope.role)}</span>
                    </label>
                  );
                })}
              </div>
            </section>
          )}
        </div>
      )}

      {/* TAB 4: Security & Sessions */}
      {activeTab === 'security' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          {pwError && (
            <div className="alert-banner alert-error" role="alert">
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <AlertCircle size={16} />
                <span>{pwError}</span>
              </div>
            </div>
          )}

          {pwNotice && (
            <div className="alert-banner alert-success" role="status">
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <CheckCircle2 size={16} />
                <span>{pwNotice}</span>
              </div>
            </div>
          )}

          {/* Change Password */}
          <section className="card" style={{ padding: '1.5rem' }}>
            <h2 style={{ margin: 0, fontSize: '1.08rem', fontWeight: 700, color: 'var(--color-text-primary)' }}>
              Change Password
            </h2>
            <p style={{ margin: '0.2rem 0 1rem', fontSize: '0.84rem', color: 'var(--color-text-secondary)' }}>
              Updating your password revokes existing sessions so you sign in cleanly with your new credentials.
            </p>

            <form onSubmit={handleChangePassword} style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem', maxWidth: 460 }}>
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label className="form-label" htmlFor="sec-current-pw">
                  Current Password
                </label>
                <div className="so-input-wrap">
                  <input
                    id="sec-current-pw"
                    type={showCurrentPw ? 'text' : 'password'}
                    className="form-input so-input-with-right"
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    required
                    disabled={pwSaving}
                  />
                  <button
                    type="button"
                    className="so-input-eye-btn"
                    onClick={() => setShowCurrentPw((p) => !p)}
                    aria-label="Toggle current password"
                  >
                    {showCurrentPw ? <EyeOff size={15} /> : <Eye size={15} />}
                  </button>
                </div>
              </div>

              <div className="form-group" style={{ marginBottom: 0 }}>
                <label className="form-label" htmlFor="sec-new-pw">
                  New Password
                </label>
                <div className="so-input-wrap">
                  <input
                    id="sec-new-pw"
                    type={showNewPw ? 'text' : 'password'}
                    className="form-input so-input-with-right"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    minLength={8}
                    required
                    disabled={pwSaving}
                  />
                  <button
                    type="button"
                    className="so-input-eye-btn"
                    onClick={() => setShowNewPw((p) => !p)}
                    aria-label="Toggle new password"
                  >
                    {showNewPw ? <EyeOff size={15} /> : <Eye size={15} />}
                  </button>
                </div>
              </div>

              <div className="form-group" style={{ marginBottom: 0 }}>
                <label className="form-label" htmlFor="sec-confirm-pw">
                  Confirm New Password
                </label>
                <input
                  id="sec-confirm-pw"
                  type="password"
                  className="form-input"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  required
                  disabled={pwSaving}
                />
              </div>

              <div>
                <button type="submit" className="btn btn-primary" disabled={pwSaving}>
                  {pwSaving ? 'Updating...' : 'Update Password'}
                </button>
              </div>
            </form>
          </section>

          {/* OAuth Linked Providers */}
          <section className="card" style={{ padding: '1.5rem' }}>
            <h2 style={{ margin: 0, fontSize: '1.08rem', fontWeight: 700, color: 'var(--color-text-primary)' }}>
              Connected OAuth Providers
            </h2>
            <p style={{ margin: '0.2rem 0 1rem', fontSize: '0.84rem', color: 'var(--color-text-secondary)' }}>
              Link or remove single sign-on providers attached to your SpaceOne account.
            </p>

            {['google', 'github'].map((provider) => {
              const isLinked = linkedProviders.has(provider);
              const label = provider === 'google' ? 'Google' : 'GitHub';
              return (
                <div key={provider} className="so-section-list-row">
                  <div>
                    <div style={{ fontWeight: 600, color: 'var(--color-text-primary)' }}>{label}</div>
                    <div style={{ fontSize: '0.8rem', color: 'var(--color-text-secondary)' }}>
                      {isLinked ? 'Connected for sign-in' : 'Not connected'}
                    </div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    {isLinked ? (
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        style={{ color: 'var(--color-error)' }}
                        onClick={() => setUnlinkProvider(provider)}
                      >
                        <Unlink size={14} />
                        <span>Unlink</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        onClick={() => startOAuthLink(provider)}
                      >
                        <Link2 size={14} />
                        <span>Connect {label}</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </section>

          {/* Session Termination */}
          <section className="card" style={{ padding: '1.5rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '1rem', flexWrap: 'wrap' }}>
              <div>
                <h2 style={{ margin: 0, fontSize: '1.08rem', fontWeight: 700, color: 'var(--color-text-primary)' }}>
                  Active Sessions
                </h2>
                <p style={{ margin: '0.2rem 0 0', fontSize: '0.84rem', color: 'var(--color-text-secondary)' }}>
                  Sign out of all active devices and revoke all existing refresh tokens immediately.
                </p>
              </div>
              <button
                type="button"
                className="btn btn-outline"
                style={{ color: 'var(--color-error)', borderColor: 'var(--color-error-border)' }}
                onClick={() => setConfirmLogoutAll(true)}
              >
                <LogOut size={15} />
                <span>Sign out all devices</span>
              </button>
            </div>
          </section>
        </div>
      )}

      <AvatarEditorModal
        open={avatarEditorOpen}
        hasExistingAvatar={Boolean(user?.avatarUrl)}
        onClose={() => setAvatarEditorOpen(false)}
        onSave={handleAvatarSave}
        onRemove={handleAvatarRemove}
      />

      <ConfirmDialog
        open={Boolean(unlinkProvider)}
        title={`Unlink ${unlinkProvider === 'google' ? 'Google' : 'GitHub'}?`}
        message="Ensure you have another login method or password configured before unlinking this provider."
        confirmLabel="Unlink Provider"
        danger
        loading={unlinking}
        onConfirm={handleConfirmUnlink}
        onCancel={() => !unlinking && setUnlinkProvider('')}
      />

      <ConfirmDialog
        open={confirmLogoutAll}
        title="Sign out from all devices?"
        message="This will revoke your current session and every other active SpaceOne session across all browsers."
        confirmLabel="Sign out all devices"
        danger
        loading={loggingOutAll}
        onConfirm={handleConfirmLogoutAll}
        onCancel={() => !loggingOutAll && setConfirmLogoutAll(false)}
      />
    </div>
  );
};

export default ProfilePage;
