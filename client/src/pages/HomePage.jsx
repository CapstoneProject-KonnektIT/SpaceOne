import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

const HomePage = () => {
  const { user } = useAuth();

  const modules = [
    {
      id: 'm1',
      number: '01',
      title: 'Identity & Authentication',
      tagline: 'Federated Campus & Global Identity',
      desc: 'Independent, persistent student accounts with multi-tenant institutional isolation, secure JWT rotation, and granular role privileges.',
      badge: 'Active & Verified',
      icon: '🛡️',
      color: 'blue'
    },
    {
      id: 'm2',
      number: '02',
      title: 'Learning & Assessments',
      tagline: 'Interactive Courses & Timed Exams',
      desc: 'Comprehensive course player, idempotent progress tracking, assignment grading, and server-side timed exams with automated MCQ scoring.',
      badge: 'Active & Verified',
      icon: '📚',
      color: 'emerald'
    },
    {
      id: 'm3',
      number: '03',
      title: 'Coding & Competitive Programming',
      tagline: 'Online Judge & Code Sandbox',
      desc: 'Practice algorithms in an isolated sandbox runner, submit code with instant verdicts, track problem stats, and compete in timed contest arenas.',
      badge: 'Core Engine',
      icon: '⚡',
      color: 'amber'
    },
    {
      id: 'm4',
      number: '04',
      title: 'Hackathons & Team Formation',
      tagline: 'Collaborative Innovation Hub',
      desc: 'Find teammates by skill match, register for campus & global hackathons, submit milestone deliverables, and undergo peer & jury judging.',
      badge: 'Collaborative',
      icon: '🚀',
      color: 'purple'
    },
    {
      id: 'm5',
      number: '05',
      title: 'Events & Campus Communities',
      tagline: 'Discussions & Student Social Network',
      desc: 'Rich discussion threads, campus announcements, event discovery, threaded comments, and community moderation workflows.',
      badge: 'Social & Campus',
      icon: '🌐',
      color: 'indigo'
    },
    {
      id: 'm6',
      number: '06',
      title: 'Gamification & Recognition',
      tagline: 'XP, Verifiable Badges & Certificates',
      desc: 'Earn experience points for every milestone, unlock verified credentials, climb platform leaderboards, and receive real-time notifications.',
      badge: 'Gamified',
      icon: '🏆',
      color: 'rose'
    }
  ];

  return (
    <div className="landing-page-root">
      {/* Hero Section */}
      <section className="landing-hero-section">
        <div className="landing-hero-content">
          <div className="hero-pill-badge">
            <span className="pill-dot"></span> SpaceOne v1.0 • Student Unified Space
          </div>
          <h1 className="hero-main-title">
            The All-In-One Platform for <span className="gradient-text">Learning, Coding & Campus Life</span>
          </h1>
          <p className="hero-description">
            SpaceOne unifies your academic courses, competitive programming gym, hackathon teams, 
            and campus community into one seamless, high-performance ecosystem.
          </p>

          <div className="hero-cta-group">
            {user ? (
              <Link to="/dashboard" className="btn-hero-primary">
                🚀 Open My Dashboard
              </Link>
            ) : (
              <>
                <Link to="/register" className="btn-hero-primary">
                  Get Started Free →
                </Link>
                <Link to="/login" className="btn-hero-secondary">
                  Sign In to Account
                </Link>
              </>
            )}
            <Link to="/courses" className="btn-hero-outline">
              Browse Course Catalogue
            </Link>
          </div>

          {/* Quick Metrics Bar */}
          <div className="hero-stats-strip">
            <div className="stat-item">
              <span className="stat-number">6</span>
              <span className="stat-label">Unified Modules</span>
            </div>
            <div className="stat-divider"></div>
            <div className="stat-item">
              <span className="stat-number">100%</span>
              <span className="stat-label">MERN Architecture</span>
            </div>
            <div className="stat-divider"></div>
            <div className="stat-item">
              <span className="stat-number">0</span>
              <span className="stat-label">Vendor Lock-in</span>
            </div>
            <div className="stat-divider"></div>
            <div className="stat-item">
              <span className="stat-number">Multi-Tenant</span>
              <span className="stat-label">Campus Federation</span>
            </div>
          </div>
        </div>
      </section>

      {/* 6 Modules Architecture Grid */}
      <section className="modules-overview-section">
        <div className="section-header-center">
          <h2 className="section-title">Engineered Around 6 Pillars</h2>
          <p className="section-subtitle">
            Strict domain boundaries powered by a shared Event Bus and high-speed REST APIs.
          </p>
        </div>

        <div className="modules-card-grid">
          {modules.map((m) => (
            <div key={m.id} className={`module-showcase-card card-border-${m.color}`}>
              <div className="module-card-top">
                <span className="module-index-num">{m.number}</span>
                <span className="module-pill-tag">{m.badge}</span>
              </div>
              <div className="module-icon-large">{m.icon}</div>
              <h3 className="module-title-text">{m.title}</h3>
              <h4 className="module-tagline-text">{m.tagline}</h4>
              <p className="module-desc-text">{m.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Campus & Institution Integration Banner */}
      <section className="campus-banner-section">
        <div className="campus-banner-card">
          <div className="campus-banner-text">
            <h2>Built for Both Global Learners and University Campuses</h2>
            <p>
              Whether you are an independent developer sharpening your skills or a university 
              student enrolled in an official degree track, SpaceOne preserves your records, 
              transcripts, and standing across institutions.
            </p>
          </div>
          <div className="campus-banner-action">
            <Link to="/courses" className="btn-hero-primary">
              Explore Courses & Exams →
            </Link>
          </div>
        </div>
      </section>

      {/* Bottom CTA Banner */}
      <section className="landing-footer-cta">
        <h2>Ready to level up your engineering journey?</h2>
        <p>Join SpaceOne today and connect your learning, coding, and hackathons in one place.</p>
        <div className="footer-cta-buttons">
          {user ? (
            <Link to="/dashboard" className="btn-hero-primary">
              Launch Dashboard
            </Link>
          ) : (
            <Link to="/register" className="btn-hero-primary">
              Create Free Account →
            </Link>
          )}
        </div>
      </section>
    </div>
  );
};

export default HomePage;
