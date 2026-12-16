import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Users, BookOpen, Code2, UserPlus, GraduationCap, Compass } from 'lucide-react';
import { adminAPI, aiAPI } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { usePermission } from '../../hooks/usePermission';
import { useRole } from '../../hooks/useRole';
import { PERMISSIONS } from '../../constants/rbac';
import {
  formatAuditAction,
  formatRoleLabel,
  formatStatusLabel
} from '../../utils/formatters';
import {
  AdminConfirmModal,
  AdminSkeleton,
  AdminStatCard,
  AdminToast
} from '../../components/admin/AdminUI';
import { formatDateTime, statusBadgeClass } from '../../utils/adminFormatters';

const TABS = [
  { key: 'overview', label: 'Overview' },
  { key: 'members', label: 'Members' },
  { key: 'departments', label: 'Departments' },
  { key: 'settings', label: 'Settings & Audit' }
];

const normalizeInitialTab = (tab) => {
  if (tab === 'invitations') return 'members';
  if (tab === 'analytics') return 'overview';
  if (tab === 'audit') return 'settings';
  return tab || 'overview';
};

const AdminInstitutionDetailPage = ({ defaultTab = 'overview', scopedPortal = false }) => {
  const { institutionId: routeInstId } = useParams();
  const navigate = useNavigate();
  const { rbac, activeInstitutionId } = useAuth();
  const { hasPermission } = usePermission();
  const { isPlatformAdmin, isPlatformSuperAdmin, institutionScopes } = useRole();
  const canPermanentDelete =
    isPlatformSuperAdmin ||
    (isPlatformAdmin &&
      Array.isArray(rbac?.grantedPermissions) &&
      rbac.grantedPermissions.includes(PERMISSIONS.INSTITUTIONS_DELETE) &&
      !(rbac?.revokedPermissions || []).includes(PERMISSIONS.INSTITUTIONS_DELETE));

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
  const [departments, setDepartments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState(null);
  const [renderNowMs] = useState(() => Date.now());

  const [memberEmail, setMemberEmail] = useState('');
  const [memberRole, setMemberRole] = useState('STUDENT');
  const [memberMode, setMemberMode] = useState('INVITED');
  const [memberDeptId, setMemberDeptId] = useState('');
  const [memberBatch, setMemberBatch] = useState('');
  const [roleDrafts, setRoleDrafts] = useState({});
  const [deptDrafts, setDeptDrafts] = useState({});

  const [deptForm, setDeptForm] = useState({ name: '', code: '', description: '', headUserId: '' });
  const [deptBusy, setDeptBusy] = useState(false);
  const [editingDeptId, setEditingDeptId] = useState('');
  const [editingDeptForm, setEditingDeptForm] = useState({ name: '', code: '', description: '', headUserId: '' });

  const [settingsForm, setSettingsForm] = useState({
    name: '',
    institutionType: 'UNIVERSITY',
    website: '',
    description: ''
  });
  const [savingSettings, setSavingSettings] = useState(false);

  const [modalState, setModalState] = useState({ open: false });
  const [modalBusy, setModalBusy] = useState(false);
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
      const [detRes, memRes, deptRes] = await Promise.all([
        adminAPI.getInstitutionDetail(institutionId),
        adminAPI.listInstitutionMembers(institutionId, { limit: 100 }).catch(() => ({ data: { members: [] } })),
        adminAPI
          .listInstitutionDepartments(institutionId, { includeArchived: true })
          .catch(() => ({ data: { departments: [] } }))
      ]);
      const data = detRes.data;
      setDetail(data);
      setMembers(memRes.data?.members || []);
      setDepartments(deptRes.data?.departments || []);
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
    let active = true;
    Promise.resolve().then(() => {
      if (active) loadInstitution();
    });
    return () => {
      active = false;
    };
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
        status: memberMode,
        ...(memberDeptId ? { departmentId: memberDeptId } : {}),
        ...(memberBatch.trim() ? { batch: memberBatch.trim() } : {})
      });
      setToast({ type: 'success', text: `Member ${memberEmail.trim()} added (${memberMode}).` });
      setMemberEmail('');
      setMemberDeptId('');
      setMemberBatch('');
      await loadInstitution();
    } catch (err) {
      setToast({ type: 'error', text: err.message || 'Failed to add member' });
    }
  };

  const handleResendInvite = async (m) => {
    try {
      await adminAPI.resendInstitutionInvitation(institutionId, m._id);
      setToast({ type: 'success', text: `Invitation resent to ${m.userId?.email || 'member'}.` });
      await loadInstitution();
    } catch (err) {
      setToast({ type: 'error', text: err.message || 'Failed to resend invitation' });
    }
  };

  const handleCreateDepartment = async (e) => {
    e.preventDefault();
    setDeptBusy(true);
    try {
      await adminAPI.createInstitutionDepartment(institutionId, {
        name: deptForm.name.trim(),
        code: deptForm.code.trim(),
        description: deptForm.description.trim(),
        headUserId: deptForm.headUserId || null
      });
      setToast({ type: 'success', text: `Department "${deptForm.name.trim()}" created.` });
      setDeptForm({ name: '', code: '', description: '', headUserId: '' });
      await loadInstitution();
    } catch (err) {
      setToast({ type: 'error', text: err.message || 'Failed to create department' });
    } finally {
      setDeptBusy(false);
    }
  };

  const handleSaveDepartmentEdit = async (e) => {
    e.preventDefault();
    if (!editingDeptId) return;
    setDeptBusy(true);
    try {
      await adminAPI.updateInstitutionDepartment(institutionId, editingDeptId, {
        name: editingDeptForm.name.trim(),
        code: editingDeptForm.code.trim(),
        description: editingDeptForm.description.trim(),
        headUserId: editingDeptForm.headUserId || null
      });
      setToast({ type: 'success', text: 'Department updated.' });
      setEditingDeptId('');
      await loadInstitution();
    } catch (err) {
      setToast({ type: 'error', text: err.message || 'Failed to update department' });
    } finally {
      setDeptBusy(false);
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

  const executeConfirmed = async (reason, confirmInstitutionName) => {
    if (!modalState.onExecute) return;
    setModalBusy(true);
    try {
      await modalState.onExecute(reason, confirmInstitutionName);
      const redirectTo = modalState.redirectTo;
      setModalState({ open: false });
      if (redirectTo) {
        navigate(redirectTo, { replace: true });
        return;
      }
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
          {canSuspend && inst.status !== 'SUSPENDED' && (
            <button
              type="button"
              className="adm-btn adm-btn-warning adm-btn-sm"
              onClick={() =>
                setModalState({
                  open: true,
                  title: 'Suspend Institution',
                  message: `Temporarily disable institution access for "${inst.name}"? Institution admins, teachers, students, and placement heads will be blocked from institution-scoped operations, while all institution records, user accounts, memberships, courses, assignments, exams, and audit logs are preserved.`,
                  confirmLabel: 'Suspend Institution',
                  variant: 'warning',
                  requireReason: true,
                  requireAck: true,
                  expectedConfirmText: '',
                  onExecute: async (reason) => {
                    await adminAPI.suspendInstitution(institutionId, { reason, confirm: true });
                    setToast({ type: 'success', text: 'Institution suspended.' });
                  }
                })
              }
            >
              Suspend Institution
            </button>
          )}
          {canSuspend && inst.status === 'SUSPENDED' && (
            <button
              type="button"
              className="adm-btn adm-btn-primary adm-btn-sm"
              onClick={() =>
                setModalState({
                  open: true,
                  title: 'Reactivate Institution',
                  message: `Restore "${inst.name}" to ACTIVE status? Active members will regain institution-scoped access immediately. Individually suspended, withdrawn, or expired invitations will remain unchanged.`,
                  confirmLabel: 'Reactivate Institution',
                  variant: 'primary',
                  requireReason: false,
                  requireAck: true,
                  expectedConfirmText: '',
                  onExecute: async (reason) => {
                    await adminAPI.reactivateInstitution(institutionId, {
                      reason: reason || 'Reactivated by administrator',
                      confirm: true
                    });
                    setToast({ type: 'success', text: 'Institution reactivated.' });
                  }
                })
              }
            >
              Reactivate Institution
            </button>
          )}
          {canPermanentDelete && !scopedPortal && (
            <button
              type="button"
              className="adm-btn adm-btn-danger adm-btn-sm"
              onClick={() =>
                setModalState({
                  open: true,
                  title: 'Permanently Delete Institution',
                  message: `Permanently delete "${inst.name}" and all of its organizational records (departments, courses, assignments, exams, invitations, and memberships for this institution)? This action cannot be undone. All SpaceOne user accounts, personal data, platform roles, memberships in other institutions, and audit logs will be preserved.`,
                  confirmLabel: 'Permanently Delete Institution',
                  variant: 'danger',
                  requireReason: true,
                  requireAck: true,
                  expectedConfirmText: inst.name,
                  confirmTextLabel: `Type "${inst.name}" to confirm permanent deletion *`,
                  redirectTo: '/admin/institutions',
                  onExecute: async (reason, confirmInstitutionName) => {
                    const res = await adminAPI.deleteInstitution(institutionId, {
                      reason,
                      confirm: true,
                      confirmInstitutionName
                    });
                    setToast({ type: 'success', text: res.message || 'Institution permanently deleted.' });
                  }
                })
              }
            >
              Permanently Delete Institution
            </button>
          )}
        </div>
      </div>

      <AdminToast toast={toast} onDismiss={() => setToast(null)} />

      {scopedPortal && (activeTab === 'members' || activeTab === 'departments') && (
        <div className="adm-tabs" role="tablist" style={{ marginBottom: '1rem' }}>
          <Link
            to="/institution-admin/members"
            className={`adm-tab ${activeTab === 'members' ? 'active' : ''}`}
          >
            Members &amp; Invitations
          </Link>
          <Link
            to="/institution-admin/departments"
            className={`adm-tab ${activeTab === 'departments' ? 'active' : ''}`}
          >
            Departments ({departments.filter((d) => d.status === 'ACTIVE').length})
          </Link>
        </div>
      )}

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
                  <Compass size={16} strokeWidth={1.5} />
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
                <option value="PLACEMENT_HEAD">Placement Head</option>
                {isPlatformAdmin && <option value="INSTITUTION_ADMIN">Institution Admin</option>}
              </select>
              <select
                className="adm-select"
                value={memberDeptId}
                onChange={(e) => setMemberDeptId(e.target.value)}
                aria-label="Member department"
              >
                <option value="">No Department</option>
                {departments
                  .filter((d) => d.status === 'ACTIVE')
                  .map((d) => (
                    <option key={d._id} value={d._id}>
                      {d.code} — {d.name}
                    </option>
                  ))}
              </select>
              <input
                type="text"
                className="adm-input"
                style={{ width: '130px' }}
                placeholder="Batch (opt.)"
                value={memberBatch}
                onChange={(e) => setMemberBatch(e.target.value)}
              />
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
                    <th>Department</th>
                    <th>Status</th>
                    <th>{memberFilter === 'INVITED' ? 'Invited / Expiry' : 'Joined'}</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredMembers.map((m) => {
                    const currentDeptId = m.departmentId?._id || m.departmentId || '';
                    const draftDeptId =
                      deptDrafts[m._id] !== undefined ? deptDrafts[m._id] : String(currentDeptId);
                    const draftRole = roleDrafts[m._id] || m.role;
                    const expiry = m.invitationExpiresAt || m.expiresAt;
                    const isExpired = Boolean(
                      m.status === 'INVITED' && expiry && new Date(expiry).getTime() < renderNowMs
                    );
                    const hasRowChanges =
                      draftRole !== m.role || String(draftDeptId) !== String(currentDeptId);

                    return (
                      <tr key={m._id}>
                        <td>
                          <div style={{ fontWeight: 600 }}>{m.userId?.name || 'Unknown'}</div>
                          <div style={{ fontSize: '0.76rem', color: 'var(--adm-text-muted)' }}>
                            {m.userId?.email}
                            {m.batch ? ` • Batch: ${m.batch}` : ''}
                          </div>
                        </td>
                        <td>
                          {canManageMembers ? (
                            <select
                              className="adm-select"
                              value={draftRole}
                              onChange={(e) =>
                                setRoleDrafts((prev) => ({ ...prev, [m._id]: e.target.value }))
                              }
                            >
                              <option value="STUDENT">Student</option>
                              <option value="INSTITUTION_MODERATOR">Moderator</option>
                              <option value="INSTITUTION_TEACHER">Teacher</option>
                              <option value="PLACEMENT_HEAD">Placement Head</option>
                              {(isPlatformAdmin || m.role === 'INSTITUTION_ADMIN') && (
                                <option value="INSTITUTION_ADMIN">Institution Admin</option>
                              )}
                            </select>
                          ) : (
                            <span className="adm-badge adm-badge-accent">{formatRoleLabel(m.role)}</span>
                          )}
                        </td>
                        <td>
                          {canManageMembers ? (
                            <select
                              className="adm-select"
                              value={draftDeptId}
                              onChange={(e) =>
                                setDeptDrafts((prev) => ({ ...prev, [m._id]: e.target.value }))
                              }
                              aria-label={`Department for ${m.userId?.email || 'member'}`}
                            >
                              <option value="">—</option>
                              {departments
                                .filter((d) => d.status === 'ACTIVE' || String(d._id) === String(draftDeptId))
                                .map((d) => (
                                  <option key={d._id} value={d._id}>
                                    {d.code} — {d.name}
                                  </option>
                                ))}
                            </select>
                          ) : (
                            <span>{m.departmentId?.name || '—'}</span>
                          )}
                        </td>
                        <td>
                          <span className={`adm-badge ${statusBadgeClass(m.status)}`}>
                            {formatStatusLabel(m.status)}
                          </span>
                          {isExpired && (
                            <span className="adm-badge adm-badge-danger" style={{ marginLeft: '0.3rem' }}>
                              Expired
                            </span>
                          )}
                        </td>
                        <td>
                          <div>{formatDateTime(m.joinedAt || m.invitedAt || m.createdAt)}</div>
                          {m.status === 'INVITED' && expiry && (
                            <div style={{ fontSize: '0.73rem', color: 'var(--adm-text-muted)' }}>
                              Expires: {formatDateTime(expiry)}
                            </div>
                          )}
                        </td>
                        <td>
                          {canManageMembers && (
                            <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
                              <button
                                type="button"
                                className="adm-btn adm-btn-sm"
                                disabled={!hasRowChanges}
                                onClick={() =>
                                  setModalState({
                                    open: true,
                                    title: 'Confirm Member Update',
                                    message: `Save updated role/department for ${m.userId?.email}?`,
                                    confirmLabel: 'Save Changes',
                                    requireReason: draftRole !== m.role,
                                    onExecute: async (reason) => {
                                      await adminAPI.updateInstitutionMember(institutionId, m._id, {
                                        ...(draftRole !== m.role ? { role: draftRole, confirm: true } : {}),
                                        ...(String(draftDeptId) !== String(currentDeptId)
                                          ? { departmentId: draftDeptId || null }
                                          : {}),
                                        reason
                                      });
                                      setToast({ type: 'success', text: 'Membership updated.' });
                                    }
                                  })
                                }
                              >
                                Save
                              </button>
                              {m.status === 'INVITED' && (
                                <>
                                  <button
                                    type="button"
                                    className="adm-btn adm-btn-sm"
                                    onClick={() => handleResendInvite(m)}
                                  >
                                    Resend Invite
                                  </button>
                                  <button
                                    type="button"
                                    className="adm-btn adm-btn-sm adm-btn-danger"
                                    onClick={() =>
                                      setModalState({
                                        open: true,
                                        title: 'Revoke Pending Invitation',
                                        message: `Revoke the pending invitation for ${m.userId?.email}?`,
                                        confirmLabel: 'Revoke Invitation',
                                        danger: true,
                                        requireReason: false,
                                        onExecute: async (reason) => {
                                          await adminAPI.revokeInstitutionInvitation(institutionId, m._id, reason);
                                          setToast({ type: 'success', text: 'Invitation revoked.' });
                                        }
                                      })
                                    }
                                  >
                                    Revoke
                                  </button>
                                </>
                              )}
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
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {activeTab === 'departments' && (
        <div className="adm-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem', flexWrap: 'wrap', gap: '0.5rem' }}>
            <h3 className="adm-card-title" style={{ margin: 0 }}>
              Institution Departments ({departments.length})
            </h3>
            <span className="adm-badge adm-badge-accent">
              {departments.filter((d) => d.status === 'ACTIVE').length} active
            </span>
          </div>

          {canUpdate && (
            <form onSubmit={handleCreateDepartment} className="adm-toolbar" style={{ alignItems: 'flex-end' }}>
              <input
                type="text"
                required
                minLength={2}
                className="adm-input"
                style={{ minWidth: '180px' }}
                placeholder="Department Name (e.g. Computer Science)"
                value={deptForm.name}
                onChange={(e) => setDeptForm((f) => ({ ...f, name: e.target.value }))}
              />
              <input
                type="text"
                required
                minLength={2}
                maxLength={24}
                className="adm-input"
                style={{ width: '130px', textTransform: 'uppercase' }}
                placeholder="Code (e.g. CSE)"
                value={deptForm.code}
                onChange={(e) => setDeptForm((f) => ({ ...f, code: e.target.value.toUpperCase() }))}
              />
              <select
                className="adm-select"
                value={deptForm.headUserId}
                onChange={(e) => setDeptForm((f) => ({ ...f, headUserId: e.target.value }))}
                aria-label="Department head"
              >
                <option value="">No Head Assigned</option>
                {members
                  .filter((m) => m.status === 'ACTIVE' && m.userId?._id)
                  .map((m) => (
                    <option key={m.userId._id} value={m.userId._id}>
                      {m.userId.name} ({formatRoleLabel(m.role)})
                    </option>
                  ))}
              </select>
              <input
                type="text"
                className="adm-input"
                style={{ minWidth: '180px', flex: '1 1 180px' }}
                placeholder="Short description (optional)"
                value={deptForm.description}
                onChange={(e) => setDeptForm((f) => ({ ...f, description: e.target.value }))}
              />
              <button type="submit" className="adm-btn adm-btn-primary" disabled={deptBusy}>
                {deptBusy ? 'Creating...' : '+ Add Department'}
              </button>
            </form>
          )}

          {editingDeptId && canUpdate && (
            <form
              onSubmit={handleSaveDepartmentEdit}
              style={{
                padding: '0.85rem',
                marginBottom: '0.85rem',
                borderRadius: '8px',
                border: '1px solid var(--color-border)',
                display: 'flex',
                gap: '0.5rem',
                flexWrap: 'wrap',
                alignItems: 'center'
              }}
            >
              <strong style={{ fontSize: '0.84rem' }}>Edit Department:</strong>
              <input
                type="text"
                required
                className="adm-input"
                value={editingDeptForm.name}
                onChange={(e) => setEditingDeptForm((f) => ({ ...f, name: e.target.value }))}
                placeholder="Name"
              />
              <input
                type="text"
                required
                className="adm-input"
                style={{ width: '110px', textTransform: 'uppercase' }}
                value={editingDeptForm.code}
                onChange={(e) => setEditingDeptForm((f) => ({ ...f, code: e.target.value.toUpperCase() }))}
                placeholder="Code"
              />
              <select
                className="adm-select"
                value={editingDeptForm.headUserId}
                onChange={(e) => setEditingDeptForm((f) => ({ ...f, headUserId: e.target.value }))}
              >
                <option value="">No Head Assigned</option>
                {members
                  .filter((m) => m.status === 'ACTIVE' && m.userId?._id)
                  .map((m) => (
                    <option key={m.userId._id} value={m.userId._id}>
                      {m.userId.name} ({formatRoleLabel(m.role)})
                    </option>
                  ))}
              </select>
              <input
                type="text"
                className="adm-input"
                value={editingDeptForm.description}
                onChange={(e) => setEditingDeptForm((f) => ({ ...f, description: e.target.value }))}
                placeholder="Description"
              />
              <button type="submit" className="adm-btn adm-btn-primary adm-btn-sm" disabled={deptBusy}>
                Save
              </button>
              <button type="button" className="adm-btn adm-btn-sm" onClick={() => setEditingDeptId('')}>
                Cancel
              </button>
            </form>
          )}

          {departments.length === 0 ? (
            <div className="adm-empty">
              No departments created yet. Add academic departments such as Computer Science or Electrical Engineering.
            </div>
          ) : (
            <div className="adm-table-wrap">
              <table className="adm-table">
                <thead>
                  <tr>
                    <th>Code</th>
                    <th>Department</th>
                    <th>Head</th>
                    <th>Members</th>
                    <th>Courses</th>
                    <th>Status</th>
                    {canUpdate && <th>Actions</th>}
                  </tr>
                </thead>
                <tbody>
                  {departments.map((d) => (
                    <tr key={d._id}>
                      <td><code>{d.code}</code></td>
                      <td>
                        <div style={{ fontWeight: 600 }}>{d.name}</div>
                        {d.description && (
                          <div style={{ fontSize: '0.75rem', color: 'var(--adm-text-muted)' }}>
                            {d.description}
                          </div>
                        )}
                      </td>
                      <td>{d.headUserId ? `${d.headUserId.name} (${d.headUserId.email})` : '—'}</td>
                      <td>{d.memberCount ?? 0}</td>
                      <td>{d.courseCount ?? 0}</td>
                      <td>
                        <span className={`adm-badge ${statusBadgeClass(d.status)}`}>
                          {formatStatusLabel(d.status)}
                        </span>
                      </td>
                      {canUpdate && (
                        <td>
                          <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
                            <button
                              type="button"
                              className="adm-btn adm-btn-sm"
                              onClick={() => {
                                setEditingDeptId(d._id);
                                setEditingDeptForm({
                                  name: d.name || '',
                                  code: d.code || '',
                                  description: d.description || '',
                                  headUserId: d.headUserId?._id || ''
                                });
                              }}
                            >
                              Edit
                            </button>
                            {d.status === 'ACTIVE' ? (
                              <button
                                type="button"
                                className="adm-btn adm-btn-sm adm-btn-danger"
                                onClick={async () => {
                                  try {
                                    await adminAPI.archiveInstitutionDepartment(institutionId, d._id);
                                    setToast({ type: 'success', text: `Department "${d.name}" archived.` });
                                    await loadInstitution();
                                  } catch (err) {
                                    setToast({ type: 'error', text: err.message });
                                  }
                                }}
                              >
                                Archive
                              </button>
                            ) : (
                              <button
                                type="button"
                                className="adm-btn adm-btn-sm"
                                onClick={async () => {
                                  try {
                                    await adminAPI.updateInstitutionDepartment(institutionId, d._id, {
                                      status: 'ACTIVE'
                                    });
                                    setToast({ type: 'success', text: `Department "${d.name}" restored.` });
                                    await loadInstitution();
                                  } catch (err) {
                                    setToast({ type: 'error', text: err.message });
                                  }
                                }}
                              >
                                Restore
                              </button>
                            )}
                          </div>
                        </td>
                      )}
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

      <AdminConfirmModal
        open={modalState.open}
        title={modalState.title}
        message={modalState.message}
        confirmLabel={modalState.confirmLabel}
        variant={modalState.variant}
        danger={modalState.danger || modalState.variant === 'danger'}
        requireReason={modalState.requireReason}
        requireAck={modalState.requireAck}
        expectedConfirmText={modalState.expectedConfirmText}
        confirmTextLabel={modalState.confirmTextLabel}
        loading={modalBusy}
        onConfirm={executeConfirmed}
        onCancel={() => setModalState({ open: false })}
      />
    </div>
  );
};

export default AdminInstitutionDetailPage;
