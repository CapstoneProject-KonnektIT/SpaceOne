import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { adminAPI } from '../../services/api';
import {
  AdminSkeleton,
  AdminToast,
  formatDateTime,
  statusBadgeClass
} from '../../components/admin/AdminUI';

const AdminMembershipsPage = () => {
  const [memberships, setMemberships] = useState([]);
  const [meta, setMeta] = useState({ page: 1, limit: 20, total: 0, pages: 1 });
  const [filters, setFilters] = useState({ q: '', role: '', status: '', page: 1, limit: 20 });
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState(null);

  const load = useCallback(async (params) => {
    setLoading(true);
    try {
      const res = await adminAPI.listAllMemberships(params);
      setMemberships(res.data?.memberships || []);
      setMeta(res.data?.meta || { page: 1, limit: 20, total: 0, pages: 1 });
    } catch (err) {
      setToast({ type: 'error', text: err.message || 'Failed to load memberships' });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load(filters);
  }, [filters, load]);

  return (
    <div>
      <div className="adm-page-header">
        <div>
          <h1 className="adm-page-title">Institution Memberships</h1>
          <p className="adm-page-sub">Cross-institution membership directory and lifecycle overview</p>
        </div>
        <span className="adm-badge adm-badge-accent">{meta.total} memberships</span>
      </div>

      <AdminToast toast={toast} onDismiss={() => setToast(null)} />

      <div className="adm-card">
        <div className="adm-toolbar">
          <input
            className="adm-input"
            style={{ minWidth: '220px', flex: '1 1 220px' }}
            placeholder="Search by user name or email..."
            value={filters.q}
            onChange={(e) => setFilters((f) => ({ ...f, q: e.target.value, page: 1 }))}
          />
          <select
            className="adm-select"
            value={filters.role}
            onChange={(e) => setFilters((f) => ({ ...f, role: e.target.value, page: 1 }))}
          >
            <option value="">All Roles</option>
            <option value="STUDENT">STUDENT</option>
            <option value="INSTITUTION_MODERATOR">INSTITUTION_MODERATOR</option>
            <option value="INSTITUTION_TEACHER">INSTITUTION_TEACHER</option>
            <option value="INSTITUTION_ADMIN">INSTITUTION_ADMIN</option>
          </select>
          <select
            className="adm-select"
            value={filters.status}
            onChange={(e) => setFilters((f) => ({ ...f, status: e.target.value, page: 1 }))}
          >
            <option value="">All Statuses</option>
            <option value="ACTIVE">ACTIVE</option>
            <option value="INVITED">INVITED</option>
            <option value="SUSPENDED">SUSPENDED</option>
            <option value="COMPLETED">COMPLETED</option>
            <option value="REMOVED">REMOVED</option>
          </select>
        </div>

        {loading ? (
          <AdminSkeleton rows={6} />
        ) : memberships.length === 0 ? (
          <div className="adm-empty">No memberships matched the filters.</div>
        ) : (
          <>
            <div className="adm-table-wrap">
              <table className="adm-table">
                <thead>
                  <tr>
                    <th>User</th>
                    <th>Institution</th>
                    <th>Role</th>
                    <th>Status</th>
                    <th>Updated</th>
                  </tr>
                </thead>
                <tbody>
                  {memberships.map((m) => (
                    <tr key={m._id}>
                      <td>
                        {m.userId ? (
                          <Link to={`/admin/users/${m.userId._id}`}>
                            {m.userId.name} ({m.userId.email})
                          </Link>
                        ) : '—'}
                      </td>
                      <td>
                        {m.institutionId ? (
                          <Link to={`/admin/institutions/${m.institutionId._id}`}>
                            {m.institutionId.name}
                          </Link>
                        ) : '—'}
                      </td>
                      <td><span className="adm-badge adm-badge-accent">{m.role}</span></td>
                      <td><span className={`adm-badge ${statusBadgeClass(m.status)}`}>{m.status}</span></td>
                      <td>{formatDateTime(m.updatedAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="adm-pagination">
              <span>Page {meta.page} of {meta.pages}</span>
              <div style={{ display: 'flex', gap: '0.4rem' }}>
                <button
                  type="button"
                  className="adm-btn adm-btn-sm"
                  disabled={meta.page <= 1}
                  onClick={() => setFilters((f) => ({ ...f, page: f.page - 1 }))}
                >
                  Previous
                </button>
                <button
                  type="button"
                  className="adm-btn adm-btn-sm"
                  disabled={meta.page >= meta.pages}
                  onClick={() => setFilters((f) => ({ ...f, page: f.page + 1 }))}
                >
                  Next
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
};

export default AdminMembershipsPage;
