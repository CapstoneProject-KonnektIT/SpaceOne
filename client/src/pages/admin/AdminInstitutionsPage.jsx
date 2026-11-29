import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { adminAPI } from '../../services/api';
import { usePermission } from '../../hooks/usePermission';
import { PERMISSIONS } from '../../constants/rbac';
import {
  AdminSkeleton,
  AdminToast,
  formatDateTime,
  statusBadgeClass
} from '../../components/admin/AdminUI';

const AdminInstitutionsPage = () => {
  const { hasPermission } = usePermission();
  const canCreate = hasPermission(PERMISSIONS.INSTITUTIONS_CREATE);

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
    website: '',
    description: ''
  });
  const [creating, setCreating] = useState(false);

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
    loadInstitutions(filters);
  }, [filters, loadInstitutions]);

  const handleCreate = async (e) => {
    e.preventDefault();
    setCreating(true);
    try {
      await adminAPI.createInstitution(createForm);
      setToast({ type: 'success', text: `Institution "${createForm.name}" created.` });
      setCreateForm({ name: '', slug: '', institutionType: 'UNIVERSITY', website: '', description: '' });
      setShowCreate(false);
      await loadInstitutions(filters);
    } catch (err) {
      setToast({ type: 'error', text: err.message || 'Failed to create institution' });
    } finally {
      setCreating(false);
    }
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
                <option value="UNIVERSITY">UNIVERSITY</option>
                <option value="COLLEGE">COLLEGE</option>
                <option value="HIGH_SCHOOL">HIGH_SCHOOL</option>
                <option value="ORGANIZATION">ORGANIZATION</option>
                <option value="OTHER">OTHER</option>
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
            <option value="ACTIVE">ACTIVE</option>
            <option value="SUSPENDED">SUSPENDED</option>
            <option value="INACTIVE">INACTIVE</option>
          </select>
          <select
            className="adm-select"
            value={filters.verificationStatus}
            onChange={(e) => setFilters((f) => ({ ...f, verificationStatus: e.target.value, page: 1 }))}
          >
            <option value="">All Verifications</option>
            <option value="PENDING">PENDING</option>
            <option value="VERIFIED">VERIFIED</option>
            <option value="REJECTED">REJECTED</option>
          </select>
          <select
            className="adm-select"
            value={filters.institutionType}
            onChange={(e) => setFilters((f) => ({ ...f, institutionType: e.target.value, page: 1 }))}
          >
            <option value="">All Types</option>
            <option value="UNIVERSITY">UNIVERSITY</option>
            <option value="COLLEGE">COLLEGE</option>
            <option value="HIGH_SCHOOL">HIGH_SCHOOL</option>
            <option value="ORGANIZATION">ORGANIZATION</option>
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
                    <th>Action</th>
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
                      <td>{inst.institutionType}</td>
                      <td>
                        <span className={`adm-badge ${statusBadgeClass(inst.status)}`}>
                          {inst.status}
                        </span>
                      </td>
                      <td>
                        <span className={`adm-badge ${statusBadgeClass(inst.verificationStatus)}`}>
                          {inst.verificationStatus}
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
                        <Link to={`/admin/institutions/${inst._id}`} className="adm-btn adm-btn-sm">
                          Manage
                        </Link>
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

export default AdminInstitutionsPage;
