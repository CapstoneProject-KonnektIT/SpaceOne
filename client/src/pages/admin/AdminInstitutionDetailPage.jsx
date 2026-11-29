import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { adminAPI } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { usePermission } from '../../hooks/usePermission';
import { useRole } from '../../hooks/useRole';
import { PERMISSIONS } from '../../constants/rbac';
import {
  AdminConfirmModal,
  AdminSkeleton,
  AdminStatCard,
  AdminToast,
  formatDateTime,
  statusBadgeClass
} from '../../components/admin/AdminUI';

const TABS = [
  { key: 'overview', label: 'Overview' },
  { key: 'members', label: 'Members' },
  { key: 'invitations', label: 'Invitations' },
  { key: 'documents', label: 'Documents' },
  { key: 'verification', label: 'Verification History' },
  { key: 'customFields', label: 'Custom Fields' },
  { key: 'analytics', label: 'Analytics' },
  { key: 'settings', label: 'Settings' },
  { key: 'audit', label: 'Audit Activity' }
];

const AdminInstitutionDetailPage = ({ defaultTab = 'overview', scopedPortal = false }) => {
  const { institutionId: routeInstId } = useParams();
  const { activeInstitutionId } = useAuth();
  const { hasPermission } = usePermission();
  const { isPlatformAdmin, isPlatformSuperAdmin, institutionScopes } = useRole();

  const adminScopes = institutionScopes.filter((s) => s.role === 'INSTITUTION_ADMIN');
  const institutionId = scopedPortal
    ? activeInstitutionId || adminScopes[0]?.institutionId || ''
    : routeInstId;

  const [activeTab, setActiveTab] = useState(defaultTab);
  const [detail, setDetail] = useState(null);
  const [members, setMembers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState(null);

  const [memberEmail, setMemberEmail] = useState('');
  const [memberRole, setMemberRole] = useState('STUDENT');
  const [memberMode, setMemberMode] = useState('INVITED');
  const [roleDrafts, setRoleDrafts] = useState({});

  const [settingsForm, setSettingsForm] = useState({
    name: '',
    institutionType: 'UNIVERSITY',
    website: '',
    description: ''
  });
  const [savingSettings, setSavingSettings] = useState(false);

  const [modalState, setModalState] = useState({ open: false });
  const [modalBusy, setModalBusy] = useState(false);

  useEffect(() => {
    setActiveTab(defaultTab);
  }, [defaultTab]);

  const loadInstitution = useCallback(async () => {
    if (!institutionId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const [detRes, memRes] = await Promise.all([
        adminAPI.getInstitutionDetail(institutionId),
        adminAPI.listInstitutionMembers(institutionId, { limit: 100 }).catch(() => ({ data: { members: [] } }))
      ]);
      const data = detRes.data;
      setDetail(data);
      setMembers(memRes.data?.members || []);
      setSettingsForm({
        name: data.institution.name || '',
        institutionType: data.institution.institutionType || 'UNIVERSITY',
        website: data.institution.website || '',
        description: data.institution.description || ''
      });
    } catch (err) {
      setToast({ type: 'error', text: err.message || 'Failed to load institution details' });
    } finally {
      setLoading(false);
    }
  }, [institutionId]);

  useEffect(() => {
    loadInstitution();
  }, [loadInstitution]);

  const canApprove = hasPermission(PERMISSIONS.INSTITUTIONS_APPROVE);
  const canSuspend = hasPermission(PERMISSIONS.INSTITUTIONS_SUSPEND);
  const canUpdate = hasPermission(PERMISSIONS.INSTITUTIONS_UPDATE, institutionId);
  const canManageMembers = hasPermission(PERMISSIONS.INSTITUTIONS_MANAGE_MEMBERS, institutionId);

  const handleAddMember = async (e) => {
    e.preventDefault();
    try {
      await adminAPI.addInstitutionMember(institutionId, {
        email: memberEmail.trim(),
        role: memberRole,
        status: memberMode
      });
      setToast({ type: 'success', text: `Member ${memberEmail.trim()} added (${memberMode}).` });
      setMemberEmail('');
      await loadInstitution();
    } catch (err) {
      setToast({ type: 'error', text: err.message || 'Failed to add member' });
    }
  };

  const handleSaveSettings = async (e) => {
    e.preventDefault();
    setSavingSettings(true);
    try {
      await adminAPI.updateInstitution(institutionId, settingsForm);
      setToast({ type: 'success', text: 'Institution settings saved.' });
      await loadInstitution();
    } catch (err) {
      setToast({ type: 'error', text: err.message || 'Failed to save institution settings' });
    } finally {
      setSavingSettings(false);
    }
  };

  const executeConfirmed = async (reason) => {
    if (!modalState.onExecute) return;
    setModalBusy(true);
    try {
      await modalState.onExecute(reason);
      setModalState({ open: false });
      await loadInstitution();
    } catch (err) {
      setToast({ type: 'error', text: err.message || 'Operation failed' });
    } finally {
      setModalBusy(false);
    }
  };

  if (!institutionId) {
    return (
      <div className="adm-card">
        <div className="adm-empty">
          No active institution scope selected. Only verified INSTITUTION_ADMIN members may manage an institution here.
        </div>
      </div>
    );
  }

  if (loading && !detail) return <AdminSkeleton rows={8} />;
  if (!detail) {
    return (
      <div className="adm-card">
        <AdminToast toast={toast} onDismiss={() => setToast(null)} />
        {!scopedPortal && <Link to="/admin/institutions" className="adm-btn">← Back to Institutions</Link>}
      </div>
    );
  }

  const inst = detail.institution;

  return (
    <div>
      <div className="adm-page-header">
        <div>
          {!scopedPortal && (
            <Link to="/admin/institutions" style={{ fontSize: '0.8rem', color: 'var(--adm-text-muted)' }}>
              ← Back to Institutions
            </Link>
          )}
          <h1 className="adm-page-title" style={{ marginTop: '0.2rem' }}>{inst.name}</h1>
          <p className="adm-page-sub">
            Slug: <code>{inst.slug}</code> • Type: {inst.institutionType} • ID: <code>{inst._id}</code>
          </p>
        </div>
        <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap', alignItems: 'center' }}>
          <span className={`adm-badge ${statusBadgeClass(inst.status)}`}>{inst.status}</span>
          <span className={`adm-badge ${statusBadgeClass(inst.verificationStatus)}`}>
            {inst.verificationStatus}
          </span>
          {canApprove && inst.verificationStatus !== 'VERIFIED' && (
            <button
              type="button"
              className="adm-btn adm-btn-primary adm-btn-sm"
              onClick={async () => {
                try {
                  await adminAPI.approveInstitution(institutionId, 'Approved via Admin Center');
                  setToast({ type: 'success', text: 'Institution approved.' });
                  await loadInstitution();
                } catch (err) {
                  setToast({ type: 'error', text: err.message });
                }
              }}
            >
              Approve
            </button>
          )}
          {canSuspend && inst.status === 'ACTIVE' && (
            <button
              type="button"
              className="adm-btn adm-btn-danger adm-btn-sm"
              onClick={() =>
                setModalState({
                  open: true,
                  title: 'Suspend Institution',
                  message: `Suspend ${inst.name}? Historical student records are preserved.`,
                  confirmLabel: 'Suspend Institution',
                  danger: true,
                  requireReason: true,
                  onExecute: async (reason) => {
                    await adminAPI.suspendInstitution(institutionId, { reason, confirm: true });
                    setToast({ type: 'success', text: 'Institution suspended.' });
                  }
                })
              }
            >
              Suspend
            </button>
          )}
          {canSuspend && inst.status !== 'ACTIVE' && (
            <button
              type="button"
              className="adm-btn adm-btn-primary adm-btn-sm"
              onClick={async () => {
                try {
                  await adminAPI.activateInstitution(institutionId, 'Reactivated by administrator');
                  setToast({ type: 'success', text: 'Institution reactivated.' });
                  await loadInstitution();
                } catch (err) {
                  setToast({ type: 'error', text: err.message });
                }
              }}
            >
              Reactivate
            </button>
          )}
          {isPlatformSuperAdmin && !scopedPortal && (
            <button
              type="button"
              className="adm-btn adm-btn-danger adm-btn-sm"
              onClick={() =>
                setModalState({
                  open: true,
                  title: 'Delete / Archive Institution',
                  message: `Delete or archive ${inst.name}? Student user accounts and historical records are preserved safely.`,
                  confirmLabel: 'Delete Institution',
                  danger: true,
                  requireReason: true,
                  onExecute: async (reason) => {
                    const res = await adminAPI.deleteInstitution(institutionId, { reason, confirm: true });
                    setToast({ type: 'success', text: res.message || 'Institution removed.' });
                  }
                })
              }
            >
              Delete
            </button>
          )}
        </div>
      </div>

      <AdminToast toast={toast} onDismiss={() => setToast(null)} />

      <div className="adm-tabs" role="tablist">
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            role="tab"
            aria-selected={activeTab === t.key}
            className={`adm-tab ${activeTab === t.key ? 'active' : ''}`}
            onClick={() => setActiveTab(t.key)}
          >
            {t.label}
          </button>
        ))}
      </div>

      {activeTab === 'overview' && (
        <>
          <div className="adm-stat-grid">
            <AdminStatCard label="Total Members" value={detail.memberCounts.totalMembers} subtitle={`${detail.memberCounts.activeMembers} active`} />
            <AdminStatCard label="Students" value={detail.memberCounts.students} />
            <AdminStatCard label="Teachers" value={detail.memberCounts.teachers} />
            <AdminStatCard label="Moderators" value={detail.memberCounts.moderators} />
            <AdminStatCard label="Inst. Admins" value={detail.memberCounts.institutionAdmins} />
            <AdminStatCard label="Pending Invites" value={detail.memberCounts.invitedMembers} />
          </div>
          <div className="adm-card">
            <h3 className="adm-card-title">Institution Summary</h3>
            <p style={{ margin: '0 0 0.5rem', fontSize: '0.86rem' }}>
              {inst.description || 'No description provided.'}
            </p>
            <div style={{ fontSize: '0.8rem', color: 'var(--adm-text-muted)' }}>
              Website: {inst.website || '—'} • Created: {formatDateTime(inst.createdAt)} • Approved: {formatDateTime(inst.approvedAt)}
            </div>
            {inst.suspensionReason && (
              <div className="adm-alert adm-alert-error" style={{ marginTop: '0.75rem', marginBottom: 0 }}>
                Suspension reason: {inst.suspensionReason}
              </div>
            )}
          </div>
        </>
      )}

      {activeTab === 'members' && (
        <div className="adm-card">
          <h3 className="adm-card-title">Institution Members ({members.length})</h3>
          {canManageMembers && (
            <form onSubmit={handleAddMember} className="adm-toolbar">
              <input
                type="email"
                required
                className="adm-input"
                style={{ minWidth: '220px' }}
                placeholder="Existing SpaceOne user email..."
                value={memberEmail}
                onChange={(e) => setMemberEmail(e.target.value)}
              />
              <select className="adm-select" value={memberRole} onChange={(e) => setMemberRole(e.target.value)}>
                <option value="STUDENT">STUDENT</option>
                <option value="INSTITUTION_MODERATOR">INSTITUTION_MODERATOR</option>
                <option value="INSTITUTION_TEACHER">INSTITUTION_TEACHER</option>
                {isPlatformAdmin && <option value="INSTITUTION_ADMIN">INSTITUTION_ADMIN</option>}
              </select>
              <select className="adm-select" value={memberMode} onChange={(e) => setMemberMode(e.target.value)}>
                <option value="INVITED">Send Invitation</option>
                <option value="ACTIVE">Add Directly (Active)</option>
              </select>
              <button type="submit" className="adm-btn adm-btn-primary">Add / Invite</button>
            </form>
          )}

          {members.length === 0 ? (
            <div className="adm-empty">No members in this institution yet.</div>
          ) : (
            <div className="adm-table-wrap">
              <table className="adm-table">
                <thead>
                  <tr>
                    <th>User</th>
                    <th>Role</th>
                    <th>Status</th>
                    <th>Joined</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {members.map((m) => (
                    <tr key={m._id}>
                      <td>
                        <div style={{ fontWeight: 600 }}>{m.userId?.name || 'Unknown'}</div>
                        <div style={{ fontSize: '0.76rem', color: 'var(--adm-text-muted)' }}>
                          {m.userId?.email}
                        </div>
                      </td>
                      <td>
                        {canManageMembers ? (
                          <select
                            className="adm-select"
                            value={roleDrafts[m._id] || m.role}
                            onChange={(e) =>
                              setRoleDrafts((prev) => ({ ...prev, [m._id]: e.target.value }))
                            }
                          >
                            <option value="STUDENT">STUDENT</option>
                            <option value="INSTITUTION_MODERATOR">INSTITUTION_MODERATOR</option>
                            <option value="INSTITUTION_TEACHER">INSTITUTION_TEACHER</option>
                            {(isPlatformAdmin || m.role === 'INSTITUTION_ADMIN') && (
                              <option value="INSTITUTION_ADMIN">INSTITUTION_ADMIN</option>
                            )}
                          </select>
                        ) : (
                          <span className="adm-badge adm-badge-accent">{m.role}</span>
                        )}
                      </td>
                      <td>
                        <span className={`adm-badge ${statusBadgeClass(m.status)}`}>{m.status}</span>
                      </td>
                      <td>{formatDateTime(m.joinedAt || m.createdAt)}</td>
                      <td>
                        {canManageMembers && (
                          <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
                            <button
                              type="button"
                              className="adm-btn adm-btn-sm"
                              disabled={(roleDrafts[m._id] || m.role) === m.role}
                              onClick={() =>
                                setModalState({
                                  open: true,
                                  title: 'Confirm Member Role Change',
                                  message: `Update ${m.userId?.email} to ${roleDrafts[m._id] || m.role}?`,
                                  confirmLabel: 'Update Role',
                                  requireReason: true,
                                  onExecute: async (reason) => {
                                    await adminAPI.updateInstitutionMember(institutionId, m._id, {
                                      role: roleDrafts[m._id] || m.role,
                                      confirm: true,
                                      reason
                                    });
                                    setToast({ type: 'success', text: 'Membership role updated.' });
                                  }
                                })
                              }
                            >
                              Save Role
                            </button>
                            {m.status === 'ACTIVE' && (
                              <button
                                type="button"
                                className="adm-btn adm-btn-sm adm-btn-danger"
                                onClick={() =>
                                  setModalState({
                                    open: true,
                                    title: 'Remove Membership',
                                    message: `Remove ${m.userId?.email} from ${inst.name}?`,
                                    confirmLabel: 'Remove',
                                    danger: true,
                                    requireReason: true,
                                    onExecute: async (reason) => {
                                      await adminAPI.removeInstitutionMember(institutionId, m._id, reason);
                                      setToast({ type: 'success', text: 'Membership removed.' });
                                    }
                                  })
                                }
                              >
                                Remove
                              </button>
                            )}
                          </div>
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

      {activeTab === 'invitations' && (
        <div className="adm-card">
          <h3 className="adm-card-title">Pending Invitations ({detail.invitations?.length || 0})</h3>
          {(detail.invitations || []).length === 0 ? (
            <div className="adm-empty">No pending invitations.</div>
          ) : (
            <div className="adm-table-wrap">
              <table className="adm-table">
                <thead>
                  <tr>
                    <th>Invitee</th>
                    <th>Role</th>
                    <th>Invited By</th>
                    <th>Sent</th>
                  </tr>
                </thead>
                <tbody>
                  {detail.invitations.map((inv) => (
                    <tr key={inv._id}>
                      <td>{inv.userId?.name} ({inv.userId?.email})</td>
                      <td><span className="adm-badge adm-badge-accent">{inv.role}</span></td>
                      <td>{inv.invitedBy?.email || '—'}</td>
                      <td>{formatDateTime(inv.createdAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {activeTab === 'documents' && (
        <div className="adm-card">
          <h3 className="adm-card-title">Institution Verification Documents ({detail.documents?.length || 0})</h3>
          {(detail.documents || []).length === 0 ? (
            <div className="adm-empty">No tenant verification documents linked to this institution slug.</div>
          ) : (
            <div className="adm-table-wrap">
              <table className="adm-table">
                <thead>
                  <tr>
                    <th>Document Type</th>
                    <th>Status</th>
                    <th>Uploaded By</th>
                    <th>Uploaded</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {detail.documents.map((d) => (
                    <tr key={d._id}>
                      <td>{d.documentTypeId?.name || 'Document'}</td>
                      <td><span className={`adm-badge ${statusBadgeClass(d.verificationStatus)}`}>{d.verificationStatus}</span></td>
                      <td>{d.uploadedBy?.email || '—'}</td>
                      <td>{formatDateTime(d.createdAt)}</td>
                      <td>
                        {d.verificationStatus === 'pending' && (
                          <button
                            type="button"
                            className="adm-btn adm-btn-sm adm-btn-primary"
                            onClick={async () => {
                              try {
                                await adminAPI.reviewDocument(d._id, { decision: 'verified' });
                                setToast({ type: 'success', text: 'Document verified.' });
                                await loadInstitution();
                              } catch (err) {
                                setToast({ type: 'error', text: err.message });
                              }
                            }}
                          >
                            Verify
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

      {activeTab === 'verification' && (
        <div className="adm-card">
          <h3 className="adm-card-title">Verification History</h3>
          {(detail.verificationHistory || []).length === 0 ? (
            <div className="adm-empty">No document verification history records yet.</div>
          ) : (
            <div className="adm-table-wrap">
              <table className="adm-table">
                <thead>
                  <tr>
                    <th>Action</th>
                    <th>Transition</th>
                    <th>Reviewer</th>
                    <th>Remarks</th>
                    <th>Timestamp</th>
                  </tr>
                </thead>
                <tbody>
                  {detail.verificationHistory.map((h) => (
                    <tr key={h._id}>
                      <td><code>{h.action}</code></td>
                      <td>{h.previousStatus || '—'} → {h.newStatus || '—'}</td>
                      <td>{h.performedBy?.email || '—'}</td>
                      <td>{h.remarks || '—'}</td>
                      <td>{formatDateTime(h.createdAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {activeTab === 'customFields' && (
        <div className="adm-card">
          <h3 className="adm-card-title">Custom Field Definitions ({detail.customFields?.length || 0})</h3>
          {(detail.customFields || []).length === 0 ? (
            <div className="adm-empty">No custom fields defined.</div>
          ) : (
            <div className="adm-table-wrap">
              <table className="adm-table">
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Key</th>
                    <th>Scope</th>
                    <th>Owner</th>
                    <th>Type</th>
                  </tr>
                </thead>
                <tbody>
                  {detail.customFields.map((cf) => (
                    <tr key={cf._id}>
                      <td>{cf.name}</td>
                      <td><code>{cf.key}</code></td>
                      <td>{cf.scope}</td>
                      <td><span className="adm-badge">{cf.ownerScope}</span></td>
                      <td>{cf.fieldType}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {activeTab === 'analytics' && (
        <div className="adm-stat-grid">
          <AdminStatCard label="Institution Courses" value={detail.analytics.courses} />
          <AdminStatCard label="Course Enrollments" value={detail.analytics.enrollments} />
          <AdminStatCard label="Exams" value={detail.analytics.exams} />
          <AdminStatCard label="Coding Problems" value={detail.analytics.codingProblems} />
          <AdminStatCard label="Coding Submissions" value={detail.analytics.codingSubmissions} />
        </div>
      )}

      {activeTab === 'settings' && (
        <div className="adm-card">
          <h3 className="adm-card-title">Institution Profile Settings</h3>
          <form onSubmit={handleSaveSettings} style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', maxWidth: '560px' }}>
            <label style={{ fontSize: '0.8rem', fontWeight: 600 }}>
              Name
              <input
                className="adm-input"
                style={{ width: '100%', marginTop: '0.25rem' }}
                disabled={!canUpdate}
                value={settingsForm.name}
                onChange={(e) => setSettingsForm((s) => ({ ...s, name: e.target.value }))}
              />
            </label>
            <label style={{ fontSize: '0.8rem', fontWeight: 600 }}>
              Type
              <select
                className="adm-select"
                style={{ width: '100%', marginTop: '0.25rem' }}
                disabled={!canUpdate}
                value={settingsForm.institutionType}
                onChange={(e) => setSettingsForm((s) => ({ ...s, institutionType: e.target.value }))}
              >
                <option value="UNIVERSITY">UNIVERSITY</option>
                <option value="COLLEGE">COLLEGE</option>
                <option value="HIGH_SCHOOL">HIGH_SCHOOL</option>
                <option value="ORGANIZATION">ORGANIZATION</option>
                <option value="OTHER">OTHER</option>
              </select>
            </label>
            <label style={{ fontSize: '0.8rem', fontWeight: 600 }}>
              Website
              <input
                className="adm-input"
                style={{ width: '100%', marginTop: '0.25rem' }}
                disabled={!canUpdate}
                value={settingsForm.website}
                onChange={(e) => setSettingsForm((s) => ({ ...s, website: e.target.value }))}
              />
            </label>
            <label style={{ fontSize: '0.8rem', fontWeight: 600 }}>
              Description
              <textarea
                className="adm-textarea"
                rows={3}
                style={{ width: '100%', marginTop: '0.25rem' }}
                disabled={!canUpdate}
                value={settingsForm.description}
                onChange={(e) => setSettingsForm((s) => ({ ...s, description: e.target.value }))}
              />
            </label>
            {canUpdate && (
              <div>
                <button type="submit" className="adm-btn adm-btn-primary" disabled={savingSettings}>
                  {savingSettings ? 'Saving...' : 'Save Institution Settings'}
                </button>
              </div>
            )}
          </form>
        </div>
      )}

      {activeTab === 'audit' && (
        <div className="adm-card">
          <h3 className="adm-card-title">Scoped Institution Audit Activity</h3>
          {(detail.auditLogs || []).length === 0 ? (
            <div className="adm-empty">No audit events recorded for this institution yet.</div>
          ) : (
            <div className="adm-table-wrap">
              <table className="adm-table">
                <thead>
                  <tr>
                    <th>Action</th>
                    <th>Actor</th>
                    <th>Target User</th>
                    <th>Status</th>
                    <th>Time</th>
                  </tr>
                </thead>
                <tbody>
                  {detail.auditLogs.map((log) => (
                    <tr key={log._id}>
                      <td><code>{log.action}</code></td>
                      <td>{log.actorId?.email || 'System'}</td>
                      <td>{log.targetUserId?.email || '—'}</td>
                      <td><span className={`adm-badge ${statusBadgeClass(log.status)}`}>{log.status}</span></td>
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
        onConfirm={executeConfirmed}
        onCancel={() => setModalState({ open: false })}
      />
    </div>
  );
};

export default AdminInstitutionDetailPage;
