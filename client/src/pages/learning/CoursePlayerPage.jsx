import { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import {
  ArrowLeft,
  CheckCircle2,
  Circle,
  Clock,
  ExternalLink,
  FileText,
  Film,
  Eye,
  AlertCircle
} from 'lucide-react';
import { learningAPI } from '../../services/api';
import { isSafeExternalUrl } from '../../utils/codingProfileLinks';

const CoursePlayerPage = () => {
  const { courseId } = useParams();

  const [course, setCourse] = useState(null);
  const [progress, setProgress] = useState(null);
  const [previewMode, setPreviewMode] = useState(false);
  const [activeLesson, setActiveLesson] = useState(null);
  const [loading, setLoading] = useState(true);
  const [completing, setCompleting] = useState(false);
  const [error, setError] = useState(null);
  const [actionError, setActionError] = useState(null);

  // Load course and optional learner progress safely (supports instructor Preview Mode)
  useEffect(() => {
    let mounted = true;
    const initPlayer = async () => {
      try {
        setLoading(true);
        setError(null);
        setActionError(null);

        const [courseRes, progRes] = await Promise.allSettled([
          learningAPI.getCourse(courseId),
          learningAPI.getMyProgress(courseId)
        ]);

        if (!mounted) return;

        if (courseRes.status !== 'fulfilled' || !courseRes.value?.success) {
          const reason =
            courseRes.status === 'rejected'
              ? courseRes.reason?.message
              : courseRes.value?.message;
          setError(reason || 'Unable to load course player');
          return;
        }

        const loadedCourse = courseRes.value.data;
        setCourse(loadedCourse);

        let loadedProgress = null;
        if (progRes.status === 'fulfilled' && progRes.value?.success) {
          loadedProgress = progRes.value.data?.progress || null;
          setProgress(loadedProgress);
          setPreviewMode(false);
        } else {
          setProgress(null);
          setPreviewMode(true);
        }

        const allLessons = [];
        (loadedCourse?.modules || []).forEach((mod) => {
          (mod.lessons || []).forEach((l) => allLessons.push(l));
        });

        if (allLessons.length > 0) {
          const lastId = loadedProgress?.lastLessonId?._id || loadedProgress?.lastLessonId;
          const found = allLessons.find((l) => l._id === lastId);
          setActiveLesson(found || allLessons[0]);
        }
      } catch (err) {
        if (mounted) {
          setError(err.message || 'Unable to load course player');
        }
      } finally {
        if (mounted) setLoading(false);
      }
    };

    initPlayer();
    return () => {
      mounted = false;
    };
  }, [courseId]);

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
    if (!activeLesson || completing || previewMode) return;
    setActionError(null);
    try {
      setCompleting(true);
      const res = await learningAPI.completeLesson(activeLesson._id);
      if (res.success && res.data) {
        setProgress(res.data);
      }
    } catch (err) {
      setActionError(err.message || 'Could not mark lesson complete.');
    } finally {
      setCompleting(false);
    }
  };

  if (loading) {
    return (
      <div className="player-loading">
        <div className="spinner" />
        <p>Loading course content...</p>
      </div>
    );
  }

  if (error || !course) {
    return (
      <div className="player-error-container">
        <div className="alert-banner alert-error" role="alert">
          {error || 'Course content unavailable'}
        </div>
        <Link to={`/courses/${courseId}`} className="btn btn-outline">
          <ArrowLeft size={15} />
          <span>Back to Course Detail</span>
        </Link>
      </div>
    );
  }

  const lessonUrl = activeLesson?.content?.trim() || '';
  const hasSafeContentUrl = isSafeExternalUrl(lessonUrl);

  return (
    <div className="player-layout">
      {/* Top Header Bar */}
      <header className="player-header">
        <div className="player-header-left">
          <Link to={`/courses/${courseId}`} className="back-link">
            <ArrowLeft size={15} />
            <span>Exit Player</span>
          </Link>
          <span className="player-course-title">{course.title}</span>
          {previewMode && (
            <span className="status-badge status-warning">
              <Eye size={12} />
              <span>Preview Mode</span>
            </span>
          )}
        </div>

        <div className="player-header-right">
          {!previewMode ? (
            <div className="player-progress-badge">
              <span>{progress?.percent || 0}% Complete</span>
              <div className="player-progress-bar">
                <div
                  className="player-progress-fill"
                  style={{ width: `${progress?.percent || 0}%` }}
                />
              </div>
            </div>
          ) : (
            <span style={{ fontSize: '0.8rem', color: 'var(--color-text-secondary)' }}>
              Viewing as instructor / reviewer
            </span>
          )}
        </div>
      </header>

      {/* Main Content Area */}
      <div className="player-body">
        {/* Left: Active Lesson Viewer */}
        <main className="player-content-area">
          {actionError && (
            <div className="alert-banner alert-error" role="alert" style={{ marginBottom: '1rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <AlertCircle size={16} />
                <span>{actionError}</span>
              </div>
            </div>
          )}

          {activeLesson ? (
            <div className="active-lesson-box">
              <div className="lesson-header-bar">
                <span className="status-badge status-primary" style={{ textTransform: 'uppercase' }}>
                  {activeLesson.type}
                </span>
                <h2>{activeLesson.title}</h2>
                {activeLesson.durationMins > 0 && (
                  <span className="lesson-meta-duration" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
                    <Clock size={14} />
                    {activeLesson.durationMins} minutes
                  </span>
                )}
              </div>

              {/* Lesson Media / Body */}
              <div className="lesson-body-container">
                {activeLesson.type === 'video' ? (
                  <div className="video-player-wrapper">
                    {hasSafeContentUrl ? (
                      <video controls src={lessonUrl} className="main-video-player">
                        Your browser does not support the video tag.
                      </video>
                    ) : (
                      <div className="video-placeholder">
                        <Film size={22} />
                        <p>{activeLesson.content || 'Video reference attached.'}</p>
                      </div>
                    )}
                  </div>
                ) : activeLesson.type === 'link' ? (
                  <div className="card" style={{ padding: '1.25rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '1rem', flexWrap: 'wrap' }}>
                    <div>
                      <strong style={{ display: 'block', marginBottom: '0.2rem' }}>External Lesson Resource</strong>
                      <span style={{ fontSize: '0.84rem', color: 'var(--color-text-secondary)', wordBreak: 'break-all' }}>
                        {lessonUrl || 'No URL provided'}
                      </span>
                    </div>
                    {hasSafeContentUrl && (
                      <a
                        href={lessonUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn btn-primary btn-sm"
                      >
                        <span>Open Resource</span>
                        <ExternalLink size={14} />
                      </a>
                    )}
                  </div>
                ) : activeLesson.type === 'file' ? (
                  <div className="card" style={{ padding: '1.25rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '1rem', flexWrap: 'wrap' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                      <FileText size={20} style={{ color: 'var(--color-primary)' }} />
                      <div>
                        <strong style={{ display: 'block' }}>{activeLesson.title}</strong>
                        <span style={{ fontSize: '0.82rem', color: 'var(--color-text-secondary)', wordBreak: 'break-all' }}>
                          {lessonUrl || 'Attached document'}
                        </span>
                      </div>
                    </div>
                    {hasSafeContentUrl && (
                      <a
                        href={lessonUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn btn-primary btn-sm"
                      >
                        <span>Open File</span>
                        <ExternalLink size={14} />
                      </a>
                    )}
                  </div>
                ) : (
                  <div className="text-content-wrapper">
                    <p className="lesson-text-content" style={{ whiteSpace: 'pre-wrap' }}>
                      {activeLesson.content}
                    </p>
                  </div>
                )}

                {/* Attached Resources */}
                {activeLesson.resources?.length > 0 && (
                  <div className="lesson-resources-card">
                    <h4>Attached Resources &amp; Downloads</h4>
                    <ul>
                      {activeLesson.resources.map((res) => (
                        <li key={res._id || res.url}>
                          {isSafeExternalUrl(res.url) ? (
                            <a
                              href={res.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="resource-download-link"
                            >
                              <ExternalLink size={13} /> {res.title} ({res.fileType || 'Document'})
                            </a>
                          ) : (
                            <span>{res.title}</span>
                          )}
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
                  className="btn btn-outline"
                >
                  ← Previous
                </button>

                {!previewMode && (
                  <button
                    type="button"
                    onClick={handleMarkComplete}
                    disabled={completing || isCompleted}
                    className={`btn ${isCompleted ? 'btn-outline' : 'btn-primary'}`}
                  >
                    <CheckCircle2 size={15} />
                    <span>
                      {isCompleted
                        ? 'Completed'
                        : completing
                        ? 'Marking Complete...'
                        : 'Mark as Complete'}
                    </span>
                  </button>
                )}

                <button
                  type="button"
                  disabled={!nextLesson}
                  onClick={() => nextLesson && setActiveLesson(nextLesson)}
                  className="btn btn-primary"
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
                        <span className="status-indicator" style={{ display: 'inline-flex', alignItems: 'center' }}>
                          {lessonCompleted ? <CheckCircle2 size={14} /> : <Circle size={14} />}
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
