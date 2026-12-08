import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Users,
  Building2,
  BookOpen,
  Code2,
  ShieldAlert,
  FileWarning,
  Cpu,
  RefreshCw
} from 'lucide-react';
import { adminAPI } from '../../services/api';
import { formatAuditAction, formatStatusLabel } from '../../utils/formatters';
import { AdminMiniBarChart, AdminSkeleton, AdminStatCard, AdminToast } from '../../components/admin/AdminUI';
import { formatDateTime, statusBadgeClass } from '../../utils/adminFormatters';

const AdminOverviewPage = () => {
  const [days, setDays] = useState(30);
  const [refreshTick, setRefreshTick] = useState(0);
  const [overview, setOverview] = useState(null);
  const [activity, setActivity] = useState(null);
  const [moduleStats, setModuleStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState(null);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      adminAPI.getDashboardOverview({ days }),
      adminAPI.getDashboardActivity({ days }),
      adminAPI.getDashboardModuleStats().catch(() => ({ data: null }))
    ])
      .then(([ovRes, actRes, modRes]) => {
        if (cancelled) return;
        setOverview(ovRes.data);
        setActivity(actRes.data);
        setModuleStats(modRes?.data?.modules || null);
        setToast(null);
      })
      .catch((err) => {
        if (cancelled) return;
        setToast({ type: 'error', text: err.message || 'Failed to load dashboard metrics' });
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [days, refreshTick]);

  const handleDateRangeChange = (nextDays) => {
    setLoading(true);
    setDays(nextDays);
  };

  const handleRefresh = () => {
    setLoading(true);
    setRefreshTick((n) => n + 1);
  };

  const pendingApplications = overview?.institutions?.pendingApplications || 0;
  const pendingVerifications =
    (overview?.institutions?.pendingVerification || 0) +
    (overview?.institutions?.pendingDocuments || 0) +
    pendingApplications;
  const quotaUsage = moduleStats?.coding?.quotaUsage || null;

  return (
    <div>
      <div className="adm-page-header">
        <div>
          <h1 className="adm-page-title">Platform Governance Overview</h1>
          <p className="adm-page-sub">
            Real-time operational health, institutional onboarding, and module metrics ({days}d window)
          </p>
        </div>
        <div className="adm-toolbar" style={{ margin: 0 }}>
          <select
            className="adm-select"
            value={days}
            onChange={(e) => handleDateRangeChange(Number(e.target.value))}
            aria-label="Dashboard date range"
            data-testid="dashboard-date-range"
          >
            <option value={7}>Last 7 days</option>
            <option value={30}>Last 30 days</option>
            <option value={90}>Last 90 days</option>
          </select>
          <button type="button" className="adm-btn" onClick={handleRefresh} disabled={loading}>
            <RefreshCw size={14} />
            <span>{loading ? 'Refreshing...' : 'Refresh'}</span>
          </button>
        </div>
      </div>

      <AdminToast toast={toast} onDismiss={() => setToast(null)} />

      {loading && !overview ? (
        <AdminSkeleton rows={6} />
      ) : overview ? (
        <>
          {/* Primary 4 Stitch KPI Cards */}
          <div className="adm-stat-grid">
            <AdminStatCard
              label="Total Accounts"
              value={overview.users.total}
              subtitle={`${overview.users.active} active • +${overview.users.newInWindow ?? 0} in ${days}d`}
              icon={Users}
            />
            <AdminStatCard
              label="Institutions"
              value={overview.institutions.total}
              subtitle={`${overview.institutions.active} active workspaces`}
              icon={Building2}
            />
            <AdminStatCard
              label="Courses & Exams"
              value={overview.learning.courses}
              subtitle={`${overview.learning.enrollments} enrollments • ${overview.learning.exams} exams`}
              icon={BookOpen}
            />
            <AdminStatCard
              label="Coding Submissions"
              value={overview.coding.submissions}
              subtitle={`${overview.coding.publishedProblems} published problems (+${overview.coding.submissionsInWindow ?? 0})`}
              icon={Code2}
            />
          </div>

          {/* Operational Health & Quota Telemetry */}
          <div className="adm-stat-grid">
            <AdminStatCard
              label="Account Mix"
              value={overview.users.students ?? 0}
              subtitle={`Students • ${overview.users.individualUsers ?? 0} individuals • ${overview.users.recruiters ?? 0} recruiters`}
              icon={Users}
            />
            <AdminStatCard
              label="Pending Applications & Review"
              value={pendingVerifications}
              subtitle={`${pendingApplications} org applications • ${overview.institutions.pendingVerification} orgs • ${overview.institutions.pendingDocuments} docs`}
              tone={pendingVerifications > 0 ? 'warn' : 'success'}
              icon={FileWarning}
            />
            <AdminStatCard
              label={`Security Events (${days}d)`}
              value={overview.security.recentSecurityEvents ?? overview.security.recentSecurityEvents7d ?? 0}
              subtitle={`${overview.security.activeSessions} active sessions • ${overview.users.suspended ?? 0} suspended`}
              tone={(overview.security.tokenReuseAlerts ?? 0) > 0 ? 'danger' : 'default'}
              icon={ShieldAlert}
            />
            <AdminStatCard
              label="Execution & Assessments"
              value={quotaUsage ? `${quotaUsage.monthlyRuns ?? 0} runs` : `${overview.learning.assessmentAttempts} attempts`}
              subtitle={
                quotaUsage
                  ? `${quotaUsage.dailyRuns ?? 0} today • ${overview.learning.assessmentAttempts} exam attempts`
                  : `Across ${overview.learning.exams} exams`
              }
              icon={Cpu}
            />
          </div>

          {/* Daily Trend Charts */}
          <div className="adm-grid-2">
            <AdminMiniBarChart
              title={`User Registrations (${days}d)`}
              series={activity?.trends?.userRegistrations || []}
            />
            <AdminMiniBarChart
              title={`Coding Submissions (${days}d)`}
              series={activity?.trends?.codingSubmissions || []}
            />
          </div>

          {/* Recent Governance Activity */}
          <div className="adm-card">
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: '0.5rem',
                marginBottom: '0.75rem'
              }}
            >
              <h3 className="adm-card-title" style={{ margin: 0 }}>
                Recent Governance Activity
              </h3>
              <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                {pendingApplications > 0 && (
                  <Link to="/admin/organization-applications" className="adm-btn adm-btn-sm adm-btn-primary">
                    Org Applications ({pendingApplications})
                  </Link>
                )}
                {pendingVerifications > 0 && (
                  <Link to="/admin/documents" className="adm-btn adm-btn-sm">
                    Review Documents ({overview?.institutions?.pendingDocuments || 0})
                  </Link>
                )}
                <Link to="/admin/audit-logs" className="adm-btn adm-btn-sm">
                  Full Audit Log
                </Link>
              </div>
            </div>
            {(activity?.recentAdminActivity || []).length === 0 ? (
              <div className="adm-empty">No administrative activity recorded yet.</div>
            ) : (
              <div className="adm-table-wrap">
                <table className="adm-table">
                  <thead>
                    <tr>
                      <th>Action</th>
                      <th>Actor</th>
                      <th>Target</th>
                      <th>Status</th>
                      <th>Time</th>
                    </tr>
                  </thead>
                  <tbody>
                    {activity.recentAdminActivity.slice(0, 8).map((log) => (
                      <tr key={log._id}>
                        <td style={{ fontWeight: 600 }}>{formatAuditAction(log.action)}</td>
                        <td>{log.actorId?.email || 'System'}</td>
                        <td>{log.targetUserId?.email || log.institutionId?.name || '—'}</td>
                        <td>
                          <span className={`adm-badge ${statusBadgeClass(log.status)}`}>
                            {formatStatusLabel(log.status)}
                          </span>
                        </td>
                        <td>{formatDateTime(log.createdAt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      ) : null}
    </div>
  );
};

export default AdminOverviewPage;
