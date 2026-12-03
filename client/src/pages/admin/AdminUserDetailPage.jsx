import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { adminAPI } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { usePermission } from '../../hooks/usePermission';
import { useRole } from '../../hooks/useRole';
import { PERMISSIONS } from '../../constants/rbac';
import {
  formatAuditAction,
  formatRoleLabel,
  formatStatusLabel,
  formatUserAgent
} from '../../utils/formatters';
import {
  AdminConfirmModal,
  AdminSkeleton,
  AdminStatCard,
  AdminToast,
  formatDateTime,
  statusBadgeClass
} from '../../components/admin/AdminUI';

const AdminUserDetailPage = () => {
  const { userId } = useParams();
  const navigate = useNavigate();
  const { user: currentUser } = useAuth();
  const { hasPermission } = usePermission();
  const { isPlatformSuperAdmin } = useRole();

  const [detail, setDetail] = useState(null);
  const [sessions, setSessions] = useState([]);
  const [institutions, setInstitutions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState(null);

  const [editProfile, setEditProfile] = useState({ name: '', bio: '', avatarUrl: '' });
  const [savingProfile, setSavingProfile] = useState(false);

  const [roleTarget, setRoleTarget] = useState('USER');
  const [instForm, setInstForm] = useState({ institutionId: '', role: 'STUDENT' });
  const [activeTab, setActiveTab] = useState('overview');
  const [modalState, setModalState] = useState({ open: false });
  const [modalBusy, setModalBusy] = useState(false);

  const canUpdateUser = hasPermission(PERMISSIONS.USERS_UPDATE);
  const canManageRoles = hasPermission(PERMISSIONS.USERS_MANAGE_ROLES);
  const canSuspend = hasPermission(PERMISSIONS.USERS_SUSPEND);
  const canRevokeSessions = hasPermission(PERMISSIONS.USERS_REVOKE_SESSIONS);

  const loadUser = useCallback(async () => {
    setLoading(true);
    try {
      const [userRes, sessRes, instRes] = await Promise.all([
        adminAPI.getUserDetail(userId),
        adminAPI.listUserSessions(userId).catch(() => ({ data: { sessions: [] } })),
        adminAPI.listInstitutions({ limit: 100 }).catch(() => ({ data: { institutions: [] } }))
      ]);
      const data = userRes.data;
      setDetail(data);
      setEditProfile({
        name: data.user.name || '',
        bio: data.user.bio || '',
        avatarUrl: data.user.avatarUrl || ''
      });
      setRoleTarget(data.user.platformRole || 'USER');
      setSessions(sessRes.data?.sessions || []);
      setInstitutions(instRes.data?.institutions || []);
    } catch (err) {
      setToast({ type: 'error', text: err.message || 'Failed to load user details' });
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    loadUser();
  }, [loadUser]);

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      await adminAPI.updateUserProfile(userId, editProfile);
      setToast({ type: 'success', text: 'User profile updated and recorded in audit log.' });
      await loadUser();
    } catch (err) {
      setToast({ type: 'error', text: err.message || 'Failed to update profile' });
    } finally {
      setSavingProfile(false);
    }
  };

  const handleAddInstitution = async (e) => {
    e.preventDefault();
    if (!instForm.institutionId) return;
    try {
      await adminAPI.assignUserInstitutionRole(userId, {
        institutionId: instForm.institutionId,
        role: instForm.role,
        status: 'ACTIVE'
      });
      setToast({ type: 'success', text: 'Institution membership assigned successfully.' });
      setInstForm({ institutionId: '', role: 'STUDENT' });
      await loadUser();
    } catch (err) {
      setToast({ type: 'error', text: err.message || 'Failed to assign institution membership' });
    }
  };

  const runConfirmedAction = async (reason) => {
    if (!modalState.onExecute) return;
    setModalBusy(true);
    try {
      await modalState.onExecute(reason);
      setModalState({ open: false });
      await loadUser();
    } catch (err) {
      setToast({ type: 'error', text: err.message || 'Action failed' });
    } finally {
      setModalBusy(false);
    }
  };

  if (loading && !detail) return <AdminSkeleton rows={8} />;
  if (!detail) {
    return (
      <div className="adm-card">
        <AdminToast toast={toast} onDismiss={() => setToast(null)} />
        <Link to="/admin/users" className="adm-btn">← Back to Users</Link>
      </div>
    );
  }

  const target = detail.user;
  const isSelf = String(currentUser?._id || currentUser?.id) === String(target._id || target.id);
  const isProtectedAdmin =
    target.platformRole === 'PLATFORM_SUPER_ADMIN' || target.platformRole === 'PLATFORM_ADMIN';
  const canModifyTarget = !isSelf && (!isProtectedAdmin || isPlatformSuperAdmin);

  return (
    <div>
      <div className="adm-page-header">
        <div>
          <Link to="/admin/users" style={{ fontSize: '0.8rem', color: 'var(--adm-text-muted)' }}>
            ← Back to Users
          </Link>
          <h1 className="adm-page-title" style={{ marginTop: '0.25rem' }}>{target.name}</h1>
          <p className="adm-page-sub">{target.email}</p>
        </div>
        <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap', alignItems: 'center' }}>
          <span className="adm-badge adm-badge-accent">{formatRoleLabel(target.canonicalPlatformRole || target.platformRole)}</span>
          <span className={`adm-badge ${statusBadgeClass(target.status)}`}>{formatStatusLabel(target.status)}</span>
          <span className={`adm-badge ${target.isEmailVerified ? 'adm-badge-success' : 'adm-badge-warn'}`}>
            {target.isEmailVerified ? 'Email Verified' : 'Unverified'}
          </span>
        </div>
      </div>

      <AdminToast toast={toast} onDismiss={() => setToast(null)} />

      <div className="adm-stat-grid">
        <AdminStatCard label="Active Sessions" value={detail.activeSessionCount} subtitle="Signed-in devices" />
        <AdminStatCard label="Memberships" value={detail.memberships?.length || 0} subtitle="Institution scopes" />
        <AdminStatCard label="Enrollments" value={detail.learningActivity?.enrollments || 0} subtitle={`${detail.learningActivity?.examAttempts || 0} exam attempts`} />
        <AdminStatCard label="Coding Arena" value={detail.codingActivity?.solvedProblems || 0} subtitle={`${detail.codingActivity?.totalSubmissions || 0} submissions (${detail.codingActivity?.acceptedSubmissions || 0} accepted)`} />
      </div>

      <div className="adm-tabs" role="tablist" aria-label="User governance sections">
        {[
          { id: 'overview', label: 'Overview & Profile' },
          { id: 'memberships', label: `Memberships & Roles (${detail.memberships?.length || 0})` },
          { id: 'sessions', label: `Sessions (${sessions.length})` },
          { id: 'audit', label: `Audit Events (${detail.recentAuditEvents?.length || 0})` }
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={activeTab === tab.id}
            className={`adm-tab ${activeTab === tab.id ? 'active' : ''}`}
            onClick={() => setActiveTab(tab.id)}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {activeTab === 'overview' && (
      <div className="adm-grid-2">
        {/* Profile Edit */}
        <div className="adm-card">
          <h3 className="adm-card-title">Profile &amp; Account Details</h3>
          <div style={{ fontSize: '0.8rem', color: 'var(--adm-text-muted)', marginBottom: '0.75rem' }}>
            Registered: {formatDateTime(target.createdAt)} • Last Login: {formatDateTime(target.lastLoginAt)}
          </div>
          <form onSubmit={handleSaveProfile} style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
            <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>
              Full Name
              <input
                className="adm-input"
                style={{ width: '100%', marginTop: '0.25rem' }}
                value={editProfile.name}
                disabled={!canUpdateUser || (isProtectedAdmin && !isPlatformSuperAdmin)}
                onChange={(e) => setEditProfile((p) => ({ ...p, name: e.target.value }))}
              />
            </label>
            <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>
              Bio
              <textarea
                className="adm-textarea"
                rows={2}
                style={{ width: '100%', marginTop: '0.25rem' }}
                value={editProfile.bio}
                disabled={!canUpdateUser || (isProtectedAdmin && !isPlatformSuperAdmin)}
                onChange={(e) => setEditProfile((p) => ({ ...p, bio: e.target.value }))}
              />
            </label>
            <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>
              Avatar URL
              <input
                className="adm-input"
                style={{ width: '100%', marginTop: '0.25rem' }}
                value={editProfile.avatarUrl}
                disabled={!canUpdateUser || (isProtectedAdmin && !isPlatformSuperAdmin)}
                onChange={(e) => setEditProfile((p) => ({ ...p, avatarUrl: e.target.value }))}
              />
            </label>
            {canUpdateUser && (!isProtectedAdmin || isPlatformSuperAdmin) && (
              <div>
                <button type="submit" className="adm-btn adm-btn-primary" disabled={savingProfile}>
                  {savingProfile ? 'Saving...' : 'Save Profile Changes'}
                </button>
              </div>
            )}
          </form>
        </div>

        {/* Governance Actions */}
        <div className="adm-card">
          <h3 className="adm-card-title">Role &amp; Account Controls</h3>
          {canManageRoles && (
            <div style={{ marginBottom: '1rem', paddingBottom: '0.85rem', borderBottom: '1px solid var(--adm-border)' }}>
              <div style={{ fontSize: '0.78rem', fontWeight: 600, marginBottom: '0.35rem' }}>
                Assign Platform Role
              </div>
              <div className="adm-toolbar" style={{ marginBottom: 0 }}>
                <select
                  className="adm-select"
                  value={roleTarget}
                  disabled={!canModifyTarget}
                  onChange={(e) => setRoleTarget(e.target.value)}
                >
                  <option value="USER">Learner</option>
                  <option value="PLATFORM_SUPPORT">Support</option>
                  {isPlatformSuperAdmin && <option value="PLATFORM_ADMIN">Platform Admin</option>}
                  {isPlatformSuperAdmin && <option value="PLATFORM_SUPER_ADMIN">Super Admin</option>}
                </select>
                <button
                  type="button"
                  className="adm-btn adm-btn-primary"
                  disabled={!canModifyTarget || roleTarget === target.platformRole}
                  onClick={() =>
                    setModalState({
                      open: true,
                      title: 'Confirm Platform Role Change',
                      message: `Change ${target.email} from ${formatRoleLabel(target.platformRole)} to ${formatRoleLabel(roleTarget)}? Active sessions will be immediately signed out.`,
                      confirmLabel: 'Apply Role Change',
                      requireReason: true,
                      onExecute: async (reason) => {
                        await adminAPI.assignPlatformRole(userId, {
                          platformRole: roleTarget,
                          confirm: true,
                          reason
                        });
                        setToast({ type: 'success', text: `Platform role updated to ${formatRoleLabel(roleTarget)}.` });
                      }
                    })
                  }
                >
                  Update Role
                </button>
              </div>
            </div>
          )}

          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            {canSuspend && target.status === 'ACTIVE' && (
              <button
                type="button"
                className="adm-btn adm-btn-danger"
                disabled={!canModifyTarget}
                onClick={() =>
                  setModalState({
                    open: true,
                    title: 'Suspend User Account',
                    message: `Suspend ${target.email}? The user will be blocked immediately and all active sessions will be revoked.`,
                    confirmLabel: 'Suspend Account',
                    danger: true,
                    requireReason: true,
                    onExecute: async (reason) => {
                      await adminAPI.suspendUser(userId, { reason, confirm: true });
                      setToast({ type: 'success', text: 'Account suspended and sessions invalidated.' });
                    }
                  })
                }
              >
                Suspend Account
              </button>
            )}
            {canSuspend && target.status !== 'ACTIVE' && (
              <button
                type="button"
                className="adm-btn adm-btn-primary"
                disabled={!canModifyTarget}
                onClick={() =>
                  setModalState({
                    open: true,
                    title: 'Reactivate User Account',
                    message: `Restore ${target.email} to ACTIVE status?`,
                    confirmLabel: 'Reactivate Account',
                    requireReason: false,
                    onExecute: async (reason) => {
                      await adminAPI.activateUser(userId, reason);
                      setToast({ type: 'success', text: 'Account reactivated.' });
                    }
                  })
                }
              >
                Reactivate Account
              </button>
            )}
            {canRevokeSessions && (
              <button
                type="button"
                className="adm-btn"
                disabled={isProtectedAdmin && !isPlatformSuperAdmin}
                onClick={() =>
                  setModalState({
                    open: true,
                    title: 'Revoke All Active Sessions',
                    message: `Revoke all refresh sessions and increment tokenVersion for ${target.email}?`,
                    confirmLabel: 'Revoke All Sessions',
                    danger: true,
                    requireReason: true,
                    onExecute: async (reason) => {
                      const r = await adminAPI.revokeAllUserSessions(userId, reason);
                      setToast({
                        type: 'success',
                        text: `Revoked ${r.data?.revokedCount ?? 0} active session(s).`
                      });
                    }
                  })
                }
              >
                Revoke All Sessions
              </button>
            )}
            {isPlatformSuperAdmin && !isSelf && (
              <button
                type="button"
                className="adm-btn adm-btn-danger"
                onClick={() =>
                  setModalState({
                    open: true,
                    title: 'Delete User Account',
                    message: `Delete ${target.email}? Active sessions will be revoked and historical records will be preserved safely.`,
                    confirmLabel: 'Delete Account',
                    danger: true,
                    requireReason: true,
                    onExecute: async (reason) => {
                      const res = await adminAPI.deleteUser(userId, { reason, confirm: true });
                      if (res.data?.deletionMode === 'hard') {
                        navigate('/admin/users', { replace: true });
                        return;
                      }
                      setToast({ type: 'success', text: res.message || 'Account deleted.' });
                    }
                  })
                }
              >
                Delete User
              </button>
            )}
          </div>
          {isSelf && (
            <p style={{ fontSize: '0.78rem', color: 'var(--adm-text-muted)', marginTop: '0.65rem' }}>
              Self-modification of platform roles or account suspension is disabled by security policy.
            </p>
          )}
        </div>
      </div>
      )}

      {/* Institution Memberships */}
      {activeTab === 'memberships' && (
      <div className="adm-card">
        <h3 className="adm-card-title">Institution Memberships</h3>
        {canManageRoles && (
          <form onSubmit={handleAddInstitution} className="adm-toolbar">
            <select
              className="adm-select"
              value={instForm.institutionId}
              onChange={(e) => setInstForm((f) => ({ ...f, institutionId: e.target.value }))}
            >
              <option value="">Select institution to assign...</option>
              {institutions.map((i) => (
                <option key={i._id} value={i._id}>{i.name}</option>
              ))}
            </select>
            <select
              className="adm-select"
              value={instForm.role}
              onChange={(e) => setInstForm((f) => ({ ...f, role: e.target.value }))}
            >
              <option value="STUDENT">Student</option>
              <option value="INSTITUTION_MODERATOR">Moderator</option>
              <option value="INSTITUTION_TEACHER">Teacher</option>
              <option value="INSTITUTION_ADMIN">Institution Admin</option>
            </select>
            <button type="submit" className="adm-btn adm-btn-primary" disabled={!instForm.institutionId}>
              Assign Membership
            </button>
          </form>
        )}

        {(detail.memberships || []).length === 0 ? (
          <div className="adm-empty">No institution memberships for this user.</div>
        ) : (
          <div className="adm-table-wrap">
            <table className="adm-table">
              <thead>
                <tr>
                  <th>Institution</th>
                  <th>Role</th>
                  <th>Status</th>
                  <th>Joined</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {detail.memberships.map((m) => (
                  <tr key={m.id}>
                    <td>
                      {m.institution ? (
                        <Link to={`/admin/institutions/${m.institution.id}`}>{m.institution.name}</Link>
                      ) : '—'}
                    </td>
                    <td><span className="adm-badge adm-badge-accent">{formatRoleLabel(m.role)}</span></td>
                    <td><span className={`adm-badge ${statusBadgeClass(m.status)}`}>{formatStatusLabel(m.status)}</span></td>
                    <td>{formatDateTime(m.joinedAt)}</td>
                    <td>
                      {canManageRoles && m.institution && m.status !== 'REMOVED' && (
                        <button
                          type="button"
                          className="adm-btn adm-btn-sm adm-btn-danger"
                          onClick={() =>
                            setModalState({
                              open: true,
                              title: 'Remove Institution Membership',
                              message: `Remove ${target.email} from ${m.institution.name}?`,
                              confirmLabel: 'Remove',
                              danger: true,
                              requireReason: true,
                              onExecute: async (reason) => {
                                await adminAPI.removeUserInstitutionRole(userId, {
                                  institutionId: m.institution.id,
                                  reason
                                });
                                setToast({ type: 'success', text: 'Institution membership removed.' });
                              }
                            })
                          }
                        >
                          Remove
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      )}

      {/* Active & Historical Sessions */}
      {activeTab === 'sessions' && (
      <div className="adm-card">
        <h3 className="adm-card-title">Sessions ({sessions.length})</h3>
        {sessions.length === 0 ? (
          <div className="adm-empty">No session records found for this user.</div>
        ) : (
          <div className="adm-table-wrap">
            <table className="adm-table">
              <thead>
                <tr>
                  <th>Status</th>
                  <th>Device &amp; IP</th>
                  <th>Created</th>
                  <th>Expires</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {sessions.map((s) => (
                  <tr key={s._id}>
                    <td>
                      <span className={`adm-badge ${s.isRevoked ? 'adm-badge-danger' : 'adm-badge-success'}`}>
                        {s.isRevoked ? `Revoked${s.revokedReason ? ` (${formatStatusLabel(s.revokedReason)})` : ''}` : 'Active'}
                      </span>
                    </td>
                    <td style={{ maxWidth: '280px', fontSize: '0.78rem' }}>
                      <div style={{ fontWeight: 500 }}>{formatUserAgent(s.userAgent)}</div>
                      <div style={{ color: 'var(--adm-text-muted)' }}>
                        {s.ipAddress || '—'}
                      </div>
                    </td>
                    <td>{formatDateTime(s.createdAt)}</td>
                    <td>{formatDateTime(s.expiresAt)}</td>
                    <td>
                      {!s.isRevoked && canRevokeSessions && (
                        <button
                          type="button"
                          className="adm-btn adm-btn-sm adm-btn-danger"
                          onClick={() =>
                            setModalState({
                              open: true,
                              title: 'Revoke Session',
                              message: `Sign out ${target.email} from ${formatUserAgent(s.userAgent)}?`,
                              confirmLabel: 'Revoke Session',
                              danger: true,
                              requireReason: false,
                              onExecute: async (reason) => {
                                await adminAPI.revokeUserSession(userId, s._id, reason || 'Revoked via User Detail');
                                setToast({ type: 'success', text: 'Session revoked.' });
                              }
                            })
                          }
                        >
                          Revoke
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      )}

      {/* Recent Audit Events */}
      {activeTab === 'audit' && (
      <div className="adm-card">
        <h3 className="adm-card-title">Recent Security &amp; Audit Events</h3>
        {(detail.recentAuditEvents || []).length === 0 ? (
          <div className="adm-empty">No audit events linked to this user yet.</div>
        ) : (
          <div className="adm-table-wrap">
            <table className="adm-table">
              <thead>
                <tr>
                  <th>Action</th>
                  <th>Actor</th>
                  <th>Status</th>
                  <th>IP</th>
                  <th>Time</th>
                </tr>
              </thead>
              <tbody>
                {detail.recentAuditEvents.map((log) => (
                  <tr key={log._id}>
                    <td>{formatAuditAction(log.action)}</td>
                    <td>{log.actorId?.email || 'System'}</td>
                    <td><span className={`adm-badge ${statusBadgeClass(log.status)}`}>{formatStatusLabel(log.status)}</span></td>
                    <td>{log.ipAddress || '—'}</td>
                    <td>{formatDateTime(log.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      )}

      <AdminConfirmModal
        open={modalState.open}
        title={modalState.title}
        message={modalState.message}
        confirmLabel={modalState.confirmLabel}
        danger={modalState.danger}
        requireReason={modalState.requireReason}
        loading={modalBusy}
        onConfirm={runConfirmedAction}
        onCancel={() => setModalState({ open: false })}
      />
    </div>
  );
};

export default AdminUserDetailPage;
