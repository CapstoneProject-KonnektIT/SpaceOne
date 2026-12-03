import { Link } from 'react-router-dom';
import StatusBadge from '../components/ui/StatusBadge';

const CommunityPage = () => {
  return (
    <div className="so-preview-page">
      <StatusBadge tone="neutral" icon={false}>Coming soon</StatusBadge>
      <h1 style={{ margin: '0.75rem 0 0.45rem', fontSize: '1.5rem', fontWeight: 700 }}>
        SpaceOne Community
      </h1>
      <p style={{ color: 'var(--color-text-secondary)', fontSize: '0.92rem', lineHeight: 1.6 }}>
        Technical discussion channels, peer code reviews, and mentor office hours scoped to your courses and institution.
      </p>

      <div className="so-preview-grid">
        <div className="so-preview-item">
          <h3>Technical forums</h3>
          <p>Structured Q&amp;A threads for algorithms, coursework, and system design.</p>
        </div>
        <div className="so-preview-item">
          <h3>Peer code reviews</h3>
          <p>Constructive review feedback on solution structure and complexity.</p>
        </div>
        <div className="so-preview-item">
          <h3>Mentor office hours</h3>
          <p>Scheduled sessions with instructors, TAs, and alumni mentors.</p>
        </div>
      </div>

      <div style={{ display: 'flex', gap: '0.65rem', flexWrap: 'wrap' }}>
        <Link to="/coding" className="btn btn-primary">Open Coding Arena</Link>
        <Link to="/courses" className="btn btn-secondary">Browse courses</Link>
      </div>
    </div>
  );
};

export default CommunityPage;
