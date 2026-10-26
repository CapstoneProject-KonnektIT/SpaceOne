import { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import { learningAPI } from '../../services/api';

const CoursePlayerPage = () => {
  const { courseId } = useParams();

  const [course, setCourse] = useState(null);
  const [progress, setProgress] = useState(null);
  const [activeLesson, setActiveLesson] = useState(null);
  const [loading, setLoading] = useState(true);
  const [completing, setCompleting] = useState(false);
  const [error, setError] = useState(null);

  // Load course and learner progress
  useEffect(() => {
    const initPlayer = async () => {
      try {
        setLoading(true);
        setError(null);

        const [courseRes, progRes] = await Promise.all([
          learningAPI.getCourse(courseId),
          learningAPI.getMyProgress(courseId)
        ]);

        if (courseRes.success) {
          setCourse(courseRes.data);
        }
        if (progRes.success) {
          setProgress(progRes.data.progress);
        }

        // Determine active lesson
        const allLessons = [];
        (courseRes.data?.modules || []).forEach((mod) => {
          (mod.lessons || []).forEach((l) => allLessons.push(l));
        });

        if (allLessons.length > 0) {
          // If learner has a lastLessonId, start there, otherwise lesson 1
          const lastId = progRes.data?.progress?.lastLessonId?._id;
          const found = allLessons.find((l) => l._id === lastId);
          setActiveLesson(found || allLessons[0]);
        }
      } catch (err) {
        setError(err.message || 'Unable to load course player');
      } finally {
        setLoading(false);
      }
    };

    initPlayer();
  }, [courseId]);

  // Flattened list of lessons for next/previous navigation
  const allLessons = [];
  (course?.modules || []).forEach((mod) => {
    (mod.lessons || []).forEach((l) => allLessons.push(l));
  });

  const currentIndex = allLessons.findIndex((l) => l._id === activeLesson?._id);
  const prevLesson = currentIndex > 0 ? allLessons[currentIndex - 1] : null;
  const nextLesson =
    currentIndex >= 0 && currentIndex < allLessons.length - 1
      ? allLessons[currentIndex + 1]
      : null;

  const isCompleted = progress?.completedLessonIds?.some(
    (id) => (typeof id === 'string' ? id : id?._id) === activeLesson?._id
  );

  const handleMarkComplete = async () => {
    if (!activeLesson || completing) return;

    try {
      setCompleting(true);
      const res = await learningAPI.completeLesson(activeLesson._id);
      if (res.success && res.data) {
        setProgress(res.data);
      }
    } catch (err) {
      alert(`Could not mark complete: ${err.message}`);
    } finally {
      setCompleting(false);
    }
  };

  if (loading) {
    return (
      <div className="player-loading">
        <div className="spinner"></div>
        <p>Loading course content...</p>
      </div>
    );
  }

  if (error || !course) {
    return (
      <div className="player-error-container">
        <div className="banner banner-error">{error || 'Course content unavailable'}</div>
        <Link to={`/courses/${courseId}`} className="btn-secondary">
          ← Back to Course Detail
        </Link>
      </div>
    );
  }

  return (
    <div className="player-layout">
      {/* Top Header Bar */}
      <header className="player-header">
        <div className="player-header-left">
          <Link to={`/courses/${courseId}`} className="back-link">
            ← Exit Player
          </Link>
          <span className="player-course-title">{course.title}</span>
        </div>

        <div className="player-header-right">
          <div className="player-progress-badge">
            <span>{progress?.percent || 0}% Complete</span>
            <div className="player-progress-bar">
              <div
                className="player-progress-fill"
                style={{ width: `${progress?.percent || 0}%` }}
              ></div>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <div className="player-body">
        {/* Left: Active Lesson Viewer */}
        <main className="player-content-area">
          {activeLesson ? (
            <div className="active-lesson-box">
              <div className="lesson-header-bar">
                <span className="badge badge-lesson-type">{activeLesson.type}</span>
                <h2>{activeLesson.title}</h2>
                {activeLesson.durationMins > 0 && (
                  <span className="lesson-meta-duration">
                    ⏱ {activeLesson.durationMins} minutes
                  </span>
                )}
              </div>

              {/* Lesson Media / Body */}
              <div className="lesson-body-container">
                {activeLesson.type === 'video' ? (
                  <div className="video-player-wrapper">
                    {activeLesson.content?.startsWith('http') ? (
                      <video
                        controls
                        src={activeLesson.content}
                        className="main-video-player"
                      >
                        Your browser does not support the video tag.
                      </video>
                    ) : (
                      <div className="video-placeholder">
                        <p>🎬 Video Link / Player: {activeLesson.content}</p>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="text-content-wrapper">
                    <p className="lesson-text-content">{activeLesson.content}</p>
                  </div>
                )}

                {/* Attached Resources */}
                {activeLesson.resources?.length > 0 && (
                  <div className="lesson-resources-card">
                    <h4>Attached Resources & Downloads</h4>
                    <ul>
                      {activeLesson.resources.map((res) => (
                        <li key={res._id || res.url}>
                          <a
                            href={res.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="resource-download-link"
                          >
                            📎 {res.title} ({res.fileType || 'Document'})
                          </a>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>

              {/* Bottom Lesson Navigation & Complete Action */}
              <div className="lesson-footer-actions">
                <button
                  type="button"
                  disabled={!prevLesson}
                  onClick={() => prevLesson && setActiveLesson(prevLesson)}
                  className="btn-secondary"
                >
                  ← Previous
                </button>

                <button
                  type="button"
                  onClick={handleMarkComplete}
                  disabled={completing || isCompleted}
                  className={`btn-action-complete ${isCompleted ? 'is-completed' : ''}`}
                >
                  {isCompleted
                    ? '✔ Completed'
                    : completing
                    ? 'Marking Complete...'
                    : 'Mark as Complete'}
                </button>

                <button
                  type="button"
                  disabled={!nextLesson}
                  onClick={() => nextLesson && setActiveLesson(nextLesson)}
                  className="btn-primary"
                >
                  Next Lesson →
                </button>
              </div>
            </div>
          ) : (
            <div className="empty-state">
              <p>No lessons available in this course.</p>
            </div>
          )}
        </main>

        {/* Right: Sidebar Syllabus Checklist */}
        <aside className="player-sidebar">
          <div className="sidebar-header">
            <h3>Course Content</h3>
            <span className="total-lessons-count">{allLessons.length} items</span>
          </div>

          <div className="sidebar-modules-list">
            {(course.modules || []).map((mod, modIdx) => (
              <div key={mod._id} className="sidebar-module-group">
                <div className="sidebar-module-title">
                  Module {modIdx + 1}: {mod.title}
                </div>
                <div className="sidebar-lessons-sublist">
                  {(mod.lessons || []).map((les) => {
                    const lessonCompleted = progress?.completedLessonIds?.some(
                      (id) => (typeof id === 'string' ? id : id?._id) === les._id
                    );
                    const isSelected = activeLesson?._id === les._id;

                    return (
                      <button
                        type="button"
                        key={les._id}
                        onClick={() => setActiveLesson(les)}
                        className={`sidebar-lesson-btn ${isSelected ? 'active' : ''} ${
                          lessonCompleted ? 'completed' : ''
                        }`}
                      >
                        <span className="status-indicator">
                          {lessonCompleted ? '✔' : '○'}
                        </span>
                        <span className="sidebar-lesson-label">{les.title}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </aside>
      </div>
    </div>
  );
};

export default CoursePlayerPage;
