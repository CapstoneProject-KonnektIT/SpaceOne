import { useEffect } from 'react';
import { X } from 'lucide-react';

const ModalShell = ({
  open,
  title,
  subtitle = '',
  onClose,
  maxWidth = '500px',
  disabled = false,
  footer = null,
  children
}) => {
  useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape' && !disabled && onClose) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, disabled, onClose]);

  if (!open) return null;

  return (
    <div
      className="so-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={(e) => {
        if (e.target === e.currentTarget && !disabled && onClose) {
          onClose();
        }
      }}
    >
      <div className="so-modal-card" style={{ maxWidth }}>
        <div className="so-modal-header">
          <div>
            <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 600 }}>{title}</h3>
            {subtitle && (
              <p style={{ margin: '0.2rem 0 0', fontSize: '0.82rem', color: 'var(--color-text-secondary)' }}>
                {subtitle}
              </p>
            )}
          </div>
          {onClose && (
            <button
              type="button"
              className="so-modal-close"
              onClick={onClose}
              disabled={disabled}
              aria-label="Close dialog"
            >
              <X size={16} />
            </button>
          )}
        </div>
        <div>{children}</div>
        {footer && <div className="so-modal-footer">{footer}</div>}
      </div>
    </div>
  );
};

export default ModalShell;
