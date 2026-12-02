import { useState } from 'react';
import { ThumbsUp, ThumbsDown, Flag, Check } from 'lucide-react';
import { aiAPI } from '../../services/api';

const AiFeedbackControls = ({ feature, responseId = '', messageId = null }) => {
  const [submitted, setSubmitted] = useState('');
  const [busy, setBusy] = useState(false);

  const sendRating = async (rating) => {
    if (busy || submitted) return;
    setBusy(true);
    try {
      await aiAPI.submitFeedback({ feature, rating, responseId, messageId });
      setSubmitted(rating);
    } catch {
      // Non-blocking feedback
    } finally {
      setBusy(false);
    }
  };

  if (submitted) {
    return (
      <div className="ai-feedback-bar">
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', color: '#10b981' }}>
          <Check size={13} />
          <span>Thanks for your feedback ({submitted.replace('_', ' ')}).</span>
        </span>
      </div>
    );
  }

  return (
    <div className="ai-feedback-bar">
      <span>Was this AI response helpful?</span>
      <div className="ai-feedback-actions">
        <button
          type="button"
          className="btn btn-outline btn-sm"
          disabled={busy}
          onClick={() => sendRating('helpful')}
        >
          <ThumbsUp size={12} />
          <span>Helpful</span>
        </button>
        <button
          type="button"
          className="btn btn-outline btn-sm"
          disabled={busy}
          onClick={() => sendRating('not_helpful')}
        >
          <ThumbsDown size={12} />
          <span>Not helpful</span>
        </button>
        <button
          type="button"
          className="btn btn-outline btn-sm"
          disabled={busy}
          onClick={() => sendRating('inaccurate')}
        >
          <Flag size={12} />
          <span>Inaccurate</span>
        </button>
      </div>
    </div>
  );
};

export default AiFeedbackControls;
