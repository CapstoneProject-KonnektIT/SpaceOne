import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { learningAPI } from '../../services/api';

const ExamsListPage = () => {
  const [exams, setExams] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    const fetchExams = async () => {
      try {
        setLoading(true);
        const res = await learningAPI.listExams();
        if (res.success && res.data) {
          setExams(res.data);
        }
      } catch (err) {
        setError(err.message || 'Failed to load exams');
      } finally {
        setLoading(false);
      }
    };

    fetchExams();
  }, []);

  return (
    <div className="exams-page-container">
      <header className="exams-header">
        <div>
          <h1 className="page-title">Assessments & Exams</h1>
          <p className="page-subtitle">
            Timed evaluations, knowledge checks, and certificate qualification tests.
          </p>
        </div>
      </header>

      {error && <div className="banner banner-error">{error}</div>}

      {loading ? (
        <div className="loading-state">
          <div className="spinner"></div>
          <p>Loading available exams...</p>
        </div>
      ) : exams.length === 0 ? (
        <div className="empty-state">
          <h3>No published exams available</h3>
          <p>Check back when your course instructor releases a new assessment.</p>
        </div>
      ) : (
        <div className="exams-grid">
          {exams.map((exam) => (
            <div key={exam._id} className="exam-card">
              <div className="exam-card-badges">
                <span className="badge badge-scope">{exam.scope}</span>
                <span className="badge badge-duration">⏱ {exam.durationMinutes} mins</span>
              </div>

              <h3 className="exam-title">{exam.title}</h3>
              <p className="exam-desc">{exam.description || 'No description provided.'}</p>

              <div className="exam-criteria-list">
                <div className="criteria-item">
                  <span>Passing Score:</span>
                  <strong>{exam.passingPercentage}%</strong>
                </div>
                <div className="criteria-item">
                  <span>Allowed Attempts:</span>
                  <strong>{exam.attemptsAllowed}</strong>
                </div>
              </div>

              <div className="exam-card-footer">
                <Link to={`/exams/${exam._id}/take`} className="btn-primary w-full text-center">
                  Start Assessment →
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default ExamsListPage;
