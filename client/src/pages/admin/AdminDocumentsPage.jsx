import { useEffect, useState } from 'react';
import { adminAPI } from '../../services/api';
import { usePermission } from '../../hooks/usePermission';
import { PERMISSIONS } from '../../constants/rbac';
import { isSafeExternalUrl } from '../../utils/codingProfileLinks';
import { formatStatusLabel } from '../../utils/formatters';
import PaginationBar from '../../components/ui/PaginationBar';
import { AdminConfirmModal, AdminSkeleton, AdminToast } from '../../components/admin/AdminUI';
import { formatDateTime, statusBadgeClass } from '../../utils/adminFormatters';

const AdminDocumentsPage = () => {
  const { hasPermission } = usePermission();
  const canReview = hasPermission(PERMISSIONS.INSTITUTIONS_MANAGE_DOCUMENTS);

  const [documents, setDocuments] = useState([]);
  const [meta, setMeta] = useState({ page: 1, limit: 20, total: 0, pages: 1 });
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);
  const [reloadKey, setReloadKey] = useState(0);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState(null);
  const [previewDoc, setPreviewDoc] = useState(null);
  const [confirmModal, setConfirmModal] = useState({ open: false, mode: null, doc: null });
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        const res = await adminAPI.listDocuments({ status: statusFilter, page, limit: 20 });
        if (!cancelled) {
          setDocuments(res.data?.documents || []);
          setMeta(res.data?.meta || { page, limit: 20, total: 0, pages: 1 });
        }
      } catch (err) {
        if (!cancelled) {
          setToast({ type: 'error', text: err.message || 'Failed to load tenant documents' });
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [statusFilter, page, reloadKey]);

  const handleConfirmDecision = async (reason) => {
    if (!confirmModal.doc || !confirmModal.mode) return;
    setBusy(true);
    try {
      if (confirmModal.mode === 'verify') {
        await adminAPI.reviewDocument(confirmModal.doc._id, { decision: 'verified' });
        setToast({ type: 'success', text: 'Document verified and recorded in history.' });
      } else {
        await adminAPI.reviewDocument(confirmModal.doc._id, {
          decision: 'rejected',
          rejectionReason: reason
        });
        setToast({ type: 'success', text: 'Document rejected with reason recorded.' });
      }
      setConfirmModal({ open: false, mode: null, doc: null });
      setReloadKey((k) => k + 1);
    } catch (err) {
      setToast({ type: 'error', text: err.message || 'Document review failed' });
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
            Preview, verify, or reject institutional verification documents
          </p>
        </div>
        <span className="adm-badge adm-badge-accent">{meta.total} documents</span>
      </div>

      <AdminToast toast={toast} onDismiss={() => setToast(null)} />

      <div className="adm-card">
        <div className="adm-toolbar">
          <select
            className="adm-select"
            aria-label="Filter documents by status"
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
          <button type="button" className="adm-btn" onClick={() => setReloadKey((k) => k + 1)}>
            Refresh
          </button>
        </div>

        {loading ? (
          <AdminSkeleton rows={5} />
        ) : documents.length === 0 ? (
          <div className="adm-empty">No tenant verification documents found.</div>
        ) : (
          <>
            <div className="adm-table-wrap">
              <table className="adm-table">
                <thead>
                  <tr>
                    <th>Institution</th>
                    <th>Document Type</th>
                    <th>File</th>
                    <th>Status</th>
                    <th>Uploaded By</th>
                    <th>Reviewed By</th>
                    <th>Created</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {documents.map((doc) => {
                    const hasHttpFile = isSafeExternalUrl(doc.fileReference);
                    return (
                      <tr key={doc._id}>
                        <td>{doc.tenantId?.name || '—'}</td>
                        <td>{doc.documentTypeId?.name || 'Document'}</td>
                        <td>
                          <div style={{ display: 'flex', gap: '0.4rem', alignItems: 'center', flexWrap: 'wrap' }}>
                            <button
                              type="button"
                              className="adm-btn adm-btn-sm"
                              onClick={() => setPreviewDoc(doc)}
                            >
                              Preview
                            </button>
                            {hasHttpFile && (
                              <a
                                href={doc.fileReference}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="adm-btn adm-btn-sm"
                              >
                                Open ↗
                              </a>
                            )}
                          </div>
                        </td>
                        <td>
                          <span className={`adm-badge ${statusBadgeClass(doc.verificationStatus)}`}>
                            {formatStatusLabel(doc.verificationStatus)}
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
                                onClick={() => setConfirmModal({ open: true, mode: 'verify', doc })}
                              >
                                Verify
                              </button>
                              <button
                                type="button"
                                className="adm-btn adm-btn-sm adm-btn-danger"
                                onClick={() => setConfirmModal({ open: true, mode: 'reject', doc })}
                              >
                                Reject
                              </button>
                            </div>
                          )}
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
              onPageChange={setPage}
            />
          </>
        )}
      </div>

      {/* Document Preview Modal */}
      {previewDoc && (
        <div
          className="adm-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Document Preview"
          onClick={(e) => {
            if (e.target === e.currentTarget) setPreviewDoc(null);
          }}
        >
          <div className="adm-modal" style={{ maxWidth: '540px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
              <h3 style={{ margin: 0 }}>{previewDoc.documentTypeId?.name || 'Verification Document'}</h3>
              <button type="button" className="adm-btn adm-btn-sm" onClick={() => setPreviewDoc(null)}>
                Close
              </button>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem', fontSize: '0.84rem' }}>
              <div><strong>Institution:</strong> {previewDoc.tenantId?.name || '—'}</div>
              <div>
                <strong>Status:</strong>{' '}
                <span className={`adm-badge ${statusBadgeClass(previewDoc.verificationStatus)}`}>
                  {formatStatusLabel(previewDoc.verificationStatus)}
                </span>
              </div>
              <div><strong>Uploaded By:</strong> {previewDoc.uploadedBy?.email || '—'}</div>
              <div><strong>Uploaded At:</strong> {formatDateTime(previewDoc.createdAt)}</div>
              {previewDoc.verifiedBy?.email && (
                <div><strong>Reviewed By:</strong> {previewDoc.verifiedBy.email}</div>
              )}
              {previewDoc.rejectionReason && (
                <div className="adm-alert adm-alert-error" style={{ margin: '0.35rem 0 0' }}>
                  <strong>Rejection Reason:</strong> {previewDoc.rejectionReason}
                </div>
              )}
              <div style={{ marginTop: '0.35rem', padding: '0.65rem 0.75rem', borderRadius: '8px', background: 'var(--adm-surface-alt)', border: '1px solid var(--adm-border)', wordBreak: 'break-all' }}>
                <div style={{ fontSize: '0.74rem', color: 'var(--adm-text-muted)', marginBottom: '0.25rem' }}>
                  File Reference
                </div>
                {isSafeExternalUrl(previewDoc.fileReference) ? (
                  <a href={previewDoc.fileReference} target="_blank" rel="noopener noreferrer">
                    {previewDoc.fileReference} ↗
                  </a>
                ) : (
                  <code>{previewDoc.fileReference || 'No file reference attached'}</code>
                )}
              </div>
            </div>

            {canReview && previewDoc.verificationStatus === 'pending' && (
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.45rem', marginTop: '1rem' }}>
                <button
                  type="button"
                  className="adm-btn adm-btn-sm adm-btn-danger"
                  onClick={() => {
                    const target = previewDoc;
                    setPreviewDoc(null);
                    setConfirmModal({ open: true, mode: 'reject', doc: target });
                  }}
                >
                  Reject
                </button>
                <button
                  type="button"
                  className="adm-btn adm-btn-sm adm-btn-primary"
                  onClick={() => {
                    const target = previewDoc;
                    setPreviewDoc(null);
                    setConfirmModal({ open: true, mode: 'verify', doc: target });
                  }}
                >
                  Verify Document
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      <AdminConfirmModal
        open={confirmModal.open}
        title={confirmModal.mode === 'verify' ? 'Verify Document' : 'Reject Verification Document'}
        message={
          confirmModal.mode === 'verify'
            ? `Mark "${confirmModal.doc?.documentTypeId?.name || 'this document'}" for ${confirmModal.doc?.tenantId?.name || 'this institution'} as verified?`
            : 'Provide a clear rejection reason for the institution and verification history.'
        }
        confirmLabel={confirmModal.mode === 'verify' ? 'Verify Document' : 'Reject Document'}
        danger={confirmModal.mode === 'reject'}
        requireReason={confirmModal.mode === 'reject'}
        loading={busy}
        onConfirm={handleConfirmDecision}
        onCancel={() => setConfirmModal({ open: false, mode: null, doc: null })}
      />
    </div>
  );
};

export default AdminDocumentsPage;
