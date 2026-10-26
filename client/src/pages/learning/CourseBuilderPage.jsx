import { useState, useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { learningAPI } from '../../services/api';

const CourseBuilderPage = () => {
  const { courseId } = useParams();
  const navigate = useNavigate();

  // Course Details Form State
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('Computer Science');
  const [level, setLevel] = useState('BEGINNER');
  const [scope, setScope] = useState('global');
  const [status, setStatus] = useState('draft');

  const [course, setCourse] = useState(null);
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(!!courseId);
  const [error, setError] = useState(null);
  const [successMsg, setSuccessMsg] = useState(null);

  // Module addition form state
  const [showModuleModal, setShowModuleModal] = useState(false);
  const [newModuleTitle, setNewModuleTitle] = useState('');
  const [newModuleDesc, setNewModuleDesc] = useState('');
  const [addingModule, setAddingModule] = useState(false);

  // Lesson addition form state
  const [selectedModuleId, setSelectedModuleId] = useState(null);
  const [newLessonTitle, setNewLessonTitle] = useState('');
  const [newLessonType, setNewLessonType] = useState('text');
  const [newLessonContent, setNewLessonContent] = useState('');
  const [newLessonDuration, setNewLessonDuration] = useState(15);
  const [addingLesson, setAddingLesson] = useState(false);

  // Fetch course if editing existing
  useEffect(() => {
    if (!courseId) return;

    const fetchCourse = async () => {
      try {
        setLoading(true);
        const res = await learningAPI.getCourse(courseId);
        if (res.success && res.data) {
          const c = res.data;
          setCourse(c);
          setTitle(c.title);
          setDescription(c.description || '');
          setCategory(c.category || 'Computer Science');
          setLevel(c.level || 'BEGINNER');
          setScope(c.scope || 'global');
          setStatus(c.status || 'draft');
        }
      } catch (err) {
        setError(err.message || 'Failed to load course details');
      } finally {
        setLoading(false);
      }
    };

    fetchCourse();
  }, [courseId]);

  const handleSaveCourse = async (e) => {
    e.preventDefault();
    try {
      setSaving(true);
      setError(null);
      setSuccessMsg(null);

      const payload = {
        title,
        description,
        category,
        level,
        scope,
        status
      };

      if (courseId) {
        const res = await learningAPI.updateCourse(courseId, payload);
        if (res.success) {
          setSuccessMsg('Course settings updated successfully!');
          setCourse(res.data);
        }
      } else {
        const res = await learningAPI.createCourse(payload);
        if (res.success && res.data) {
          navigate(`/courses/${res.data._id}/manage`);
        }
      }
    } catch (err) {
      setError(err.message || 'Failed to save course');
    } finally {
      setSaving(false);
    }
  };

  const handleAddModule = async (e) => {
    e.preventDefault();
    if (!courseId || !newModuleTitle) return;

    try {
      setAddingModule(true);
      setError(null);
      await learningAPI.addModule(courseId, {
        title: newModuleTitle,
        description: newModuleDesc
      });
      setNewModuleTitle('');
      setNewModuleDesc('');
      setShowModuleModal(false);

      // Refresh course syllabus
      const res = await learningAPI.getCourse(courseId);
      if (res.success) setCourse(res.data);
    } catch (err) {
      setError(err.message || 'Failed to add module');
    } finally {
      setAddingModule(false);
    }
  };

  const handleAddLesson = async (e) => {
    e.preventDefault();
    if (!courseId || !selectedModuleId || !newLessonTitle) return;

    try {
      setAddingLesson(true);
      setError(null);
      await learningAPI.addLesson(courseId, selectedModuleId, {
        title: newLessonTitle,
        type: newLessonType,
        content: newLessonContent,
        durationMins: Number(newLessonDuration)
      });
      setNewLessonTitle('');
      setNewLessonContent('');
      setSelectedModuleId(null);

      // Refresh course syllabus
      const res = await learningAPI.getCourse(courseId);
      if (res.success) setCourse(res.data);
    } catch (err) {
      setError(err.message || 'Failed to add lesson');
    } finally {
      setAddingLesson(false);
    }
  };

  if (loading) {
    return (
      <div className="loading-state">
        <div className="spinner"></div>
        <p>Loading course builder...</p>
      </div>
    );
  }

  return (
    <div className="builder-container">
      <div className="builder-header">
        <div>
          <h1 className="page-title">{courseId ? 'Course Builder & Studio' : 'Create New Course'}</h1>
          <p className="page-subtitle">Configure syllabus, modules, lessons, and visibility scope.</p>
        </div>
        {courseId && (
          <Link to={`/courses/${courseId}`} className="btn-secondary">
            👁 View Public Course Page
          </Link>
        )}
      </div>

      {error && <div className="banner banner-error">{error}</div>}
      {successMsg && <div className="banner banner-success">{successMsg}</div>}

      {/* Course Metadata Form */}
      <form onSubmit={handleSaveCourse} className="builder-card">
        <h3>1. Course Metadata</h3>
        <div className="form-grid">
          <div className="form-group full-width">
            <label>Course Title *</label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Advanced System Design & Architecture"
              className="input-field"
            />
          </div>

          <div className="form-group full-width">
            <label>Course Description</label>
            <textarea
              rows="3"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe prerequisites, key topics, and learning objectives..."
              className="input-field"
            ></textarea>
          </div>

          <div className="form-group">
            <label>Category</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="input-field"
            >
              <option value="Computer Science">Computer Science</option>
              <option value="Web Development">Web Development</option>
              <option value="Data Science">Data Science</option>
              <option value="Mathematics">Mathematics</option>
              <option value="Magic">Magic / General</option>
            </select>
          </div>

          <div className="form-group">
            <label>Difficulty Level</label>
            <select
              value={level}
              onChange={(e) => setLevel(e.target.value)}
              className="input-field"
            >
              <option value="BEGINNER">Beginner</option>
              <option value="INTERMEDIATE">Intermediate</option>
              <option value="ADVANCED">Advanced</option>
            </select>
          </div>

          <div className="form-group">
            <label>Scope (Global vs Institution)</label>
            <select
              value={scope}
              onChange={(e) => setScope(e.target.value)}
              className="input-field"
              disabled={!!courseId}
            >
              <option value="global">Global SpaceOne</option>
              <option value="institution">My Institution</option>
            </select>
          </div>

          {courseId && (
            <div className="form-group">
              <label>Publication Status</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value)}
                className="input-field"
              >
                <option value="draft">Draft (Private)</option>
                <option value="published">Published (Live for Learners)</option>
                <option value="archived">Archived</option>
              </select>
            </div>
          )}
        </div>

        <button type="submit" disabled={saving} className="btn-primary mt-4">
          {saving ? 'Saving...' : courseId ? 'Update Course Info' : 'Create Course & Build Syllabus →'}
        </button>
      </form>

      {/* Modules & Lessons Manager (Available once course is created) */}
      {courseId && (
        <div className="builder-syllabus-section">
          <div className="syllabus-header-row">
            <h3>2. Course Syllabus & Modules</h3>
            <button
              type="button"
              onClick={() => setShowModuleModal(true)}
              className="btn-outline"
            >
              + Add New Module
            </button>
          </div>

          {/* Module list */}
          {(!course?.modules || course.modules.length === 0) ? (
            <div className="empty-state">
              <p>No modules yet. Click "+ Add New Module" to start structuring your course.</p>
            </div>
          ) : (
            <div className="builder-modules-list">
              {course.modules.map((mod, modIdx) => (
                <div key={mod._id} className="builder-module-card">
                  <div className="builder-module-top">
                    <h4>
                      Module {modIdx + 1}: {mod.title}
                    </h4>
                    <button
                      type="button"
                      onClick={() => setSelectedModuleId(mod._id)}
                      className="btn-sm btn-primary"
                    >
                      + Add Lesson
                    </button>
                  </div>

                  {/* Lessons list */}
                  <div className="builder-lessons-container">
                    {(mod.lessons || []).map((les, lesIdx) => (
                      <div key={les._id} className="builder-lesson-row">
                        <span className="lesson-badge">{les.type}</span>
                        <span className="lesson-row-title">
                          {lesIdx + 1}. {les.title} ({les.durationMins}m)
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Modal: Add Module */}
      {showModuleModal && (
        <div className="modal-backdrop">
          <div className="modal-card">
            <h3>Add New Module</h3>
            <form onSubmit={handleAddModule}>
              <div className="form-group">
                <label>Module Title *</label>
                <input
                  type="text"
                  required
                  value={newModuleTitle}
                  onChange={(e) => setNewModuleTitle(e.target.value)}
                  placeholder="e.g., Chapter 1: Introduction"
                  className="input-field"
                />
              </div>
              <div className="form-group">
                <label>Description</label>
                <textarea
                  rows="2"
                  value={newModuleDesc}
                  onChange={(e) => setNewModuleDesc(e.target.value)}
                  className="input-field"
                ></textarea>
              </div>
              <div className="modal-actions">
                <button
                  type="button"
                  onClick={() => setShowModuleModal(false)}
                  className="btn-secondary"
                >
                  Cancel
                </button>
                <button type="submit" disabled={addingModule} className="btn-primary">
                  {addingModule ? 'Adding...' : 'Save Module'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Add Lesson */}
      {selectedModuleId && (
        <div className="modal-backdrop">
          <div className="modal-card">
            <h3>Add Lesson to Module</h3>
            <form onSubmit={handleAddLesson}>
              <div className="form-group">
                <label>Lesson Title *</label>
                <input
                  type="text"
                  required
                  value={newLessonTitle}
                  onChange={(e) => setNewLessonTitle(e.target.value)}
                  placeholder="e.g., Binary Search Algorithm"
                  className="input-field"
                />
              </div>

              <div className="form-group">
                <label>Content Type</label>
                <select
                  value={newLessonType}
                  onChange={(e) => setNewLessonType(e.target.value)}
                  className="input-field"
                >
                  <option value="text">Reading / Markdown Article</option>
                  <option value="video">Video Stream URL</option>
                  <option value="file">Document / PDF Attachment</option>
                  <option value="link">External Web Link</option>
                </select>
              </div>

              <div className="form-group">
                <label>
                  {newLessonType === 'video'
                    ? 'Video URL (mp4 / stream)'
                    : newLessonType === 'link'
                    ? 'Target URL'
                    : 'Text Content'}
                </label>
                <textarea
                  rows="4"
                  value={newLessonContent}
                  onChange={(e) => setNewLessonContent(e.target.value)}
                  placeholder="Insert lesson instructions, text or URL..."
                  className="input-field"
                ></textarea>
              </div>

              <div className="form-group">
                <label>Estimated Duration (Minutes)</label>
                <input
                  type="number"
                  min="1"
                  value={newLessonDuration}
                  onChange={(e) => setNewLessonDuration(e.target.value)}
                  className="input-field"
                />
              </div>

              <div className="modal-actions">
                <button
                  type="button"
                  onClick={() => setSelectedModuleId(null)}
                  className="btn-secondary"
                >
                  Cancel
                </button>
                <button type="submit" disabled={addingLesson} className="btn-primary">
                  {addingLesson ? 'Adding...' : 'Save Lesson'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default CourseBuilderPage;
