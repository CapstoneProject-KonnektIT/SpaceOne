import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, Code2, Loader2, Play, RotateCcw } from 'lucide-react';
import { ARENA_LANGUAGES } from '../landingData';
import { STAGGER } from '../primitives/motionTokens';
import ProductPanel from '../primitives/ProductPanel';

const ArenaSection = ({ reducedMotion = false }) => {

  const [langId, setLangId] = useState('javascript');
  const activeLang = ARENA_LANGUAGES.find((l) => l.id === langId) || ARENA_LANGUAGES[0];
  const tabRefs = useRef([]);

  const [runState, setRunState] = useState('idle');
  const [passedCount, setPassedCount] = useState(0);
  const runTimersRef = useRef([]);

  const clearRunTimers = useCallback(() => {
    runTimersRef.current.forEach((id) => clearTimeout(id));
    runTimersRef.current = [];
  }, []);

  useEffect(() => () => clearRunTimers(), [clearRunTimers]);

  const selectLanguage = (nextId) => {
    clearRunTimers();
    setRunState('idle');
    setPassedCount(0);
    setLangId(nextId);
  };

  const handleSimulatedRun = () => {
    clearRunTimers();
    setPassedCount(0);

    if (reducedMotion) {
      setRunState('accepted');
      setPassedCount(activeLang.tests.length);
      return;
    }

    setRunState('running');
    activeLang.tests.forEach((_, idx) => {
      const id = window.setTimeout(() => {
        setPassedCount(idx + 1);
        if (idx === activeLang.tests.length - 1) {
          setRunState('accepted');
        }
      }, (idx + 1) * STAGGER.testTick);
      runTimersRef.current.push(id);
    });
  };

  const handleResetRun = () => {
    clearRunTimers();
    setRunState('idle');
    setPassedCount(0);
  };

  const handleTabKeyDown = (e, idx) => {
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      const nextIdx = (idx + 1) % ARENA_LANGUAGES.length;
      selectLanguage(ARENA_LANGUAGES[nextIdx].id);
      tabRefs.current[nextIdx]?.focus();
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      const prevIdx = (idx - 1 + ARENA_LANGUAGES.length) % ARENA_LANGUAGES.length;
      selectLanguage(ARENA_LANGUAGES[prevIdx].id);
      tabRefs.current[prevIdx]?.focus();
    }
  };

  return (
    <section
      id="arena"
      tabIndex={-1}
      className="lp-section lp-band-surface"
      aria-labelledby="lp-arena-heading"
    >
      <div className="lp-container">
        <div className="lp-section-header-row">
          <div>
            <h2 id="lp-arena-heading" className="lp-h2">
              Multi-language coding judge
            </h2>
            <p className="lp-lead">
              Practice algorithmic problems across JavaScript, Python, Java, and C++ with sample validation and server-side evaluation.
            </p>
          </div>
          <Link to="/coding" className="lp-link-arrow">
            Open Coding Arena
          </Link>
        </div>

        <ProductPanel
          title="Weighted Service Routing"
          icon={Code2}
          tag=""
          tone="dark"
          className="lp-arena-panel"
          headerRight={
            <div className="lp-arena-langs" role="tablist" aria-label="Sample editor language">
              {ARENA_LANGUAGES.map((lang, idx) => (
                <button
                  key={lang.id}
                  ref={(el) => {
                    tabRefs.current[idx] = el;
                  }}
                  type="button"
                  role="tab"
                  aria-selected={lang.id === activeLang.id}
                  className={`lp-lang-btn ${lang.id === activeLang.id ? 'is-active' : ''}`}
                  onClick={() => selectLanguage(lang.id)}
                  onKeyDown={(e) => handleTabKeyDown(e, idx)}
                >
                  {lang.label}
                </button>
              ))}
            </div>
          }
        >
          <div className="lp-arena-grid">
            <div className="lp-arena-problem">
              <h3>Problem statement</h3>
              <p>
                Given directed service links <code>(u, v, cost)</code>, return the minimum latency path from <code>start</code> to <code>target</code>, or <code>-1</code> when unreachable.
              </p>

              <div className="lp-arena-run-bar">
                <button
                  type="button"
                  className="lp-btn lp-btn-primary lp-btn-sm"
                  onClick={handleSimulatedRun}
                >
                  {runState === 'running' ? (
                    <>
                      <Loader2 size={14} strokeWidth={1.5} className="lp-spin" /> Running
                    </>
                  ) : (
                    <>
                      <Play size={14} strokeWidth={1.5} /> Run sample tests
                    </>
                  )}
                </button>
                {runState !== 'idle' && (
                  <button
                    type="button"
                    className="lp-btn lp-btn-ghost lp-btn-sm"
                    onClick={handleResetRun}
                    aria-label="Reset simulation"
                  >
                    <RotateCcw size={14} strokeWidth={1.5} /> Reset
                  </button>
                )}
                <span className={`lp-run-verdict-pill is-${runState}`} aria-live="polite">
                  {runState === 'accepted'
                    ? 'Accepted (simulated)'
                    : runState === 'running'
                      ? 'Running'
                      : 'Ready'}
                </span>
              </div>

              <div className="lp-arena-samples">
                {activeLang.tests.map((testLabel, idx) => {
                  const passed = idx < passedCount;
                  return (
                    <div key={testLabel} className={`lp-arena-sample ${passed ? 'is-passed' : ''}`}>
                      <span className="lp-sample-icon">
                        <CheckCircle2 size={14} strokeWidth={1.5} />
                      </span>
                      <span>{testLabel}</span>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="lp-arena-editor">
              <div className="lp-arena-ed-head">
                <span>{activeLang.file}</span>
                <span className="lp-arena-run-chip">Read-only sample</span>
              </div>
              <pre className="lp-arena-code">
                <code>
                  {activeLang.code.map((line, i) => (
                    <span key={i} className="lp-arena-code-line">
                      <span className="lp-arena-ln">{i + 1}</span>
                      <span>{line || ' '}</span>
                    </span>
                  ))}
                </code>
              </pre>
            </div>
          </div>
        </ProductPanel>
      </div>
    </section>
  );
};

export default ArenaSection;
