import { useEffect, useState } from 'react';
import { Briefcase, Building2, Shield, Settings, ClipboardCheck, PlusCircle } from 'lucide-react';
import { adminRecruitmentAPI } from '../../services/api';
import { usePermission } from '../../hooks/usePermission';
import { PERMISSIONS } from '../../constants/rbac';
import { AdminStatCard, AdminToast, AdminSkeleton } from '../../components/admin/AdminUI';
import { statusBadgeClass } from '../../utils/adminFormatters';
import ConfirmDialog from '../../components/ui/ConfirmDialog';
import { formatDate, formatStatusLabel } from '../../utils/formatters';

const AdminRecruitmentPage = () => {
  const { hasPermission } = usePermission();
  const canManage = hasPermission(PERMISSIONS.RECRUITMENT_ADMIN_MANAGE);

  const [tab, setTab] = useState('organizations'); // organizations | employerApps | opportunities | audit | settings
  const [overview, setOverview] = useState(null);
  const [organizations, setOrganizations] = useState([]);
  const [employerApps, setEmployerApps] = useState([]);
  const [employerAppFilter, setEmployerAppFilter] = useState('');
  const [opportunities, setOpportunities] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);
  const [createOpen, setCreateOpen] = useState(false);
  const [createForm, setCreateForm] = useState({
    companyName: '',
    officialEmail: '',
    adminName: '',
    adminEmail: '',
    industry: '',
    companySize: '11-50',
    headquarters: '',
    website: '',
    description: ''
  });
  const [actionNote, setActionNote] = useState('');
  const [settings, setSettings] = useState({
    recruitmentEnabled: true,
    recruitmentSettings: {
      requireOpportunityApproval: false,
      aiTalentSearchEnabled: true,
      maxDailyInvitationsPerOrg: 50
    }
  });
  const [orgFilter, setOrgFilter] = useState('');
  const [reportedOnly, setReportedOnly] = useState(false);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState(null);
  const [confirmAction, setConfirmAction] = useState(null);

  const loadAll = async ({
    nextOrgStatus = orgFilter,
    nextReported = reportedOnly,
    nextAppStatus = employerAppFilter
  } = {}) => {
    const [ovRes, orgRes, appRes, oppRes, logRes, setRes] = await Promise.all([
      adminRecruitmentAPI.getOverview(),
      adminRecruitmentAPI.listOrganizations({ status: nextOrgStatus }),
      adminRecruitmentAPI.listEmployerApplications({ status: nextAppStatus }).catch(() => ({ success: false })),
      adminRecruitmentAPI.listOpportunities({ reportedOnly: nextReported ? 'true' : '' }),
      adminRecruitmentAPI.listAuditLogs({ limit: 30 }),
      adminRecruitmentAPI.getSettings()
    ]);
    if (ovRes.success) setOverview(ovRes.data);
    if (orgRes.success) setOrganizations(orgRes.data?.organizations || []);
    if (appRes.success) setEmployerApps(appRes.data?.applications || []);
    if (oppRes.success) setOpportunities(oppRes.data?.opportunities || []);
    if (logRes.success) setAuditLogs(logRes.data?.logs || []);
    if (setRes.success && setRes.data) setSettings(setRes.data);
  };

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        await loadAll();
      } catch (err) {
        if (active) setToast({ type: 'error', message: err.message || 'Unable to load recruitment governance data.' });
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const executeConfirmedAction = async () => {
    if (!confirmAction) return;
    try {
      if (confirmAction.kind === 'org') {
        await adminRecruitmentAPI.reviewVerification(confirmAction.target._id, {
          status: confirmAction.status
        });
        setToast({ type: 'success', message: `Organization marked ${confirmAction.status}.` });
      } else if (confirmAction.kind === 'orgStatus') {
        await adminRecruitmentAPI.setEmployerStatus(
          confirmAction.target._id,
          confirmAction.organizationStatus,
          actionNote
        );
        setToast({
          type: 'success',
          message: `Employer operational status updated to ${confirmAction.organizationStatus}.`
        });
      } else if (confirmAction.kind === 'empApprove') {
        await adminRecruitmentAPI.approveEmployerApplication(confirmAction.target._id, actionNote);
        setToast({ type: 'success', message: 'Direct employer approved and workspace provisioned.' });
      } else if (confirmAction.kind === 'empReject') {
        await adminRecruitmentAPI.rejectEmployerApplication(
          confirmAction.target._id,
          actionNote || 'Did not meet direct employer verification criteria'
        );
        setToast({ type: 'success', message: 'Employer application rejected.' });
      } else if (confirmAction.kind === 'empInfo') {
        await adminRecruitmentAPI.requestEmployerAppInfo(
          confirmAction.target._id,
          actionNote || 'Please share official domain & incorporation details.'
        );
        setToast({ type: 'success', message: 'Additional information requested from employer applicant.' });
      } else if (confirmAction.kind === 'opp') {
        await adminRecruitmentAPI.moderateOpportunity(confirmAction.target._id, {
          action: confirmAction.action
        });
        setToast({ type: 'success', message: `Opportunity action (${confirmAction.action}) applied.` });
      }
      setConfirmAction(null);
      setActionNote('');
      await loadAll();
    } catch (err) {
      setToast({ type: 'error', message: err.message || 'Moderation failed.' });
    }
  };

  const handleCreateEmployer = async (e) => {
    e.preventDefault();
    try {
      await adminRecruitmentAPI.createEmployerDirectly({
        ...createForm,
        organizationType: 'EMPLOYER'
      });
      setCreateOpen(false);
      setCreateForm({
        companyName: '',
        officialEmail: '',
        adminName: '',
        adminEmail: '',
        industry: '',
        companySize: '11-50',
        headquarters: '',
        website: '',
        description: ''
      });
      setToast({ type: 'success', message: 'Direct employer organization created and verified.' });
      await loadAll();
    } catch (err) {
      setToast({ type: 'error', message: err.message || 'Unable to create employer organization.' });
    }
  };

  const handleSaveSettings = async (e) => {
    e.preventDefault();
    try {
      const res = await adminRecruitmentAPI.updateSettings(settings);
      if (res.success && res.data) setSettings(res.data);
      setToast({ type: 'success', message: 'Recruitment platform settings updated.' });
    } catch (err) {
      setToast({ type: 'error', message: err.message || 'Unable to save settings.' });
    }
  };

  return (
    <div>
      <div className="adm-page-header">
        <div>
          <h1 className="adm-page-title">Recruitment Governance</h1>
          <p className="adm-page-sub">
            Verify recruiter organizations, moderate reported opportunities, audit access trails, and configure marketplace policies.
          </p>
        </div>
      </div>

      <AdminToast toast={toast} onDismiss={() => setToast(null)} />

      {overview && (
        <div className="adm-stat-grid">
          <AdminStatCard
            label="Recruiter Orgs"
            value={overview.organizations?.total ?? 0}
            subtitle={`${overview.organizations?.pending ?? 0} pending • ${overview.organizations?.verified ?? 0} verified`}
          />
          <AdminStatCard
            label="Published Roles"
            value={overview.opportunities?.published ?? 0}
            subtitle={`${overview.opportunities?.pendingApproval ?? 0} awaiting approval`}
          />
          <AdminStatCard
            label="Reported Listings"
            value={overview.opportunities?.reported ?? 0}
            tone={(overview.opportunities?.reported ?? 0) > 0 ? 'danger' : undefined}
          />
          <AdminStatCard label="Total Applications" value={overview.applications?.total ?? 0} />
        </div>
      )}

      <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap', marginBottom: '1rem' }}>
        <button type="button" className={`adm-btn ${tab === 'organizations' ? 'adm-btn-primary' : ''}`} onClick={() => setTab('organizations')}>
          <Building2 size={14} /> Organizations
        </button>
        <button type="button" className={`adm-btn ${tab === 'employerApps' ? 'adm-btn-primary' : ''}`} onClick={() => setTab('employerApps')}>
          <ClipboardCheck size={14} /> Employer Applications ({employerApps.length})
        </button>
        <button type="button" className={`adm-btn ${tab === 'opportunities' ? 'adm-btn-primary' : ''}`} onClick={() => setTab('opportunities')}>
          <Briefcase size={14} /> Opportunities &amp; Reports
        </button>
        <button type="button" className={`adm-btn ${tab === 'audit' ? 'adm-btn-primary' : ''}`} onClick={() => setTab('audit')}>
          <Shield size={14} /> Audit Logs
        </button>
        <button type="button" className={`adm-btn ${tab === 'settings' ? 'adm-btn-primary' : ''}`} onClick={() => setTab('settings')}>
          <Settings size={14} /> Policies
        </button>
      </div>

      {loading ? (
        <AdminSkeleton rows={5} />
      ) : tab === 'organizations' ? (
        <div className="adm-card">
          <div className="adm-toolbar" style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem' }}>
            <select
              className="adm-select"
              value={orgFilter}
              onChange={(e) => {
                setOrgFilter(e.target.value);
                loadAll({ nextOrgStatus: e.target.value });
              }}
            >
              <option value="">All Verification States</option>
              <option value="PENDING">Pending</option>
              <option value="VERIFIED">Verified</option>
              <option value="REJECTED">Rejected</option>
              <option value="SUSPENDED">Suspended</option>
            </select>
            {canManage && (
              <button
                type="button"
                className="adm-btn adm-btn-sm adm-btn-primary"
                onClick={() => setCreateOpen((v) => !v)}
              >
                <PlusCircle size={14} /> {createOpen ? 'Cancel Create' : 'Create Direct Employer'}
              </button>
            )}
          </div>

          {createOpen && canManage && (
            <form
              onSubmit={handleCreateEmployer}
              style={{
                padding: '1rem',
                marginBottom: '1rem',
                borderRadius: 8,
                border: '1px solid var(--color-border-subtle)',
                display: 'flex',
                flexDirection: 'column',
                gap: '0.7rem'
              }}
            >
              <strong style={{ fontSize: '0.92rem' }}>Provision Direct Employer Organization</strong>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: '0.6rem' }}>
                <input
                  required
                  className="adm-input"
                  placeholder="Company name *"
                  value={createForm.companyName}
                  onChange={(e) => setCreateForm((p) => ({ ...p, companyName: e.target.value }))}
                />
                <input
                  required
                  type="email"
                  className="adm-input"
                  placeholder="Official corporate email *"
                  value={createForm.officialEmail}
                  onChange={(e) => setCreateForm((p) => ({ ...p, officialEmail: e.target.value }))}
                />
                <input
                  className="adm-input"
                  placeholder="Admin name"
                  value={createForm.adminName}
                  onChange={(e) => setCreateForm((p) => ({ ...p, adminName: e.target.value }))}
                />
                <input
                  type="email"
                  className="adm-input"
                  placeholder="Admin email (defaults to official)"
                  value={createForm.adminEmail}
                  onChange={(e) => setCreateForm((p) => ({ ...p, adminEmail: e.target.value }))}
                />
                <input
                  className="adm-input"
                  placeholder="Industry (e.g. Fintech)"
                  value={createForm.industry}
                  onChange={(e) => setCreateForm((p) => ({ ...p, industry: e.target.value }))}
                />
                <input
                  className="adm-input"
                  placeholder="Headquarters"
                  value={createForm.headquarters}
                  onChange={(e) => setCreateForm((p) => ({ ...p, headquarters: e.target.value }))}
                />
              </div>
              <button type="submit" className="adm-btn adm-btn-sm adm-btn-primary" style={{ alignSelf: 'flex-start' }}>
                Create Verified Employer
              </button>
            </form>
          )}
          <div className="adm-table-wrap">
            <table className="adm-table">
              <thead>
                <tr>
                  <th>Organization</th>
                  <th>Status</th>
                  <th>Domain / Notes</th>
                  <th>Jobs / Members</th>
                  <th>Created</th>
                  {canManage && <th>Review</th>}
                </tr>
              </thead>
              <tbody>
                {organizations.map((org) => (
                  <tr key={org._id}>
                    <td>
                      <strong>{org.companyName}</strong>
                      <div style={{ fontSize: '0.75rem', color: 'var(--adm-text-muted)' }}>
                        {org.industry || org.contactEmail || org.slug}
                      </div>
                    </td>
                    <td>
                      <span className={`adm-badge ${statusBadgeClass(org.verificationStatus)}`}>
                        {formatStatusLabel(org.verificationStatus)}
                      </span>
                    </td>
                    <td>
                      {org.latestVerification?.businessEmailDomain || '—'}
                      {org.latestVerification?.registrationNumber ? ` (${org.latestVerification.registrationNumber})` : ''}
                    </td>
                    <td>{org.opportunityCount ?? 0} / {org.memberCount ?? 0}</td>
                    <td>{formatDate(org.createdAt)}</td>
                    {canManage && (
                      <td>
                        <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
                          {org.verificationStatus !== 'VERIFIED' && (
                            <button
                              type="button"
                              className="adm-btn adm-btn-sm adm-btn-primary"
                              onClick={() => setConfirmAction({ kind: 'org', target: org, status: 'VERIFIED' })}
                            >
                              Approve
                            </button>
                          )}
                          {org.verificationStatus === 'PENDING' && (
                            <button
                              type="button"
                              className="adm-btn adm-btn-sm"
                              onClick={() => setConfirmAction({ kind: 'org', target: org, status: 'REJECTED' })}
                            >
                              Reject
                            </button>
                          )}
                          {org.verificationStatus !== 'SUSPENDED' && (
                            <button
                              type="button"
                              className="adm-btn adm-btn-sm adm-btn-danger"
                              onClick={() => setConfirmAction({ kind: 'orgStatus', target: org, organizationStatus: 'SUSPENDED' })}
                            >
                              Suspend
                            </button>
                          )}
                          {(org.organizationStatus === 'SUSPENDED' || org.verificationStatus === 'SUSPENDED') && (
                            <button
                              type="button"
                              className="adm-btn adm-btn-sm adm-btn-primary"
                              onClick={() => setConfirmAction({ kind: 'orgStatus', target: org, organizationStatus: 'ACTIVE' })}
                            >
                              Reactivate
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
        </div>
      ) : tab === 'employerApps' ? (
        <div className="adm-card">
          <div className="adm-toolbar">
            <select
              className="adm-select"
              value={employerAppFilter}
              onChange={(e) => {
                setEmployerAppFilter(e.target.value);
                loadAll({ nextAppStatus: e.target.value });
              }}
            >
              <option value="">All Employer Applications</option>
              <option value="PENDING">Pending</option>
              <option value="UNDER_REVIEW">Under Review</option>
              <option value="APPROVED">Approved</option>
              <option value="REJECTED">Rejected</option>
            </select>
          </div>
          <div className="adm-table-wrap">
            <table className="adm-table">
              <thead>
                <tr>
                  <th>Company</th>
                  <th>Official Domain &amp; OTP</th>
                  <th>Contact</th>
                  <th>Status</th>
                  <th>Submitted</th>
                  {canManage && <th>Review</th>}
                </tr>
              </thead>
              <tbody>
                {employerApps.length === 0 ? (
                  <tr>
                    <td colSpan={canManage ? 6 : 5} style={{ textAlign: 'center', padding: '1.25rem' }}>
                      No direct employer onboarding applications found.
                    </td>
                  </tr>
                ) : (
                  employerApps.map((app) => (
                    <tr key={app._id}>
                      <td>
                        <strong>{app.organizationName}</strong>
                        <div style={{ fontSize: '0.75rem', color: 'var(--adm-text-muted)' }}>
                          {app.industry || 'Direct Employer'} {app.companySize ? `• ${app.companySize}` : ''}
                        </div>
                      </td>
                      <td>
                        <div>{app.officialDomain || app.officialEmail}</div>
                        <div style={{ fontSize: '0.74rem', color: app.officialEmailVerified ? '#22c55e' : 'var(--adm-text-muted)' }}>
                          {app.officialEmailVerified ? 'Email OTP Verified' : 'Unverified'}
                        </div>
                      </td>
                      <td>
                        <div>{app.contactPersonName}</div>
                        <div style={{ fontSize: '0.75rem', color: 'var(--adm-text-muted)' }}>{app.contactEmail}</div>
                      </td>
                      <td>
                        <span className={`adm-badge ${statusBadgeClass(app.status)}`}>
                          {formatStatusLabel(app.status)}
                        </span>
                      </td>
                      <td>{formatDate(app.createdAt)}</td>
                      {canManage && (
                        <td>
                          <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
                            {app.status === 'PENDING' && (
                              <button
                                type="button"
                                className="adm-btn adm-btn-sm"
                                onClick={async () => {
                                  await adminRecruitmentAPI.startReviewEmployerApplication(app._id);
                                  await loadAll();
                                }}
                              >
                                Review
                              </button>
                            )}
                            {['PENDING', 'UNDER_REVIEW'].includes(app.status) && (
                              <>
                                <button
                                  type="button"
                                  className="adm-btn adm-btn-sm adm-btn-primary"
                                  onClick={() => setConfirmAction({ kind: 'empApprove', target: app })}
                                >
                                  Approve
                                </button>
                                <button
                                  type="button"
                                  className="adm-btn adm-btn-sm"
                                  onClick={() => setConfirmAction({ kind: 'empInfo', target: app })}
                                >
                                  Request Info
                                </button>
                                <button
                                  type="button"
                                  className="adm-btn adm-btn-sm adm-btn-danger"
                                  onClick={() => setConfirmAction({ kind: 'empReject', target: app })}
                                >
                                  Reject
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      )}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : tab === 'opportunities' ? (
        <div className="adm-card">
          <div className="adm-toolbar">
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.84rem' }}>
              <input
                type="checkbox"
                checked={reportedOnly}
                onChange={(e) => {
                  setReportedOnly(e.target.checked);
                  loadAll({ nextReported: e.target.checked });
                }}
              />
              Show reported opportunities only
            </label>
          </div>
          <div className="adm-table-wrap">
            <table className="adm-table">
              <thead>
                <tr>
                  <th>Title</th>
                  <th>Organization</th>
                  <th>Status</th>
                  <th>Open Reports</th>
                  {canManage && <th>Moderation</th>}
                </tr>
              </thead>
              <tbody>
                {opportunities.map((opp) => (
                  <tr key={opp._id}>
                    <td><strong>{opp.title}</strong></td>
                    <td>{opp.organizationId?.companyName || 'Organization'}</td>
                    <td>
                      <span className={`adm-badge ${statusBadgeClass(opp.status)}`}>
                        {formatStatusLabel(opp.status)}
                      </span>
                    </td>
                    <td>{opp.reportedCount ?? 0}</td>
                    {canManage && (
                      <td>
                        <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
                          {opp.status === 'PENDING_APPROVAL' && (
                            <button
                              type="button"
                              className="adm-btn adm-btn-sm adm-btn-primary"
                              onClick={() => setConfirmAction({ kind: 'opp', target: opp, action: 'APPROVE' })}
                            >
                              Approve
                            </button>
                          )}
                          {opp.status === 'PUBLISHED' && (
                            <button
                              type="button"
                              className="adm-btn adm-btn-sm adm-btn-danger"
                              onClick={() => setConfirmAction({ kind: 'opp', target: opp, action: 'CLOSE' })}
                            >
                              Close Listing
                            </button>
                          )}
                          {opp.reportedCount > 0 && (
                            <button
                              type="button"
                              className="adm-btn adm-btn-sm"
                              onClick={() => setConfirmAction({ kind: 'opp', target: opp, action: 'DISMISS_REPORTS' })}
                            >
                              Dismiss Reports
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
        </div>
      ) : tab === 'audit' ? (
        <div className="adm-card">
          <div className="adm-table-wrap">
            <table className="adm-table">
              <thead>
                <tr>
                  <th>Event</th>
                  <th>Actor</th>
                  <th>Status</th>
                  <th>Timestamp</th>
                </tr>
              </thead>
              <tbody>
                {auditLogs.map((log) => (
                  <tr key={log._id}>
                    <td><code>{log.action}</code></td>
                    <td>{log.actorId?.email || log.actorId?.name || 'System'}</td>
                    <td>{log.status}</td>
                    <td>{formatDate(log.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <form className="adm-card" style={{ padding: '1.25rem', maxWidth: 620 }} onSubmit={handleSaveSettings}>
          <h3 style={{ margin: '0 0 0.85rem' }}>Recruitment Marketplace Policies</h3>
          <div className="rec-switch-row">
            <div>
              <strong>Enable Recruitment Marketplace</strong>
              <div style={{ fontSize: '0.8rem', color: 'var(--adm-text-muted)' }}>Platform-wide feature toggle for recruiter &amp; student career modules.</div>
            </div>
            <input
              type="checkbox"
              disabled={!canManage}
              checked={settings.recruitmentEnabled}
              onChange={(e) => setSettings((s) => ({ ...s, recruitmentEnabled: e.target.checked }))}
            />
          </div>
          <div className="rec-switch-row">
            <div>
              <strong>Require Admin Approval Before Opportunity Publishes</strong>
              <div style={{ fontSize: '0.8rem', color: 'var(--adm-text-muted)' }}>Routes newly published opportunities into PENDING_APPROVAL queue first.</div>
            </div>
            <input
              type="checkbox"
              disabled={!canManage}
              checked={Boolean(settings.recruitmentSettings?.requireOpportunityApproval)}
              onChange={(e) =>
                setSettings((s) => ({
                  ...s,
                  recruitmentSettings: {
                    ...s.recruitmentSettings,
                    requireOpportunityApproval: e.target.checked
                  }
                }))
              }
            />
          </div>
          <div className="rec-switch-row">
            <div>
              <strong>Enable AI Talent Intelligence</strong>
              <div style={{ fontSize: '0.8rem', color: 'var(--adm-text-muted)' }}>Controls natural-language talent matching across verified recruiter orgs.</div>
            </div>
            <input
              type="checkbox"
              disabled={!canManage}
              checked={settings.recruitmentSettings?.aiTalentSearchEnabled !== false}
              onChange={(e) =>
                setSettings((s) => ({
                  ...s,
                  recruitmentSettings: {
                    ...s.recruitmentSettings,
                    aiTalentSearchEnabled: e.target.checked
                  }
                }))
              }
            />
          </div>
          {canManage && (
            <button type="submit" className="adm-btn adm-btn-primary" style={{ marginTop: '0.85rem' }}>
              Save Policies
            </button>
          )}
        </form>
      )}

      <ConfirmDialog
        open={Boolean(confirmAction)}
        title="Confirm Governance Action"
        message={
          confirmAction?.kind === 'org'
            ? `Change verification status of "${confirmAction?.target?.companyName}" to ${confirmAction?.status}?`
            : confirmAction?.kind === 'orgStatus'
              ? `Set operational status of "${confirmAction?.target?.companyName}" to ${confirmAction?.organizationStatus}?`
              : confirmAction?.kind === 'empApprove'
                ? `Approve "${confirmAction?.target?.organizationName}" as a verified Direct Employer and provision its Employer Admin workspace?`
                : confirmAction?.kind === 'empReject'
                  ? `Reject employer application for "${confirmAction?.target?.organizationName}"?`
                  : confirmAction?.kind === 'empInfo'
                    ? `Request additional verification info from "${confirmAction?.target?.organizationName}"?`
                    : `Apply "${confirmAction?.action}" to "${confirmAction?.target?.title}"?`
        }
        confirmLabel="Confirm"
        danger={
          confirmAction?.status === 'SUSPENDED' ||
          confirmAction?.organizationStatus === 'SUSPENDED' ||
          confirmAction?.kind === 'empReject' ||
          confirmAction?.action === 'CLOSE'
        }
        onConfirm={executeConfirmedAction}
        onCancel={() => {
          setConfirmAction(null);
          setActionNote('');
        }}
      >
        {['orgStatus', 'empApprove', 'empReject', 'empInfo'].includes(confirmAction?.kind) && (
          <input
            className="adm-input"
            style={{ width: '100%', marginTop: '0.65rem' }}
            placeholder={
              confirmAction?.kind === 'empReject'
                ? 'Rejection reason...'
                : confirmAction?.kind === 'empInfo'
                  ? 'Describe requested documents / verification note...'
                  : 'Optional note / reason...'
            }
            value={actionNote}
            onChange={(e) => setActionNote(e.target.value)}
          />
        )}
      </ConfirmDialog>
    </div>
  );
};

export default AdminRecruitmentPage;
