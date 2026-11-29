import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { learningAPI } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useRole } from '../../hooks/useRole';

const CoursesPage = () => {
  const { user } = useAuth();
  const { isInstructorOrAdmin: checkInstructorOrAdmin } = useRole();
  const [courses, setCourses] = useState([]);
  const [progressMap, setProgressMap] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Filters
  const [category, setCategory] = useState('');
  const [level, setLevel] = useState('');
  const [scope, setScope] = useState('');
  const [search, setSearch] = useState('');

  useEffect(() => {
    let mounted = true;

    const fetchCourses = async () => {
      try {
        setLoading(true);
        setError(null);
        const params = {};
        if (category) params.category = category;
        if (level) params.level = level;
        if (scope) params.scope = scope;
        if (search) params.q = search;

        const res = await learningAPI.listCourses(params);
        if (mounted && res.success && res.data) {
          const list = Array.isArray(res.data) ? res.data : [];
          setCourses(list);

          // If logged in, fetch real learner progress for enrolled courses
          if (user && list.length > 0) {
            Promise.all(
              list.map(async (c) => {
                try {
                  const p = await learningAPI.getMyProgress(c._id);
                  if (p.success && p.data?.progress) {
                    return { courseId: c._id, progress: p.data.progress };
                  }
                } catch {
                  return null;
                }
                return null;
              })
            ).then((results) => {
              if (mounted) {
                const map = {};
                results.filter(Boolean).forEach((r) => {
                  map[r.courseId] = r.progress;
                });
                setProgressMap(map);
              }
            });
          }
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
  }, [category, level, scope, search, user]);

  const isInstructorOrAdmin = checkInstructorOrAdmin();

  return (
    <div className="courses-page-container">
      {/* 1. Header Section */}
      <header className="prob-cat-header">
        <div className="prob-cat-title-group">
          <div className="prob-cat-icon-badge">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
              <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" />
              <line x1="8" y1="6" x2="16" y2="6" />
              <line x1="8" y1="10" x2="14" y2="10" />
            </svg>
          </div>
          <div>
            <h1 className="prob-cat-title">Course Catalogue</h1>
            <p className="prob-cat-subtitle">
              Explore global curriculum or access your institution-specific courses.
            </p>
          </div>
        </div>

        <div className="prob-cat-header-actions">
          {isInstructorOrAdmin && (
            <Link to="/courses/create" className="prob-primary-btn">
              + Create New Course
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
              onChange={(e) => setCategory(e.target.value)}
              className="prob-select-input"
            >
              <option value="">All Categories</option>
              <option value="Computer Science">Computer Science</option>
              <option value="Web Development">Web Development</option>
              <option value="Data Science">Data Science</option>
              <option value="Mathematics">Mathematics</option>
              <option value="General">General / Magic</option>
            </select>
          </div>

          <div className="prob-select-wrapper">
            <label htmlFor="course-level-select" className="prob-select-label">Level:</label>
            <select
              id="course-level-select"
              value={level}
              onChange={(e) => setLevel(e.target.value)}
              className="prob-select-input"
            >
              <option value="">All Levels</option>
              <option value="BEGINNER">Beginner</option>
              <option value="INTERMEDIATE">Intermediate</option>
              <option value="ADVANCED">Advanced</option>
            </select>
          </div>

          <div className="prob-select-wrapper">
            <label htmlFor="course-scope-select" className="prob-select-label">Scope:</label>
            <select
              id="course-scope-select"
              value={scope}
              onChange={(e) => setScope(e.target.value)}
              className="prob-select-input"
            >
              <option value="">All Scopes</option>
              <option value="global">Global SpaceOne</option>
              <option value="institution">My Institution</option>
            </select>
          </div>
        </div>

        <div className="prob-search-box">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#77748B" strokeWidth="2" className="prob-search-svg">
            <circle cx="11" cy="11" r="8" />
            <line x1="21" y1="21" x2="16.65" y2="16.65" />
          </svg>
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search courses by title, topic..."
            className="prob-search-input"
            aria-label="Search courses"
          />
        </div>
      </div>

      {/* 3. Error Banner */}
      {error && <div className="dash-alert-error">{error}</div>}

      {/* 4. Loading or Empty or Cards Grid */}
      {loading ? (
        <div className="dash-loading-placeholder">
          <span className="dash-spinner" />
          <p>Loading course catalogue...</p>
        </div>
      ) : courses.length === 0 ? (
        <div className="dash-empty-learning">
          <div className="dash-empty-icon">📚</div>
          <h4>No courses found</h4>
          <p>Try adjusting your search filters or check back later.</p>
          <button
            type="button"
            className="dash-primary-btn"
            onClick={() => {
              setCategory('');
              setLevel('');
              setScope('');
              setSearch('');
            }}
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <div className="courses-grid">
          {courses.map((course) => {
            const userProg = progressMap[course._id];
            const isEnrolled = Boolean(userProg);
            const percent = userProg?.percent ?? 0;

            return (
              <div key={course._id} className="course-card">
                <div>
                  <div className="course-card-badges">
                    <span className={`badge badge-scope badge-${course.scope}`}>
                      {course.scope === 'institution'
                        ? course.institutionId?.name || 'Institution'
                        : 'Global'}
                    </span>
                    <span className={`badge badge-level badge-${course.level.toLowerCase()}`}>
                      {course.level}
                    </span>
                  </div>

                  <span className="course-category">{course.category}</span>
                  <h3 className="course-title">
                    <Link to={`/courses/${course._id}`}>{course.title}</Link>
                  </h3>
                  <p className="course-desc">
                    {course.description
                      ? course.description.slice(0, 110) +
                        (course.description.length > 110 ? '...' : '')
                      : 'Comprehensive modular curriculum.'}
                  </p>
                </div>

                <div>
                  {isEnrolled ? (
                    <div style={{ marginBottom: '1rem' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.82rem', fontWeight: 600, marginBottom: '0.35rem' }}>
                        <span style={{ color: '#22A06B' }}>Enrolled</span>
                        <span style={{ color: '#6338E8' }}>{percent}% Complete</span>
                      </div>
                      <div className="dash-progress-track">
                        <div
                          className="dash-progress-fill"
                          style={{ width: `${percent}%` }}
                        />
                      </div>
                    </div>
                  ) : null}

                  <div className="course-card-footer">
                    <div className="course-meta">
                      <span className="rating-stars">
                        ★ {course.averageRating > 0 ? course.averageRating.toFixed(1) : 'New'}
                      </span>
                      <span className="ratings-count">({course.ratingsCount || 0} reviews)</span>
                    </div>

                    <Link
                      to={isEnrolled ? `/courses/${course._id}/learn` : `/courses/${course._id}`}
                      className={isEnrolled ? 'prob-primary-btn' : 'prob-secondary-btn'}
                      style={{ padding: '0.45rem 0.95rem', fontSize: '0.84rem' }}
                    >
                      {isEnrolled ? 'Continue →' : 'View Syllabus →'}
                    </Link>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default CoursesPage;
