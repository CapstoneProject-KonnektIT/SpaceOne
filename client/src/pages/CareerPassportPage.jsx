import { Link } from 'react-router-dom';

const CareerPassportPage = () => {
  return (
    <div className="coming-soon-wrapper">
      <div className="coming-soon-card">
        <div className="coming-soon-icon">
          <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <rect x="3" y="4" width="18" height="16" rx="3" />
            <circle cx="9" cy="10" r="2" />
            <line x1="15" y1="8" x2="17" y2="8" />
            <line x1="15" y1="12" x2="17" y2="12" />
            <line x1="7" y1="16" x2="17" y2="16" />
          </svg>
        </div>

        <span className="coming-soon-pill">Module 6 • Coming Soon</span>
        <h1 className="coming-soon-title">SpaceOne Career Passport</h1>
        <p className="coming-soon-desc">
          Your tamper-proof digital portfolio aggregating verified coding competencies, completed course milestones, assessment scores, and hackathon recognitions.
        </p>

        <div className="coming-soon-features">
          <div className="cs-feat-box">
            <h4 className="cs-feat-title">📜 Cryptographic Credentials</h4>
            <p className="cs-feat-desc">Verifiable certificates and skill badges signed by institutional authorities.</p>
          </div>
          <div className="cs-feat-box">
            <h4 className="cs-feat-title">📊 Competency Radar</h4>
            <p className="cs-feat-desc">Visual skill matrix demonstrating proficiency across data structures, algorithms, and frameworks.</p>
          </div>
          <div className="cs-feat-box">
            <h4 className="cs-feat-title">💼 Employer Talent Matching</h4>
            <p className="cs-feat-desc">Direct matching with verified hiring partners based on verified performance metrics.</p>
          </div>
        </div>

        <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap', justifyContent: 'center' }}>
          <Link to="/dashboard" className="prob-primary-btn">
            View My Learning Dashboard →
          </Link>
          <Link to="/coding/progress" className="prob-secondary-btn">
            My Coding Submissions
          </Link>
        </div>
      </div>
    </div>
  );
};

export default CareerPassportPage;
