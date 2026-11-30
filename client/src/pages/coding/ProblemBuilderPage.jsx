import { useState, useEffect, useMemo } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { adminAPI, codingAPI, userAPI } from '../../services/api';
import { useRole } from '../../hooks/useRole';
import { INSTITUTION_ROLES, normalizeInstitutionRole } from '../../constants/rbac';
import ConfirmDialog from '../../components/ui/ConfirmDialog';
import StatusBadge from '../../components/ui/StatusBadge';

const ProblemBuilderPage = () => {
  const { problemId } = useParams();
  const isEditing = Boolean(problemId);
  const { isPlatformAdmin } = useRole();
  const navigate = useNavigate();

  const [memberships, setMemberships] = useState([]);
  const [adminInstitutions, setAdminInstitutions] = useState([]);
  const [loading, setLoading] = useState(isEditing);

  const [title, setTitle] = useState('');
  const [slug, setSlug] = useState('');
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
  const [builderTab, setBuilderTab] = useState('statement');
  const [confirmArchiveOpen, setConfirmArchiveOpen] = useState(false);
  const [feedback, setFeedback] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    let mounted = true;
    const init = async () => {
      try {
        if (isPlatformAdmin) {
          adminAPI
            .listInstitutions({ limit: 100 })
            .then((instRes) => {
              if (mounted && instRes.success) {
                setAdminInstitutions(instRes.data?.institutions || []);
              }
            })
            .catch(() => {});
        }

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
          setLoading(true);
          const probRes = await codingAPI.getProblemManage(problemId);
          if (mounted && probRes.success && probRes.data?.problem) {
            const p = probRes.data.problem;
            setTitle(p.title || '');
            setSlug(p.slug || '');
            setScope(p.scope || 'GLOBAL');
            setInstitutionId(p.institutionId?.id || p.institutionId?._id || p.institutionId || '');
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
      } finally {
        if (mounted) setLoading(false);
      }
    };
    init();
    return () => {
      mounted = false;
    };
  }, [problemId, isEditing, isPlatformAdmin]);

  // Mirror backend permission rule: Teachers can edit own DRAFTs, only Platform Admin or Institution Admin can publish/archive
  const canPublishOrArchive = useMemo(() => {
    if (isPlatformAdmin) return true;
    return memberships.some((m) => {
      const mid = m.institution?.id || m.institutionId?._id || m.institutionId;
      return (
        normalizeInstitutionRole(m.role) === INSTITUTION_ROLES.INSTITUTION_ADMIN &&
        (!institutionId || String(mid) === String(institutionId))
      );
    });
  }, [isPlatformAdmin, memberships, institutionId]);

  const isTeacherReadOnlyPublished = !canPublishOrArchive && isEditing && status !== 'DRAFT';

  const buildPayload = () => ({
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
  });

  const handleSave = async (e) => {
    e.preventDefault();
    try {
      setSaving(true);
      setError(null);
      setFeedback(null);

      const payload = buildPayload();

      if (isEditing) {
        const res = await codingAPI.updateProblem(problemId, payload);
        setStatus(res.data?.problem?.status || status);
        setSlug(res.data?.problem?.slug || slug);
        setFeedback('Problem changes saved.');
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
      setFeedback(null);
      // Save latest form edits before validating & publishing
      await codingAPI.updateProblem(problemId, buildPayload());
      const res = await codingAPI.publishProblem(problemId);
      setStatus(res.data?.problem?.status || 'PUBLISHED');
      setSlug(res.data?.problem?.slug || slug);
      setFeedback('Problem published and live in the Coding Arena.');
    } catch (err) {
      setError(err.message || 'Publish validation failed');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmArchive = async () => {
    if (!problemId) return;
    try {
      setSaving(true);
      setError(null);
      const res = await codingAPI.archiveProblem(problemId);
      setStatus(res.data?.problem?.status || 'ARCHIVED');
      setConfirmArchiveOpen(false);
      setFeedback('Problem archived.');
    } catch (err) {
      setError(err.message || 'Archive failed');
    } finally {
      setSaving(false);
    }
  };

  const institutionOptions = useMemo(() => {
    if (isPlatformAdmin && adminInstitutions.length > 0) {
      return adminInstitutions.map((inst) => ({ id: inst._id, label: inst.name }));
    }
    return memberships.map((m) => ({
      id: m.institution?.id || m.institutionId?._id,
      label: m.institution?.name || m.institutionId?.name || 'Institution'
    }));
  }, [isPlatformAdmin, adminInstitutions, memberships]);

  if (loading) {
    return (
      <div className="coding-page-shell">
        <div className="coding-empty-card">Loading problem editor...</div>
      </div>
    );
  }

  return (
    <div className="coding-page-shell">
      <header className="coding-page-header">
        <div>
          <Link to="/coding" className="coding-back-link">← Back to Coding Arena</Link>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', flexWrap: 'wrap' }}>
            <h1 className="page-title" style={{ margin: 0 }}>
              {isEditing ? 'Manage Coding Problem' : 'Create Coding Problem'}
            </h1>
            <StatusBadge
              tone={status === 'PUBLISHED' ? 'success' : status === 'ARCHIVED' ? 'neutral' : 'warning'}
              icon={false}
            >
              {status === 'PUBLISHED' ? 'Published' : status === 'ARCHIVED' ? 'Archived' : 'Draft'}
            </StatusBadge>
          </div>
          <p className="page-subtitle">
            Single-batch judging supports 2 to 8 test cases.
            {!canPublishOrArchive && isEditing && status === 'DRAFT'
              ? ' Saved as draft — an Institution Admin can publish this problem.'
              : ''}
          </p>
        </div>

        {isEditing && (
          <div className="coding-header-actions">
            {status === 'PUBLISHED' && slug && (
              <Link to={`/coding/problems/${slug}`} className="btn btn-secondary">
                View Problem
              </Link>
            )}
            {canPublishOrArchive && status === 'DRAFT' && (
              <button
                type="button"
                className="btn btn-primary"
                disabled={saving}
                onClick={handlePublish}
              >
                Save &amp; Publish
              </button>
            )}
            {canPublishOrArchive && status !== 'ARCHIVED' && (
              <button
                type="button"
                className="btn btn-secondary"
                disabled={saving}
                onClick={() => setConfirmArchiveOpen(true)}
              >
                Archive
              </button>
            )}
          </div>
        )}
      </header>

      {error && <div className="banner banner-error" role="alert" style={{ marginBottom: '1rem' }}>{error}</div>}
      {feedback && <div className="banner banner-success" role="status" style={{ marginBottom: '1rem' }}>{feedback}</div>}
      {isTeacherReadOnlyPublished && (
        <div className="alert alert-warning" style={{ marginBottom: '1rem' }}>
          This problem is {status.toLowerCase()}. Teachers can only edit problems while they are in Draft status.
        </div>
      )}

      <form onSubmit={handleSave} className="coding-builder-form card">
        <div className="so-tabs-strip" role="tablist" style={{ marginBottom: '1.25rem' }}>
          {[
            { id: 'statement', label: '1. Statement & Scope' },
            { id: 'limits', label: '2. Limits & Formatting' },
            { id: 'tests', label: '3. Samples & Judging Tests' }
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={builderTab === tab.id}
              className={`so-tab-btn ${builderTab === tab.id ? 'active' : ''}`}
              onClick={() => setBuilderTab(tab.id)}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div style={{ display: builderTab === 'statement' ? 'block' : 'none' }}>
        <div className="coding-form-grid">
          <div className="form-group">
            <label htmlFor="pb-title">Problem Title *</label>
            <input
              id="pb-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
              disabled={isTeacherReadOnlyPublished}
              className="form-input"
              placeholder="e.g. Shortest Path in Unweighted Grid"
            />
          </div>

          <div className="form-group">
            <label htmlFor="pb-diff">Difficulty</label>
            <select
              id="pb-diff"
              value={difficulty}
              onChange={(e) => setDifficulty(e.target.value)}
              disabled={isTeacherReadOnlyPublished}
              className="form-input"
            >
              <option value="EASY">Easy</option>
              <option value="MEDIUM">Medium</option>
              <option value="HARD">Hard</option>
            </select>
          </div>

          {!isEditing && (
            <div className="form-group">
              <label htmlFor="pb-scope">Visibility Scope</label>
              <select
                id="pb-scope"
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
              <label htmlFor="pb-inst">Institution *</label>
              <select
                id="pb-inst"
                value={institutionId}
                onChange={(e) => setInstitutionId(e.target.value)}
                className="form-input"
                required
              >
                <option value="">Select Institution</option>
                {institutionOptions.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="form-group">
            <label htmlFor="pb-checker">Output Checker</label>
            <select
              id="pb-checker"
              value={checker}
              onChange={(e) => setChecker(e.target.value)}
              disabled={isTeacherReadOnlyPublished}
              className="form-input"
            >
              <option value="trim">Trim whitespace (Standard)</option>
              <option value="exact">Exact byte match</option>
            </select>
          </div>

          <div className="form-group">
            <label htmlFor="pb-tl">Time Limit (1-30s)</label>
            <input
              id="pb-tl"
              type="number"
              min="1"
              max="30"
              value={timeLimitSeconds}
              onChange={(e) => setTimeLimitSeconds(e.target.value)}
              disabled={isTeacherReadOnlyPublished}
              className="form-input"
            />
          </div>

          <div className="form-group">
            <label htmlFor="pb-mem">Memory Limit (64-1024 MB)</label>
            <input
              id="pb-mem"
              type="number"
              min="64"
              max="1024"
              value={memoryLimitMb}
              onChange={(e) => setMemoryLimitMb(e.target.value)}
              disabled={isTeacherReadOnlyPublished}
              className="form-input"
            />
          </div>

          <div className="form-group">
            <label htmlFor="pb-tags">Tags (comma separated)</label>
            <input
              id="pb-tags"
              type="text"
              value={tagsText}
              onChange={(e) => setTagsText(e.target.value)}
              disabled={isTeacherReadOnlyPublished}
              className="form-input"
              placeholder="arrays, binary-search, dp"
            />
          </div>
        </div>

        <div className="form-group">
          <label htmlFor="pb-desc">Problem Statement</label>
          <textarea
            id="pb-desc"
            rows={5}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            disabled={isTeacherReadOnlyPublished}
            className="form-input"
          />
        </div>
        </div>

        <div style={{ display: builderTab === 'limits' ? 'block' : 'none' }}>
        <div className="coding-form-grid">
          <div className="form-group">
            <label htmlFor="pb-in">Input Format</label>
            <textarea
              id="pb-in"
              rows={3}
              value={inputFormat}
              onChange={(e) => setInputFormat(e.target.value)}
              disabled={isTeacherReadOnlyPublished}
              className="form-input"
            />
          </div>
          <div className="form-group">
            <label htmlFor="pb-out">Output Format</label>
            <textarea
              id="pb-out"
              rows={3}
              value={outputFormat}
              onChange={(e) => setOutputFormat(e.target.value)}
              disabled={isTeacherReadOnlyPublished}
              className="form-input"
            />
          </div>
        </div>

        <div className="form-group">
          <label htmlFor="pb-const">Constraints</label>
          <textarea
            id="pb-const"
            rows={2}
            value={constraints}
            onChange={(e) => setConstraints(e.target.value)}
            disabled={isTeacherReadOnlyPublished}
            className="form-input"
          />
        </div>
        </div>

        <div style={{ display: builderTab === 'tests' ? 'block' : 'none' }}>
        {/* Sample Cases (1..3) */}
        <div className="coding-builder-subsection">
          <div className="coding-sub-head">
            <h3>Public Sample Examples ({sampleCases.length}/3)</h3>
            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
              {!isTeacherReadOnlyPublished && sampleCases.length > 0 && (
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() => {
                    const mapped = sampleCases
                      .filter((s) => s.input || s.expectedOutput)
                      .map((s) => ({
                        input: s.input || '',
                        expectedOutput: s.expectedOutput || '',
                        hidden: false,
                        weight: 1
                      }));
                    if (mapped.length > 0) {
                      const combined = [...mapped, ...testCases.filter((t) => t.hidden || t.input || t.expectedOutput)].slice(0, 8);
                      while (combined.length < 2) {
                        combined.push({ input: '', expectedOutput: '', hidden: true, weight: 1 });
                      }
                      setTestCases(combined);
                    }
                  }}
                >
                  Copy Samples to Tests
                </button>
              )}
              {!isTeacherReadOnlyPublished && sampleCases.length < 3 && (
                <button
                  type="button"
                  className="btn btn-secondary"
                  style={{ padding: '0.35rem 0.75rem', fontSize: '0.8rem' }}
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
          </div>
          {sampleCases.map((sc, idx) => (
            <div key={`sc-${idx}`} className="coding-case-editor">
              <textarea
                rows={2}
                placeholder={`Sample #${idx + 1} Input`}
                aria-label={`Sample ${idx + 1} input`}
                value={sc.input}
                disabled={isTeacherReadOnlyPublished}
                onChange={(e) => {
                  const next = [...sampleCases];
                  next[idx] = { ...next[idx], input: e.target.value };
                  setSampleCases(next);
                }}
                className="form-input"
              />
              <textarea
                rows={2}
                placeholder={`Sample #${idx + 1} Expected Output`}
                aria-label={`Sample ${idx + 1} expected output`}
                value={sc.expectedOutput}
                disabled={isTeacherReadOnlyPublished}
                onChange={(e) => {
                  const next = [...sampleCases];
                  next[idx] = { ...next[idx], expectedOutput: e.target.value };
                  setSampleCases(next);
                }}
                className="form-input"
              />
              <input
                type="text"
                placeholder={`Sample #${idx + 1} Explanation (optional)`}
                aria-label={`Sample ${idx + 1} explanation`}
                value={sc.explanation || ''}
                disabled={isTeacherReadOnlyPublished}
                onChange={(e) => {
                  const next = [...sampleCases];
                  next[idx] = { ...next[idx], explanation: e.target.value };
                  setSampleCases(next);
                }}
                className="form-input"
              />
              {!isTeacherReadOnlyPublished && sampleCases.length > 1 && (
                <button
                  type="button"
                  className="btn-text-danger"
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
            <h3>Judging Test Suite ({testCases.length}/8 — hidden tests are never exposed publicly)</h3>
            {!isTeacherReadOnlyPublished && testCases.length < 8 && (
              <button
                type="button"
                className="btn btn-secondary"
                style={{ padding: '0.35rem 0.75rem', fontSize: '0.8rem' }}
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
                aria-label={`Test ${idx + 1} input`}
                value={tc.input}
                disabled={isTeacherReadOnlyPublished}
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
                aria-label={`Test ${idx + 1} expected output`}
                value={tc.expectedOutput}
                disabled={isTeacherReadOnlyPublished}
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
                  disabled={isTeacherReadOnlyPublished}
                  onChange={(e) => {
                    const next = [...testCases];
                    next[idx] = { ...next[idx], hidden: e.target.checked };
                    setTestCases(next);
                  }}
                />
                Hidden
              </label>
              {!isTeacherReadOnlyPublished && testCases.length > 2 && (
                <button
                  type="button"
                  className="btn-text-danger"
                  onClick={() => setTestCases(testCases.filter((_, i) => i !== idx))}
                >
                  Remove
                </button>
              )}
            </div>
          ))}
        </div>

        {!isTeacherReadOnlyPublished && (
          <div className="coding-form-footer">
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'Saving...' : isEditing ? 'Save Changes' : 'Create Draft Problem'}
            </button>
          </div>
        )}
        </div>
      </form>

      <ConfirmDialog
        open={confirmArchiveOpen}
        title="Archive Coding Problem"
        message={`Archive "${title || 'this problem'}"? It will no longer appear in active Coding Arena listings, while historical submissions remain preserved.`}
        confirmLabel="Archive Problem"
        danger
        loading={saving}
        onConfirm={handleConfirmArchive}
        onCancel={() => setConfirmArchiveOpen(false)}
      />
    </div>
  );
};

export default ProblemBuilderPage;
