import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { adminAPI } from '../../services/api';
import { usePermission } from '../../hooks/usePermission';
import { useRole } from '../../hooks/useRole';
import { PERMISSIONS } from '../../constants/rbac';
import {
  AdminConfirmModal,
  AdminSkeleton,
  AdminToast,
  formatDateTime,
  statusBadgeClass
} from '../../components/admin/AdminUI';

const computeFromDate = (windowDays) => {
  if (!windowDays) return '';
  return new Date(Date.now() - Number(windowDays) * 24 * 60 * 60 * 1000).toISOString();
};

const AdminUsersPage = () => {
  const { hasPermission } = usePermission();
  const { isPlatformSuperAdmin } = useRole();
  const canCreateUser = hasPermission(PERMISSIONS.USERS_CREATE);

  const [users, setUsers] = useState([]);
  const [meta, setMeta] = useState({ page: 1, limit: 20, total: 0, pages: 1 });
  const [filters, setFilters] = useState({
    q: '',
    platformRole: '',
    status: '',
    registeredDays: '',
    sortBy: 'createdAt',
    sortOrder: 'desc',
    page: 1,
    limit: 20
  });
  const [reloadTick, setReloadTick] = useState(0);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState(null);

  const [showCreate, setShowCreate] = useState(false);
  const [createForm, setCreateForm] = useState({
    name: '',
    email: '',
    password: '',
    platformRole: 'USER',
    isEmailVerified: true
  });
  const [creating, setCreating] = useState(false);

  const [deleteModal, setDeleteModal] = useState({ open: false, user: null });
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const params = {
      q: filters.q,
      platformRole: filters.platformRole,
      status: filters.status,
      registeredFrom: computeFromDate(filters.registeredDays),
      sortBy: filters.sortBy,
      sortOrder: filters.sortOrder,
      page: filters.page,
      limit: filters.limit
    };
    adminAPI
      .listUsers(params)
      .then((res) => {
        if (cancelled) return;
        setUsers(res.data?.users || []);
        setMeta(res.data?.meta || { page: 1, limit: 20, total: 0, pages: 1 });
      })
      .catch((err) => {
        if (!cancelled) setToast({ type: 'error', text: err.message || 'Failed to load users' });
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [filters, reloadTick]);

  const updateFilter = (key, value) => {
    setLoading(true);
    setFilters((prev) => ({ ...prev, [key]: value, page: key === 'page' ? value : 1 }));
  };

  const handleCreateUser = async (e) => {
    e.preventDefault();
    setCreating(true);
    try {
      await adminAPI.createUser(createForm);
      setToast({ type: 'success', text: `User ${createForm.email} created.` });
      setCreateForm({ name: '', email: '', password: '', platformRole: 'USER', isEmailVerified: true });
      setShowCreate(false);
      setLoading(true);
      setReloadTick((n) => n + 1);
    } catch (err) {
      setToast({ type: 'error', text: err.message || 'Failed to create user' });
    } finally {
      setCreating(false);
    }
  };

  const handleDeleteUser = async (reason) => {
    if (!deleteModal.user) return;
    setDeleting(true);
    try {
      const uid = deleteModal.user._id || deleteModal.user.id;
      const res = await adminAPI.deleteUser(uid, { reason, confirm: true });
      setToast({ type: 'success', text: res.message || 'User removed.' });
      setDeleteModal({ open: false, user: null });
      setLoading(true);
      setReloadTick((n) => n + 1);
    } catch (err) {
      setToast({ type: 'error', text: err.message || 'Failed to delete user' });
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div>
      <div className="adm-page-header">
        <div>
          <h1 className="adm-page-title">Users</h1>
          <p className="adm-page-sub">Search, filter, create, and manage platform accounts ({meta.total} total)</p>
        </div>
        {canCreateUser && (
          <button
            type="button"
            className="adm-btn adm-btn-primary"
            onClick={() => setShowCreate((s) => !s)}
          >
            {showCreate ? 'Close Form' : '+ Create User'}
          </button>
        )}
      </div>

      <AdminToast toast={toast} onDismiss={() => setToast(null)} />

      {showCreate && canCreateUser && (
        <div className="adm-card">
          <h3 className="adm-card-title">Create User Account</h3>
          <form onSubmit={handleCreateUser} className="adm-grid-2">
            <label style={{ fontSize: '0.8rem', fontWeight: 600 }}>
              Full Name *
              <input
                className="adm-input"
                style={{ width: '100%', marginTop: '0.25rem' }}
                required
                minLength={2}
                value={createForm.name}
                onChange={(e) => setCreateForm((f) => ({ ...f, name: e.target.value }))}
              />
            </label>
            <label style={{ fontSize: '0.8rem', fontWeight: 600 }}>
              Email Address *
              <input
                type="email"
                className="adm-input"
                style={{ width: '100%', marginTop: '0.25rem' }}
                required
                value={createForm.email}
                onChange={(e) => setCreateForm((f) => ({ ...f, email: e.target.value }))}
              />
            </label>
            <label style={{ fontSize: '0.8rem', fontWeight: 600 }}>
              Temporary Password (min 8 chars) *
              <input
                type="password"
                className="adm-input"
                style={{ width: '100%', marginTop: '0.25rem' }}
                required
                minLength={8}
                value={createForm.password}
                onChange={(e) => setCreateForm((f) => ({ ...f, password: e.target.value }))}
              />
            </label>
            <label style={{ fontSize: '0.8rem', fontWeight: 600 }}>
              Platform Role
              <select
                className="adm-select"
                style={{ width: '100%', marginTop: '0.25rem' }}
                value={createForm.platformRole}
                onChange={(e) => setCreateForm((f) => ({ ...f, platformRole: e.target.value }))}
              >
                <option value="USER">INDIVIDUAL_USER (USER)</option>
                <option value="PLATFORM_SUPPORT">PLATFORM_SUPPORT</option>
                {isPlatformSuperAdmin && <option value="PLATFORM_ADMIN">PLATFORM_ADMIN</option>}
                {isPlatformSuperAdmin && <option value="PLATFORM_SUPER_ADMIN">PLATFORM_SUPER_ADMIN</option>}
              </select>
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontSize: '0.82rem' }}>
              <input
                type="checkbox"
                checked={createForm.isEmailVerified}
                onChange={(e) => setCreateForm((f) => ({ ...f, isEmailVerified: e.target.checked }))}
              />
              <span>Mark email as verified</span>
            </label>
            <div>
              <button type="submit" className="adm-btn adm-btn-primary" disabled={creating}>
                {creating ? 'Creating...' : 'Create User'}
              </button>
            </div>
          </form>
        </div>
      )}

      <div className="adm-card">
        <div className="adm-toolbar">
          <input
            className="adm-input"
            style={{ minWidth: '220px', flex: '1 1 220px' }}
            placeholder="Search by name, email, or ID..."
            value={filters.q}
            onChange={(e) => updateFilter('q', e.target.value)}
          />
          <select
            className="adm-select"
            value={filters.platformRole}
            onChange={(e) => updateFilter('platformRole', e.target.value)}
            aria-label="Filter by role"
          >
            <option value="">All Roles</option>
            <option value="PLATFORM_SUPER_ADMIN">Super Admin</option>
            <option value="PLATFORM_ADMIN">Platform Admin</option>
            <option value="PLATFORM_SUPPORT">Support</option>
            <option value="INDIVIDUAL_USER">Individual User</option>
          </select>
          <select
            className="adm-select"
            value={filters.status}
            onChange={(e) => updateFilter('status', e.target.value)}
            aria-label="Filter by status"
          >
            <option value="">All Statuses</option>
            <option value="ACTIVE">Active</option>
            <option value="SUSPENDED">Suspended</option>
            <option value="DEACTIVATED">Deactivated</option>
          </select>
          <select
            className="adm-select"
            value={filters.registeredDays}
            onChange={(e) => updateFilter('registeredDays', e.target.value)}
            aria-label="Registration window"
          >
            <option value="">Any registration date</option>
            <option value="7">Last 7 days</option>
            <option value="30">Last 30 days</option>
            <option value="90">Last 90 days</option>
          </select>
        </div>

        {loading ? (
          <AdminSkeleton rows={6} />
        ) : users.length === 0 ? (
          <div className="adm-empty">No users matched the current filters.</div>
        ) : (
          <>
            <div className="adm-table-wrap">
              <table className="adm-table">
                <thead>
                  <tr>
                    <th>User</th>
                    <th>Role</th>
                    <th>Status</th>
                    <th>Email</th>
                    <th>Registered</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {users.map((u) => {
                    const uid = u._id || u.id;
                    return (
                      <tr key={uid}>
                        <td>
                          <div style={{ fontWeight: 600 }}>{u.name}</div>
                          <div style={{ fontSize: '0.76rem', color: 'var(--adm-text-muted)' }}>
                            {u.email}
                          </div>
                        </td>
                        <td>
                          <span className="adm-badge adm-badge-accent">
                            {u.canonicalPlatformRole || u.platformRole}
                          </span>
                        </td>
                        <td>
                          <span className={`adm-badge ${statusBadgeClass(u.status)}`}>
                            {u.status}
                          </span>
                        </td>
                        <td>
                          <span className={`adm-badge ${u.isEmailVerified ? 'adm-badge-success' : 'adm-badge-warn'}`}>
                            {u.isEmailVerified ? 'Verified' : 'Unverified'}
                          </span>
                        </td>
                        <td>{formatDateTime(u.createdAt)}</td>
                        <td>
                          <div style={{ display: 'flex', gap: '0.35rem' }}>
                            <Link to={`/admin/users/${uid}`} className="adm-btn adm-btn-sm">
                              Manage
                            </Link>
                            {isPlatformSuperAdmin && (
                              <button
                                type="button"
                                className="adm-btn adm-btn-sm adm-btn-danger"
                                onClick={() => setDeleteModal({ open: true, user: u })}
                              >
                                Delete
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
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

      <AdminConfirmModal
        open={deleteModal.open}
        title="Delete User Account"
        message={`Delete ${deleteModal.user?.email}? Accounts with historical records are safely soft-deleted (deactivated) and all sessions are immediately revoked.`}
        confirmLabel="Delete User"
        danger
        requireReason
        loading={deleting}
        onConfirm={handleDeleteUser}
        onCancel={() => setDeleteModal({ open: false, user: null })}
      />
    </div>
  );
};

export default AdminUsersPage;
