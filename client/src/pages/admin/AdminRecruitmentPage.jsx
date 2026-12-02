import { useEffect, useState } from 'react';
import { Briefcase, Building2, Shield, Settings } from 'lucide-react';
import { adminRecruitmentAPI } from '../../services/api';
import { usePermission } from '../../hooks/usePermission';
import { PERMISSIONS } from '../../constants/rbac';
import {
  AdminStatCard,
  AdminToast,
  AdminSkeleton,
  statusBadgeClass
} from '../../components/admin/AdminUI';
import ConfirmDialog from '../../components/ui/ConfirmDialog';
import { formatDate, formatStatusLabel } from '../../utils/formatters';

const AdminRecruitmentPage = () => {
  const { hasPermission } = usePermission();
  const canManage = hasPermission(PERMISSIONS.RECRUITMENT_ADMIN_MANAGE);

  const [tab, setTab] = useState('organizations'); // organizations | opportunities | audit | settings
  const [overview, setOverview] = useState(null);
  const [organizations, setOrganizations] = useState([]);
  const [opportunities, setOpportunities] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);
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

  const loadAll = async ({ nextOrgStatus = orgFilter, nextReported = reportedOnly } = {}) => {
    const [ovRes, orgRes, oppRes, logRes, setRes] = await Promise.all([
      adminRecruitmentAPI.getOverview(),
      adminRecruitmentAPI.listOrganizations({ status: nextOrgStatus }),
      adminRecruitmentAPI.listOpportunities({ reportedOnly: nextReported ? 'true' : '' }),
      adminRecruitmentAPI.listAuditLogs({ limit: 30 }),
      adminRecruitmentAPI.getSettings()
    ]);
    if (ovRes.success) setOverview(ovRes.data);
    if (orgRes.success) setOrganizations(orgRes.data?.organizations || []);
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
      } else if (confirmAction.kind === 'opp') {
        await adminRecruitmentAPI.moderateOpportunity(confirmAction.target._id, {
          action: confirmAction.action
        });
        setToast({ type: 'success', message: `Opportunity action (${confirmAction.action}) applied.` });
      }
      setConfirmAction(null);
      await loadAll();
    } catch (err) {
      setToast({ type: 'error', message: err.message || 'Moderation failed.' });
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
          <div className="adm-toolbar">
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
          </div>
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
                              onClick={() => setConfirmAction({ kind: 'org', target: org, status: 'SUSPENDED' })}
                            >
                              Suspend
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
            : `Apply "${confirmAction?.action}" to "${confirmAction?.target?.title}"?`
        }
        confirmLabel="Confirm"
        danger={confirmAction?.status === 'SUSPENDED' || confirmAction?.action === 'CLOSE'}
        onConfirm={executeConfirmedAction}
        onCancel={() => setConfirmAction(null)}
      />
    </div>
  );
};

export default AdminRecruitmentPage;
