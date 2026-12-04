import { useState, useRef, useEffect } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Menu, Search, Sun, Moon, Settings, Award, LogOut, ChevronRight, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { useRole } from '../hooks/useRole';
import { userAPI } from '../services/api';
import { getUserInitials, resolveDisplayRole } from '../utils/formatters';
import NotificationBell from './ui/NotificationBell';

const ROUTE_CRUMBS = Object.freeze({
  dashboard: 'Dashboard',
  courses: 'Courses',
  coding: 'Coding Arena',
  problems: 'Problems',
  progress: 'My Submissions',
  exams: 'Assessments',
  passport: 'Career Passport',
  profile: 'Profile & Settings',
  settings: 'Profile & Settings',
  assignments: 'Assignments',
  create: 'Create',
  manage: 'Course Studio',
  new: 'New Problem',
  edit: 'Edit'
});

const TopNavbar = ({ onToggleSidebar = () => {} }) => {
  const { user, logout, activeInstitutionId, setActiveInstitutionId } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const { canonicalPlatformRole, accountType, institutionScopes } = useRole();
  const navigate = useNavigate();
  const location = useLocation();

  const [searchQuery, setSearchQuery] = useState('');
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [failedAvatarUrl, setFailedAvatarUrl] = useState(null);
  const [instNames, setInstNames] = useState({});

  const profileRef = useRef(null);
  const searchInputRef = useRef(null);

  useEffect(() => {
    const handleOutside = (e) => {
      if (profileRef.current && !profileRef.current.contains(e.target)) {
        setProfileOpen(false);
      }
    };
    const handleKey = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleKey);
    };
  }, []);

  useEffect(() => {
    if (!user || institutionScopes.length <= 1) return undefined;
    let cancelled = false;
    userAPI
      .getMyMemberships()
      .then((res) => {
        if (cancelled) return;
        const map = {};
        for (const m of res.data?.memberships || []) {
          const id = String(m.institution?.id || m.institution?._id || m.institutionId?._id || m.institutionId || '');
          const name = m.institution?.name || m.institutionId?.name || '';
          if (id && name) map[id] = name;
        }
        setInstNames(map);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [user, institutionScopes.length]);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    const q = searchQuery.trim();
    if (!q) return;
    setMobileSearchOpen(false);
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

  const segments = location.pathname.split('/').filter(Boolean);
  const currentCrumb =
    ROUTE_CRUMBS[segments[0]] || (segments[0] ? segments[0].replace(/-/g, ' ') : 'Workspace');

  const userInitial = getUserInitials(user?.name, user?.email);
  const showAvatar = Boolean(user?.avatarUrl && failedAvatarUrl !== user.avatarUrl);
  const displayRole = resolveDisplayRole({
    canonicalPlatformRole,
    accountType,
    institutionScopes,
    activeInstitutionId
  });

  return (
    <header className="app-topbar">
      <div className="so-topbar-left">
        <button
          type="button"
          className="topbar-menu-toggle"
          onClick={onToggleSidebar}
          aria-label="Toggle navigation sidebar"
        >
          <Menu size={20} />
        </button>

        <div className="so-topbar-breadcrumb" aria-label="Location">
          <span className="so-crumb-root">SpaceOne</span>
          <ChevronRight size={14} className="so-crumb-sep" aria-hidden="true" />
          <span className="so-crumb-current">{currentCrumb}</span>
        </div>
      </div>

      <form
        onSubmit={handleSearchSubmit}
        className={`topbar-search-form ${mobileSearchOpen ? 'is-mobile-open' : ''}`}
        role="search"
      >
        <span className="topbar-search-icon" aria-hidden="true">
          <Search size={16} />
        </span>
        <input
          ref={searchInputRef}
          type="search"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Search courses, problems, assessments..."
          className="topbar-search-input"
          aria-label="Search SpaceOne"
        />
        {mobileSearchOpen && (
          <button
            type="button"
            className="topbar-icon-btn so-search-close-mobile"
            onClick={() => setMobileSearchOpen(false)}
            aria-label="Close search"
          >
            <X size={16} />
          </button>
        )}
      </form>

      <div className="topbar-actions-strip">
        <button
          type="button"
          className="topbar-icon-btn so-mobile-search-trigger"
          onClick={() => setMobileSearchOpen((v) => !v)}
          aria-label="Open search"
        >
          <Search size={18} />
        </button>

        {user && institutionScopes.length > 1 && (
          <select
            className="so-inst-switcher"
            aria-label="Active institution"
            value={activeInstitutionId || institutionScopes[0]?.institutionId || ''}
            onChange={(e) => setActiveInstitutionId(e.target.value)}
          >
            {institutionScopes.map((scope) => {
              const id = String(scope.institutionId);
              return (
                <option key={id} value={id}>
                  {instNames[id] || 'Institution'}
                </option>
              );
            })}
          </select>
        )}

        <button
          type="button"
          className="topbar-icon-btn"
          onClick={toggleTheme}
          aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
          title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
          data-testid="global-theme-toggle"
        >
          {isDark ? <Sun size={18} strokeWidth={1.9} /> : <Moon size={18} strokeWidth={1.9} />}
        </button>

        {user ? (
          <>
            <NotificationBell />

            <div className="topbar-popover-anchor" ref={profileRef}>
              <button
                type="button"
                className="topbar-avatar-btn"
                onClick={() => setProfileOpen((prev) => !prev)}
                aria-label="User profile menu"
                aria-expanded={profileOpen}
              >
                <div className="topbar-avatar-circle">
                  {showAvatar ? (
                    <img
                      src={user.avatarUrl}
                      alt={user.name || 'User avatar'}
                      className="topbar-avatar-img"
                      referrerPolicy="no-referrer"
                      onError={() => setFailedAvatarUrl(user.avatarUrl)}
                    />
                  ) : (
                    <span>{userInitial}</span>
                  )}
                </div>
              </button>

              {profileOpen && (
                <div className="topbar-dropdown profile-dropdown">
                  <div className="profile-dropdown-header">
                    <div className="profile-dropdown-avatar">
                      {showAvatar ? (
                        <img
                          src={user.avatarUrl}
                          alt={user.name || 'User avatar'}
                          className="topbar-avatar-img"
                          referrerPolicy="no-referrer"
                          onError={() => setFailedAvatarUrl(user.avatarUrl)}
                        />
                      ) : (
                        userInitial
                      )}
                    </div>
                    <div className="profile-dropdown-meta">
                      <strong className="profile-name">{user.name}</strong>
                      <span className="profile-email">{user.email}</span>
                      <span className="profile-role-badge">{displayRole}</span>
                    </div>
                  </div>

                  <div className="profile-dropdown-links">
                    <Link
                      to="/profile"
                      className="profile-menu-item"
                      onClick={() => setProfileOpen(false)}
                    >
                      <Settings size={16} />
                      <span>Profile &amp; Settings</span>
                    </Link>

                    <Link
                      to="/passport"
                      className="profile-menu-item"
                      onClick={() => setProfileOpen(false)}
                    >
                      <Award size={16} />
                      <span>Career Passport</span>
                    </Link>
                  </div>

                  <div className="profile-dropdown-footer">
                    <button
                      type="button"
                      className="profile-logout-btn"
                      onClick={handleLogout}
                    >
                      <LogOut size={16} />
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
