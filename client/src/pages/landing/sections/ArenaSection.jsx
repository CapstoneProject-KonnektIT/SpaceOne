import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, CheckCircle2, Code2, Loader2, Play, RotateCcw } from 'lucide-react';
import { ARENA_LANGUAGES } from '../landingData';
import { STAGGER } from '../primitives/motionTokens';
import ProductPanel from '../primitives/ProductPanel';
import { useRevealOnce } from '../hooks/useLandingMotion';

const ArenaSection = ({ reducedMotion = false }) => {
  const sectionRef = useRef(null);
  const visible = useRevealOnce(sectionRef, { reducedMotion });

  const [langId, setLangId] = useState('javascript');
  const activeLang = ARENA_LANGUAGES.find((l) => l.id === langId) || ARENA_LANGUAGES[0];

  // Cancelable short typed transition when switching language tabs
  const fullCodeText = activeLang.code.join('\n');
  const [typedLen, setTypedLen] = useState(fullCodeText.length);
  const typingTimerRef = useRef(0);
  const tabRefs = useRef([]);

  // Simulated Run state: 'idle' | 'running' | 'accepted'
  const [runState, setRunState] = useState('idle');
  const [passedCount, setPassedCount] = useState(0);
  const runTimersRef = useRef([]);

  const clearRunTimers = useCallback(() => {
    runTimersRef.current.forEach((id) => clearTimeout(id));
    runTimersRef.current = [];
  }, []);

  const clearTypingTimer = useCallback(() => {
    if (typingTimerRef.current) {
      clearTimeout(typingTimerRef.current);
      typingTimerRef.current = 0;
    }
  }, []);

  useEffect(() => () => {
    clearRunTimers();
    clearTypingTimer();
  }, [clearRunTimers, clearTypingTimer]);

  const selectLanguage = (nextId) => {
    clearTypingTimer();
    clearRunTimers();
    setRunState('idle');
    setPassedCount(0);
    setLangId(nextId);

    const nextLang = ARENA_LANGUAGES.find((l) => l.id === nextId) || ARENA_LANGUAGES[0];
    const targetLen = nextLang.code.join('\n').length;

    if (reducedMotion) {
      setTypedLen(targetLen);
      return;
    }

    // Reveal first 45% instantly, then rapidly stream remaining lines safely (cancelable on rapid clicks)
    const startLen = Math.floor(targetLen * 0.45);
    setTypedLen(startLen);
    let cursor = startLen;

    const step = () => {
      cursor = Math.min(targetLen, cursor + 24);
      setTypedLen(cursor);
      if (cursor < targetLen) {
        typingTimerRef.current = window.setTimeout(step, 18);
      } else {
        typingTimerRef.current = 0;
      }
    };
    typingTimerRef.current = window.setTimeout(step, 18);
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

  const displayedLines = fullCodeText.slice(0, typedLen).split('\n');
  const isTyping = typedLen < fullCodeText.length;

  return (
    <section
      id="arena"
      ref={sectionRef}
      tabIndex={-1}
      className={`lp-section lp-band-dark lp-reveal ${visible ? 'is-visible' : ''}`}
      aria-labelledby="lp-arena-heading"
    >
      <div className="lp-hero-grid-field" aria-hidden="true" />
      <div className="lp-container">
        <div className="lp-section-header-row">
          <div>
            <span className="lp-eyebrow">Coding Arena</span>
            <h2 id="lp-arena-heading" className="lp-h2">
              Your code. <span className="lp-h2-em">Your progress</span>.
            </h2>
            <p className="lp-lead">
              Practice algorithmic problems across JavaScript, Python, Java, and C++ with sample validation and server-side evaluation.
            </p>
          </div>
          <Link to="/coding" className="lp-link-arrow">
            Open Coding Arena
            <ArrowRight size={15} className="lp-arrow" />
          </Link>
        </div>

        <ProductPanel
          title="Weighted Service Routing"
          icon={Code2}
          tag="Simulated example, not a live submission"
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
            {/* Problem Statement + Simulated Run Output */}
            <div className="lp-arena-problem">
              <h3>Problem Statement</h3>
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
                      <Loader2 size={14} className="lp-spin" /> Running...
                    </>
                  ) : (
                    <>
                      <Play size={13} /> Run Sample Tests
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
                    <RotateCcw size={13} /> Reset
                  </button>
                )}
                <span className={`lp-run-verdict-pill is-${runState}`} aria-live="polite">
                  {runState === 'accepted'
                    ? 'Accepted (Simulated)'
                    : runState === 'running'
                      ? 'Running...'
                      : 'Ready to simulate'}
                </span>
              </div>

              <div className="lp-arena-samples">
                {activeLang.tests.map((testLabel, idx) => {
                  const passed = idx < passedCount;
                  return (
                    <div key={testLabel} className={`lp-arena-sample ${passed ? 'is-passed' : ''}`}>
                      <span className="lp-sample-icon">
                        <CheckCircle2 size={14} />
                      </span>
                      <span>{testLabel}</span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Editor Pane with Syntax-Restrained Display & Blinking Caret */}
            <div className="lp-arena-editor">
              <div className="lp-arena-ed-head">
                <span>{activeLang.file}</span>
                <span className="lp-arena-run-chip">
                  {isTyping ? 'Updating syntax...' : 'Read-only sample'}
                </span>
              </div>
              <pre className="lp-arena-code">
                <code>
                  {displayedLines.map((line, i) => (
                    <span key={i} className="lp-arena-code-line">
                      <span className="lp-arena-ln">{i + 1}</span>
                      <span>
                        {line || ' '}
                        {i === displayedLines.length - 1 && (
                          <span className="lp-caret" aria-hidden="true" />
                        )}
                      </span>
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
