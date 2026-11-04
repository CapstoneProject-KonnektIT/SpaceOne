import { Link } from 'react-router-dom';

const CommunityPage = () => {
  return (
    <div className="coming-soon-wrapper">
      <div className="coming-soon-card">
        <div className="coming-soon-icon">
          <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
            <circle cx="9" cy="7" r="4" />
            <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
            <path d="M16 3.13a4 4 0 0 1 0 7.75" />
          </svg>
        </div>

        <span className="coming-soon-pill">Community • Coming Soon</span>
        <h1 className="coming-soon-title">SpaceOne Peer Community</h1>
        <p className="coming-soon-desc">
          Engage in technical discussions, share code reviews, participate in AMA sessions with engineering leads, and collaborate on open-source student initiatives.
        </p>

        <div className="coming-soon-features">
          <div className="cs-feat-box">
            <h4 className="cs-feat-title">💬 Technical Forums</h4>
            <p className="cs-feat-desc">Categorized discussion channels covering algorithms, system architecture, and course projects.</p>
          </div>
          <div className="cs-feat-box">
            <h4 className="cs-feat-title">🔍 Peer Code Reviews</h4>
            <p className="cs-feat-desc">Get feedback on your solution approaches, refactoring tips, and complexity trade-offs.</p>
          </div>
          <div className="cs-feat-box">
            <h4 className="cs-feat-title">🎓 Mentor Office Hours</h4>
            <p className="cs-feat-desc">Scheduled live sessions with professors, senior teaching assistants, and alumni.</p>
          </div>
        </div>

        <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap', justifyContent: 'center' }}>
          <Link to="/coding" className="prob-primary-btn">
            Explore Coding Practice →
          </Link>
          <Link to="/courses" className="prob-secondary-btn">
            View Courses
          </Link>
        </div>
      </div>
    </div>
  );
};

export default CommunityPage;
