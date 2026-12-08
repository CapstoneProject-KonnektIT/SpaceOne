import { useRef } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ExternalLink, FolderGit2, GraduationCap, Link2 } from 'lucide-react';
import { useTheme } from '../../../context/ThemeContext';
import ProductPanel from '../primitives/ProductPanel';
import { useRevealOnce } from '../hooks/useLandingMotion';

const EXTERNAL_LINKS = [
  { platform: 'GitHub', handle: 'github.com/aanya-example' },
  { platform: 'LeetCode', handle: 'leetcode.com/u/aanya-example' },
  { platform: 'CodeChef', handle: 'codechef.com/users/aanya_ex' }
];

const INTEGRATED_SKILLS = ['JavaScript', 'SQL Indexing', 'Graph Algorithms', 'REST APIs', 'System Design'];

const PassportSection = ({ reducedMotion = false }) => {
  const { isDark } = useTheme();
  const sectionRef = useRef(null);
  const visible = useRevealOnce(sectionRef, { reducedMotion });
  const panelTone = isDark ? 'dark' : 'light';

  return (
    <section
      id="passport"
      ref={sectionRef}
      tabIndex={-1}
      className={`lp-section lp-band-light lp-reveal ${visible ? 'is-visible' : ''}`}
      aria-labelledby="lp-passport-heading"
    >
      <div className="lp-container">
        <div className="lp-section-header-row">
          <div>
            <span className="lp-eyebrow">Career Passport</span>
            <h2 id="lp-passport-heading" className="lp-h2">
              Your career, <span className="lp-h2-em-light">in one place</span>.
            </h2>
            <p className="lp-lead">
              Keep demonstrated skills, roadmap projects, and user-provided external coding profile links organized on one record.
            </p>
          </div>
          <div className="lp-section-meta-actions">
            <span className="lp-preview-tag">Product preview</span>
            <Link to="/passport" className="lp-link-arrow">
              View Career Passport
              <ArrowRight size={15} className="lp-arrow" />
            </Link>
          </div>
        </div>

        {/* Clean 3-Panel Connected Constellation */}
        <div className={`lp-passport-constellation ${visible ? 'is-connected' : ''}`}>
          <svg className="lp-passport-wires" viewBox="0 0 1000 320" preserveAspectRatio="none" aria-hidden="true">
            <line x1="320" y1="160" x2="365" y2="160" className="lp-wire-line" />
            <line x1="635" y1="160" x2="680" y2="160" className="lp-wire-line" />
          </svg>

          {/* Panel 1: Roadmap Projects */}
          <ProductPanel
            title="Roadmap Projects"
            icon={FolderGit2}
            tag=""
            tone={panelTone}
            interactiveGlow={isDark}
            className="lp-passport-col-panel"
          >
            <div className="lp-passport-item">
              <strong>API Architecture &amp; Caching</strong>
              <span>Continued from AI roadmap</span>
            </div>
            <div className="lp-passport-item">
              <strong>Weighted Service Routing</strong>
              <span>Coding Arena submission</span>
            </div>
            <div className="lp-passport-item">
              <strong>SQL Query Plan Analyzer</strong>
              <span>Course assignment work</span>
            </div>
          </ProductPanel>

          {/* Panel 2: Central Profile Summary with Integrated Skills */}
          <ProductPanel
            title="Career Passport"
            icon={GraduationCap}
            tag=""
            tone={panelTone}
            interactiveGlow={isDark}
            className="lp-passport-center-card"
          >
            <div className="lp-passport-hero-id">
              <div className="lp-passport-avatar" aria-hidden="true">AP</div>
              <div>
                <h3>Aanya Patel</h3>
                <p>Sample Learner Profile · B.Tech CS</p>
              </div>
            </div>
            <p className="lp-passport-summary-note">
              Unifies coursework, Coding Arena solutions, institutional memberships, and linked profiles.
            </p>
            <div className="lp-passport-tags" aria-label="Sample demonstrated skills">
              {INTEGRATED_SKILLS.map((skill) => (
                <span key={skill}>{skill}</span>
              ))}
            </div>
          </ProductPanel>

          {/* Panel 3: Linked Coding Profiles (Manual URLs Only) */}
          <ProductPanel
            title="Linked Coding Profiles"
            icon={Link2}
            tag=""
            tone={panelTone}
            interactiveGlow={isDark}
            className="lp-passport-col-panel"
          >
            <ul className="lp-passport-links">
              {EXTERNAL_LINKS.map((item) => (
                <li key={item.platform}>
                  <div>
                    <strong>{item.platform}</strong>
                    <span>{item.handle}</span>
                  </div>
                  <ExternalLink size={14} aria-hidden="true" />
                </li>
              ))}
            </ul>
            <p className="lp-passport-link-note">
              User-added external profile links (not automatically synced or verified).
            </p>
          </ProductPanel>
        </div>
      </div>
    </section>
  );
};

export default PassportSection;
