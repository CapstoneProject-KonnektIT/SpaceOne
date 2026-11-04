import { useState, useRef, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

const TopNavbar = ({ onToggleSidebar = () => {} }) => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const [searchQuery, setSearchQuery] = useState('');
  const [profileOpen, setProfileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);

  const profileRef = useRef(null);
  const notifRef = useRef(null);

  // Close dropdowns on outside click
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (profileRef.current && !profileRef.current.contains(e.target)) {
        setProfileOpen(false);
      }
      if (notifRef.current && !notifRef.current.contains(e.target)) {
        setNotifOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, []);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    const q = searchQuery.trim();
    if (!q) return;
    // Route to coding problems or courses depending on keyword heuristic
    if (q.toLowerCase().includes('course') || q.toLowerCase().includes('learn')) {
      navigate(`/courses?q=${encodeURIComponent(q)}`);
    } else {
      navigate(`/coding?q=${encodeURIComponent(q)}`);
    }
  };

  const handleLogout = async () => {
    setProfileOpen(false);
    await logout();
    navigate('/login');
  };

  const userInitial = user?.name ? user.name.charAt(0).toUpperCase() : 'U';

  return (
    <header className="app-topbar">
      {/* Mobile Hamburger Button */}
      <button
        type="button"
        className="topbar-menu-toggle"
        onClick={onToggleSidebar}
        aria-label="Toggle navigation sidebar"
      >
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <line x1="3" y1="12" x2="21" y2="12" />
          <line x1="3" y1="6" x2="21" y2="6" />
          <line x1="3" y1="18" x2="21" y2="18" />
        </svg>
      </button>

      {/* Global Search Bar */}
      <form onSubmit={handleSearchSubmit} className="topbar-search-form" role="search">
        <span className="topbar-search-icon" aria-hidden="true">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="11" cy="11" r="8" />
            <line x1="21" y1="21" x2="16.65" y2="16.65" />
          </svg>
        </span>
        <input
          type="search"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Search for courses, problems, assessments..."
          className="topbar-search-input"
          aria-label="Search SpaceOne"
        />
      </form>

      {/* Right Controls */}
      <div className="topbar-actions-strip">
        {user ? (
          <>
            {/* Notification Bell */}
            <div className="topbar-popover-anchor" ref={notifRef}>
              <button
                type="button"
                className={`topbar-icon-btn ${notifOpen ? 'active' : ''}`}
                onClick={() => setNotifOpen((prev) => !prev)}
                aria-label="Notifications"
                aria-expanded={notifOpen}
              >
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
                  <path d="M13.73 21a2 2 0 0 1-3.46 0" />
                </svg>
                <span className="topbar-notif-dot" />
              </button>

              {notifOpen && (
                <div className="topbar-dropdown notif-dropdown">
                  <div className="notif-dropdown-header">
                    <h4>Notifications</h4>
                    <span className="notif-count-pill">All caught up</span>
                  </div>
                  <div className="notif-dropdown-body">
                    <p className="notif-empty-text">No new alerts at this time.</p>
                  </div>
                </div>
              )}
            </div>

            {/* User Profile Avatar & Dropdown */}
            <div className="topbar-popover-anchor" ref={profileRef}>
              <button
                type="button"
                className="topbar-avatar-btn"
                onClick={() => setProfileOpen((prev) => !prev)}
                aria-label="User profile menu"
                aria-expanded={profileOpen}
              >
                <div className="topbar-avatar-circle">
                  <span>{userInitial}</span>
                </div>
              </button>

              {profileOpen && (
                <div className="topbar-dropdown profile-dropdown">
                  <div className="profile-dropdown-header">
                    <div className="profile-dropdown-avatar">
                      {userInitial}
                    </div>
                    <div className="profile-dropdown-meta">
                      <strong className="profile-name">{user.name}</strong>
                      <span className="profile-email">{user.email}</span>
                      <span className="profile-role-badge">{user.platformRole}</span>
                    </div>
                  </div>

                  <div className="profile-dropdown-links">
                    <Link
                      to="/profile"
                      className="profile-menu-item"
                      onClick={() => setProfileOpen(false)}
                    >
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <circle cx="12" cy="12" r="3" />
                        <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z" />
                      </svg>
                      <span>Profile & Settings</span>
                    </Link>

                    <Link
                      to="/coding/progress"
                      className="profile-menu-item"
                      onClick={() => setProfileOpen(false)}
                    >
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <polyline points="22 12 18 12 15 21 9 3 6 12 2 12" />
                      </svg>
                      <span>Coding Analytics</span>
                    </Link>

                    {user.platformRole === 'PLATFORM_ADMIN' && (
                      <Link
                        to="/coding/problems/new"
                        className="profile-menu-item"
                        onClick={() => setProfileOpen(false)}
                      >
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                          <circle cx="12" cy="12" r="10" />
                          <line x1="12" y1="8" x2="12" y2="16" />
                          <line x1="8" y1="12" x2="16" y2="12" />
                        </svg>
                        <span>Create Problem (Admin)</span>
                      </Link>
                    )}
                  </div>

                  <div className="profile-dropdown-footer">
                    <button
                      type="button"
                      className="profile-logout-btn"
                      onClick={handleLogout}
                    >
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                        <polyline points="16 17 21 12 16 7" />
                        <line x1="21" y1="12" x2="9" y2="12" />
                      </svg>
                      <span>Log Out</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </>
        ) : (
          <div className="topbar-auth-links">
            <Link to="/login" className="topbar-login-link">Log In</Link>
            <Link to="/register" className="topbar-signup-btn">Sign Up</Link>
          </div>
        )}
      </div>
    </header>
  );
};

export default TopNavbar;
