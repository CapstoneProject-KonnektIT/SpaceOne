import { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import { learningAPI } from '../../services/api';
import { useAuth } from '../../context/AuthContext';

const AssignmentDetailPage = () => {
  const { assignmentId } = useParams();
  const { user } = useAuth();

  const [assignment, setAssignment] = useState(null);
  const [submissions, setSubmissions] = useState([]);
  const [mySubmission, setMySubmission] = useState(null);
  const [content, setContent] = useState('');
  const [fileUrl, setFileUrl] = useState('');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);
  const [successMsg, setSuccessMsg] = useState(null);

  // Instructor grading state
  const [selectedSubId, setSelectedSubId] = useState(null);
  const [gradeScore, setGradeScore] = useState('');
  const [gradeFeedback, setGradeFeedback] = useState('');
  const [grading, setGrading] = useState(false);

  const fetchAssignmentData = async () => {
    try {
      setLoading(true);
      setError(null);

      // Check if instructor submissions can be fetched
      try {
        const subsRes = await learningAPI.getAssignmentSubmissions(assignmentId);
        if (subsRes.success) {
          setSubmissions(subsRes.data);
        }
      } catch {
        // Learner view: cannot fetch all submissions
        setSubmissions([]);
      }
    } catch (err) {
      setError(err.message || 'Failed to load assignment');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAssignmentData();
  }, [assignmentId]);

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
        fetchAssignmentData();
      }
    } catch (err) {
      alert(`Grading failed: ${err.message}`);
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

  return (
    <div className="assignment-page-container">
      <Link to="/courses" className="back-link">
        ← Back to Courses
      </Link>

      {error && <div className="banner banner-error">{error}</div>}
      {successMsg && <div className="banner banner-success">{successMsg}</div>}

      <div className="assignment-details-card">
        <div className="assignment-header-row">
          <div>
            <h2>Assignment Submission & Review</h2>
            <p className="assignment-subtitle">ID: {assignmentId}</p>
          </div>
        </div>

        {/* Learner Submission Form */}
        <div className="submission-section">
          <h3>Your Submission</h3>
          {mySubmission?.grade && (
            <div className="grade-result-card">
              <h4>
                Grade Awarded: {mySubmission.grade.score} Points
              </h4>
              <p>Feedback: {mySubmission.grade.feedback || 'No comments provided.'}</p>
            </div>
          )}

          <form onSubmit={handleSubmit} className="submission-form">
            <div className="form-group">
              <label>Response Content / Solution *</label>
              <textarea
                rows="6"
                required
                value={content}
                onChange={(e) => setContent(e.target.value)}
                placeholder="Write your assignment solution, code, or essay here..."
                className="input-field"
              ></textarea>
            </div>

            <div className="form-group">
              <label>External File / Git Repository Link (Optional)</label>
              <input
                type="url"
                value={fileUrl}
                onChange={(e) => setFileUrl(e.target.value)}
                placeholder="https://github.com/... or cloud document link"
                className="input-field"
              />
            </div>

            <button type="submit" disabled={submitting} className="btn-primary">
              {submitting ? 'Submitting...' : 'Upload & Submit Solution'}
            </button>
          </form>
        </div>

        {/* Instructor View: Student Submissions */}
        {submissions.length > 0 && (
          <div className="instructor-submissions-section">
            <h3>Student Submissions ({submissions.length})</h3>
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
                      <td>{sub.content?.slice(0, 50)}...</td>
                      <td>
                        {sub.grade ? (
                          <span className="badge badge-success">
                            {sub.grade.score} pts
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
                            setGradeScore(sub.grade?.score || '');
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
          </div>
        )}

        {/* Modal: Grade Submission */}
        {selectedSubId && (
          <div className="modal-backdrop">
            <div className="modal-card">
              <h3>Grade Student Submission</h3>
              <form onSubmit={handleGrade}>
                <div className="form-group">
                  <label>Score (Points) *</label>
                  <input
                    type="number"
                    min="0"
                    required
                    value={gradeScore}
                    onChange={(e) => setGradeScore(e.target.value)}
                    className="input-field"
                  />
                </div>
                <div className="form-group">
                  <label>Feedback & Comments</label>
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
