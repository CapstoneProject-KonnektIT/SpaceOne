import { useEffect } from 'react';
import { X } from 'lucide-react';

const ConfirmDialog = ({
  open,
  title = 'Confirm action',
  message = '',
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  danger = false,
  loading = false,
  onConfirm,
  onCancel,
  children = null
}) => {
  useEffect(() => {
    if (!open) return undefined;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && !loading && onCancel) {
        onCancel();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, loading, onCancel]);

  if (!open) return null;

  return (
    <div
      className="so-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="so-confirm-dialog-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !loading && onCancel) {
          onCancel();
        }
      }}
    >
      <div className="so-modal-card" style={{ maxWidth: '440px' }}>
        <div className="so-modal-header" style={{ marginBottom: '0.75rem' }}>
          <h3 id="so-confirm-dialog-title" style={{ margin: 0, fontSize: '1.05rem', fontWeight: 600 }}>
            {title}
          </h3>
          <button
            type="button"
            className="so-modal-close"
            onClick={onCancel}
            disabled={loading}
            aria-label="Close dialog"
          >
            <X size={16} strokeWidth={1.5} />
          </button>
        </div>

        {message && (
          <p style={{ margin: '0 0 1.15rem', fontSize: '0.88rem', lineHeight: 1.55, color: 'var(--color-text-secondary)' }}>
            {message}
          </p>
        )}

        {children && <div style={{ marginBottom: '1rem' }}>{children}</div>}

        <div className="so-modal-footer">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={onCancel}
            disabled={loading}
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            className={danger ? 'btn btn-danger' : 'btn btn-primary'}
            onClick={onConfirm}
            disabled={loading}
          >
            {loading ? 'Processing...' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};

export default ConfirmDialog;
