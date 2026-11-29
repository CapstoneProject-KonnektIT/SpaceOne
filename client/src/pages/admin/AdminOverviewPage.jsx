import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { adminAPI } from '../../services/api';
import {
  AdminMiniBarChart,
  AdminSkeleton,
  AdminStatCard,
  AdminToast,
  formatDateTime,
  statusBadgeClass
} from '../../components/admin/AdminUI';

const AdminOverviewPage = () => {
  const [days, setDays] = useState(30);
  const [refreshTick, setRefreshTick] = useState(0);
  const [overview, setOverview] = useState(null);
  const [activity, setActivity] = useState(null);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState(null);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      adminAPI.getDashboardOverview({ days }),
      adminAPI.getDashboardActivity({ days })
    ])
      .then(([ovRes, actRes]) => {
        if (cancelled) return;
        setOverview(ovRes.data);
        setActivity(actRes.data);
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

  const pendingVerifications =
    (overview?.institutions?.pendingVerification || 0) +
    (overview?.institutions?.pendingDocuments || 0);

  return (
    <div>
      <div className="adm-page-header">
        <div>
          <h1 className="adm-page-title">Platform Dashboard</h1>
          <p className="adm-page-sub">
            Live platform summary for the last {days} days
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
            {loading ? 'Refreshing...' : 'Refresh'}
          </button>
        </div>
      </div>

      <AdminToast toast={toast} onDismiss={() => setToast(null)} />

      {loading && !overview ? (
        <AdminSkeleton rows={6} />
      ) : overview ? (
        <>
          <div className="adm-stat-grid">
            <AdminStatCard
              label="Total Users"
              value={overview.users.total}
              subtitle={`+${overview.users.newInWindow ?? 0} in last ${days}d`}
            />
            <AdminStatCard
              label="Active Users"
              value={overview.users.active}
              subtitle={`${overview.users.suspended} suspended • ${overview.users.verifiedEmail} verified`}
              tone={overview.users.suspended > 0 ? 'warn' : 'success'}
            />
            <AdminStatCard
              label="Total Institutions"
              value={overview.institutions.total}
              subtitle={`${overview.institutions.active} active`}
            />
            <AdminStatCard
              label="Active Courses"
              value={overview.learning.courses}
              subtitle={`${overview.learning.enrollments} enrollments (+${overview.learning.enrollmentsInWindow ?? 0})`}
            />
            <AdminStatCard
              label="Total Assessments"
              value={overview.learning.exams}
              subtitle={`${overview.learning.assessmentAttempts} attempts`}
            />
            <AdminStatCard
              label="Coding Submissions"
              value={overview.coding.submissions}
              subtitle={`${overview.coding.publishedProblems} published problems (+${overview.coding.submissionsInWindow ?? 0})`}
            />
            <AdminStatCard
              label="Pending Verifications"
              value={pendingVerifications}
              subtitle={`${overview.institutions.pendingVerification} institutions • ${overview.institutions.pendingDocuments} docs`}
              tone={pendingVerifications > 0 ? 'warn' : 'success'}
            />
            <AdminStatCard
              label={`Security Events (${days}d)`}
              value={overview.security.recentSecurityEvents ?? overview.security.recentSecurityEvents7d ?? 0}
              subtitle={`${overview.security.activeSessions} active sessions`}
              tone={(overview.security.tokenReuseAlerts ?? 0) > 0 ? 'danger' : 'default'}
            />
          </div>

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

          <div className="adm-card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.6rem' }}>
              <h3 className="adm-card-title" style={{ margin: 0 }}>Recent Administrative Activity</h3>
              <Link to="/admin/audit-logs" className="adm-btn adm-btn-sm">View Audit Logs</Link>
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
                        <td><code>{log.action}</code></td>
                        <td>{log.actorId?.email || 'System'}</td>
                        <td>{log.targetUserId?.email || log.institutionId?.name || '—'}</td>
                        <td>
                          <span className={`adm-badge ${statusBadgeClass(log.status)}`}>
                            {log.status}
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
