import { useCallback, useEffect, useState } from 'react';
import { adminAPI } from '../../services/api';
import { usePermission } from '../../hooks/usePermission';
import { PERMISSIONS } from '../../constants/rbac';
import {
  AdminConfirmModal,
  AdminSkeleton,
  AdminToast,
  formatDateTime,
  statusBadgeClass
} from '../../components/admin/AdminUI';

const AdminDocumentsPage = () => {
  const { hasPermission } = usePermission();
  const canReview = hasPermission(PERMISSIONS.INSTITUTIONS_MANAGE_DOCUMENTS);

  const [documents, setDocuments] = useState([]);
  const [meta, setMeta] = useState({ page: 1, limit: 20, total: 0, pages: 1 });
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState(null);
  const [rejectModal, setRejectModal] = useState({ open: false, doc: null });
  const [busy, setBusy] = useState(false);

  const loadDocs = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminAPI.listDocuments({ status: statusFilter, page, limit: 20 });
      setDocuments(res.data?.documents || []);
      setMeta(res.data?.meta || { page: 1, limit: 20, total: 0, pages: 1 });
    } catch (err) {
      setToast({ type: 'error', text: err.message || 'Failed to load tenant documents' });
    } finally {
      setLoading(false);
    }
  }, [statusFilter, page]);

  useEffect(() => {
    loadDocs();
  }, [loadDocs]);

  const handleVerify = async (docId) => {
    try {
      await adminAPI.reviewDocument(docId, { decision: 'verified' });
      setToast({ type: 'success', text: 'Document verified and recorded in history.' });
      await loadDocs();
    } catch (err) {
      setToast({ type: 'error', text: err.message || 'Verification failed' });
    }
  };

  const handleReject = async (reason) => {
    if (!rejectModal.doc) return;
    setBusy(true);
    try {
      await adminAPI.reviewDocument(rejectModal.doc._id, {
        decision: 'rejected',
        rejectionReason: reason
      });
      setToast({ type: 'success', text: 'Document rejected with reason recorded.' });
      setRejectModal({ open: false, doc: null });
      await loadDocs();
    } catch (err) {
      setToast({ type: 'error', text: err.message || 'Rejection failed' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <div className="adm-page-header">
        <div>
          <h1 className="adm-page-title">Document Verification Queue</h1>
          <p className="adm-page-sub">
            Review, verify, or reject institutional verification documents backed by TenantDocument
          </p>
        </div>
        <span className="adm-badge adm-badge-accent">{meta.total} documents</span>
      </div>

      <AdminToast toast={toast} onDismiss={() => setToast(null)} />

      <div className="adm-card">
        <div className="adm-toolbar">
          <select
            className="adm-select"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
          >
            <option value="">All Statuses</option>
            <option value="pending">Pending</option>
            <option value="verified">Verified</option>
            <option value="rejected">Rejected</option>
          </select>
          <button type="button" className="adm-btn" onClick={loadDocs}>Refresh</button>
        </div>

        {loading ? (
          <AdminSkeleton rows={5} />
        ) : documents.length === 0 ? (
          <div className="adm-empty">No tenant verification documents found.</div>
        ) : (
          <div className="adm-table-wrap">
            <table className="adm-table">
              <thead>
                <tr>
                  <th>Tenant</th>
                  <th>Document Type</th>
                  <th>Status</th>
                  <th>Uploaded By</th>
                  <th>Reviewed By</th>
                  <th>Created</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {documents.map((doc) => (
                  <tr key={doc._id}>
                    <td>{doc.tenantId?.name || '—'}</td>
                    <td>{doc.documentTypeId?.name || 'Document'}</td>
                    <td>
                      <span className={`adm-badge ${statusBadgeClass(doc.verificationStatus)}`}>
                        {doc.verificationStatus}
                      </span>
                    </td>
                    <td>{doc.uploadedBy?.email || '—'}</td>
                    <td>{doc.verifiedBy?.email || '—'}</td>
                    <td>{formatDateTime(doc.createdAt)}</td>
                    <td>
                      {canReview && doc.verificationStatus === 'pending' && (
                        <div style={{ display: 'flex', gap: '0.35rem' }}>
                          <button
                            type="button"
                            className="adm-btn adm-btn-sm adm-btn-primary"
                            onClick={() => handleVerify(doc._id)}
                          >
                            Verify
                          </button>
                          <button
                            type="button"
                            className="adm-btn adm-btn-sm adm-btn-danger"
                            onClick={() => setRejectModal({ open: true, doc })}
                          >
                            Reject
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <AdminConfirmModal
        open={rejectModal.open}
        title="Reject Verification Document"
        message="Provide a clear rejection reason for the tenant and verification history."
        confirmLabel="Reject Document"
        danger
        requireReason
        loading={busy}
        onConfirm={handleReject}
        onCancel={() => setRejectModal({ open: false, doc: null })}
      />
    </div>
  );
};

export default AdminDocumentsPage;
