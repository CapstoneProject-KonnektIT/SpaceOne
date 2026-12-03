import { RefreshCw } from 'lucide-react';
import AiDisclaimerBanner from './AiDisclaimerBanner';
import AiFeedbackControls from './AiFeedbackControls';

const AiOutputCard = ({
  title,
  subtitle = '',
  feature,
  loading = false,
  error = '',
  onRetry = null,
  envelope = null,
  showTechnical = false,
  headerActions = null,
  children
}) => {
  return (
    <section className="ai-card">
      <div className="ai-header-bar" style={{ alignItems: 'center' }}>
        <div>
          <h2 style={{ margin: 0, fontSize: '1.02rem', fontWeight: 600 }}>
            {title}
          </h2>
          {subtitle && (
            <p style={{ margin: '0.2rem 0 0', fontSize: '0.82rem', color: 'var(--color-text-secondary)' }}>
              {subtitle}
            </p>
          )}
        </div>
        {headerActions}
      </div>

      {loading ? (
        <div style={{ padding: '0.75rem 0', fontSize: '0.85rem', color: 'var(--color-text-secondary)' }}>
          Working on your request...
        </div>
      ) : error ? (
        <div className="alert-error" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
          <span>{error}</span>
          {onRetry && (
            <button type="button" className="btn btn-secondary btn-sm" onClick={onRetry}>
              <RefreshCw size={13} />
              <span>Retry</span>
            </button>
          )}
        </div>
      ) : (
        <>
          {envelope?.aiMeta && (
            <AiDisclaimerBanner aiMeta={envelope.aiMeta} compact showTechnical={showTechnical} />
          )}
          {children}
          {feature && envelope && <AiFeedbackControls feature={feature} />}
        </>
      )}
    </section>
  );
};

export default AiOutputCard;
