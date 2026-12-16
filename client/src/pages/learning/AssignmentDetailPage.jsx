import { useState, useEffect } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { X } from 'lucide-react';
import { aiAPI, learningAPI } from '../../services/api';
import { useRole } from '../../hooks/useRole';
import { isSafeExternalUrl } from '../../utils/codingProfileLinks';
import ConfirmDialog from '../../components/ui/ConfirmDialog';
import StatusBadge from '../../components/ui/StatusBadge';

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
  const { isPlatformSupport } = useRole();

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
  const [confirmAction, setConfirmAction] = useState(null); // 'cancel' | 'delete' | null

  // Instructor full submission review & grading modal state
  const [selectedSubmission, setSelectedSubmission] = useState(null);
  const [gradeScore, setGradeScore] = useState('');
  const [gradeFeedback, setGradeFeedback] = useState('');
  const [grading, setGrading] = useState(false);
  const [aiFeedbackBusy, setAiFeedbackBusy] = useState(false);
  const [aiFeedbackDraft, setAiFeedbackDraft] = useState(null);
  const [aiFeedbackErr, setAiFeedbackErr] = useState('');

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
        setSuccessMsg('Assignment submitted successfully.');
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

  const handleRetryNotifications = async () => {
    setActionBusy(true);
    setError(null);
    setSuccessMsg(null);
    try {
      const res = await learningAPI.retryAssignmentNotifications(assignmentId);
      const created = res.data?.createdCount ?? 0;
      setSuccessMsg(`Notification retry completed (${created} delivered).`);
      setReloadKey((k) => k + 1);
    } catch (err) {
      setError(err.message || 'Failed to retry notifications');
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

  const executeConfirmedAction = async () => {
    if (!confirmAction) return;
    setActionBusy(true);
    setError(null);
    setSuccessMsg(null);
    try {
      if (confirmAction === 'cancel') {
        await learningAPI.updateAssignment(assignmentId, { status: 'cancelled' });
        setSuccessMsg('Assignment cancelled and affected students notified.');
        setConfirmAction(null);
        setReloadKey((k) => k + 1);
      } else if (confirmAction === 'delete') {
        const res = await learningAPI.deleteAssignment(assignmentId, {
          reason: 'Removed from assignment detail view'
        });
        setConfirmAction(null);
        if (res.data?.deletionMode === 'hard') {
          navigate(assignment?.courseId?._id ? `/courses/${assignment.courseId._id}` : '/courses');
        } else {
          setSuccessMsg('Assignment archived to preserve existing student submissions.');
          setReloadKey((k) => k + 1);
        }
      }
    } catch (err) {
      setError(err.message || `Failed to ${confirmAction} assignment`);
    } finally {
      setActionBusy(false);
    }
  };

  const openGradeModal = (sub) => {
    setSelectedSubmission(sub);
    setGradeScore(sub.grade?.score ?? '');
    setGradeFeedback(sub.grade?.feedback || '');
  };

  const handleGrade = async (e) => {
    e.preventDefault();
    if (!selectedSubmission) return;

    try {
      setGrading(true);
      const res = await learningAPI.gradeSubmission(selectedSubmission._id, {
        score: Number(gradeScore),
        feedback: gradeFeedback
      });

      if (res.success) {
        setSelectedSubmission(null);
        setGradeScore('');
        setGradeFeedback('');
        setSuccessMsg('Grade and feedback saved.');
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
  const canSubmit = assignment.status === 'published' && !assignment.canManage && !isPlatformSupport;
  const statusLabel = assignment.status
    ? assignment.status.charAt(0).toUpperCase() + assignment.status.slice(1)
    : 'Published';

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
                className="btn btn-primary"
                disabled={actionBusy}
                onClick={handlePublish}
              >
                Publish &amp; Notify Students
              </button>
            )}
            <button
              type="button"
              className="btn btn-secondary"
              disabled={actionBusy}
              onClick={() => setEditing((v) => !v)}
            >
              {editing ? 'Close Edit' : 'Edit Assignment'}
            </button>
            {assignment.status === 'published' && (
              <button
                type="button"
                className="btn btn-secondary"
                disabled={actionBusy}
                onClick={() => setConfirmAction('cancel')}
              >
                Cancel Assignment
              </button>
            )}
            {assignment.status !== 'archived' && (
              <button
                type="button"
                className="btn btn-danger"
                disabled={actionBusy}
                onClick={() => setConfirmAction('delete')}
              >
                Delete
              </button>
            )}
          </div>
        )}
      </div>

      {error && <div className="banner banner-error" role="alert">{error}</div>}
      {successMsg && <div className="banner banner-success" role="status">{successMsg}</div>}

      {assignment.canManage && assignment.notificationState?.pendingRetry && (
        <div
          className="alert alert-warning"
          style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap', marginBottom: '1rem' }}
        >
          <span>Some student notifications are pending delivery retry.</span>
          <button
            type="button"
            className="btn btn-secondary"
            disabled={actionBusy}
            onClick={handleRetryNotifications}
          >
            Retry Notifications
          </button>
        </div>
      )}

      <div className="assignment-details-card">
        <div className="assignment-header-row" style={{ marginBottom: '1rem' }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap', marginBottom: '0.35rem' }}>
              <StatusBadge
                tone={
                  assignment.status === 'published'
                    ? 'success'
                    : assignment.status === 'cancelled'
                    ? 'error'
                    : 'warning'
                }
                icon={false}
              >
                {statusLabel}
              </StatusBadge>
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
          <p style={{ margin: '0 0 0.85rem', color: 'var(--color-text-secondary)' }}>{assignment.description}</p>
        )}

        <div style={{ padding: '1rem', borderRadius: '10px', border: '1px solid var(--color-border)', marginBottom: '1.25rem', whiteSpace: 'pre-wrap' }}>
          <strong style={{ display: 'block', marginBottom: '0.4rem' }}>Instructions</strong>
          {assignment.instructions}
        </div>

        {Array.isArray(assignment.attachments) && assignment.attachments.length > 0 && (
          <div style={{ marginBottom: '1.25rem' }}>
            <strong style={{ display: 'block', marginBottom: '0.4rem' }}>Reference Materials</strong>
            <ul style={{ margin: 0, paddingLeft: '1.2rem' }}>
              {assignment.attachments.map((att, idx) => (
                <li key={idx}>
                  {isSafeExternalUrl(att.url) ? (
                    <a href={att.url} target="_blank" rel="noopener noreferrer">
                      {att.title || att.url}
                    </a>
                  ) : (
                    <span>{att.title || att.url}</span>
                  )}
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
              border: '1px solid var(--color-border)',
              marginBottom: '1.25rem',
              display: 'flex',
              flexDirection: 'column',
              gap: '0.85rem'
            }}
          >
            <h3 style={{ margin: 0 }}>Update Assignment</h3>
            <div className="form-group">
              <label htmlFor="edit-ass-due">Due Date &amp; Time</label>
              <input
                id="edit-ass-due"
                type="datetime-local"
                className="input-field"
                required
                value={editDueAt}
                onChange={(e) => setEditDueAt(e.target.value)}
              />
            </div>
            <div className="form-group">
              <label htmlFor="edit-ass-inst">Instructions</label>
              <textarea
                id="edit-ass-inst"
                rows="4"
                className="input-field"
                required
                value={editInstructions}
                onChange={(e) => setEditInstructions(e.target.value)}
              />
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
              <button type="button" className="btn btn-secondary" onClick={() => setEditing(false)}>
                Cancel
              </button>
              <button type="submit" className="btn btn-primary" disabled={actionBusy}>
                {actionBusy ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </form>
        )}

        {/* Learner Submission Form (hidden for read-only Platform Support) */}
        {!assignment.canManage && !isPlatformSupport && (
          <div className="submission-section">
            <h3>Your Submission</h3>
            {mySubmission?.submittedAt && (
              <p style={{ margin: '0 0 0.75rem', fontSize: '0.82rem', color: 'var(--color-text-muted)' }}>
                Last submitted on {new Date(mySubmission.submittedAt).toLocaleString()}
              </p>
            )}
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
                This assignment is currently <strong>{statusLabel}</strong> and is not accepting new submissions.
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="submission-form">
                {assignment.submissionType !== 'file_url' && assignment.submissionType !== 'code_link' && (
                  <div className="form-group">
                    <label htmlFor="sub-content">
                      Response Content / Solution {assignment.submissionType === 'text' ? '*' : ''}
                    </label>
                    <textarea
                      id="sub-content"
                      rows="6"
                      required={assignment.submissionType === 'text'}
                      value={content}
                      onChange={(e) => setContent(e.target.value)}
                      placeholder="Write your assignment solution, code, or essay here..."
                      className="input-field"
                    />
                  </div>
                )}

                {assignment.submissionType !== 'text' && (
                  <div className="form-group">
                    <label htmlFor="sub-url">
                      {assignment.submissionType === 'code_link'
                        ? 'Git / Code Repository Link *'
                        : 'External File / Document URL'}
                    </label>
                    <input
                      id="sub-url"
                      type="url"
                      required={assignment.submissionType === 'file_url' || assignment.submissionType === 'code_link'}
                      value={fileUrl}
                      onChange={(e) => setFileUrl(e.target.value)}
                      placeholder="https://example.com/submission"
                      className="input-field"
                    />
                  </div>
                )}

                {canSubmit && (
                  <button type="submit" disabled={submitting} className="btn btn-primary">
                    {submitting
                      ? 'Submitting...'
                      : mySubmission
                      ? 'Update Submission'
                      : 'Submit Solution'}
                  </button>
                )}
              </form>
            )}
          </div>
        )}

        {/* Read-Only Notice for Platform Support without Management Access */}
        {!assignment.canManage && isPlatformSupport && (
          <div style={{ fontSize: '0.84rem', color: 'var(--color-text-muted)', paddingTop: '0.5rem' }}>
            Read-only view. Support accounts cannot submit student work on this assignment.
          </div>
        )}

        {/* Instructor View: Student Submissions */}
        {assignment.canManage && (
          <div className="instructor-submissions-section">
            <h3>Student Submissions ({submissions.length})</h3>
            {submissions.length === 0 ? (
              <p style={{ color: 'var(--color-text-muted)' }}>No student submissions yet.</p>
            ) : (
              <div className="submissions-table-wrapper">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Student</th>
                      <th>Submitted</th>
                      <th>Preview</th>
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
                          {sub.content
                            ? `${sub.content.slice(0, 80)}${sub.content.length > 80 ? '...' : ''}`
                            : '—'}
                          {sub.fileUrl && isSafeExternalUrl(sub.fileUrl) && (
                            <div>
                              <a href={sub.fileUrl} target="_blank" rel="noopener noreferrer">
                                Open attachment ↗
                              </a>
                            </div>
                          )}
                        </td>
                        <td>
                          {sub.grade ? (
                            <StatusBadge tone="success" icon={false}>
                              {sub.grade.score} / {assignment.maxScore} pts
                            </StatusBadge>
                          ) : (
                            <StatusBadge tone="warning" icon={false}>Ungraded</StatusBadge>
                          )}
                        </td>
                        <td>
                          <button
                            type="button"
                            onClick={() => openGradeModal(sub)}
                            className="btn btn-secondary"
                            style={{ padding: '0.35rem 0.72rem', fontSize: '0.8rem' }}
                          >
                            Review &amp; Grade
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
      </div>

      {/* Full Review & Grade Modal (displays complete student submission before grading) */}
      {selectedSubmission && (
        <div
          className="so-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="grade-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget && !grading) setSelectedSubmission(null);
          }}
        >
          <div className="so-modal-card" style={{ maxWidth: '640px', maxHeight: '90vh', overflowY: 'auto' }}>
            <div className="so-modal-header">
              <div>
                <h3 id="grade-modal-title" style={{ margin: 0, fontSize: '1.05rem', fontWeight: 600 }}>
                  Review &amp; Grade Submission
                </h3>
                <p style={{ margin: '0.2rem 0 0', fontSize: '0.82rem', color: 'var(--color-text-secondary)' }}>
                  {selectedSubmission.userId?.name || 'Student'} ({selectedSubmission.userId?.email || '—'}) • Submitted{' '}
                  {new Date(selectedSubmission.submittedAt).toLocaleString()}
                </p>
              </div>
              <button
                type="button"
                className="so-modal-close"
                onClick={() => setSelectedSubmission(null)}
                disabled={grading}
                aria-label="Close modal"
              >
                <X size={16} strokeWidth={1.5} />
              </button>
            </div>

            {/* Complete Student Submission Content */}
            <div
              style={{
                padding: '0.9rem 1rem',
                borderRadius: 'var(--radius-md)',
                border: '1px solid var(--color-border)',
                background: 'var(--color-bg)',
                marginBottom: '1rem'
              }}
            >
              <div style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--color-text-muted)', marginBottom: '0.45rem', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                Student Response
              </div>
              {selectedSubmission.content ? (
                <div
                  style={{
                    whiteSpace: 'pre-wrap',
                    wordBreak: 'break-word',
                    fontSize: '0.88rem',
                    lineHeight: 1.55,
                    maxHeight: '260px',
                    overflowY: 'auto',
                    color: 'var(--color-text-primary)'
                  }}
                >
                  {selectedSubmission.content}
                </div>
              ) : (
                <p style={{ margin: 0, fontSize: '0.85rem', color: 'var(--color-text-muted)' }}>
                  No written response text provided.
                </p>
              )}

              {selectedSubmission.fileUrl && (
                <div style={{ marginTop: '0.75rem', paddingTop: '0.65rem', borderTop: '1px solid var(--color-border-subtle)' }}>
                  <span style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--color-text-muted)', marginRight: '0.45rem' }}>
                    Attached Link:
                  </span>
                  {isSafeExternalUrl(selectedSubmission.fileUrl) ? (
                    <a
                      href={selectedSubmission.fileUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      style={{ fontSize: '0.84rem', wordBreak: 'break-all' }}
                    >
                      {selectedSubmission.fileUrl} ↗
                    </a>
                  ) : (
                    <span style={{ fontSize: '0.84rem' }}>{selectedSubmission.fileUrl}</span>
                  )}
                </div>
              )}
            </div>

            <form onSubmit={handleGrade} className="profile-form">
              <div className="form-group">
                <label htmlFor="grade-score-input">Score (0 - {assignment.maxScore}) *</label>
                <input
                  id="grade-score-input"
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
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                  <label htmlFor="grade-feedback-input">Feedback &amp; Comments</label>
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    disabled={aiFeedbackBusy}
                    onClick={async () => {
                      if (!selectedSubmission?._id) return;
                      setAiFeedbackBusy(true);
                      setAiFeedbackErr('');
                      try {
                        const res = await aiAPI.teacherAssignmentFeedback({ submissionId: selectedSubmission._id });
                        setAiFeedbackDraft(res.data || null);
                      } catch (err) {
                        setAiFeedbackErr(err.message || 'Unable to draft advisory feedback.');
                      } finally {
                        setAiFeedbackBusy(false);
                      }
                    }}
                  >
                    {aiFeedbackBusy ? 'Drafting AI Feedback...' : 'Draft Advisory AI Feedback'}
                  </button>
                </div>
                {aiFeedbackErr && (
                  <div style={{ fontSize: '0.8rem', color: 'var(--color-danger)', marginTop: '0.25rem' }}>{aiFeedbackErr}</div>
                )}
                {aiFeedbackDraft && (
                  <div style={{ margin: '0.45rem 0', padding: '0.65rem 0.8rem', borderRadius: 8, border: '1px solid var(--color-border)', background: 'var(--color-surface-subtle)', fontSize: '0.8rem' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem', marginBottom: '0.3rem' }}>
                      <strong>Advisory Draft (Official Score Unchanged)</strong>
                      {aiFeedbackDraft.aiInsights?.summary && (
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => setGradeFeedback(aiFeedbackDraft.aiInsights.summary)}
                        >
                          Insert Draft Text
                        </button>
                      )}
                    </div>
                    <p style={{ margin: 0 }}>{aiFeedbackDraft.aiInsights?.summary || aiFeedbackDraft.aiMeta?.notice}</p>
                  </div>
                )}
                <textarea
                  id="grade-feedback-input"
                  rows="3"
                  value={gradeFeedback}
                  onChange={(e) => setGradeFeedback(e.target.value)}
                  placeholder="Provide constructive feedback..."
                  className="input-field"
                />
              </div>
              <div className="so-modal-footer">
                <button
                  type="button"
                  onClick={() => setSelectedSubmission(null)}
                  className="btn btn-secondary"
                  disabled={grading}
                >
                  Cancel
                </button>
                <button type="submit" disabled={grading} className="btn btn-primary">
                  {grading ? 'Saving...' : 'Submit Grade'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Confirmation Dialog for Cancel / Delete Assignment */}
      <ConfirmDialog
        open={Boolean(confirmAction)}
        title={confirmAction === 'delete' ? 'Delete Assignment' : 'Cancel Assignment'}
        message={
          confirmAction === 'delete'
            ? `Delete "${assignment.title}"? If student submissions already exist, the assignment will be safely archived instead of permanently removed.`
            : `Cancel "${assignment.title}"? Affected students will be notified and new submissions will be closed.`
        }
        confirmLabel={confirmAction === 'delete' ? 'Delete Assignment' : 'Cancel Assignment'}
        danger
        loading={actionBusy}
        onConfirm={executeConfirmedAction}
        onCancel={() => setConfirmAction(null)}
      />
    </div>
  );
};

export default AssignmentDetailPage;
