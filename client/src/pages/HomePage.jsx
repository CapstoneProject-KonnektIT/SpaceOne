import { Link } from 'react-router-dom';
import { Shield, BookOpen, Code2, Link2, Award, Settings2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import BrandMark from '../components/ui/BrandMark';

const CURRENT_YEAR = new Date().getFullYear();

const CAPABILITIES = [
  {
    id: 'identity',
    title: 'Identity & Multi-Tenant RBAC',
    description:
      'Persistent learner accounts, Google & GitHub sign-in, OTP verification, and tenant-isolated institutional roles.',
    Icon: Shield
  },
  {
    id: 'learning',
    title: 'Courses, Assignments & Exams',
    description:
      'Structured curricula, idempotent lesson tracking, role-based assignments with student alerts, and timed assessments.',
    Icon: BookOpen
  },
  {
    id: 'coding',
    title: 'Coding Arena & Sandbox',
    description:
      'Curated algorithm challenges with multi-language code execution, automated hidden test judging, and submission analytics.',
    Icon: Code2
  },
  {
    id: 'coding-profiles',
    title: 'Coding Profiles',
    description:
      'Add custom external coding and professional profile links to your account and showcase them directly on your Career Passport.',
    Icon: Link2
  },
  {
    id: 'passport',
    title: 'Career Passport',
    description:
      'Aggregate verified coding activity, institutional memberships, and external coding profiles in a single structured record.',
    Icon: Award
  },
  {
    id: 'admin',
    title: 'Platform & Campus Governance',
    description:
      'Centralized administration for institutions, memberships, verification documents, audit logs, and execution quotas.',
    Icon: Settings2
  }
];

const HomePage = () => {
  const { user } = useAuth();

  return (
    <div className="so-landing">
      {/* Hero */}
      <section className="so-hero">
        <div className="so-hero-eyebrow">SpaceOne • All In One</div>
        <h1 className="so-hero-title">
          One focused workspace for <span className="so-hero-accent">learning, coding, and campus life</span>
        </h1>
        <p className="so-hero-desc">
          Courses, timed assessments, algorithmic practice, and your connected coding profiles—unified under one clean, multi-tenant platform.
        </p>

        <div className="so-hero-actions">
          {user ? (
            <Link to="/dashboard" className="btn btn-primary">
              Open Dashboard
            </Link>
          ) : (
            <>
              <Link to="/register" className="btn btn-primary">
                Create free account
              </Link>
              <Link to="/login" className="btn btn-secondary">
                Sign in
              </Link>
            </>
          )}
          <Link to="/courses" className="btn btn-outline">
            Browse courses
          </Link>
        </div>
      </section>

      {/* Capabilities */}
      <section className="so-landing-section">
        <h2 className="so-section-heading">Built as one cohesive system</h2>
        <p className="so-section-sub">
          Every workflow shares the same identity, permissions, and clean interface.
        </p>

        <div className="so-feature-grid">
          {CAPABILITIES.map(({ id, title, description, Icon }) => (
            <article key={id} className="so-feature-card">
              <div className="so-feature-icon" aria-hidden="true">
                <Icon size={18} strokeWidth={1.9} />
              </div>
              <h3>{title}</h3>
              <p>{description}</p>
            </article>
          ))}
        </div>
      </section>

      {/* Institutional & Independent Support */}
      <section className="so-landing-section">
        <div
          className="card"
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '1.5rem',
            flexWrap: 'wrap',
            padding: '1.5rem 1.75rem'
          }}
        >
          <div style={{ maxWidth: '620px' }}>
            <h2 className="so-section-heading" style={{ fontSize: '1.15rem', marginBottom: '0.35rem' }}>
              Designed for individual learners and universities alike
            </h2>
            <p style={{ color: 'var(--color-text-secondary)', fontSize: '0.9rem', lineHeight: 1.55 }}>
              Keep your personal learning record and coding profiles across semesters and institutions with strict tenant isolation.
            </p>
          </div>
          <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
            <Link to={user ? '/coding' : '/register'} className="btn btn-primary">
              {user ? 'Open Coding Arena' : 'Get started'}
            </Link>
            <Link to="/exams" className="btn btn-secondary">
              Explore exams
            </Link>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="so-landing-footer">
        <BrandMark size={22} subtitle="All In One" />
        <div style={{ display: 'flex', gap: '1.25rem', flexWrap: 'wrap' }}>
          <Link to="/courses" style={{ color: 'inherit', textDecoration: 'none' }}>Courses</Link>
          <Link to="/coding" style={{ color: 'inherit', textDecoration: 'none' }}>Coding Arena</Link>
          <Link to="/exams" style={{ color: 'inherit', textDecoration: 'none' }}>Assessments</Link>
          <span>© {CURRENT_YEAR} SpaceOne</span>
        </div>
      </footer>
    </div>
  );
};

export default HomePage;
