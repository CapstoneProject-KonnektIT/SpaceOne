import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Users, BookOpen, FileCheck2, Code2, UserPlus, GraduationCap, Sparkles } from 'lucide-react';
import { adminAPI, aiAPI } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { usePermission } from '../../hooks/usePermission';
import { useRole } from '../../hooks/useRole';
import { PERMISSIONS } from '../../constants/rbac';
import { isSafeExternalUrl } from '../../utils/codingProfileLinks';
import {
  formatAuditAction,
  formatRoleLabel,
  formatStatusLabel
} from '../../utils/formatters';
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
  { key: 'documents', label: 'Documents' },
  { key: 'customFields', label: 'Custom Fields' },
  { key: 'settings', label: 'Settings & Audit' }
];

const normalizeInitialTab = (tab) => {
  if (tab === 'invitations') return 'members';
  if (tab === 'analytics') return 'overview';
  if (tab === 'verification') return 'documents';
  if (tab === 'audit') return 'settings';
  return tab || 'overview';
};

const AdminInstitutionDetailPage = ({ defaultTab = 'overview', scopedPortal = false }) => {
  const { institutionId: routeInstId } = useParams();
  const { activeInstitutionId } = useAuth();
  const { hasPermission } = usePermission();
  const { isPlatformAdmin, isPlatformSuperAdmin, institutionScopes } = useRole();

  const adminScopes = institutionScopes.filter((s) => s.role === 'INSTITUTION_ADMIN');
  const institutionId = scopedPortal
    ? activeInstitutionId || adminScopes[0]?.institutionId || ''
    : routeInstId;

  const [activeTab, setActiveTab] = useState(() => normalizeInitialTab(defaultTab));
  const [memberFilter, setMemberFilter] = useState(() =>
    defaultTab === 'invitations' ? 'INVITED' : 'ALL'
  );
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
  const [previewDoc, setPreviewDoc] = useState(null);
  const [prevDefaultTab, setPrevDefaultTab] = useState(defaultTab);
  const [aiInsights, setAiInsights] = useState(null);
  const [aiInsightsBusy, setAiInsightsBusy] = useState(false);

  if (defaultTab !== prevDefaultTab) {
    setPrevDefaultTab(defaultTab);
    setActiveTab(normalizeInitialTab(defaultTab));
    if (defaultTab === 'invitations') {
      setMemberFilter('INVITED');
    } else if (defaultTab === 'members') {
      setMemberFilter('ALL');
    }
  }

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
  const canManageDocuments = hasPermission(PERMISSIONS.INSTITUTIONS_MANAGE_DOCUMENTS, institutionId);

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
          No active institution scope selected. Only verified Institution Administrators may manage an institution here.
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
  const filteredMembers =
    memberFilter === 'ALL'
      ? members
      : members.filter((m) => String(m.status || '').toUpperCase() === memberFilter);
  const pendingInvitations = detail.invitations || [];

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
            {formatStatusLabel(inst.institutionType)} • <code>{inst.slug}</code>
          </p>
        </div>
        <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap', alignItems: 'center' }}>
          <span className={`adm-badge ${statusBadgeClass(inst.status)}`}>{formatStatusLabel(inst.status)}</span>
          <span className={`adm-badge ${statusBadgeClass(inst.verificationStatus)}`}>
            {formatStatusLabel(inst.verificationStatus)}
          </span>
          {canApprove && inst.verificationStatus !== 'VERIFIED' && (
            <button
              type="button"
              className="adm-btn adm-btn-primary adm-btn-sm"
              onClick={() =>
                setModalState({
                  open: true,
                  title: 'Approve Institution',
                  message: `Approve and mark "${inst.name}" as verified?`,
                  confirmLabel: 'Approve Institution',
                  danger: false,
                  requireReason: false,
                  onExecute: async (reason) => {
                    await adminAPI.approveInstitution(
                      institutionId,
                      reason || 'Approved via Admin Center'
                    );
                    setToast({ type: 'success', text: 'Institution approved.' });
                  }
                })
              }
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

      {!scopedPortal && (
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
      )}

      {activeTab === 'overview' && (
        <>
          <div className="adm-stat-grid">
            <AdminStatCard
              label="Active Members"
              value={detail.memberCounts.activeMembers}
              subtitle={`${detail.memberCounts.totalMembers} total • ${detail.memberCounts.invitedMembers} invited`}
              icon={Users}
            />
            <AdminStatCard
              label="Students & Faculty"
              value={detail.memberCounts.students}
              subtitle={`${detail.memberCounts.teachers} teachers • ${detail.memberCounts.moderators} mods`}
              icon={GraduationCap}
            />
            <AdminStatCard
              label="Institution Courses"
              value={detail.analytics?.courses ?? 0}
              subtitle={`${detail.analytics?.enrollments ?? 0} active enrollments`}
              icon={BookOpen}
            />
            <AdminStatCard
              label="Coding & Exams"
              value={detail.analytics?.codingSubmissions ?? 0}
              subtitle={`${detail.analytics?.codingProblems ?? 0} problems • ${detail.analytics?.exams ?? 0} exams`}
              icon={Code2}
            />
          </div>

          <div className="adm-grid-2">
            <div className="adm-card">
              <h3 className="adm-card-title">Role Distribution</h3>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))', gap: '0.75rem' }}>
                <div>
                  <div style={{ fontSize: '0.78rem', color: 'var(--adm-text-muted)' }}>Students</div>
                  <div style={{ fontSize: '1.25rem', fontWeight: 700 }}>{detail.memberCounts.students}</div>
                </div>
                <div>
                  <div style={{ fontSize: '0.78rem', color: 'var(--adm-text-muted)' }}>Teachers</div>
                  <div style={{ fontSize: '1.25rem', fontWeight: 700 }}>{detail.memberCounts.teachers}</div>
                </div>
                <div>
                  <div style={{ fontSize: '0.78rem', color: 'var(--adm-text-muted)' }}>Moderators</div>
                  <div style={{ fontSize: '1.25rem', fontWeight: 700 }}>{detail.memberCounts.moderators}</div>
                </div>
                <div>
                  <div style={{ fontSize: '0.78rem', color: 'var(--adm-text-muted)' }}>Admins</div>
                  <div style={{ fontSize: '1.25rem', fontWeight: 700 }}>{detail.memberCounts.institutionAdmins}</div>
                </div>
              </div>
              <div style={{ marginTop: '0.9rem', display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="adm-btn adm-btn-sm"
                  onClick={() => setActiveTab('members')}
                >
                  <UserPlus size={14} />
                  <span>Manage Members</span>
                </button>
                <button
                  type="button"
                  className="adm-btn adm-btn-sm"
                  onClick={() => setActiveTab('documents')}
                >
                  <FileCheck2 size={14} />
                  <span>Documents ({(detail.documents || []).length})</span>
                </button>
              </div>
            </div>

            <div className="adm-card">
              <h3 className="adm-card-title">Institution Summary</h3>
              <p style={{ margin: '0 0 0.6rem', fontSize: '0.88rem', lineHeight: 1.55 }}>
                {inst.description || 'No description provided for this institution.'}
              </p>
              <div style={{ fontSize: '0.8rem', color: 'var(--adm-text-muted)', display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
                <span>Website: {inst.website || '—'}</span>
                <span>Created: {formatDateTime(inst.createdAt)}</span>
                <span>Approved: {formatDateTime(inst.approvedAt)}</span>
              </div>
              {inst.suspensionReason && (
                <div className="adm-alert adm-alert-error" style={{ marginTop: '0.75rem', marginBottom: 0 }}>
                  Suspension reason: {inst.suspensionReason}
                </div>
              )}
            </div>
          </div>

          {hasPermission(PERMISSIONS.AI_INSTITUTION_INSIGHTS, institutionId) && (
            <div className="adm-card" style={{ marginTop: '1rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap', marginBottom: '0.5rem' }}>
                <h3 className="adm-card-title" style={{ margin: 0, display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
                  <Sparkles size={15} />
                  <span>Institution AI Cohort Insights</span>
                </h3>
                <div style={{ display: 'flex', gap: '0.4rem' }}>
                  <button
                    type="button"
                    className="adm-btn adm-btn-sm adm-btn-primary"
                    disabled={aiInsightsBusy}
                    onClick={async () => {
                      setAiInsightsBusy(true);
                      try {
                        const res = await aiAPI.institutionInsights({ institutionId });
                        setAiInsights(res.data || null);
                      } catch (err) {
                        setToast({ type: 'error', text: err.message || 'Unable to load cohort AI insights' });
                      } finally {
                        setAiInsightsBusy(false);
                      }
                    }}
                  >
                    {aiInsightsBusy ? 'Analyzing...' : 'Analyze Cohort Readiness'}
                  </button>
                  <Link to="/intelligence" className="adm-btn adm-btn-sm">Full Report Hub</Link>
                </div>
              </div>
              {aiInsights?.verifiedData ? (
                <div style={{ fontSize: '0.84rem', display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                  <span style={{ color: 'var(--adm-text-muted)' }}>{aiInsights.verifiedData.privacyNotice}</span>
                  <div>
                    <strong>Active Students:</strong> {aiInsights.verifiedData.studentCount} •{' '}
                    <strong>Avg Course Completion:</strong> {aiInsights.verifiedData.aggregates?.averageCourseCompletionPercent}% •{' '}
                    <strong>Coding Acceptance:</strong> {aiInsights.verifiedData.aggregates?.codingAcceptanceRatePercent}%
                  </div>
                  {aiInsights.aiInsights?.executiveOverview && (
                    <p style={{ margin: '0.25rem 0 0' }}>{aiInsights.aiInsights.executiveOverview}</p>
                  )}
                </div>
              ) : (
                <p style={{ margin: 0, fontSize: '0.82rem', color: 'var(--adm-text-muted)' }}>
                  Run tenant-scoped AI cohort analytics (privacy minimum threshold of 5 students applies).
                </p>
              )}
            </div>
          )}
        </>
      )}

      {activeTab === 'members' && (
        <div className="adm-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap', marginBottom: '0.75rem' }}>
            <h3 className="adm-card-title" style={{ margin: 0 }}>Institution Members ({members.length})</h3>
            <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
              {[
                { key: 'ALL', label: `All (${members.length})` },
                { key: 'ACTIVE', label: `Active (${members.filter((m) => m.status === 'ACTIVE').length})` },
                { key: 'INVITED', label: `Invited (${pendingInvitations.length || members.filter((m) => m.status === 'INVITED').length})` }
              ].map((pill) => (
                <button
                  key={pill.key}
                  type="button"
                  className={`adm-btn adm-btn-sm ${memberFilter === pill.key ? 'adm-btn-primary' : ''}`}
                  onClick={() => setMemberFilter(pill.key)}
                >
                  {pill.label}
                </button>
              ))}
            </div>
          </div>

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
                <option value="STUDENT">Student</option>
                <option value="INSTITUTION_MODERATOR">Moderator</option>
                <option value="INSTITUTION_TEACHER">Teacher</option>
                {isPlatformAdmin && <option value="INSTITUTION_ADMIN">Institution Admin</option>}
              </select>
              <select className="adm-select" value={memberMode} onChange={(e) => setMemberMode(e.target.value)}>
                <option value="INVITED">Send Invitation</option>
                <option value="ACTIVE">Add Directly (Active)</option>
              </select>
              <button type="submit" className="adm-btn adm-btn-primary">Add / Invite</button>
            </form>
          )}

          {filteredMembers.length === 0 ? (
            <div className="adm-empty">
              {memberFilter === 'INVITED'
                ? 'No pending invitations.'
                : 'No members match this filter.'}
            </div>
          ) : (
            <div className="adm-table-wrap">
              <table className="adm-table">
                <thead>
                  <tr>
                    <th>User</th>
                    <th>Role</th>
                    <th>Status</th>
                    <th>{memberFilter === 'INVITED' ? 'Invited' : 'Joined'}</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredMembers.map((m) => (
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
                            <option value="STUDENT">Student</option>
                            <option value="INSTITUTION_MODERATOR">Moderator</option>
                            <option value="INSTITUTION_TEACHER">Teacher</option>
                            {(isPlatformAdmin || m.role === 'INSTITUTION_ADMIN') && (
                              <option value="INSTITUTION_ADMIN">Institution Admin</option>
                            )}
                          </select>
                        ) : (
                          <span className="adm-badge adm-badge-accent">{formatRoleLabel(m.role)}</span>
                        )}
                      </td>
                      <td>
                        <span className={`adm-badge ${statusBadgeClass(m.status)}`}>{formatStatusLabel(m.status)}</span>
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
                                  message: `Update ${m.userId?.email} to ${formatRoleLabel(roleDrafts[m._id] || m.role)}?`,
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

      {activeTab === 'documents' && (
        <>
          <div className="adm-card">
            <h3 className="adm-card-title">Institution Verification Documents ({detail.documents?.length || 0})</h3>
            {(detail.documents || []).length === 0 ? (
              <div className="adm-empty">No tenant verification documents linked to this institution yet.</div>
            ) : (
              <div className="adm-table-wrap">
                <table className="adm-table">
                  <thead>
                    <tr>
                      <th>Document Type</th>
                      <th>File</th>
                      <th>Status</th>
                      <th>Uploaded By</th>
                      <th>Uploaded</th>
                      {canManageDocuments && <th>Actions</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {detail.documents.map((d) => {
                      const hasHttpFile = isSafeExternalUrl(d.fileReference);
                      return (
                        <tr key={d._id}>
                          <td>{d.documentTypeId?.name || 'Document'}</td>
                          <td>
                            <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
                              <button
                                type="button"
                                className="adm-btn adm-btn-sm"
                                onClick={() => setPreviewDoc(d)}
                              >
                                Preview
                              </button>
                              {hasHttpFile && (
                                <a
                                  href={d.fileReference}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="adm-btn adm-btn-sm"
                                >
                                  Open ↗
                                </a>
                              )}
                            </div>
                          </td>
                          <td><span className={`adm-badge ${statusBadgeClass(d.verificationStatus)}`}>{formatStatusLabel(d.verificationStatus)}</span></td>
                          <td>{d.uploadedBy?.email || '—'}</td>
                          <td>{formatDateTime(d.createdAt)}</td>
                          {canManageDocuments && (
                            <td>
                              {d.verificationStatus === 'pending' && (
                                <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
                                  <button
                                    type="button"
                                    className="adm-btn adm-btn-sm adm-btn-primary"
                                    onClick={() =>
                                      setModalState({
                                        open: true,
                                        title: 'Verify Document',
                                        message: `Verify "${d.documentTypeId?.name || 'this document'}" for ${inst.name}?`,
                                        confirmLabel: 'Verify Document',
                                        danger: false,
                                        requireReason: false,
                                        onExecute: async () => {
                                          await adminAPI.reviewDocument(d._id, { decision: 'verified' });
                                          setToast({ type: 'success', text: 'Document verified.' });
                                        }
                                      })
                                    }
                                  >
                                    Verify
                                  </button>
                                  <button
                                    type="button"
                                    className="adm-btn adm-btn-sm adm-btn-danger"
                                    onClick={() =>
                                      setModalState({
                                        open: true,
                                        title: 'Reject Document',
                                        message: `Provide a rejection reason for "${d.documentTypeId?.name || 'this document'}".`,
                                        confirmLabel: 'Reject Document',
                                        danger: true,
                                        requireReason: true,
                                        onExecute: async (reason) => {
                                          await adminAPI.reviewDocument(d._id, {
                                            decision: 'rejected',
                                            rejectionReason: reason
                                          });
                                          setToast({ type: 'success', text: 'Document rejected with reason recorded.' });
                                        }
                                      })
                                    }
                                  >
                                    Reject
                                  </button>
                                </div>
                              )}
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <details className="adm-card">
            <summary style={{ cursor: 'pointer', fontWeight: 600, fontSize: '0.92rem' }}>
              Verification History ({detail.verificationHistory?.length || 0})
            </summary>
            <div style={{ marginTop: '0.75rem' }}>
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
                          <td>{formatAuditAction(h.action)}</td>
                          <td>{formatStatusLabel(h.previousStatus)} → {formatStatusLabel(h.newStatus)}</td>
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
          </details>
        </>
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
                      <td>{formatStatusLabel(cf.scope)}</td>
                      <td><span className="adm-badge">{formatStatusLabel(cf.ownerScope)}</span></td>
                      <td>{formatStatusLabel(cf.fieldType)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {activeTab === 'settings' && (
        <>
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
                  <option value="UNIVERSITY">University</option>
                  <option value="COLLEGE">College</option>
                  <option value="HIGH_SCHOOL">High School</option>
                  <option value="ORGANIZATION">Organization</option>
                  <option value="OTHER">Other</option>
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
                        <td>{formatAuditAction(log.action)}</td>
                        <td>{log.actorId?.email || 'System'}</td>
                        <td>{log.targetUserId?.email || '—'}</td>
                        <td><span className={`adm-badge ${statusBadgeClass(log.status)}`}>{formatStatusLabel(log.status)}</span></td>
                        <td>{formatDateTime(log.createdAt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}

      {previewDoc && (
        <div
          className="adm-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Document Preview"
          onClick={(e) => {
            if (e.target === e.currentTarget) setPreviewDoc(null);
          }}
        >
          <div className="adm-modal" style={{ maxWidth: '520px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
              <h3 style={{ margin: 0 }}>{previewDoc.documentTypeId?.name || 'Verification Document'}</h3>
              <button type="button" className="adm-btn adm-btn-sm" onClick={() => setPreviewDoc(null)}>
                Close
              </button>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem', fontSize: '0.84rem' }}>
              <div><strong>Status:</strong> <span className={`adm-badge ${statusBadgeClass(previewDoc.verificationStatus)}`}>{formatStatusLabel(previewDoc.verificationStatus)}</span></div>
              <div><strong>Uploaded By:</strong> {previewDoc.uploadedBy?.email || '—'}</div>
              <div><strong>Uploaded:</strong> {formatDateTime(previewDoc.createdAt)}</div>
              {previewDoc.rejectionReason && (
                <div className="adm-alert adm-alert-error" style={{ margin: '0.25rem 0 0' }}>
                  <strong>Rejection Reason:</strong> {previewDoc.rejectionReason}
                </div>
              )}
              <div style={{ marginTop: '0.35rem', padding: '0.65rem 0.75rem', borderRadius: '8px', background: 'var(--adm-surface-alt)', border: '1px solid var(--adm-border)', wordBreak: 'break-all' }}>
                <div style={{ fontSize: '0.74rem', color: 'var(--adm-text-muted)', marginBottom: '0.25rem' }}>
                  File Reference
                </div>
                {isSafeExternalUrl(previewDoc.fileReference) ? (
                  <a href={previewDoc.fileReference} target="_blank" rel="noopener noreferrer">
                    {previewDoc.fileReference} ↗
                  </a>
                ) : (
                  <code>{previewDoc.fileReference || 'No file reference attached'}</code>
                )}
              </div>
            </div>
          </div>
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
