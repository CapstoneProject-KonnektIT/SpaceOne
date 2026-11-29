import { useEffect, useState } from 'react';
import { adminAPI } from '../../services/api';
import {
  AdminSkeleton,
  AdminToast,
  formatDateTime,
  statusBadgeClass
} from '../../components/admin/AdminUI';

const computeRangeFrom = (rangeKey) => {
  const now = Date.now();
  if (rangeKey === '24h') return new Date(now - 24 * 60 * 60 * 1000).toISOString();
  if (rangeKey === '7d') return new Date(now - 7 * 24 * 60 * 60 * 1000).toISOString();
  if (rangeKey === '30d') return new Date(now - 30 * 24 * 60 * 60 * 1000).toISOString();
  if (rangeKey === '90d') return new Date(now - 90 * 24 * 60 * 60 * 1000).toISOString();
  return '';
};

const AdminAuditLogsPage = () => {
  const [logs, setLogs] = useState([]);
  const [meta, setMeta] = useState({ page: 1, pages: 1, total: 0 });
  const [filters, setFilters] = useState({
    q: '',
    resource: '',
    status: '',
    range: '',
    page: 1,
    limit: 30
  });
  const [selectedLog, setSelectedLog] = useState(null);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState(null);

  useEffect(() => {
    let cancelled = false;
    const params = {
      q: filters.q,
      resource: filters.resource,
      status: filters.status,
      from: computeRangeFrom(filters.range),
      page: filters.page,
      limit: filters.limit
    };
    adminAPI
      .getAuditLogs(params)
      .then((res) => {
        if (cancelled) return;
        setLogs(res.data?.logs || []);
        setMeta(res.data?.meta || { page: 1, pages: 1, total: 0 });
      })
      .catch((err) => {
        if (!cancelled) setToast({ type: 'error', text: err.message || 'Failed to load audit logs' });
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [filters]);

  const updateFilter = (key, value) => {
    setLoading(true);
    setFilters((f) => ({ ...f, [key]: value, page: key === 'page' ? value : 1 }));
  };

  return (
    <div>
      <div className="adm-page-header">
        <div>
          <h1 className="adm-page-title">Audit Logs</h1>
          <p className="adm-page-sub">
            Append-only trail of administrative, identity, RBAC, and security events ({meta.total} total)
          </p>
        </div>
      </div>

      <AdminToast toast={toast} onDismiss={() => setToast(null)} />

      <div className="adm-card">
        <div className="adm-toolbar">
          <input
            className="adm-input"
            style={{ minWidth: '200px', flex: '1 1 200px' }}
            placeholder="Search action or IP..."
            value={filters.q}
            onChange={(e) => updateFilter('q', e.target.value)}
          />
          <select
            className="adm-select"
            value={filters.resource}
            onChange={(e) => updateFilter('resource', e.target.value)}
            aria-label="Filter by resource"
          >
            <option value="">All Resources</option>
            <option value="rbac.">RBAC &amp; Users</option>
            <option value="auth.">Authentication &amp; Sessions</option>
            <option value="institution.">Institutions</option>
            <option value="document.">Documents</option>
            <option value="learning.">Learning</option>
            <option value="assessments.">Assessments</option>
            <option value="coding.">Coding</option>
            <option value="platform.">Platform Settings</option>
          </select>
          <select
            className="adm-select"
            value={filters.status}
            onChange={(e) => updateFilter('status', e.target.value)}
            aria-label="Filter by result"
          >
            <option value="">All Results</option>
            <option value="SUCCESS">Success</option>
            <option value="FAILURE">Failure</option>
          </select>
          <select
            className="adm-select"
            value={filters.range}
            onChange={(e) => updateFilter('range', e.target.value)}
            aria-label="Audit date range"
          >
            <option value="">All time</option>
            <option value="24h">Last 24 hours</option>
            <option value="7d">Last 7 days</option>
            <option value="30d">Last 30 days</option>
            <option value="90d">Last 90 days</option>
          </select>
        </div>

        {loading ? (
          <AdminSkeleton rows={6} />
        ) : logs.length === 0 ? (
          <div className="adm-empty">No audit log entries matched your filters.</div>
        ) : (
          <>
            <div className="adm-table-wrap">
              <table className="adm-table">
                <thead>
                  <tr>
                    <th>Timestamp</th>
                    <th>Action</th>
                    <th>Actor</th>
                    <th>Target</th>
                    <th>Result</th>
                    <th>Details</th>
                  </tr>
                </thead>
                <tbody>
                  {logs.map((log) => (
                    <tr key={log._id}>
                      <td>{formatDateTime(log.createdAt)}</td>
                      <td><code>{log.action}</code></td>
                      <td>{log.actorId?.email || 'System'}</td>
                      <td>{log.targetUserId?.email || log.institutionId?.name || '—'}</td>
                      <td><span className={`adm-badge ${statusBadgeClass(log.status)}`}>{log.status}</span></td>
                      <td>
                        <button
                          type="button"
                          className="adm-btn adm-btn-sm"
                          onClick={() => setSelectedLog(log)}
                        >
                          Inspect
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="adm-pagination">
              <span>Page {meta.page} of {meta.pages} ({meta.total} total)</span>
              <div style={{ display: 'flex', gap: '0.4rem' }}>
                <button
                  type="button"
                  className="adm-btn adm-btn-sm"
                  disabled={meta.page <= 1}
                  onClick={() => updateFilter('page', meta.page - 1)}
                >
                  Previous
                </button>
                <button
                  type="button"
                  className="adm-btn adm-btn-sm"
                  disabled={meta.page >= meta.pages}
                  onClick={() => updateFilter('page', meta.page + 1)}
                >
                  Next
                </button>
              </div>
            </div>
          </>
        )}
      </div>

      {selectedLog && (
        <div className="adm-modal-backdrop" role="dialog" aria-modal="true" aria-label="Audit Entry Details">
          <div className="adm-modal" style={{ maxWidth: '600px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
              <h3 style={{ margin: 0 }}><code>{selectedLog.action}</code></h3>
              <button type="button" className="adm-btn adm-btn-sm" onClick={() => setSelectedLog(null)}>Close</button>
            </div>
            <div style={{ fontSize: '0.8rem', color: 'var(--adm-text-muted)', marginBottom: '0.75rem' }}>
              ID: <code>{selectedLog._id}</code> • IP: {selectedLog.ipAddress || '—'} • {formatDateTime(selectedLog.createdAt)}
            </div>
            <pre
              style={{
                background: 'var(--adm-surface-alt)',
                padding: '0.75rem',
                borderRadius: '8px',
                overflowX: 'auto',
                fontSize: '0.78rem',
                margin: 0
              }}
            >
              {JSON.stringify(selectedLog.metadata || {}, null, 2)}
            </pre>
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminAuditLogsPage;
