import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

const HomePage = () => {
  const { user } = useAuth();
  const [healthStatus, setHealthStatus] = useState('Checking API...');

  useEffect(() => {
    fetch('/api/health')
      .then((res) => res.json())
      .then((data) => setHealthStatus(data.message || 'API is active'))
      .catch(() => setHealthStatus('API server offline'));
  }, []);

  return (
    <div className="page-container">
      <header className="hero-header">
        <h1>SpaceOne</h1>
        <p className="hero-tagline">“All In One” — Scalable Student & Community Platform</p>
      </header>

      <div className="card status-card">
        <h3>System & Identity Status</h3>
        <p><strong>API Health:</strong> <span className="status-highlight">{healthStatus}</span></p>
        <p>
          <strong>Auth Session:</strong>{' '}
          {user ? (
            <span className="status-highlight">Logged in as {user.name} ({user.email})</span>
          ) : (
            <span>Guest (Not logged in)</span>
          )}
        </p>

        <div className="actions-row">
          <Link to="/courses" className="btn btn-primary">Browse Courses</Link>
          <Link to="/exams" className="btn btn-outline">Assessments & Exams</Link>
          {user ? (
            <Link to="/profile" className="btn btn-outline">My Profile</Link>
          ) : (
            <>
              <Link to="/login" className="btn btn-outline">Log In</Link>
              <Link to="/register" className="btn btn-outline">Create Account</Link>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export default HomePage;
