import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { adminAPI } from '../../services/api';
import { usePermission } from '../../hooks/usePermission';
import { PERMISSIONS } from '../../constants/rbac';
import PaginationBar from '../../components/ui/PaginationBar';
import {
  formatAuditAction,
  formatStatusLabel,
  formatUserAgent
} from '../../utils/formatters';
import { AdminConfirmModal, AdminSkeleton, AdminStatCard, AdminToast } from '../../components/admin/AdminUI';
import { formatDateTime, statusBadgeClass } from '../../utils/adminFormatters';

export const AdminSecurityPage = () => {
  const [data, setData] = useState(null);
  const [category, setCategory] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [reloadKey, setReloadKey] = useState(0);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        const res = await adminAPI.listSecurityEvents({ category, status, page, limit: 30 });
        if (!cancelled) setData(res.data);
      } catch (err) {
        if (!cancelled) {
          setToast({ type: 'error', text: err.message || 'Failed to load security events' });
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [category, status, page, reloadKey]);

  const meta = data?.meta || { page, pages: 1, total: (data?.events || []).length };

  return (
    <div>
      <div className="adm-page-header">
        <div>
          <h1 className="adm-page-title">Security Events &amp; Threat Telemetry</h1>
          <p className="adm-page-sub">
            Authentication failures, role changes, suspensions, session revocations, and token reuse alerts
          </p>
        </div>
        <Link to="/admin/sessions" className="adm-btn">Active Sessions →</Link>
      </div>

      <AdminToast toast={toast} onDismiss={() => setToast(null)} />

      {data?.summary && (
        <div className="adm-stat-grid">
          <AdminStatCard label="Failed Logins (7d)" value={data.summary.failedLogins7d} tone={data.summary.failedLogins7d > 0 ? 'warn' : 'success'} />
          <AdminStatCard label="Account Status Changes (7d)" value={data.summary.accountStatusChanges7d} />
          <AdminStatCard label="Role Changes (7d)" value={data.summary.roleChanges7d} />
          <AdminStatCard label="Session Revocations (7d)" value={data.summary.sessionRevocations7d} />
          <AdminStatCard label="Active Sessions" value={data.summary.activeSessions} />
          <AdminStatCard label="Token Reuse Alerts" value={data.summary.tokenReuseAlertsCount} tone={data.summary.tokenReuseAlertsCount > 0 ? 'danger' : 'success'} />
        </div>
      )}

      {(data?.reuseAlerts || []).length > 0 && (
        <div className="adm-card">
          <h3 className="adm-card-title">Refresh-Token Reuse Detection Alerts</h3>
          <div className="adm-table-wrap">
            <table className="adm-table">
              <thead>
                <tr>
                  <th>User</th>
                  <th>IP</th>
                  <th>Reason</th>
                  <th>Detected</th>
                </tr>
              </thead>
              <tbody>
                {data.reuseAlerts.map((r) => (
                  <tr key={r._id}>
                    <td>{r.userId?.email || '—'}</td>
                    <td>{r.ipAddress || '—'}</td>
                    <td><span className="adm-badge adm-badge-danger">{formatStatusLabel(r.revokedReason)}</span></td>
                    <td>{formatDateTime(r.updatedAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <div className="adm-card">
        <div className="adm-toolbar">
          <select
            className="adm-select"
            aria-label="Filter security category"
            value={category}
            onChange={(e) => {
              setCategory(e.target.value);
              setPage(1);
            }}
          >
            <option value="">All Security Categories</option>
            <option value="failed_logins">Failed Logins</option>
            <option value="role_changes">Role Changes</option>
            <option value="suspensions">Account Suspensions</option>
            <option value="sessions">Session Revocations</option>
            <option value="oauth">OAuth Activity</option>
          </select>
          <select
            className="adm-select"
            aria-label="Filter security result"
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setPage(1);
            }}
          >
            <option value="">All Results</option>
            <option value="SUCCESS">Success</option>
            <option value="FAILURE">Failure</option>
          </select>
          <button type="button" className="adm-btn" onClick={() => setReloadKey((k) => k + 1)}>
            Refresh
          </button>
        </div>

        {loading ? (
          <AdminSkeleton rows={5} />
        ) : (data?.events || []).length === 0 ? (
          <div className="adm-empty">No recorded security events matched the filter.</div>
        ) : (
          <>
            <div className="adm-table-wrap">
              <table className="adm-table">
                <thead>
                  <tr>
                    <th>Action</th>
                    <th>Actor</th>
                    <th>Target</th>
                    <th>Result</th>
                    <th>IP</th>
                    <th>Timestamp</th>
                  </tr>
                </thead>
                <tbody>
                  {data.events.map((ev) => (
                    <tr key={ev._id}>
                      <td>{formatAuditAction(ev.action)}</td>
                      <td>{ev.actorId?.email || 'System'}</td>
                      <td>{ev.targetUserId?.email || '—'}</td>
                      <td><span className={`adm-badge ${statusBadgeClass(ev.status)}`}>{formatStatusLabel(ev.status)}</span></td>
                      <td>{ev.ipAddress || '—'}</td>
                      <td>{formatDateTime(ev.createdAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <PaginationBar
              variant="admin"
              page={meta.page}
              pages={meta.pages}
              total={meta.total}
              onPageChange={setPage}
            />
          </>
        )}
      </div>
    </div>
  );
};

export const AdminSessionsPage = () => {
  const { hasPermission } = usePermission();
  const canRevokeSessions = hasPermission(PERMISSIONS.SECURITY_REVOKE_SESSIONS);

  const [sessions, setSessions] = useState([]);
  const [meta, setMeta] = useState({ page: 1, pages: 1, total: 0 });
  const [status, setStatus] = useState('active');
  const [page, setPage] = useState(1);
  const [reloadKey, setReloadKey] = useState(0);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState(null);
  const [revokeTarget, setRevokeTarget] = useState(null);
  const [revoking, setRevoking] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        const res = await adminAPI.listSessions({ status, page, limit: 30 });
        if (!cancelled) {
          setSessions(res.data?.sessions || []);
          setMeta(res.data?.meta || { page, pages: 1, total: 0 });
        }
      } catch (err) {
        if (!cancelled) {
          setToast({ type: 'error', text: err.message || 'Failed to load sessions' });
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [status, page, reloadKey]);

  const handleConfirmRevoke = async (reason) => {
    if (!revokeTarget) return;
    const uid = revokeTarget.userId?._id || revokeTarget.userId;
    if (!uid) return;
    setRevoking(true);
    try {
      await adminAPI.revokeUserSession(uid, revokeTarget._id, reason || 'Revoked via Sessions Console');
      setToast({ type: 'success', text: 'Refresh session revoked.' });
      setRevokeTarget(null);
      setReloadKey((k) => k + 1);
    } catch (err) {
      setToast({ type: 'error', text: err.message || 'Failed to revoke session' });
    } finally {
      setRevoking(false);
    }
  };

  return (
    <div>
      <div className="adm-page-header">
        <div>
          <h1 className="adm-page-title">Active &amp; Historical Sessions</h1>
          <p className="adm-page-sub">
            Inspect active sessions and revoke compromised sessions
          </p>
        </div>
        <span className="adm-badge adm-badge-accent">{meta.total} sessions</span>
      </div>

      <AdminToast toast={toast} onDismiss={() => setToast(null)} />

      <div className="adm-card">
        <div className="adm-toolbar">
          <select
            className="adm-select"
            aria-label="Filter sessions by status"
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setPage(1);
            }}
          >
            <option value="active">Active Sessions</option>
            <option value="revoked">Revoked Sessions</option>
            <option value="all">All Sessions</option>
          </select>
          <button type="button" className="adm-btn" onClick={() => setReloadKey((k) => k + 1)}>
            Refresh
          </button>
        </div>

        {loading ? (
          <AdminSkeleton rows={5} />
        ) : sessions.length === 0 ? (
          <div className="adm-empty">No sessions found for this filter.</div>
        ) : (
          <>
            <div className="adm-table-wrap">
              <table className="adm-table">
                <thead>
                  <tr>
                    <th>User</th>
                    <th>Status</th>
                    <th>IP / Device</th>
                    <th>Created</th>
                    <th>Expires</th>
                    {canRevokeSessions && <th>Action</th>}
                  </tr>
                </thead>
                <tbody>
                  {sessions.map((s) => (
                    <tr key={s._id}>
                      <td>
                        {s.userId ? (
                          <Link to={`/admin/users/${s.userId._id}`}>{s.userId.email}</Link>
                        ) : '—'}
                      </td>
                      <td>
                        <span className={`adm-badge ${s.isRevoked ? 'adm-badge-danger' : 'adm-badge-success'}`}>
                          {s.isRevoked ? `Revoked${s.revokedReason ? ` (${formatStatusLabel(s.revokedReason)})` : ''}` : 'Active'}
                        </span>
                      </td>
                      <td style={{ fontSize: '0.78rem', maxWidth: '280px' }}>
                        <div style={{ fontWeight: 500 }}>{formatUserAgent(s.userAgent)}</div>
                        <div style={{ color: 'var(--adm-text-muted)' }}>
                          {s.ipAddress || '—'}
                        </div>
                      </td>
                      <td>{formatDateTime(s.createdAt)}</td>
                      <td>{formatDateTime(s.expiresAt)}</td>
                      {canRevokeSessions && (
                        <td>
                          {!s.isRevoked && (
                            <button
                              type="button"
                              className="adm-btn adm-btn-sm adm-btn-danger"
                              onClick={() => setRevokeTarget(s)}
                            >
                              Revoke
                            </button>
                          )}
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <PaginationBar
              variant="admin"
              page={meta.page}
              pages={meta.pages}
              total={meta.total}
              onPageChange={setPage}
            />
          </>
        )}
      </div>

      <AdminConfirmModal
        open={Boolean(revokeTarget)}
        title="Revoke User Session"
        message={`Immediately sign out ${revokeTarget?.userId?.email || 'this user'} from this session?`}
        confirmLabel="Revoke Session"
        danger
        loading={revoking}
        onConfirm={handleConfirmRevoke}
        onCancel={() => setRevokeTarget(null)}
      />
    </div>
  );
};
