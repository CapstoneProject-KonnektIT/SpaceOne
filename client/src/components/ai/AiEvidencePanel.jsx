import { CheckCircle2 } from 'lucide-react';

const AiEvidencePanel = ({ title = 'Supporting details', evidence = [], collapsible = false }) => {
  if (!Array.isArray(evidence) || evidence.length === 0) return null;

  if (collapsible) {
    return (
      <details className="ai-details">
        <summary className="ai-details-summary">{title}</summary>
        <ul className="ai-evidence-list" style={{ marginTop: '0.5rem' }}>
          {evidence.map((item, idx) => (
            <li key={`ev-${idx}`}>{item}</li>
          ))}
        </ul>
      </details>
    );
  }

  return (
    <div className="ai-split-section">
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.8rem', fontWeight: 600 }}>
        <CheckCircle2 size={14} style={{ color: '#10b981' }} />
        <span>{title}</span>
      </div>
      <ul className="ai-evidence-list">
        {evidence.map((item, idx) => (
          <li key={`ev-${idx}`}>{item}</li>
        ))}
      </ul>
    </div>
  );
};

export default AiEvidencePanel;
