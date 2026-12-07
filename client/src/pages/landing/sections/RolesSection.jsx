import { useRef, useState } from 'react';
import {
  BookOpen,
  Building2,
  CheckCircle2,
  ClipboardList,
  Compass,
  FolderGit2,
  Search,
  ShieldCheck,
  Users
} from 'lucide-react';
import { useTheme } from '../../../context/ThemeContext';
import { AUDIENCE_STAGES } from '../landingData';
import ProductPanel from '../primitives/ProductPanel';
import { useRevealOnce } from '../hooks/useLandingMotion';

const RolesSection = ({ reducedMotion = false }) => {
  const { isDark } = useTheme();
  const sectionRef = useRef(null);
  const visible = useRevealOnce(sectionRef, { reducedMotion });
  const [activeId, setActiveId] = useState(AUDIENCE_STAGES[0].id);
  const tabRefs = useRef([]);

  const activeAudience = AUDIENCE_STAGES.find((a) => a.id === activeId) || AUDIENCE_STAGES[0];
  const panelTone = isDark ? 'dark' : 'light';

  const handleTabKeyDown = (e, idx) => {
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      const nextIdx = (idx + 1) % AUDIENCE_STAGES.length;
      setActiveId(AUDIENCE_STAGES[nextIdx].id);
      tabRefs.current[nextIdx]?.focus();
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      const prevIdx = (idx - 1 + AUDIENCE_STAGES.length) % AUDIENCE_STAGES.length;
      setActiveId(AUDIENCE_STAGES[prevIdx].id);
      tabRefs.current[prevIdx]?.focus();
    }
  };

  return (
    <section
      id="roles"
      ref={sectionRef}
      tabIndex={-1}
      className={`lp-section lp-band-adaptive lp-reveal ${visible ? 'is-visible' : ''}`}
      aria-labelledby="lp-roles-heading"
    >
      <div className="lp-container">
        <div className="lp-section-intro is-centered">
          <span className="lp-eyebrow">Built for Every Role</span>
          <h2 id="lp-roles-heading" className="lp-h2">
            Built for the <span className="lp-h2-em">entire ecosystem</span>.
          </h2>
          <p className="lp-lead">
            Explore role-specific workspaces for learners, teachers running courses, institutions managing campus cohorts, and verified recruiters.
          </p>
        </div>

        {/* Accessible Scrollable Tablist of 4 Consolidated Audiences */}
        <div className="lp-audience-tabs" role="tablist" aria-label="SpaceOne audience roles">
          {AUDIENCE_STAGES.map((aud, idx) => {
            const selected = aud.id === activeAudience.id;
            return (
              <button
                key={aud.id}
                ref={(el) => {
                  tabRefs.current[idx] = el;
                }}
                type="button"
                id={`aud-tab-${aud.id}`}
                role="tab"
                aria-selected={selected}
                tabIndex={selected ? 0 : -1}
                className={`lp-audience-tab ${selected ? 'is-selected' : ''}`}
                onClick={() => setActiveId(aud.id)}
                onKeyDown={(e) => handleTabKeyDown(e, idx)}
              >
                {aud.label}
              </button>
            );
          })}
        </div>

        {/* Single Clean Stage Without 3D Hover Tilt */}
        <ProductPanel
          key={activeAudience.id}
          role="tabpanel"
          aria-labelledby={`aud-tab-${activeAudience.id}`}
          tabIndex={0}
          title={`${activeAudience.label} Workspace`}
          tag="Product preview"
          tone={panelTone}
          interactiveGlow={isDark}
          tilt={false}
          className="lp-audience-stage-panel"
        >
          <div className="lp-aud-header">
            <h3>{activeAudience.headline}</h3>
            <p>{activeAudience.summary}</p>
          </div>

          {activeAudience.mode === 'learners' && (
            <div className="lp-aud-layout-progress">
              <div className="lp-aud-box">
                <span className="lp-aud-label">
                  <BookOpen size={14} /> Learning &amp; Practice Flow
                </span>
                <ul className="lp-aud-list">
                  <li>Structured Courses &amp; Timed Exams</li>
                  <li>Multi-Language Coding Arena</li>
                  <li>On-Demand Custom AI Study Roadmaps</li>
                </ul>
              </div>
              <div className="lp-aud-box">
                <span className="lp-aud-label">
                  <FolderGit2 size={14} /> Portable Career Record
                </span>
                <ul className="lp-aud-list">
                  <li>
                    <Compass size={12} /> Roadmap Projects &amp; External Profile Links
                  </li>
                  <li>
                    <CheckCircle2 size={12} /> Private by Default Until Shared
                  </li>
                </ul>
              </div>
            </div>
          )}

          {activeAudience.mode === 'class' && (
            <div className="lp-aud-layout-class">
              <div className="lp-aud-box">
                <span className="lp-aud-label">
                  <ClipboardList size={14} /> Course &amp; Assessment Authoring
                </span>
                <ul className="lp-aud-list">
                  <li>Module &amp; Assignment Builder</li>
                  <li>AI Exam Generator · Saved as Teacher Draft</li>
                </ul>
              </div>
              <div className="lp-aud-box">
                <span className="lp-aud-label">
                  <CheckCircle2 size={14} /> Grading &amp; Feedback
                </span>
                <p className="lp-aud-subnote">
                  Student submissions, rubric feedback, and approvals always stay under instructor control.
                </p>
              </div>
            </div>
          )}

          {activeAudience.mode === 'institution' && (
            <div className="lp-aud-layout-institution">
              <div className="lp-aud-inst-card">
                <Building2 size={16} />
                <div>
                  <strong>Tenant-Isolated Campus Portal</strong>
                  <span>Scoped memberships, verification documents &amp; RBAC roles</span>
                </div>
              </div>
              <div className="lp-aud-inst-card">
                <Users size={16} />
                <div>
                  <strong>Cohort Insights</strong>
                  <span>Aggregate campus activity summaries respecting student privacy</span>
                </div>
              </div>
            </div>
          )}

          {activeAudience.mode === 'search' && (
            <div className="lp-aud-layout-search">
              <div className="lp-aud-search-bar">
                <Search size={14} />
                <span>Skill Filter: REST APIs · Graph Algorithms · Opted-in</span>
              </div>
              <div className="lp-aud-cand-strip">
                <strong>Aanya Patel (Sample)</strong>
                <span className="lp-shared-badge">
                  <ShieldCheck size={12} /> Shared by student
                </span>
              </div>
            </div>
          )}
        </ProductPanel>
      </div>
    </section>
  );
};

export default RolesSection;
