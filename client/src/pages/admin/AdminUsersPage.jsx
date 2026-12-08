import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { adminAPI } from '../../services/api';
import { usePermission } from '../../hooks/usePermission';
import { useRole } from '../../hooks/useRole';
import { PERMISSIONS } from '../../constants/rbac';
import { formatRoleLabel, formatStatusLabel } from '../../utils/formatters';
import PaginationBar from '../../components/ui/PaginationBar';
import { AdminConfirmModal, AdminSkeleton, AdminToast } from '../../components/admin/AdminUI';
import { formatDateTime, statusBadgeClass } from '../../utils/adminFormatters';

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
  const [institutions, setInstitutions] = useState([]);
  const [createForm, setCreateForm] = useState({
    name: '',
    email: '',
    password: '',
    platformRole: 'USER',
    permissionMode: 'ROLE_DEFAULT',
    sendInvite: true,
    isEmailVerified: true,
    institutionId: '',
    institutionRole: 'STUDENT',
    recruiterRole: '',
    recruiterCompanyName: ''
  });
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    if (!showCreate || institutions.length > 0) return;
    let cancelled = false;
    adminAPI
      .listInstitutions({ limit: 100 })
      .then((res) => {
        if (!cancelled) setInstitutions(res.data?.institutions || []);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [showCreate, institutions.length]);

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
      const payload = {
        name: createForm.name,
        email: createForm.email,
        platformRole: createForm.platformRole,
        permissionMode: createForm.permissionMode,
        sendInvite: createForm.sendInvite,
        isEmailVerified: createForm.isEmailVerified,
        ...(!createForm.sendInvite && createForm.password ? { password: createForm.password } : {}),
        ...(createForm.institutionId
          ? { institutionId: createForm.institutionId, institutionRole: createForm.institutionRole }
          : {}),
        ...(createForm.recruiterRole
          ? {
              recruiterRole: createForm.recruiterRole,
              recruiterCompanyName: createForm.recruiterCompanyName
            }
          : {})
      };
      const res = await adminAPI.createUser(payload);
      const setupHint = res.data?.setupToken ? ` Setup link token: ${res.data.setupToken}` : '';
      setToast({ type: 'success', text: `User ${createForm.email} created.${setupHint}` });
      setCreateForm({
        name: '',
        email: '',
        password: '',
        platformRole: 'USER',
        permissionMode: 'ROLE_DEFAULT',
        sendInvite: true,
        isEmailVerified: true,
        institutionId: '',
        institutionRole: 'STUDENT',
        recruiterRole: '',
        recruiterCompanyName: ''
      });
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
            <label style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontSize: '0.82rem', gridColumn: '1 / -1' }}>
              <input
                type="checkbox"
                checked={createForm.sendInvite}
                onChange={(e) => setCreateForm((f) => ({ ...f, sendInvite: e.target.checked }))}
              />
              <span>Password-free onboarding (generate setup invitation token for the user)</span>
            </label>
            {!createForm.sendInvite && (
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
            )}
            <label style={{ fontSize: '0.8rem', fontWeight: 600 }}>
              Platform Role
              <select
                className="adm-select"
                style={{ width: '100%', marginTop: '0.25rem' }}
                value={createForm.platformRole}
                onChange={(e) => setCreateForm((f) => ({ ...f, platformRole: e.target.value }))}
              >
                <option value="USER">Individual User / Organization Member</option>
                <option value="PLATFORM_SUPPORT">Platform Support</option>
                {isPlatformSuperAdmin && <option value="PLATFORM_ADMIN">Platform Admin</option>}
                {isPlatformSuperAdmin && <option value="PLATFORM_SUPER_ADMIN">Super Admin</option>}
              </select>
            </label>
            {isPlatformSuperAdmin && (
              <label style={{ fontSize: '0.8rem', fontWeight: 600 }}>
                Permission Mode
                <select
                  className="adm-select"
                  style={{ width: '100%', marginTop: '0.25rem' }}
                  value={createForm.permissionMode}
                  onChange={(e) => setCreateForm((f) => ({ ...f, permissionMode: e.target.value }))}
                >
                  <option value="ROLE_DEFAULT">Role Default</option>
                  <option value="CUSTOM_ONLY">Custom Only (Assign per-user later)</option>
                </select>
              </label>
            )}
            <label style={{ fontSize: '0.8rem', fontWeight: 600 }}>
              Link to Institution (optional)
              <select
                className="adm-select"
                style={{ width: '100%', marginTop: '0.25rem' }}
                value={createForm.institutionId}
                onChange={(e) => setCreateForm((f) => ({ ...f, institutionId: e.target.value }))}
              >
                <option value="">None (No institution scope)</option>
                {institutions.map((inst) => (
                  <option key={inst._id} value={inst._id}>
                    {inst.name} ({inst.slug})
                  </option>
                ))}
              </select>
            </label>
            {createForm.institutionId && (
              <label style={{ fontSize: '0.8rem', fontWeight: 600 }}>
                Institution Role
                <select
                  className="adm-select"
                  style={{ width: '100%', marginTop: '0.25rem' }}
                  value={createForm.institutionRole}
                  onChange={(e) => setCreateForm((f) => ({ ...f, institutionRole: e.target.value }))}
                >
                  <option value="STUDENT">Student</option>
                  <option value="INSTITUTION_TEACHER">Teacher / Mentor</option>
                  <option value="INSTITUTION_MODERATOR">Institution Moderator</option>
                  <option value="PLACEMENT_HEAD">Placement Head</option>
                  <option value="INSTITUTION_ADMIN">Institution Admin</option>
                </select>
              </label>
            )}
            <label style={{ fontSize: '0.8rem', fontWeight: 600 }}>
              Recruiter Provisioning (optional)
              <select
                className="adm-select"
                style={{ width: '100%', marginTop: '0.25rem' }}
                value={createForm.recruiterRole}
                onChange={(e) => setCreateForm((f) => ({ ...f, recruiterRole: e.target.value }))}
              >
                <option value="">None</option>
                <option value="RECRUITER">Recruiter</option>
                <option value="RECRUITER_ADMIN">Recruiter Admin</option>
              </select>
            </label>
            {createForm.recruiterRole && (
              <label style={{ fontSize: '0.8rem', fontWeight: 600 }}>
                Recruiter Company Name *
                <input
                  className="adm-input"
                  style={{ width: '100%', marginTop: '0.25rem' }}
                  required
                  placeholder="Acme Talent Group"
                  value={createForm.recruiterCompanyName}
                  onChange={(e) => setCreateForm((f) => ({ ...f, recruiterCompanyName: e.target.value }))}
                />
              </label>
            )}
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
                            {formatRoleLabel(u.canonicalPlatformRole || u.platformRole)}
                          </span>
                        </td>
                        <td>
                          <span className={`adm-badge ${statusBadgeClass(u.status)}`}>
                            {formatStatusLabel(u.status)}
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

            <PaginationBar
              variant="admin"
              page={meta.page}
              pages={meta.pages}
              total={meta.total}
              onPageChange={(nextPage) => updateFilter('page', nextPage)}
            />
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
