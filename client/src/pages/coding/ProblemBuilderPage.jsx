import { useState, useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { codingAPI, userAPI } from '../../services/api';
import { useRole } from '../../hooks/useRole';
import { INSTITUTION_ROLES, normalizeInstitutionRole } from '../../constants/rbac';

const ProblemBuilderPage = () => {
  const { problemId } = useParams();
  const isEditing = Boolean(problemId);
  const { isPlatformAdmin } = useRole();
  const navigate = useNavigate();

  const [memberships, setMemberships] = useState([]);
  const [title, setTitle] = useState('');
  const [scope, setScope] = useState(isPlatformAdmin ? 'GLOBAL' : 'INSTITUTION');
  const [institutionId, setInstitutionId] = useState('');
  const [difficulty, setDifficulty] = useState('EASY');
  const [checker, setChecker] = useState('trim');
  const [timeLimitSeconds, setTimeLimitSeconds] = useState(2);
  const [memoryLimitMb, setMemoryLimitMb] = useState(256);
  const [tagsText, setTagsText] = useState('');
  const [description, setDescription] = useState('');
  const [inputFormat, setInputFormat] = useState('');
  const [outputFormat, setOutputFormat] = useState('');
  const [constraints, setConstraints] = useState('');
  const [status, setStatus] = useState('DRAFT');

  const [sampleCases, setSampleCases] = useState([
    { input: '', expectedOutput: '', explanation: '' }
  ]);
  const [testCases, setTestCases] = useState([
    { input: '', expectedOutput: '', hidden: false, weight: 1 },
    { input: '', expectedOutput: '', hidden: true, weight: 1 }
  ]);

  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    let mounted = true;
    const init = async () => {
      try {
        const memRes = await userAPI.getMyMemberships();
        if (mounted && memRes.success) {
          const list = Array.isArray(memRes.data)
            ? memRes.data
            : memRes.data?.memberships || [];
          const activeAuthor = list.filter(
            (m) =>
              m.status === 'ACTIVE' &&
              [INSTITUTION_ROLES.INSTITUTION_TEACHER, INSTITUTION_ROLES.INSTITUTION_ADMIN].includes(
                normalizeInstitutionRole(m.role)
              )
          );
          setMemberships(activeAuthor);
          if (activeAuthor.length > 0) {
            const firstId =
              activeAuthor[0].institution?.id || activeAuthor[0].institutionId?._id || '';
            setInstitutionId((prev) => prev || firstId);
          }
        }

        if (isEditing) {
          const probRes = await codingAPI.getProblemManage(problemId);
          if (mounted && probRes.success && probRes.data?.problem) {
            const p = probRes.data.problem;
            setTitle(p.title || '');
            setScope(p.scope || 'GLOBAL');
            setInstitutionId(p.institutionId?.id || p.institutionId || '');
            setDifficulty(p.difficulty || 'EASY');
            setChecker(p.checker || 'trim');
            setTimeLimitSeconds(p.timeLimitSeconds || 2);
            setMemoryLimitMb(p.memoryLimitMb || 256);
            setTagsText(Array.isArray(p.tags) ? p.tags.join(', ') : '');
            setDescription(p.description || '');
            setInputFormat(p.inputFormat || '');
            setOutputFormat(p.outputFormat || '');
            setConstraints(p.constraints || '');
            setStatus(p.status || 'DRAFT');
            if (p.sampleCases?.length > 0) setSampleCases(p.sampleCases);
            if (p.testCases?.length > 0) setTestCases(p.testCases);
          }
        }
      } catch (err) {
        if (mounted) setError(err.message || 'Failed to load problem editor');
      }
    };
    init();
    return () => {
      mounted = false;
    };
  }, [problemId, isEditing]);

  const handleSave = async (e) => {
    e.preventDefault();
    try {
      setSaving(true);
      setError(null);
      setFeedback(null);

      const payload = {
        title,
        scope,
        institutionId: scope === 'INSTITUTION' ? institutionId : null,
        difficulty,
        checker,
        timeLimitSeconds: Number(timeLimitSeconds),
        memoryLimitMb: Number(memoryLimitMb),
        tags: tagsText
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean),
        description,
        inputFormat,
        outputFormat,
        constraints,
        sampleCases,
        testCases
      };

      if (isEditing) {
        const res = await codingAPI.updateProblem(problemId, payload);
        setStatus(res.data?.problem?.status || status);
        setFeedback('Problem draft saved.');
      } else {
        const res = await codingAPI.createProblem(payload);
        const createdId = res.data?.problem?.id;
        if (createdId) {
          navigate(`/coding/problems/${createdId}/edit`);
        }
      }
    } catch (err) {
      setError(err.message || 'Failed to save problem');
    } finally {
      setSaving(false);
    }
  };

  const handlePublish = async () => {
    if (!problemId) return;
    try {
      setSaving(true);
      setError(null);
      const res = await codingAPI.publishProblem(problemId);
      setStatus(res.data?.problem?.status || 'PUBLISHED');
      setFeedback('Problem published and live in the Coding Gym!');
    } catch (err) {
      setError(err.message || 'Publish validation failed');
    } finally {
      setSaving(false);
    }
  };

  const handleArchive = async () => {
    if (!problemId) return;
    try {
      setSaving(true);
      setError(null);
      const res = await codingAPI.archiveProblem(problemId);
      setStatus(res.data?.problem?.status || 'ARCHIVED');
      setFeedback('Problem archived.');
    } catch (err) {
      setError(err.message || 'Archive failed');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="coding-page-shell">
      <header className="coding-page-header">
        <div>
          <Link to="/coding" className="coding-back-link">← Back to Coding Gym</Link>
          <h1 className="page-title">
            {isEditing ? 'Manage Coding Problem' : 'Author New Coding Problem'}
          </h1>
          <p className="page-subtitle">
            Lifecycle status: <strong>{status}</strong> • Single-batch judging supports 2 to 8 test cases.
          </p>
        </div>

        {isEditing && (
          <div className="coding-header-actions">
            {status === 'DRAFT' && (
              <button
                type="button"
                className="btn-primary"
                disabled={saving}
                onClick={handlePublish}
              >
                Publish Problem
              </button>
            )}
            {status !== 'ARCHIVED' && (
              <button
                type="button"
                className="btn-secondary"
                disabled={saving}
                onClick={handleArchive}
              >
                Archive
              </button>
            )}
          </div>
        )}
      </header>

      {error && <div className="coding-alert coding-alert-error">{error}</div>}
      {feedback && <div className="coding-alert coding-alert-success">{feedback}</div>}

      <form onSubmit={handleSave} className="coding-builder-form card">
        <div className="coding-form-grid">
          <div className="form-group">
            <label>Problem Title</label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
              className="form-input"
              placeholder="e.g. Shortest Path in Unweighted Grid"
            />
          </div>

          <div className="form-group">
            <label>Difficulty</label>
            <select
              value={difficulty}
              onChange={(e) => setDifficulty(e.target.value)}
              className="form-input"
            >
              <option value="EASY">Easy</option>
              <option value="MEDIUM">Medium</option>
              <option value="HARD">Hard</option>
            </select>
          </div>

          {!isEditing && (
            <div className="form-group">
              <label>Visibility Scope</label>
              <select
                value={scope}
                onChange={(e) => setScope(e.target.value)}
                className="form-input"
              >
                {isPlatformAdmin && (
                  <option value="GLOBAL">Global SpaceOne</option>
                )}
                <option value="INSTITUTION">Institution Only</option>
              </select>
            </div>
          )}

          {scope === 'INSTITUTION' && !isEditing && (
            <div className="form-group">
              <label>Institution</label>
              <select
                value={institutionId}
                onChange={(e) => setInstitutionId(e.target.value)}
                className="form-input"
                required
              >
                <option value="">Select Institution</option>
                {memberships.map((m) => {
                  const id = m.institution?.id || m.institutionId?._id;
                  const name = m.institution?.name || m.institutionId?.name || id;
                  return (
                    <option key={id} value={id}>
                      {name} ({m.role})
                    </option>
                  );
                })}
              </select>
            </div>
          )}

          <div className="form-group">
            <label>Output Checker</label>
            <select
              value={checker}
              onChange={(e) => setChecker(e.target.value)}
              className="form-input"
            >
              <option value="trim">Trim whitespace (Standard)</option>
              <option value="exact">Exact byte match</option>
            </select>
          </div>

          <div className="form-group">
            <label>Time Limit (1-30s)</label>
            <input
              type="number"
              min="1"
              max="30"
              value={timeLimitSeconds}
              onChange={(e) => setTimeLimitSeconds(e.target.value)}
              className="form-input"
            />
          </div>

          <div className="form-group">
            <label>Tags (comma separated)</label>
            <input
              type="text"
              value={tagsText}
              onChange={(e) => setTagsText(e.target.value)}
              className="form-input"
              placeholder="arrays, binary-search, dp"
            />
          </div>
        </div>

        <div className="form-group">
          <label>Problem Statement</label>
          <textarea
            rows={5}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="form-input"
          />
        </div>

        <div className="coding-form-grid">
          <div className="form-group">
            <label>Input Format</label>
            <textarea
              rows={3}
              value={inputFormat}
              onChange={(e) => setInputFormat(e.target.value)}
              className="form-input"
            />
          </div>
          <div className="form-group">
            <label>Output Format</label>
            <textarea
              rows={3}
              value={outputFormat}
              onChange={(e) => setOutputFormat(e.target.value)}
              className="form-input"
            />
          </div>
        </div>

        <div className="form-group">
          <label>Constraints</label>
          <textarea
            rows={2}
            value={constraints}
            onChange={(e) => setConstraints(e.target.value)}
            className="form-input"
          />
        </div>

        {/* Sample Cases (1..3) */}
        <div className="coding-builder-subsection">
          <div className="coding-sub-head">
            <h3>Public Sample Examples ({sampleCases.length}/3)</h3>
            {sampleCases.length < 3 && (
              <button
                type="button"
                className="btn-outline-sm"
                onClick={() =>
                  setSampleCases([
                    ...sampleCases,
                    { input: '', expectedOutput: '', explanation: '' }
                  ])
                }
              >
                + Add Sample
              </button>
            )}
          </div>
          {sampleCases.map((sc, idx) => (
            <div key={`sc-${idx}`} className="coding-case-editor">
              <textarea
                rows={2}
                placeholder="Sample Input"
                value={sc.input}
                onChange={(e) => {
                  const next = [...sampleCases];
                  next[idx] = { ...next[idx], input: e.target.value };
                  setSampleCases(next);
                }}
                className="form-input"
              />
              <textarea
                rows={2}
                placeholder="Expected Output"
                value={sc.expectedOutput}
                onChange={(e) => {
                  const next = [...sampleCases];
                  next[idx] = { ...next[idx], expectedOutput: e.target.value };
                  setSampleCases(next);
                }}
                className="form-input"
              />
              {sampleCases.length > 1 && (
                <button
                  type="button"
                  className="btn-logout"
                  onClick={() => setSampleCases(sampleCases.filter((_, i) => i !== idx))}
                >
                  Remove
                </button>
              )}
            </div>
          ))}
        </div>

        {/* Server-Side Judging Test Cases (2..8) */}
        <div className="coding-builder-subsection">
          <div className="coding-sub-head">
            <h3>Judging Test Suite ({testCases.length}/8 — never exposed publicly)</h3>
            {testCases.length < 8 && (
              <button
                type="button"
                className="btn-outline-sm"
                onClick={() =>
                  setTestCases([
                    ...testCases,
                    { input: '', expectedOutput: '', hidden: true, weight: 1 }
                  ])
                }
              >
                + Add Test Case
              </button>
            )}
          </div>
          {testCases.map((tc, idx) => (
            <div key={`tc-${idx}`} className="coding-case-editor">
              <textarea
                rows={2}
                placeholder={`Test #${idx + 1} Input`}
                value={tc.input}
                onChange={(e) => {
                  const next = [...testCases];
                  next[idx] = { ...next[idx], input: e.target.value };
                  setTestCases(next);
                }}
                className="form-input"
              />
              <textarea
                rows={2}
                placeholder={`Test #${idx + 1} Expected Output`}
                value={tc.expectedOutput}
                onChange={(e) => {
                  const next = [...testCases];
                  next[idx] = { ...next[idx], expectedOutput: e.target.value };
                  setTestCases(next);
                }}
                className="form-input"
              />
              <label className="coding-checkbox-row">
                <input
                  type="checkbox"
                  checked={Boolean(tc.hidden)}
                  onChange={(e) => {
                    const next = [...testCases];
                    next[idx] = { ...next[idx], hidden: e.target.checked };
                    setTestCases(next);
                  }}
                />
                Hidden
              </label>
              {testCases.length > 2 && (
                <button
                  type="button"
                  className="btn-logout"
                  onClick={() => setTestCases(testCases.filter((_, i) => i !== idx))}
                >
                  Remove
                </button>
              )}
            </div>
          ))}
        </div>

        <div className="coding-form-footer">
          <button type="submit" className="btn-primary" disabled={saving}>
            {saving ? 'Saving...' : isEditing ? 'Save Changes' : 'Create Draft Problem'}
          </button>
        </div>
      </form>
    </div>
  );
};

export default ProblemBuilderPage;
