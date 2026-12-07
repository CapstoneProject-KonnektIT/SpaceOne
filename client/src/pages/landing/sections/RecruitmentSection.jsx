import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Check, Lock, Search, ShieldCheck } from 'lucide-react';
import { useAuth } from '../../../context/AuthContext';
import { RECRUITMENT_SAMPLE_CANDIDATE } from '../landingData';
import ProductPanel from '../primitives/ProductPanel';
import { useRevealOnce, useVisibilityGate } from '../hooks/useLandingMotion';

const QUERY_TEXT = 'Backend APIs · SQL Indexing';

const RecruitmentSection = ({ reducedMotion = false }) => {
  const { user } = useAuth();
  const sectionRef = useRef(null);
  const visible = useRevealOnce(sectionRef, { reducedMotion });
  const gate = useVisibilityGate(sectionRef, { threshold: 0.2 });

  const [discoverable, setDiscoverable] = useState(true);
  const [shareProjects, setShareProjects] = useState(true);
  const [shareEmail, setShareEmail] = useState(false);

  const [typedQuery, setTypedQuery] = useState(() => (reducedMotion ? QUERY_TEXT : ''));
  const [searchDone, setSearchDone] = useState(() => reducedMotion);
  const [expanded, setExpanded] = useState(true);

  const autoStartedRef = useRef(false);
  const timersRef = useRef([]);

  useEffect(() => {
    if (reducedMotion || !gate.hasEntered || !gate.tabVisible || autoStartedRef.current) return undefined;
    autoStartedRef.current = true;
    for (let i = 1; i <= QUERY_TEXT.length; i += 1) {
      const tId = window.setTimeout(() => {
        setTypedQuery(QUERY_TEXT.slice(0, i));
        if (i === QUERY_TEXT.length) {
          setSearchDone(true);
        }
      }, i * 30);
      timersRef.current.push(tId);
    }
    return () => {
      timersRef.current.forEach((id) => clearTimeout(id));
      timersRef.current = [];
    };
  }, [reducedMotion, gate.hasEntered, gate.tabVisible]);

  const effectiveQuery = reducedMotion ? QUERY_TEXT : typedQuery;
  const resultsReady = reducedMotion || searchDone;
  const cand = RECRUITMENT_SAMPLE_CANDIDATE;

  return (
    <section
      id="recruitment"
      ref={sectionRef}
      tabIndex={-1}
      className={`lp-section lp-band-adaptive-alt lp-reveal ${visible ? 'is-visible' : ''}`}
      aria-labelledby="lp-recruit-heading"
    >
      <div className="lp-container">
        <div className="lp-section-intro">
          <span className="lp-eyebrow">Recruitment &amp; Privacy</span>
          <h2 id="lp-recruit-heading" className="lp-h2">
            Where talent meets <span className="lp-h2-em">opportunity</span>.
          </h2>
          <p className="lp-lead">
            Recruiters search opted-in talent by demonstrated skills, while students stay private by default and choose every shared field.
          </p>
        </div>

        <div className="lp-recruit-split">
          {/* Left: Single Expandable Sample Candidate Showcase */}
          <ProductPanel
            title="Recruiter Discovery & Pipeline"
            icon={Search}
            tag="Illustrative sample data"
            tone="dark"
            className="lp-recruit-dark-panel"
          >
            <div className="lp-recruit-search-input">
              <Search size={14} aria-hidden="true" />
              <span>{effectiveQuery || 'Searching opted-in skills...'}</span>
              {!resultsReady && !reducedMotion && <span className="lp-caret" aria-hidden="true" />}
            </div>

            {!discoverable ? (
              <div className="lp-recruit-private-box">
                <Lock size={15} />
                <span>
                  Sample learner turned discoverability off—hidden from recruiter search results immediately.
                </span>
              </div>
            ) : (
              <div className={`lp-recruit-results ${resultsReady ? 'is-ready' : ''}`}>
                <div className={`lp-recruit-result-card ${expanded ? 'is-selected' : ''}`}>
                  <button
                    type="button"
                    className="lp-recruit-result-trigger"
                    aria-expanded={expanded}
                    onClick={() => setExpanded((v) => !v)}
                  >
                    <div className="lp-recruit-cand-left">
                      <span className="lp-sat-avatar">{cand.initials}</span>
                      <div>
                        <strong>{cand.name}</strong>
                        <span>{cand.subtitle}</span>
                      </div>
                    </div>
                    <span className="lp-shared-badge">
                      <ShieldCheck size={12} />
                      {cand.sharedLabel}
                    </span>
                  </button>

                  <div className="lp-recruit-skill-tags" aria-label="Matched sample skills">
                    {cand.skills.map((skill) => (
                      <span key={skill}>{skill}</span>
                    ))}
                  </div>

                  {expanded && (
                    <div className="lp-recruit-expanded-body">
                      <div className="lp-recruit-field">
                        <span>Projects &amp; Coding Links</span>
                        <strong>{shareProjects ? cand.projectsSummary : 'Withheld by student'}</strong>
                      </div>
                      <div className="lp-recruit-field">
                        <span>Direct Contact Email</span>
                        <strong>{shareEmail ? 'Shared upon request' : 'Hidden until accepted'}</strong>
                      </div>
                      <div className="lp-pipeline-pills">
                        <span>Shortlisted</span>
                        <span>Interview</span>
                        <span>Invitation Sent</span>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}
          </ProductPanel>

          {/* Right: Live Landing-Only Student Visibility Controls */}
          <ProductPanel
            title="Student Visibility Controls"
            icon={ShieldCheck}
            tag=""
            tone="dark"
            className="lp-recruit-privacy-panel"
          >
            <p className="lp-privacy-note">
              No Career Passport field is shared without explicit consent. Toggle below to preview how your visibility choices update recruiter views:
            </p>

            <div className="lp-toggle-list">
              <label className="lp-toggle-row">
                <input
                  type="checkbox"
                  checked={discoverable}
                  onChange={(e) => setDiscoverable(e.target.checked)}
                />
                <span className="lp-toggle-box" aria-hidden="true">
                  {discoverable && <Check size={12} />}
                </span>
                <div>
                  <strong>Allow verified recruiter discovery</strong>
                  <span>Pause or resume visibility anytime.</span>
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
                  {shareProjects && discoverable && <Check size={12} />}
                </span>
                <div>
                  <strong>Share roadmap projects &amp; coding links</strong>
                  <span>Control whether portfolio work is shown.</span>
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
                  {shareEmail && discoverable && <Check size={12} />}
                </span>
                <div>
                  <strong>Allow direct contact details</strong>
                  <span>Keep email private until you accept an invitation.</span>
                </div>
              </label>
            </div>

            <div className="lp-section-links-row lp-recruit-links">
              <Link to={user ? '/careers/visibility' : '/register'} className="lp-link-arrow">
                {user ? 'Manage Visibility' : 'Set up your Career Privacy'}
                <ArrowRight size={14} className="lp-arrow" />
              </Link>
              <Link to={user ? '/recruiter/onboarding' : '/register'} className="lp-link-arrow is-muted">
                For Recruiters
                <ArrowRight size={14} className="lp-arrow" />
              </Link>
            </div>
          </ProductPanel>
        </div>
      </div>
    </section>
  );
};

export default RecruitmentSection;
