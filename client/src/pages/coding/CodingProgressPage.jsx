import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { codingAPI } from '../../services/api';
import PaginationBar from '../../components/ui/PaginationBar';
import StatusBadge from '../../components/ui/StatusBadge';

const VERDICT_TONE = {
  ACCEPTED: 'success',
  WRONG_ANSWER: 'error',
  COMPILE_ERROR: 'error',
  COMPILATION_ERROR: 'error',
  RUNTIME_ERROR: 'error',
  TIME_LIMIT_EXCEEDED: 'warning',
  MEMORY_LIMIT_EXCEEDED: 'warning',
  SYSTEM_ERROR: 'error',
  PENDING: 'neutral'
};

const formatVerdictLabel = (verdict) => {
  if (!verdict) return 'Unknown';
  return String(verdict)
    .toLowerCase()
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
};

const CodingProgressPage = () => {
  const [progress, setProgress] = useState(null);
  const [submissions, setSubmissions] = useState([]);
  const [meta, setMeta] = useState({ page: 1, pages: 1, total: 0 });
  const [verdictFilter, setVerdictFilter] = useState('');
  const [languageFilter, setLanguageFilter] = useState('');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [listLoading, setListLoading] = useState(false);
  const [error, setError] = useState(null);

  // Submission detail inspection modal
  const [selectedSubmission, setSelectedSubmission] = useState(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  // Fetch progress summary once
  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const res = await codingAPI.getMyProgress();
        if (mounted && res.success) {
          setProgress(res.data || null);
        }
      } catch (err) {
        if (mounted) {
          setError(err.message || 'Failed to load coding progress');
        }
      } finally {
        if (mounted) setLoading(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  // Fetch filtered & paginated submissions
  useEffect(() => {
    let mounted = true;
    (async () => {
      setListLoading(true);
      try {
        const params = { page, limit: 15 };
        if (verdictFilter) params.verdict = verdictFilter;
        if (languageFilter) params.language = languageFilter;

        const res = await codingAPI.listMySubmissions(params);
        if (mounted && res.success && res.data) {
          setSubmissions(res.data.submissions || []);
          setMeta(res.data.meta || { page, pages: 1, total: (res.data.submissions || []).length });
        }
      } catch (err) {
        if (mounted) {
          setError(err.message || 'Failed to load submissions');
        }
      } finally {
        if (mounted) setListLoading(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, [page, verdictFilter, languageFilter]);

  const handleInspectSubmission = async (subId) => {
    setLoadingDetail(true);
    setError(null);
    try {
      const res = await codingAPI.getSubmission(subId);
      if (res.success && res.data?.submission) {
        setSelectedSubmission(res.data.submission);
      }
    } catch (err) {
      setError(err.message || 'Failed to load submission details');
    } finally {
      setLoadingDetail(false);
    }
  };

  if (loading) {
    return (
      <div className="coding-page-shell">
        <div className="coding-empty-card">Loading coding progress...</div>
      </div>
    );
  }

  const languageBreakdown = progress?.languageBreakdown;
  const languageEntries = Array.isArray(languageBreakdown)
    ? languageBreakdown.map((item) => [item.language || 'unknown', item.submissions ?? item.count ?? 0])
    : languageBreakdown && typeof languageBreakdown === 'object'
    ? Object.entries(languageBreakdown)
    : [];

  return (
    <div className="coding-page-shell">
      <header className="coding-page-header">
        <div>
          <Link to="/coding" className="coding-back-link">← Back to Coding Arena</Link>
          <h1 className="page-title">Coding Progress &amp; Submissions</h1>
          <p className="page-subtitle">
            Track your solved problems, acceptance rate, and submission history.
          </p>
        </div>
      </header>

      {error && <div className="banner banner-error" role="alert" style={{ marginBottom: '1rem' }}>{error}</div>}

      {progress && (
        <section className="dash-stat-cards-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))' }}>
          <div className="dash-stat-card">
            <div className="dash-stat-info">
              <span className="dash-stat-label">Unique Solved</span>
              <span className="dash-stat-number">{progress.totalSolved || 0}</span>
              <span style={{ fontSize: '0.76rem', color: 'var(--color-text-muted)', marginTop: '0.2rem' }}>
                Easy {progress.solvedByDifficulty?.EASY || 0} · Med {progress.solvedByDifficulty?.MEDIUM || 0} · Hard {progress.solvedByDifficulty?.HARD || 0}
              </span>
            </div>
          </div>

          <div className="dash-stat-card">
            <div className="dash-stat-info">
              <span className="dash-stat-label">Acceptance Rate</span>
              <span className="dash-stat-number">
                {progress.acceptanceRate !== undefined && progress.acceptanceRate !== null
                  ? `${progress.acceptanceRate}%`
                  : '—'}
              </span>
              <span style={{ fontSize: '0.76rem', color: 'var(--color-text-muted)', marginTop: '0.2rem' }}>
                {progress.acceptedSubmissions || 0} accepted
              </span>
            </div>
          </div>

          <div className="dash-stat-card">
            <div className="dash-stat-info">
              <span className="dash-stat-label">Total Submissions</span>
              <span className="dash-stat-number">{progress.totalSubmissions || 0}</span>
              <span style={{ fontSize: '0.76rem', color: 'var(--color-text-muted)', marginTop: '0.2rem' }}>
                Across all judge languages
              </span>
            </div>
          </div>

          {languageEntries.length > 0 && (
            <div className="dash-stat-card">
              <div className="dash-stat-info">
                <span className="dash-stat-label">Languages Used</span>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem', marginTop: '0.35rem' }}>
                  {languageEntries.slice(0, 4).map(([lang, count]) => (
                    <StatusBadge key={lang} tone="neutral" icon={false}>
                      {lang} ({count})
                    </StatusBadge>
                  ))}
                </div>
              </div>
            </div>
          )}
        </section>
      )}

      <section className="card" style={{ padding: '1.25rem 1.4rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap', marginBottom: '1rem' }}>
          <h2 style={{ margin: 0, fontSize: '1rem', fontWeight: 600 }}>Submission History</h2>
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <select
              aria-label="Filter by verdict"
              className="prob-select-input"
              value={verdictFilter}
              onChange={(e) => {
                setVerdictFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All Verdicts</option>
              <option value="ACCEPTED">Accepted</option>
              <option value="WRONG_ANSWER">Wrong Answer</option>
              <option value="TIME_LIMIT_EXCEEDED">Time Limit Exceeded</option>
              <option value="COMPILE_ERROR">Compile Error</option>
              <option value="RUNTIME_ERROR">Runtime Error</option>
            </select>

            <select
              aria-label="Filter by language"
              className="prob-select-input"
              value={languageFilter}
              onChange={(e) => {
                setLanguageFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All Languages</option>
              <option value="python">Python</option>
              <option value="javascript">JavaScript</option>
              <option value="cpp">C++</option>
              <option value="c">C</option>
              <option value="java">Java</option>
              <option value="go">Go</option>
              <option value="rust">Rust</option>
            </select>
          </div>
        </div>

        {listLoading ? (
          <p style={{ margin: 0, fontSize: '0.86rem', color: 'var(--color-text-muted)' }}>
            Loading submissions...
          </p>
        ) : submissions.length === 0 ? (
          <p style={{ margin: 0, fontSize: '0.86rem', color: 'var(--color-text-muted)' }}>
            No submissions found for the selected filters.
          </p>
        ) : (
          <>
            <div style={{ overflowX: 'auto' }}>
              <table className="prob-modern-table">
                <thead>
                  <tr>
                    <th>Problem</th>
                    <th>Verdict</th>
                    <th>Language</th>
                    <th>Tests</th>
                    <th>Runtime</th>
                    <th>Submitted</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {submissions.map((sub) => (
                    <tr key={sub.id}>
                      <td>
                        {sub.problem?.slug ? (
                          <Link to={`/coding/problems/${sub.problem.slug}`} className="prob-title-link">
                            {sub.problem.title}
                          </Link>
                        ) : (
                          <span>Problem</span>
                        )}
                      </td>
                      <td>
                        <StatusBadge tone={VERDICT_TONE[sub.verdict] || 'neutral'} icon={false}>
                          {formatVerdictLabel(sub.verdict)}
                        </StatusBadge>
                      </td>
                      <td style={{ textTransform: 'capitalize' }}>{sub.language}</td>
                      <td>
                        {sub.passedCount}/{sub.totalCount}
                      </td>
                      <td>{sub.executionTimeMs != null ? `${sub.executionTimeMs} ms` : '—'}</td>
                      <td style={{ fontSize: '0.82rem', color: 'var(--color-text-secondary)' }}>
                        {new Date(sub.createdAt).toLocaleDateString()}
                      </td>
                      <td>
                        <button
                          type="button"
                          className="btn-text-action"
                          style={{ fontSize: '0.8rem' }}
                          disabled={loadingDetail}
                          onClick={() => handleInspectSubmission(sub.id)}
                        >
                          View Code
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <PaginationBar
              page={meta.page}
              pages={meta.pages}
              total={meta.total}
              onPageChange={setPage}
            />
          </>
        )}
      </section>

      {/* Submission Code Inspection Modal */}
      {selectedSubmission && (
        <div
          className="so-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Submission Details"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSelectedSubmission(null);
          }}
        >
          <div className="so-modal-card" style={{ maxWidth: '700px', maxHeight: '90vh', overflowY: 'auto' }}>
            <div className="so-modal-header">
              <div>
                <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 600 }}>
                  {selectedSubmission.problem?.title || 'Submission Details'}
                </h3>
                <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap', marginTop: '0.35rem' }}>
                  <StatusBadge tone={VERDICT_TONE[selectedSubmission.verdict] || 'neutral'} icon={false}>
                    {formatVerdictLabel(selectedSubmission.verdict)}
                  </StatusBadge>
                  <span style={{ fontSize: '0.8rem', color: 'var(--color-text-secondary)' }}>
                    {selectedSubmission.language} · {selectedSubmission.passedCount}/{selectedSubmission.totalCount} passed
                    {selectedSubmission.executionTimeMs != null ? ` · ${selectedSubmission.executionTimeMs} ms` : ''}
                  </span>
                </div>
              </div>
              <button
                type="button"
                className="so-modal-close"
                onClick={() => setSelectedSubmission(null)}
                aria-label="Close modal"
              >
                ✕
              </button>
            </div>

            {selectedSubmission.compileError && (
              <div className="banner banner-error" style={{ marginBottom: '0.85rem', whiteSpace: 'pre-wrap', fontFamily: 'var(--font-mono)', fontSize: '0.8rem' }}>
                {selectedSubmission.compileError}
              </div>
            )}

            <pre
              style={{
                margin: 0,
                padding: '1rem',
                borderRadius: 'var(--radius-md)',
                border: '1px solid var(--color-border)',
                background: 'var(--color-bg)',
                color: 'var(--color-text-primary)',
                fontFamily: 'var(--font-mono)',
                fontSize: '0.82rem',
                lineHeight: 1.55,
                overflowX: 'auto',
                maxHeight: '420px'
              }}
            >
              {selectedSubmission.code || '// No code recorded'}
            </pre>

            <div className="so-modal-footer">
              {selectedSubmission.problem?.slug && (
                <Link
                  to={`/coding/problems/${selectedSubmission.problem.slug}`}
                  className="btn btn-primary"
                >
                  Open Problem
                </Link>
              )}
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setSelectedSubmission(null)}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default CodingProgressPage;
