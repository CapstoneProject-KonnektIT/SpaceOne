import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { learningAPI } from '../../services/api';

const ExamsListPage = () => {
  const [exams, setExams] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    let mounted = true;
    const fetchExams = async () => {
      try {
        setLoading(true);
        const res = await learningAPI.listExams();
        if (mounted && res.success && res.data) {
          setExams(Array.isArray(res.data) ? res.data : []);
        }
      } catch (err) {
        if (mounted) {
          setError(err.message || 'Failed to load assessments');
        }
      } finally {
        if (mounted) {
          setLoading(false);
        }
      }
    };

    fetchExams();
    return () => {
      mounted = false;
    };
  }, []);

  return (
    <div className="courses-page-container">
      {/* 1. Header Section */}
      <header className="prob-cat-header">
        <div className="prob-cat-title-group">
          <div className="prob-cat-icon-badge">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2" />
              <rect x="8" y="2" width="8" height="4" rx="1" ry="1" />
              <polyline points="9 13 11 15 15 10" />
            </svg>
          </div>
          <div>
            <h1 className="prob-cat-title">Assessments & Exams</h1>
            <p className="prob-cat-subtitle">
              Timed evaluations, skill checks, and certificate qualification tests.
            </p>
          </div>
        </div>
      </header>

      {/* 2. Error Banner */}
      {error && <div className="dash-alert-error">{error}</div>}

      {/* 3. Content */}
      {loading ? (
        <div className="dash-loading-placeholder">
          <span className="dash-spinner" />
          <p>Loading available assessments...</p>
        </div>
      ) : exams.length === 0 ? (
        <div className="dash-empty-learning">
          <div className="dash-empty-icon">📝</div>
          <h4>No published assessments available</h4>
          <p>Check back when your course instructor releases a new evaluation or quiz.</p>
        </div>
      ) : (
        <div className="exams-grid">
          {exams.map((exam) => (
            <div key={exam._id} className="exam-card">
              <div>
                <div className="exam-card-badges">
                  <span className="badge badge-scope badge-global">
                    {exam.scope === 'institution' ? 'Institution' : 'Global SpaceOne'}
                  </span>
                  <span className="badge badge-duration">⏱ {exam.durationMinutes} mins</span>
                </div>

                <h3 className="exam-title">{exam.title}</h3>
                <p className="exam-desc">
                  {exam.description || 'Evaluation covering module core concepts and applications.'}
                </p>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem', marginBottom: '1.25rem' }}>
                  <div style={{ background: '#FAFAFD', border: '1px solid #EAEAFF', borderRadius: '10px', padding: '0.65rem 0.85rem' }}>
                    <span style={{ fontSize: '0.74rem', color: '#77748B', display: 'block' }}>Passing Score</span>
                    <strong style={{ fontSize: '0.98rem', color: '#22A06B' }}>{exam.passingPercentage}%</strong>
                  </div>
                  <div style={{ background: '#FAFAFD', border: '1px solid #EAEAFF', borderRadius: '10px', padding: '0.65rem 0.85rem' }}>
                    <span style={{ fontSize: '0.74rem', color: '#77748B', display: 'block' }}>Attempts</span>
                    <strong style={{ fontSize: '0.98rem', color: '#17152A' }}>{exam.attemptsAllowed || 1}</strong>
                  </div>
                </div>
              </div>

              <div className="exam-card-footer" style={{ borderTop: 'none', paddingTop: 0 }}>
                <Link
                  to={`/exams/${exam._id}/take`}
                  className="prob-primary-btn"
                  style={{ width: '100%', justifyContent: 'center', textAlign: 'center' }}
                >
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
