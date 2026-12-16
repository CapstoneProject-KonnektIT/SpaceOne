import { useState, useEffect } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { File, FileText, Play, PlayCircle, Settings, Star } from 'lucide-react';
import { learningAPI } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useRole } from '../../hooks/useRole';
import { usePermission } from '../../hooks/usePermission';
import { PERMISSIONS } from '../../constants/rbac';

const CourseDetailPage = () => {
  const { courseId } = useParams();
  const { user } = useAuth();
  const { isPlatformAdmin } = useRole();
  const { hasPermission } = usePermission();
  const navigate = useNavigate();
  const canCreateAssignment = hasPermission(PERMISSIONS.ASSIGNMENTS_CREATE);

  const [course, setCourse] = useState(null);
  const [progress, setProgress] = useState(null);
  const [assignments, setAssignments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [enrolling, setEnrolling] = useState(false);
  const [error, setError] = useState(null);
  const [activeTab, setActiveTab] = useState('syllabus');

  // Review submission state
  const [rating, setRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);
  const [reviewSuccess, setReviewSuccess] = useState(false);

  useEffect(() => {
    const fetchCourseData = async () => {
      try {
        setLoading(true);
        setError(null);

        // Fetch course details
        const courseRes = await learningAPI.getCourse(courseId);
        if (courseRes.success) {
          setCourse(courseRes.data);
        }

        // Check if user is enrolled & fetch progress
        if (user) {
          try {
            const progRes = await learningAPI.getMyProgress(courseId);
            if (progRes.success) {
              setProgress(progRes.data.progress);
            }
          } catch {
            // Not enrolled or no progress yet
            setProgress(null);
          }

          // Fetch assignments for this course
          try {
            const assignRes = await learningAPI.getAssignments(courseId);
            if (assignRes.success) {
              setAssignments(assignRes.data);
            }
          } catch {
            setAssignments([]);
          }
        }
      } catch (err) {
        setError(err.message || 'Failed to load course details');
      } finally {
        setLoading(false);
      }
    };

    fetchCourseData();
  }, [courseId, user]);

  const handleEnroll = async () => {
    if (!user) {
      navigate('/login');
      return;
    }

    try {
      setEnrolling(true);
      setError(null);
      const res = await learningAPI.enrollCourse(courseId);
      if (res.success) {
        setProgress(res.data.progress);
        navigate(`/courses/${courseId}/learn`);
      }
    } catch (err) {
      setError(err.message || 'Enrollment failed');
    } finally {
      setEnrolling(false);
    }
  };

  const handleReviewSubmit = async (e) => {
    e.preventDefault();
    if (!user) return;

    try {
      setSubmittingReview(true);
      setError(null);
      await learningAPI.addReview(courseId, {
        rating: Number(rating),
        comment: reviewComment
      });
      setReviewSuccess(true);
      setReviewComment('');
      // Refetch course to get updated rating
      const updated = await learningAPI.getCourse(courseId);
      if (updated.success) setCourse(updated.data);
    } catch (err) {
      setError(err.message || 'Failed to submit review');
    } finally {
      setSubmittingReview(false);
    }
  };

  if (loading) {
    return (
      <div className="loading-state">
        <div className="spinner"></div>
        <p>Loading course information...</p>
      </div>
    );
  }

  if (error && !course) {
    return (
      <div className="course-detail-container">
        <div className="banner banner-error">{error}</div>
        <Link to="/courses" className="btn-secondary">
          ← Back to Catalogue
        </Link>
      </div>
    );
  }

  const uid = String(user?._id || user?.id || '');
  const isOwnerOrInstructor =
    Boolean(uid) &&
    course &&
    (String(course.ownerId?._id || course.ownerId || '') === uid ||
      course.instructors?.some((inst) => String(inst?._id || inst || '') === uid) ||
      isPlatformAdmin);

  const isEnrolled = !!progress;

  return (
    <div className="course-detail-container">
      {error && (
        <div className="alert-banner alert-error" role="alert" style={{ marginBottom: '1rem' }}>
          {error}
        </div>
      )}
      {reviewSuccess && (
        <div className="alert-banner alert-success" role="status" style={{ marginBottom: '1rem' }}>
          Review submitted successfully.
        </div>
      )}
      {/* Course Hero Banner */}
      <div className="course-hero">
        <div className="hero-content">
          <div className="course-meta-tags">
            <span className={`badge badge-scope badge-${course.scope}`}>
              {course.scope === 'institution'
                ? course.institutionId?.name || 'Institution'
                : 'Global SpaceOne'}
            </span>
            <span className={`badge badge-level badge-${course.level.toLowerCase()}`}>
              {course.level}
            </span>
            <span className="badge badge-category">{course.category}</span>
          </div>

          <h1 className="course-hero-title">{course.title}</h1>
          <p className="course-hero-desc">{course.description}</p>

          <div className="hero-instructors">
            <span>Instructor: </span>
            <strong>{course.ownerId?.name || 'Staff Instructor'}</strong>
            <span className="hero-rating" style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
              <Star size={14} strokeWidth={1.5} />
              <span>{course.averageRating > 0 ? course.averageRating.toFixed(1) : 'New'} ({course.ratingsCount} ratings)</span>
            </span>
          </div>

          {/* Action Bar */}
          <div className="hero-actions">
            {isEnrolled ? (
              <div className="enrolled-action-box">
                <div className="progress-info">
                  <span>Your Progress: </span>
                  <strong>{progress?.percent || 0}% Complete</strong>
                </div>
                <div className="progress-bar-bg">
                  <div
                    className="progress-bar-fill"
                    style={{ width: `${progress?.percent || 0}%` }}
                  ></div>
                </div>
                <Link to={`/courses/${courseId}/learn`} className="btn-primary btn-large" style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
                  <Play size={16} strokeWidth={1.5} />
                  <span>Continue learning</span>
                </Link>
              </div>
            ) : (
              <button
                type="button"
                onClick={handleEnroll}
                disabled={enrolling}
                className="btn-primary btn-large"
              >
                {enrolling ? 'Enrolling...' : 'Enroll in course'}
              </button>
            )}

            {isOwnerOrInstructor && (
              <Link to={`/courses/${courseId}/manage`} className="btn-secondary btn-large" style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
                <Settings size={16} strokeWidth={1.5} />
                <span>Manage course</span>
              </Link>
            )}
          </div>
        </div>
      </div>

      {/* Tabs Section */}
      <div className="course-tabs-nav">
        <button
          type="button"
          className={`tab-btn ${activeTab === 'syllabus' ? 'active' : ''}`}
          onClick={() => setActiveTab('syllabus')}
        >
          Syllabus & Modules ({course.modules?.length || 0})
        </button>
        <button
          type="button"
          className={`tab-btn ${activeTab === 'assignments' ? 'active' : ''}`}
          onClick={() => setActiveTab('assignments')}
        >
          Assignments ({assignments.length})
        </button>
        <button
          type="button"
          className={`tab-btn ${activeTab === 'reviews' ? 'active' : ''}`}
          onClick={() => setActiveTab('reviews')}
        >
          Reviews & Ratings
        </button>
      </div>

      {/* Tab: Syllabus */}
      {activeTab === 'syllabus' && (
        <div className="tab-pane syllabus-pane">
          {(!course.modules || course.modules.length === 0) ? (
            <div className="empty-state">
              <p>No modules have been published for this course yet.</p>
            </div>
          ) : (
            <div className="modules-accordion">
              {course.modules.map((mod, modIdx) => (
                <div key={mod._id} className="module-item">
                  <div className="module-header">
                    <h4>
                      Module {mod.order || modIdx + 1}: {mod.title}
                    </h4>
                    <span className="lesson-count-badge">
                      {mod.lessons?.length || 0} Lessons
                    </span>
                  </div>
                  {mod.description && <p className="module-desc">{mod.description}</p>}

                  <ul className="lessons-list">
                    {mod.lessons?.map((lesson, lesIdx) => (
                      <li key={lesson._id} className="lesson-item">
                        <span className="lesson-icon">
                          {lesson.type === 'video' ? (
                            <PlayCircle size={16} strokeWidth={1.5} />
                          ) : lesson.type === 'file' ? (
                            <File size={16} strokeWidth={1.5} />
                          ) : (
                            <FileText size={16} strokeWidth={1.5} />
                          )}
                        </span>
                        <span className="lesson-title">
                          Lesson {lesIdx + 1}: {lesson.title}
                        </span>
                        <span className="lesson-duration">
                          {lesson.durationMins > 0 ? `${lesson.durationMins} mins` : ''}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Tab: Assignments */}
      {activeTab === 'assignments' && (
        <div className="tab-pane assignments-pane">
          {(canCreateAssignment && (isOwnerOrInstructor || course.scope === 'institution')) && (
            <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: '1rem' }}>
              <Link
                to={`/courses/${courseId}/assignments/create`}
                className="btn-primary"
              >
                + Create Assignment
              </Link>
            </div>
          )}
          {assignments.length === 0 ? (
            <div className="empty-state">
              <p>No assignments currently posted for this course.</p>
            </div>
          ) : (
            <div className="assignments-grid">
              {assignments.map((ass) => (
                <div key={ass._id} className="assignment-card">
                  <div className="assignment-header">
                    <h4>{ass.title}</h4>
                    <div style={{ display: 'flex', gap: '0.35rem', alignItems: 'center' }}>
                      {ass.status && ass.status !== 'published' && (
                        <span className="badge">{String(ass.status).toUpperCase()}</span>
                      )}
                      <span className="badge badge-score">Max Score: {ass.maxScore}</span>
                    </div>
                  </div>
                  <p className="assignment-instructions">{ass.description || ass.instructions}</p>
                  <div className="assignment-footer">
                    <span className="due-date">
                      Due: {new Date(ass.dueAt).toLocaleString()}
                    </span>
                    <Link to={`/assignments/${ass._id}`} className="btn-outline-sm">
                      {isOwnerOrInstructor ? 'Manage / Submissions' : 'Open Assignment →'}
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Tab: Reviews */}
      {activeTab === 'reviews' && (
        <div className="tab-pane reviews-pane">
          {/* Review Submission Form (Only for enrolled learners) */}
          {isEnrolled ? (
            <form onSubmit={handleReviewSubmit} className="review-form-card">
              <h3>Share Your Feedback</h3>
              {reviewSuccess && (
                <div className="banner banner-success">
                  Your review has been recorded.
                </div>
              )}
              <div className="form-group">
                <label>Rating (1 to 5 Stars):</label>
                <select
                  value={rating}
                  onChange={(e) => setRating(e.target.value)}
                  className="input-field"
                >
                  <option value="5">5 — Excellent</option>
                  <option value="4">4 — Good</option>
                  <option value="3">3 — Average</option>
                  <option value="2">2 — Below average</option>
                  <option value="1">1 — Poor</option>
                </select>
              </div>

              <div className="form-group">
                <label>Review Comment:</label>
                <textarea
                  value={reviewComment}
                  onChange={(e) => setReviewComment(e.target.value)}
                  placeholder="What did you like or think could be improved?"
                  rows="3"
                  className="input-field"
                ></textarea>
              </div>

              <button
                type="submit"
                disabled={submittingReview}
                className="btn-primary"
              >
                {submittingReview ? 'Submitting...' : 'Submit Review'}
              </button>
            </form>
          ) : (
            <div className="info-banner">
              You must be enrolled in this course to leave a review.
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default CourseDetailPage;
