import { useState, useEffect, useMemo } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import CodeMirror from '@uiw/react-codemirror';
import { oneDark } from '@codemirror/theme-one-dark';
import { keymap } from '@codemirror/view';
import { python } from '@codemirror/lang-python';
import { javascript } from '@codemirror/lang-javascript';
import { cpp } from '@codemirror/lang-cpp';
import { java } from '@codemirror/lang-java';
import { rust } from '@codemirror/lang-rust';
import { go } from '@codemirror/lang-go';
import { codingAPI } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { getLanguageTheme } from './codingThemes';
import ConfirmDialog from '../../components/ui/ConfirmDialog';
import ModalShell from '../../components/ui/ModalShell';

const VERDICT_STYLE = {
  ACCEPTED: 'verdict-accepted',
  WRONG_ANSWER: 'verdict-wrong',
  COMPILE_ERROR: 'verdict-compile',
  RUNTIME_ERROR: 'verdict-error',
  TIME_LIMIT_EXCEEDED: 'verdict-tle',
  MEMORY_LIMIT_EXCEEDED: 'verdict-tle',
  OUTPUT_LIMIT_EXCEEDED: 'verdict-error',
  EXECUTION_INCOMPLETE: 'verdict-tle',
  EXECUTION_UNCERTAIN: 'verdict-tle',
  INTERNAL_ERROR: 'verdict-error'
};

const getLanguageExtension = (langKey) => {
  switch (langKey) {
    case 'python':
      return [python()];
    case 'javascript':
      return [javascript()];
    case 'cpp':
    case 'c':
      return [cpp()];
    case 'java':
      return [java()];
    case 'rust':
      return [rust()];
    case 'go':
      return [go()];
    default:
      return [python()];
  }
};

const normalizeStarterCode = (raw) => {
  if (!raw || typeof raw !== 'string') return '';
  return raw.replace(/\r\n/g, '\n').trimStart();
};

const ProblemWorkspacePage = () => {
  const { idOrSlug } = useParams();
  const { user } = useAuth();
  const { isDark } = useTheme();
  const navigate = useNavigate();

  const [problem, setProblem] = useState(null);
  const [languages, setLanguages] = useState([]);
  const [selectedLang, setSelectedLang] = useState('python');
  const [codeByLang, setCodeByLang] = useState({});
  const [customInput, setCustomInput] = useState('');

  const [leftTab, setLeftTab] = useState('description');
  const [consoleTab, setConsoleTab] = useState('input');

  const [running, setRunning] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [runResult, setRunResult] = useState(null);
  const [submissionResult, setSubmissionResult] = useState(null);
  const [execError, setExecError] = useState(null);

  const [history, setHistory] = useState([]);
  const [inspectedSubmission, setInspectedSubmission] = useState(null);
  const [loadingInspection, setLoadingInspection] = useState(false);
  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState(null);

  const [fontSize, setFontSize] = useState(14);
  const [isExpanded, setIsExpanded] = useState(false);
  const [copied, setCopied] = useState(false);

  const editorExtensions = useMemo(() => {
    return [
      keymap.of([
        {
          key: 'Mod-Enter',
          run: () => {
            const btn = document.getElementById('coding-run-code-btn');
            if (btn && !btn.disabled) {
              btn.click();
            }
            return true;
          }
        }
      ]),
      ...getLanguageExtension(selectedLang)
    ];
  }, [selectedLang]);

  useEffect(() => {
    let mounted = true;
    const loadWorkspace = async () => {
      try {
        setLoading(true);
        setPageError(null);
        const [probRes, langRes] = await Promise.all([
          codingAPI.getProblem(idOrSlug),
          codingAPI.getLanguages()
        ]);

        if (!mounted) return;

        const prob = probRes.data?.problem;
        const allLangs = langRes.data?.languages || [];
        setProblem(prob);
        setLanguages(allLangs);

        if (prob) {
          const allowed = prob.supportedLanguages || ['python'];
          const defaultLang = allowed[0] || 'python';
          setSelectedLang(defaultLang);

          const initialCodeMap = {};
          for (const lk of allowed) {
            const meta = allLangs.find((l) => l.key === lk);
            const raw = prob.starterCode?.[lk] || meta?.defaultStarter || '';
            initialCodeMap[lk] = normalizeStarterCode(raw);
          }
          setCodeByLang(initialCodeMap);

          if (prob.sampleCases?.length > 0) {
            setCustomInput(prob.sampleCases[0].input || '');
          }
        }
      } catch (err) {
        if (mounted) {
          setPageError(err.message || 'Unable to load coding problem');
        }
      } finally {
        if (mounted) setLoading(false);
      }
    };

    loadWorkspace();
    return () => {
      mounted = false;
    };
  }, [idOrSlug]);

  const loadProblemSubmissions = async (probId) => {
    if (!user || !probId) return;
    try {
      const res = await codingAPI.listMySubmissions({ problemId: probId, limit: 15 });
      if (res.success && res.data) {
        setHistory(res.data.submissions || []);
      }
    } catch {
      // Ignore history refresh errors cleanly
    }
  };

  const handleOpenSubmissionsTab = () => {
    setLeftTab('submissions');
    if (problem?.id && user) {
      loadProblemSubmissions(problem.id);
    }
  };

  const handleInspectSubmission = async (subId) => {
    if (!subId) return;
    setLoadingInspection(true);
    try {
      const res = await codingAPI.getSubmission(subId);
      if (res.success && res.data?.submission) {
        setInspectedSubmission(res.data.submission);
      }
    } catch {
      // ignore inspection error
    } finally {
      setLoadingInspection(false);
    }
  };

  const currentCode = codeByLang[selectedLang] ?? '';

  const updateCurrentCode = (val) => {
    setCodeByLang((prev) => ({
      ...prev,
      [selectedLang]: val
    }));
  };

  const handleResetStarter = () => {
    if (!problem) return;
    const meta = languages.find((l) => l.key === selectedLang);
    const raw = problem.starterCode?.[selectedLang] || meta?.defaultStarter || '';
    updateCurrentCode(normalizeStarterCode(raw));
    setConfirmResetOpen(false);
  };

  const handleRunCode = async () => {
    if (!user) {
      navigate('/login');
      return;
    }
    try {
      setRunning(true);
      setExecError(null);
      setIsExpanded(false);
      setConsoleTab('output');
      const res = await codingAPI.runCode({
        problemId: problem.id,
        language: selectedLang,
        code: currentCode,
        input: customInput
      });
      setRunResult(res.data?.result || null);
    } catch (err) {
      setExecError(err.message || 'Code execution failed');
    } finally {
      setRunning(false);
    }
  };

  const handleSubmitSolution = async () => {
    if (!user) {
      navigate('/login');
      return;
    }
    try {
      setSubmitting(true);
      setExecError(null);
      setIsExpanded(false);
      setConsoleTab('verdict');
      const res = await codingAPI.submitSolution({
        problemId: problem.id,
        language: selectedLang,
        code: currentCode
      });
      const sub = res.data?.submission || null;
      setSubmissionResult(sub);
      if (sub?.verdict === 'ACCEPTED') {
        setProblem((prev) => (prev ? { ...prev, solvedByMe: true } : prev));
      }
      if (leftTab === 'submissions') {
        loadProblemSubmissions(problem.id);
      }
    } catch (err) {
      setExecError(err.message || 'Submission evaluation failed');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopyOutput = async () => {
    if (!runResult?.output) return;
    try {
      await navigator.clipboard.writeText(runResult.output);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard write failures gracefully
    }
  };

  if (loading) {
    return <div className="coding-page-shell"><div className="coding-empty-card">Loading workspace...</div></div>;
  }

  if (pageError || !problem) {
    return (
      <div className="coding-page-shell">
        <div className="coding-alert coding-alert-error">{pageError || 'Problem not found'}</div>
        <Link to="/coding" className="btn btn-outline">← Coding Arena</Link>
      </div>
    );
  }

  const availableLanguages = languages.filter((l) =>
    problem.supportedLanguages?.includes(l.key)
  );
  const currentTheme = getLanguageTheme(selectedLang);

  return (
    <div className="coding-workspace-root">
      <div className="coding-workspace-topbar">
        <div className="coding-ws-title-group">
          <Link to="/coding" className="coding-back-link">← Coding Arena</Link>
          <h2 className="coding-ws-title">{problem.title}</h2>
          <span className={`coding-diff-badge coding-diff-${problem.difficulty?.toLowerCase()}`}>
            {problem.difficulty}
          </span>
          {problem.solvedByMe && <span className="coding-solved-pill">✓ Solved</span>}
        </div>

        <div className="coding-ws-limits">
          <span>⏱ {problem.timeLimitSeconds}s</span>
          <span>💾 {problem.memoryLimitMb} MB</span>
          <span>🔎 Checker: {problem.checker}</span>
        </div>
      </div>

      <div className="coding-workspace-grid">
        {/* Left Pane: Problem Description & Submissions */}
        <section className="coding-problem-pane">
          <div className="coding-pane-tabs">
            <button
              type="button"
              className={`coding-tab-btn ${leftTab === 'description' ? 'active' : ''}`}
              onClick={() => setLeftTab('description')}
            >
              Problem Statement
            </button>
            {user && (
              <button
                type="button"
                className={`coding-tab-btn ${leftTab === 'submissions' ? 'active' : ''}`}
                onClick={handleOpenSubmissionsTab}
              >
                My Submissions
              </button>
            )}
          </div>

          {leftTab === 'description' ? (
            <div className="coding-statement-body">
              <div className="coding-prose-block">
                <p>{problem.description}</p>
              </div>

              {problem.inputFormat && (
                <div className="coding-spec-section">
                  <h4>Input Format</h4>
                  <pre className="coding-spec-pre">{problem.inputFormat}</pre>
                </div>
              )}

              {problem.outputFormat && (
                <div className="coding-spec-section">
                  <h4>Output Format</h4>
                  <pre className="coding-spec-pre">{problem.outputFormat}</pre>
                </div>
              )}

              {problem.constraints && (
                <div className="coding-spec-section">
                  <h4>Constraints</h4>
                  <pre className="coding-spec-pre">{problem.constraints}</pre>
                </div>
              )}

              {problem.sampleCases?.length > 0 && (
                <div className="coding-samples-section">
                  <h4>Sample Examples</h4>
                  {problem.sampleCases.map((sample, idx) => (
                    <div key={`sample-${idx}`} className="coding-sample-card">
                      <div className="coding-sample-head">
                        <span>Example #{idx + 1}</span>
                        <button
                          type="button"
                          className="btn-outline-sm"
                          onClick={() => {
                            setCustomInput(sample.input || '');
                            setConsoleTab('input');
                          }}
                        >
                          Use as Input
                        </button>
                      </div>
                      <div className="coding-sample-io">
                        <div>
                          <span className="coding-io-label">Input</span>
                          <pre>{sample.input || '(empty)'}</pre>
                        </div>
                        <div>
                          <span className="coding-io-label">Expected Output</span>
                          <pre>{sample.expectedOutput}</pre>
                        </div>
                      </div>
                      {sample.explanation && (
                        <p className="coding-sample-exp">
                          <strong>Explanation:</strong> {sample.explanation}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div className="coding-statement-body">
              {history.length === 0 ? (
                <p className="coding-muted-note">No submissions recorded for this problem yet.</p>
              ) : (
                <table className="coding-problems-table">
                  <thead>
                    <tr>
                      <th>Verdict</th>
                      <th>Language</th>
                      <th>Tests</th>
                      <th>Time</th>
                      <th>Submitted</th>
                    </tr>
                  </thead>
                  <tbody>
                    {history.map((sub) => (
                      <tr
                        key={sub.id}
                        onClick={() => handleInspectSubmission(sub.id)}
                        style={{ cursor: 'pointer' }}
                        title="Click to inspect submission code"
                      >
                        <td>
                          <span className={`coding-verdict-pill ${VERDICT_STYLE[sub.verdict] || ''}`}>
                            {sub.verdict}
                          </span>
                        </td>
                        <td>{sub.language}</td>
                        <td>
                          {sub.passedCount}/{sub.totalCount}
                        </td>
                        <td>{sub.executionTimeMs != null ? `${sub.executionTimeMs} ms` : '—'}</td>
                        <td>{new Date(sub.createdAt).toLocaleString()}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}
        </section>

        {/* Right Pane: Code Editor & Execution Console */}
        <section className="coding-editor-pane">
          <div className="coding-editor-toolbar">
            <div className="coding-toolbar-left">
              <div className="coding-lang-select-group">
                <span
                  className="coding-lang-badge-icon"
                  style={{
                    backgroundColor: currentTheme.bg,
                    color: currentTheme.color,
                    borderColor: currentTheme.border
                  }}
                >
                  {currentTheme.badge}
                </span>
                <select
                  id="coding-lang-select"
                  value={selectedLang}
                  onChange={(e) => setSelectedLang(e.target.value)}
                  className="coding-lang-select"
                  aria-label="Select programming language"
                >
                  {availableLanguages.map((lang) => (
                    <option key={lang.key} value={lang.key}>
                      {lang.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="coding-toolbar-right">
              {/* Font Size Adjusters */}
              <div className="coding-font-controls" title="Adjust code editor font size">
                <button
                  type="button"
                  className="coding-font-btn"
                  onClick={() => setFontSize((s) => Math.max(12, s - 1))}
                  disabled={fontSize <= 12}
                  aria-label="Decrease font size"
                >
                  A-
                </button>
                <span className="coding-font-label">{fontSize}px</span>
                <button
                  type="button"
                  className="coding-font-btn"
                  onClick={() => setFontSize((s) => Math.min(20, s + 1))}
                  disabled={fontSize >= 20}
                  aria-label="Increase font size"
                >
                  A+
                </button>
              </div>

              {/* Expand / Minimize View Toggle */}
              <button
                type="button"
                className="coding-tb-btn coding-tb-secondary"
                onClick={() => setIsExpanded((prev) => !prev)}
                title={isExpanded ? 'Restore standard editor height' : 'Expand editor surface'}
              >
                {isExpanded ? '⤡ Standard' : '⤢ Expand'}
              </button>

              <button
                type="button"
                className="coding-tb-btn coding-tb-secondary"
                onClick={() => setConfirmResetOpen(true)}
                title="Reset code to default template"
              >
                ↺ Reset
              </button>
              <button
                id="coding-run-code-btn"
                type="button"
                className="coding-tb-btn coding-tb-run"
                disabled={running || submitting}
                onClick={handleRunCode}
                title="Run code against custom input (Ctrl+Enter)"
              >
                {running ? 'Running...' : '▶ Run Code'}
              </button>
              <button
                type="button"
                className="coding-tb-btn coding-tb-submit"
                disabled={running || submitting}
                onClick={handleSubmitSolution}
                title="Submit solution for official evaluation"
              >
                {submitting ? 'Judging...' : '✓ Submit'}
              </button>
            </div>
          </div>

          <div className="coding-editor-surface">
            <CodeMirror
              value={currentCode}
              height="100%"
              theme={isDark ? oneDark : 'light'}
              extensions={editorExtensions}
              onChange={(val) => updateCurrentCode(val)}
              style={{
                fontSize: `${fontSize}px`,
                width: '100%',
                height: '100%'
              }}
              basicSetup={{
                lineNumbers: true,
                highlightActiveLineGutter: true,
                bracketMatching: true,
                closeBrackets: true,
                autocompletion: true,
                highlightActiveLine: true,
                foldGutter: true,
                history: true
              }}
            />
          </div>

          {/* Execution & Verdict Console */}
          <div className={`coding-console-box ${isExpanded ? 'collapsed' : ''}`}>
            <div className="coding-console-tab-header">
              <div className="coding-pane-tabs" style={{ borderBottom: 'none' }}>
                <button
                  type="button"
                  className={`coding-tab-btn ${consoleTab === 'input' ? 'active' : ''}`}
                  onClick={() => setConsoleTab('input')}
                >
                  Custom Input (stdin)
                </button>
                <button
                  type="button"
                  className={`coding-tab-btn ${consoleTab === 'output' ? 'active' : ''}`}
                  onClick={() => setConsoleTab('output')}
                >
                  Run Output
                </button>
                <button
                  type="button"
                  className={`coding-tab-btn ${consoleTab === 'verdict' ? 'active' : ''}`}
                  onClick={() => setConsoleTab('verdict')}
                >
                  Submission Verdict
                </button>
              </div>

              <div className="coding-console-actions">
                {consoleTab === 'output' && runResult?.output && (
                  <button
                    type="button"
                    className="coding-mini-btn"
                    onClick={handleCopyOutput}
                    title="Copy stdout to clipboard"
                  >
                    {copied ? '✓ Copied' : '📋 Copy Output'}
                  </button>
                )}
              </div>
            </div>

            <div className="coding-console-body">
              {execError && (
                <div className="coding-alert coding-alert-error">{execError}</div>
              )}

              {consoleTab === 'input' && (
                <textarea
                  value={customInput}
                  onChange={(e) => setCustomInput(e.target.value)}
                  placeholder="Enter custom standard input (stdin) for Run Code..."
                  className="coding-stdin-textarea"
                />
              )}

              {consoleTab === 'output' && (
                <div>
                  {!runResult ? (
                    <p className="coding-muted-note">
                      Click &ldquo;Run Code&rdquo; (or press Ctrl+Enter) to execute against custom stdin.
                    </p>
                  ) : (
                    <div className="coding-run-result">
                      <div className="coding-run-meta">
                        <span>Status: <strong>{runResult.status}</strong></span>
                        <span>Exit: <strong>{runResult.exitCode ?? '—'}</strong></span>
                        {runResult.executionTimeMs != null && (
                          <span>Time: <strong>{runResult.executionTimeMs} ms</strong></span>
                        )}
                      </div>
                      {runResult.output && (
                        <div>
                          <span className="coding-io-label">Standard Output</span>
                          <pre className="coding-spec-pre coding-stdout-pre">{runResult.output}</pre>
                        </div>
                      )}
                      {runResult.error && (
                        <div>
                          <span className="coding-io-label">Standard Error / Compiler Output</span>
                          <pre className="coding-spec-pre coding-stderr-pre">{runResult.error}</pre>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {consoleTab === 'verdict' && (
                <div>
                  {!submissionResult ? (
                    <p className="coding-muted-note">
                      Click &ldquo;Submit Solution&rdquo; to evaluate against all official test cases.
                    </p>
                  ) : (
                    <div className="coding-verdict-panel">
                      <div className="coding-verdict-summary">
                        <span
                          className={`coding-verdict-pill ${
                            VERDICT_STYLE[submissionResult.verdict] || ''
                          }`}
                        >
                          {submissionResult.verdict}
                        </span>
                        <span>
                          Passed: <strong>{submissionResult.passedCount}/{submissionResult.totalCount}</strong>
                        </span>
                        {submissionResult.executionTimeMs != null && (
                          <span>Max Time: <strong>{submissionResult.executionTimeMs} ms</strong></span>
                        )}
                      </div>

                      {submissionResult.compileError && (
                        <pre className="coding-spec-pre coding-stderr-pre">
                          {submissionResult.compileError}
                        </pre>
                      )}

                      <div className="coding-test-pills-grid">
                        {submissionResult.testResults?.map((tr) => (
                          <div key={`tc-${tr.testIndex}`} className="coding-test-result-item" style={{ flexDirection: 'column', alignItems: 'stretch', gap: '0.35rem' }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
                              <span className="coding-tc-title">
                                Test #{tr.testIndex + 1} {tr.hidden ? '(Hidden)' : '(Sample)'}
                              </span>
                              <span
                                className={`coding-verdict-pill ${
                                  VERDICT_STYLE[tr.verdict] || ''
                                }`}
                              >
                                {tr.verdict}
                              </span>
                            </div>
                            {!tr.hidden && (tr.actualOutput || tr.output || tr.stderr || tr.error) && (
                              <pre
                                className="coding-spec-pre"
                                style={{ margin: 0, fontSize: '0.74rem', padding: '0.45rem 0.6rem', maxHeight: 110, overflow: 'auto' }}
                              >
                                {tr.error || tr.stderr || tr.actualOutput || tr.output}
                              </pre>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </section>
      </div>

      <ModalShell
        open={Boolean(inspectedSubmission) || loadingInspection}
        onClose={() => setInspectedSubmission(null)}
        title={
          inspectedSubmission
            ? `Submission • ${inspectedSubmission.verdict} (${inspectedSubmission.language})`
            : 'Loading submission...'
        }
        subtitle={
          inspectedSubmission?.createdAt
            ? `Submitted ${new Date(inspectedSubmission.createdAt).toLocaleString()}`
            : ''
        }
      >
        {loadingInspection ? (
          <p style={{ margin: 0, color: 'var(--color-text-secondary)' }}>Loading submission code...</p>
        ) : inspectedSubmission ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', fontSize: '0.84rem' }}>
              <span>Passed: <strong>{inspectedSubmission.passedCount}/{inspectedSubmission.totalCount}</strong></span>
              {inspectedSubmission.executionTimeMs != null && (
                <span>Runtime: <strong>{inspectedSubmission.executionTimeMs} ms</strong></span>
              )}
            </div>
            {inspectedSubmission.compileError && (
              <pre className="coding-spec-pre coding-stderr-pre" style={{ maxHeight: 140, overflow: 'auto' }}>
                {inspectedSubmission.compileError}
              </pre>
            )}
            <pre
              className="coding-spec-pre"
              style={{ maxHeight: 340, overflow: 'auto', fontFamily: 'var(--font-mono)', fontSize: '0.8rem' }}
            >
              {inspectedSubmission.code || '// Source code unavailable'}
            </pre>
          </div>
        ) : null}
      </ModalShell>

      <ConfirmDialog
        open={confirmResetOpen}
        title="Reset Code to Starter Template"
        message="This will replace your current code in the editor with the default starter template for this language."
        confirmLabel="Reset Code"
        danger
        onConfirm={handleResetStarter}
        onCancel={() => setConfirmResetOpen(false)}
      />
    </div>
  );
};

export default ProblemWorkspacePage;
