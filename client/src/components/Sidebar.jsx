import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import RoleGuard from './RoleGuard';

const NAV_ITEMS = [
  {
    key: 'home',
    label: 'Home',
    to: '/dashboard',
    publicTo: '/',
    exact: true,
    icon: (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <rect x="3" y="3" width="7" height="7" rx="1.5" />
        <rect x="14" y="3" width="7" height="7" rx="1.5" />
        <rect x="14" y="14" width="7" height="7" rx="1.5" />
        <rect x="3" y="14" width="7" height="7" rx="1.5" />
      </svg>
    )
  },
  {
    key: 'learn',
    label: 'Learn',
    to: '/courses',
    matchPrefixes: ['/courses', '/assignments', '/lessons'],
    icon: (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
        <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" />
        <line x1="8" y1="6" x2="16" y2="6" />
        <line x1="8" y1="10" x2="14" y2="10" />
      </svg>
    )
  },
  {
    key: 'coding',
    label: 'Coding',
    to: '/coding',
    matchPrefixes: ['/coding'],
    icon: (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <polyline points="16 18 22 12 16 6" />
        <polyline points="8 6 2 12 8 18" />
        <line x1="14" y1="4" x2="10" y2="20" />
      </svg>
    )
  },
  {
    key: 'assessments',
    label: 'Assessments',
    to: '/exams',
    matchPrefixes: ['/exams'],
    icon: (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2" />
        <rect x="8" y="2" width="8" height="4" rx="1" ry="1" />
        <polyline points="9 13 11 15 15 10" />
      </svg>
    )
  },
  {
    key: 'hackathons',
    label: 'Hackathons',
    to: '/hackathons',
    matchPrefixes: ['/hackathons'],
    badge: 'Soon',
    icon: (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6" />
        <path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18" />
        <path d="M4 22h16" />
        <path d="M10 14.66V17c0 .55-.45 1-1 1H7" />
        <path d="M14 14.66V17c0 .55.45 1 1 1h2" />
        <path d="M18 2H6v7a6 6 0 0 0 12 0V2z" />
      </svg>
    )
  },
  {
    key: 'community',
    label: 'Community',
    to: '/community',
    matchPrefixes: ['/community'],
    badge: 'Soon',
    icon: (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
        <circle cx="9" cy="7" r="4" />
        <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
        <path d="M16 3.13a4 4 0 0 1 0 7.75" />
      </svg>
    )
  },
  {
    key: 'passport',
    label: 'Career Passport',
    to: '/passport',
    matchPrefixes: ['/passport'],
    badge: 'Soon',
    icon: (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <rect x="3" y="4" width="18" height="16" rx="3" />
        <circle cx="9" cy="10" r="2" />
        <path d="M15 8h2" />
        <path d="M15 12h2" />
        <path d="M7 16h10" />
      </svg>
    )
  }
];

const Sidebar = ({ isOpen = false, onClose = () => {} }) => {
  const { user } = useAuth();
  const location = useLocation();

  const isItemActive = (item) => {
    const current = location.pathname;
    if (item.exact) {
      if (user) {
        return current === '/dashboard' || current === '/';
      }
      return current === '/';
    }
    if (item.matchPrefixes) {
      return item.matchPrefixes.some((p) => current.startsWith(p));
    }
    return current === item.to;
  };

  const isSettingsActive = location.pathname.startsWith('/profile');

  return (
    <>
      {/* Mobile Backdrop */}
      {isOpen && (
        <div
          className="app-sidebar-backdrop"
          onClick={onClose}
          aria-hidden="true"
        />
      )}

      <aside className={`app-sidebar ${isOpen ? 'mobile-open' : ''}`}>
        {/* Brand Header */}
        <div className="sidebar-brand-wrapper">
          <Link to={user ? '/dashboard' : '/'} className="sidebar-brand-link" onClick={onClose}>
            <div className="sidebar-brand-icon">
              {/* SpaceOne Spiral Gradient Mark */}
              <svg width="28" height="28" viewBox="0 0 32 32" fill="none">
                <circle cx="16" cy="16" r="14" stroke="url(#sidebarSpiralGrad)" strokeWidth="3" strokeDasharray="60 20" strokeLinecap="round" />
                <circle cx="16" cy="16" r="8" fill="url(#sidebarInnerGrad)" />
                <circle cx="16" cy="16" r="4" fill="#FFFFFF" />
                <defs>
                  <linearGradient id="sidebarSpiralGrad" x1="2" y1="2" x2="30" y2="30" gradientUnits="userSpaceOnUse">
                    <stop stopColor="#815CF4" />
                    <stop offset="1" stopColor="#6338E8" />
                  </linearGradient>
                  <linearGradient id="sidebarInnerGrad" x1="8" y1="8" x2="24" y2="24" gradientUnits="userSpaceOnUse">
                    <stop stopColor="#9E7EFF" />
                    <stop offset="1" stopColor="#6338E8" />
                  </linearGradient>
                </defs>
              </svg>
            </div>
            <span className="sidebar-brand-title">SpaceOne</span>
          </Link>
        </div>

        {/* Navigation List */}
        <nav className="sidebar-nav-list" aria-label="Main Navigation">
          {NAV_ITEMS.map((item) => {
            const active = isItemActive(item);
            const targetUrl = !user && item.publicTo ? item.publicTo : item.to;

            return (
              <Link
                key={item.key}
                to={targetUrl}
                onClick={onClose}
                className={`sidebar-nav-link ${active ? 'active' : ''}`}
                aria-current={active ? 'page' : undefined}
              >
                <span className="sidebar-nav-icon">{item.icon}</span>
                <span className="sidebar-nav-label">{item.label}</span>
                {item.badge && (
                  <span className="sidebar-soon-badge">{item.badge}</span>
                )}
              </Link>
            );
          })}
        </nav>

        {/* Bottom Section (Admin Console + Settings / Profile) */}
        <div className="sidebar-bottom-section">
          <RoleGuard
            roles={[
              'PLATFORM_SUPER_ADMIN',
              'PLATFORM_ADMIN',
              'PLATFORM_SUPPORT'
            ]}
          >
            <Link
              to="/admin"
              onClick={onClose}
              className={`sidebar-nav-link ${location.pathname.startsWith('/admin') ? 'active' : ''}`}
              aria-current={location.pathname.startsWith('/admin') ? 'page' : undefined}
            >
              <span className="sidebar-nav-icon">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                </svg>
              </span>
              <span className="sidebar-nav-label">Admin Center</span>
            </Link>
          </RoleGuard>

          <RoleGuard roles={['INSTITUTION_ADMIN']}>
            <Link
              to="/institution-admin"
              onClick={onClose}
              className={`sidebar-nav-link ${location.pathname.startsWith('/institution-admin') ? 'active' : ''}`}
              aria-current={location.pathname.startsWith('/institution-admin') ? 'page' : undefined}
            >
              <span className="sidebar-nav-icon">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M3 21h18" />
                  <path d="M5 21V7l8-4v18" />
                  <path d="M19 21V11l-6-4" />
                </svg>
              </span>
              <span className="sidebar-nav-label">Institution Admin</span>
            </Link>
          </RoleGuard>

          <Link
            to="/profile"
            onClick={onClose}
            className={`sidebar-nav-link ${isSettingsActive ? 'active' : ''}`}
            aria-current={isSettingsActive ? 'page' : undefined}
          >
            <span className="sidebar-nav-icon">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="3" />
                <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z" />
              </svg>
            </span>
            <span className="sidebar-nav-label">Settings</span>
          </Link>
        </div>
      </aside>
    </>
  );
};

export default Sidebar;
