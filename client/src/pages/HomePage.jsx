import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  ArrowUp,
  Award,
  BookOpen,
  Building2,
  CheckCircle2,
  ChevronDown,
  ClipboardCheck,
  Code2,
  Layers,
  Sparkles,
  Terminal,
  Zap
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import BrandMark from '../components/ui/BrandMark';
import '../styles/landingVibe.css';

const CURRENT_YEAR = new Date().getFullYear();

const STICKY_BLOCKS = [
  {
    id: 'arena',
    title: 'Interactive Coding Arena',
    description:
      'Solve curated algorithms and systems problems across Python, C++, Java, JavaScript, Go, and Rust with live hidden test verification.',
    ctaLabel: 'Open Coding Arena',
    to: '/coding',
    icon: Code2,
    headerLeft: 'arena://two_sum.py',
    headerRight: '12 / 12 Tests Passed',
    badgeType: 'code',
    code: `def solve(nums, target):\n  seen = {}\n  for i, n in enumerate(nums):\n    if target - n in seen: return [seen[target - n], i]\n    seen[n] = i`,
    langs: ['Python', 'C++', 'Java', 'JavaScript', 'Go', 'Rust']
  },
  {
    id: 'studio',
    title: 'Course Studio & Assignments',
    description:
      'Study structured module paths with real progress telemetry, instructor rubrics, due-date queues, and graded submissions.',
    ctaLabel: 'Explore Courses',
    to: '/courses',
    icon: BookOpen,
    headerLeft: 'studio://mern-architecture',
    headerRight: 'Cohort Active',
    badgeType: 'bars',
    bars: [
      { label: 'Module 01 • Concurrency & Locks', pct: 100 },
      { label: 'Module 02 • Distributed Consensus', pct: 76 },
      { label: 'Module 03 • Query Optimization Lab', pct: 48 }
    ]
  },
  {
    id: 'passport',
    title: 'Verified Career Passport',
    description:
      'Turn completed coursework, timed assessments, and accepted code submissions into a recruiter-verified proof-of-skill record.',
    ctaLabel: 'View Career Passport',
    to: '/passport',
    icon: Award,
    headerLeft: 'passport://verified-record',
    headerRight: 'Recruiter Ready',
    badgeType: 'passport'
  }
];

const SHOWCASE_FILTERS = [
  { id: 'All', label: 'All', icon: Layers },
  { id: 'Learning', label: 'Learning', icon: BookOpen },
  { id: 'Coding', label: 'Coding', icon: Code2 },
  { id: 'Assessments', label: 'Assessments', icon: ClipboardCheck },
  { id: 'AI & Career', label: 'AI & Career', icon: Sparkles },
  { id: 'Institutions', label: 'Institutions', icon: Building2 }
];

const SHOWCASE_MODULES = [
  {
    id: 'courses',
    category: 'Learning',
    title: 'Structured Course Studio',
    tag: 'Curriculum',
    desc: 'Multi-module lessons, assignments, and structured feedback.',
    to: '/courses',
    cta: 'Open module',
    icon: BookOpen
  },
  {
    id: 'coding',
    category: 'Coding',
    title: 'Live Coding Arena',
    tag: '6 Languages',
    desc: 'Fast CodeMirror editor with custom stdin and auto verdicts.',
    to: '/coding',
    cta: 'Start coding',
    icon: Code2
  },
  {
    id: 'exams',
    category: 'Assessments',
    title: 'Timed Assessment Engine',
    tag: 'Proctored',
    desc: 'Timed objective exams with rubric grading and instant scores.',
    to: '/exams',
    cta: 'View exams',
    icon: ClipboardCheck
  },
  {
    id: 'intelligence',
    category: 'AI & Career',
    title: 'SpaceOne Intelligence',
    tag: 'AI Copilot',
    desc: 'Guided study roadmaps and algorithm explanations on demand.',
    to: '/intelligence',
    cta: 'Launch AI',
    icon: Sparkles
  },
  {
    id: 'passport',
    category: 'AI & Career',
    title: 'Verified Career Passport',
    tag: 'Credentials',
    desc: 'Portable transcript uniting coding, courses, and exam stats.',
    to: '/passport',
    cta: 'View passport',
    icon: Award
  },
  {
    id: 'institutions',
    category: 'Institutions',
    title: 'Campus & Recruiter Portals',
    tag: 'Workspaces',
    desc: 'Isolated workspaces for cohorts, faculty, and hiring teams.',
    to: '/register',
    cta: 'Get started',
    icon: Building2
  }
];

const FAQ_ITEMS = [
  {
    q: 'What is SpaceOne?',
    a: 'SpaceOne brings structured courses, a 6-language live coding judge, timed assessments, AI study intelligence, and verified career credentials into one unified platform.'
  },
  {
    q: 'Which languages are supported in the Coding Arena?',
    a: 'You can solve and test challenges across Python, JavaScript, C++, Java, Go, and Rust with live custom inputs and automated hidden test suites.'
  },
  {
    q: 'How do institutions and recruiters use SpaceOne?',
    a: 'Universities manage private cohorts, coursework, and exams inside isolated Institution Portals, while recruiters review candidates backed by verified Career Passports.'
  },
  {
    q: 'Does SpaceOne work smoothly in Dark Mode and Light Mode?',
    a: 'Yes. SpaceOne defaults to a calm Obsidian Dark workspace matching extended coding sessions and adapts video, surfaces, and contrast seamlessly in Light Mode.'
  }
];

const PROMPT_SUGGESTIONS = [
  'Dynamic Programming 7-day study roadmap',
  'Walk through Dijkstra shortest path complexity',
  'Prepare a REST auth systems mock assessment'
];

const HomePage = () => {
  const { user } = useAuth();
  const { isDark } = useTheme();
  const navigate = useNavigate();

  const [activeBlockIdx, setActiveBlockIdx] = useState(0);
  const [activeCategory, setActiveCategory] = useState('All');
  const [promptValue, setPromptValue] = useState('');
  const [openFaqIndex, setOpenFaqIndex] = useState(0);

  const blockRefs = useRef([]);
  const promptInputRef = useRef(null);

  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return undefined;
    const observers = blockRefs.current.map((el, idx) => {
      if (!el) return null;
      const obs = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting) {
              setActiveBlockIdx(idx);
            }
          });
        },
        { rootMargin: '-32% 0px -42% 0px', threshold: 0.15 }
      );
      obs.observe(el);
      return obs;
    });
    return () => {
      observers.forEach((o) => o && o.disconnect());
    };
  }, []);

  const visibleModules =
    activeCategory === 'All'
      ? SHOWCASE_MODULES
      : SHOWCASE_MODULES.filter((item) => item.category === activeCategory);

  const handlePromptLaunch = (e) => {
    e.preventDefault();
    const trimmed = promptValue.trim();
    if (!trimmed) {
      promptInputRef.current?.focus();
      return;
    }
    if (user) {
      navigate(`/intelligence?prompt=${encodeURIComponent(trimmed)}`);
    } else {
      navigate('/register');
    }
  };

  const handleSuggestionClick = (chip) => {
    setPromptValue(chip);
    promptInputRef.current?.focus();
  };

  const scrollToBlock = (idx) => {
    setActiveBlockIdx(idx);
    blockRefs.current[idx]?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  return (
    <div className="so-vibe-landing">
      {/* 1. Adaptive 16:9 Showcase Box + Hero Copy (Zero Cropping, Zero Overlap) */}
      <section className="so-vibe-hero">
        <div className="so-vibe-hero-stage" aria-hidden="true">
          <div className="so-vibe-hero-media-box">
            <video
              key={isDark ? 'dark' : 'light'}
              className="so-vibe-hero-video"
              src={isDark ? '/hero-coding-dark.mp4' : '/hero-coding-light.mp4'}
              autoPlay
              muted
              loop
              playsInline
              preload="auto"
            />
          </div>
        </div>

        <div className="so-vibe-hero-body">
          <div className="so-vibe-hero-inner">
            <div className="so-vibe-eyebrow">
              <span className="so-vibe-eyebrow-dot" />
              <span>SpaceOne Platform • Learn, Build &amp; Verify</span>
            </div>

            <h1 className="so-vibe-hero-title">
              Code, learn, and prove <span>every skill</span> in one space.
            </h1>

            <p className="so-vibe-hero-subtitle">
              Go from guided coursework to live multi-language coding execution, timed exams, and
              AI-assisted study workflows inside one unified workspace.
            </p>

            <div className="so-vibe-hero-actions">
              {user ? (
                <Link to="/dashboard" className="so-gais-btn so-gais-btn--primary so-gais-btn--large">
                  <span>Open Dashboard</span>
                  <ArrowRight size={18} />
                </Link>
              ) : (
                <Link to="/register" className="so-gais-btn so-gais-btn--primary so-gais-btn--large">
                  <span>Get started free</span>
                  <ArrowRight size={18} />
                </Link>
              )}
              <Link to="/coding" className="so-gais-btn so-gais-btn--secondary so-gais-btn--large">
                <Code2 size={18} />
                <span>Explore Coding Arena</span>
              </Link>
            </div>

            <div className="so-vibe-pillar-strip" aria-label="Core Workspace Pillars">
              <span className="so-vibe-pillar-chip">
                <Terminal size={13} /> 6-Language Coding Judge
              </span>
              <span className="so-vibe-pillar-chip">
                <BookOpen size={13} /> Course Studio &amp; Assignments
              </span>
              <span className="so-vibe-pillar-chip">
                <Sparkles size={13} /> AI Study Intelligence
              </span>
              <span className="so-vibe-pillar-chip">
                <Award size={13} /> Verified Career Passport
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* 2. GAIS Scroll-Synchronized Sticky Blocks */}
      <section className="so-vibe-shell">
        <div className="so-blocks">
          {/* Desktop Sticky Left Navigation Titles */}
          <div className="so-blocks__text-col">
            {STICKY_BLOCKS.map((block, idx) => {
              const Icon = block.icon;
              const isActive = activeBlockIdx === idx;
              return (
                <div
                  key={block.id}
                  className={`so-blocks__text-item ${isActive ? 'is-active' : ''}`}
                  onClick={() => scrollToBlock(idx)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      scrollToBlock(idx);
                    }
                  }}
                >
                  <div className="so-blocks__text-title-row">
                    <span className="so-blocks__text-icon" aria-hidden="true">
                      <Icon size={24} />
                    </span>
                    <h2 className="so-blocks__text-title">{block.title}</h2>
                  </div>
                  <p className="so-blocks__text-description">{block.description}</p>
                  <div className="so-blocks__text-cta">
                    <Link to={block.to} className="so-gais-btn so-gais-btn--secondary">
                      <span>{block.ctaLabel}</span>
                      <ArrowRight size={15} />
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Right Media Showcase Column */}
          <div className="so-blocks__media-col">
            {STICKY_BLOCKS.map((block, idx) => {
              const Icon = block.icon;
              const isActive = activeBlockIdx === idx;
              return (
                <div
                  key={block.id}
                  ref={(el) => {
                    blockRefs.current[idx] = el;
                  }}
                  className="so-blocks__group"
                >
                  <article className={`so-blocks__media-item ${isActive ? 'is-active' : ''}`}>
                    <div className="so-blocks__visual-surface">
                      <div className="so-blocks__visual-bar">
                        <span>{block.headerLeft}</span>
                        <span
                          style={{
                            color: block.badgeType === 'code' ? '#3fb950' : 'var(--color-primary-accent)',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 5
                          }}
                        >
                          {block.badgeType === 'code' && <CheckCircle2 size={13} />}
                          {block.headerRight}
                        </span>
                      </div>

                      {block.badgeType === 'code' && (
                        <>
                          <pre className="so-blocks__code-pre">{block.code}</pre>
                          <div className="so-blocks__lang-pills">
                            {block.langs.map((l) => (
                              <span key={l} className="so-blocks__lang-pill">
                                {l}
                              </span>
                            ))}
                          </div>
                        </>
                      )}

                      {block.badgeType === 'bars' && (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                          {block.bars.map((row) => (
                            <div key={row.label} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, fontSize: '0.85rem' }}>
                                <span style={{ color: 'var(--color-text-primary)', fontWeight: 500, minWidth: 0 }}>
                                  {row.label}
                                </span>
                                <span style={{ color: 'var(--color-primary-accent)', flexShrink: 0 }}>{row.pct}%</span>
                              </div>
                              <div style={{ height: 6, borderRadius: 999, background: 'var(--color-surface-elevated)' }}>
                                <div
                                  style={{
                                    width: `${row.pct}%`,
                                    height: '100%',
                                    borderRadius: 999,
                                    background: 'linear-gradient(90deg, #2e96ff, #87a9ff)'
                                  }}
                                />
                              </div>
                            </div>
                          ))}
                        </div>
                      )}

                      {block.badgeType === 'passport' && (
                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: 16,
                            flexWrap: 'wrap',
                            padding: '12px 0'
                          }}
                        >
                          <div>
                            <div style={{ fontSize: '1.15rem', fontWeight: 600, color: 'var(--color-text-primary)' }}>
                              Verified Problem-Solving Record
                            </div>
                            <div style={{ fontSize: '0.86rem', color: 'var(--color-text-secondary)', marginTop: 6 }}>
                              Backed by real Code Judge verdicts, graded labs, and timed assessment transcripts.
                            </div>
                          </div>
                          <Zap size={32} style={{ color: 'var(--color-primary-accent)' }} />
                        </div>
                      )}
                    </div>
                  </article>

                  {/* Mobile-only inline title + copy */}
                  <div className="so-blocks__mobile-copy">
                    <div className="so-blocks__mobile-title-row">
                      <Icon size={22} style={{ color: '#2e96ff', flexShrink: 0 }} />
                      <h3>{block.title}</h3>
                    </div>
                    <p>{block.description}</p>
                    <div>
                      <Link to={block.to} className="so-gais-btn so-gais-btn--secondary">
                        <span>{block.ctaLabel}</span>
                        <ArrowRight size={15} />
                      </Link>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 3. GAIS Filterable Showcase Grid with Hover Overlay Reveal */}
      <section className="so-vibe-shell so-remix">
        <div className="so-remix__header">
          <div>
            <h2 className="so-remix__title">Explore what runs inside SpaceOne.</h2>
            <p className="so-remix__sub">
              Jump directly into any workspace built for learners, faculty cohorts, and talent teams.
            </p>
          </div>
        </div>

        <div className="so-remix__filters" role="tablist" aria-label="Filter SpaceOne modules">
          {SHOWCASE_FILTERS.map((cat) => {
            const Icon = cat.icon;
            const isActive = activeCategory === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                className={`so-remix__filter ${isActive ? 'is-active' : ''}`}
                onClick={() => setActiveCategory(cat.id)}
              >
                <span className="so-remix__filter-icon" aria-hidden="true">
                  <Icon size={17} />
                </span>
                <span>{cat.label}</span>
              </button>
            );
          })}
        </div>

        <div className="so-remix__divider" />

        <div className={`so-remix__grid ${activeCategory !== 'All' ? 'is-filtered' : ''}`}>
          {visibleModules.map((mod, idx) => {
            const Icon = mod.icon;
            return (
              <Link
                key={`${activeCategory}-${mod.id}`}
                to={mod.to}
                className="so-remix__card"
                style={{ '--so-card-idx': idx }}
              >
                <div className="so-remix__card-top">
                  <span className="so-remix__thumb-icon" aria-hidden="true">
                    <Icon size={17} />
                  </span>
                  <span className="so-remix__thumb-tag">{mod.tag}</span>
                </div>
                <h3 className="so-remix__card-title">{mod.title}</h3>
                <p className="so-remix__card-desc">{mod.desc}</p>
                <div className="so-remix__card-footer">
                  <span className="so-remix__card-cta-text">{mod.cta}</span>
                  <ArrowRight size={14} className="so-remix__card-arrow" aria-hidden="true" />
                </div>
              </Link>
            );
          })}
        </div>

        <div className="so-remix__cta-row">
          <Link to={user ? '/dashboard' : '/register'} className="so-gais-btn so-gais-btn--primary">
            <span>{user ? 'Open full workspace' : 'Start using SpaceOne'}</span>
            <ArrowRight size={16} />
          </Link>
        </div>
      </section>

      {/* 4. GAIS Prompt Builder Section */}
      <section className="so-vibe-shell so-prompt-builder">
        <div className={`so-prompt-builder__media ${promptValue.trim() ? 'is-active' : ''}`}>
          <div className="so-prompt-builder__bg" aria-hidden="true" />
          <div className="so-prompt-builder__grid-fx" aria-hidden="true" />
          <div className="so-prompt-builder__content">
            <span className="so-prompt-builder__eyebrow">
              <Sparkles size={13} aria-hidden="true" />
              <span>SpaceOne Intelligence</span>
            </span>
            <h2 className="so-prompt-builder__title">Bring your next skill goal to life.</h2>
            <p className="so-prompt-builder__sub">
              Turn any algorithm, course topic, or exam concept into a structured study plan in seconds.
            </p>

            <form
              className={`so-prompt-builder__input-wrapper ${promptValue.trim() ? 'is-ready' : ''}`}
              onSubmit={handlePromptLaunch}
            >
              <span className="so-prompt-builder__input-icon" aria-hidden="true">
                <Sparkles size={17} />
              </span>
              <input
                ref={promptInputRef}
                type="text"
                className="so-prompt-builder__input"
                placeholder="Ask for a study roadmap, DSA hint, or mock quiz..."
                value={promptValue}
                onChange={(e) => setPromptValue(e.target.value)}
                aria-label="Enter a learning goal or topic"
              />
              <button
                type="submit"
                className={`so-gais-btn so-prompt-builder__submit ${
                  promptValue.trim() ? 'is-ready' : ''
                }`}
              >
                <span>{user ? 'Ask Intelligence' : 'Get started'}</span>
                <ArrowRight size={15} className="so-prompt-builder__submit-arrow" aria-hidden="true" />
              </button>
            </form>

            <div className="so-prompt-builder__suggestions" role="group" aria-label="Prompt suggestions">
              {PROMPT_SUGGESTIONS.map((chip, idx) => {
                const isSelected = promptValue === chip;
                return (
                  <button
                    key={chip}
                    type="button"
                    style={{ '--so-chip-idx': idx }}
                    className={`so-prompt-builder__suggestion ${isSelected ? 'is-selected' : ''}`}
                    onClick={() => handleSuggestionClick(chip)}
                  >
                    <Sparkles size={12} className="so-prompt-builder__chip-icon" aria-hidden="true" />
                    <span>{chip}</span>
                    <ArrowRight size={12} className="so-prompt-builder__chip-arrow" aria-hidden="true" />
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* 5. GAIS Split FAQ Section (Smooth Accordion Height & Arrow Rotation) */}
      <section className="so-vibe-shell so-faq">
        <div className="so-faq__header">
          <h2 className="so-faq__title">Frequently asked questions</h2>
          <p style={{ margin: '0 0 24px', color: 'var(--color-text-secondary)', fontSize: '15.5px', lineHeight: 1.55 }}>
            Answers for learners, university teams, and technical recruiters onboarding to SpaceOne.
          </p>
          <Link to="/register" className="so-gais-btn so-gais-btn--secondary">
            <span>Create your account</span>
            <ArrowRight size={15} />
          </Link>
        </div>

        <div className="so-faq__list">
          {FAQ_ITEMS.map((item, idx) => {
            const isOpen = openFaqIndex === idx;
            return (
              <div key={item.q} className={`so-faq__item ${isOpen ? 'is-open' : ''}`}>
                <button
                  type="button"
                  className="so-faq__question"
                  aria-expanded={isOpen}
                  onClick={() => setOpenFaqIndex(isOpen ? -1 : idx)}
                >
                  <span>{item.q}</span>
                  <span className="so-faq__arrow" aria-hidden="true">
                    <ChevronDown size={19} />
                  </span>
                </button>
                <div className="so-faq__answer">
                  <div className="so-faq__answer-inner">{item.a}</div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 6. GAIS 4-Column Footer + Large SpaceOne Wordmark */}
      <footer className="so-vibe-shell so-vibe-footer">
        <div className="so-vibe-footer__divider" />
        <div className="so-vibe-footer__cols">
          <div className="so-vibe-footer__brand">
            <BrandMark size={28} subtitle="Unified Workspace" />
            <p className="so-vibe-footer__desc">
              Start learning, coding, and verifying skills in one unified workspace.
            </p>
            <Link to={user ? '/dashboard' : '/register'} className="so-gais-btn so-gais-btn--primary">
              {user ? 'Go to dashboard' : 'Sign up and get started'}
            </Link>
          </div>

          <div className="so-vibe-footer__col">
            <h3 className="so-vibe-footer__col-title">Platform</h3>
            <Link to="/courses" className="so-vibe-footer__col-link">Courses</Link>
            <Link to="/coding" className="so-vibe-footer__col-link">Coding Arena</Link>
            <Link to="/exams" className="so-vibe-footer__col-link">Assessments</Link>
            <Link to="/intelligence" className="so-vibe-footer__col-link">SpaceOne Intelligence</Link>
          </div>

          <div className="so-vibe-footer__col">
            <h3 className="so-vibe-footer__col-title">Credentials</h3>
            <Link to="/passport" className="so-vibe-footer__col-link">Career Passport</Link>
            <Link to="/coding/progress" className="so-vibe-footer__col-link">Submission History</Link>
            <Link to="/dashboard" className="so-vibe-footer__col-link">Workspace Dashboard</Link>
          </div>

          <div className="so-vibe-footer__col">
            <h3 className="so-vibe-footer__col-title">Account</h3>
            <Link to="/login" className="so-vibe-footer__col-link">Sign in</Link>
            <Link to="/register" className="so-vibe-footer__col-link">Create account</Link>
            <Link to="/forgot-password" className="so-vibe-footer__col-link">Reset password</Link>
          </div>

          <div className="so-vibe-footer__card">
            <div className="so-vibe-footer__card-head">
              <span className="so-vibe-footer__card-label">Workspace Runtime</span>
              <span className="so-vibe-footer__status-pill">
                <span className="so-vibe-footer__status-dot" aria-hidden="true" />
                Live Sandbox
              </span>
            </div>

            <div className="so-vibe-footer__quick-links">
              <Link to="/hackathons" className="so-vibe-footer__quick-link">
                <span>Hackathons &amp; Challenges</span>
                <ArrowRight size={13} className="so-vibe-footer__quick-arrow" aria-hidden="true" />
              </Link>
              <Link to="/community" className="so-vibe-footer__quick-link">
                <span>Developer Community</span>
                <ArrowRight size={13} className="so-vibe-footer__quick-arrow" aria-hidden="true" />
              </Link>
              <Link to="/recruiter/onboarding" className="so-vibe-footer__quick-link">
                <span>Recruiter &amp; Talent Portal</span>
                <ArrowRight size={13} className="so-vibe-footer__quick-arrow" aria-hidden="true" />
              </Link>
            </div>

            <div className="so-vibe-footer__lang-strip" aria-label="Supported judge languages">
              <span>PY</span>
              <span>JS</span>
              <span>C++</span>
              <span>JAVA</span>
              <span>GO</span>
              <span>RUST</span>
            </div>
          </div>
        </div>

        <div className="so-vibe-wordmark-band">
          <div className="so-vibe-wordmark-lockup" aria-hidden="true">
            SpaceOne
          </div>

          <div className="so-vibe-wordmark-aside">
            <button
              type="button"
              className="so-vibe-top-btn"
              onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
            >
              <span>Back to top</span>
              <ArrowUp size={14} className="so-vibe-top-btn__icon" aria-hidden="true" />
            </button>
            <span className="so-vibe-wordmark-meta">
              Courses · 6-Lang Judge · Exams · AI Copilot
            </span>
          </div>
        </div>

        <div className="so-vibe-footer-bottom">
          <span>© {CURRENT_YEAR} SpaceOne. All rights reserved.</span>
          <span>Built for learners, cohorts, and verified engineering talent.</span>
        </div>
      </footer>
    </div>
  );
};

export default HomePage;
