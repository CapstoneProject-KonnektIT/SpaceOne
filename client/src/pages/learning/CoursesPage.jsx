import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { learningAPI } from '../../services/api';
import { useAuth } from '../../context/AuthContext';

const CoursesPage = () => {
  const { user } = useAuth();
  const [courses, setCourses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Filters
  const [category, setCategory] = useState('');
  const [level, setLevel] = useState('');
  const [scope, setScope] = useState('');
  const [search, setSearch] = useState('');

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
      if (res.success && res.data) {
        setCourses(res.data);
      }
    } catch (err) {
      setError(err.message || 'Failed to load courses');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchCourses();
  }, [category, level, scope]);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    fetchCourses();
  };

  const isInstructorOrAdmin =
    user && (user.platformRole === 'PLATFORM_ADMIN' || user.platformRole === 'TEACHER');

  return (
    <div className="courses-page-container">
      {/* Header & Actions */}
      <header className="courses-header">
        <div>
          <h1 className="page-title">Course Catalogue</h1>
          <p className="page-subtitle">
            Explore global courses or access institution-specific curricula.
          </p>
        </div>
        {isInstructorOrAdmin && (
          <Link to="/courses/create" className="btn-primary create-course-btn">
            + Create New Course
          </Link>
        )}
      </header>

      {/* Filter and Search Bar */}
      <div className="courses-filter-bar">
        <form onSubmit={handleSearchSubmit} className="search-form">
          <input
            type="text"
            placeholder="Search courses by title, topic, or tags..."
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
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="filter-select"
          >
            <option value="">All Categories</option>
            <option value="Computer Science">Computer Science</option>
            <option value="Web Development">Web Development</option>
            <option value="Data Science">Data Science</option>
            <option value="Mathematics">Mathematics</option>
            <option value="Magic">Magic / General</option>
          </select>

          <select
            value={level}
            onChange={(e) => setLevel(e.target.value)}
            className="filter-select"
          >
            <option value="">All Levels</option>
            <option value="BEGINNER">Beginner</option>
            <option value="INTERMEDIATE">Intermediate</option>
            <option value="ADVANCED">Advanced</option>
          </select>

          <select
            value={scope}
            onChange={(e) => setScope(e.target.value)}
            className="filter-select"
          >
            <option value="">All Scopes</option>
            <option value="global">Global SpaceOne</option>
            <option value="institution">My Institution</option>
          </select>
        </div>
      </div>

      {/* Error Banner */}
      {error && <div className="banner banner-error">{error}</div>}

      {/* Loading & Grid */}
      {loading ? (
        <div className="loading-state">
          <div className="spinner"></div>
          <p>Loading course catalogue...</p>
        </div>
      ) : courses.length === 0 ? (
        <div className="empty-state">
          <h3>No courses found</h3>
          <p>Try adjusting your search filters or check back later.</p>
        </div>
      ) : (
        <div className="courses-grid">
          {courses.map((course) => (
            <div key={course._id} className="course-card">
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

              <div className="course-card-body">
                <span className="course-category">{course.category}</span>
                <h3 className="course-title">
                  <Link to={`/courses/${course._id}`}>{course.title}</Link>
                </h3>
                <p className="course-desc">
                  {course.description
                    ? course.description.slice(0, 110) +
                      (course.description.length > 110 ? '...' : '')
                    : 'No description provided.'}
                </p>
              </div>

              <div className="course-card-footer">
                <div className="course-meta">
                  <span className="rating-stars">
                    ★ {course.averageRating > 0 ? course.averageRating.toFixed(1) : 'New'}
                  </span>
                  <span className="ratings-count">({course.ratingsCount} reviews)</span>
                </div>
                <Link to={`/courses/${course._id}`} className="btn-outline-sm">
                  View Syllabus →
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default CoursesPage;
