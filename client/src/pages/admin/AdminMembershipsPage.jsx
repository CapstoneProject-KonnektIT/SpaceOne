import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { adminAPI } from '../../services/api';
import { formatRoleLabel, formatStatusLabel } from '../../utils/formatters';
import PaginationBar from '../../components/ui/PaginationBar';
import { AdminSkeleton, AdminToast } from '../../components/admin/AdminUI';
import { formatDateTime, statusBadgeClass } from '../../utils/adminFormatters';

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
    let active = true;
    Promise.resolve().then(() => {
      if (active) load(filters);
    });
    return () => {
      active = false;
    };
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
            <option value="STUDENT">Student</option>
            <option value="INSTITUTION_MODERATOR">Moderator</option>
            <option value="INSTITUTION_TEACHER">Teacher</option>
            <option value="PLACEMENT_HEAD">Placement Head</option>
            <option value="INSTITUTION_ADMIN">Institution Admin</option>
          </select>
          <select
            className="adm-select"
            value={filters.status}
            onChange={(e) => setFilters((f) => ({ ...f, status: e.target.value, page: 1 }))}
          >
            <option value="">All Statuses</option>
            <option value="ACTIVE">Active</option>
            <option value="INVITED">Invited</option>
            <option value="SUSPENDED">Suspended</option>
            <option value="COMPLETED">Completed</option>
            <option value="REMOVED">Removed</option>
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
                      <td><span className="adm-badge adm-badge-accent">{formatRoleLabel(m.role)}</span></td>
                      <td><span className={`adm-badge ${statusBadgeClass(m.status)}`}>{formatStatusLabel(m.status)}</span></td>
                      <td>{formatDateTime(m.updatedAt)}</td>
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
              onPageChange={(nextPage) => setFilters((f) => ({ ...f, page: nextPage }))}
            />
          </>
        )}
      </div>
    </div>
  );
};

export default AdminMembershipsPage;
