import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Award, BookOpen, CheckCircle2, ClipboardCheck } from 'lucide-react';
import { useTheme } from '../../../context/ThemeContext';
import { LEARNING_BENTO_DATA } from '../landingData';
import ProductPanel from '../primitives/ProductPanel';
import { useRevealOnce } from '../hooks/useLandingMotion';

const LearningSection = ({ reducedMotion = false }) => {
  const { isDark } = useTheme();
  const sectionRef = useRef(null);
  const visible = useRevealOnce(sectionRef, { reducedMotion });
  const [selectedMod, setSelectedMod] = useState('m2');

  const activeModule =
    LEARNING_BENTO_DATA.modules.find((m) => m.id === selectedMod) ||
    LEARNING_BENTO_DATA.modules[1];
  const panelTone = isDark ? 'dark' : 'light';

  return (
    <section
      id="learning"
      ref={sectionRef}
      tabIndex={-1}
      className={`lp-section lp-band-light lp-reveal ${visible ? 'is-visible' : ''}`}
      aria-labelledby="lp-learn-heading"
    >
      <div className="lp-container">
        <div className="lp-section-header-row">
          <div>
            <span className="lp-eyebrow">Learning Management</span>
            <h2 id="lp-learn-heading" className="lp-h2">
              Learning that <span className="lp-h2-em-light">moves with you</span>.
            </h2>
            <p className="lp-lead">
              Follow modular lessons, submit assignments, and complete timed assessments inside one organized course flow.
            </p>
          </div>
          <div className="lp-section-meta-actions">
            <span className="lp-preview-tag">Product preview</span>
            <div className="lp-section-links-row">
              <Link to="/courses" className="lp-link-arrow">
                Browse courses
                <ArrowRight size={14} className="lp-arrow" />
              </Link>
              <Link to="/exams" className="lp-link-arrow is-muted">
                View assessments
                <ArrowRight size={14} className="lp-arrow" />
              </Link>
            </div>
          </div>
        </div>

        {/* Focused 3-Tile LMS Bento */}
        <div className={`lp-bento-grid ${visible ? 'is-animated' : ''}`}>
          {/* Tile 1: Course Module Player */}
          <ProductPanel
            title={LEARNING_BENTO_DATA.courseTitle}
            icon={BookOpen}
            tag=""
            tone={panelTone}
            interactiveGlow={isDark}
            className="lp-bento-tile lp-bento-player"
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
                      {mod.status === 'Completed' && <CheckCircle2 size={12} />}
                      {mod.status}
                    </span>
                  </button>
                );
              })}
            </div>
            <div className="lp-lms-detail-card">
              <p>{activeModule.note}</p>
            </div>
          </ProductPanel>

          {/* Tile 2: Assignments & Timed Exam Checkpoint */}
          <ProductPanel
            title="Assignments & Timed Exams"
            icon={ClipboardCheck}
            tag=""
            tone={panelTone}
            interactiveGlow={isDark}
            className="lp-bento-tile lp-bento-checkpoint"
          >
            <div className="lp-bento-list">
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

          {/* Tile 3: Structured Milestones */}
          <ProductPanel
            title="Structured Milestones"
            icon={Award}
            tag=""
            tone={panelTone}
            interactiveGlow={isDark}
            className="lp-bento-tile lp-bento-milestones"
          >
            <div className="lp-bento-list">
              {LEARNING_BENTO_DATA.milestones.map((item, i) => (
                <div key={item.label} className="lp-bento-list-row">
                  <strong>{item.label}</strong>
                  <span className={`lp-status-pill is-m${i + 1}`}>{item.state}</span>
                </div>
              ))}
            </div>
          </ProductPanel>
        </div>
      </div>
    </section>
  );
};

export default LearningSection;
