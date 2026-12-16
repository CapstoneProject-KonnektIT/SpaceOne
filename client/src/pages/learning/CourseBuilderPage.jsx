import { useState, useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { X } from 'lucide-react';
import { adminAPI, aiAPI, learningAPI, userAPI } from '../../services/api';
import { useRole } from '../../hooks/useRole';
import { INSTITUTION_ROLES, normalizeInstitutionRole } from '../../constants/rbac';

const CourseBuilderPage = () => {
  const { courseId } = useParams();
  const navigate = useNavigate();
  const { isPlatformAdmin } = useRole();

  // Course Details Form State
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('Computer Science');
  const [level, setLevel] = useState('BEGINNER');
  const [scope, setScope] = useState(isPlatformAdmin ? 'global' : 'institution');
  const [institutionId, setInstitutionId] = useState('');
  const [institutions, setInstitutions] = useState([]);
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

  // Lesson add / edit modal state
  const [selectedModuleId, setSelectedModuleId] = useState(null);
  const [editingLesson, setEditingLesson] = useState(null);
  const [lessonTitle, setLessonTitle] = useState('');
  const [lessonType, setLessonType] = useState('text');
  const [lessonContent, setLessonContent] = useState('');
  const [lessonDuration, setLessonDuration] = useState(15);
  const [savingLesson, setSavingLesson] = useState(false);

  // Teacher AI Course Assistant state (draft only)
  const [aiAssistBusy, setAiAssistBusy] = useState(false);
  const [aiAssistDraft, setAiAssistDraft] = useState(null);
  const [aiAssistErr, setAiAssistErr] = useState('');

  // Load authorized institutions for creating institution-scoped courses
  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        if (isPlatformAdmin) {
          const res = await adminAPI.listInstitutions({ limit: 100 });
          if (mounted && res.success) {
            const list = (res.data?.institutions || []).map((inst) => ({
              id: inst._id,
              name: inst.name
            }));
            setInstitutions(list);
            if (list.length === 1) {
              setInstitutionId((prev) => prev || list[0].id);
            }
          }
        } else {
          const memRes = await userAPI.getMyMemberships();
          if (mounted && memRes.success) {
            const raw = Array.isArray(memRes.data)
              ? memRes.data
              : memRes.data?.memberships || [];
            const eligible = raw
              .filter(
                (m) =>
                  m.status === 'ACTIVE' &&
                  [
                    INSTITUTION_ROLES.INSTITUTION_TEACHER,
                    INSTITUTION_ROLES.INSTITUTION_ADMIN
                  ].includes(normalizeInstitutionRole(m.role))
              )
              .map((m) => ({
                id: m.institution?.id || m.institutionId?._id || m.institutionId,
                name: m.institution?.name || m.institutionId?.name || 'Institution'
              }))
              .filter((item) => Boolean(item.id));
            setInstitutions(eligible);
            if (eligible.length > 0) {
              setInstitutionId((prev) => prev || eligible[0].id);
            }
          }
        }
      } catch {
        // Non-fatal; backend still validates institution authorization
      }
    })();
    return () => {
      mounted = false;
    };
  }, [isPlatformAdmin]);

  // Fetch course if editing existing
  useEffect(() => {
    if (!courseId) return;
    let mounted = true;

    const fetchCourse = async () => {
      try {
        setLoading(true);
        const res = await learningAPI.getCourse(courseId);
        if (mounted && res.success && res.data) {
          const c = res.data;
          setCourse(c);
          setTitle(c.title || '');
          setDescription(c.description || '');
          setCategory(c.category === 'Magic' ? 'General' : c.category || 'Computer Science');
          setLevel(c.level || 'BEGINNER');
          setScope(c.scope || 'global');
          setInstitutionId(c.institutionId?._id || c.institutionId || '');
          setStatus(c.status || 'draft');
        }
      } catch (err) {
        if (mounted) {
          setError(err.message || 'Failed to load course details');
        }
      } finally {
        if (mounted) setLoading(false);
      }
    };

    fetchCourse();
    return () => {
      mounted = false;
    };
  }, [courseId]);

  const handleSaveCourse = async (e) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);

    if (!courseId && scope === 'institution' && !institutionId) {
      setError('Please select an institution for this institution-scoped course.');
      return;
    }

    try {
      setSaving(true);
      const payload = {
        title,
        description,
        category,
        level,
        scope,
        status
      };
      if (!courseId && scope === 'institution') {
        payload.institutionId = institutionId;
      }

      if (courseId) {
        const res = await learningAPI.updateCourse(courseId, payload);
        if (res.success && res.data) {
          setSuccessMsg('Course settings updated successfully.');
          // Preserve populated modules & institution metadata when PATCH returns base course doc
          setCourse((prev) => ({
            ...prev,
            ...res.data,
            modules: Array.isArray(res.data.modules) ? res.data.modules : prev?.modules || [],
            institutionId:
              typeof res.data.institutionId === 'object' && res.data.institutionId
                ? res.data.institutionId
                : prev?.institutionId || res.data.institutionId
          }));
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
    if (!courseId || !newModuleTitle.trim()) return;

    try {
      setAddingModule(true);
      setError(null);
      await learningAPI.addModule(courseId, {
        title: newModuleTitle.trim(),
        description: newModuleDesc.trim()
      });
      setNewModuleTitle('');
      setNewModuleDesc('');
      setShowModuleModal(false);

      const res = await learningAPI.getCourse(courseId);
      if (res.success) setCourse(res.data);
    } catch (err) {
      setError(err.message || 'Failed to add module');
    } finally {
      setAddingModule(false);
    }
  };

  const openAddLessonModal = (moduleId) => {
    setEditingLesson(null);
    setSelectedModuleId(moduleId);
    setLessonTitle('');
    setLessonType('text');
    setLessonContent('');
    setLessonDuration(15);
  };

  const openEditLessonModal = (moduleId, lesson) => {
    setEditingLesson(lesson);
    setSelectedModuleId(moduleId);
    setLessonTitle(lesson.title || '');
    setLessonType(lesson.type || 'text');
    setLessonContent(lesson.content || '');
    setLessonDuration(lesson.durationMins || 15);
  };

  const closeLessonModal = () => {
    if (savingLesson) return;
    setSelectedModuleId(null);
    setEditingLesson(null);
  };

  const handleSaveLesson = async (e) => {
    e.preventDefault();
    if (!courseId || !lessonTitle.trim()) return;

    try {
      setSavingLesson(true);
      setError(null);
      setSuccessMsg(null);

      const lessonPayload = {
        title: lessonTitle.trim(),
        type: lessonType,
        content: lessonContent,
        durationMins: Math.max(1, Number(lessonDuration) || 1)
      };

      if (editingLesson) {
        await learningAPI.updateLesson(editingLesson._id, lessonPayload);
        setSuccessMsg(`Lesson "${lessonPayload.title}" updated.`);
      } else if (selectedModuleId) {
        await learningAPI.addLesson(courseId, selectedModuleId, lessonPayload);
        setSuccessMsg(`Lesson "${lessonPayload.title}" added.`);
      }

      setSelectedModuleId(null);
      setEditingLesson(null);

      const res = await learningAPI.getCourse(courseId);
      if (res.success) setCourse(res.data);
    } catch (err) {
      setError(err.message || 'Failed to save lesson');
    } finally {
      setSavingLesson(false);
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

  const lessonModalOpen = Boolean(selectedModuleId || editingLesson);

  return (
    <div className="builder-container">
      <div className="builder-header">
        <div>
          <Link to="/courses" className="back-link" style={{ display: 'inline-block', marginBottom: '0.35rem' }}>
            ← Back to Courses
          </Link>
          <h1 className="page-title">{courseId ? 'Course Builder' : 'Create New Course'}</h1>
          <p className="page-subtitle">Configure syllabus, modules, lessons, and visibility scope.</p>
        </div>
        {courseId && (
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <Link to={`/courses/${courseId}/assignments/create`} className="btn btn-secondary">
              + Add Assignment
            </Link>
            <Link to={`/courses/${courseId}`} className="btn btn-secondary">
              View Course Page
            </Link>
          </div>
        )}
      </div>

      {error && <div className="banner banner-error" role="alert">{error}</div>}
      {successMsg && <div className="banner banner-success" role="status">{successMsg}</div>}

      {/* Course Metadata Form */}
      <form onSubmit={handleSaveCourse} className="builder-card">
        <h3>1. Course Metadata</h3>
        <div className="form-grid">
          <div className="form-group full-width">
            <label htmlFor="cb-title">Course Title *</label>
            <input
              id="cb-title"
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Advanced System Design & Architecture"
              className="input-field"
            />
          </div>

          <div className="form-group full-width">
            <label htmlFor="cb-desc">Course Description</label>
            <textarea
              id="cb-desc"
              rows="3"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe prerequisites, key topics, and learning objectives..."
              className="input-field"
            />
            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginTop: '0.45rem', alignItems: 'center' }}>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                disabled={aiAssistBusy}
                onClick={async () => {
                  setAiAssistBusy(true);
                  setAiAssistErr('');
                  try {
                    const res = await aiAPI.teacherCourseAssistant({
                      courseId: courseId || undefined,
                      courseTitle: title || category,
                      topic: title || category,
                      mode: 'outline'
                    });
                    setAiAssistDraft(res.data || null);
                  } catch (err) {
                    setAiAssistErr(err.message || 'Unable to generate course draft.');
                  } finally {
                    setAiAssistBusy(false);
                  }
                }}
              >
                {aiAssistBusy ? 'Drafting AI Outline...' : 'AI Draft Outline & Description'}
              </button>
              {aiAssistErr && <span style={{ fontSize: '0.8rem', color: 'var(--color-danger)' }}>{aiAssistErr}</span>}
            </div>
            {aiAssistDraft && (
              <div style={{ marginTop: '0.6rem', padding: '0.75rem', borderRadius: 8, border: '1px solid var(--color-border)', background: 'var(--color-surface-subtle)', fontSize: '0.82rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem', marginBottom: '0.35rem' }}>
                  <strong>AI Draft Proposal ({aiAssistDraft.aiMeta?.source || 'DRAFT'})</strong>
                  {aiAssistDraft.aiInsights?.draftContent && (
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => setDescription(aiAssistDraft.aiInsights.draftContent)}
                    >
                      Apply to Description Draft
                    </button>
                  )}
                </div>
                <p style={{ margin: 0 }}>{aiAssistDraft.aiInsights?.draftContent || aiAssistDraft.aiMeta?.notice}</p>
              </div>
            )}
          </div>

          <div className="form-group">
            <label htmlFor="cb-category">Category</label>
            <select
              id="cb-category"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="input-field"
            >
              <option value="Computer Science">Computer Science</option>
              <option value="Web Development">Web Development</option>
              <option value="Data Science">Data Science</option>
              <option value="Mathematics">Mathematics</option>
              <option value="General">General</option>
            </select>
          </div>

          <div className="form-group">
            <label htmlFor="cb-level">Difficulty Level</label>
            <select
              id="cb-level"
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
            <label htmlFor="cb-scope">Scope</label>
            <select
              id="cb-scope"
              value={scope}
              onChange={(e) => setScope(e.target.value)}
              className="input-field"
              disabled={Boolean(courseId)}
            >
              {isPlatformAdmin && <option value="global">Global SpaceOne</option>}
              <option value="institution">Institution</option>
            </select>
          </div>

          {!courseId && scope === 'institution' && (
            <div className="form-group">
              <label htmlFor="cb-institution">Institution *</label>
              <select
                id="cb-institution"
                value={institutionId}
                onChange={(e) => setInstitutionId(e.target.value)}
                className="input-field"
                required
              >
                <option value="">Select institution</option>
                {institutions.map((inst) => (
                  <option key={inst.id} value={inst.id}>
                    {inst.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          {courseId && scope === 'institution' && course?.institutionId?.name && (
            <div className="form-group">
              <label>Institution</label>
              <input
                type="text"
                className="input-field"
                value={course.institutionId.name}
                disabled
              />
            </div>
          )}

          {courseId && (
            <div className="form-group">
              <label htmlFor="cb-status">Publication Status</label>
              <select
                id="cb-status"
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

        <button type="submit" disabled={saving} className="btn btn-primary mt-4">
          {saving ? 'Saving...' : courseId ? 'Update Course Info' : 'Create Course & Build Syllabus →'}
        </button>
      </form>

      {/* Modules & Lessons Manager (Available once course is created) */}
      {courseId && (
        <div className="builder-syllabus-section">
          <div className="syllabus-header-row">
            <h3>2. Course Syllabus &amp; Modules</h3>
            <button
              type="button"
              onClick={() => setShowModuleModal(true)}
              className="btn btn-secondary"
            >
              + Add New Module
            </button>
          </div>

          {!course?.modules || course.modules.length === 0 ? (
            <div className="empty-state">
              <p>No modules yet. Click &quot;+ Add New Module&quot; to start structuring your course.</p>
            </div>
          ) : (
            <div className="builder-modules-list">
              {course.modules.map((mod, modIdx) => (
                <div key={mod._id} className="builder-module-card">
                  <div className="builder-module-top">
                    <div>
                      <h4 style={{ margin: 0 }}>
                        Module {modIdx + 1}: {mod.title}
                      </h4>
                      {mod.description && (
                        <p style={{ margin: '0.2rem 0 0', fontSize: '0.82rem', color: 'var(--color-text-secondary)' }}>
                          {mod.description}
                        </p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => openAddLessonModal(mod._id)}
                      className="btn btn-primary"
                      style={{ padding: '0.35rem 0.75rem', fontSize: '0.8rem' }}
                    >
                      + Add Lesson
                    </button>
                  </div>

                  <div className="builder-lessons-container">
                    {(mod.lessons || []).length === 0 ? (
                      <p style={{ margin: '0.5rem 0 0', fontSize: '0.82rem', color: 'var(--color-text-muted)' }}>
                        No lessons in this module yet.
                      </p>
                    ) : (
                      (mod.lessons || []).map((les, lesIdx) => (
                        <div
                          key={les._id}
                          className="builder-lesson-row"
                          style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem' }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', minWidth: 0 }}>
                            <span className="lesson-badge">{les.type}</span>
                            <span className="lesson-row-title">
                              {lesIdx + 1}. {les.title} ({les.durationMins || 0}m)
                            </span>
                          </div>
                          <button
                            type="button"
                            className="btn-text-action"
                            style={{ fontSize: '0.8rem', flexShrink: 0 }}
                            onClick={() => openEditLessonModal(mod._id, les)}
                          >
                            Edit
                          </button>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Modal: Add Module */}
      {showModuleModal && (
        <div className="so-modal-backdrop" role="dialog" aria-modal="true" aria-label="Add New Module">
          <div className="so-modal-card">
            <div className="so-modal-header">
              <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 600 }}>Add New Module</h3>
              <button
                type="button"
                className="so-modal-close"
                onClick={() => setShowModuleModal(false)}
                aria-label="Close modal"
              >
                <X size={16} strokeWidth={1.5} />
              </button>
            </div>
            <form onSubmit={handleAddModule} className="profile-form">
              <div className="form-group">
                <label htmlFor="cb-mod-title">Module Title *</label>
                <input
                  id="cb-mod-title"
                  type="text"
                  required
                  value={newModuleTitle}
                  onChange={(e) => setNewModuleTitle(e.target.value)}
                  placeholder="e.g., Chapter 1: Introduction"
                  className="input-field"
                />
              </div>
              <div className="form-group">
                <label htmlFor="cb-mod-desc">Description</label>
                <textarea
                  id="cb-mod-desc"
                  rows="2"
                  value={newModuleDesc}
                  onChange={(e) => setNewModuleDesc(e.target.value)}
                  className="input-field"
                />
              </div>
              <div className="so-modal-footer">
                <button
                  type="button"
                  onClick={() => setShowModuleModal(false)}
                  className="btn btn-secondary"
                >
                  Cancel
                </button>
                <button type="submit" disabled={addingModule} className="btn btn-primary">
                  {addingModule ? 'Adding...' : 'Save Module'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Add or Edit Lesson */}
      {lessonModalOpen && (
        <div
          className="so-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={editingLesson ? 'Edit Lesson' : 'Add Lesson'}
        >
          <div className="so-modal-card" style={{ maxWidth: '520px' }}>
            <div className="so-modal-header">
              <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 600 }}>
                {editingLesson ? 'Edit Lesson' : 'Add Lesson to Module'}
              </h3>
              <button
                type="button"
                className="so-modal-close"
                onClick={closeLessonModal}
                disabled={savingLesson}
                aria-label="Close modal"
              >
                <X size={16} strokeWidth={1.5} />
              </button>
            </div>
            <form onSubmit={handleSaveLesson} className="profile-form">
              <div className="form-group">
                <label htmlFor="cb-les-title">Lesson Title *</label>
                <input
                  id="cb-les-title"
                  type="text"
                  required
                  value={lessonTitle}
                  onChange={(e) => setLessonTitle(e.target.value)}
                  placeholder="e.g., Binary Search Algorithm"
                  className="input-field"
                />
              </div>

              <div className="form-group">
                <label htmlFor="cb-les-type">Content Type</label>
                <select
                  id="cb-les-type"
                  value={lessonType}
                  onChange={(e) => setLessonType(e.target.value)}
                  className="input-field"
                >
                  <option value="text">Reading / Article</option>
                  <option value="video">Video Stream URL</option>
                  <option value="file">Document / PDF Link</option>
                  <option value="link">External Web Link</option>
                </select>
              </div>

              <div className="form-group">
                <label htmlFor="cb-les-content">
                  {lessonType === 'video'
                    ? 'Video URL (mp4 / stream)'
                    : lessonType === 'file'
                    ? 'File / Document URL'
                    : lessonType === 'link'
                    ? 'Target URL'
                    : 'Lesson Content'}
                </label>
                <textarea
                  id="cb-les-content"
                  rows="5"
                  value={lessonContent}
                  onChange={(e) => setLessonContent(e.target.value)}
                  placeholder="Insert lesson instructions, text, or URL..."
                  className="input-field"
                />
              </div>

              <div className="form-group">
                <label htmlFor="cb-les-duration">Estimated Duration (Minutes)</label>
                <input
                  id="cb-les-duration"
                  type="number"
                  min="1"
                  value={lessonDuration}
                  onChange={(e) => setLessonDuration(e.target.value)}
                  className="input-field"
                />
              </div>

              <div className="so-modal-footer">
                <button
                  type="button"
                  onClick={closeLessonModal}
                  className="btn btn-secondary"
                  disabled={savingLesson}
                >
                  Cancel
                </button>
                <button type="submit" disabled={savingLesson} className="btn btn-primary">
                  {savingLesson ? 'Saving...' : editingLesson ? 'Save Lesson Changes' : 'Add Lesson'}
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
