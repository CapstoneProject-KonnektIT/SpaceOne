import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { codingAPI, userAPI } from '../../services/api';
import { useAuth } from '../../context/AuthContext';

const DIFFICULTY_BADGE = {
  EASY: 'coding-diff-easy',
  MEDIUM: 'coding-diff-medium',
  HARD: 'coding-diff-hard'
};

const ProblemsPage = () => {
  const { user } = useAuth();
  const [problems, setProblems] = useState([]);
  const [progress, setProgress] = useState(null);
  const [canAuthor, setCanAuthor] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [difficulty, setDifficulty] = useState('');
  const [scope, setScope] = useState('');
  const [statusFilter, setStatusFilter] = useState('PUBLISHED');
  const [search, setSearch] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');

  useEffect(() => {
    let mounted = true;
    const loadProblems = async () => {
      try {
        const params = {};
        if (difficulty) params.difficulty = difficulty;
        if (scope) params.scope = scope;
        if (statusFilter && statusFilter !== 'PUBLISHED') params.status = statusFilter;
        if (appliedSearch) params.q = appliedSearch;

        const res = await codingAPI.listProblems(params);
        if (mounted && res.success && res.data) {
          setProblems(Array.isArray(res.data.problems) ? res.data.problems : []);
          setError(null);
        }
      } catch (err) {
        if (mounted) {
          setError(err.message || 'Failed to load coding problems');
        }
      } finally {
        if (mounted) {
          setLoading(false);
        }
      }
    };

    loadProblems();
    return () => {
      mounted = false;
    };
  }, [difficulty, scope, statusFilter, appliedSearch]);

  useEffect(() => {
    let mounted = true;
    if (!user) {
      return undefined;
    }

    const loadUserContext = async () => {
      const [progRes, memRes] = await Promise.allSettled([
        codingAPI.getMyProgress(),
        userAPI.getMyMemberships()
      ]);

      if (!mounted) return;

      if (progRes.status === 'fulfilled' && progRes.value?.success) {
        setProgress(progRes.value.data);
      }

      if (user.platformRole === 'PLATFORM_ADMIN') {
        setCanAuthor(true);
      } else if (memRes.status === 'fulfilled' && memRes.value?.success) {
        const list = Array.isArray(memRes.value.data)
          ? memRes.value.data
          : memRes.value.data?.memberships || [];
        const hasAuthorRole = list.some(
          (m) => m.status === 'ACTIVE' && ['TEACHER', 'INSTITUTION_ADMIN'].includes(m.role)
        );
        setCanAuthor(hasAuthorRole);
      }
    };

    loadUserContext();
    return () => {
      mounted = false;
    };
  }, [user]);

  const effectiveCanAuthor = Boolean(user && (user.platformRole === 'PLATFORM_ADMIN' || canAuthor));
  const effectiveProgress = user ? progress : null;

  const handleSearch = (e) => {
    e.preventDefault();
    setLoading(true);
    setAppliedSearch(search);
  };

  return (
    <div className="coding-page-shell">
      <header className="coding-page-header">
        <div>
          <span className="card-mod-badge badge-m3">Module 03 • Online Judge</span>
          <h1 className="page-title">Coding Gym & Problem Set</h1>
          <p className="page-subtitle">
            Solve algorithmic challenges with real-time execution and multi-test evaluation.
          </p>
        </div>

        <div className="coding-header-actions">
          {user && (
            <Link to="/coding/progress" className="btn-secondary">
              My Submissions & Stats
            </Link>
          )}
          {effectiveCanAuthor && (
            <Link to="/coding/problems/new" className="btn-primary">
              + Author Problem
            </Link>
          )}
        </div>
      </header>

      {effectiveProgress && (
        <section className="coding-summary-strip">
          <div className="coding-stat-box">
            <span className="coding-stat-num">{effectiveProgress.totalSolved}</span>
            <span className="coding-stat-lbl">Problems Solved</span>
          </div>
          <div className="coding-stat-box">
            <span className="coding-stat-num coding-txt-easy">
              {effectiveProgress.solvedByDifficulty?.EASY || 0}
            </span>
            <span className="coding-stat-lbl">Easy</span>
          </div>
          <div className="coding-stat-box">
            <span className="coding-stat-num coding-txt-medium">
              {effectiveProgress.solvedByDifficulty?.MEDIUM || 0}
            </span>
            <span className="coding-stat-lbl">Medium</span>
          </div>
          <div className="coding-stat-box">
            <span className="coding-stat-num coding-txt-hard">
              {effectiveProgress.solvedByDifficulty?.HARD || 0}
            </span>
            <span className="coding-stat-lbl">Hard</span>
          </div>
          <div className="coding-stat-box">
            <span className="coding-stat-num">{effectiveProgress.acceptanceRate}%</span>
            <span className="coding-stat-lbl">Acceptance Rate</span>
          </div>
        </section>
      )}

      <div className="coding-filter-bar">
        <form onSubmit={handleSearch} className="coding-search-form">
          <input
            type="text"
            placeholder="Search by title, description, or tag..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="input-search"
          />
          <button type="submit" className="btn-search">
            Search
          </button>
        </form>

        <div className="filter-selects">
          <select
            value={difficulty}
            onChange={(e) => setDifficulty(e.target.value)}
            className="filter-select"
          >
            <option value="">All Difficulties</option>
            <option value="EASY">Easy</option>
            <option value="MEDIUM">Medium</option>
            <option value="HARD">Hard</option>
          </select>

          <select
            value={scope}
            onChange={(e) => setScope(e.target.value)}
            className="filter-select"
          >
            <option value="">All Scopes</option>
            <option value="GLOBAL">Global Arena</option>
            {user && <option value="INSTITUTION">My Institution</option>}
          </select>

          {effectiveCanAuthor && (
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="filter-select"
            >
              <option value="PUBLISHED">Published</option>
              <option value="DRAFT">Drafts</option>
              <option value="ARCHIVED">Archived</option>
            </select>
          )}
        </div>
      </div>

      {error && <div className="coding-alert coding-alert-error">{error}</div>}

      {loading ? (
        <div className="coding-empty-card">Loading problem set...</div>
      ) : problems.length === 0 ? (
        <div className="coding-empty-card">
          <h3>No coding problems found</h3>
          <p>Adjust your search filters or seed development problems.</p>
        </div>
      ) : (
        <div className="coding-table-card">
          <table className="coding-problems-table">
            <thead>
              <tr>
                <th>Status</th>
                <th>Problem Title</th>
                <th>Difficulty</th>
                <th>Scope</th>
                <th>Acceptance</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {problems.map((prob) => (
                <tr key={prob.id}>
                  <td>
                    {prob.solvedByMe ? (
                      <span className="coding-solved-pill" title="Solved">
                        ✓ Solved
                      </span>
                    ) : (
                      <span className="coding-unsolved-pill">{prob.status}</span>
                    )}
                  </td>
                  <td>
                    <Link to={`/coding/problems/${prob.slug}`} className="coding-problem-link">
                      {prob.title}
                    </Link>
                    {Array.isArray(prob.tags) && prob.tags.length > 0 && (
                      <div className="coding-tags-row">
                        {prob.tags.slice(0, 4).map((t) => (
                          <span key={t} className="coding-tag-chip">
                            {t}
                          </span>
                        ))}
                      </div>
                    )}
                  </td>
                  <td>
                    <span className={`coding-diff-badge ${DIFFICULTY_BADGE[prob.difficulty] || ''}`}>
                      {prob.difficulty}
                    </span>
                  </td>
                  <td>
                    <span className="coding-scope-label">
                      {prob.scope === 'INSTITUTION'
                        ? prob.institutionId?.name || 'Institution'
                        : 'Global'}
                    </span>
                  </td>
                  <td>{prob.stats?.acceptanceRate ?? 0}%</td>
                  <td className="coding-row-actions">
                    {prob.status === 'PUBLISHED' && (
                      <Link to={`/coding/problems/${prob.slug}`} className="btn-primary btn-sm">
                        Solve →
                      </Link>
                    )}
                    {effectiveCanAuthor && (
                      <Link
                        to={`/coding/problems/${prob.id}/edit`}
                        className="btn-outline-sm"
                      >
                        Manage
                      </Link>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

export default ProblemsPage;
