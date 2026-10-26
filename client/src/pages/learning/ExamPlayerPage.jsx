import { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import { learningAPI } from '../../services/api';

const ExamPlayerPage = () => {
  const { examId } = useParams();

  const [exam, setExam] = useState(null);
  const [attempt, setAttempt] = useState(null);
  const [evaluation, setEvaluation] = useState(null);
  const [answers, setAnswers] = useState({}); // { [questionId]: response }
  const [currentQIndex, setCurrentQIndex] = useState(0);

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [timeLeftSeconds, setTimeLeftSeconds] = useState(null);
  const [error, setError] = useState(null);

  // Load Exam
  useEffect(() => {
    const fetchExam = async () => {
      try {
        setLoading(true);
        setError(null);
        const res = await learningAPI.getExam(examId);
        if (res.success) {
          setExam(res.data);
        }
      } catch (err) {
        setError(err.message || 'Failed to load exam details');
      } finally {
        setLoading(false);
      }
    };

    fetchExam();
  }, [examId]);

  // Flattened questions from all sections
  const questions = [];
  (exam?.sections || []).forEach((sec) => {
    (sec.questionRefs || []).forEach((q) => {
      if (q) questions.push(q);
    });
  });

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
        handleAutoSubmit();
      }
    }, 1000);

    return () => clearInterval(interval);
  }, [attempt, evaluation]);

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

  const handleAutoSubmit = async () => {
    if (submitting || evaluation) return;
    handleSubmit();
  };

  const handleSubmit = async () => {
    if (!attempt?._id) return;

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
  };

  const formatTimer = (seconds) => {
    if (seconds === null) return '--:--';
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  if (loading) {
    return (
      <div className="loading-state">
        <div className="spinner"></div>
        <p>Initializing assessment environment...</p>
      </div>
    );
  }

  if (error && !exam) {
    return (
      <div className="exam-error-container">
        <div className="banner banner-error">{error}</div>
        <Link to="/exams" className="btn-secondary">
          ← Back to Exams
        </Link>
      </div>
    );
  }

  // Pre-attempt start screen
  if (!attempt && !evaluation) {
    return (
      <div className="exam-intro-card">
        <span className="badge badge-duration">⏱ {exam.durationMinutes} Minutes</span>
        <h1>{exam.title}</h1>
        <p className="exam-intro-desc">{exam.description}</p>

        <div className="exam-instructions-box">
          <h4>Instructions & Honor Code:</h4>
          <ul>
            <li>This exam is timed on the server. Your timer starts immediately upon clicking Start.</li>
            <li>Draft answers are saved automatically as you choose options.</li>
            <li>Submissions after time runs out will be rejected by the server clock.</li>
            <li>Passing criteria: <strong>{exam.passingPercentage}% score</strong>.</li>
          </ul>
        </div>

        {error && <div className="banner banner-error">{error}</div>}

        <button
          type="button"
          onClick={handleStartAttempt}
          className="btn-primary btn-large w-full mt-4"
        >
          I am Ready — Start Exam Now
        </button>
      </div>
    );
  }

  // Post-submission Result Screen
  if (evaluation) {
    return (
      <div className="exam-result-container">
        <div className={`result-card ${evaluation.passed ? 'result-passed' : 'result-failed'}`}>
          <div className="result-header">
            <span className="result-icon">{evaluation.passed ? '🏆' : '⚠️'}</span>
            <h2>{evaluation.passed ? 'Assessment Passed!' : 'Assessment Not Passed'}</h2>
            <p className="result-subtitle">
              {evaluation.passed
                ? 'Congratulations! You have successfully satisfied the score threshold.'
                : 'You did not achieve the required passing score for this assessment.'}
            </p>
          </div>

          <div className="score-summary-grid">
            <div className="score-box">
              <span className="score-label">Your Score</span>
              <span className="score-value">{evaluation.totalScore} / {evaluation.maxScore}</span>
            </div>
            <div className="score-box">
              <span className="score-label">Percentage</span>
              <span className="score-value">{evaluation.percentage}%</span>
            </div>
            <div className="score-box">
              <span className="score-label">Required to Pass</span>
              <span className="score-value">{exam.passingPercentage}%</span>
            </div>
          </div>

          <div className="result-actions">
            <Link to="/exams" className="btn-primary">
              Exit to Assessments List
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const currentQ = questions[currentQIndex];

  return (
    <div className="exam-arena-container">
      {/* Top Sticky Bar with Timer */}
      <header className="arena-header">
        <div className="arena-title-box">
          <span className="arena-badge">IN PROGRESS</span>
          <h2>{exam.title}</h2>
        </div>

        <div className={`arena-timer-pill ${timeLeftSeconds < 180 ? 'timer-urgent' : ''}`}>
          <span>⏱ Remaining:</span>
          <strong>{formatTimer(timeLeftSeconds)}</strong>
        </div>
      </header>

      {error && <div className="banner banner-error">{error}</div>}

      <div className="arena-body">
        {/* Left: Active Question Area */}
        <main className="arena-question-area">
          {currentQ ? (
            <div className="question-card">
              <div className="question-card-top">
                <span className="question-number">
                  Question {currentQIndex + 1} of {questions.length}
                </span>
                <span className="question-marks">{currentQ.marks || 1} Points</span>
              </div>

              <h3 className="question-text">{currentQ.text}</h3>

              {/* Options selection */}
              <div className="options-container">
                {(currentQ.options || []).map((opt) => {
                  const isSelected = answers[currentQ._id] === opt.id;
                  return (
                    <button
                      type="button"
                      key={opt.id}
                      onClick={() => handleSelectOption(currentQ._id, opt.id)}
                      className={`option-btn ${isSelected ? 'selected' : ''}`}
                    >
                      <span className="opt-key">{opt.id.toUpperCase()}</span>
                      <span className="opt-text">{opt.text}</span>
                    </button>
                  );
                })}
              </div>

              {/* Navigation Bar */}
              <div className="question-nav-footer">
                <button
                  type="button"
                  disabled={currentQIndex === 0}
                  onClick={() => setCurrentQIndex((prev) => prev - 1)}
                  className="btn-secondary"
                >
                  ← Previous
                </button>

                {currentQIndex < questions.length - 1 ? (
                  <button
                    type="button"
                    onClick={() => setCurrentQIndex((prev) => prev + 1)}
                    className="btn-primary"
                  >
                    Next Question →
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleSubmit}
                    disabled={submitting}
                    className="btn-primary btn-submit-exam"
                  >
                    {submitting ? 'Submitting...' : 'Submit Assessment'}
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="empty-state">
              <p>No questions found in this assessment.</p>
            </div>
          )}
        </main>

        {/* Right: Question Number Grid Navigator */}
        <aside className="arena-sidebar">
          <h3>Question Navigator</h3>
          <div className="q-grid">
            {questions.map((q, idx) => {
              const isAnswered = !!answers[q._id];
              const isCurrent = idx === currentQIndex;
              return (
                <button
                  type="button"
                  key={q._id}
                  onClick={() => setCurrentQIndex(idx)}
                  className={`q-grid-btn ${isCurrent ? 'current' : ''} ${
                    isAnswered ? 'answered' : ''
                  }`}
                >
                  {idx + 1}
                </button>
              );
            })}
          </div>

          <div className="arena-sidebar-footer">
            <button
              type="button"
              onClick={handleSubmit}
              disabled={submitting}
              className="btn-primary w-full"
            >
              {submitting ? 'Submitting...' : 'Finish & Submit'}
            </button>
          </div>
        </aside>
      </div>
    </div>
  );
};

export default ExamPlayerPage;
