import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { adminAPI } from '../../services/api';
import {
  AdminSkeleton,
  AdminStatCard,
  AdminToast,
  formatDateTime,
  statusBadgeClass
} from '../../components/admin/AdminUI';

export const AdminSecurityPage = () => {
  const [data, setData] = useState(null);
  const [category, setCategory] = useState('');
  const [status, setStatus] = useState('');
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminAPI.listSecurityEvents({ category, status, limit: 40 });
      setData(res.data);
    } catch (err) {
      setToast({ type: 'error', text: err.message || 'Failed to load security events' });
    } finally {
      setLoading(false);
    }
  }, [category, status]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div>
      <div className="adm-page-header">
        <div>
          <h1 className="adm-page-title">Security Events &amp; Threat Telemetry</h1>
          <p className="adm-page-sub">
            Real authentication failures, role changes, suspensions, session revocations, and refresh-token reuse alerts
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
                  <th>Family</th>
                  <th>IP</th>
                  <th>Reason</th>
                  <th>Detected</th>
                </tr>
              </thead>
              <tbody>
                {data.reuseAlerts.map((r) => (
                  <tr key={r._id}>
                    <td>{r.userId?.email || '—'}</td>
                    <td><code>{String(r.family || '').slice(0, 12)}</code></td>
                    <td>{r.ipAddress || '—'}</td>
                    <td><span className="adm-badge adm-badge-danger">{r.revokedReason}</span></td>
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
          <select className="adm-select" value={category} onChange={(e) => setCategory(e.target.value)}>
            <option value="">All Security Categories</option>
            <option value="failed_logins">Failed Logins</option>
            <option value="role_changes">Role Changes</option>
            <option value="suspensions">Account Suspensions</option>
            <option value="sessions">Session Revocations</option>
            <option value="oauth">OAuth Activity</option>
          </select>
          <select className="adm-select" value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">All Results</option>
            <option value="SUCCESS">SUCCESS</option>
            <option value="FAILURE">FAILURE</option>
          </select>
          <button type="button" className="adm-btn" onClick={load}>Refresh</button>
        </div>

        {loading ? (
          <AdminSkeleton rows={5} />
        ) : (data?.events || []).length === 0 ? (
          <div className="adm-empty">No recorded security events matched the filter.</div>
        ) : (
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
                    <td><code>{ev.action}</code></td>
                    <td>{ev.actorId?.email || 'System'}</td>
                    <td>{ev.targetUserId?.email || '—'}</td>
                    <td><span className={`adm-badge ${statusBadgeClass(ev.status)}`}>{ev.status}</span></td>
                    <td>{ev.ipAddress || '—'}</td>
                    <td>{formatDateTime(ev.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

export const AdminSessionsPage = () => {
  const [sessions, setSessions] = useState([]);
  const [meta, setMeta] = useState({ page: 1, pages: 1, total: 0 });
  const [status, setStatus] = useState('active');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminAPI.listSessions({ status, page, limit: 30 });
      setSessions(res.data?.sessions || []);
      setMeta(res.data?.meta || { page: 1, pages: 1, total: 0 });
    } catch (err) {
      setToast({ type: 'error', text: err.message || 'Failed to load sessions' });
    } finally {
      setLoading(false);
    }
  }, [status, page]);

  useEffect(() => {
    load();
  }, [load]);

  const handleRevoke = async (session) => {
    const uid = session.userId?._id || session.userId;
    if (!uid) return;
    try {
      await adminAPI.revokeUserSession(uid, session._id, 'Revoked via Sessions Console');
      setToast({ type: 'success', text: 'Refresh session revoked in MongoDB.' });
      await load();
    } catch (err) {
      setToast({ type: 'error', text: err.message || 'Failed to revoke session' });
    }
  };

  return (
    <div>
      <div className="adm-page-header">
        <div>
          <h1 className="adm-page-title">Active &amp; Historical Sessions</h1>
          <p className="adm-page-sub">
            Inspect RefreshSession metadata and revoke compromised sessions (raw tokens &amp; hashes are never exposed)
          </p>
        </div>
        <span className="adm-badge adm-badge-accent">{meta.total} sessions</span>
      </div>

      <AdminToast toast={toast} onDismiss={() => setToast(null)} />

      <div className="adm-card">
        <div className="adm-toolbar">
          <select
            className="adm-select"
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
          <button type="button" className="adm-btn" onClick={load}>Refresh</button>
        </div>

        {loading ? (
          <AdminSkeleton rows={5} />
        ) : sessions.length === 0 ? (
          <div className="adm-empty">No sessions found for this filter.</div>
        ) : (
          <div className="adm-table-wrap">
            <table className="adm-table">
              <thead>
                <tr>
                  <th>User</th>
                  <th>Status</th>
                  <th>IP / Agent</th>
                  <th>Created</th>
                  <th>Expires</th>
                  <th>Action</th>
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
                        {s.isRevoked ? `Revoked (${s.revokedReason || 'n/a'})` : 'Active'}
                      </span>
                    </td>
                    <td style={{ fontSize: '0.76rem', maxWidth: '280px' }}>
                      <div>{s.ipAddress || '—'}</div>
                      <div style={{ color: 'var(--adm-text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {s.userAgent || '—'}
                      </div>
                    </td>
                    <td>{formatDateTime(s.createdAt)}</td>
                    <td>{formatDateTime(s.expiresAt)}</td>
                    <td>
                      {!s.isRevoked && (
                        <button type="button" className="adm-btn adm-btn-sm adm-btn-danger" onClick={() => handleRevoke(s)}>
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
    </div>
  );
};
