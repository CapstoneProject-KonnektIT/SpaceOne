import { useState, useRef, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { useRole } from '../hooks/useRole';
import { usePermission } from '../hooks/usePermission';
import { PERMISSIONS } from '../constants/rbac';
import { notificationAPI } from '../services/api';

const formatRelativeTime = (isoString) => {
  if (!isoString) return '';
  const diffMs = Date.now() - new Date(isoString).getTime();
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(isoString).toLocaleDateString();
};

const TopNavbar = ({ onToggleSidebar = () => {} }) => {
  const { user, logout } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const { isPlatformAdmin, canonicalPlatformRole, accountType } = useRole();
  const { hasPermission } = usePermission();
  const navigate = useNavigate();

  const canCreateAssignment = hasPermission(PERMISSIONS.ASSIGNMENTS_CREATE);

  const [searchQuery, setSearchQuery] = useState('');
  const [profileOpen, setProfileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [failedAvatarUrl, setFailedAvatarUrl] = useState(null);

  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [notifLoading, setNotifLoading] = useState(false);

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

  // Load notifications & unread count for authenticated user
  useEffect(() => {
    if (!user) return undefined;
    let cancelled = false;

    const loadNotifications = async () => {
      try {
        const res = await notificationAPI.list({ limit: 15 });
        if (!cancelled && res.success && res.data) {
          setNotifications(res.data.notifications || []);
          setUnreadCount(res.data.unreadCount || 0);
        }
      } catch {
        // Silently ignore transient network issues in navbar poll
      }
    };

    loadNotifications();
    const timer = setInterval(loadNotifications, 60000);

    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [user]);

  const handleToggleNotifications = async () => {
    const nextOpen = !notifOpen;
    setNotifOpen(nextOpen);
    if (nextOpen && user) {
      setNotifLoading(true);
      try {
        const res = await notificationAPI.list({ limit: 15 });
        if (res.success && res.data) {
          setNotifications(res.data.notifications || []);
          setUnreadCount(res.data.unreadCount || 0);
        }
      } catch {
        // Keep previously loaded notifications
      } finally {
        setNotifLoading(false);
      }
    }
  };

  const handleOpenNotification = async (notif) => {
    setNotifOpen(false);
    if (!notif.isRead) {
      try {
        const res = await notificationAPI.markAsRead(notif._id);
        setNotifications((prev) =>
          prev.map((item) => (item._id === notif._id ? { ...item, isRead: true } : item))
        );
        if (res.data && typeof res.data.unreadCount === 'number') {
          setUnreadCount(res.data.unreadCount);
        } else {
          setUnreadCount((c) => Math.max(0, c - 1));
        }
      } catch {
        // Navigate anyway
      }
    }
    if (notif.actionUrl) {
      navigate(notif.actionUrl);
    }
  };

  const handleMarkSingleRead = async (e, notifId) => {
    e.stopPropagation();
    try {
      const res = await notificationAPI.markAsRead(notifId);
      setNotifications((prev) =>
        prev.map((item) => (item._id === notifId ? { ...item, isRead: true } : item))
      );
      if (res.data && typeof res.data.unreadCount === 'number') {
        setUnreadCount(res.data.unreadCount);
      }
    } catch {
      // Ignore
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await notificationAPI.markAllAsRead();
      setNotifications((prev) => prev.map((item) => ({ ...item, isRead: true })));
      setUnreadCount(0);
    } catch {
      // Ignore
    }
  };

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    const q = searchQuery.trim();
    if (!q) return;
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
  const showAvatar = Boolean(user?.avatarUrl && failedAvatarUrl !== user.avatarUrl);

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
        <button
          type="button"
          className="topbar-icon-btn"
          onClick={toggleTheme}
          aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
          title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
          data-testid="global-theme-toggle"
        >
          {isDark ? (
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="5" />
              <line x1="12" y1="1" x2="12" y2="3" />
              <line x1="12" y1="21" x2="12" y2="23" />
              <line x1="4.22" y1="4.22" x2="5.64" y2="5.64" />
              <line x1="18.36" y1="18.36" x2="19.78" y2="19.78" />
              <line x1="1" y1="12" x2="3" y2="12" />
              <line x1="21" y1="12" x2="23" y2="12" />
              <line x1="4.22" y1="19.78" x2="5.64" y2="18.36" />
              <line x1="18.36" y1="5.64" x2="19.78" y2="4.22" />
            </svg>
          ) : (
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
            </svg>
          )}
        </button>

        {user ? (
          <>
            {/* Notification Bell */}
            <div className="topbar-popover-anchor" ref={notifRef}>
              <button
                type="button"
                className={`topbar-icon-btn ${notifOpen ? 'active' : ''}`}
                onClick={handleToggleNotifications}
                aria-label="Notifications"
                aria-expanded={notifOpen}
                data-testid="notif-bell-btn"
                style={{ position: 'relative' }}
              >
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
                  <path d="M13.73 21a2 2 0 0 1-3.46 0" />
                </svg>
                {unreadCount > 0 && (
                  <span
                    data-testid="notif-unread-badge"
                    style={{
                      position: 'absolute',
                      top: '-3px',
                      right: '-3px',
                      minWidth: '18px',
                      height: '18px',
                      padding: '0 4px',
                      borderRadius: '999px',
                      backgroundColor: '#EF4444',
                      color: '#FFFFFF',
                      fontSize: '0.68rem',
                      fontWeight: 700,
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      lineHeight: 1
                    }}
                  >
                    {unreadCount > 99 ? '99+' : unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="topbar-dropdown notif-dropdown" style={{ width: '360px', maxWidth: '92vw' }}>
                  <div className="notif-dropdown-header">
                    <h4>Notifications</h4>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                      <span className="notif-count-pill">
                        {unreadCount > 0 ? `${unreadCount} unread` : 'All caught up'}
                      </span>
                      {unreadCount > 0 && (
                        <button
                          type="button"
                          onClick={handleMarkAllRead}
                          style={{
                            background: 'transparent',
                            border: 'none',
                            color: 'var(--brand-primary, #6366f1)',
                            fontSize: '0.75rem',
                            fontWeight: 600,
                            cursor: 'pointer',
                            padding: 0
                          }}
                        >
                          Mark all read
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="notif-dropdown-body" style={{ maxHeight: '380px', overflowY: 'auto', padding: '0.35rem' }}>
                    {notifLoading && notifications.length === 0 ? (
                      <p className="notif-empty-text">Loading notifications...</p>
                    ) : notifications.length === 0 ? (
                      <p className="notif-empty-text">No notifications yet.</p>
                    ) : (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                        {notifications.map((notif) => (
                          <div
                            key={notif._id}
                            role="button"
                            tabIndex={0}
                            onClick={() => handleOpenNotification(notif)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                handleOpenNotification(notif);
                              }
                            }}
                            style={{
                              padding: '0.65rem 0.75rem',
                              borderRadius: '10px',
                              cursor: 'pointer',
                              border: '1px solid var(--border-color, #e5e7eb)',
                              backgroundColor: notif.isRead
                                ? 'transparent'
                                : isDark
                                ? 'rgba(99, 102, 241, 0.14)'
                                : 'rgba(99, 102, 241, 0.08)',
                              textAlign: 'left'
                            }}
                          >
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.5rem' }}>
                              <strong style={{ fontSize: '0.84rem', color: 'var(--text-main)' }}>
                                {!notif.isRead && (
                                  <span
                                    style={{
                                      display: 'inline-block',
                                      width: '7px',
                                      height: '7px',
                                      borderRadius: '50%',
                                      backgroundColor: '#6366F1',
                                      marginRight: '0.4rem',
                                      verticalAlign: 'middle'
                                    }}
                                  />
                                )}
                                {notif.title}
                              </strong>
                              <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>
                                {formatRelativeTime(notif.createdAt)}
                              </span>
                            </div>
                            <p style={{ margin: '0.3rem 0 0.4rem', fontSize: '0.78rem', color: 'var(--text-muted)', lineHeight: 1.4 }}>
                              {notif.message}
                            </p>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                              <span style={{ fontSize: '0.72rem', fontWeight: 600, color: 'var(--brand-primary, #6366f1)' }}>
                                {notif.actionUrl ? 'Open →' : ''}
                              </span>
                              {!notif.isRead && (
                                <button
                                  type="button"
                                  onClick={(e) => handleMarkSingleRead(e, notif._id)}
                                  style={{
                                    background: 'transparent',
                                    border: 'none',
                                    fontSize: '0.72rem',
                                    color: 'var(--text-muted)',
                                    cursor: 'pointer',
                                    padding: '2px 4px'
                                  }}
                                >
                                  Mark read
                                </button>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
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
                      <span className="profile-role-badge">
                        {canonicalPlatformRole || accountType}
                      </span>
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
                      <span>Profile &amp; Settings</span>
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

                    {canCreateAssignment && (
                      <Link
                        to="/assignments/create"
                        className="profile-menu-item"
                        onClick={() => setProfileOpen(false)}
                      >
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                          <polyline points="14 2 14 8 20 8" />
                          <line x1="12" y1="18" x2="12" y2="12" />
                          <line x1="9" y1="15" x2="15" y2="15" />
                        </svg>
                        <span>Create Assignment</span>
                      </Link>
                    )}

                    {isPlatformAdmin && (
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
