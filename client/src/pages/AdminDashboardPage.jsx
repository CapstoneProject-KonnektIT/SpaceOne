import { useEffect, useState } from 'react';
import { adminAPI } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { usePermission } from '../hooks/usePermission';
import { useRole } from '../hooks/useRole';
import { PERMISSIONS } from '../constants/rbac';

const PLATFORM_ROLE_CHOICES = [
  'USER',
  'INDIVIDUAL_USER',
  'PLATFORM_SUPPORT',
  'PLATFORM_ADMIN',
  'PLATFORM_SUPER_ADMIN'
];

const INSTITUTION_ROLE_CHOICES = [
  'STUDENT',
  'INSTITUTION_MODERATOR',
  'INSTITUTION_TEACHER',
  'INSTITUTION_ADMIN'
];

const AdminDashboardPage = () => {
  const { user, activeInstitutionId } = useAuth();
  const { hasPermission } = usePermission();
  const {
    isPlatformSuperAdmin,
    isPlatformPrivileged,
    institutionScopes,
    canonicalPlatformRole,
    accountType
  } = useRole();

  const canReadUsers = hasPermission(PERMISSIONS.USERS_READ);
  const canManageRoles = hasPermission(PERMISSIONS.USERS_MANAGE_ROLES);
  const canUpdateUsers = hasPermission(PERMISSIONS.USERS_UPDATE);
  const canViewAuditLogs = hasPermission(PERMISSIONS.PLATFORM_VIEW_AUDIT_LOGS);

  const adminInstitutions = institutionScopes.filter((s) => s.role === 'INSTITUTION_ADMIN');
  const [selectedInstId, setSelectedInstId] = useState(
    activeInstitutionId || adminInstitutions[0]?.institutionId || ''
  );

  const [activeTab, setActiveTab] = useState(
    canReadUsers ? 'users' : adminInstitutions.length > 0 ? 'members' : 'matrix'
  );

  const [feedback, setFeedback] = useState({ text: '', type: '' });

  // Users tab state
  const [userSearch, setUserSearch] = useState('');
  const [users, setUsers] = useState([]);
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [roleDrafts, setRoleDrafts] = useState({});
  const [roleConfirmations, setRoleConfirmations] = useState({});

  // Members tab state
  const [members, setMembers] = useState([]);
  const [loadingMembers, setLoadingMembers] = useState(false);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState('STUDENT');
  const [memberRoleDrafts, setMemberRoleDrafts] = useState({});
  const [memberConfirmations, setMemberConfirmations] = useState({});

  // Audit logs tab state
  const [auditLogs, setAuditLogs] = useState([]);
  const [loadingLogs, setLoadingLogs] = useState(false);
  const [auditFilterAction, setAuditFilterAction] = useState('');
  const [auditFilterStatus, setAuditFilterStatus] = useState('');

  // Permission matrix tab state
  const [matrixData, setMatrixData] = useState(null);

  const loadUsers = async (queryText = userSearch) => {
    if (!canReadUsers) return;
    setLoadingUsers(true);
    try {
      const res = await adminAPI.listUsers(queryText ? { q: queryText } : {});
      setUsers(res.data?.users || []);
    } catch (err) {
      setFeedback({ text: err.message || 'Failed to load users', type: 'error' });
    } finally {
      setLoadingUsers(false);
    }
  };

  const loadMembers = async (instId = selectedInstId) => {
    if (!instId) return;
    setLoadingMembers(true);
    try {
      const res = await adminAPI.listInstitutionMembers(instId);
      setMembers(res.data?.members || []);
    } catch (err) {
      setFeedback({ text: err.message || 'Failed to load institution members', type: 'error' });
    } finally {
      setLoadingMembers(false);
    }
  };

  const loadAuditLogs = async (action = auditFilterAction, status = auditFilterStatus) => {
    if (!canViewAuditLogs) return;
    setLoadingLogs(true);
    try {
      const params = {};
      if (action) params.action = action;
      if (status) params.status = status;
      const res = await adminAPI.getAuditLogs(params);
      setAuditLogs(res.data?.logs || []);
    } catch (err) {
      setFeedback({ text: err.message || 'Failed to load audit logs', type: 'error' });
    } finally {
      setLoadingLogs(false);
    }
  };

  useEffect(() => {
    let mounted = true;
    const init = async () => {
      try {
        const matrixRes = await adminAPI.getPermissionMatrix();
        if (mounted && matrixRes.success) {
          setMatrixData(matrixRes.data);
        }
      } catch {
        // Handled per-tab
      }

      if (canReadUsers) {
        try {
          const usersRes = await adminAPI.listUsers({});
          if (mounted) setUsers(usersRes.data?.users || []);
        } catch {
          // Handled per-tab
        }
      }

      if (canViewAuditLogs) {
        try {
          const logsRes = await adminAPI.getAuditLogs({});
          if (mounted) setAuditLogs(logsRes.data?.logs || []);
        } catch {
          // Handled per-tab
        }
      }

      if (selectedInstId) {
        try {
          const memRes = await adminAPI.listInstitutionMembers(selectedInstId);
          if (mounted) setMembers(memRes.data?.members || []);
        } catch {
          // Handled per-tab
        }
      }
    };

    init();
    return () => {
      mounted = false;
    };
  }, [canReadUsers, canViewAuditLogs, selectedInstId]);

  const handleRoleUpdate = async (targetUser) => {
    const uid = targetUser._id || targetUser.id;
    const nextRole = roleDrafts[uid] || targetUser.platformRole;
    if (!roleConfirmations[uid]) {
      setFeedback({ text: 'Check the confirmation box before applying a platform role change.', type: 'error' });
      return;
    }

    setFeedback({ text: '', type: '' });
    try {
      await adminAPI.updateUserRole(uid, nextRole, true);
      setFeedback({ text: `Updated platform role for ${targetUser.email} to ${nextRole}.`, type: 'success' });
      setRoleConfirmations((prev) => ({ ...prev, [uid]: false }));
      await loadUsers();
      if (canViewAuditLogs) await loadAuditLogs();
    } catch (err) {
      setFeedback({ text: err.message || 'Failed to update user role', type: 'error' });
    }
  };

  const handleStatusToggle = async (targetUser, newStatus) => {
    const uid = targetUser._id || targetUser.id;
    setFeedback({ text: '', type: '' });
    try {
      await adminAPI.updateUserStatus(uid, newStatus);
      setFeedback({ text: `Set account status for ${targetUser.email} to ${newStatus}.`, type: 'success' });
      await loadUsers();
      if (canViewAuditLogs) await loadAuditLogs();
    } catch (err) {
      setFeedback({ text: err.message || 'Failed to update account status', type: 'error' });
    }
  };

  const handleInviteMember = async (e) => {
    e.preventDefault();
    if (!selectedInstId) return;
    setFeedback({ text: '', type: '' });
    try {
      await adminAPI.inviteInstitutionMember(selectedInstId, {
        email: inviteEmail.trim(),
        role: inviteRole
      });
      setFeedback({ text: `Invited ${inviteEmail.trim()} as ${inviteRole}.`, type: 'success' });
      setInviteEmail('');
      await loadMembers(selectedInstId);
    } catch (err) {
      setFeedback({ text: err.message || 'Failed to invite member', type: 'error' });
    }
  };

  const handleMemberRoleUpdate = async (membership) => {
    const mid = membership._id;
    const nextRole = memberRoleDrafts[mid] || membership.role;
    if (!memberConfirmations[mid]) {
      setFeedback({ text: 'Check the confirmation box before modifying membership role.', type: 'error' });
      return;
    }

    setFeedback({ text: '', type: '' });
    try {
      await adminAPI.updateInstitutionMemberRole(selectedInstId, mid, nextRole, true);
      setFeedback({ text: `Updated membership role to ${nextRole}.`, type: 'success' });
      setMemberConfirmations((prev) => ({ ...prev, [mid]: false }));
      await loadMembers(selectedInstId);
    } catch (err) {
      setFeedback({ text: err.message || 'Failed to update member role', type: 'error' });
    }
  };

  const handleMemberStatusChange = async (membership, nextStatus) => {
    setFeedback({ text: '', type: '' });
    try {
      await adminAPI.updateInstitutionMemberStatus(selectedInstId, membership._id, nextStatus);
      setFeedback({ text: `Updated membership status to ${nextStatus}.`, type: 'success' });
      await loadMembers(selectedInstId);
    } catch (err) {
      setFeedback({ text: err.message || 'Failed to update member status', type: 'error' });
    }
  };

  return (
    <div className="page-container">
      <div className="card" style={{ marginBottom: '1.5rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
          <div>
            <h1 style={{ margin: 0 }}>RBAC &amp; Security Administration</h1>
            <p style={{ margin: '0.35rem 0 0', color: 'var(--text-muted)' }}>
              Central role management, institution governance, and security audit trail
            </p>
          </div>
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <span className="badge badge-role">{canonicalPlatformRole || accountType}</span>
            {isPlatformPrivileged && <span className="badge">Platform Scope</span>}
          </div>
        </div>

        <div style={{ display: 'flex', gap: '0.5rem', marginTop: '1.25rem', flexWrap: 'wrap' }}>
          {canReadUsers && (
            <button
              type="button"
              className={`btn ${activeTab === 'users' ? 'btn-primary' : 'btn-outline'}`}
              onClick={() => setActiveTab('users')}
            >
              Users &amp; Roles
            </button>
          )}
          {(adminInstitutions.length > 0 || isPlatformPrivileged) && (
            <button
              type="button"
              className={`btn ${activeTab === 'members' ? 'btn-primary' : 'btn-outline'}`}
              onClick={() => setActiveTab('members')}
            >
              Institution Members
            </button>
          )}
          {canViewAuditLogs && (
            <button
              type="button"
              className={`btn ${activeTab === 'audit' ? 'btn-primary' : 'btn-outline'}`}
              onClick={() => setActiveTab('audit')}
            >
              Audit Logs
            </button>
          )}
          <button
            type="button"
            className={`btn ${activeTab === 'matrix' ? 'btn-primary' : 'btn-outline'}`}
            onClick={() => setActiveTab('matrix')}
          >
            Permission Matrix
          </button>
        </div>
      </div>

      {feedback.text && (
        <div className={`alert alert-${feedback.type === 'error' ? 'error' : 'success'}`} style={{ marginBottom: '1rem' }}>
          {feedback.text}
        </div>
      )}

      {activeTab === 'users' && canReadUsers && (
        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '1rem', flexWrap: 'wrap', marginBottom: '1rem' }}>
            <h2 style={{ margin: 0 }}>Platform Users</h2>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                loadUsers(userSearch);
              }}
              style={{ display: 'flex', gap: '0.5rem' }}
            >
              <input
                type="search"
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                placeholder="Search name or email..."
                className="input-field"
              />
              <button type="submit" className="btn btn-outline">Search</button>
            </form>
          </div>

          {loadingUsers ? (
            <p>Loading users...</p>
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                <thead>
                  <tr style={{ textAlign: 'left', borderBottom: '1px solid var(--border-color)' }}>
                    <th style={{ padding: '0.6rem' }}>User</th>
                    <th style={{ padding: '0.6rem' }}>Role</th>
                    <th style={{ padding: '0.6rem' }}>Status</th>
                    <th style={{ padding: '0.6rem' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {users.map((u) => {
                    const uid = u._id || u.id;
                    const isSelf = String(uid) === String(user?._id || user?.id);
                    return (
                      <tr key={uid} style={{ borderBottom: '1px solid var(--border-color)' }}>
                        <td style={{ padding: '0.65rem' }}>
                          <strong>{u.name}</strong>
                          <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                            {u.email} {u.isEmailVerified ? '• Verified' : '• Unverified'}
                          </div>
                        </td>
                        <td style={{ padding: '0.65rem' }}>
                          <span className="badge">{u.platformRole}</span>
                        </td>
                        <td style={{ padding: '0.65rem' }}>
                          <span className={`badge badge-status-${u.status?.toLowerCase()}`}>{u.status}</span>
                        </td>
                        <td style={{ padding: '0.65rem' }}>
                          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
                            {canManageRoles && !isSelf && (
                              <>
                                <select
                                  value={roleDrafts[uid] || u.platformRole}
                                  onChange={(e) => setRoleDrafts((prev) => ({ ...prev, [uid]: e.target.value }))}
                                  className="input-field"
                                  style={{ width: 'auto', padding: '0.3rem 0.5rem' }}
                                >
                                  {PLATFORM_ROLE_CHOICES.filter(
                                    (r) =>
                                      isPlatformSuperAdmin ||
                                      !['PLATFORM_ADMIN', 'PLATFORM_SUPER_ADMIN'].includes(r)
                                  ).map((r) => (
                                    <option key={r} value={r}>{r}</option>
                                  ))}
                                </select>
                                <label style={{ fontSize: '0.8rem', display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
                                  <input
                                    type="checkbox"
                                    checked={Boolean(roleConfirmations[uid])}
                                    onChange={(e) =>
                                      setRoleConfirmations((prev) => ({ ...prev, [uid]: e.target.checked }))
                                    }
                                  />
                                  Confirm
                                </label>
                                <button
                                  type="button"
                                  className="btn btn-outline"
                                  onClick={() => handleRoleUpdate(u)}
                                >
                                  Save Role
                                </button>
                              </>
                            )}
                            {canUpdateUsers && !isSelf && (
                              <button
                                type="button"
                                className="btn btn-outline"
                                onClick={() =>
                                  handleStatusToggle(u, u.status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE')
                                }
                              >
                                {u.status === 'ACTIVE' ? 'Suspend' : 'Reactivate'}
                              </button>
                            )}
                            {isSelf && <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Current User</span>}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {activeTab === 'members' && (
        <div className="card">
          <h2 style={{ marginTop: 0 }}>Institution Membership Management</h2>
          {institutionScopes.length > 0 && (
            <div className="form-group" style={{ maxWidth: 360, marginBottom: '1rem' }}>
              <label htmlFor="admin-inst-select">Select Institution Scope</label>
              <select
                id="admin-inst-select"
                className="input-field"
                value={selectedInstId}
                onChange={(e) => {
                  setSelectedInstId(e.target.value);
                  loadMembers(e.target.value);
                }}
              >
                {institutionScopes.map((s) => (
                  <option key={s.institutionId} value={s.institutionId}>
                    {s.institutionId} ({s.role})
                  </option>
                ))}
              </select>
            </div>
          )}

          {selectedInstId ? (
            <>
              <form onSubmit={handleInviteMember} style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginBottom: '1.25rem' }}>
                <input
                  type="email"
                  required
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                  placeholder="Invite user by email..."
                  className="input-field"
                  style={{ maxWidth: 260 }}
                />
                <select
                  value={inviteRole}
                  onChange={(e) => setInviteRole(e.target.value)}
                  className="input-field"
                  style={{ width: 'auto' }}
                >
                  {INSTITUTION_ROLE_CHOICES.map((r) => (
                    <option key={r} value={r}>{r}</option>
                  ))}
                </select>
                <button type="submit" className="btn btn-primary">Invite Member</button>
              </form>

              {loadingMembers ? (
                <p>Loading members...</p>
              ) : (
                <div style={{ overflowX: 'auto' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                    <thead>
                      <tr style={{ textAlign: 'left', borderBottom: '1px solid var(--border-color)' }}>
                        <th style={{ padding: '0.6rem' }}>Member</th>
                        <th style={{ padding: '0.6rem' }}>Role</th>
                        <th style={{ padding: '0.6rem' }}>Status</th>
                        <th style={{ padding: '0.6rem' }}>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {members.map((m) => (
                        <tr key={m._id} style={{ borderBottom: '1px solid var(--border-color)' }}>
                          <td style={{ padding: '0.6rem' }}>
                            <strong>{m.userId?.name || 'User'}</strong>
                            <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                              {m.userId?.email}
                            </div>
                          </td>
                          <td style={{ padding: '0.6rem' }}><span className="badge">{m.role}</span></td>
                          <td style={{ padding: '0.6rem' }}><span className="badge">{m.status}</span></td>
                          <td style={{ padding: '0.6rem' }}>
                            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
                              <select
                                value={memberRoleDrafts[m._id] || m.role}
                                onChange={(e) =>
                                  setMemberRoleDrafts((prev) => ({ ...prev, [m._id]: e.target.value }))
                                }
                                className="input-field"
                                style={{ width: 'auto', padding: '0.3rem 0.5rem' }}
                              >
                                {INSTITUTION_ROLE_CHOICES.map((r) => (
                                  <option key={r} value={r}>{r}</option>
                                ))}
                              </select>
                              <label style={{ fontSize: '0.8rem', display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
                                <input
                                  type="checkbox"
                                  checked={Boolean(memberConfirmations[m._id])}
                                  onChange={(e) =>
                                    setMemberConfirmations((prev) => ({ ...prev, [m._id]: e.target.checked }))
                                  }
                                />
                                Confirm
                              </label>
                              <button
                                type="button"
                                className="btn btn-outline"
                                onClick={() => handleMemberRoleUpdate(m)}
                              >
                                Save Role
                              </button>
                              <button
                                type="button"
                                className="btn btn-outline"
                                onClick={() =>
                                  handleMemberStatusChange(m, m.status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE')
                                }
                              >
                                {m.status === 'ACTIVE' ? 'Suspend' : 'Activate'}
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          ) : (
            <p style={{ color: 'var(--text-muted)' }}>No institution administration scope assigned.</p>
          )}
        </div>
      )}

      {activeTab === 'audit' && canViewAuditLogs && (
        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem', marginBottom: '1rem' }}>
            <h2 style={{ margin: 0 }}>Security Audit Logs</h2>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                loadAuditLogs(auditFilterAction, auditFilterStatus);
              }}
              style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}
            >
              <input
                type="text"
                value={auditFilterAction}
                onChange={(e) => setAuditFilterAction(e.target.value)}
                placeholder="Action (e.g. rbac.role.updated)"
                className="input-field"
                style={{ width: 220 }}
              />
              <select
                value={auditFilterStatus}
                onChange={(e) => setAuditFilterStatus(e.target.value)}
                className="input-field"
                style={{ width: 'auto' }}
              >
                <option value="">All Statuses</option>
                <option value="SUCCESS">SUCCESS</option>
                <option value="FAILURE">FAILURE</option>
              </select>
              <button type="submit" className="btn btn-outline">Filter</button>
            </form>
          </div>

          {loadingLogs ? (
            <p>Loading audit logs...</p>
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                <thead>
                  <tr style={{ textAlign: 'left', borderBottom: '1px solid var(--border-color)' }}>
                    <th style={{ padding: '0.55rem' }}>Timestamp</th>
                    <th style={{ padding: '0.55rem' }}>Action</th>
                    <th style={{ padding: '0.55rem' }}>Status</th>
                    <th style={{ padding: '0.55rem' }}>Actor</th>
                    <th style={{ padding: '0.55rem' }}>Target</th>
                    <th style={{ padding: '0.55rem' }}>Metadata</th>
                  </tr>
                </thead>
                <tbody>
                  {auditLogs.map((log) => (
                    <tr key={log._id} style={{ borderBottom: '1px solid var(--border-color)' }}>
                      <td style={{ padding: '0.55rem', fontSize: '0.82rem' }}>
                        {new Date(log.createdAt).toLocaleString()}
                      </td>
                      <td style={{ padding: '0.55rem' }}><code>{log.action}</code></td>
                      <td style={{ padding: '0.55rem' }}><span className="badge">{log.status}</span></td>
                      <td style={{ padding: '0.55rem', fontSize: '0.85rem' }}>{log.actorId?.email || 'system'}</td>
                      <td style={{ padding: '0.55rem', fontSize: '0.85rem' }}>{log.targetUserId?.email || '—'}</td>
                      <td style={{ padding: '0.55rem', fontSize: '0.8rem' }}>
                        <code>{JSON.stringify(log.metadata || {})}</code>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {activeTab === 'matrix' && (
        <div className="card">
          <h2 style={{ marginTop: 0 }}>Canonical Role &amp; Permission Matrix</h2>
          {matrixData ? (
            <div style={{ display: 'grid', gap: '1rem' }}>
              {Object.entries(matrixData.rolePermissions || {}).map(([roleName, perms]) => (
                <div key={roleName} style={{ padding: '0.85rem', border: '1px solid var(--border-color)', borderRadius: 8 }}>
                  <strong>{roleName}</strong>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem', marginTop: '0.5rem' }}>
                    {perms.map((perm) => (
                      <span key={perm} className="badge" style={{ fontSize: '0.75rem' }}>{perm}</span>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p>Loading permission matrix...</p>
          )}
        </div>
      )}
    </div>
  );
};

export default AdminDashboardPage;
