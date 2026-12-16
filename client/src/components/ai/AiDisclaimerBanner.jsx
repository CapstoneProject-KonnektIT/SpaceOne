import { ShieldCheck, Compass, AlertCircle } from 'lucide-react';

const AiDisclaimerBanner = ({ aiMeta, compact = false, showTechnical = false }) => {
  const source = aiMeta?.source || 'DETERMINISTIC_ONLY';
  const status = aiMeta?.status || 'NOT_CONFIGURED';
  const isGeminiOk = source === 'GEMINI_HYBRID' && status === 'OK';

  if (!showTechnical) {
    if (isGeminiOk || status === 'OK') return null;
    const message =
      status === 'NOT_CONFIGURED'
        ? 'Personalized AI commentary is unavailable right now; showing results from your SpaceOne records.'
        : aiMeta?.notice || 'AI guidance is temporarily unavailable. Your verified records remain available.';
    return (
      <div className="ai-banner-strip" style={compact ? { padding: '0.55rem 0.75rem' } : undefined}>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.8rem' }}>
          <AlertCircle size={14} />
          <span>{message}</span>
        </span>
      </div>
    );
  }

  return (
    <div className="ai-banner-strip" style={compact ? { padding: '0.55rem 0.75rem' } : undefined}>
      <div className="ai-provenance-row">
        <span className="ai-badge-verified">
          <ShieldCheck size={12} />
          <span>Verified SpaceOne Facts</span>
        </span>
        <span className={isGeminiOk ? 'ai-badge-guidance' : 'ai-badge-muted'}>
          {isGeminiOk ? <Compass size={13} strokeWidth={1.5} /> : <AlertCircle size={13} strokeWidth={1.5} />}
          <span>
            {isGeminiOk
              ? `Gemini Reasoning (${aiMeta?.model || 'gemini'})`
              : `Deterministic Mode (${status.replace(/_/g, ' ').toLowerCase()})`}
          </span>
        </span>
      </div>
      {(aiMeta?.notice || aiMeta?.disclaimer) && (
        <span style={{ fontSize: '0.78rem', lineHeight: 1.45 }}>
          {aiMeta.notice || aiMeta.disclaimer}
        </span>
      )}
    </div>
  );
};

export default AiDisclaimerBanner;
