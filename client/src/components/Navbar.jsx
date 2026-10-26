import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

const Navbar = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  return (
    <nav className="spaceone-nav">
      <div className="nav-brand">
        <Link to="/" className="brand-logo">SpaceOne</Link>
        <span className="brand-tagline">All In One</span>
      </div>
      <div className="nav-links">
        <Link to="/" className="nav-link">Home</Link>
        <Link to="/courses" className="nav-link">Courses</Link>
        <Link to="/exams" className="nav-link">Exams</Link>
        {user ? (
          <>
            <Link to="/profile" className="nav-link">Profile</Link>
            <span className="user-badge">{user.name} ({user.platformRole})</span>
            <button type="button" onClick={handleLogout} className="btn-logout">
              Log Out
            </button>
          </>
        ) : (
          <>
            <Link to="/login" className="nav-link">Log In</Link>
            <Link to="/register" className="nav-link btn-primary-link">Sign Up</Link>
          </>
        )}
      </div>
    </nav>
  );
};

export default Navbar;
