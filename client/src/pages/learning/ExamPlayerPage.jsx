import { useState, useEffect, useCallback } from 'react';
import { useParams, Link } from 'react-router-dom';
import { learningAPI } from '../../services/api';

const ExamPlayerPage = () => {
  const { examId } = useParams();

  const [exam, setExam] = useState(null);
  const [attempt, setAttempt] = useState(null);
  const [evaluation, setEvaluation] = useState(null);
  const [answers, setAnswers] = useState({}); // { [questionId]: response }
  const [reviewed, setReviewed] = useState(new Set()); // Set of questionIds marked for review
  const [currentQIndex, setCurrentQIndex] = useState(0);

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [timeLeftSeconds, setTimeLeftSeconds] = useState(null);
  const [error, setError] = useState(null);

  // Load Exam
  useEffect(() => {
    let mounted = true;
    const fetchExam = async () => {
      try {
        setLoading(true);
        setError(null);
        const res = await learningAPI.getExam(examId);
        if (mounted && res.success) {
          setExam(res.data);
        }
      } catch (err) {
        if (mounted) setError(err.message || 'Failed to load exam details');
      } finally {
        if (mounted) setLoading(false);
      }
    };

    fetchExam();
    return () => {
      mounted = false;
    };
  }, [examId]);

  // Flattened questions from all sections
  const questions = [];
  (exam?.sections || []).forEach((sec) => {
    (sec.questionRefs || []).forEach((q) => {
      if (q) questions.push(q);
    });
  });

  const handleSubmit = useCallback(async () => {
    if (!attempt?._id || submitting) return;

    try {
      setSubmitting(true);
      setError(null);

      const answersArray = Object.entries(answers).map(([qId, resp]) => ({
        questionId: qId,
        response: resp
      }));

      const res = await learningAPI.submitExamAttempt(attempt._id, answersArray);
      if (res.success && res.data) {
        setEvaluation(res.data.evaluation);
      }
    } catch (err) {
      setError(err.message || 'Submission failed');
    } finally {
      setSubmitting(false);
    }
  }, [attempt, answers, submitting]);

  // Start attempt
  const handleStartAttempt = async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await learningAPI.startExamAttempt(examId);
      if (res.success && res.data) {
        setAttempt(res.data);

        // Pre-fill existing answers if resuming
        const initialAnswers = {};
        (res.data.answers || []).forEach((ans) => {
          initialAnswers[ans.questionId] = ans.response;
        });
        setAnswers(initialAnswers);
      }
    } catch (err) {
      setError(err.message || 'Could not start exam attempt');
    } finally {
      setLoading(false);
    }
  };

  // Timer countdown
  useEffect(() => {
    if (!attempt?.endsAt || evaluation) return;

    const interval = setInterval(() => {
      const remaining = Math.max(
        0,
        Math.floor((new Date(attempt.endsAt).getTime() - Date.now()) / 1000)
      );
      setTimeLeftSeconds(remaining);

      if (remaining === 0) {
        clearInterval(interval);
        handleSubmit();
      }
    }, 1000);

    return () => clearInterval(interval);
  }, [attempt, evaluation, handleSubmit]);

  const handleSelectOption = (questionId, optionId) => {
    const updated = { ...answers, [questionId]: optionId };
    setAnswers(updated);

    // Save draft answers asynchronously
    if (attempt?._id) {
      const answersArray = Object.entries(updated).map(([qId, resp]) => ({
        questionId: qId,
        response: resp
      }));
      learningAPI.saveDraftAnswers(attempt._id, answersArray).catch(() => {});
    }
  };

  const toggleMarkForReview = (questionId) => {
    setReviewed((prev) => {
      const next = new Set(prev);
      if (next.has(questionId)) {
        next.delete(questionId);
      } else {
        next.add(questionId);
      }
      return next;
    });
  };

  const formatTimer = (seconds) => {
    if (seconds === null) return '--:--';
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  if (loading) {
    return (
      <div className="dash-loading-placeholder">
        <span className="dash-spinner" />
        <p>Initializing assessment environment...</p>
      </div>
    );
  }

  if (error && !exam) {
    return (
      <div className="dash-container">
        <div className="dash-alert-error">{error}</div>
        <Link to="/exams" className="dash-primary-btn" style={{ display: 'inline-block', width: 'fit-content' }}>
          ← Back to Exams
        </Link>
      </div>
    );
  }

  // Pre-attempt start screen
  if (!attempt && !evaluation) {
    return (
      <div className="dash-card-panel" style={{ maxWidth: '640px', margin: '2rem auto' }}>
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem', marginBottom: '1rem' }}>
          <span className="dash-soon-pill">⏱ {exam.durationMinutes} Minutes</span>
          <span className="dash-institution-pill">Passing: {exam.passingPercentage}%</span>
        </div>
        <h1 style={{ fontSize: '1.6rem', margin: '0 0 0.5rem 0', color: '#17152A' }}>{exam.title}</h1>
        <p style={{ color: '#77748B', lineHeight: '1.6', margin: '0 0 1.25rem 0' }}>{exam.description}</p>

        <div style={{ backgroundColor: '#F4F2FC', borderRadius: '12px', padding: '1.25rem', marginBottom: '1.5rem' }}>
          <h4 style={{ margin: '0 0 0.5rem 0', color: '#6338E8' }}>Assessment Instructions:</h4>
          <ul style={{ margin: 0, paddingLeft: '1.25rem', color: '#17152A', lineHeight: '1.7', fontSize: '0.9rem' }}>
            <li>This exam is timed on the server. Your timer starts immediately upon clicking Start.</li>
            <li>Draft answers are saved automatically as you select options.</li>
            <li>You can mark questions for review and return to them anytime before submission.</li>
            <li>When time expires, your answers will be automatically evaluated.</li>
          </ul>
        </div>

        {error && <div className="dash-alert-error" style={{ marginBottom: '1rem' }}>{error}</div>}

        <button
          type="button"
          onClick={handleStartAttempt}
          className="dash-primary-btn"
          style={{ width: '100%', padding: '0.85rem', fontSize: '1rem', cursor: 'pointer', textAlign: 'center' }}
        >
          I am Ready — Start Exam Now
        </button>
      </div>
    );
  }

  // Post-submission Result Screen
  if (evaluation) {
    const isPassed = Boolean(evaluation.passed);
    return (
      <div className="dash-card-panel" style={{ maxWidth: '600px', margin: '2rem auto', textAlign: 'center' }}>
        <div style={{ fontSize: '3rem', marginBottom: '0.5rem' }}>
          {isPassed ? '🏆' : '⚠️'}
        </div>
        <h2 style={{ fontSize: '1.6rem', margin: '0 0 0.5rem 0', color: '#17152A' }}>
          {isPassed ? 'Assessment Passed!' : 'Assessment Not Passed'}
        </h2>
        <p style={{ color: '#77748B', margin: '0 0 1.5rem 0' }}>
          {isPassed
            ? 'Congratulations! You have satisfied the required passing score.'
            : 'You did not achieve the required passing score for this attempt.'}
        </p>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '1rem', marginBottom: '1.5rem' }}>
          <div style={{ background: '#FAFAFD', padding: '1rem', borderRadius: '12px', border: '1px solid #EAEAFF' }}>
            <span style={{ fontSize: '0.78rem', color: '#77748B', display: 'block' }}>Your Score</span>
            <strong style={{ fontSize: '1.4rem', color: '#17152A' }}>{evaluation.totalScore} / {evaluation.maxScore}</strong>
          </div>
          <div style={{ background: '#FAFAFD', padding: '1rem', borderRadius: '12px', border: '1px solid #EAEAFF' }}>
            <span style={{ fontSize: '0.78rem', color: '#77748B', display: 'block' }}>Percentage</span>
            <strong style={{ fontSize: '1.4rem', color: isPassed ? '#22A06B' : '#D9534F' }}>{evaluation.percentage}%</strong>
          </div>
          <div style={{ background: '#FAFAFD', padding: '1rem', borderRadius: '12px', border: '1px solid #EAEAFF' }}>
            <span style={{ fontSize: '0.78rem', color: '#77748B', display: 'block' }}>Required</span>
            <strong style={{ fontSize: '1.4rem', color: '#17152A' }}>{exam.passingPercentage}%</strong>
          </div>
        </div>

        <Link to="/exams" className="dash-primary-btn" style={{ display: 'inline-block' }}>
          Back to Assessments Catalogue
        </Link>
      </div>
    );
  }

  const currentQ = questions[currentQIndex];
  const isReviewed = currentQ ? reviewed.has(currentQ._id) : false;

  return (
    <div className="exam-arena-wrapper">
      {/* Top Header Strip with Real Countdown Timer */}
      <div className="exam-top-strip">
        <div>
          <span className="exam-status-tag">IN PROGRESS</span>
          <h2 className="exam-heading">{exam.title}</h2>
        </div>

        <div className={`exam-timer-pill ${timeLeftSeconds && timeLeftSeconds < 180 ? 'urgent' : ''}`}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <circle cx="12" cy="12" r="10" />
            <polyline points="12 6 12 12 16 14" />
          </svg>
          <span>Time Left: <strong>{formatTimer(timeLeftSeconds)}</strong></span>
        </div>
      </div>

      {error && <div className="dash-alert-error" style={{ marginBottom: '1rem' }}>{error}</div>}

      {/* 2-Column Split: Question Grid Left, Active Question Right */}
      <div className="exam-split-grid">
        {/* Left Column: Question Grid Navigation */}
        <aside className="exam-nav-card">
          <h3 className="exam-nav-title">Question List</h3>

          <div className="exam-q-grid">
            {questions.map((q, idx) => {
              const isAnswered = answers[q._id] !== undefined;
              const isQReviewed = reviewed.has(q._id);
              const isCurrent = idx === currentQIndex;

              let btnClass = 'unanswered';
              if (isQReviewed) {
                btnClass = 'reviewed';
              } else if (isAnswered) {
                btnClass = 'answered';
              }

              return (
                <button
                  key={q._id}
                  type="button"
                  onClick={() => setCurrentQIndex(idx)}
                  className={`exam-q-num-btn ${btnClass} ${isCurrent ? 'current' : ''}`}
                  aria-label={`Jump to question ${idx + 1}`}
                >
                  {idx + 1}
                </button>
              );
            })}
          </div>

          <div className="exam-legend">
            <div className="legend-item">
              <span className="legend-dot answered" />
              <span>Answered</span>
            </div>
            <div className="legend-item">
              <span className="legend-dot reviewed" />
              <span>Marked for Review</span>
            </div>
            <div className="legend-item">
              <span className="legend-dot unanswered" />
              <span>Not Answered</span>
            </div>
          </div>
        </aside>

        {/* Right Column: Question Viewer */}
        <main className="exam-question-card">
          {currentQ ? (
            <div>
              <div className="question-header">
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                  <h3 className="question-meta-title">Question {currentQIndex + 1} of {questions.length}</h3>
                  <span className="question-tag">MCQ</span>
                </div>
                <span className="question-marks-pill">{currentQ.points || 5} Marks</span>
              </div>

              <div className="question-prompt-box">
                <p className="question-text">{currentQ.text || currentQ.prompt}</p>
              </div>

              {/* Options Radio List */}
              <div className="options-list">
                {(currentQ.options || []).map((opt) => {
                  const isSelected = answers[currentQ._id] === opt._id;

                  return (
                    <label
                      key={opt._id}
                      className={`option-card ${isSelected ? 'selected' : ''}`}
                    >
                      <input
                        type="radio"
                        name={`question-${currentQ._id}`}
                        value={opt._id}
                        checked={isSelected}
                        onChange={() => handleSelectOption(currentQ._id, opt._id)}
                        className="option-radio-input"
                      />
                      <span className="option-radio-custom" />
                      <span className="option-text">{opt.text}</span>
                    </label>
                  );
                })}
              </div>

              {/* Mark for Review Checkbox */}
              <div className="review-check-row">
                <label className="review-checkbox-label">
                  <input
                    type="checkbox"
                    checked={isReviewed}
                    onChange={() => toggleMarkForReview(currentQ._id)}
                    className="review-checkbox"
                  />
                  <span>Mark for Review</span>
                </label>
              </div>

              {/* Footer Controls */}
              <div className="question-footer">
                <button
                  type="button"
                  onClick={() => setCurrentQIndex((prev) => Math.max(0, prev - 1))}
                  disabled={currentQIndex === 0}
                  className="prob-secondary-btn"
                >
                  ‹ Previous
                </button>

                <div style={{ display: 'flex', gap: '0.75rem' }}>
                  {currentQIndex < questions.length - 1 ? (
                    <button
                      type="button"
                      onClick={() => setCurrentQIndex((prev) => Math.min(questions.length - 1, prev + 1))}
                      className="dash-primary-btn"
                    >
                      Next ›
                    </button>
                  ) : null}

                  <button
                    type="button"
                    onClick={handleSubmit}
                    disabled={submitting}
                    className="prob-primary-btn"
                    style={{ backgroundColor: '#22A06B', borderColor: '#22A06B' }}
                  >
                    {submitting ? 'Submitting...' : '✓ Submit Exam'}
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <p>No questions found in this assessment.</p>
          )}
        </main>
      </div>
    </div>
  );
};

export default ExamPlayerPage;
