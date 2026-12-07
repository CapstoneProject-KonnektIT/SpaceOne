import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, BookOpen, ExternalLink, RotateCcw, Sparkles } from 'lucide-react';
import { useAuth } from '../../../context/AuthContext';
import { AI_SEQUENCE_STAGES } from '../landingData';
import { STAGGER } from '../primitives/motionTokens';
import ProductPanel from '../primitives/ProductPanel';
import { useRevealOnce, useVisibilityGate } from '../hooks/useLandingMotion';

const TOTAL_STAGES = AI_SEQUENCE_STAGES.length;

const IntelligenceSection = ({ reducedMotion = false }) => {
  const { user } = useAuth();
  const sectionRef = useRef(null);
  const visible = useRevealOnce(sectionRef, { reducedMotion });
  const gate = useVisibilityGate(sectionRef, { threshold: 0.2 });

  const [manualStage, setManualStage] = useState(() => (reducedMotion ? TOTAL_STAGES : 1));
  const autoPlayedRef = useRef(false);
  const timersRef = useRef([]);

  const clearSequenceTimers = () => {
    timersRef.current.forEach((id) => clearTimeout(id));
    timersRef.current = [];
  };

  const runSequence = () => {
    clearSequenceTimers();
    if (reducedMotion) {
      setManualStage(TOTAL_STAGES);
      return;
    }
    setManualStage(1);
    for (let s = 2; s <= TOTAL_STAGES; s += 1) {
      const id = window.setTimeout(() => {
        setManualStage(s);
      }, (s - 1) * STAGGER.aiStage);
      timersRef.current.push(id);
    }
  };

  useEffect(() => {
    if (reducedMotion || !gate.hasEntered || !gate.tabVisible || autoPlayedRef.current) {
      return undefined;
    }
    autoPlayedRef.current = true;
    for (let s = 2; s <= TOTAL_STAGES; s += 1) {
      const id = window.setTimeout(() => {
        setManualStage(s);
      }, (s - 1) * STAGGER.aiStage);
      timersRef.current.push(id);
    }
    return () => clearSequenceTimers();
  }, [reducedMotion, gate.hasEntered, gate.tabVisible]);

  const activeStage = reducedMotion ? TOTAL_STAGES : manualStage;
  const stageMeta = AI_SEQUENCE_STAGES[activeStage - 1] || AI_SEQUENCE_STAGES[0];

  const handleSelectStage = (stageNum) => {
    clearSequenceTimers();
    autoPlayedRef.current = true;
    setManualStage(stageNum);
  };

  return (
    <section
      id="intelligence"
      ref={sectionRef}
      tabIndex={-1}
      className={`lp-section lp-band-indigo lp-reveal ${visible ? 'is-visible' : ''}`}
      aria-labelledby="lp-ai-heading"
    >
      <div className="lp-hero-grid-field" aria-hidden="true" />
      <div className="lp-container">
        <div className="lp-section-header-row">
          <div>
            <span className="lp-eyebrow">SpaceOne Intelligence</span>
            <h2 id="lp-ai-heading" className="lp-h2">
              Intelligence that <span className="lp-h2-em">moves you forward</span>.
            </h2>
            <p className="lp-lead">
              On-demand skill analysis, custom topic roadmaps, and course guidance grounded in your coursework and code.
            </p>
          </div>
          <Link to={user ? '/intelligence' : '/register'} className="lp-link-arrow">
            {user ? 'Open AI Intelligence' : 'Get started with AI Coach'}
            <ArrowRight size={15} className="lp-arrow" />
          </Link>
        </div>

        {/* Centerpiece 5-Stage Sequence */}
        <ProductPanel
          title="Personalized Skill-to-Roadmap Sequence"
          icon={Sparkles}
          tag="Illustrative analysis"
          tone="dark"
          className="lp-ai-centerpiece"
          headerRight={
            !reducedMotion && (
              <button
                type="button"
                className="lp-motion-pill"
                onClick={runSequence}
                aria-label="Replay AI intelligence sequence"
              >
                <RotateCcw size={12} />
                <span>Replay</span>
              </button>
            )
          }
        >
          {/* Stepper + Compact Single-Line Status */}
          <div className="lp-ai-controls-row">
            <div className="lp-ai-stepper" role="tablist" aria-label="AI sequence steps">
              {AI_SEQUENCE_STAGES.map((st) => {
                const reached = activeStage >= st.id;
                const current = activeStage === st.id;
                return (
                  <button
                    key={st.id}
                    type="button"
                    role="tab"
                    aria-selected={current}
                    className={`lp-ai-step-dot ${reached ? 'is-reached' : ''} ${current ? 'is-current' : ''}`}
                    onClick={() => handleSelectStage(st.id)}
                  >
                    <span className="lp-ai-step-num">{st.id}</span>
                    <span className="lp-ai-step-short">{st.short}</span>
                  </button>
                );
              })}
            </div>

            <div className="lp-ai-status-line" aria-live="polite">
              <strong>{stageMeta.label}</strong>
              <span> — {stageMeta.note}</span>
            </div>
          </div>

          <div className="lp-ai-pipeline-grid">
            <div className={`lp-ai-col ${activeStage >= 1 ? 'is-on' : ''}`}>
              <div className="lp-ai-col-label">1 · Profile Fields</div>
              <div className="lp-ai-scan-box">
                <div className="lp-ai-scan-row">
                  <span>Courses</span>
                  <strong>Distributed APIs Track</strong>
                </div>
                <div className="lp-ai-scan-row">
                  <span>Arena</span>
                  <strong>Graph Traversal Solved</strong>
                </div>
                <div className="lp-ai-scan-row">
                  <span>Goal</span>
                  <strong>Backend Systems</strong>
                </div>
              </div>
            </div>

            <div className={`lp-ai-col ${activeStage >= 2 ? 'is-on' : ''}`}>
              <div className="lp-ai-col-label">2–3 · Skills &amp; Gaps</div>
              <div className="lp-ai-nodes-wrap">
                <span className="lp-skill-node is-lit">JavaScript</span>
                <span className="lp-skill-node is-lit">Graphs</span>
                <span className={`lp-skill-node ${activeStage >= 3 ? 'is-gap' : ''}`}>
                  API Caching
                </span>
                <span className={`lp-skill-node ${activeStage >= 3 ? 'is-gap' : ''}`}>
                  Query Plans
                </span>
              </div>
            </div>

            <div className={`lp-ai-col is-wide ${activeStage >= 4 ? 'is-on' : ''}`}>
              <div className="lp-ai-col-label">4–5 · Personalized Path &amp; Courses</div>
              <div className="lp-ai-path-box">
                <svg className="lp-ai-svg" viewBox="0 0 280 42" aria-hidden="true">
                  <line x1="20" y1="21" x2="260" y2="21" className="lp-ai-svg-track" />
                  <line
                    x1="20"
                    y1="21"
                    x2="260"
                    y2="21"
                    className={`lp-ai-svg-line ${activeStage >= 4 ? 'is-drawn' : ''}`}
                  />
                  <circle cx="24" cy="21" r="5" className="lp-path-node is-done" />
                  <circle cx="140" cy="21" r="6" className="lp-path-node is-current" />
                  <circle cx="256" cy="21" r="5" className="lp-path-node is-done" />
                </svg>

                <div className={`lp-ai-course-chips ${activeStage >= 5 ? 'is-landed' : ''}`}>
                  <div className="lp-ai-course-chip">
                    <BookOpen size={13} />
                    <div>
                      <strong>Distributed APIs &amp; Caching</strong>
                      <span>SpaceOne Catalog</span>
                    </div>
                  </div>
                  <div className="lp-ai-course-chip">
                    <ExternalLink size={13} />
                    <div>
                      <strong>PostgreSQL Indexing Docs</strong>
                      <span>Verified External Resource</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </ProductPanel>
      </div>
    </section>
  );
};

export default IntelligenceSection;
