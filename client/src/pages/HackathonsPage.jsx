import { Link } from 'react-router-dom';

const HackathonsPage = () => {
  return (
    <div className="coming-soon-wrapper">
      <div className="coming-soon-card">
        <div className="coming-soon-icon">
          <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6" />
            <path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18" />
            <path d="M4 22h16" />
            <path d="M10 14.66V17c0 .55-.45 1-1 1H7" />
            <path d="M14 14.66V17c0 .55.45 1 1 1h2" />
            <path d="M18 2H6v7a6 6 0 0 0 12 0V2z" />
          </svg>
        </div>

        <span className="coming-soon-pill">Module 5 • Coming Soon</span>
        <h1 className="coming-soon-title">SpaceOne Hackathons Arena</h1>
        <p className="coming-soon-desc">
          Compete in high-stakes algorithmic sprint challenges, form teams with institutional peers, and build groundbreaking solutions judged by automated test benches and industry mentors.
        </p>

        <div className="coming-soon-features">
          <div className="cs-feat-box">
            <h4 className="cs-feat-title">🤝 Collaborative Squads</h4>
            <p className="cs-feat-desc">Form multi-disciplinary teams across engineering and design with institutional matchmaking.</p>
          </div>
          <div className="cs-feat-box">
            <h4 className="cs-feat-title">⚡ Real-Time Leaderboards</h4>
            <p className="cs-feat-desc">Dynamic scoring with automated test execution, performance benchmarks, and live analytics.</p>
          </div>
          <div className="cs-feat-box">
            <h4 className="cs-feat-title">🏆 Sponsor Problem Tracks</h4>
            <p className="cs-feat-desc">Tackle genuine industry use cases with cash grants, internship offers, and verified trophies.</p>
          </div>
        </div>

        <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap', justifyContent: 'center' }}>
          <Link to="/coding" className="prob-primary-btn">
            Practice in Coding Arena →
          </Link>
          <Link to="/courses" className="prob-secondary-btn">
            Browse Courses
          </Link>
        </div>
      </div>
    </div>
  );
};

export default HackathonsPage;
