import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { adminAPI } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { usePermission } from '../../hooks/usePermission';
import { useRole } from '../../hooks/useRole';
import { PERMISSIONS } from '../../constants/rbac';
import { formatStatusLabel } from '../../utils/formatters';
import PaginationBar from '../../components/ui/PaginationBar';
import { AdminConfirmModal, AdminSkeleton, AdminToast } from '../../components/admin/AdminUI';
import { formatDateTime, statusBadgeClass } from '../../utils/adminFormatters';

const AdminInstitutionsPage = () => {
  const { rbac } = useAuth();
  const { hasPermission } = usePermission();
  const { isPlatformAdmin, isPlatformSuperAdmin } = useRole();
  const canCreate = hasPermission(PERMISSIONS.INSTITUTIONS_CREATE);
  const canSuspend = hasPermission(PERMISSIONS.INSTITUTIONS_SUSPEND);
  const canPermanentDelete =
    isPlatformSuperAdmin ||
    (isPlatformAdmin &&
      Array.isArray(rbac?.grantedPermissions) &&
      rbac.grantedPermissions.includes(PERMISSIONS.INSTITUTIONS_DELETE) &&
      !(rbac?.revokedPermissions || []).includes(PERMISSIONS.INSTITUTIONS_DELETE));

  const [institutions, setInstitutions] = useState([]);
  const [meta, setMeta] = useState({ page: 1, limit: 20, total: 0, pages: 1 });
  const [filters, setFilters] = useState({
    q: '',
    status: '',
    verificationStatus: '',
    institutionType: '',
    page: 1,
    limit: 20
  });
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState(null);

  const [showCreate, setShowCreate] = useState(false);
  const [createForm, setCreateForm] = useState({
    name: '',
    slug: '',
    institutionType: 'UNIVERSITY',
    officialEmail: '',
    officialDomain: '',
    contactPersonName: '',
    contactEmail: '',
    contactPhone: '',
    country: '',
    website: '',
    description: '',
    initialAdminName: '',
    initialAdminEmail: ''
  });
  const [creating, setCreating] = useState(false);
  const [modalState, setModalState] = useState({ open: false });
  const [modalBusy, setModalBusy] = useState(false);

  const loadInstitutions = useCallback(async (params) => {
    setLoading(true);
    try {
      const res = await adminAPI.listInstitutions(params);
      setInstitutions(res.data?.institutions || []);
      setMeta(res.data?.meta || { page: 1, limit: 20, total: 0, pages: 1 });
    } catch (err) {
      setToast({ type: 'error', text: err.message || 'Failed to load institutions' });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) loadInstitutions(filters);
    });
    return () => {
      active = false;
    };
  }, [filters, loadInstitutions]);

  const handleCreate = async (e) => {
    e.preventDefault();
    setCreating(true);
    try {
      const payload = {
        name: createForm.name,
        slug: createForm.slug,
        institutionType: createForm.institutionType,
        officialEmail: createForm.officialEmail,
        officialDomain: createForm.officialDomain,
        contactPersonName: createForm.contactPersonName,
        contactEmail: createForm.contactEmail,
        contactPhone: createForm.contactPhone,
        country: createForm.country,
        website: createForm.website,
        description: createForm.description,
        ...(createForm.initialAdminEmail.trim()
          ? {
              initialAdmin: {
                name: createForm.initialAdminName.trim() || createForm.contactPersonName.trim() || 'Institution Admin',
                email: createForm.initialAdminEmail.trim()
              }
            }
          : {})
      };
      const res = await adminAPI.createInstitution(payload);
      const prov = res.data?.institution?.provisionedAdmin;
      const adminNote = prov
        ? prov.setupInviteSent
          ? ` Provisioned admin ${prov.user?.email} (setup invite dispatched).`
          : ` Assigned admin role to ${prov.user?.email}.`
        : '';
      setToast({ type: 'success', text: `Institution "${createForm.name}" created.${adminNote}` });
      setCreateForm({
        name: '',
        slug: '',
        institutionType: 'UNIVERSITY',
        officialEmail: '',
        officialDomain: '',
        contactPersonName: '',
        contactEmail: '',
        contactPhone: '',
        country: '',
        website: '',
        description: '',
        initialAdminName: '',
        initialAdminEmail: ''
      });
      setShowCreate(false);
      await loadInstitutions(filters);
    } catch (err) {
      setToast({ type: 'error', text: err.message || 'Failed to create institution' });
    } finally {
      setCreating(false);
    }
  };

  const executeConfirmed = async (reason, confirmInstitutionName) => {
    if (!modalState.onExecute) return;
    setModalBusy(true);
    try {
      await modalState.onExecute(reason, confirmInstitutionName);
      setModalState({ open: false });
      await loadInstitutions(filters);
    } catch (err) {
      setToast({ type: 'error', text: err.message || 'Operation failed' });
    } finally {
      setModalBusy(false);
    }
  };

  const openSuspendModal = (inst) => {
    setModalState({
      open: true,
      title: 'Suspend Institution',
      message: `Temporarily disable institution access for "${inst.name}"? Institution admins, teachers, students, and placement heads will be blocked from institution-scoped operations, while all institution records, user accounts, memberships, courses, assignments, exams, and audit logs are preserved.`,
      confirmLabel: 'Suspend Institution',
      variant: 'warning',
      requireReason: true,
      requireAck: true,
      expectedConfirmText: '',
      onExecute: async (reason) => {
        await adminAPI.suspendInstitution(inst._id, { reason, confirm: true });
        setToast({ type: 'success', text: `Institution "${inst.name}" suspended.` });
      }
    });
  };

  const openReactivateModal = (inst) => {
    setModalState({
      open: true,
      title: 'Reactivate Institution',
      message: `Restore "${inst.name}" to ACTIVE status? Active members will regain institution-scoped access immediately. Individually suspended, withdrawn, or expired invitations will remain unchanged.`,
      confirmLabel: 'Reactivate Institution',
      variant: 'primary',
      requireReason: false,
      requireAck: true,
      expectedConfirmText: '',
      onExecute: async (reason) => {
        await adminAPI.reactivateInstitution(inst._id, {
          reason: reason || 'Reactivated via Admin Center',
          confirm: true
        });
        setToast({ type: 'success', text: `Institution "${inst.name}" reactivated.` });
      }
    });
  };

  const openDeleteModal = (inst) => {
    setModalState({
      open: true,
      title: 'Permanently Delete Institution',
      message: `Permanently delete "${inst.name}" and all of its organizational records (departments, courses, assignments, exams, invitations, and memberships for this institution)? This action cannot be undone. All SpaceOne user accounts, personal data, platform roles, memberships in other institutions, and audit logs will be preserved.`,
      confirmLabel: 'Permanently Delete Institution',
      variant: 'danger',
      requireReason: true,
      requireAck: true,
      expectedConfirmText: inst.name,
      confirmTextLabel: `Type "${inst.name}" to confirm permanent deletion *`,
      onExecute: async (reason, confirmInstitutionName) => {
        const res = await adminAPI.deleteInstitution(inst._id, {
          reason,
          confirm: true,
          confirmInstitutionName
        });
        setToast({ type: 'success', text: res.message || `Institution "${inst.name}" permanently deleted.` });
      }
    });
  };

  return (
    <div>
      <div className="adm-page-header">
        <div>
          <h1 className="adm-page-title">Institutions &amp; Tenants</h1>
          <p className="adm-page-sub">
            Manage universities, colleges, organizations, verification status, and membership counts
          </p>
        </div>
        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
          <Link to="/admin/organization-applications" className="adm-btn">
            Review Applications
          </Link>
          {canCreate && (
            <button
              type="button"
              className="adm-btn adm-btn-primary"
              onClick={() => setShowCreate((s) => !s)}
            >
              {showCreate ? 'Close Form' : '+ Create Institution'}
            </button>
          )}
        </div>
      </div>

      <AdminToast toast={toast} onDismiss={() => setToast(null)} />

      {showCreate && canCreate && (
        <div className="adm-card">
          <h3 className="adm-card-title">Create New Institution</h3>
          <form onSubmit={handleCreate} className="adm-grid-2">
            <label style={{ fontSize: '0.8rem', fontWeight: 600 }}>
              Institution Name *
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
              Slug (optional, auto-generated)
              <input
                className="adm-input"
                style={{ width: '100%', marginTop: '0.25rem' }}
                placeholder="e.g. mit-campus"
                value={createForm.slug}
                onChange={(e) => setCreateForm((f) => ({ ...f, slug: e.target.value }))}
              />
            </label>
            <label style={{ fontSize: '0.8rem', fontWeight: 600 }}>
              Institution Type
              <select
                className="adm-select"
                style={{ width: '100%', marginTop: '0.25rem' }}
                value={createForm.institutionType}
                onChange={(e) => setCreateForm((f) => ({ ...f, institutionType: e.target.value }))}
              >
                <option value="UNIVERSITY">University</option>
                <option value="COLLEGE">College</option>
                <option value="HIGH_SCHOOL">High School</option>
                <option value="ORGANIZATION">Organization</option>
                <option value="OTHER">Other</option>
              </select>
            </label>
            <label style={{ fontSize: '0.8rem', fontWeight: 600 }}>
              Website
              <input
                className="adm-input"
                style={{ width: '100%', marginTop: '0.25rem' }}
                placeholder="https://institution.edu"
                value={createForm.website}
                onChange={(e) => setCreateForm((f) => ({ ...f, website: e.target.value }))}
              />
            </label>
            <label style={{ fontSize: '0.8rem', fontWeight: 600 }}>
              Official Email
              <input
                type="email"
                className="adm-input"
                style={{ width: '100%', marginTop: '0.25rem' }}
                placeholder="admin@institution.edu"
                value={createForm.officialEmail}
                onChange={(e) => setCreateForm((f) => ({ ...f, officialEmail: e.target.value }))}
              />
            </label>
            <label style={{ fontSize: '0.8rem', fontWeight: 600 }}>
              Official Domain
              <input
                className="adm-input"
                style={{ width: '100%', marginTop: '0.25rem' }}
                placeholder="institution.edu"
                value={createForm.officialDomain}
                onChange={(e) => setCreateForm((f) => ({ ...f, officialDomain: e.target.value }))}
              />
            </label>
            <label style={{ fontSize: '0.8rem', fontWeight: 600 }}>
              Contact Person
              <input
                className="adm-input"
                style={{ width: '100%', marginTop: '0.25rem' }}
                placeholder="Primary contact name"
                value={createForm.contactPersonName}
                onChange={(e) => setCreateForm((f) => ({ ...f, contactPersonName: e.target.value }))}
              />
            </label>
            <label style={{ fontSize: '0.8rem', fontWeight: 600 }}>
              Country
              <input
                className="adm-input"
                style={{ width: '100%', marginTop: '0.25rem' }}
                placeholder="India / United States"
                value={createForm.country}
                onChange={(e) => setCreateForm((f) => ({ ...f, country: e.target.value }))}
              />
            </label>
            <label style={{ fontSize: '0.8rem', fontWeight: 600 }}>
              Initial Institution Admin Name (optional)
              <input
                className="adm-input"
                style={{ width: '100%', marginTop: '0.25rem' }}
                placeholder="Invited admin name"
                value={createForm.initialAdminName}
                onChange={(e) => setCreateForm((f) => ({ ...f, initialAdminName: e.target.value }))}
              />
            </label>
            <label style={{ fontSize: '0.8rem', fontWeight: 600 }}>
              Initial Institution Admin Email (optional)
              <input
                type="email"
                className="adm-input"
                style={{ width: '100%', marginTop: '0.25rem' }}
                placeholder="org.admin@institution.edu"
                value={createForm.initialAdminEmail}
                onChange={(e) => setCreateForm((f) => ({ ...f, initialAdminEmail: e.target.value }))}
              />
            </label>
            <label style={{ fontSize: '0.8rem', fontWeight: 600, gridColumn: '1 / -1' }}>
              Description
              <textarea
                className="adm-textarea"
                rows={2}
                style={{ width: '100%', marginTop: '0.25rem' }}
                value={createForm.description}
                onChange={(e) => setCreateForm((f) => ({ ...f, description: e.target.value }))}
              />
            </label>
            <div>
              <button type="submit" className="adm-btn adm-btn-primary" disabled={creating}>
                {creating ? 'Creating...' : 'Create Institution'}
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
            placeholder="Search by institution name or slug..."
            value={filters.q}
            onChange={(e) => setFilters((f) => ({ ...f, q: e.target.value, page: 1 }))}
          />
          <select
            className="adm-select"
            value={filters.status}
            onChange={(e) => setFilters((f) => ({ ...f, status: e.target.value, page: 1 }))}
          >
            <option value="">All Statuses</option>
            <option value="ACTIVE">Active</option>
            <option value="SUSPENDED">Suspended</option>
            <option value="INACTIVE">Inactive</option>
          </select>
          <select
            className="adm-select"
            value={filters.verificationStatus}
            onChange={(e) => setFilters((f) => ({ ...f, verificationStatus: e.target.value, page: 1 }))}
          >
            <option value="">All Verifications</option>
            <option value="PENDING">Pending</option>
            <option value="VERIFIED">Verified</option>
            <option value="REJECTED">Rejected</option>
          </select>
          <select
            className="adm-select"
            value={filters.institutionType}
            onChange={(e) => setFilters((f) => ({ ...f, institutionType: e.target.value, page: 1 }))}
          >
            <option value="">All Types</option>
            <option value="UNIVERSITY">University</option>
            <option value="COLLEGE">College</option>
            <option value="HIGH_SCHOOL">High School</option>
            <option value="ORGANIZATION">Organization</option>
          </select>
        </div>

        {loading ? (
          <AdminSkeleton rows={6} />
        ) : institutions.length === 0 ? (
          <div className="adm-empty">No institutions found.</div>
        ) : (
          <>
            <div className="adm-table-wrap">
              <table className="adm-table">
                <thead>
                  <tr>
                    <th>Institution</th>
                    <th>Type</th>
                    <th>Status</th>
                    <th>Verification</th>
                    <th>Members (S / T / A)</th>
                    <th>Created</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {institutions.map((inst) => (
                    <tr key={inst._id}>
                      <td>
                        <div style={{ fontWeight: 600 }}>{inst.name}</div>
                        <code style={{ fontSize: '0.74rem', color: 'var(--adm-text-muted)' }}>
                          {inst.slug}
                        </code>
                      </td>
                      <td>{formatStatusLabel(inst.institutionType)}</td>
                      <td>
                        <span className={`adm-badge ${statusBadgeClass(inst.status)}`}>
                          {formatStatusLabel(inst.status)}
                        </span>
                      </td>
                      <td>
                        <span className={`adm-badge ${statusBadgeClass(inst.verificationStatus)}`}>
                          {formatStatusLabel(inst.verificationStatus)}
                        </span>
                      </td>
                      <td>
                        <strong>{inst.memberCounts?.totalMembers ?? 0}</strong>{' '}
                        <span style={{ fontSize: '0.76rem', color: 'var(--adm-text-muted)' }}>
                          ({inst.memberCounts?.students ?? 0} / {inst.memberCounts?.teachers ?? 0} / {inst.memberCounts?.institutionAdmins ?? 0})
                        </span>
                      </td>
                      <td>{formatDateTime(inst.createdAt)}</td>
                      <td>
                        <div className="adm-action-row">
                          <Link to={`/admin/institutions/${inst._id}`} className="adm-btn adm-btn-sm">
                            Manage
                          </Link>
                          {canSuspend && inst.status === 'SUSPENDED' && (
                            <button
                              type="button"
                              className="adm-btn adm-btn-primary adm-btn-sm"
                              onClick={() => openReactivateModal(inst)}
                            >
                              Reactivate Institution
                            </button>
                          )}
                          {canSuspend && inst.status !== 'SUSPENDED' && (
                            <button
                              type="button"
                              className="adm-btn adm-btn-warning adm-btn-sm"
                              onClick={() => openSuspendModal(inst)}
                            >
                              Suspend Institution
                            </button>
                          )}
                          {canPermanentDelete && (
                            <button
                              type="button"
                              className="adm-btn adm-btn-danger adm-btn-sm"
                              onClick={() => openDeleteModal(inst)}
                            >
                              Permanently Delete Institution
                            </button>
                          )}
                        </div>
                      </td>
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

      <AdminConfirmModal
        open={modalState.open}
        title={modalState.title}
        message={modalState.message}
        confirmLabel={modalState.confirmLabel}
        variant={modalState.variant}
        danger={modalState.variant === 'danger'}
        requireReason={modalState.requireReason}
        requireAck={modalState.requireAck}
        expectedConfirmText={modalState.expectedConfirmText}
        confirmTextLabel={modalState.confirmTextLabel}
        loading={modalBusy}
        onConfirm={executeConfirmed}
        onCancel={() => setModalState({ open: false })}
      />
    </div>
  );
};

export default AdminInstitutionsPage;
