import { useState, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { codingAPI, userAPI } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useRole } from '../../hooks/useRole';
import { INSTITUTION_ROLES, normalizeInstitutionRole } from '../../constants/rbac';

const ProblemsPage = () => {
  const { user } = useAuth();
  const { isPlatformAdmin, isInstructorOrAdmin } = useRole();

  const [problems, setProblems] = useState([]);
  const [canAuthor, setCanAuthor] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Filter & Search States
  const [activeTab, setActiveTab] = useState('ALL'); // 'ALL' | 'SOLVED' | 'UNSOLVED'
  const [difficulty, setDifficulty] = useState('');
  const [selectedTopic, setSelectedTopic] = useState('');
  const [search, setSearch] = useState('');

  // Fetch problems from API
  useEffect(() => {
    let mounted = true;
    const loadProblems = async () => {
      try {
        setLoading(true);
        const params = { limit: 100 };
        if (difficulty) params.difficulty = difficulty;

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
  }, [difficulty]);

  // Check author permissions
  useEffect(() => {
    let mounted = true;
    if (!user) return undefined;

    const checkAuthorRole = async () => {
      if (isPlatformAdmin || isInstructorOrAdmin()) {
        setCanAuthor(true);
        return;
      }
      try {
        const memRes = await userAPI.getMyMemberships();
        if (mounted && memRes.success) {
          const list = Array.isArray(memRes.data)
            ? memRes.data
            : memRes.data?.memberships || [];
          const hasRole = list.some(
            (m) =>
              m.status === 'ACTIVE' &&
              [INSTITUTION_ROLES.INSTITUTION_TEACHER, INSTITUTION_ROLES.INSTITUTION_ADMIN].includes(
                normalizeInstitutionRole(m.role)
              )
          );
          setCanAuthor(hasRole);
        }
      } catch {
        // Fallback gracefully
      }
    };

    checkAuthorRole();
    return () => {
      mounted = false;
    };
  }, [isInstructorOrAdmin, isPlatformAdmin, user]);

  // Extract all unique real tags across problems
  const allTopics = useMemo(() => {
    const set = new Set();
    problems.forEach((p) => {
      if (Array.isArray(p.tags)) {
        p.tags.forEach((t) => set.add(t));
      }
    });
    return Array.from(set).sort();
  }, [problems]);

  // Filter problems locally by activeTab, search, and topic
  const filteredProblems = useMemo(() => {
    return problems.filter((p) => {
      // 1. Tab filter
      if (activeTab === 'SOLVED' && !p.solvedByMe) return false;
      if (activeTab === 'UNSOLVED' && p.solvedByMe) return false;

      // 2. Topic filter
      if (selectedTopic && (!Array.isArray(p.tags) || !p.tags.includes(selectedTopic))) {
        return false;
      }

      // 3. Search filter
      if (search.trim()) {
        const q = search.toLowerCase();
        const matchesTitle = p.title?.toLowerCase().includes(q);
        const matchesDesc = p.description?.toLowerCase().includes(q);
        const matchesTag = p.tags?.some((t) => t.toLowerCase().includes(q));
        if (!matchesTitle && !matchesDesc && !matchesTag) return false;
      }

      return true;
    });
  }, [problems, activeTab, selectedTopic, search]);

  return (
    <div className="prob-cat-container">
      {/* 1. Header Section */}
      <header className="prob-cat-header">
        <div className="prob-cat-title-group">
          <div className="prob-cat-icon-badge">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="16 18 22 12 16 6" />
              <polyline points="8 6 2 12 8 18" />
              <line x1="14" y1="4" x2="10" y2="20" />
            </svg>
          </div>
          <div>
            <h1 className="prob-cat-title">Coding Practice</h1>
            <p className="prob-cat-subtitle">
              Solve problems, improve your skills and track your progress.
            </p>
          </div>
        </div>

        <div className="prob-cat-header-actions">
          {user && (
            <Link to="/coding/progress" className="prob-secondary-btn">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <polyline points="22 12 18 12 15 21 9 3 6 12 2 12" />
              </svg>
              <span>My Submissions</span>
            </Link>
          )}

          {canAuthor && (
            <Link to="/coding/problems/new" className="prob-primary-btn">
              + Create Problem
            </Link>
          )}
        </div>
      </header>

      {/* 2. Filter Tabs (All Problems, Solved, Unsolved) */}
      <div className="prob-cat-tabs-row" role="tablist" aria-label="Problem Filter Tabs">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'ALL'}
          className={`prob-cat-tab-btn ${activeTab === 'ALL' ? 'active' : ''}`}
          onClick={() => setActiveTab('ALL')}
        >
          All Problems ({problems.length})
        </button>

        {user && (
          <>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'SOLVED'}
              className={`prob-cat-tab-btn ${activeTab === 'SOLVED' ? 'active' : ''}`}
              onClick={() => setActiveTab('SOLVED')}
            >
              Solved ({problems.filter((p) => p.solvedByMe).length})
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'UNSOLVED'}
              className={`prob-cat-tab-btn ${activeTab === 'UNSOLVED' ? 'active' : ''}`}
              onClick={() => setActiveTab('UNSOLVED')}
            >
              Unsolved ({problems.filter((p) => !p.solvedByMe).length})
            </button>
          </>
        )}
      </div>

      {/* 3. Filter Bar (Difficulty, Topic, Search) */}
      <div className="prob-filter-bar-card">
        <div className="prob-filter-left">
          {/* Difficulty Dropdown */}
          <div className="prob-select-wrapper">
            <label htmlFor="prob-diff-select" className="prob-select-label">Difficulty:</label>
            <select
              id="prob-diff-select"
              value={difficulty}
              onChange={(e) => setDifficulty(e.target.value)}
              className="prob-select-input"
            >
              <option value="">All</option>
              <option value="EASY">Easy</option>
              <option value="MEDIUM">Medium</option>
              <option value="HARD">Hard</option>
            </select>
          </div>

          {/* Topic Dropdown */}
          <div className="prob-select-wrapper">
            <label htmlFor="prob-topic-select" className="prob-select-label">Topic:</label>
            <select
              id="prob-topic-select"
              value={selectedTopic}
              onChange={(e) => setSelectedTopic(e.target.value)}
              className="prob-select-input"
            >
              <option value="">All</option>
              {allTopics.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Search Input */}
        <div className="prob-search-box">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#77748B" strokeWidth="2" className="prob-search-svg">
            <circle cx="11" cy="11" r="8" />
            <line x1="21" y1="21" x2="16.65" y2="16.65" />
          </svg>
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search problems..."
            className="prob-search-input"
            aria-label="Search problems"
          />
        </div>
      </div>

      {error && <div className="dash-alert-error">{error}</div>}

      {/* 4. Problems Table */}
      <div className="prob-table-card">
        {loading ? (
          <div className="dash-loading-placeholder">
            <span className="dash-spinner" />
            <p>Loading problems...</p>
          </div>
        ) : filteredProblems.length === 0 ? (
          <div className="dash-empty-learning">
            <div className="dash-empty-icon">🔎</div>
            <h4>No problems found</h4>
            <p>Try clearing your difficulty, topic, or search filters.</p>
            <button
              type="button"
              className="dash-primary-btn"
              onClick={() => {
                setDifficulty('');
                setSelectedTopic('');
                setSearch('');
                setActiveTab('ALL');
              }}
            >
              Reset Filters
            </button>
          </div>
        ) : (
          <table className="prob-modern-table">
            <thead>
              <tr>
                <th style={{ width: '45px' }}>#</th>
                <th>Problem</th>
                <th style={{ width: '130px' }}>Difficulty</th>
                <th style={{ width: '130px' }}>Acceptance</th>
                <th style={{ width: '90px', textAlign: 'center' }}>Solved</th>
              </tr>
            </thead>
            <tbody>
              {filteredProblems.map((prob, idx) => {
                const diffLower = prob.difficulty?.toLowerCase() || 'easy';
                const acceptance =
                  prob.stats?.totalSubmissions > 0
                    ? `${Number(((prob.stats.acceptedSubmissions / prob.stats.totalSubmissions) * 100).toFixed(1))}%`
                    : '—';

                return (
                  <tr key={prob.id || prob._id}>
                    <td className="prob-num-cell">{idx + 1}</td>
                    <td className="prob-title-cell">
                      <div className="prob-title-wrapper">
                        <Link to={`/coding/problems/${prob.slug}`} className="prob-title-link">
                          {prob.title}
                        </Link>
                        {Array.isArray(prob.tags) && prob.tags.length > 0 && (
                          <div className="prob-tags-row">
                            {prob.tags.slice(0, 3).map((tag) => (
                              <span key={tag} className="prob-tag-chip">
                                {tag}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    </td>
                    <td>
                      <span className={`prob-diff-badge diff-${diffLower}`}>
                        {prob.difficulty}
                      </span>
                    </td>
                    <td className="prob-meta-cell">{acceptance}</td>
                    <td style={{ textAlign: 'center' }}>
                      {prob.solvedByMe ? (
                        <span className="prob-solved-check" title="Solved by you">
                          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#22A06B" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                            <polyline points="20 6 9 17 4 12" />
                          </svg>
                        </span>
                      ) : (
                        <span className="prob-unsolved-dash">—</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
};

export default ProblemsPage;
