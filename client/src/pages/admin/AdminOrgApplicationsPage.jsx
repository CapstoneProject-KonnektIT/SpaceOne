import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { adminAPI } from '../../services/api';
import { usePermission } from '../../hooks/usePermission';
import { PERMISSIONS } from '../../constants/rbac';
import { formatStatusLabel } from '../../utils/formatters';
import PaginationBar from '../../components/ui/PaginationBar';
import { AdminConfirmModal, AdminSkeleton, AdminToast } from '../../components/admin/AdminUI';
import { formatDateTime, statusBadgeClass } from '../../utils/adminFormatters';

const AdminOrgApplicationsPage = () => {
  const { hasPermission } = usePermission();
  const canReview = hasPermission(PERMISSIONS.INSTITUTIONS_REVIEW_APPLICATIONS);

  const [applications, setApplications] = useState([]);
  const [meta, setMeta] = useState({ page: 1, limit: 20, total: 0, pages: 1 });
  const [filters, setFilters] = useState({ status: '', q: '', page: 1, limit: 20 });
  const [reloadTick, setReloadTick] = useState(0);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState(null);
  const [selectedApp, setSelectedApp] = useState(null);
  const [modalState, setModalState] = useState({ open: false });
  const [modalBusy, setModalBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    adminAPI
      .listOrganizationApplications(filters)
      .then((res) => {
        if (cancelled) return;
        setApplications(res.data?.applications || []);
        setMeta(res.data?.meta || { page: 1, limit: 20, total: 0, pages: 1 });
      })
      .catch((err) => {
        if (!cancelled) {
          setToast({ type: 'error', text: err.message || 'Failed to load organization applications' });
        }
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

  const triggerReload = () => {
    setLoading(true);
    setReloadTick((n) => n + 1);
  };

  const handleStartReview = async (app) => {
    try {
      await adminAPI.reviewOrganizationApplication(app._id, {
        status: 'UNDER_REVIEW',
        internalNote: 'Review started in Governance Center'
      });
      setToast({ type: 'success', text: `Marked "${app.organizationName}" as Under Review.` });
      triggerReload();
    } catch (err) {
      setToast({ type: 'error', text: err.message || 'Unable to mark under review' });
    }
  };

  const runConfirmedModal = async (reason) => {
    if (!modalState.onExecute) return;
    setModalBusy(true);
    try {
      await modalState.onExecute(reason);
      setModalState({ open: false });
      setSelectedApp(null);
      triggerReload();
    } catch (err) {
      setToast({ type: 'error', text: err.message || 'Action failed' });
    } finally {
      setModalBusy(false);
    }
  };

  return (
    <div>
      <div className="adm-page-header">
        <div>
          <h1 className="adm-page-title">Organization Onboarding Applications</h1>
          <p className="adm-page-sub">
            Review institutional and corporate workspace requests, provision tenants, and issue admin setup invitations ({meta.total} total)
          </p>
        </div>
        <Link to="/admin/institutions" className="adm-btn">
          ← Institutions
        </Link>
      </div>

      <AdminToast toast={toast} onDismiss={() => setToast(null)} />

      <div className="adm-card">
        <div className="adm-toolbar">
          <input
            className="adm-input"
            style={{ minWidth: '220px', flex: '1 1 220px' }}
            placeholder="Search organization name, domain, or contact email..."
            value={filters.q}
            onChange={(e) => updateFilter('q', e.target.value)}
          />
          <select
            className="adm-select"
            value={filters.status}
            onChange={(e) => updateFilter('status', e.target.value)}
            aria-label="Filter applications by status"
          >
            <option value="">All Statuses</option>
            <option value="PENDING">Pending</option>
            <option value="UNDER_REVIEW">Under Review</option>
            <option value="NEEDS_INFO">Needs Info</option>
            <option value="APPROVED">Approved</option>
            <option value="REJECTED">Rejected</option>
            <option value="SUSPENDED">Suspended</option>
          </select>
        </div>

        {loading ? (
          <AdminSkeleton rows={6} />
        ) : applications.length === 0 ? (
          <div className="adm-empty">No organization applications matched your filters.</div>
        ) : (
          <>
            <div className="adm-table-wrap">
              <table className="adm-table">
                <thead>
                  <tr>
                    <th>Organization</th>
                    <th>Domain / Official Email</th>
                    <th>Primary Contact</th>
                    <th>Status</th>
                    <th>Submitted</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {applications.map((app) => {
                    const isActionable = ['PENDING', 'UNDER_REVIEW', 'NEEDS_INFO'].includes(app.status);
                    return (
                      <tr key={app._id}>
                        <td>
                          <div style={{ fontWeight: 600 }}>{app.organizationName}</div>
                          <div style={{ fontSize: '0.75rem', color: 'var(--adm-text-muted)' }}>
                            {formatStatusLabel(app.organizationType)}
                            {app.expectedUserCount ? ` • ~${app.expectedUserCount} seats` : ''}
                          </div>
                        </td>
                        <td>
                          <div>{app.officialDomain || '—'}</div>
                          <div style={{ fontSize: '0.75rem', color: 'var(--adm-text-muted)' }}>
                            {app.officialEmail}
                          </div>
                        </td>
                        <td>
                          <div>{app.contactPersonName}</div>
                          <div style={{ fontSize: '0.75rem', color: 'var(--adm-text-muted)' }}>
                            {app.contactEmail}
                          </div>
                        </td>
                        <td>
                          <span className={`adm-badge ${statusBadgeClass(app.status)}`}>
                            {formatStatusLabel(app.status)}
                          </span>
                        </td>
                        <td>{formatDateTime(app.createdAt)}</td>
                        <td>
                          <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
                            <button
                              type="button"
                              className="adm-btn adm-btn-sm"
                              onClick={() => setSelectedApp(app)}
                            >
                              Inspect
                            </button>
                            {canReview && app.status === 'PENDING' && (
                              <button
                                type="button"
                                className="adm-btn adm-btn-sm"
                                onClick={() => handleStartReview(app)}
                              >
                                Start Review
                              </button>
                            )}
                            {canReview && isActionable && (
                              <>
                                <button
                                  type="button"
                                  className="adm-btn adm-btn-sm adm-btn-primary"
                                  onClick={() =>
                                    setModalState({
                                      open: true,
                                      title: 'Approve Organization Application',
                                      message: `Approve "${app.organizationName}"? This creates an ACTIVE Institution workspace and provisions ${app.contactEmail} as INSTITUTION_ADMIN.`,
                                      confirmLabel: 'Approve & Provision',
                                      requireReason: false,
                                      onExecute: async (notes) => {
                                        const res = await adminAPI.approveOrganizationApplication(app._id, {
                                          internalNote: notes
                                        });
                                        const prov = res.data?.provisionedAdmin;
                                        const adminEmail = prov?.user?.email || app.contactEmail;
                                        const inviteNote = res.data?.alreadyProvisioned
                                          ? 'Already provisioned.'
                                          : prov?.isNewUser
                                          ? prov.setupInviteSent
                                            ? ` Admin setup invitation sent to ${adminEmail}.`
                                            : ` Provisioned admin ${adminEmail}.`
                                          : ` Assigned INSTITUTION_ADMIN to ${adminEmail}.`;
                                        setToast({
                                          type: 'success',
                                          text: `Approved "${app.organizationName}".${inviteNote}`
                                        });
                                      }
                                    })
                                  }
                                >
                                  Approve
                                </button>
                                <button
                                  type="button"
                                  className="adm-btn adm-btn-sm"
                                  onClick={() =>
                                    setModalState({
                                      open: true,
                                      title: 'Request Additional Information',
                                      message: `Move "${app.organizationName}" to Needs Info and notify ${app.contactEmail || app.officialEmail}?`,
                                      confirmLabel: 'Send Info Request',
                                      requireReason: true,
                                      onExecute: async (requestNote) => {
                                        await adminAPI.requestOrgApplicationInfo(app._id, {
                                          requestNote
                                        });
                                        setToast({
                                          type: 'success',
                                          text: `Requested additional information from "${app.organizationName}".`
                                        });
                                      }
                                    })
                                  }
                                >
                                  Request Info
                                </button>
                                <button
                                  type="button"
                                  className="adm-btn adm-btn-sm adm-btn-danger"
                                  onClick={() =>
                                    setModalState({
                                      open: true,
                                      title: 'Reject Organization Application',
                                      message: `Reject onboarding request from "${app.organizationName}"? No workspace will be created.`,
                                      confirmLabel: 'Reject Application',
                                      danger: true,
                                      requireReason: true,
                                      onExecute: async (reason) => {
                                        await adminAPI.rejectOrganizationApplication(app._id, {
                                          reason,
                                          rejectionReason: reason
                                        });
                                        setToast({
                                          type: 'success',
                                          text: `Application for "${app.organizationName}" rejected.`
                                        });
                                      }
                                    })
                                  }
                                >
                                  Reject
                                </button>
                              </>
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

      {selectedApp && (
        <div className="adm-modal-backdrop" role="dialog" aria-modal="true" aria-label="Organization Application Details">
          <div className="adm-modal" style={{ maxWidth: '620px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
              <h3 style={{ margin: 0 }}>{selectedApp.organizationName}</h3>
              <button type="button" className="adm-btn adm-btn-sm" onClick={() => setSelectedApp(null)}>
                Close
              </button>
            </div>
            <div className="adm-table-wrap">
              <table className="adm-table">
                <tbody>
                  <tr>
                    <td style={{ fontWeight: 600 }}>Status</td>
                    <td>{formatStatusLabel(selectedApp.status)}</td>
                  </tr>
                  <tr>
                    <td style={{ fontWeight: 600 }}>Type</td>
                    <td>{formatStatusLabel(selectedApp.organizationType)}</td>
                  </tr>
                  <tr>
                    <td style={{ fontWeight: 600 }}>Official Email / Domain</td>
                    <td>
                      {selectedApp.officialEmail} • {selectedApp.officialDomain || '—'}{' '}
                      <span
                        className={`adm-badge ${
                          selectedApp.officialEmailVerified ? 'adm-badge-success' : 'adm-badge-warn'
                        }`}
                      >
                        {selectedApp.officialEmailVerified ? 'OTP Verified' : 'Unverified'}
                      </span>
                    </td>
                  </tr>
                  <tr>
                    <td style={{ fontWeight: 600 }}>Contact Person</td>
                    <td>
                      {selectedApp.contactPersonName} ({selectedApp.contactEmail}
                      {selectedApp.contactNumber || selectedApp.contactPhone
                        ? ` • ${selectedApp.contactNumber || selectedApp.contactPhone}`
                        : ''})
                    </td>
                  </tr>
                  <tr>
                    <td style={{ fontWeight: 600 }}>Location / Website</td>
                    <td>
                      {[selectedApp.country, selectedApp.address, selectedApp.website].filter(Boolean).join(' • ') || '—'}
                    </td>
                  </tr>
                  <tr>
                    <td style={{ fontWeight: 600 }}>Description</td>
                    <td>{selectedApp.description || '—'}</td>
                  </tr>
                  {selectedApp.additionalInfoRequestNote && (
                    <tr>
                      <td style={{ fontWeight: 600 }}>Info Requested</td>
                      <td>{selectedApp.additionalInfoRequestNote}</td>
                    </tr>
                  )}
                  {selectedApp.additionalInfoResponse && (
                    <tr>
                      <td style={{ fontWeight: 600 }}>Applicant Response</td>
                      <td>{selectedApp.additionalInfoResponse}</td>
                    </tr>
                  )}
                  {(selectedApp.reviewDecisionReason || selectedApp.rejectionReason) && (
                    <tr>
                      <td style={{ fontWeight: 600 }}>Rejection Reason</td>
                      <td>{selectedApp.reviewDecisionReason || selectedApp.rejectionReason}</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      <AdminConfirmModal
        open={modalState.open}
        title={modalState.title}
        message={modalState.message}
        confirmLabel={modalState.confirmLabel}
        danger={modalState.danger}
        requireReason={modalState.requireReason}
        loading={modalBusy}
        onConfirm={runConfirmedModal}
        onCancel={() => setModalState({ open: false })}
      />
    </div>
  );
};

export default AdminOrgApplicationsPage;
