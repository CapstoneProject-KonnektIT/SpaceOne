import { useState, useEffect, useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { codingAPI, userAPI } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useRole } from '../../hooks/useRole';
import { INSTITUTION_ROLES, normalizeInstitutionRole } from '../../constants/rbac';
import PaginationBar from '../../components/ui/PaginationBar';
import StatusBadge from '../../components/ui/StatusBadge';

const ProblemsPage = () => {
  const { user } = useAuth();
  const { isPlatformAdmin, isInstructorOrAdmin } = useRole();
  const [searchParams, setSearchParams] = useSearchParams();

  const [problems, setProblems] = useState([]);
  const [meta, setMeta] = useState({ page: 1, pages: 1, total: 0 });
  const [membershipCanAuthor, setMembershipCanAuthor] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Filter & Search States synchronized with ?q=
  const [activeTab, setActiveTab] = useState('ALL'); // 'ALL' | 'SOLVED' | 'UNSOLVED' | 'DRAFTS'
  const [difficulty, setDifficulty] = useState(() => searchParams.get('difficulty') || '');
  const [selectedTopic, setSelectedTopic] = useState(() => searchParams.get('topic') || '');
  const [searchInput, setSearchInput] = useState(() => searchParams.get('q') || '');
  const [debouncedSearch, setDebouncedSearch] = useState(() => searchParams.get('q') || '');
  const [page, setPage] = useState(() => Number(searchParams.get('page')) || 1);

  const urlQuery = searchParams.get('q') || '';
  const [prevUrlQuery, setPrevUrlQuery] = useState(urlQuery);
  if (urlQuery !== prevUrlQuery) {
    setPrevUrlQuery(urlQuery);
    setSearchInput(urlQuery);
    setDebouncedSearch(urlQuery);
    setPage(1);
  }

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
    }, 250);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  // Fetch problems from API (with server pagination, search, difficulty, and author draft status)
  useEffect(() => {
    let mounted = true;
    const loadProblems = async () => {
      try {
        setLoading(true);
        const params = { page, limit: 20 };
        if (difficulty) params.difficulty = difficulty;
        if (selectedTopic) params.tag = selectedTopic;
        if (debouncedSearch) params.q = debouncedSearch;
        if (activeTab === 'DRAFTS') params.status = 'DRAFT';

        const res = await codingAPI.listProblems(params);
        if (mounted && res.success && res.data) {
          setProblems(Array.isArray(res.data.problems) ? res.data.problems : []);
          setMeta(res.data.meta || { page, pages: 1, total: (res.data.problems || []).length });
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
  }, [difficulty, selectedTopic, debouncedSearch, page, activeTab]);

  const canAuthor = Boolean(user) && (isPlatformAdmin || isInstructorOrAdmin() || membershipCanAuthor);

  // Check author permissions without triggering extra calls when role hook already knows
  useEffect(() => {
    let mounted = true;
    if (!user || isPlatformAdmin || isInstructorOrAdmin()) {
      return undefined;
    }

    const checkAuthorRole = async () => {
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
          setMembershipCanAuthor(hasRole);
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

  // Extract unique tags across loaded problems
  const allTopics = useMemo(() => {
    const set = new Set();
    problems.forEach((p) => {
      if (Array.isArray(p.tags)) {
        p.tags.forEach((t) => set.add(t));
      }
    });
    if (selectedTopic) set.add(selectedTopic);
    return Array.from(set).sort();
  }, [problems, selectedTopic]);

  const filteredProblems = useMemo(() => {
    if (activeTab === 'SOLVED') return problems.filter((p) => p.solvedByMe);
    if (activeTab === 'UNSOLVED') return problems.filter((p) => !p.solvedByMe);
    return problems;
  }, [problems, activeTab]);

  const handleResetFilters = () => {
    setDifficulty('');
    setSelectedTopic('');
    setSearchInput('');
    setDebouncedSearch('');
    setActiveTab('ALL');
    setPage(1);
    setSearchParams({}, { replace: true });
  };

  return (
    <div className="prob-cat-container">
      {/* 1. Header Section */}
      <header className="prob-cat-header">
        <div className="prob-cat-title-group">
          <div className="prob-cat-icon-badge">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="16 18 22 12 16 6" />
              <polyline points="8 6 2 12 8 18" />
              <line x1="14" y1="4" x2="10" y2="20" />
            </svg>
          </div>
          <div>
            <h1 className="prob-cat-title">Coding Arena</h1>
            <p className="prob-cat-subtitle">
              Solve algorithmic problems, run test cases, and track your mastery.
            </p>
          </div>
        </div>

        <div className="prob-cat-header-actions">
          {user && (
            <Link to="/coding/progress" className="btn btn-secondary">
              My Submissions
            </Link>
          )}

          {canAuthor && (
            <Link to="/coding/problems/new" className="prob-primary-btn">
              + Create Problem
            </Link>
          )}
        </div>
      </header>

      {/* 2. Filter Tabs */}
      <div className="prob-cat-tabs-row" role="tablist" aria-label="Problem Filter Tabs">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'ALL'}
          className={`prob-cat-tab-btn ${activeTab === 'ALL' ? 'active' : ''}`}
          onClick={() => {
            setActiveTab('ALL');
            setPage(1);
          }}
        >
          All Problems
        </button>

        {user && (
          <>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'SOLVED'}
              className={`prob-cat-tab-btn ${activeTab === 'SOLVED' ? 'active' : ''}`}
              onClick={() => {
                setActiveTab('SOLVED');
                setPage(1);
              }}
            >
              Solved
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'UNSOLVED'}
              className={`prob-cat-tab-btn ${activeTab === 'UNSOLVED' ? 'active' : ''}`}
              onClick={() => {
                setActiveTab('UNSOLVED');
                setPage(1);
              }}
            >
              Unsolved
            </button>
          </>
        )}

        {canAuthor && (
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'DRAFTS'}
            className={`prob-cat-tab-btn ${activeTab === 'DRAFTS' ? 'active' : ''}`}
            onClick={() => {
              setActiveTab('DRAFTS');
              setPage(1);
            }}
          >
            Drafts
          </button>
        )}
      </div>

      {/* 3. Filter Bar */}
      <div className="prob-filter-bar-card">
        <div className="prob-filter-left">
          <div className="prob-select-wrapper">
            <label htmlFor="prob-diff-select" className="prob-select-label">Difficulty:</label>
            <select
              id="prob-diff-select"
              value={difficulty}
              onChange={(e) => {
                setDifficulty(e.target.value);
                setPage(1);
              }}
              className="prob-select-input"
            >
              <option value="">All</option>
              <option value="EASY">Easy</option>
              <option value="MEDIUM">Medium</option>
              <option value="HARD">Hard</option>
            </select>
          </div>

          <div className="prob-select-wrapper">
            <label htmlFor="prob-topic-select" className="prob-select-label">Topic:</label>
            <select
              id="prob-topic-select"
              value={selectedTopic}
              onChange={(e) => {
                setSelectedTopic(e.target.value);
                setPage(1);
              }}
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

        <div className="prob-search-box">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="prob-search-svg">
            <circle cx="11" cy="11" r="8" />
            <line x1="21" y1="21" x2="16.65" y2="16.65" />
          </svg>
          <input
            type="search"
            value={searchInput}
            onChange={(e) => {
              setSearchInput(e.target.value);
              setPage(1);
            }}
            placeholder="Search problems..."
            className="prob-search-input"
            aria-label="Search problems"
          />
        </div>
      </div>

      {error && <div className="dash-alert-error" role="alert">{error}</div>}

      {/* 4. Problems Table */}
      <div className="prob-table-card">
        {loading ? (
          <div className="dash-loading-placeholder">
            <span className="dash-spinner" />
            <p>Loading problems...</p>
          </div>
        ) : filteredProblems.length === 0 ? (
          <div className="dash-empty-learning">
            <h4>No problems found</h4>
            <p>
              {activeTab === 'DRAFTS'
                ? 'No draft problems match your current filters.'
                : 'Try clearing your difficulty, topic, or search filters.'}
            </p>
            <button type="button" className="btn btn-primary" onClick={handleResetFilters}>
              Reset Filters
            </button>
          </div>
        ) : (
          <>
            <div style={{ overflowX: 'auto' }}>
            <table className="prob-modern-table">
              <thead>
                <tr>
                  <th>Problem</th>
                  <th style={{ width: '105px' }}>Difficulty</th>
                  <th style={{ width: '105px' }}>Acceptance</th>
                  {activeTab === 'DRAFTS' ? (
                    <th style={{ width: '110px', textAlign: 'right' }}>Manage</th>
                  ) : (
                    user && <th style={{ width: '90px', textAlign: 'center' }}>Status</th>
                  )}
                </tr>
              </thead>
              <tbody>
                {filteredProblems.map((prob) => {
                  const diffLower = prob.difficulty?.toLowerCase() || 'easy';
                  const diffLabel = prob.difficulty
                    ? prob.difficulty.charAt(0) + prob.difficulty.slice(1).toLowerCase()
                    : 'Easy';
                  const acceptance =
                    prob.stats?.acceptanceRate !== undefined && prob.stats?.totalSubmissions > 0
                      ? `${prob.stats.acceptanceRate}%`
                      : prob.stats?.totalSubmissions > 0
                      ? `${Number(((prob.stats.acceptedSubmissions / prob.stats.totalSubmissions) * 100).toFixed(1))}%`
                      : '—';
                  const problemId = prob.id || prob._id;

                  return (
                    <tr key={problemId}>
                      <td className="prob-title-cell">
                        <div className="prob-title-wrapper">
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                            <Link
                              to={
                                activeTab === 'DRAFTS'
                                  ? `/coding/problems/${problemId}/edit`
                                  : `/coding/problems/${prob.slug}`
                              }
                              className="prob-title-link"
                            >
                              {prob.title}
                            </Link>
                            {prob.scope === 'INSTITUTION' && (
                              <StatusBadge tone="info" icon={false}>
                                {prob.institutionId?.name || 'Institution'}
                              </StatusBadge>
                            )}
                            {prob.status && prob.status !== 'PUBLISHED' && (
                              <StatusBadge tone="warning" icon={false}>
                                {prob.status === 'DRAFT' ? 'Draft' : 'Archived'}
                              </StatusBadge>
                            )}
                          </div>
                          {Array.isArray(prob.tags) && prob.tags.length > 0 && (
                            <div className="prob-tags-row">
                              {prob.tags.slice(0, 3).map((tag) => (
                                <span key={tag} className="prob-tag-chip">
                                  {tag}
                                </span>
                              ))}
                              {prob.tags.length > 3 && (
                                <span className="prob-tag-chip">+{prob.tags.length - 3}</span>
                              )}
                            </div>
                          )}
                        </div>
                      </td>
                      <td>
                        <span className={`prob-diff-badge diff-${diffLower}`}>
                          {diffLabel}
                        </span>
                      </td>
                      <td className="prob-meta-cell">{acceptance}</td>
                      {activeTab === 'DRAFTS' ? (
                        <td style={{ textAlign: 'right' }}>
                          <Link
                            to={`/coding/problems/${problemId}/edit`}
                            className="btn-text-action"
                            style={{ fontSize: '0.82rem' }}
                          >
                            Edit
                          </Link>
                        </td>
                      ) : (
                        user && (
                          <td style={{ textAlign: 'center' }}>
                            {prob.solvedByMe ? (
                              <StatusBadge tone="success">Solved</StatusBadge>
                            ) : (
                              <span className="prob-unsolved-dash">—</span>
                            )}
                          </td>
                        )
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
            </div>

            <div style={{ padding: '0 1rem 1rem' }}>
              <PaginationBar
                page={meta.page}
                pages={meta.pages}
                total={meta.total}
                onPageChange={setPage}
              />
            </div>
          </>
        )}
      </div>
    </div>
  );
};

export default ProblemsPage;
