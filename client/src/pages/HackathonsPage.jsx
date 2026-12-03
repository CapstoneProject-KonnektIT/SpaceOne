import { Link } from 'react-router-dom';
import StatusBadge from '../components/ui/StatusBadge';

const HackathonsPage = () => {
  return (
    <div className="so-preview-page">
      <StatusBadge tone="neutral" icon={false}>Coming soon</StatusBadge>
      <h1 style={{ margin: '0.75rem 0 0.45rem', fontSize: '1.5rem', fontWeight: 700 }}>
        Hackathons &amp; Events
      </h1>
      <p style={{ color: 'var(--color-text-secondary)', fontSize: '0.92rem', lineHeight: 1.6 }}>
        Team-based engineering sprints, institutional challenges, and automated judging workflows.
      </p>

      <div className="so-preview-grid">
        <div className="so-preview-item">
          <h3>Team formation</h3>
          <p>Create or join squads across your campus and authorized tracks.</p>
        </div>
        <div className="so-preview-item">
          <h3>Live leaderboards</h3>
          <p>Real-time standings backed by verified submissions and scoring.</p>
        </div>
        <div className="so-preview-item">
          <h3>Sponsor tracks</h3>
          <p>Structured problem statements with mentor evaluation and awards.</p>
        </div>
      </div>

      <div style={{ display: 'flex', gap: '0.65rem', flexWrap: 'wrap' }}>
        <Link to="/coding" className="btn btn-primary">Practice in Coding Arena</Link>
        <Link to="/courses" className="btn btn-secondary">Browse courses</Link>
      </div>
    </div>
  );
};

export default HackathonsPage;
