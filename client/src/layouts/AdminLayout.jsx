import { useMemo, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { usePermission } from '../hooks/usePermission';
import { useRole } from '../hooks/useRole';
import { PERMISSIONS } from '../constants/rbac';
import '../styles/admin.css';

const PLATFORM_NAV_GROUPS = [
  {
    label: 'Overview',
    items: [
      { to: '/admin', label: 'Dashboard', end: true, permission: PERMISSIONS.PLATFORM_READ_METRICS }
    ]
  },
  {
    label: 'Identity & Access',
    items: [
      { to: '/admin/users', label: 'Users', permission: PERMISSIONS.USERS_READ },
      { to: '/admin/roles', label: 'Roles', roles: ['PLATFORM_SUPPORT', 'PLATFORM_ADMIN', 'PLATFORM_SUPER_ADMIN', 'INSTITUTION_ADMIN'] },
      { to: '/admin/permissions', label: 'Permissions', roles: ['PLATFORM_SUPPORT', 'PLATFORM_ADMIN', 'PLATFORM_SUPER_ADMIN', 'INSTITUTION_ADMIN'] }
    ]
  },
  {
    label: 'Institutions',
    items: [
      { to: '/admin/institutions', label: 'Institutions', permission: PERMISSIONS.INSTITUTIONS_READ, platformOnly: true },
      { to: '/admin/memberships', label: 'Memberships', permission: PERMISSIONS.USERS_READ, platformOnly: true },
      { to: '/admin/documents', label: 'Documents', roles: ['PLATFORM_SUPPORT', 'PLATFORM_ADMIN', 'PLATFORM_SUPER_ADMIN', 'INSTITUTION_ADMIN', 'INSTITUTION_MODERATOR'] }
    ]
  },
  {
    label: 'Modules',
    items: [
      { to: '/admin/learning', label: 'Learning', permission: PERMISSIONS.LEARNING_READ, platformOnly: true },
      { to: '/admin/assessments', label: 'Assessments', permission: PERMISSIONS.ASSESSMENTS_READ, platformOnly: true },
      { to: '/admin/coding', label: 'Coding Arena', permission: PERMISSIONS.CODING_READ, platformOnly: true },
      { to: '/admin/coding/quota', label: 'Coding Quota', permission: PERMISSIONS.CODING_MANAGE_QUOTA, platformOnly: true },
      { to: '/admin/community', label: 'Community', badge: 'Soon', platformOnly: true },
      { to: '/admin/hackathons', label: 'Hackathons', badge: 'Soon', platformOnly: true },
      { to: '/admin/career', label: 'Career Passport', badge: 'Soon', platformOnly: true }
    ]
  },
  {
    label: 'Security & Governance',
    items: [
      { to: '/admin/security', label: 'Security Events', permission: PERMISSIONS.SECURITY_VIEW_EVENTS, platformOnly: true },
      { to: '/admin/sessions', label: 'Sessions', permission: PERMISSIONS.USERS_VIEW_SESSIONS, platformOnly: true },
      { to: '/admin/audit-logs', label: 'Audit Logs', permission: PERMISSIONS.PLATFORM_VIEW_AUDIT_LOGS, platformOnly: true }
    ]
  },
  {
    label: 'Configuration',
    items: [
      { to: '/admin/integrations', label: 'Integrations', permission: PERMISSIONS.INTEGRATIONS_READ, platformOnly: true },
      { to: '/admin/settings', label: 'Platform Settings', permission: PERMISSIONS.PLATFORM_MANAGE_SETTINGS, platformOnly: true }
    ]
  }
];

const INSTITUTION_NAV_ITEMS = [
  { to: '/institution-admin', label: 'Overview', end: true },
  { to: '/institution-admin/members', label: 'Members' },
  { to: '/institution-admin/invitations', label: 'Invitations' },
  { to: '/institution-admin/documents', label: 'Documents' },
  { to: '/institution-admin/analytics', label: 'Analytics' },
  { to: '/institution-admin/settings', label: 'Settings' }
];

const AdminLayout = ({ mode = 'platform' }) => {
  const { user, activeInstitutionId, setActiveInstitutionId } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const { hasPermission } = usePermission();
  const {
    isPlatformSuperAdmin,
    isPlatformPrivileged,
    canonicalPlatformRole,
    accountType,
    institutionScopes,
    hasRole
  } = useRole();
  const location = useLocation();
  const [collapsed, setCollapsed] = useState(false);

  const adminInstScopes = useMemo(
    () => institutionScopes.filter((s) => s.role === 'INSTITUTION_ADMIN'),
    [institutionScopes]
  );

  const breadcrumbs = useMemo(() => {
    const segments = location.pathname.split('/').filter(Boolean);
    return segments.map((seg, idx) => ({
      label: seg.replace(/-/g, ' '),
      path: `/${segments.slice(0, idx + 1).join('/')}`
    }));
  }, [location.pathname]);

  const canSeeItem = (item) => {
    if (isPlatformSuperAdmin) return true;
    if (item.platformOnly && !isPlatformPrivileged) return false;
    if (item.permission && !hasPermission(item.permission)) return false;
    if (item.roles && !hasRole(item.roles)) return false;
    return true;
  };

  return (
    <div className={`adm-shell ${isDark ? 'adm-dark' : ''}`}>
      <aside className={`adm-sidebar ${collapsed ? 'collapsed' : ''}`} aria-label="Administration Navigation">
        <div className="adm-sidebar-head">
          {!collapsed && (
            <span className="adm-sidebar-title">
              {mode === 'institution' ? 'Institution Admin' : 'Admin Center'}
            </span>
          )}
          <button
            type="button"
            className="adm-btn adm-btn-sm"
            onClick={() => setCollapsed((c) => !c)}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? '»' : '«'}
          </button>
        </div>

        <nav className="adm-nav-scroll">
          {mode === 'institution' ? (
            <div className="adm-nav-group">
              {!collapsed && <div className="adm-nav-group-label">Institution Scope</div>}
              {INSTITUTION_NAV_ITEMS.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) => `adm-nav-item ${isActive ? 'active' : ''}`}
                  title={item.label}
                >
                  <span>{collapsed ? item.label.slice(0, 2).toUpperCase() : item.label}</span>
                </NavLink>
              ))}
              {isPlatformPrivileged && (
                <div style={{ marginTop: '1rem', paddingTop: '0.75rem', borderTop: '1px solid var(--adm-border)' }}>
                  <Link to="/admin" className="adm-nav-item">
                    <span>{collapsed ? 'PA' : '← Platform Admin'}</span>
                  </Link>
                </div>
              )}
            </div>
          ) : (
            <>
              {PLATFORM_NAV_GROUPS.map((group) => {
                const visibleItems = group.items.filter(canSeeItem);
                if (visibleItems.length === 0) return null;
                return (
                  <div key={group.label} className="adm-nav-group">
                    {!collapsed && <div className="adm-nav-group-label">{group.label}</div>}
                    {visibleItems.map((item) => (
                      <NavLink
                        key={item.to}
                        to={item.to}
                        end={item.end}
                        className={({ isActive }) => `adm-nav-item ${isActive ? 'active' : ''}`}
                        title={item.label}
                      >
                        <span>{collapsed ? item.label.slice(0, 2).toUpperCase() : item.label}</span>
                        {!collapsed && item.badge && (
                          <span className="adm-nav-pill">{item.badge}</span>
                        )}
                      </NavLink>
                    ))}
                  </div>
                );
              })}

              {adminInstScopes.length > 0 && (
                <div className="adm-nav-group" style={{ paddingTop: '0.5rem', borderTop: '1px solid var(--adm-border)' }}>
                  {!collapsed && <div className="adm-nav-group-label">Scoped Portal</div>}
                  <Link to="/institution-admin" className="adm-nav-item">
                    <span>{collapsed ? 'IA' : 'Institution Portal →'}</span>
                  </Link>
                </div>
              )}
            </>
          )}
        </nav>
      </aside>

      <div className="adm-main">
        <header className="adm-topbar">
          <div className="adm-breadcrumbs" aria-label="Breadcrumb">
            <Link to="/dashboard">SpaceOne</Link>
            {breadcrumbs.map((crumb, idx) => (
              <span key={crumb.path} style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
                <span>/</span>
                {idx === breadcrumbs.length - 1 ? (
                  <strong style={{ textTransform: 'capitalize' }}>{crumb.label}</strong>
                ) : (
                  <Link to={crumb.path} style={{ textTransform: 'capitalize' }}>
                    {crumb.label}
                  </Link>
                )}
              </span>
            ))}
          </div>

          <div className="adm-topbar-actions">
            {mode === 'institution' && adminInstScopes.length > 0 && (
              <select
                className="adm-select"
                aria-label="Active institution scope"
                value={activeInstitutionId || adminInstScopes[0]?.institutionId || ''}
                onChange={(e) => setActiveInstitutionId(e.target.value)}
              >
                {adminInstScopes.map((scope) => (
                  <option key={scope.institutionId} value={scope.institutionId}>
                    Institution {scope.institutionId.slice(-6)} ({scope.role})
                  </option>
                ))}
              </select>
            )}

            <span className="adm-badge adm-badge-accent">
              {canonicalPlatformRole || accountType}
            </span>
            <span style={{ fontSize: '0.8rem', color: 'var(--adm-text-muted)' }}>
              {user?.email}
            </span>
            <button
              type="button"
              className="adm-btn adm-btn-sm"
              onClick={toggleTheme}
              data-testid="admin-theme-toggle"
            >
              {isDark ? 'Light Mode' : 'Dark Mode'}
            </button>
          </div>
        </header>

        <section className="adm-content">
          <Outlet />
        </section>
      </div>
    </div>
  );
};

export default AdminLayout;
