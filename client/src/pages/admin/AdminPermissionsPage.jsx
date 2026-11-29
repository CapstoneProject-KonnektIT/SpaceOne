import { useCallback, useEffect, useState } from 'react';
import { adminAPI } from '../../services/api';
import { AdminSkeleton, AdminToast } from '../../components/admin/AdminUI';

const AdminPermissionsPage = () => {
  const [permissions, setPermissions] = useState([]);
  const [modules, setModules] = useState([]);
  const [matrix, setMatrix] = useState(null);
  const [viewMode, setViewMode] = useState('explorer');
  const [filters, setFilters] = useState({ q: '', module: '', scope: '', sensitivity: '' });
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState(null);

  const loadPermissions = useCallback(async (params) => {
    setLoading(true);
    try {
      const [permRes, matrixRes] = await Promise.all([
        adminAPI.listPermissions(params),
        adminAPI.getPermissionMatrix()
      ]);
      setPermissions(permRes.data?.permissions || []);
      setModules(permRes.data?.modules || []);
      setMatrix(matrixRes.data || null);
    } catch (err) {
      setToast({ type: 'error', text: err.message || 'Failed to load permission registry' });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPermissions(filters);
  }, [filters, loadPermissions]);

  const roleKeys = matrix ? Object.keys(matrix.rolePermissions || {}) : [];

  return (
    <div>
      <div className="adm-page-header">
        <div>
          <h1 className="adm-page-title">Permission Registry &amp; Explorer</h1>
          <p className="adm-page-sub">
            Centralized permission governance catalog, backend endpoint mapping, and role matrix
          </p>
        </div>
        <div style={{ display: 'flex', gap: '0.4rem' }}>
          <button
            type="button"
            className={`adm-btn ${viewMode === 'explorer' ? 'adm-btn-primary' : ''}`}
            onClick={() => setViewMode('explorer')}
          >
            Explorer ({permissions.length})
          </button>
          <button
            type="button"
            className={`adm-btn ${viewMode === 'matrix' ? 'adm-btn-primary' : ''}`}
            onClick={() => setViewMode('matrix')}
          >
            Role Matrix
          </button>
        </div>
      </div>

      <AdminToast toast={toast} onDismiss={() => setToast(null)} />

      <div className="adm-card">
        <div className="adm-toolbar">
          <input
            className="adm-input"
            style={{ minWidth: '220px', flex: '1 1 220px' }}
            placeholder="Search permission key, label, or description..."
            value={filters.q}
            onChange={(e) => setFilters((f) => ({ ...f, q: e.target.value }))}
          />
          <select
            className="adm-select"
            value={filters.module}
            onChange={(e) => setFilters((f) => ({ ...f, module: e.target.value }))}
            aria-label="Filter by module"
          >
            <option value="">All Modules</option>
            {modules.map((m) => (
              <option key={m} value={m}>{m}</option>
            ))}
          </select>
          <select
            className="adm-select"
            value={filters.scope}
            onChange={(e) => setFilters((f) => ({ ...f, scope: e.target.value }))}
            aria-label="Filter by scope"
          >
            <option value="">All Scopes</option>
            <option value="platform">Platform</option>
            <option value="institution">Institution</option>
            <option value="both">Both</option>
          </select>
          <select
            className="adm-select"
            value={filters.sensitivity}
            onChange={(e) => setFilters((f) => ({ ...f, sensitivity: e.target.value }))}
            aria-label="Filter by sensitivity"
          >
            <option value="">All Sensitivities</option>
            <option value="low">Low</option>
            <option value="medium">Medium</option>
            <option value="high">High</option>
            <option value="critical">Critical</option>
          </select>
        </div>

        {loading ? (
          <AdminSkeleton rows={6} />
        ) : viewMode === 'explorer' ? (
          permissions.length === 0 ? (
            <div className="adm-empty">No permissions matched the filter criteria.</div>
          ) : (
            <div className="adm-table-wrap">
              <table className="adm-table">
                <thead>
                  <tr>
                    <th>Permission</th>
                    <th>Module</th>
                    <th>Sensitivity / Scope</th>
                    <th>Predefined Roles</th>
                    <th>Backend Operations</th>
                  </tr>
                </thead>
                <tbody>
                  {permissions.map((perm) => (
                    <tr key={perm.key}>
                      <td>
                        <div style={{ fontWeight: 600 }}>{perm.label}</div>
                        <code style={{ fontSize: '0.75rem' }}>{perm.key}</code>
                        <div style={{ fontSize: '0.76rem', color: 'var(--adm-text-muted)', marginTop: '2px' }}>
                          {perm.description}
                        </div>
                      </td>
                      <td><span className="adm-badge">{perm.module}</span></td>
                      <td>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                          <span
                            className={`adm-badge ${
                              perm.sensitivity === 'critical'
                                ? 'adm-badge-danger'
                                : perm.sensitivity === 'high'
                                ? 'adm-badge-warn'
                                : ''
                            }`}
                          >
                            {perm.sensitivity}
                          </span>
                          <span style={{ fontSize: '0.74rem', color: 'var(--adm-text-muted)' }}>
                            {perm.scope}
                            {perm.platformAdminOnly ? ' • Platform Admin only' : ''}
                          </span>
                        </div>
                      </td>
                      <td>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px' }}>
                          {(perm.roles || []).map((r) => (
                            <span key={r} className="adm-badge adm-badge-accent">{r}</span>
                          ))}
                        </div>
                      </td>
                      <td style={{ fontSize: '0.74rem', maxWidth: '280px' }}>
                        {(perm.usedBy || []).length > 0
                          ? perm.usedBy.map((u) => <div key={u}><code>{u}</code></div>)
                          : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : (
          <div className="adm-table-wrap">
            <table className="adm-table">
              <thead>
                <tr>
                  <th>Permission Key</th>
                  {roleKeys.map((rk) => (
                    <th key={rk}>{rk}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {permissions.map((perm) => (
                  <tr key={perm.key}>
                    <td><code>{perm.key}</code></td>
                    {roleKeys.map((rk) => {
                      const granted = (matrix?.rolePermissions?.[rk] || []).includes(perm.key);
                      return (
                        <td key={rk} style={{ textAlign: 'center' }}>
                          {granted ? (
                            <span className="adm-badge adm-badge-success">✓</span>
                          ) : (
                            <span style={{ color: 'var(--adm-text-muted)' }}>—</span>
                          )}
                        </td>
                      );
                    })}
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

export default AdminPermissionsPage;
