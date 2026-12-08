import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ClipboardCheck, Clock, Search, ArrowRight } from 'lucide-react';
import { learningAPI } from '../../services/api';
import { useRole } from '../../hooks/useRole';
import PaginationBar from '../../components/ui/PaginationBar';
import EmptyState from '../../components/ui/EmptyState';
import LoadingState from '../../components/ui/LoadingState';

const PAGE_SIZE = 9;

const ExamsListPage = () => {
  const { isPlatformAdmin, isInstructorOrAdmin } = useRole();
  const canAuthorExam = isPlatformAdmin || isInstructorOrAdmin();
  const [exams, setExams] = useState([]);
  const [search, setSearch] = useState('');
  const [scopeFilter, setScopeFilter] = useState('');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    let mounted = true;
    const fetchExams = async () => {
      try {
        setLoading(true);
        const res = await learningAPI.listExams();
        if (mounted && res.success && res.data) {
          setExams(Array.isArray(res.data) ? res.data : res.data?.exams || []);
        }
      } catch (err) {
        if (mounted) {
          setError(err.message || 'Failed to load assessments');
        }
      } finally {
        if (mounted) {
          setLoading(false);
        }
      }
    };

    fetchExams();
    return () => {
      mounted = false;
    };
  }, []);

  const filteredExams = useMemo(() => {
    const q = search.trim().toLowerCase();
    return exams.filter((exam) => {
      if (scopeFilter && exam.scope !== scopeFilter) return false;
      if (
        q &&
        !`${exam.title || ''} ${exam.description || ''}`.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [exams, search, scopeFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredExams.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const paginatedExams = filteredExams.slice(
    (currentPage - 1) * PAGE_SIZE,
    currentPage * PAGE_SIZE
  );

  return (
    <div className="courses-page-container">
      {/* Header */}
      <header className="prob-cat-header">
        <div className="prob-cat-title-group">
          <div className="prob-cat-icon-badge" style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
            <ClipboardCheck size={22} color="#ffffff" />
          </div>
          <div>
            <h1 className="prob-cat-title">Assessments &amp; Exams</h1>
            <p className="prob-cat-subtitle">
              Timed evaluations, skill checks, and qualification assessments.
            </p>
          </div>
        </div>
        {canAuthorExam && (
          <Link to="/exams/studio" className="btn btn-primary btn-sm">
            Exam Studio &amp; Question Banks
          </Link>
        )}
      </header>

      {/* Filter & Search Bar */}
      <div className="prob-filter-bar-card">
        <div className="prob-filter-left">
          <div className="prob-select-wrapper">
            <label htmlFor="exam-scope-filter" className="prob-select-label">
              Scope:
            </label>
            <select
              id="exam-scope-filter"
              value={scopeFilter}
              onChange={(e) => {
                setScopeFilter(e.target.value);
                setPage(1);
              }}
              className="prob-select-input"
            >
              <option value="">All Scopes</option>
              <option value="global">Global SpaceOne</option>
              <option value="institution">Institution</option>
            </select>
          </div>
        </div>

        <div className="prob-search-box">
          <Search size={16} className="prob-search-svg" />
          <input
            type="search"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search assessments..."
            className="prob-search-input"
            aria-label="Search assessments"
          />
        </div>
      </div>

      {error && (
        <div className="alert-banner alert-error" role="alert" style={{ marginBottom: '1rem' }}>
          {error}
        </div>
      )}

      {loading ? (
        <LoadingState message="Loading available assessments..." />
      ) : paginatedExams.length === 0 ? (
        <EmptyState
          icon={ClipboardCheck}
          title="No published assessments found"
          description={
            search || scopeFilter
              ? 'Try clearing your search or scope filter.'
              : 'Check back when your course instructor releases a new evaluation or quiz.'
          }
          action={
            (search || scopeFilter) && (
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => {
                  setSearch('');
                  setScopeFilter('');
                  setPage(1);
                }}
              >
                Reset Filters
              </button>
            )
          }
        />
      ) : (
        <>
          <div className="exams-grid">
            {paginatedExams.map((exam) => (
              <div key={exam._id} className="exam-card">
                <div>
                  <div className="exam-card-badges">
                    <span className={`badge badge-scope badge-${exam.scope || 'global'}`}>
                      {exam.scope === 'institution' ? 'Institution' : 'Global SpaceOne'}
                    </span>
                    <span className="badge badge-duration" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
                      <Clock size={12} />
                      <span>{exam.durationMinutes} mins</span>
                    </span>
                  </div>

                  <h3 className="exam-title">{exam.title}</h3>
                  <p className="exam-desc">
                    {exam.description || 'Evaluation covering module core concepts and applications.'}
                  </p>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem', marginBottom: '1.25rem' }}>
                    <div
                      style={{
                        background: 'var(--color-surface-subtle)',
                        border: '1px solid var(--color-border-subtle)',
                        borderRadius: '10px',
                        padding: '0.65rem 0.85rem'
                      }}
                    >
                      <span style={{ fontSize: '0.74rem', color: 'var(--color-text-secondary)', display: 'block' }}>
                        Passing Score
                      </span>
                      <strong style={{ fontSize: '0.98rem', color: 'var(--color-success)' }}>
                        {exam.passingPercentage ?? 50}%
                      </strong>
                    </div>
                    <div
                      style={{
                        background: 'var(--color-surface-subtle)',
                        border: '1px solid var(--color-border-subtle)',
                        borderRadius: '10px',
                        padding: '0.65rem 0.85rem'
                      }}
                    >
                      <span style={{ fontSize: '0.74rem', color: 'var(--color-text-secondary)', display: 'block' }}>
                        Attempts Allowed
                      </span>
                      <strong style={{ fontSize: '0.98rem', color: 'var(--color-text-primary)' }}>
                        {exam.attemptsAllowed || 1}
                      </strong>
                    </div>
                  </div>
                </div>

                <div className="exam-card-footer" style={{ borderTop: 'none', paddingTop: 0 }}>
                  <Link
                    to={`/exams/${exam._id}/take`}
                    className="btn btn-primary"
                    style={{ width: '100%', justifyContent: 'center' }}
                  >
                    <span>Start Assessment</span>
                    <ArrowRight size={15} />
                  </Link>
                </div>
              </div>
            ))}
          </div>

          <div style={{ marginTop: '1.25rem' }}>
            <PaginationBar
              page={currentPage}
              pages={totalPages}
              total={filteredExams.length}
              onPageChange={setPage}
            />
          </div>
        </>
      )}
    </div>
  );
};

export default ExamsListPage;
