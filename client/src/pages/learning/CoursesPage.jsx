import { useState, useEffect } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { learningAPI } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useRole } from '../../hooks/useRole';
import PaginationBar from '../../components/ui/PaginationBar';
import StatusBadge from '../../components/ui/StatusBadge';

const CoursesPage = () => {
  const { user } = useAuth();
  const { isInstructorOrAdmin: checkInstructorOrAdmin } = useRole();
  const [searchParams, setSearchParams] = useSearchParams();

  const [courses, setCourses] = useState([]);
  const [meta, setMeta] = useState({ page: 1, pages: 1, total: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Filters synchronized with URL query parameters
  const [category, setCategory] = useState(() => searchParams.get('category') || '');
  const [level, setLevel] = useState(() => searchParams.get('level') || '');
  const [scope, setScope] = useState(() => searchParams.get('scope') || '');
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

  // Debounce search input (300ms) and sync URL query cleanly
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
    }, 300);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    let mounted = true;

    const fetchCourses = async () => {
      try {
        setLoading(true);
        setError(null);
        const params = { page, limit: 12 };
        if (category) params.category = category;
        if (level) params.level = level;
        if (scope && (scope !== 'institution' || user)) params.scope = scope;
        if (debouncedSearch) params.q = debouncedSearch;

        const res = await learningAPI.listCourses(params);
        if (mounted && res.success) {
          setCourses(Array.isArray(res.data) ? res.data : []);
          setMeta(res.meta || { page, pages: 1, total: Array.isArray(res.data) ? res.data.length : 0 });
        }
      } catch (err) {
        if (mounted) {
          setError(err.message || 'Failed to load courses');
        }
      } finally {
        if (mounted) {
          setLoading(false);
        }
      }
    };

    fetchCourses();
    return () => {
      mounted = false;
    };
  }, [category, level, scope, debouncedSearch, page, user]);

  const isInstructorOrAdmin = checkInstructorOrAdmin();

  const handleResetFilters = () => {
    setCategory('');
    setLevel('');
    setScope('');
    setSearchInput('');
    setDebouncedSearch('');
    setPage(1);
    setSearchParams({}, { replace: true });
  };

  return (
    <div className="courses-page-container">
      {/* 1. Header Section */}
      <header className="prob-cat-header">
        <div className="prob-cat-title-group">
          <div className="prob-cat-icon-badge">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
              <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" />
              <line x1="8" y1="6" x2="16" y2="6" />
              <line x1="8" y1="10" x2="14" y2="10" />
            </svg>
          </div>
          <div>
            <h1 className="prob-cat-title">Courses</h1>
            <p className="prob-cat-subtitle">
              Explore global curriculum or access your institution-specific courses.
            </p>
          </div>
        </div>

        <div className="prob-cat-header-actions">
          {isInstructorOrAdmin && (
            <Link to="/courses/create" className="prob-primary-btn">
              + Create Course
            </Link>
          )}
        </div>
      </header>

      {/* 2. Filter Bar */}
      <div className="prob-filter-bar-card">
        <div className="prob-filter-left">
          <div className="prob-select-wrapper">
            <label htmlFor="course-cat-select" className="prob-select-label">Category:</label>
            <select
              id="course-cat-select"
              value={category}
              onChange={(e) => {
                setCategory(e.target.value);
                setPage(1);
              }}
              className="prob-select-input"
            >
              <option value="">All Categories</option>
              <option value="Computer Science">Computer Science</option>
              <option value="Web Development">Web Development</option>
              <option value="Data Science">Data Science</option>
              <option value="Mathematics">Mathematics</option>
              <option value="General">General</option>
            </select>
          </div>

          <div className="prob-select-wrapper">
            <label htmlFor="course-level-select" className="prob-select-label">Level:</label>
            <select
              id="course-level-select"
              value={level}
              onChange={(e) => {
                setLevel(e.target.value);
                setPage(1);
              }}
              className="prob-select-input"
            >
              <option value="">All Levels</option>
              <option value="BEGINNER">Beginner</option>
              <option value="INTERMEDIATE">Intermediate</option>
              <option value="ADVANCED">Advanced</option>
            </select>
          </div>

          {user && (
            <div className="prob-select-wrapper">
              <label htmlFor="course-scope-select" className="prob-select-label">Scope:</label>
              <select
                id="course-scope-select"
                value={scope}
                onChange={(e) => {
                  setScope(e.target.value);
                  setPage(1);
                }}
                className="prob-select-input"
              >
                <option value="">All Scopes</option>
                <option value="global">Global SpaceOne</option>
                <option value="institution">My Institution</option>
              </select>
            </div>
          )}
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
            placeholder="Search courses by title or topic..."
            className="prob-search-input"
            aria-label="Search courses"
          />
        </div>
      </div>

      {/* 3. Error Banner */}
      {error && <div className="dash-alert-error" role="alert">{error}</div>}

      {/* 4. Loading or Empty or Cards Grid */}
      {loading ? (
        <div className="dash-loading-placeholder">
          <span className="dash-spinner" />
          <p>Loading course catalogue...</p>
        </div>
      ) : courses.length === 0 ? (
        <div className="dash-empty-learning">
          <h4>No courses found</h4>
          <p>Try adjusting your search filters or check back later.</p>
          <button type="button" className="btn btn-primary" onClick={handleResetFilters}>
            Reset Filters
          </button>
        </div>
      ) : (
        <>
          <div className="courses-grid">
            {courses.map((course) => {
              const userProg = course.myProgress;
              const isEnrolled = Boolean(userProg?.enrolled);
              const percent = Number(userProg?.percent) || 0;
              const levelLabel = course.level
                ? course.level.charAt(0) + course.level.slice(1).toLowerCase()
                : 'Beginner';

              return (
                <div key={course._id} className="course-card">
                  <div>
                    <div className="course-card-badges">
                      <span className={`badge badge-scope badge-${course.scope}`}>
                        {course.scope === 'institution'
                          ? course.institutionId?.name || 'Institution'
                          : 'Global'}
                      </span>
                      <span className={`badge badge-level badge-${(course.level || 'beginner').toLowerCase()}`}>
                        {levelLabel}
                      </span>
                      {course.status && course.status !== 'published' && (
                        <StatusBadge tone="warning" icon={false}>
                          {course.status === 'draft' ? 'Draft' : 'Archived'}
                        </StatusBadge>
                      )}
                    </div>

                    <span className="course-category">
                      {course.category === 'Magic' ? 'General' : course.category}
                    </span>
                    <h3 className="course-title">
                      <Link to={`/courses/${course._id}`}>{course.title}</Link>
                    </h3>
                    {course.description && (
                      <p className="course-desc">
                        {course.description.slice(0, 110) +
                          (course.description.length > 110 ? '...' : '')}
                      </p>
                    )}
                    {course.ownerId?.name && (
                      <div style={{ fontSize: '0.78rem', color: 'var(--color-text-muted)', marginTop: '0.35rem' }}>
                        Instructor: {course.ownerId.name}
                      </div>
                    )}
                  </div>

                  <div>
                    {isEnrolled && (
                      <div style={{ marginBottom: '0.9rem' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.78rem', fontWeight: 600, marginBottom: '0.35rem', color: 'var(--color-text-secondary)' }}>
                          <span>Progress</span>
                          <span style={{ color: 'var(--color-primary)' }}>{percent}%</span>
                        </div>
                        <div className="dash-progress-track">
                          <div
                            className="dash-progress-fill"
                            style={{ width: `${percent}%`, background: 'var(--color-primary)' }}
                          />
                        </div>
                      </div>
                    )}

                    <div className="course-card-footer">
                      <div className="course-meta">
                        <span className="rating-stars">
                          ★ {course.averageRating > 0 ? course.averageRating.toFixed(1) : 'New'}
                        </span>
                        {course.ratingsCount > 0 && (
                          <span className="ratings-count">({course.ratingsCount})</span>
                        )}
                      </div>

                      <Link
                        to={isEnrolled ? `/courses/${course._id}/learn` : `/courses/${course._id}`}
                        className={isEnrolled ? 'btn btn-primary' : 'btn btn-secondary'}
                        style={{ padding: '0.4rem 0.85rem', fontSize: '0.82rem' }}
                      >
                        {isEnrolled ? 'Continue' : 'View Syllabus'}
                      </Link>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          <PaginationBar
            page={meta.page}
            pages={meta.pages}
            total={meta.total}
            onPageChange={setPage}
          />
        </>
      )}
    </div>
  );
};

export default CoursesPage;
