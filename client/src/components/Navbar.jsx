import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useRole } from '../hooks/useRole';

const Navbar = () => {
  const { user, logout } = useAuth();
  const { canonicalPlatformRole, accountType } = useRole();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  return (
    <nav className="spaceone-nav">
      <div className="nav-brand">
        <Link to={user ? "/dashboard" : "/"} className="brand-logo">SpaceOne</Link>
        <span className="brand-tagline">All In One</span>
      </div>
      <div className="nav-links">
        {user ? (
          <>
            <Link to="/dashboard" className="nav-link nav-link-highlight">Dashboard</Link>
            <Link to="/courses" className="nav-link">Courses</Link>
            <Link to="/exams" className="nav-link">Exams</Link>
            <Link to="/coding" className="nav-link">Coding</Link>
            <Link to="/profile" className="nav-link">Profile</Link>
            <span className="user-badge">{user.name} ({canonicalPlatformRole || accountType})</span>
            <button type="button" onClick={handleLogout} className="btn-logout">
              Log Out
            </button>
          </>
        ) : (
          <>
            <Link to="/" className="nav-link">Home</Link>
            <Link to="/courses" className="nav-link">Courses</Link>
            <Link to="/exams" className="nav-link">Exams</Link>
            <Link to="/coding" className="nav-link">Coding</Link>
            <Link to="/login" className="nav-link">Log In</Link>
            <Link to="/register" className="nav-link btn-primary-link">Sign Up</Link>
          </>
        )}
      </div>
    </nav>
  );
};

export default Navbar;
