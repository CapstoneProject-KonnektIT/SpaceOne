import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, ExternalLink, GraduationCap, Lock, ShieldCheck } from 'lucide-react';
import { useAuth } from '../../../context/AuthContext';
import { RECRUITMENT_SAMPLE_CANDIDATE } from '../landingData';
import ProductPanel from '../primitives/ProductPanel';

const EXTERNAL_LINKS = [
  { platform: 'GitHub', handle: 'github.com/aanya-example' },
  { platform: 'Codeforces', handle: 'codeforces.com/profile/aanya_ex' }
];

const INTEGRATED_SKILLS = ['JavaScript', 'SQL Indexing', 'Graph Algorithms', 'REST APIs'];

const PassportSection = () => {
  const { user } = useAuth();
  const [discoverable, setDiscoverable] = useState(true);
  const [shareProjects, setShareProjects] = useState(true);
  const [shareEmail, setShareEmail] = useState(false);

  const cand = RECRUITMENT_SAMPLE_CANDIDATE;

  return (
    <section
      id="passport"
      tabIndex={-1}
      className="lp-section lp-band-surface"
      aria-labelledby="lp-passport-heading"
    >
      <div className="lp-container">
        <div className="lp-section-header-row">
          <div>
            <h2 id="lp-passport-heading" className="lp-h2">
              Career Passport and consent-first hiring
            </h2>
            <p className="lp-lead">
              Keep coursework, Coding Arena records, and external coding profiles organized while controlling every field employers can view.
            </p>
          </div>
          <div className="lp-section-links-row">
            <Link to="/passport" className="lp-link-arrow">
              View Career Passport
            </Link>
            <Link to="/careers/opportunities" className="lp-link-arrow is-muted">
              Browse opportunities
            </Link>
          </div>
        </div>

        <div className="lp-two-col-band">
          <ProductPanel
            title="Career Passport Record"
            icon={GraduationCap}
            tag=""
            tone="dark"
            className="lp-band-panel"
          >
            <div className="lp-passport-hero-id">
              <div className="lp-passport-avatar" aria-hidden="true">AP</div>
              <div>
                <h3>{cand.name}</h3>
                <p>Sample Learner Profile · B.Tech CS</p>
              </div>
            </div>

            <div className="lp-passport-tags" aria-label="Sample demonstrated skills">
              {INTEGRATED_SKILLS.map((skill) => (
                <span key={skill}>{skill}</span>
              ))}
            </div>

            <ul className="lp-passport-links">
              {EXTERNAL_LINKS.map((item) => (
                <li key={item.platform}>
                  <div>
                    <strong>{item.platform}</strong>
                    <span>{item.handle}</span>
                  </div>
                  <ExternalLink size={14} strokeWidth={1.5} aria-hidden="true" />
                </li>
              ))}
            </ul>

            <p className="lp-passport-link-note">
              User-added external profile links (not automatically synced or verified).
            </p>
          </ProductPanel>

          <ProductPanel
            title="Student Visibility Controls"
            icon={ShieldCheck}
            tag=""
            tone="dark"
            className="lp-band-panel lp-recruit-privacy-panel"
          >
            <p className="lp-privacy-note">
              Toggle sample visibility preferences to see how candidate records update for verified recruiters:
            </p>

            <div className="lp-toggle-list">
              <label className="lp-toggle-row">
                <input
                  type="checkbox"
                  checked={discoverable}
                  onChange={(e) => setDiscoverable(e.target.checked)}
                />
                <span className="lp-toggle-box" aria-hidden="true">
                  {discoverable && <Check size={12} strokeWidth={1.75} />}
                </span>
                <div>
                  <strong>Allow verified recruiter discovery</strong>
                  <span>Pause or resume visibility anytime</span>
                </div>
              </label>

              <label className="lp-toggle-row">
                <input
                  type="checkbox"
                  checked={shareProjects}
                  disabled={!discoverable}
                  onChange={(e) => setShareProjects(e.target.checked)}
                />
                <span className="lp-toggle-box" aria-hidden="true">
                  {shareProjects && discoverable && <Check size={12} strokeWidth={1.75} />}
                </span>
                <div>
                  <strong>Share roadmap projects &amp; coding links</strong>
                  <span>Control whether portfolio work is shown</span>
                </div>
              </label>

              <label className="lp-toggle-row">
                <input
                  type="checkbox"
                  checked={shareEmail}
                  disabled={!discoverable}
                  onChange={(e) => setShareEmail(e.target.checked)}
                />
                <span className="lp-toggle-box" aria-hidden="true">
                  {shareEmail && discoverable && <Check size={12} strokeWidth={1.75} />}
                </span>
                <div>
                  <strong>Allow direct contact details</strong>
                  <span>Keep email private until you accept an invitation</span>
                </div>
              </label>
            </div>

            {!discoverable ? (
              <div className="lp-recruit-private-box" style={{ marginTop: '12px' }}>
                <Lock size={15} strokeWidth={1.5} />
                <span>Hidden from recruiter discovery immediately.</span>
              </div>
            ) : (
              <div className="lp-recruit-expanded-body" style={{ marginTop: '12px' }}>
                <div className="lp-recruit-field">
                  <span>Projects &amp; Links</span>
                  <strong>{shareProjects ? cand.projectsSummary : 'Withheld by student'}</strong>
                </div>
                <div className="lp-recruit-field">
                  <span>Direct Contact Email</span>
                  <strong>{shareEmail ? 'Shared upon request' : 'Hidden until accepted'}</strong>
                </div>
              </div>
            )}

            <div className="lp-section-links-row lp-recruit-links">
              <Link to={user ? '/careers/visibility' : '/register'} className="lp-link-arrow">
                {user ? 'Manage Visibility' : 'Set up career privacy'}
              </Link>
              <Link to={user ? '/recruiter/onboarding' : '/register'} className="lp-link-arrow is-muted">
                For Employers
              </Link>
            </div>
          </ProductPanel>
        </div>
      </div>
    </section>
  );
};

export default PassportSection;
