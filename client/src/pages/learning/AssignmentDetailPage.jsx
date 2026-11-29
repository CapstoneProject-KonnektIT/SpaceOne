import { useState, useEffect } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { learningAPI } from '../../services/api';

const toLocalDateTimeInput = (isoString) => {
  if (!isoString) return '';
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

const AssignmentDetailPage = () => {
  const { assignmentId } = useParams();
  const navigate = useNavigate();

  const [assignment, setAssignment] = useState(null);
  const [submissions, setSubmissions] = useState([]);
  const [mySubmission, setMySubmission] = useState(null);
  const [content, setContent] = useState('');
  const [fileUrl, setFileUrl] = useState('');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);
  const [successMsg, setSuccessMsg] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);

  // Manager edit & lifecycle state
  const [editing, setEditing] = useState(false);
  const [editDueAt, setEditDueAt] = useState('');
  const [editInstructions, setEditInstructions] = useState('');
  const [actionBusy, setActionBusy] = useState(false);

  // Instructor grading state
  const [selectedSubId, setSelectedSubId] = useState(null);
  const [gradeScore, setGradeScore] = useState('');
  const [gradeFeedback, setGradeFeedback] = useState('');
  const [grading, setGrading] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        setLoading(true);
        setError(null);

        const detailRes = await learningAPI.getAssignment(assignmentId);
        if (!cancelled && detailRes.success && detailRes.data) {
          const ass = detailRes.data;
          setAssignment(ass);
          setEditDueAt(toLocalDateTimeInput(ass.dueAt));
          setEditInstructions(ass.instructions || '');
          if (ass.mySubmission) {
            setMySubmission(ass.mySubmission);
            setContent(ass.mySubmission.content || '');
            setFileUrl(ass.mySubmission.fileUrl || '');
          } else {
            setMySubmission(null);
          }

          if (ass.canManage) {
            try {
              const subsRes = await learningAPI.getAssignmentSubmissions(assignmentId);
              if (!cancelled && subsRes.success) {
                setSubmissions(subsRes.data || []);
              }
            } catch {
              if (!cancelled) setSubmissions([]);
            }
          } else {
            setSubmissions([]);
          }
        }
      } catch (err) {
        if (!cancelled) {
          setError(err.message || 'Failed to load assignment');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [assignmentId, reloadKey]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      setSubmitting(true);
      setError(null);
      setSuccessMsg(null);

      const res = await learningAPI.submitAssignment(assignmentId, {
        content,
        fileUrl
      });

      if (res.success) {
        setSuccessMsg('Assignment submitted successfully!');
        setMySubmission(res.data);
      }
    } catch (err) {
      setError(err.message || 'Submission failed');
    } finally {
      setSubmitting(false);
    }
  };

  const handlePublish = async () => {
    setActionBusy(true);
    setError(null);
    setSuccessMsg(null);
    try {
      const res = await learningAPI.publishAssignment(assignmentId);
      const count = res.meta?.notificationSummary?.createdCount ?? 0;
      setSuccessMsg(`Assignment published. ${count} student notifications dispatched.`);
      setReloadKey((k) => k + 1);
    } catch (err) {
      setError(err.message || 'Failed to publish assignment');
    } finally {
      setActionBusy(false);
    }
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    setActionBusy(true);
    setError(null);
    setSuccessMsg(null);
    try {
      await learningAPI.updateAssignment(assignmentId, {
        dueAt: editDueAt ? new Date(editDueAt).toISOString() : undefined,
        instructions: editInstructions
      });
      setSuccessMsg('Assignment updated. Eligible students have been notified of significant changes.');
      setEditing(false);
      setReloadKey((k) => k + 1);
    } catch (err) {
      setError(err.message || 'Failed to update assignment');
    } finally {
      setActionBusy(false);
    }
  };

  const handleCancelAssignment = async () => {
    setActionBusy(true);
    setError(null);
    setSuccessMsg(null);
    try {
      await learningAPI.updateAssignment(assignmentId, { status: 'cancelled' });
      setSuccessMsg('Assignment cancelled and affected students notified.');
      setReloadKey((k) => k + 1);
    } catch (err) {
      setError(err.message || 'Failed to cancel assignment');
    } finally {
      setActionBusy(false);
    }
  };

  const handleDeleteAssignment = async () => {
    setActionBusy(true);
    setError(null);
    try {
      const res = await learningAPI.deleteAssignment(assignmentId, {
        reason: 'Removed from assignment detail view'
      });
      if (res.data?.deletionMode === 'hard') {
        navigate(assignment?.courseId?._id ? `/courses/${assignment.courseId._id}` : '/courses');
      } else {
        setSuccessMsg('Assignment archived to preserve existing student submissions.');
        setReloadKey((k) => k + 1);
      }
    } catch (err) {
      setError(err.message || 'Failed to delete assignment');
    } finally {
      setActionBusy(false);
    }
  };

  const handleGrade = async (e) => {
    e.preventDefault();
    if (!selectedSubId) return;

    try {
      setGrading(true);
      const res = await learningAPI.gradeSubmission(selectedSubId, {
        score: Number(gradeScore),
        feedback: gradeFeedback
      });

      if (res.success) {
        setSelectedSubId(null);
        setGradeScore('');
        setGradeFeedback('');
        setReloadKey((k) => k + 1);
      }
    } catch (err) {
      setError(`Grading failed: ${err.message}`);
    } finally {
      setGrading(false);
    }
  };

  if (loading) {
    return (
      <div className="loading-state">
        <div className="spinner"></div>
        <p>Loading assignment...</p>
      </div>
    );
  }

  if (!assignment) {
    return (
      <div className="assignment-page-container">
        <Link to="/courses" className="back-link">← Back to Courses</Link>
        <div className="banner banner-error">{error || 'Assignment not found or access denied.'}</div>
      </div>
    );
  }

  const courseObj = assignment.courseId;
  const canSubmit = assignment.status === 'published' && !assignment.canManage;

  return (
    <div className="assignment-page-container">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem', flexWrap: 'wrap', gap: '0.5rem' }}>
        <Link
          to={courseObj?._id ? `/courses/${courseObj._id}` : '/courses'}
          className="back-link"
          style={{ margin: 0 }}
        >
          ← Back to {courseObj?.title || 'Courses'}
        </Link>

        {assignment.canManage && (
          <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap' }}>
            {assignment.status === 'draft' && (
              <button
                type="button"
                className="btn-primary"
                disabled={actionBusy}
                onClick={handlePublish}
              >
                Publish &amp; Notify Students
              </button>
            )}
            <button
              type="button"
              className="btn-secondary"
              disabled={actionBusy}
              onClick={() => setEditing((v) => !v)}
            >
              {editing ? 'Close Edit' : 'Edit Due Date / Instructions'}
            </button>
            {assignment.status === 'published' && (
              <button
                type="button"
                className="btn-secondary"
                disabled={actionBusy}
                onClick={handleCancelAssignment}
              >
                Cancel Assignment
              </button>
            )}
            {assignment.status !== 'archived' && (
              <button
                type="button"
                className="btn-secondary"
                disabled={actionBusy}
                onClick={handleDeleteAssignment}
              >
                Delete
              </button>
            )}
          </div>
        )}
      </div>

      {error && <div className="banner banner-error">{error}</div>}
      {successMsg && <div className="banner banner-success">{successMsg}</div>}

      <div className="assignment-details-card">
        <div className="assignment-header-row" style={{ marginBottom: '1rem' }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap', marginBottom: '0.35rem' }}>
              <span className="badge badge-score">{String(assignment.status || 'published').toUpperCase()}</span>
              <span className="badge">Max Marks: {assignment.maxScore}</span>
              {assignment.passingScore !== null && assignment.passingScore !== undefined && (
                <span className="badge">Passing: {assignment.passingScore}</span>
              )}
              {assignment.institutionId?.name && (
                <span className="badge">{assignment.institutionId.name}</span>
              )}
            </div>
            <h2 style={{ margin: '0.25rem 0' }}>{assignment.title}</h2>
            <p className="assignment-subtitle" style={{ margin: 0 }}>
              Course: <strong>{courseObj?.title || 'Course'}</strong>
              {assignment.createdBy?.name ? ` • Created by ${assignment.createdBy.name}` : ''}
              {assignment.dueAt ? ` • Due ${new Date(assignment.dueAt).toLocaleString()}` : ''}
            </p>
          </div>
        </div>

        {assignment.description && (
          <p style={{ margin: '0 0 0.85rem', color: 'var(--text-muted)' }}>{assignment.description}</p>
        )}

        <div style={{ padding: '1rem', borderRadius: '10px', border: '1px solid var(--border-color)', marginBottom: '1.25rem', whiteSpace: 'pre-wrap' }}>
          <strong style={{ display: 'block', marginBottom: '0.4rem' }}>Instructions</strong>
          {assignment.instructions}
        </div>

        {Array.isArray(assignment.attachments) && assignment.attachments.length > 0 && (
          <div style={{ marginBottom: '1.25rem' }}>
            <strong style={{ display: 'block', marginBottom: '0.4rem' }}>Reference Materials</strong>
            <ul style={{ margin: 0, paddingLeft: '1.2rem' }}>
              {assignment.attachments.map((att, idx) => (
                <li key={idx}>
                  <a href={att.url} target="_blank" rel="noopener noreferrer">
                    {att.title || att.url}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Quick Manager Edit Form */}
        {assignment.canManage && editing && (
          <form
            onSubmit={handleSaveEdit}
            style={{
              padding: '1rem',
              borderRadius: '10px',
              border: '1px solid var(--border-color)',
              marginBottom: '1.25rem',
              display: 'flex',
              flexDirection: 'column',
              gap: '0.85rem'
            }}
          >
            <h3 style={{ margin: 0 }}>Update Assignment</h3>
            <div className="form-group">
              <label>Due Date &amp; Time</label>
              <input
                type="datetime-local"
                className="input-field"
                required
                value={editDueAt}
                onChange={(e) => setEditDueAt(e.target.value)}
              />
            </div>
            <div className="form-group">
              <label>Instructions</label>
              <textarea
                rows="4"
                className="input-field"
                required
                value={editInstructions}
                onChange={(e) => setEditInstructions(e.target.value)}
              />
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
              <button type="button" className="btn-secondary" onClick={() => setEditing(false)}>
                Cancel
              </button>
              <button type="submit" className="btn-primary" disabled={actionBusy}>
                {actionBusy ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </form>
        )}

        {/* Learner Submission Form */}
        {!assignment.canManage && (
          <div className="submission-section">
            <h3>Your Submission</h3>
            {mySubmission?.grade && (
              <div className="grade-result-card">
                <h4>
                  Grade Awarded: {mySubmission.grade.score} / {assignment.maxScore} Points
                </h4>
                <p>Feedback: {mySubmission.grade.feedback || 'No comments provided.'}</p>
              </div>
            )}

            {assignment.status !== 'published' ? (
              <div className="banner banner-error">
                This assignment is currently <strong>{assignment.status}</strong> and is not accepting new submissions.
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="submission-form">
                {assignment.submissionType !== 'file_url' && assignment.submissionType !== 'code_link' && (
                  <div className="form-group">
                    <label>Response Content / Solution {assignment.submissionType === 'text' ? '*' : ''}</label>
                    <textarea
                      rows="6"
                      required={assignment.submissionType === 'text'}
                      value={content}
                      onChange={(e) => setContent(e.target.value)}
                      placeholder="Write your assignment solution, code, or essay here..."
                      className="input-field"
                    ></textarea>
                  </div>
                )}

                {assignment.submissionType !== 'text' && (
                  <div className="form-group">
                    <label>
                      {assignment.submissionType === 'code_link'
                        ? 'Git / Code Repository Link *'
                        : 'External File / Document URL'}
                    </label>
                    <input
                      type="url"
                      required={assignment.submissionType === 'file_url' || assignment.submissionType === 'code_link'}
                      value={fileUrl}
                      onChange={(e) => setFileUrl(e.target.value)}
                      placeholder="https://github.com/... or cloud document link"
                      className="input-field"
                    />
                  </div>
                )}

                {canSubmit && (
                  <button type="submit" disabled={submitting} className="btn-primary">
                    {submitting
                      ? 'Submitting...'
                      : mySubmission
                      ? 'Update Submission'
                      : 'Upload & Submit Solution'}
                  </button>
                )}
              </form>
            )}
          </div>
        )}

        {/* Instructor View: Student Submissions */}
        {assignment.canManage && (
          <div className="instructor-submissions-section">
            <h3>Student Submissions ({submissions.length})</h3>
            {submissions.length === 0 ? (
              <p style={{ color: 'var(--text-muted)' }}>No student submissions yet.</p>
            ) : (
              <div className="submissions-table-wrapper">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Student</th>
                      <th>Submitted At</th>
                      <th>Content Snippet</th>
                      <th>Grade</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {submissions.map((sub) => (
                      <tr key={sub._id}>
                        <td>
                          <strong>{sub.userId?.name || 'Student'}</strong>
                          <div className="subtext">{sub.userId?.email}</div>
                        </td>
                        <td>{new Date(sub.submittedAt).toLocaleString()}</td>
                        <td>
                          {sub.content ? `${sub.content.slice(0, 50)}...` : ''}
                          {sub.fileUrl && (
                            <div>
                              <a href={sub.fileUrl} target="_blank" rel="noopener noreferrer">
                                File Link
                              </a>
                            </div>
                          )}
                        </td>
                        <td>
                          {sub.grade ? (
                            <span className="badge badge-success">
                              {sub.grade.score} / {assignment.maxScore} pts
                            </span>
                          ) : (
                            <span className="badge badge-warning">Ungraded</span>
                          )}
                        </td>
                        <td>
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedSubId(sub._id);
                              setGradeScore(sub.grade?.score ?? '');
                              setGradeFeedback(sub.grade?.feedback || '');
                            }}
                            className="btn-outline-sm"
                          >
                            Grade / Feedback
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* Modal: Grade Submission */}
        {selectedSubId && (
          <div className="modal-backdrop">
            <div className="modal-card">
              <h3>Grade Student Submission</h3>
              <form onSubmit={handleGrade}>
                <div className="form-group">
                  <label>Score (0 - {assignment.maxScore}) *</label>
                  <input
                    type="number"
                    min="0"
                    max={assignment.maxScore}
                    required
                    value={gradeScore}
                    onChange={(e) => setGradeScore(e.target.value)}
                    className="input-field"
                  />
                </div>
                <div className="form-group">
                  <label>Feedback &amp; Comments</label>
                  <textarea
                    rows="3"
                    value={gradeFeedback}
                    onChange={(e) => setGradeFeedback(e.target.value)}
                    placeholder="Provide constructive feedback..."
                    className="input-field"
                  ></textarea>
                </div>
                <div className="modal-actions">
                  <button
                    type="button"
                    onClick={() => setSelectedSubId(null)}
                    className="btn-secondary"
                  >
                    Cancel
                  </button>
                  <button type="submit" disabled={grading} className="btn-primary">
                    {grading ? 'Saving...' : 'Submit Grade'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default AssignmentDetailPage;
