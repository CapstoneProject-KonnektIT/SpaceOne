import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { BookOpen, CheckCircle2, Compass, ExternalLink, RotateCcw } from 'lucide-react';
import { useAuth } from '../../../context/AuthContext';
import { AI_SEQUENCE_STAGES, LEARNING_BENTO_DATA } from '../landingData';
import { STAGGER } from '../primitives/motionTokens';
import ProductPanel from '../primitives/ProductPanel';
import { useVisibilityGate } from '../hooks/useLandingMotion';

const TOTAL_STAGES = AI_SEQUENCE_STAGES.length;

const LearningSection = ({ reducedMotion = false }) => {
  const { user } = useAuth();
  const sectionRef = useRef(null);
  const gate = useVisibilityGate(sectionRef, { threshold: 0.2 });

  const [selectedMod, setSelectedMod] = useState('m2');
  const [manualStage, setManualStage] = useState(() => (reducedMotion ? TOTAL_STAGES : 1));
  const autoPlayedRef = useRef(false);
  const timersRef = useRef([]);

  const activeModule =
    LEARNING_BENTO_DATA.modules.find((m) => m.id === selectedMod) ||
    LEARNING_BENTO_DATA.modules[1];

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
      id="learning"
      ref={sectionRef}
      tabIndex={-1}
      className="lp-section lp-band-alt"
      aria-labelledby="lp-learn-heading"
    >
      <div className="lp-container">
        <div className="lp-section-header-row">
          <div>
            <h2 id="lp-learn-heading" className="lp-h2">
              Courses, assessments, and skill roadmaps
            </h2>
            <p className="lp-lead">
              Progress through modular coursework and timed exams, then turn verified skill gaps into a targeted study plan.
            </p>
          </div>
          <div className="lp-section-links-row">
            <Link to="/courses" className="lp-link-arrow">
              Browse courses
            </Link>
            <Link to={user ? '/intelligence' : '/exams'} className="lp-link-arrow is-muted">
              {user ? 'Open AI Coach' : 'View assessments'}
            </Link>
          </div>
        </div>

        <div className="lp-two-col-band">
          <ProductPanel
            title={LEARNING_BENTO_DATA.courseTitle}
            icon={BookOpen}
            tag=""
            tone="dark"
            className="lp-band-panel"
          >
            <div className="lp-lms-modules" role="tablist" aria-label="Sample course modules">
              {LEARNING_BENTO_DATA.modules.map((mod) => {
                const active = mod.id === activeModule.id;
                return (
                  <button
                    key={mod.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    className={`lp-lms-mod-row ${active ? 'is-active' : ''}`}
                    onClick={() => setSelectedMod(mod.id)}
                  >
                    <div>
                      <strong>{mod.title}</strong>
                      <span>{mod.lessons}</span>
                    </div>
                    <span className={`lp-status-pill is-${mod.id}`}>
                      {mod.status === 'Completed' && <CheckCircle2 size={12} strokeWidth={1.5} />}
                      {mod.status}
                    </span>
                  </button>
                );
              })}
            </div>
            <div className="lp-lms-detail-card">
              <p>{activeModule.note}</p>
            </div>

            <div className="lp-bento-list" style={{ marginTop: '12px' }}>
              <div className="lp-bento-list-row">
                <div>
                  <strong>{LEARNING_BENTO_DATA.checkpoint.assignment}</strong>
                  <small>{LEARNING_BENTO_DATA.checkpoint.assignmentStatus}</small>
                </div>
                <span className="lp-status-pill is-m1">Submitted</span>
              </div>
              <div className="lp-bento-list-row">
                <div>
                  <strong>{LEARNING_BENTO_DATA.checkpoint.exam}</strong>
                  <small>{LEARNING_BENTO_DATA.checkpoint.examStatus}</small>
                </div>
                <span className="lp-status-pill is-m2">Timed Exam</span>
              </div>
            </div>
          </ProductPanel>

          <ProductPanel
            title="On-Demand Skill Roadmap"
            icon={Compass}
            tag=""
            tone="dark"
            className="lp-band-panel"
            headerRight={
              !reducedMotion && (
                <button
                  type="button"
                  className="lp-motion-pill"
                  onClick={runSequence}
                  aria-label="Replay AI intelligence sequence"
                >
                  <RotateCcw size={13} strokeWidth={1.5} />
                  <span>Replay</span>
                </button>
              )
            }
          >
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

            <div className="lp-ai-pipeline-compact">
              <div className={`lp-ai-col ${activeStage >= 1 ? 'is-on' : ''}`}>
                <div className="lp-ai-col-label">Activity signals</div>
                <div className="lp-ai-scan-box">
                  <div className="lp-ai-scan-row">
                    <span>Courses</span>
                    <strong>Distributed APIs Track</strong>
                  </div>
                  <div className="lp-ai-scan-row">
                    <span>Arena</span>
                    <strong>Graph Traversal Solved</strong>
                  </div>
                </div>
              </div>

              <div className={`lp-ai-col ${activeStage >= 2 ? 'is-on' : ''}`}>
                <div className="lp-ai-col-label">Detected gaps &amp; links</div>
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

              <div className={`lp-ai-col ${activeStage >= 4 ? 'is-on' : ''}`}>
                <div className="lp-ai-course-chips is-landed">
                  <div className="lp-ai-course-chip">
                    <BookOpen size={14} strokeWidth={1.5} />
                    <div>
                      <strong>Distributed APIs &amp; Caching</strong>
                      <span>SpaceOne Catalog</span>
                    </div>
                  </div>
                  <div className="lp-ai-course-chip">
                    <ExternalLink size={14} strokeWidth={1.5} />
                    <div>
                      <strong>PostgreSQL Indexing Docs</strong>
                      <span>Verified Reference</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </ProductPanel>
        </div>
      </div>
    </section>
  );
};

export default LearningSection;
