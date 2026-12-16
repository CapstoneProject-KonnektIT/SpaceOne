import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import CodeMirror from '@uiw/react-codemirror';
import { Prec } from '@codemirror/state';
import { keymap } from '@codemirror/view';
import { cpp } from '@codemirror/lang-cpp';
import { go } from '@codemirror/lang-go';
import { java } from '@codemirror/lang-java';
import { javascript } from '@codemirror/lang-javascript';
import { python } from '@codemirror/lang-python';
import { rust } from '@codemirror/lang-rust';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Code2,
  Copy,
  FileText,
  Loader2,
  Moon,
  Play,
  RotateCcw,
  Send,
  Settings,
  Compass,
  Sun,
  Terminal,
  Upload,
  WrapText,
  X
} from 'lucide-react';
import { aiAPI, codingAPI } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import ConfirmDialog from '../../components/ui/ConfirmDialog';
import AiDisclaimerBanner from '../../components/ai/AiDisclaimerBanner';
import AiFeedbackControls from '../../components/ai/AiFeedbackControls';
import {
  createIdeBaseExtensions,
  spaceOneDarkTheme,
  spaceOneLightTheme
} from './codingEditorThemes';
import '../../styles/codingIde.css';
import '../../styles/aiIntelligence.css';

const DEFAULT_LEFT_WIDTH_PCT = 34;
const MIN_LEFT_WIDTH_PCT = 24;
const MAX_LEFT_WIDTH_PCT = 50;

const DEFAULT_CONSOLE_HEIGHT_PX = 225;
const MIN_CONSOLE_HEIGHT_PX = 130;
const MAX_CONSOLE_HEIGHT_PX = 460;

const DEFAULT_FONT_SIZE = 14;
const MIN_FONT_SIZE = 13;
const MAX_FONT_SIZE = 18;

const VERDICT_LABELS = Object.freeze({
  ACCEPTED: 'Accepted',
  OK: 'Accepted',
  WRONG_ANSWER: 'Wrong Answer',
  COMPILATION_ERROR: 'Compilation Error',
  RUNTIME_ERROR: 'Runtime Error',
  TIME_LIMIT_EXCEEDED: 'Time Limit Exceeded',
  MEMORY_LIMIT_EXCEEDED: 'Memory Limit Exceeded',
  INTERNAL_ERROR: 'Execution Unavailable',
  PENDING: 'Running',
  ERROR: 'Execution Error'
});

const LANGUAGE_FALLBACK_LABELS = Object.freeze({
  python: 'Python',
  javascript: 'JavaScript',
  cpp: 'C++',
  c: 'C',
  java: 'Java',
  go: 'Go',
  rust: 'Rust'
});

const getLanguageExtension = (lang) => {
  switch (lang) {
    case 'python':
      return [python()];
    case 'javascript':
      return [javascript()];
    case 'cpp':
    case 'c':
      return [cpp()];
    case 'java':
      return [java()];
    case 'go':
      return [go()];
    case 'rust':
      return [rust()];
    default:
      return [];
  }
};

const formatVerdict = (verdict) => {
  if (!verdict) return 'Completed';
  const key = String(verdict).trim().toUpperCase();
  if (VERDICT_LABELS[key]) return VERDICT_LABELS[key];
  return key
    .toLowerCase()
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
};

const getVerdictTone = (verdict) => {
  const key = String(verdict || '').trim().toUpperCase();
  if (key === 'ACCEPTED' || key === 'OK') return 'accepted';
  if (key === 'TIME_LIMIT_EXCEEDED' || key === 'PENDING') return 'warn';
  return 'failed';
};

const formatSubmissionTime = (value) => {
  if (!value) return '—';
  const dt = new Date(value);
  if (Number.isNaN(dt.getTime())) return '—';
  return dt.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
};

const clamp = (val, min, max) => Math.min(max, Math.max(min, val));

const resolveStarterCode = (problem, languages, langKey) => {
  if (problem?.starterCode && typeof problem.starterCode[langKey] === 'string') {
    return problem.starterCode[langKey];
  }
  const meta = languages.find((item) => item.key === langKey);
  return meta?.defaultStarter || '';
};

const ProblemWorkspacePage = () => {
  const { idOrSlug } = useParams();
  const { user } = useAuth();
  const { isDark, toggleTheme } = useTheme();

  const [problem, setProblem] = useState(null);
  const [languages, setLanguages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [selectedLang, setSelectedLang] = useState('python');
  const [codeByLang, setCodeByLang] = useState({});
  const [customInput, setCustomInput] = useState('');

  // Navigation & View Tabs
  const [leftTab, setLeftTab] = useState('description'); // 'description' | 'submissions'
  const [mobilePane, setMobilePane] = useState('problem'); // 'problem' | 'code'
  const [consoleOpen, setConsoleOpen] = useState(false);
  const [consoleTab, setConsoleTab] = useState('tests'); // 'tests' | 'input' | 'output' | 'details'

  // Resizable Split State
  const [leftWidthPct, setLeftWidthPct] = useState(DEFAULT_LEFT_WIDTH_PCT);
  const [consoleHeightPx, setConsoleHeightPx] = useState(DEFAULT_CONSOLE_HEIGHT_PX);
  const [isDragging, setIsDragging] = useState(false);

  // Editor Preferences & Popovers
  const [fontSize, setFontSize] = useState(DEFAULT_FONT_SIZE);
  const [wordWrap, setWordWrap] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [copiedKey, setCopiedKey] = useState('');

  // Execution & Submissions State
  const [running, setRunning] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [execError, setExecError] = useState('');
  const [runResult, setRunResult] = useState(null);
  const [submissionResult, setSubmissionResult] = useState(null);
  const [submissions, setSubmissions] = useState([]);
  const [loadingSubs, setLoadingSubs] = useState(false);
  const [inspectedSubmission, setInspectedSubmission] = useState(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  // Coding Arena AI Assistant Drawer State
  const [aiDrawerOpen, setAiDrawerOpen] = useState(false);
  const [aiMode, setAiMode] = useState('hint'); // 'hint' | 'error' | 'review' | 'improve'
  const [aiHintLevel, setAiHintLevel] = useState(1);
  const [aiBusy, setAiBusy] = useState(false);
  const [aiError, setAiError] = useState('');
  const [aiEnvelope, setAiEnvelope] = useState(null);

  const workspaceRef = useRef(null);
  const editorPaneRef = useRef(null);
  const settingsRef = useRef(null);

  // Load problem & supported languages
  useEffect(() => {
    let active = true;

    const loadWorkspace = async () => {
      try {
        const [probRes, langRes] = await Promise.all([
          codingAPI.getProblem(idOrSlug),
          codingAPI.getLanguages()
        ]);
        if (!active) return;

        const loadedProblem = probRes.data?.problem || null;
        const allLanguages = Array.isArray(langRes.data?.languages) ? langRes.data.languages : [];

        if (!loadedProblem) {
          setProblem(null);
          setLoadError('Problem could not be found.');
          setLoading(false);
          return;
        }

        const allowedKeys =
          Array.isArray(loadedProblem.supportedLanguages) && loadedProblem.supportedLanguages.length > 0
            ? loadedProblem.supportedLanguages
            : allLanguages.map((l) => l.key);

        const initialLang = allowedKeys.includes('python') ? 'python' : allowedKeys[0] || 'python';
        const initialCode = resolveStarterCode(loadedProblem, allLanguages, initialLang);
        const firstSampleInput =
          Array.isArray(loadedProblem.sampleCases) && loadedProblem.sampleCases.length > 0
            ? loadedProblem.sampleCases[0].input || ''
            : '';

        setProblem(loadedProblem);
        setLanguages(allLanguages);
        setSelectedLang(initialLang);
        setCodeByLang({ [initialLang]: initialCode });
        setCustomInput(firstSampleInput);
        setRunResult(null);
        setSubmissionResult(null);
        setInspectedSubmission(null);
        setExecError('');
        setLoadError('');
        setConsoleOpen(false);
        setLeftTab('description');
        setLoading(false);

        if (user && loadedProblem.id) {
          codingAPI
            .listMySubmissions({ problemId: loadedProblem.id, limit: 15 })
            .then((subRes) => {
              if (!active) return;
              setSubmissions(Array.isArray(subRes.data?.submissions) ? subRes.data.submissions : []);
            })
            .catch(() => {});
        }
      } catch (err) {
        if (!active) return;
        setLoadError(err?.response?.data?.message || 'Unable to load coding problem.');
        setLoading(false);
      }
    };

    loadWorkspace();
    return () => {
      active = false;
    };
  }, [idOrSlug, user]);

  const fetchMySubmissions = useCallback(
    async (problemId) => {
      if (!user || !problemId) return;
      setLoadingSubs(true);
      try {
        const res = await codingAPI.listMySubmissions({ problemId, limit: 15 });
        setSubmissions(Array.isArray(res.data?.submissions) ? res.data.submissions : []);
      } catch {
        // Non-blocking history fetch
      } finally {
        setLoadingSubs(false);
      }
    },
    [user]
  );

  // Close editor settings popover on outside click or Escape
  useEffect(() => {
    if (!settingsOpen) return undefined;

    const handleClickOutside = (event) => {
      if (settingsRef.current && !settingsRef.current.contains(event.target)) {
        setSettingsOpen(false);
      }
    };
    const handleKey = (event) => {
      if (event.key === 'Escape') {
        setSettingsOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleKey);
    };
  }, [settingsOpen]);

  const availableLanguages = useMemo(() => {
    const allowedSet =
      Array.isArray(problem?.supportedLanguages) && problem.supportedLanguages.length > 0
        ? new Set(problem.supportedLanguages)
        : null;

    if (languages.length > 0) {
      const filtered = allowedSet ? languages.filter((item) => allowedSet.has(item.key)) : languages;
      if (filtered.length > 0) return filtered;
    }

    const fallbackKeys = allowedSet ? Array.from(allowedSet) : Object.keys(LANGUAGE_FALLBACK_LABELS);
    return fallbackKeys.map((key) => ({
      key,
      label: LANGUAGE_FALLBACK_LABELS[key] || key,
      defaultStarter: ''
    }));
  }, [languages, problem]);

  const activeCode = useMemo(() => {
    if (Object.prototype.hasOwnProperty.call(codeByLang, selectedLang)) {
      return codeByLang[selectedLang];
    }
    return resolveStarterCode(problem, languages, selectedLang);
  }, [codeByLang, selectedLang, problem, languages]);

  const handleLanguageChange = (nextLang) => {
    setSelectedLang(nextLang);
    setCodeByLang((prev) => {
      if (Object.prototype.hasOwnProperty.call(prev, nextLang)) {
        return prev;
      }
      return {
        ...prev,
        [nextLang]: resolveStarterCode(problem, languages, nextLang)
      };
    });
  };

  const handleCodeChange = useCallback(
    (nextValue) => {
      setCodeByLang((prev) => ({
        ...prev,
        [selectedLang]: nextValue
      }));
    },
    [selectedLang]
  );

  const handleConfirmReset = () => {
    const starter = resolveStarterCode(problem, languages, selectedLang);
    setCodeByLang((prev) => ({
      ...prev,
      [selectedLang]: starter
    }));
    setConfirmResetOpen(false);
  };

  const handleCopyText = async (key, text) => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => {
        setCopiedKey((prev) => (prev === key ? '' : prev));
      }, 1500);
    } catch {
      // Clipboard may be unavailable in restricted contexts
    }
  };

  const handleRun = useCallback(async () => {
    if (!problem?.id || running || submitting) return;
    setRunning(true);
    setExecError('');
    setConsoleOpen(true);
    setConsoleTab('output');
    setMobilePane('code');

    try {
      const res = await codingAPI.runCode({
        problemId: problem.id,
        language: selectedLang,
        code: activeCode,
        input: customInput
      });
      setRunResult(res.data?.result || null);
    } catch (err) {
      const status = err?.response?.status;
      const msg =
        status === 401
          ? 'Please sign in to run code against the compiler.'
          : err?.response?.data?.message || 'Unable to execute your code right now.';
      setExecError(msg);
      setRunResult(null);
    } finally {
      setRunning(false);
    }
  }, [problem, running, submitting, selectedLang, activeCode, customInput]);

  const handleSubmit = useCallback(async () => {
    if (!problem?.id || running || submitting) return;
    setSubmitting(true);
    setExecError('');
    setConsoleOpen(true);
    setConsoleTab('tests');
    setMobilePane('code');

    try {
      const res = await codingAPI.submitSolution({
        problemId: problem.id,
        language: selectedLang,
        code: activeCode
      });
      const submission = res.data?.submission || null;
      setSubmissionResult(submission);
      if (submission?.verdict === 'ACCEPTED') {
        setProblem((prev) => (prev ? { ...prev, solvedByMe: true } : prev));
      }
      if (user) {
        fetchMySubmissions(problem.id);
      }
    } catch (err) {
      const status = err?.response?.status;
      const msg =
        status === 401
          ? 'Please sign in to submit solutions for judging.'
          : err?.response?.data?.message || 'Unable to submit your solution right now.';
      setExecError(msg);
    } finally {
      setSubmitting(false);
    }
  }, [problem, running, submitting, selectedLang, activeCode, user, fetchMySubmissions]);

  const handleUseSampleInput = (sampleInput) => {
    setCustomInput(sampleInput || '');
    setConsoleOpen(true);
    setConsoleTab('input');
    setMobilePane('code');
  };

  const handleInspectSubmission = async (subId) => {
    if (!subId) return;
    setLoadingDetail(true);
    setConsoleOpen(true);
    setConsoleTab('details');
    setMobilePane('code');

    try {
      const res = await codingAPI.getSubmission(subId);
      setInspectedSubmission(res.data?.submission || null);
    } catch (err) {
      setExecError(err?.response?.data?.message || 'Unable to load submission details.');
    } finally {
      setLoadingDetail(false);
    }
  };

  const handleLoadSubmissionIntoEditor = (sub) => {
    if (!sub?.code) return;
    const targetLang = sub.language || selectedLang;
    setSelectedLang(targetLang);
    setCodeByLang((prev) => ({
      ...prev,
      [targetLang]: sub.code
    }));
    setMobilePane('code');
  };

  const runCodingAi = async (modeOverride = null, levelOverride = null) => {
    if (!problem?.id || aiBusy) return;
    const targetMode = modeOverride || aiMode;
    const targetLevel = levelOverride || aiHintLevel;
    setAiBusy(true);
    setAiError('');
    try {
      let res;
      if (targetMode === 'hint') {
        res = await aiAPI.codingHint({
          problemId: problem.id,
          language: selectedLang,
          code: activeCode,
          level: targetLevel
        });
      } else if (targetMode === 'error') {
        const compilerOutput =
          submissionResult?.compileError ||
          runResult?.error ||
          execError ||
          submissionResult?.verdict ||
          'No runtime or compiler message captured yet.';
        res = await aiAPI.codingExplainError({
          problemId: problem.id,
          language: selectedLang,
          code: activeCode,
          compilerOutput
        });
      } else if (targetMode === 'review') {
        res = await aiAPI.codingReview({
          problemId: problem.id,
          language: selectedLang,
          code: activeCode
        });
      } else {
        res = await aiAPI.codingImprove({
          problemId: problem.id,
          language: selectedLang,
          code: activeCode
        });
      }
      setAiEnvelope(res.data || null);
    } catch (err) {
      setAiError(err.message || 'Unable to run Coding Assistant right now.');
    } finally {
      setAiBusy(false);
    }
  };

  // Drag vertical split divider
  const startVerticalResize = (event) => {
    if (event.button !== undefined && event.button !== 0) return;
    event.preventDefault();
    setIsDragging(true);

    const handleMove = (moveEvent) => {
      if (!workspaceRef.current) return;
      const rect = workspaceRef.current.getBoundingClientRect();
      if (rect.width <= 0) return;
      const pct = ((moveEvent.clientX - rect.left) / rect.width) * 100;
      setLeftWidthPct(clamp(pct, MIN_LEFT_WIDTH_PCT, MAX_LEFT_WIDTH_PCT));
    };

    const handleUp = () => {
      setIsDragging(false);
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
    };

    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
  };

  // Drag horizontal console resizer
  const startHorizontalResize = (event) => {
    if (event.button !== undefined && event.button !== 0) return;
    event.preventDefault();
    setIsDragging(true);

    const handleMove = (moveEvent) => {
      if (!editorPaneRef.current) return;
      const rect = editorPaneRef.current.getBoundingClientRect();
      const nextHeight = rect.bottom - moveEvent.clientY;
      setConsoleHeightPx(clamp(nextHeight, MIN_CONSOLE_HEIGHT_PX, MAX_CONSOLE_HEIGHT_PX));
    };

    const handleUp = () => {
      setIsDragging(false);
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
    };

    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
  };

  const editorExtensions = useMemo(
    () => [
      Prec.highest(
        keymap.of([
          {
            key: 'Mod-Enter',
            run: () => {
              handleRun();
              return true;
            }
          },
          {
            key: 'Mod-Shift-Enter',
            run: () => {
              handleSubmit();
              return true;
            }
          }
        ])
      ),
      ...createIdeBaseExtensions({ wordWrap }),
      ...getLanguageExtension(selectedLang)
    ],
    [selectedLang, wordWrap, handleRun, handleSubmit]
  );

  const difficultyClass = String(problem?.difficulty || 'medium').toLowerCase();
  const activeDetailSubmission = inspectedSubmission || submissionResult;

  if (loading) {
    return (
      <div className="ide-shell">
        <header className="ide-topbar">
          <div className="ide-topbar-left">
            <Link to="/coding" className="ide-back-link">
              <ArrowLeft size={15} />
              <span>Coding Arena</span>
            </Link>
          </div>
          <div className="ide-topbar-right">
            <button
              type="button"
              className="ide-icon-btn"
              onClick={toggleTheme}
              title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            >
              {isDark ? <Sun size={15} /> : <Moon size={15} />}
            </button>
          </div>
        </header>
        <div className="ide-center-state">
          <Loader2 size={24} className="ide-spin" />
          <span>Loading workspace...</span>
        </div>
      </div>
    );
  }

  if (loadError || !problem) {
    return (
      <div className="ide-shell">
        <header className="ide-topbar">
          <div className="ide-topbar-left">
            <Link to="/coding" className="ide-back-link">
              <ArrowLeft size={15} />
              <span>Coding Arena</span>
            </Link>
          </div>
          <div className="ide-topbar-right">
            <button
              type="button"
              className="ide-icon-btn"
              onClick={toggleTheme}
              title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            >
              {isDark ? <Sun size={15} /> : <Moon size={15} />}
            </button>
          </div>
        </header>
        <div className="ide-center-state">
          <p style={{ margin: 0, fontWeight: 600 }}>{loadError || 'Problem not found.'}</p>
          <Link to="/coding" className="ide-icon-btn">
            Return to Problems
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className={`ide-shell ${isDragging ? 'ide-dragging' : ''}`}>
      {/* Compact Top Bar */}
      <header className="ide-topbar">
        <div className="ide-topbar-left">
          <Link to="/coding" className="ide-back-link">
            <ArrowLeft size={15} />
            <span>Coding Arena</span>
          </Link>
          <span className="ide-topbar-sep" aria-hidden="true" />
          <h1 className="ide-problem-title">{problem.title}</h1>
          <span className={`ide-diff-pill ${difficultyClass}`}>{difficultyClass}</span>
          {problem.solvedByMe && (
            <span className="ide-solved-badge">
              <CheckCircle2 size={12} />
              <span>Solved</span>
            </span>
          )}
        </div>

        <div className="ide-topbar-right">
          {user && (
            <>
              <button
                type="button"
                className="ide-icon-btn"
                onClick={() => setAiDrawerOpen(true)}
                title="Open AI Coding Assistant"
              >
                <Compass size={15} strokeWidth={1.5} />
                <span>AI Assistant</span>
              </button>
              <Link to="/coding/progress" className="ide-icon-btn">
                Progress
              </Link>
            </>
          )}
          <button
            type="button"
            className="ide-icon-btn"
            onClick={toggleTheme}
            title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
          >
            {isDark ? <Sun size={15} /> : <Moon size={15} />}
          </button>
        </div>
      </header>

      {/* Mobile View Switcher (<= 768px) */}
      <div className="ide-mobile-switcher" role="tablist" aria-label="Workspace view">
        <button
          type="button"
          role="tab"
          aria-selected={mobilePane === 'problem'}
          className={`ide-mobile-tab ${mobilePane === 'problem' ? 'active' : ''}`}
          onClick={() => setMobilePane('problem')}
        >
          <FileText size={14} />
          <span>Problem</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mobilePane === 'code'}
          className={`ide-mobile-tab ${mobilePane === 'code' ? 'active' : ''}`}
          onClick={() => setMobilePane('code')}
        >
          <Code2 size={14} />
          <span>Code</span>
        </button>
      </div>

      {/* Main Split Workspace */}
      <div className="ide-workspace" ref={workspaceRef}>
        {/* Left Panel: Problem Description & Submissions */}
        <section
          className={`ide-problem-pane ${mobilePane !== 'problem' ? 'ide-pane-hidden-mobile' : ''}`}
          style={{ width: `${leftWidthPct}%` }}
          aria-label="Problem statement"
        >
          <div className="ide-tabs-bar">
            <div className="ide-tabs-list" role="tablist" aria-label="Problem details">
              <button
                type="button"
                role="tab"
                aria-selected={leftTab === 'description'}
                className={`ide-tab-btn ${leftTab === 'description' ? 'active' : ''}`}
                onClick={() => setLeftTab('description')}
              >
                <FileText size={14} />
                <span>Description</span>
              </button>
              {user && (
                <button
                  type="button"
                  role="tab"
                  aria-selected={leftTab === 'submissions'}
                  className={`ide-tab-btn ${leftTab === 'submissions' ? 'active' : ''}`}
                  onClick={() => setLeftTab('submissions')}
                >
                  <Upload size={14} />
                  <span>Submissions</span>
                </button>
              )}
            </div>
          </div>

          <div className="ide-problem-scroll">
            {leftTab === 'description' ? (
              <>
                {Array.isArray(problem.tags) && problem.tags.length > 0 && (
                  <div className="ide-problem-meta-tags">
                    {problem.tags.map((tag) => (
                      <span key={tag} className="ide-tag-chip">
                        {tag}
                      </span>
                    ))}
                  </div>
                )}

                <p className="ide-prose">{problem.description}</p>

                {problem.inputFormat && (
                  <div>
                    <h2 className="ide-section-label">Input Format</h2>
                    <p className="ide-prose">{problem.inputFormat}</p>
                  </div>
                )}

                {problem.outputFormat && (
                  <div>
                    <h2 className="ide-section-label">Output Format</h2>
                    <p className="ide-prose">{problem.outputFormat}</p>
                  </div>
                )}

                {problem.constraints && (
                  <div>
                    <h2 className="ide-section-label">Constraints</h2>
                    <pre className="ide-code-block">{problem.constraints}</pre>
                  </div>
                )}

                {Array.isArray(problem.sampleCases) && problem.sampleCases.length > 0 && (
                  <div>
                    <h2 className="ide-section-label">Examples</h2>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.7rem' }}>
                      {problem.sampleCases.map((sample, idx) => (
                        <div key={`sample-${idx}`} className="ide-sample-card">
                          <div className="ide-sample-head">
                            <span>Example {idx + 1}</span>
                            <button
                              type="button"
                              className="ide-mini-btn"
                              onClick={() => handleUseSampleInput(sample.input)}
                            >
                              Use as Input
                            </button>
                          </div>
                          <div className="ide-sample-grid">
                            <div>
                              <div className="ide-section-label" style={{ marginBottom: '0.25rem' }}>
                                Input
                              </div>
                              <pre className="ide-code-block">{sample.input || '(empty)'}</pre>
                            </div>
                            <div>
                              <div className="ide-section-label" style={{ marginBottom: '0.25rem' }}>
                                Expected Output
                              </div>
                              <pre className="ide-code-block">{sample.expectedOutput || '(empty)'}</pre>
                            </div>
                          </div>
                          {sample.explanation && (
                            <p className="ide-prose" style={{ fontSize: '0.84rem' }}>
                              {sample.explanation}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </>
            ) : (
              <div>
                {loadingSubs ? (
                  <div className="ide-empty-note">Loading your submissions...</div>
                ) : submissions.length === 0 ? (
                  <div className="ide-empty-note">
                    No submissions yet. Run your code on samples or click Submit when ready.
                  </div>
                ) : (
                  <table className="ide-submissions-table">
                    <thead>
                      <tr>
                        <th>Verdict</th>
                        <th>Language</th>
                        <th>Tests</th>
                        <th>Submitted</th>
                      </tr>
                    </thead>
                    <tbody>
                      {submissions.map((sub) => {
                        const tone = getVerdictTone(sub.verdict);
                        return (
                          <tr
                            key={sub.id}
                            onClick={() => handleInspectSubmission(sub.id)}
                            title="Inspect submission details"
                          >
                            <td>
                              <span className={`ide-verdict-tag ${tone}`}>
                                {formatVerdict(sub.verdict)}
                              </span>
                            </td>
                            <td>{LANGUAGE_FALLBACK_LABELS[sub.language] || sub.language}</td>
                            <td>
                              {sub.passedCount ?? 0} / {sub.totalCount ?? 0}
                            </td>
                            <td>{formatSubmissionTime(sub.createdAt)}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )}
              </div>
            )}
          </div>
        </section>

        {/* Draggable Vertical Resizer */}
        <div
          className={`ide-v-resizer ${isDragging ? 'active' : ''}`}
          role="separator"
          aria-orientation="vertical"
          aria-label="Resize problem and editor panels"
          aria-valuemin={MIN_LEFT_WIDTH_PCT}
          aria-valuemax={MAX_LEFT_WIDTH_PCT}
          aria-valuenow={Math.round(leftWidthPct)}
          tabIndex={0}
          onPointerDown={startVerticalResize}
          onDoubleClick={() => setLeftWidthPct(DEFAULT_LEFT_WIDTH_PCT)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowLeft') {
              e.preventDefault();
              setLeftWidthPct((prev) => clamp(prev - 2, MIN_LEFT_WIDTH_PCT, MAX_LEFT_WIDTH_PCT));
            } else if (e.key === 'ArrowRight') {
              e.preventDefault();
              setLeftWidthPct((prev) => clamp(prev + 2, MIN_LEFT_WIDTH_PCT, MAX_LEFT_WIDTH_PCT));
            } else if (e.key === 'Home') {
              e.preventDefault();
              setLeftWidthPct(MIN_LEFT_WIDTH_PCT);
            } else if (e.key === 'End') {
              e.preventDefault();
              setLeftWidthPct(MAX_LEFT_WIDTH_PCT);
            }
          }}
          title="Drag to resize panels (double-click to reset)"
        />

        {/* Right Panel: Code Editor & Output Console */}
        <section
          ref={editorPaneRef}
          className={`ide-editor-pane ${mobilePane !== 'code' ? 'ide-pane-hidden-mobile' : ''}`}
          aria-label="Code editor workspace"
        >
          {/* Compact Editor Toolbar */}
          <div className="ide-editor-toolbar">
            <div className="ide-toolbar-group">
              <label htmlFor="coding-lang-select" className="sr-only">
                Programming language
              </label>
              <select
                id="coding-lang-select"
                className="ide-lang-select"
                value={selectedLang}
                onChange={(e) => handleLanguageChange(e.target.value)}
                disabled={running || submitting}
              >
                {availableLanguages.map((lang) => (
                  <option key={lang.key} value={lang.key}>
                    {lang.label}
                  </option>
                ))}
              </select>

              <div className="ide-settings-popover" ref={settingsRef}>
                <button
                  type="button"
                  className="ide-icon-btn"
                  onClick={() => setSettingsOpen((prev) => !prev)}
                  aria-expanded={settingsOpen}
                  aria-label="Editor settings"
                  title="Editor settings"
                >
                  <Settings size={14} />
                </button>
                {settingsOpen && (
                  <div className="ide-settings-menu" role="dialog" aria-label="Editor settings">
                    <div className="ide-setting-row">
                      <span>Font Size</span>
                      <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                        <button
                          type="button"
                          className="ide-mini-btn"
                          onClick={() => setFontSize((sz) => clamp(sz - 1, MIN_FONT_SIZE, MAX_FONT_SIZE))}
                          disabled={fontSize <= MIN_FONT_SIZE}
                          aria-label="Decrease font size"
                        >
                          -
                        </button>
                        <span style={{ minWidth: '2.2rem', textAlign: 'center', fontWeight: 600 }}>
                          {fontSize}px
                        </span>
                        <button
                          type="button"
                          className="ide-mini-btn"
                          onClick={() => setFontSize((sz) => clamp(sz + 1, MIN_FONT_SIZE, MAX_FONT_SIZE))}
                          disabled={fontSize >= MAX_FONT_SIZE}
                          aria-label="Increase font size"
                        >
                          +
                        </button>
                      </div>
                    </div>

                    <div className="ide-setting-row">
                      <span>Word Wrap</span>
                      <button
                        type="button"
                        className="ide-mini-btn"
                        onClick={() => setWordWrap((prev) => !prev)}
                        aria-pressed={wordWrap}
                      >
                        <WrapText size={13} />
                        <span>{wordWrap ? 'On' : 'Off'}</span>
                      </button>
                    </div>

                    <div className="ide-kbd-hints">
                      <span>Run: Ctrl/Cmd + Enter</span>
                      <span>Submit: Ctrl/Cmd + Shift + Enter</span>
                    </div>
                  </div>
                )}
              </div>

              <button
                type="button"
                className="ide-btn-reset"
                onClick={() => setConfirmResetOpen(true)}
                disabled={running || submitting}
                title="Reset code to starter template"
              >
                <RotateCcw size={13} />
                <span>Reset</span>
              </button>
            </div>

            <div className="ide-toolbar-group">
              <button
                id="coding-run-code-btn"
                type="button"
                className="ide-btn-run"
                onClick={handleRun}
                disabled={running || submitting}
                title="Run against custom input (Ctrl/Cmd + Enter)"
              >
                {running ? <Loader2 size={14} className="ide-spin" /> : <Play size={14} />}
                <span>{running ? 'Running...' : 'Run'}</span>
              </button>

              <button
                type="button"
                className="ide-btn-submit"
                onClick={handleSubmit}
                disabled={running || submitting}
                title="Submit solution for grading (Ctrl/Cmd + Shift + Enter)"
              >
                {submitting ? <Loader2 size={14} className="ide-spin" /> : <Send size={14} />}
                <span>{submitting ? 'Submitting...' : 'Submit'}</span>
              </button>
            </div>
          </div>

          {/* CodeMirror 6 Editor Surface */}
          <div className="ide-editor-canvas">
            <CodeMirror
              value={activeCode}
              onChange={handleCodeChange}
              theme={isDark ? spaceOneDarkTheme : spaceOneLightTheme}
              extensions={editorExtensions}
              height="100%"
              style={{ fontSize: `${fontSize}px`, height: '100%', width: '100%' }}
              basicSetup={{
                lineNumbers: true,
                highlightActiveLineGutter: true,
                bracketMatching: true,
                closeBrackets: true,
                autocompletion: true,
                highlightActiveLine: true,
                foldGutter: true,
                indentOnInput: true,
                history: true
              }}
            />
          </div>

          {/* Horizontal Console Resizer (only when expanded) */}
          {consoleOpen && (
            <div
              className={`ide-h-resizer ${isDragging ? 'active' : ''}`}
              role="separator"
              aria-orientation="horizontal"
              aria-label="Resize output panel height"
              aria-valuemin={MIN_CONSOLE_HEIGHT_PX}
              aria-valuemax={MAX_CONSOLE_HEIGHT_PX}
              aria-valuenow={Math.round(consoleHeightPx)}
              tabIndex={0}
              onPointerDown={startHorizontalResize}
              onDoubleClick={() => setConsoleHeightPx(DEFAULT_CONSOLE_HEIGHT_PX)}
              onKeyDown={(e) => {
                if (e.key === 'ArrowUp') {
                  e.preventDefault();
                  setConsoleHeightPx((prev) => clamp(prev + 16, MIN_CONSOLE_HEIGHT_PX, MAX_CONSOLE_HEIGHT_PX));
                } else if (e.key === 'ArrowDown') {
                  e.preventDefault();
                  setConsoleHeightPx((prev) => clamp(prev - 16, MIN_CONSOLE_HEIGHT_PX, MAX_CONSOLE_HEIGHT_PX));
                }
              }}
              title="Drag to resize output panel (double-click to reset)"
            />
          )}

          {/* Collapsible 4-Tab Output / Test Results Console */}
          <div
            className={`ide-console ${consoleOpen ? '' : 'collapsed'}`}
            style={consoleOpen ? { height: `${consoleHeightPx}px` } : undefined}
          >
            <div className="ide-tabs-bar">
              <div className="ide-tabs-list" role="tablist" aria-label="Console and output">
                <button
                  type="button"
                  role="tab"
                  aria-selected={consoleOpen && consoleTab === 'tests'}
                  className={`ide-tab-btn ${consoleOpen && consoleTab === 'tests' ? 'active' : ''}`}
                  onClick={() => {
                    setConsoleOpen(true);
                    setConsoleTab('tests');
                  }}
                >
                  <CheckCircle2 size={14} />
                  <span>Test Results</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={consoleOpen && consoleTab === 'input'}
                  className={`ide-tab-btn ${consoleOpen && consoleTab === 'input' ? 'active' : ''}`}
                  onClick={() => {
                    setConsoleOpen(true);
                    setConsoleTab('input');
                  }}
                >
                  <Terminal size={14} />
                  <span>Custom Input</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={consoleOpen && consoleTab === 'output'}
                  className={`ide-tab-btn ${consoleOpen && consoleTab === 'output' ? 'active' : ''}`}
                  onClick={() => {
                    setConsoleOpen(true);
                    setConsoleTab('output');
                  }}
                >
                  <Play size={14} />
                  <span>Output</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-label="Submission Details"
                  aria-selected={consoleOpen && consoleTab === 'details'}
                  className={`ide-tab-btn ${consoleOpen && consoleTab === 'details' ? 'active' : ''}`}
                  onClick={() => {
                    setConsoleOpen(true);
                    setConsoleTab('details');
                  }}
                >
                  <Code2 size={14} />
                  <span>
                    <span className="ide-desktop-only">Submission </span>Details
                  </span>
                </button>
              </div>

              <div className="ide-console-header-actions">
                <button
                  type="button"
                  className="ide-mini-btn"
                  onClick={() => setConsoleOpen((prev) => !prev)}
                  aria-expanded={consoleOpen}
                  aria-label={consoleOpen ? 'Collapse console' : 'Expand console'}
                >
                  {consoleOpen ? <ChevronDown size={14} /> : <ChevronUp size={14} />}
                  <span>{consoleOpen ? 'Hide' : 'Console'}</span>
                </button>
              </div>
            </div>

            {consoleOpen && (
              <div className="ide-console-body">
                {execError && <div className="ide-error-box">{execError}</div>}

                {consoleTab === 'tests' && (
                  <>
                    {submitting ? (
                      <div className="ide-empty-note" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem' }}>
                        <Loader2 size={16} className="ide-spin" />
                        <span>Judging test cases...</span>
                      </div>
                    ) : !submissionResult ? (
                      <div className="ide-empty-note">
                        Submit your solution to evaluate sample and hidden test cases.
                      </div>
                    ) : (
                      <div>
                        <div className={`ide-verdict-banner ${getVerdictTone(submissionResult.verdict)}`}>
                          <span>{formatVerdict(submissionResult.verdict)}</span>
                          <span>
                            {submissionResult.passedCount ?? 0} / {submissionResult.totalCount ?? 0} test cases passed
                          </span>
                        </div>

                        {submissionResult.compileError && (
                          <div style={{ marginBottom: '0.75rem' }}>
                            <div className="ide-section-label">Compiler Message</div>
                            <pre className="ide-code-block">{submissionResult.compileError}</pre>
                          </div>
                        )}

                        {Array.isArray(submissionResult.testResults) &&
                          submissionResult.testResults.length > 0 && (
                            <div className="ide-tests-grid">
                              {submissionResult.testResults.map((tr) => {
                                const tone = getVerdictTone(tr.verdict);
                                return (
                                  <div key={`test-${tr.testIndex}`} className="ide-test-card">
                                    <div className="ide-test-card-head">
                                      <span>
                                        Test #{tr.testIndex} ({tr.hidden ? 'Hidden' : 'Sample'})
                                      </span>
                                      <span className={`ide-verdict-tag ${tone}`}>
                                        {formatVerdict(tr.verdict)}
                                      </span>
                                    </div>
                                    {!tr.hidden && (tr.output || tr.error) && (
                                      <pre className="ide-code-block" style={{ fontSize: '0.76rem' }}>
                                        {tr.error || tr.output}
                                      </pre>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          )}
                      </div>
                    )}
                  </>
                )}

                {consoleTab === 'input' && (
                  <div>
                    <div className="ide-section-label" style={{ marginBottom: '0.45rem' }}>
                      Standard Input (stdin)
                    </div>
                    <textarea
                      className="ide-stdin-input"
                      value={customInput}
                      onChange={(e) => setCustomInput(e.target.value)}
                      placeholder="Enter custom input for Run..."
                      aria-label="Custom standard input"
                    />
                  </div>
                )}

                {consoleTab === 'output' && (
                  <>
                    {running ? (
                      <div className="ide-empty-note" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem' }}>
                        <Loader2 size={16} className="ide-spin" />
                        <span>Running code...</span>
                      </div>
                    ) : !runResult ? (
                      <div className="ide-empty-note">
                        Click Run (Ctrl/Cmd + Enter) to test your code with custom input.
                      </div>
                    ) : (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
                        {runResult.status && runResult.status !== 'OK' && (
                          <div className={`ide-verdict-banner ${getVerdictTone(runResult.status)}`}>
                            <span>{formatVerdict(runResult.status)}</span>
                          </div>
                        )}

                        {runResult.output && (
                          <div>
                            <div className="ide-sub-meta-bar" style={{ marginBottom: '0.3rem' }}>
                              <span className="ide-section-label" style={{ margin: 0 }}>
                                Program Output
                              </span>
                              <button
                                type="button"
                                className="ide-mini-btn"
                                onClick={() => handleCopyText('run-output', runResult.output)}
                              >
                                {copiedKey === 'run-output' ? <Check size={12} /> : <Copy size={12} />}
                                <span>{copiedKey === 'run-output' ? 'Copied' : 'Copy'}</span>
                              </button>
                            </div>
                            <pre className="ide-code-block">{runResult.output}</pre>
                          </div>
                        )}

                        {runResult.error && (
                          <div>
                            <div className="ide-section-label">Error Output</div>
                            <pre className="ide-code-block">{runResult.error}</pre>
                          </div>
                        )}

                        {!runResult.output && !runResult.error && (
                          <div className="ide-empty-note">(No output produced)</div>
                        )}
                      </div>
                    )}
                  </>
                )}

                {consoleTab === 'details' && (
                  <>
                    {loadingDetail ? (
                      <div className="ide-empty-note">Loading submission details...</div>
                    ) : !activeDetailSubmission ? (
                      <div className="ide-empty-note">
                        Select any row in the Submissions tab or submit code to inspect details.
                      </div>
                    ) : (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
                        <div className="ide-sub-meta-bar">
                          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                            <span className={`ide-verdict-tag ${getVerdictTone(activeDetailSubmission.verdict)}`}>
                              {formatVerdict(activeDetailSubmission.verdict)}
                            </span>
                            <span>
                              {activeDetailSubmission.passedCount ?? 0} / {activeDetailSubmission.totalCount ?? 0} passed
                            </span>
                            <span>
                              {LANGUAGE_FALLBACK_LABELS[activeDetailSubmission.language] ||
                                activeDetailSubmission.language}
                            </span>
                          </div>
                          {activeDetailSubmission.code && (
                            <button
                              type="button"
                              className="ide-mini-btn"
                              onClick={() => handleLoadSubmissionIntoEditor(activeDetailSubmission)}
                            >
                              Load into Editor
                            </button>
                          )}
                        </div>

                        {activeDetailSubmission.compileError && (
                          <div>
                            <div className="ide-section-label">Compiler Message</div>
                            <pre className="ide-code-block">{activeDetailSubmission.compileError}</pre>
                          </div>
                        )}

                        {activeDetailSubmission.code && (
                          <div>
                            <div className="ide-section-label">Submitted Code</div>
                            <pre className="ide-code-block">{activeDetailSubmission.code}</pre>
                          </div>
                        )}
                      </div>
                    )}
                  </>
                )}
              </div>
            )}
          </div>
        </section>
      </div>

      <ConfirmDialog
        open={confirmResetOpen}
        title="Reset Starter Code?"
        message="This will replace your current code in this language with the default starter template."
        confirmLabel="Reset Code"
        danger
        onConfirm={handleConfirmReset}
        onCancel={() => setConfirmResetOpen(false)}
      />

      {aiDrawerOpen && (
        <div
          className="ide-ai-drawer-backdrop"
          onClick={(e) => {
            if (e.target === e.currentTarget) setAiDrawerOpen(false);
          }}
        >
          <aside className="ide-ai-drawer" aria-label="AI Coding Assistant">
            <div className="ide-ai-drawer-head">
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 600 }}>
                <Compass size={16} strokeWidth={1.5} style={{ color: 'var(--color-text-secondary)' }} />
                <span>AI Coding Assistant</span>
              </div>
              <button
                type="button"
                className="ide-icon-btn"
                onClick={() => setAiDrawerOpen(false)}
                aria-label="Close AI Assistant"
              >
                <X size={15} />
              </button>
            </div>

            <div className="ide-ai-drawer-body">
              <div className="ai-tabs-row" style={{ paddingBottom: '0.55rem' }}>
                {[
                  { key: 'hint', label: 'Hints (L1–L4)' },
                  { key: 'error', label: 'Explain Error' },
                  { key: 'review', label: 'Code Review' },
                  { key: 'improve', label: 'Improve Approach' }
                ].map((m) => (
                  <button
                    key={m.key}
                    type="button"
                    className={`ai-tab-pill ${aiMode === m.key ? 'active' : ''}`}
                    onClick={() => {
                      setAiMode(m.key);
                      setAiEnvelope(null);
                      setAiError('');
                    }}
                  >
                    {m.label}
                  </button>
                ))}
              </div>

              {aiMode === 'hint' && (
                <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap', alignItems: 'center' }}>
                  <span style={{ fontSize: '0.78rem', fontWeight: 600 }}>Hint Depth:</span>
                  {[1, 2, 3, 4].map((lvl) => (
                    <button
                      key={lvl}
                      type="button"
                      className={`ide-mini-btn`}
                      style={
                        aiHintLevel === lvl
                          ? { background: 'var(--color-primary)', color: '#fff', borderColor: 'var(--color-primary)' }
                          : undefined
                      }
                      onClick={() => setAiHintLevel(lvl)}
                    >
                      Level {lvl}
                    </button>
                  ))}
                </div>
              )}

              <button
                type="button"
                className="btn btn-primary btn-sm"
                disabled={aiBusy}
                onClick={() => runCodingAi()}
              >
                {aiBusy ? 'Analyzing...' : `Run ${aiMode === 'hint' ? `Hint Level ${aiHintLevel}` : aiMode}`}
              </button>

              {aiError && <div className="alert-error">{aiError}</div>}

              {aiEnvelope && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                  <AiDisclaimerBanner aiMeta={aiEnvelope.aiMeta} compact />
                  {aiEnvelope.aiInsights ? (
                    <div className="ai-card" style={{ padding: '0.85rem' }}>
                      {aiEnvelope.aiInsights.levelTitle && (
                        <strong>{aiEnvelope.aiInsights.levelTitle}</strong>
                      )}
                      {aiEnvelope.aiInsights.hint && (
                        <p style={{ margin: 0, fontSize: '0.84rem', lineHeight: 1.5 }}>
                          {aiEnvelope.aiInsights.hint}
                        </p>
                      )}
                      {aiEnvelope.aiInsights.summary && (
                        <p style={{ margin: 0, fontSize: '0.84rem', lineHeight: 1.5 }}>
                          {aiEnvelope.aiInsights.summary}
                        </p>
                      )}
                      {aiEnvelope.aiInsights.rootCause && (
                        <p style={{ margin: 0, fontSize: '0.82rem' }}>
                          <strong>Root Cause:</strong> {aiEnvelope.aiInsights.rootCause}
                        </p>
                      )}
                      {(aiEnvelope.aiInsights.timeComplexity || aiEnvelope.aiInsights.spaceComplexity) && (
                        <div style={{ fontSize: '0.78rem', color: 'var(--color-text-secondary)' }}>
                          Time: {aiEnvelope.aiInsights.timeComplexity} • Space: {aiEnvelope.aiInsights.spaceComplexity}
                        </div>
                      )}
                      {aiEnvelope.aiInsights.currentApproachSummary && (
                        <p style={{ margin: 0, fontSize: '0.84rem' }}>
                          {aiEnvelope.aiInsights.currentApproachSummary}
                        </p>
                      )}
                      {Array.isArray(aiEnvelope.aiInsights.alternatives) &&
                        aiEnvelope.aiInsights.alternatives.length > 0 && (
                          <ul className="ai-evidence-list">
                            {aiEnvelope.aiInsights.alternatives.map((alt, i) => (
                              <li key={`alt-${i}`}>
                                <strong>{alt.name}</strong> ({alt.complexity}): {alt.tradeOff}
                              </li>
                            ))}
                          </ul>
                        )}
                      {Array.isArray(
                        aiEnvelope.aiInsights.checklist ||
                          aiEnvelope.aiInsights.fixSuggestions ||
                          aiEnvelope.aiInsights.edgeCaseRisks
                      ) && (
                        <ul className="ai-evidence-list">
                          {(
                            aiEnvelope.aiInsights.checklist ||
                            aiEnvelope.aiInsights.fixSuggestions ||
                            aiEnvelope.aiInsights.edgeCaseRisks
                          ).map((item, i) => (
                            <li key={`it-${i}`}>{item}</li>
                          ))}
                        </ul>
                      )}
                    </div>
                  ) : null}
                  <AiFeedbackControls
                    feature={`CODING_${aiMode === 'hint' ? 'HINT' : aiMode === 'error' ? 'EXPLAIN_ERROR' : aiMode === 'review' ? 'REVIEW' : 'IMPROVE'}`}
                  />
                </div>
              )}
            </div>
          </aside>
        </div>
      )}
    </div>
  );
};

export default ProblemWorkspacePage;
