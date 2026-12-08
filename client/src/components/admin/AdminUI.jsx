import { useState } from 'react';

export const AdminStatCard = ({ label, value, subtitle, tone = 'default', icon: Icon }) => {
  const toneClass =
    tone === 'success'
      ? 'adm-badge-success'
      : tone === 'warn'
      ? 'adm-badge-warn'
      : tone === 'danger'
      ? 'adm-badge-danger'
      : '';

  return (
    <div className="adm-stat-card">
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem' }}>
        <div className="adm-stat-label">{label}</div>
        {Icon && (
          <span style={{ color: 'var(--color-primary)', display: 'inline-flex' }} aria-hidden="true">
            <Icon size={16} strokeWidth={1.9} />
          </span>
        )}
      </div>
      <div className="adm-stat-value">{value ?? '—'}</div>
      {subtitle && (
        <div className="adm-stat-sub">
          {toneClass ? <span className={`adm-badge ${toneClass}`}>{subtitle}</span> : subtitle}
        </div>
      )}
    </div>
  );
};

export const AdminToast = ({ toast, onDismiss }) => {
  if (!toast?.text) return null;
  return (
    <div
      role="status"
      className={`adm-alert ${toast.type === 'error' ? 'adm-alert-error' : 'adm-alert-success'}`}
    >
      <span>{toast.text}</span>
      <button type="button" className="adm-btn adm-btn-sm" onClick={onDismiss}>
        Dismiss
      </button>
    </div>
  );
};

export const AdminSkeleton = ({ rows = 5 }) => (
  <div className="adm-card">
    {Array.from({ length: rows }).map((_, i) => (
      <div key={i} className="adm-skeleton" style={{ width: `${92 - (i % 3) * 14}%` }} />
    ))}
  </div>
);

export const AdminMiniBarChart = ({ title, series = [], emptyText = 'No activity recorded in this window.' }) => {
  const maxVal = Math.max(...series.map((d) => d.count || 0), 1);
  const total = series.reduce((sum, d) => sum + (d.count || 0), 0);

  return (
    <div className="adm-card">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
        <h3 className="adm-card-title" style={{ margin: 0 }}>{title}</h3>
        <span className="adm-badge adm-badge-accent">{total} total</span>
      </div>
      {series.length === 0 ? (
        <div className="adm-empty" style={{ padding: '1.5rem 0.5rem' }}>{emptyText}</div>
      ) : (
        <>
          <div className="adm-bar-chart" aria-label={title}>
            {series.map((point) => {
              const pct = Math.max(Math.round(((point.count || 0) / maxVal) * 100), 4);
              return (
                <div
                  key={point.date}
                  className="adm-bar-col"
                  title={`${point.date}: ${point.count}`}
                >
                  <div className="adm-bar-fill" style={{ height: `${pct}%` }} />
                </div>
              );
            })}
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.72rem', color: 'var(--adm-text-muted)', marginTop: '0.35rem' }}>
            <span>{series[0]?.date}</span>
            <span>{series[series.length - 1]?.date}</span>
          </div>
        </>
      )}
    </div>
  );
};

export const AdminConfirmModal = ({
  open,
  title,
  message,
  confirmLabel = 'Confirm',
  danger = false,
  variant = null,
  requireReason = false,
  requireAck = danger || variant === 'warning' || variant === 'danger',
  reasonLabel = 'Reason (required)',
  expectedConfirmText = '',
  confirmTextLabel = '',
  confirmTextPlaceholder = '',
  onConfirm,
  onCancel,
  loading = false
}) => {
  const [reason, setReason] = useState('');
  const [checked, setChecked] = useState(false);
  const [typedConfirmText, setTypedConfirmText] = useState('');

  if (!open) return null;

  const resolvedVariant = variant || (danger ? 'danger' : 'primary');
  const buttonClass =
    resolvedVariant === 'danger'
      ? 'adm-btn-danger'
      : resolvedVariant === 'warning'
        ? 'adm-btn-warning'
        : 'adm-btn-primary';
  const expectedText = typeof expectedConfirmText === 'string' ? expectedConfirmText.trim() : '';
  const requiresTypedText = expectedText.length > 0;

  const canSubmit =
    (!requireReason || reason.trim().length >= 3) &&
    (!requireAck || checked) &&
    (!requiresTypedText || typedConfirmText.trim() === expectedText) &&
    !loading;

  const handleConfirm = async () => {
    await onConfirm(reason.trim(), typedConfirmText.trim());
    setReason('');
    setChecked(false);
    setTypedConfirmText('');
  };

  const handleCancel = () => {
    setReason('');
    setChecked(false);
    setTypedConfirmText('');
    onCancel();
  };

  return (
    <div className="adm-modal-backdrop" role="dialog" aria-modal="true" aria-label={title}>
      <div className="adm-modal">
        <h3 style={{ margin: '0 0 0.5rem', fontSize: '1.05rem' }}>{title}</h3>
        <p style={{ margin: '0 0 0.9rem', fontSize: '0.86rem', color: 'var(--adm-text-muted)' }}>
          {message}
        </p>

        {requireReason && (
          <div style={{ marginBottom: '0.85rem' }}>
            <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, marginBottom: '0.3rem' }}>
              {reasonLabel}
            </label>
            <textarea
              className="adm-textarea"
              rows={3}
              style={{ width: '100%' }}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Provide an auditable justification (min 3 characters)..."
            />
          </div>
        )}

        {requiresTypedText && (
          <div style={{ marginBottom: '0.85rem' }}>
            <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, marginBottom: '0.3rem' }}>
              {confirmTextLabel || `Type "${expectedText}" to confirm *`}
            </label>
            <input
              type="text"
              className="adm-input"
              style={{ width: '100%' }}
              value={typedConfirmText}
              onChange={(e) => setTypedConfirmText(e.target.value)}
              placeholder={confirmTextPlaceholder || expectedText}
              autoComplete="off"
            />
          </div>
        )}

        {requireAck && (
          <label style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontSize: '0.82rem', marginBottom: '1rem', cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={checked}
              onChange={(e) => setChecked(e.target.checked)}
            />
            <span>I confirm this administrative action will be recorded in the security audit log.</span>
          </label>
        )}

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
          <button type="button" className="adm-btn" onClick={handleCancel} disabled={loading}>
            Cancel
          </button>
          <button
            type="button"
            className={`adm-btn ${buttonClass}`}
            disabled={!canSubmit}
            onClick={handleConfirm}
          >
            {loading ? 'Processing...' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};
