import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, Lock, ShieldCheck } from 'lucide-react';
import { useAuth } from '../../../context/AuthContext';
import {
  HERO_CHAPTERS,
  HERO_PASSPORT_WEEKS,
  LEARNING_BENTO_DATA
} from '../landingData';
import CodeTypewriter from './CodeTypewriter';
import { smoothScrollToId } from './scrollHelpers';

const HeroSection = ({ reducedMotion = false }) => {
  const { user } = useAuth();
  const [activeIndex, setActiveIndex] = useState(0);
  const sentinelRefs = useRef([]);

  useEffect(() => {
    if (typeof window === 'undefined' || !('IntersectionObserver' in window)) {
      return undefined;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            const idx = Number(entry.target.getAttribute('data-chapter-index'));
            if (!Number.isNaN(idx)) {
              setActiveIndex(idx);
            }
          }
        });
      },
      {
        rootMargin: '-38% 0px -42% 0px',
        threshold: 0
      }
    );

    sentinelRefs.current.forEach((el) => {
      if (el) observer.observe(el);
    });

    return () => observer.disconnect();
  }, []);

  const activeChapter = HERO_CHAPTERS[activeIndex] || HERO_CHAPTERS[0];

  const handleSelectChapter = (idx) => {
    setActiveIndex(idx);
  };

  const renderWorkbenchStage = () => {
    if (activeChapter.id === 'learning') {
      return (
        <div className="lp-hero-stage-panel" aria-live="polite">
          <div className="lp-hero-stage-bar">
            <span>{LEARNING_BENTO_DATA.courseTitle}</span>
            <span className="lp-workbench-mono">3 modules</span>
          </div>
          <div className="lp-hero-stage-list">
            {LEARNING_BENTO_DATA.modules.map((mod) => (
              <div key={mod.id} className="lp-hero-stage-row">
                <div>
                  <strong>{mod.title}</strong>
                  <span>{mod.lessons}</span>
                </div>
                <span className={`lp-status-pill is-${mod.id}`}>{mod.status}</span>
              </div>
            ))}
          </div>
          <div className="lp-workbench-footer">
            <div className="lp-workbench-verdict">
              <CheckCircle2 size={15} strokeWidth={1.5} className="lp-verdict-icon" aria-hidden="true" />
              <span>{LEARNING_BENTO_DATA.checkpoint.assignment}</span>
            </div>
            <span className="lp-workbench-mono">{LEARNING_BENTO_DATA.checkpoint.examStatus}</span>
          </div>
        </div>
      );
    }

    if (activeChapter.id === 'passport') {
      return (
        <div className="lp-hero-stage-panel" aria-live="polite">
          <div className="lp-hero-stage-bar">
            <span>Career Passport · Activity Record</span>
            <span className="lp-workbench-mono">SpaceOne · GitHub · Codeforces</span>
          </div>
          <div className="lp-hero-passport-body">
            <div className="lp-hero-passport-head">
              <div>
                <strong>Aanya Patel</strong>
                <span>B.Tech Computer Science · Private by default</span>
              </div>
              <span className="lp-status-pill is-m1">Verified</span>
            </div>
            <div className="lp-hero-cal-grid" role="img" aria-label="Sample 12-week SpaceOne coding activity intensity grid">
              {HERO_PASSPORT_WEEKS.map((week, wIdx) => (
                <div key={wIdx} className="lp-hero-cal-col">
                  {week.map((lvl, dIdx) => (
                    <span key={dIdx} className={`lp-cal-cell lvl-${lvl}`} />
                  ))}
                </div>
              ))}
            </div>
            <p className="lp-hero-stage-note">
              Platform activity records remain separated by source — never merged into an inflated score.
            </p>
          </div>
          <div className="lp-workbench-footer">
            <div className="lp-workbench-stamp">
              <ShieldCheck size={14} strokeWidth={1.5} aria-hidden="true" />
              <span>Timestamped problem &amp; course ledger</span>
            </div>
          </div>
        </div>
      );
    }

    if (activeChapter.id === 'recruitment') {
      return (
        <div className="lp-hero-stage-panel" aria-live="polite">
          <div className="lp-hero-stage-bar">
            <span>Opt-In Candidate Discovery</span>
            <span className="lp-workbench-mono">Consent enforced server-side</span>
          </div>
          <div className="lp-hero-stage-list">
            <div className="lp-hero-stage-row">
              <div>
                <strong>Demonstrated Skills &amp; Projects</strong>
                <span>Shared when discoverability is enabled</span>
              </div>
              <span className="lp-status-pill is-m1">Visible</span>
            </div>
            <div className="lp-hero-stage-row">
              <div>
                <strong>Direct Contact Email</strong>
                <span>Withheld until invitation is accepted</span>
              </div>
              <span className="lp-status-pill is-m3">
                <Lock size={11} strokeWidth={1.5} /> Private
              </span>
            </div>
          </div>
          <div className="lp-workbench-footer">
            <div className="lp-workbench-stamp">
              <ShieldCheck size={14} strokeWidth={1.5} aria-hidden="true" />
              <span>Public roles open to students and individual learners</span>
            </div>
          </div>
        </div>
      );
    }

    return (
      <div className="lp-hero-stage-panel" aria-live="polite">
        <CodeTypewriter visible />
        <div className="lp-workbench-footer">
          <div className="lp-workbench-verdict">
            <CheckCircle2 size={15} strokeWidth={1.5} className="lp-verdict-icon" aria-hidden="true" />
            <span>3/3 sample checks passed</span>
            <span className="lp-workbench-mono">18 ms · JS</span>
          </div>
          <div className="lp-workbench-stamp">
            <ShieldCheck size={14} strokeWidth={1.5} aria-hidden="true" />
            <span>Career Passport · Private by default</span>
          </div>
        </div>
      </div>
    );
  };

  return (
    <section
      id="hero"
      tabIndex={-1}
      className="lp-scroll-hero"
      aria-labelledby="lp-hero-title"
    >
      <div className="lp-scroll-hero-stage">
        <div className="lp-shell-container lp-hero-grid">
          <div className="lp-hero-copy">
            <h1 id="lp-hero-title" className="lp-hero-title">
              Coursework, code, and verified careers in one workspace
            </h1>

            <p className="lp-hero-sub">
              Structured courses, a multi-language coding judge, skill roadmaps, and a consent-based Career Passport for learners, institutions, and employers.
            </p>

            <div className="lp-hero-ctas">
              <Link
                to={user ? '/dashboard' : '/register'}
                className="lp-btn lp-btn-primary lp-hero-cta-btn"
              >
                {user ? 'Open dashboard' : 'Get started'}
              </Link>

              <a
                href="#arena"
                className="lp-btn lp-btn-hero-secondary lp-hero-cta-btn"
                onClick={(e) => {
                  e.preventDefault();
                  smoothScrollToId('arena', reducedMotion);
                }}
              >
                Explore platform
              </a>
            </div>

            <div className="lp-hero-chapters" role="tablist" aria-label="Workspace chapters">
              {HERO_CHAPTERS.map((chap, idx) => {
                const selected = idx === activeIndex;
                return (
                  <button
                    key={chap.id}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    className={`lp-chapter-btn ${selected ? 'is-active' : ''}`}
                    onClick={() => handleSelectChapter(idx)}
                  >
                    <span className="lp-chapter-num">{chap.num}</span>
                    <span className="lp-chapter-meta">
                      <strong>{chap.label}</strong>
                      {selected && <span className="lp-chapter-desc">{chap.summary}</span>}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="lp-hero-workbench" aria-label="SpaceOne interactive workbench preview">
            <div className="lp-workbench-frame">
              {renderWorkbenchStage()}
            </div>
            <div className="lp-hero-progress-track" aria-hidden="true">
              <div
                className="lp-hero-progress-fill"
                style={{ '--hero-fallback-scale': (activeIndex + 1) / HERO_CHAPTERS.length }}
              />
            </div>
          </div>
        </div>
      </div>

      <div className="lp-scroll-sentinels" aria-hidden="true">
        {HERO_CHAPTERS.map((chap, idx) => (
          <div
            key={chap.id}
            ref={(el) => {
              sentinelRefs.current[idx] = el;
            }}
            data-chapter-index={idx}
            className="lp-scroll-sentinel"
          />
        ))}
      </div>
    </section>
  );
};

export default HeroSection;
