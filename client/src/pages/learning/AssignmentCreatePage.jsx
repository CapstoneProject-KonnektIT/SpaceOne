import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { X } from 'lucide-react';
import { learningAPI } from '../../services/api';
import { usePermission } from '../../hooks/usePermission';
import { PERMISSIONS } from '../../constants/rbac';

const getDefaultDueAtLocal = () => {
  const d = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  d.setMinutes(0, 0, 0);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

const AssignmentCreatePage = () => {
  const { courseId: routeCourseId } = useParams();
  const navigate = useNavigate();
  const { hasPermission } = usePermission();
  const canCreate = hasPermission(PERMISSIONS.ASSIGNMENTS_CREATE);

  const [context, setContext] = useState(null);
  const [loading, setLoading] = useState(() => canCreate);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [successInfo, setSuccessInfo] = useState(null);

  const [selectedInstitutionId, setSelectedInstitutionId] = useState('');
  const [selectedCourseId, setSelectedCourseId] = useState(routeCourseId || '');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [instructions, setInstructions] = useState('');
  const [dueAt, setDueAt] = useState(getDefaultDueAtLocal);
  const [maxScore, setMaxScore] = useState('100');
  const [passingScore, setPassingScore] = useState('');
  const [submissionType, setSubmissionType] = useState('text_or_file');

  const [audienceMode, setAudienceMode] = useState('ALL_ENROLLED');
  const [batchName, setBatchName] = useState('');
  const [selectedStudentIds, setSelectedStudentIds] = useState([]);
  const [studentSearch, setStudentSearch] = useState('');
  const [attachments, setAttachments] = useState([]);

  useEffect(() => {
    if (!canCreate) {
      return undefined;
    }

    let cancelled = false;
    (async () => {
      setLoading(true);
      setError('');
      try {
        const res = await learningAPI.getAssignmentCreateContext();
        if (!cancelled && res.success && res.data) {
          setContext(res.data);
          const courses = res.data.courses || [];
          if (routeCourseId) {
            const matched = courses.find((c) => String(c._id) === String(routeCourseId));
            if (matched) {
              setSelectedCourseId(matched._id);
              if (matched.institutionId) setSelectedInstitutionId(String(matched.institutionId));
            }
          } else if (courses.length > 0) {
            setSelectedCourseId(courses[0]._id);
            if (courses[0].institutionId) {
              setSelectedInstitutionId(String(courses[0].institutionId));
            }
          }
        }
      } catch (err) {
        if (!cancelled) {
          setError(err.message || 'You do not have permission to create assignments.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [canCreate, routeCourseId]);

  const filteredCourses = useMemo(() => {
    const allCourses = context?.courses || [];
    if (!selectedInstitutionId) return allCourses;
    return allCourses.filter((c) => String(c.institutionId || '') === String(selectedInstitutionId));
  }, [context, selectedInstitutionId]);

  const activeCourse = useMemo(
    () => (context?.courses || []).find((c) => String(c._id) === String(selectedCourseId)) || null,
    [context, selectedCourseId]
  );

  const handleInstitutionChange = (nextInstId) => {
    setSelectedInstitutionId(nextInstId);
    const matching = (context?.courses || []).filter((c) =>
      nextInstId ? String(c.institutionId || '') === String(nextInstId) : true
    );
    setSelectedCourseId(matching[0]?._id || '');
    setSelectedStudentIds([]);
    setBatchName('');
  };

  const handleCourseChange = (nextCourseId) => {
    setSelectedCourseId(nextCourseId);
    setSelectedStudentIds([]);
    setBatchName('');
  };

  const toggleStudentSelection = (studentId) => {
    setSelectedStudentIds((prev) =>
      prev.includes(studentId) ? prev.filter((id) => id !== studentId) : [...prev, studentId]
    );
  };

  const handleAddAttachment = () => {
    setAttachments((prev) => [...prev, { title: '', url: '' }]);
  };

  const handleAttachmentChange = (idx, field, value) => {
    setAttachments((prev) => prev.map((row, i) => (i === idx ? { ...row, [field]: value } : row)));
  };

  const handleRemoveAttachment = (idx) => {
    setAttachments((prev) => prev.filter((_, i) => i !== idx));
  };

  const submitWithStatus = async (desiredStatus) => {
    if (submitting) return;
    setError('');
    setSuccessInfo(null);

    if (!selectedCourseId) {
      setError('Please select a course for this assignment.');
      return;
    }
    if (!title.trim()) {
      setError('Assignment title is required.');
      return;
    }
    if (!instructions.trim()) {
      setError('Assignment instructions are required.');
      return;
    }
    if (!dueAt || Number.isNaN(Date.parse(dueAt))) {
      setError('Please enter a valid due date and time.');
      return;
    }
    if (desiredStatus === 'published' && new Date(dueAt).getTime() <= Date.now()) {
      setError('Due date must be in the future to publish an assignment.');
      return;
    }
    const maxNum = Number(maxScore);
    if (!Number.isFinite(maxNum) || maxNum < 1) {
      setError('Maximum marks must be at least 1.');
      return;
    }
    if (passingScore !== '') {
      const passNum = Number(passingScore);
      if (!Number.isFinite(passNum) || passNum < 0 || passNum > maxNum) {
        setError(`Passing marks must be between 0 and ${maxNum}.`);
        return;
      }
    }
    if (audienceMode === 'BATCH' && !batchName.trim()) {
      setError('Please specify or select a target class/batch name.');
      return;
    }
    if (audienceMode === 'SPECIFIC_STUDENTS' && selectedStudentIds.length === 0) {
      setError('Please select at least one student for this assignment.');
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        courseId: selectedCourseId,
        ...(activeCourse?.institutionId ? { institutionId: activeCourse.institutionId } : {}),
        title: title.trim(),
        description: description.trim(),
        instructions: instructions.trim(),
        dueAt: new Date(dueAt).toISOString(),
        maxScore: maxNum,
        ...(passingScore !== '' ? { passingScore: Number(passingScore) } : {}),
        submissionType,
        status: desiredStatus,
        attachments: attachments.filter((a) => a.url.trim().length > 0),
        targetAudience: {
          mode: audienceMode,
          batchName: audienceMode === 'BATCH' ? batchName.trim() : '',
          studentIds: audienceMode === 'SPECIFIC_STUDENTS' ? selectedStudentIds : []
        }
      };

      const res = await learningAPI.createAssignmentStandalone(payload);
      if (res.success && res.data) {
        setSuccessInfo({
          id: res.data._id,
          title: res.data.title,
          status: res.data.status,
          notifiedCount: res.data.notificationState?.notifiedCount || 0
        });
      }
    } catch (err) {
      setError(err.message || 'Failed to create assignment.');
    } finally {
      setSubmitting(false);
    }
  };

  if (!canCreate) {
    return (
      <div className="builder-container" style={{ maxWidth: '820px', margin: '0 auto', padding: '1.5rem' }}>
        <div className="banner banner-error">
          You do not have permission to create assignments.
        </div>
        <Link to="/courses" className="btn-secondary">← Back to Courses</Link>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="loading-state">
        <div className="spinner" />
        <p>Loading assignment creation workspace...</p>
      </div>
    );
  }

  return (
    <div className="builder-container" style={{ maxWidth: '880px', margin: '0 auto', padding: '1.5rem' }}>
      <div className="builder-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem', marginBottom: '1.25rem' }}>
        <div>
          <h1 className="page-title" style={{ margin: 0 }}>Create Assignment</h1>
          <p className="page-subtitle" style={{ margin: '0.25rem 0 0', color: 'var(--text-muted)' }}>
            Configure assignment instructions, audience, due date, and publish directly to eligible students.
          </p>
        </div>
        <Link to={selectedCourseId ? `/courses/${selectedCourseId}` : '/courses'} className="btn-secondary">
          ← Back
        </Link>
      </div>

      {error && <div className="banner banner-error" style={{ marginBottom: '1rem' }}>{error}</div>}

      {successInfo && (
        <div
          className="banner banner-success"
          style={{
            marginBottom: '1rem',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '0.75rem'
          }}
        >
          <span>
            <strong>{successInfo.title}</strong> saved as <strong>{successInfo.status}</strong>.
            {successInfo.status === 'published'
              ? ` Eligible students notified (${successInfo.notifiedCount} notifications created).`
              : ' Saved as draft — no student notifications were sent.'}
          </span>
          <div style={{ display: 'flex', gap: '0.5rem' }}>
            <button
              type="button"
              className="btn-primary"
              onClick={() => navigate(`/assignments/${successInfo.id}`)}
            >
              View Assignment →
            </button>
          </div>
        </div>
      )}

      {(context?.courses || []).length === 0 ? (
        <div className="builder-card" style={{ padding: '1.5rem' }}>
          <p style={{ margin: '0 0 1rem', color: 'var(--text-muted)' }}>
            No authorized courses are available yet. Create or select a course before posting an assignment.
          </p>
          <Link to="/courses/create" className="btn-primary">+ Create Course</Link>
        </div>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submitWithStatus(context?.canPublish ? 'published' : 'draft');
          }}
          className="builder-card"
          style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem', padding: '1.5rem' }}
        >
          {/* Scope & Course Selection */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '1rem' }}>
            {(context?.institutions || []).length > 0 && (
              <div className="form-group">
                <label htmlFor="assign-institution">Institution</label>
                <select
                  id="assign-institution"
                  className="input-field"
                  value={selectedInstitutionId}
                  onChange={(e) => handleInstitutionChange(e.target.value)}
                >
                  <option value="">All Accessible Scopes / Global</option>
                  {context.institutions.map((inst) => (
                    <option key={inst._id} value={inst._id}>
                      {inst.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="form-group">
              <label htmlFor="assign-course">Course *</label>
              <select
                id="assign-course"
                className="input-field"
                required
                value={selectedCourseId}
                onChange={(e) => handleCourseChange(e.target.value)}
              >
                <option value="">Select a course...</option>
                {filteredCourses.map((c) => (
                  <option key={c._id} value={c._id}>
                    {c.title} ({c.scope === 'institution' ? c.institutionName || 'Institution' : 'Global'}) — {c.studentCount} students
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Core Details */}
          <div className="form-group">
            <label htmlFor="assign-title">Assignment Title *</label>
            <input
              id="assign-title"
              type="text"
              required
              maxLength={200}
              className="input-field"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Week 4: Graph Traversal & Shortest Paths"
            />
          </div>

          <div className="form-group">
            <label htmlFor="assign-description">Short Summary / Description</label>
            <input
              id="assign-description"
              type="text"
              maxLength={500}
              className="input-field"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Brief overview shown on assignment cards and listings..."
            />
          </div>

          <div className="form-group">
            <label htmlFor="assign-instructions">Detailed Instructions *</label>
            <textarea
              id="assign-instructions"
              rows={5}
              required
              className="input-field"
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
              placeholder="Provide clear deliverables, grading criteria, and submission instructions..."
            />
          </div>

          {/* Schedule & Grading */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: '1rem' }}>
            <div className="form-group">
              <label htmlFor="assign-due">Due Date &amp; Time *</label>
              <input
                id="assign-due"
                type="datetime-local"
                required
                className="input-field"
                value={dueAt}
                onChange={(e) => setDueAt(e.target.value)}
              />
            </div>

            <div className="form-group">
              <label htmlFor="assign-max-score">Maximum Marks *</label>
              <input
                id="assign-max-score"
                type="number"
                min="1"
                required
                className="input-field"
                value={maxScore}
                onChange={(e) => setMaxScore(e.target.value)}
              />
            </div>

            <div className="form-group">
              <label htmlFor="assign-passing-score">Passing Marks (Optional)</label>
              <input
                id="assign-passing-score"
                type="number"
                min="0"
                max={maxScore || undefined}
                className="input-field"
                value={passingScore}
                onChange={(e) => setPassingScore(e.target.value)}
                placeholder="e.g., 40"
              />
            </div>

            <div className="form-group">
              <label htmlFor="assign-submission-type">Submission Type</label>
              <select
                id="assign-submission-type"
                className="input-field"
                value={submissionType}
                onChange={(e) => setSubmissionType(e.target.value)}
              >
                <option value="text_or_file">Text Response or File URL</option>
                <option value="text">Text Response Only</option>
                <option value="file_url">External File / Document Link</option>
                <option value="code_link">Git / Code Repository Link</option>
              </select>
            </div>
          </div>

          {/* Target Audience */}
          <div style={{ padding: '1rem', borderRadius: '10px', border: '1px solid var(--border-color)' }}>
            <div className="form-group" style={{ marginBottom: '0.75rem' }}>
              <label htmlFor="assign-audience-mode">Target Audience *</label>
              <select
                id="assign-audience-mode"
                className="input-field"
                value={audienceMode}
                onChange={(e) => setAudienceMode(e.target.value)}
              >
                <option value="ALL_ENROLLED">
                  All Enrolled Students ({activeCourse?.studentCount ?? 0} eligible)
                </option>
                <option value="BATCH">Specific Class / Batch / Student Group</option>
                <option value="SPECIFIC_STUDENTS">Select Specific Students</option>
              </select>
            </div>

            {audienceMode === 'BATCH' && (
              <div className="form-group">
                <label htmlFor="assign-batch">Class / Batch / Group Name *</label>
                <input
                  id="assign-batch"
                  type="text"
                  list="available-batches"
                  className="input-field"
                  value={batchName}
                  onChange={(e) => setBatchName(e.target.value)}
                  placeholder="e.g., CSE-2026-A or Batch-1"
                />
                <datalist id="available-batches">
                  {(activeCourse?.batches || []).map((b) => (
                    <option key={b} value={b} />
                  ))}
                </datalist>
              </div>
            )}

            {audienceMode === 'SPECIFIC_STUDENTS' && (
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap', marginBottom: '0.5rem' }}>
                  <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                    Select eligible students enrolled in <strong>{activeCourse?.title}</strong> ({selectedStudentIds.length} selected):
                  </div>
                  {(activeCourse?.students || []).length > 0 && (
                    <input
                      type="search"
                      className="input-field"
                      style={{ maxWidth: '240px', padding: '0.35rem 0.65rem', fontSize: '0.82rem' }}
                      placeholder="Filter students"
                      value={studentSearch}
                      onChange={(e) => setStudentSearch(e.target.value)}
                      aria-label="Filter enrolled students"
                    />
                  )}
                </div>
                {(activeCourse?.students || []).length === 0 ? (
                  <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)', margin: 0 }}>
                    No eligible students are currently enrolled in this course.
                  </p>
                ) : (
                  <div style={{ maxHeight: '180px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                    {activeCourse.students
                      .filter((stu) => {
                        const q = studentSearch.trim().toLowerCase();
                        if (!q) return true;
                        return `${stu.name || ''} ${stu.email || ''} ${stu.batch || ''}`.toLowerCase().includes(q);
                      })
                      .map((stu) => (
                      <label
                        key={stu.userId}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '0.5rem',
                          fontSize: '0.85rem',
                          cursor: 'pointer'
                        }}
                      >
                        <input
                          type="checkbox"
                          checked={selectedStudentIds.includes(stu.userId)}
                          onChange={() => toggleStudentSelection(stu.userId)}
                        />
                        <span>
                          <strong>{stu.name}</strong> ({stu.email})
                          {stu.batch ? ` • ${stu.batch}` : ''}
                        </span>
                      </label>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Reference Materials / Attachments (Collapsible) */}
          <details
            style={{
              padding: '0.85rem 1rem',
              borderRadius: '10px',
              border: '1px solid var(--border-color)'
            }}
          >
            <summary style={{ cursor: 'pointer', fontWeight: 600, fontSize: '0.92rem' }}>
              Advanced Options &amp; Reference Materials ({attachments.length})
            </summary>
            <div style={{ marginTop: '0.85rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
                <span style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                  Attach external rubrics, starter links, or reference documents.
                </span>
                <button type="button" className="btn-outline-sm" onClick={handleAddAttachment}>
                  + Add Link
                </button>
              </div>
              {attachments.map((att, idx) => (
                <div
                  key={idx}
                  style={{
                    display: 'grid',
                    gridTemplateColumns: '1fr 1.5fr auto',
                    gap: '0.5rem',
                    marginBottom: '0.5rem',
                    alignItems: 'center'
                  }}
                >
                  <input
                    type="text"
                    className="input-field"
                    placeholder="Material title (e.g., Rubric PDF)"
                    value={att.title}
                    onChange={(e) => handleAttachmentChange(idx, 'title', e.target.value)}
                  />
                  <input
                    type="url"
                    className="input-field"
                    placeholder="https://..."
                    value={att.url}
                    onChange={(e) => handleAttachmentChange(idx, 'url', e.target.value)}
                  />
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={() => handleRemoveAttachment(idx)}
                    aria-label="Remove attachment"
                  >
                    <X size={16} strokeWidth={1.5} />
                  </button>
                </div>
              ))}
            </div>
          </details>

          {/* Actions */}
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', flexWrap: 'wrap', paddingTop: '0.5rem' }}>
            <button
              type="button"
              className="btn-secondary"
              disabled={submitting}
              onClick={() => submitWithStatus('draft')}
              data-testid="save-draft-assignment-btn"
            >
              {submitting ? 'Saving...' : 'Save as Draft'}
            </button>
            {context?.canPublish !== false && (
              <button
                type="submit"
                className="btn-primary"
                disabled={submitting}
                data-testid="publish-assignment-btn"
              >
                {submitting ? 'Publishing...' : 'Publish & Notify Students'}
              </button>
            )}
          </div>
        </form>
      )}
    </div>
  );
};

export default AssignmentCreatePage;
