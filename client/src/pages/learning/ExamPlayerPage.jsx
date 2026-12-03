import { useState, useEffect, useCallback } from 'react';
import { useParams, Link } from 'react-router-dom';
import {
  Clock,
  CheckCircle2,
  AlertTriangle,
  Award,
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Flag
} from 'lucide-react';
import { learningAPI } from '../../services/api';
import ConfirmDialog from '../../components/ui/ConfirmDialog';
import LoadingState from '../../components/ui/LoadingState';

const QUESTION_TYPE_LABELS = {
  MCQ: 'Multiple Choice',
  TRUE_FALSE: 'True / False',
  SHORT_ANSWER: 'Short Answer'
};

const ExamPlayerPage = () => {
  const { examId } = useParams();

  const [exam, setExam] = useState(null);
  const [attempt, setAttempt] = useState(null);
  const [evaluation, setEvaluation] = useState(null);
  const [answers, setAnswers] = useState({});
  const [reviewed, setReviewed] = useState(new Set());
  const [currentQIndex, setCurrentQIndex] = useState(0);

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [confirmSubmitOpen, setConfirmSubmitOpen] = useState(false);
  const [timeLeftSeconds, setTimeLeftSeconds] = useState(null);
  const [error, setError] = useState(null);

  // Load Exam definition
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
        response: String(resp ?? '')
      }));

      const res = await learningAPI.submitExamAttempt(attempt._id, answersArray);
      if (res.success && res.data) {
        setEvaluation(res.data.evaluation);
        setConfirmSubmitOpen(false);
      }
    } catch (err) {
      setError(err.message || 'Submission failed');
    } finally {
      setSubmitting(false);
    }
  }, [attempt, answers, submitting]);

  const handleStartAttempt = async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await learningAPI.startExamAttempt(examId);
      if (res.success && res.data) {
        setAttempt(res.data);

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
    if (!attempt?.endsAt || evaluation) return undefined;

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

  // Warn user before leaving active unsubmitted exam attempt
  useEffect(() => {
    if (!attempt || evaluation) return undefined;
    const handleBeforeUnload = (e) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [attempt, evaluation]);

  const handleSelectAnswer = (questionId, value) => {
    const updated = { ...answers, [questionId]: value };
    setAnswers(updated);

    if (attempt?._id) {
      const answersArray = Object.entries(updated).map(([qId, resp]) => ({
        questionId: qId,
        response: String(resp ?? '')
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
    return <LoadingState message="Initializing assessment environment..." />;
  }

  if (error && !exam) {
    return (
      <div className="dash-container">
        <div className="alert-banner alert-error" role="alert" style={{ marginBottom: '1rem' }}>
          {error}
        </div>
        <Link to="/exams" className="btn btn-outline">
          <ArrowLeft size={15} />
          <span>Back to Exams</span>
        </Link>
      </div>
    );
  }

  // Pre-attempt start screen
  if (!attempt && !evaluation) {
    return (
      <div className="card" style={{ maxWidth: 640, margin: '2rem auto', padding: '1.75rem' }}>
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem', marginBottom: '1rem', flexWrap: 'wrap' }}>
          <span className="status-badge status-primary">
            <Clock size={12} />
            <span>{exam.durationMinutes} Minutes</span>
          </span>
          <span className="status-badge status-neutral">Passing: {exam.passingPercentage ?? 50}%</span>
          <span className="status-badge status-neutral">{questions.length} Questions</span>
        </div>

        <h1 style={{ fontSize: '1.5rem', margin: '0 0 0.5rem', color: 'var(--color-text-primary)' }}>
          {exam.title}
        </h1>
        <p style={{ color: 'var(--color-text-secondary)', lineHeight: 1.6, margin: '0 0 1.25rem' }}>
          {exam.description || 'Timed SpaceOne assessment.'}
        </p>

        <div
          style={{
            background: 'var(--color-surface-subtle)',
            border: '1px solid var(--color-border-subtle)',
            borderRadius: '12px',
            padding: '1.15rem 1.25rem',
            marginBottom: '1.5rem'
          }}
        >
          <h4 style={{ margin: '0 0 0.5rem', color: 'var(--color-primary)' }}>
            Assessment Instructions
          </h4>
          <ul style={{ margin: 0, paddingLeft: '1.25rem', color: 'var(--color-text-primary)', lineHeight: 1.7, fontSize: '0.9rem' }}>
            <li>This exam is timed on the server. Your timer starts immediately when you click Start.</li>
            <li>Draft answers save automatically as you work through the questions.</li>
            <li>You can flag questions for review and jump between items anytime before submission.</li>
            <li>When the timer reaches zero, your latest saved answers submit automatically.</li>
          </ul>
        </div>

        {error && (
          <div className="alert-banner alert-error" role="alert" style={{ marginBottom: '1rem' }}>
            {error}
          </div>
        )}

        <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
          <Link to="/exams" className="btn btn-outline">
            Cancel
          </Link>
          <button
            type="button"
            onClick={handleStartAttempt}
            className="btn btn-primary"
            style={{ flex: 1, justifyContent: 'center' }}
          >
            Start Assessment Now
          </button>
        </div>
      </div>
    );
  }

  // Post-submission Result Screen (Stitch exam_results — real evaluation data only)
  if (evaluation) {
    const isPassed = Boolean(evaluation.passed);
    const totalScore = evaluation.totalScore ?? 0;
    const maxScore = evaluation.maxScore ?? 0;
    const percentage = evaluation.percentage ?? 0;
    const answeredCount = Object.values(answers).filter((v) => String(v || '').trim() !== '').length;

    return (
      <div className="card" style={{ maxWidth: 660, margin: '2rem auto', padding: '2rem' }}>
        <div style={{ textAlign: 'center', marginBottom: '1.5rem' }}>
          <div
            style={{
              width: 56,
              height: 56,
              borderRadius: 14,
              background: isPassed ? 'var(--color-success-bg)' : 'var(--color-warning-bg)',
              color: isPassed ? 'var(--color-success)' : 'var(--color-warning)',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              marginBottom: '0.85rem'
            }}
          >
            {isPassed ? <Award size={28} /> : <AlertTriangle size={28} />}
          </div>
          <h1 style={{ fontSize: '1.5rem', margin: '0 0 0.4rem', color: 'var(--color-text-primary)' }}>
            {isPassed ? 'Assessment Passed' : 'Assessment Not Passed'}
          </h1>
          <p style={{ color: 'var(--color-text-secondary)', margin: 0 }}>
            {exam.title} •{' '}
            {isPassed
              ? 'You met the passing score requirement for this attempt.'
              : 'Your score did not reach the passing threshold for this attempt.'}
          </p>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(145px, 1fr))', gap: '0.85rem', marginBottom: '1.5rem' }}>
          <div
            style={{
              background: 'var(--color-surface-subtle)',
              border: '1px solid var(--color-border-subtle)',
              padding: '1rem',
              borderRadius: '12px',
              textAlign: 'center'
            }}
          >
            <span style={{ fontSize: '0.76rem', color: 'var(--color-text-secondary)', display: 'block' }}>
              Total Score
            </span>
            <strong style={{ fontSize: '1.35rem', color: 'var(--color-text-primary)' }}>
              {totalScore} / {maxScore}
            </strong>
          </div>

          <div
            style={{
              background: 'var(--color-surface-subtle)',
              border: '1px solid var(--color-border-subtle)',
              padding: '1rem',
              borderRadius: '12px',
              textAlign: 'center'
            }}
          >
            <span style={{ fontSize: '0.76rem', color: 'var(--color-text-secondary)', display: 'block' }}>
              Percentage
            </span>
            <strong
              style={{
                fontSize: '1.35rem',
                color: isPassed ? 'var(--color-success)' : 'var(--color-error)'
              }}
            >
              {percentage}%
            </strong>
          </div>

          <div
            style={{
              background: 'var(--color-surface-subtle)',
              border: '1px solid var(--color-border-subtle)',
              padding: '1rem',
              borderRadius: '12px',
              textAlign: 'center'
            }}
          >
            <span style={{ fontSize: '0.76rem', color: 'var(--color-text-secondary)', display: 'block' }}>
              Passing Bar
            </span>
            <strong style={{ fontSize: '1.35rem', color: 'var(--color-text-primary)' }}>
              {exam.passingPercentage ?? 50}%
            </strong>
          </div>

          <div
            style={{
              background: 'var(--color-surface-subtle)',
              border: '1px solid var(--color-border-subtle)',
              padding: '1rem',
              borderRadius: '12px',
              textAlign: 'center'
            }}
          >
            <span style={{ fontSize: '0.76rem', color: 'var(--color-text-secondary)', display: 'block' }}>
              Answered
            </span>
            <strong style={{ fontSize: '1.35rem', color: 'var(--color-text-primary)' }}>
              {answeredCount} / {questions.length}
            </strong>
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
          <Link to="/exams" className="btn btn-primary">
            Back to Assessments
          </Link>
          <Link to="/dashboard" className="btn btn-outline">
            Dashboard
          </Link>
        </div>
      </div>
    );
  }

  const currentQ = questions[currentQIndex];
  const isReviewed = currentQ ? reviewed.has(currentQ._id) : false;
  const answeredCount = questions.filter(
    (q) => answers[q._id] !== undefined && String(answers[q._id]).trim() !== ''
  ).length;
  const qType = currentQ?.type || 'MCQ';

  return (
    <div className="exam-arena-wrapper">
      {/* Top Header Strip with Real Countdown Timer */}
      <div className="exam-top-strip">
        <div>
          <span className="exam-status-tag">
            IN PROGRESS • {answeredCount}/{questions.length} ANSWERED
          </span>
          <h2 className="exam-heading">{exam.title}</h2>
        </div>

        <div className={`exam-timer-pill ${timeLeftSeconds !== null && timeLeftSeconds < 180 ? 'urgent' : ''}`}>
          <Clock size={17} />
          <span>
            Time Left: <strong style={{ fontFamily: 'var(--font-mono)' }}>{formatTimer(timeLeftSeconds)}</strong>
          </span>
        </div>
      </div>

      {error && (
        <div className="alert-banner alert-error" role="alert" style={{ marginBottom: '1rem' }}>
          {error}
        </div>
      )}

      {/* 2-Column Split: Question Navigator & Active Question */}
      <div className="exam-split-grid">
        <aside className="exam-nav-card">
          <h3 className="exam-nav-title">Question Navigator</h3>

          <div className="exam-q-grid">
            {questions.map((q, idx) => {
              const isAnswered = answers[q._id] !== undefined && String(answers[q._id]).trim() !== '';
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

        <main className="exam-question-card">
          {currentQ ? (
            <div>
              <div className="question-header">
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', flexWrap: 'wrap' }}>
                  <h3 className="question-meta-title">
                    Question {currentQIndex + 1} of {questions.length}
                  </h3>
                  <span className="question-tag">
                    {QUESTION_TYPE_LABELS[qType] || qType}
                  </span>
                </div>
                <span className="question-marks-pill">
                  {currentQ.marks ?? currentQ.points ?? 1}{' '}
                  {(currentQ.marks ?? currentQ.points ?? 1) === 1 ? 'Mark' : 'Marks'}
                </span>
              </div>

              <div className="question-prompt-box">
                <p className="question-text">{currentQ.text || currentQ.prompt}</p>
              </div>

              {/* Response UI based on question type */}
              {qType === 'SHORT_ANSWER' || !(currentQ.options && currentQ.options.length > 0) ? (
                <div className="form-group">
                  <label className="form-label" htmlFor={`short-answer-${currentQ._id}`}>
                    Your Answer
                  </label>
                  <textarea
                    id={`short-answer-${currentQ._id}`}
                    rows={5}
                    className="form-input"
                    value={answers[currentQ._id] || ''}
                    onChange={(e) => handleSelectAnswer(currentQ._id, e.target.value)}
                    placeholder="Type your response here..."
                  />
                </div>
              ) : (
                <div className="options-list">
                  {currentQ.options.map((opt, optIdx) => {
                    const optionValue = opt.id || opt._id || String(optIdx);
                    const isSelected = answers[currentQ._id] === optionValue;

                    return (
                      <label
                        key={optionValue}
                        className={`option-card ${isSelected ? 'selected' : ''}`}
                      >
                        <input
                          type="radio"
                          name={`question-${currentQ._id}`}
                          value={optionValue}
                          checked={isSelected}
                          onChange={() => handleSelectAnswer(currentQ._id, optionValue)}
                          className="option-radio-input"
                        />
                        <span className="option-radio-custom" />
                        <span className="option-text">{opt.text}</span>
                      </label>
                    );
                  })}
                </div>
              )}

              <div className="review-check-row">
                <label className="review-checkbox-label">
                  <input
                    type="checkbox"
                    checked={isReviewed}
                    onChange={() => toggleMarkForReview(currentQ._id)}
                    className="review-checkbox"
                  />
                  <Flag size={14} />
                  <span>Mark for Review</span>
                </label>
              </div>

              <div className="question-footer">
                <button
                  type="button"
                  onClick={() => setCurrentQIndex((prev) => Math.max(0, prev - 1))}
                  disabled={currentQIndex === 0}
                  className="btn btn-outline"
                >
                  <ChevronLeft size={15} />
                  <span>Previous</span>
                </button>

                <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
                  {currentQIndex < questions.length - 1 && (
                    <button
                      type="button"
                      onClick={() => setCurrentQIndex((prev) => Math.min(questions.length - 1, prev + 1))}
                      className="btn btn-outline"
                    >
                      <span>Next</span>
                      <ChevronRight size={15} />
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => setConfirmSubmitOpen(true)}
                    disabled={submitting}
                    className="btn btn-primary"
                    style={{ background: 'var(--color-success)', borderColor: 'var(--color-success)' }}
                  >
                    <CheckCircle2 size={15} />
                    <span>{submitting ? 'Submitting...' : 'Submit Exam'}</span>
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <p>No questions found in this assessment.</p>
          )}
        </main>
      </div>

      <ConfirmDialog
        open={confirmSubmitOpen}
        title="Submit exam attempt?"
        message={`You have answered ${answeredCount} of ${questions.length} questions. Once submitted, answers cannot be edited.`}
        confirmLabel="Submit Exam"
        loading={submitting}
        onConfirm={handleSubmit}
        onCancel={() => !submitting && setConfirmSubmitOpen(false)}
      />
    </div>
  );
};

export default ExamPlayerPage;
