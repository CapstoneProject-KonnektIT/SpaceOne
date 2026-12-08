import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import {
  LayoutDashboard,
  Users,
  Building2,
  ShieldCheck,
  BookOpen,
  Code2,
  Lock,
  Settings,
  FileCheck2,
  ArrowLeft,
  PanelLeftClose,
  PanelLeftOpen,
  Menu,
  Sun,
  Moon,
  X
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { usePermission } from '../hooks/usePermission';
import { useRole } from '../hooks/useRole';
import { PERMISSIONS } from '../constants/rbac';
import { userAPI } from '../services/api';
import { formatRoleLabel, isObjectIdLike, resolveDisplayRole } from '../utils/formatters';
import NotificationBell from '../components/ui/NotificationBell';
import BrandMark from '../components/ui/BrandMark';
import UserAvatar from '../components/ui/UserAvatar';
import '../styles/admin.css';

const NavIcon = ({ name }) => {
  const props = { size: 17, strokeWidth: 1.9, 'aria-hidden': true };
  switch (name) {
    case 'dashboard':
      return <LayoutDashboard {...props} />;
    case 'users':
      return <Users {...props} />;
    case 'institutions':
      return <Building2 {...props} />;
    case 'roles':
      return <ShieldCheck {...props} />;
    case 'learning':
      return <BookOpen {...props} />;
    case 'coding':
      return <Code2 {...props} />;
    case 'security':
      return <Lock {...props} />;
    case 'settings':
      return <Settings {...props} />;
    case 'documents':
      return <FileCheck2 {...props} />;
    case 'back':
      return <ArrowLeft {...props} />;
    default:
      return <LayoutDashboard {...props} />;
  }
};

// Simplified Platform Admin Navigation: 8 entries across 4 logical groups
const PLATFORM_NAV_GROUPS = [
  {
    label: 'Overview',
    items: [
      {
        to: '/admin',
        label: 'Dashboard',
        icon: 'dashboard',
        end: true,
        permission: PERMISSIONS.PLATFORM_READ_METRICS
      }
    ]
  },
  {
    label: 'People & Tenants',
    items: [
      {
        to: '/admin/users',
        label: 'Users',
        icon: 'users',
        platformOnly: true,
        permission: PERMISSIONS.USERS_READ
      },
      {
        to: '/admin/institutions',
        label: 'Institutions',
        icon: 'institutions',
        platformOnly: true,
        anyPermission: [PERMISSIONS.INSTITUTIONS_READ, PERMISSIONS.INSTITUTIONS_MANAGE_DOCUMENTS],
        matchPrefixes: ['/admin/institutions', '/admin/organization-applications', '/admin/memberships', '/admin/documents', '/admin/recruitment']
      },
      {
        to: '/admin/roles',
        label: 'Roles & Permissions',
        icon: 'roles',
        roles: ['PLATFORM_SUPPORT', 'PLATFORM_ADMIN', 'PLATFORM_SUPER_ADMIN', 'INSTITUTION_ADMIN'],
        matchPrefixes: ['/admin/roles', '/admin/permissions']
      }
    ]
  },
  {
    label: 'Academic Modules',
    items: [
      {
        to: '/admin/learning',
        label: 'Learning & Assessments',
        icon: 'learning',
        platformOnly: true,
        anyPermission: [PERMISSIONS.LEARNING_READ, PERMISSIONS.ASSESSMENTS_READ],
        matchPrefixes: ['/admin/learning', '/admin/assessments', '/admin/community', '/admin/hackathons']
      },
      {
        to: '/admin/coding',
        label: 'Coding Arena',
        icon: 'coding',
        platformOnly: true,
        anyPermission: [PERMISSIONS.CODING_READ, PERMISSIONS.CODING_MANAGE_QUOTA],
        matchPrefixes: ['/admin/coding']
      }
    ]
  },
  {
    label: 'Governance & System',
    items: [
      {
        to: '/admin/security',
        label: 'Security & Audit',
        icon: 'security',
        platformOnly: true,
        anyPermission: [
          PERMISSIONS.SECURITY_VIEW_EVENTS,
          PERMISSIONS.USERS_VIEW_SESSIONS,
          PERMISSIONS.PLATFORM_VIEW_AUDIT_LOGS
        ],
        matchPrefixes: ['/admin/security', '/admin/sessions', '/admin/audit-logs', '/admin/data']
      },
      {
        to: '/admin/settings',
        fallbackTo: '/admin/integrations',
        fallbackPermission: PERMISSIONS.PLATFORM_MANAGE_SETTINGS,
        label: 'Settings & Integrations',
        icon: 'settings',
        platformOnly: true,
        anyPermission: [PERMISSIONS.PLATFORM_MANAGE_SETTINGS, PERMISSIONS.INTEGRATIONS_READ, PERMISSIONS.AI_USAGE_READ],
        matchPrefixes: ['/admin/settings', '/admin/integrations', '/admin/ai-usage']
      }
    ]
  }
];

const PLATFORM_HUB_TABS = [
  {
    id: 'institutions',
    match: (path) =>
      path === '/admin/institutions' ||
      path === '/admin/organization-applications' ||
      path === '/admin/memberships' ||
      path === '/admin/documents' ||
      path.startsWith('/admin/recruitment'),
    tabs: [
      { to: '/admin/institutions', label: 'Institutions', end: true, permission: PERMISSIONS.INSTITUTIONS_READ, platformOnly: true },
      { to: '/admin/organization-applications', label: 'Applications', permission: PERMISSIONS.INSTITUTIONS_REVIEW_APPLICATIONS, platformOnly: true },
      { to: '/admin/memberships', label: 'Memberships', permission: PERMISSIONS.USERS_READ, platformOnly: true },
      { to: '/admin/documents', label: 'Documents', roles: ['PLATFORM_SUPPORT', 'PLATFORM_ADMIN', 'PLATFORM_SUPER_ADMIN', 'INSTITUTION_ADMIN', 'INSTITUTION_MODERATOR'] },
      { to: '/admin/recruitment', label: 'Recruitment', permission: PERMISSIONS.RECRUITMENT_ADMIN_READ, platformOnly: true }
    ]
  },
  {
    id: 'roles',
    match: (path) => path.startsWith('/admin/roles') || path.startsWith('/admin/permissions'),
    tabs: [
      { to: '/admin/roles', label: 'Roles', roles: ['PLATFORM_SUPPORT', 'PLATFORM_ADMIN', 'PLATFORM_SUPER_ADMIN', 'INSTITUTION_ADMIN'] },
      { to: '/admin/permissions', label: 'Permissions', roles: ['PLATFORM_SUPPORT', 'PLATFORM_ADMIN', 'PLATFORM_SUPER_ADMIN', 'INSTITUTION_ADMIN'] }
    ]
  },
  {
    id: 'learning',
    match: (path) =>
      path.startsWith('/admin/learning') ||
      path.startsWith('/admin/assessments') ||
      path.startsWith('/admin/community') ||
      path.startsWith('/admin/hackathons'),
    tabs: [
      { to: '/admin/learning', label: 'Courses', permission: PERMISSIONS.LEARNING_READ, platformOnly: true },
      { to: '/admin/assessments', label: 'Assessments', permission: PERMISSIONS.ASSESSMENTS_READ, platformOnly: true },
      { to: '/admin/community', label: 'Community', permission: PERMISSIONS.COMMUNITY_MODERATE, platformOnly: true },
      { to: '/admin/hackathons', label: 'Hackathons', permission: PERMISSIONS.HACKATHONS_MANAGE, platformOnly: true }
    ]
  },
  {
    id: 'coding',
    match: (path) => path.startsWith('/admin/coding'),
    tabs: [
      { to: '/admin/coding', label: 'Problems', end: true, permission: PERMISSIONS.CODING_READ, platformOnly: true },
      { to: '/admin/coding/quota', label: 'Execution Quota', permission: PERMISSIONS.CODING_MANAGE_QUOTA, platformOnly: true }
    ]
  },
  {
    id: 'security',
    match: (path) =>
      path.startsWith('/admin/security') ||
      path.startsWith('/admin/sessions') ||
      path.startsWith('/admin/audit-logs') ||
      path.startsWith('/admin/data'),
    tabs: [
      { to: '/admin/security', label: 'Security Events', permission: PERMISSIONS.SECURITY_VIEW_EVENTS, platformOnly: true },
      { to: '/admin/sessions', label: 'Sessions', permission: PERMISSIONS.USERS_VIEW_SESSIONS, platformOnly: true },
      { to: '/admin/audit-logs', label: 'Audit Logs', permission: PERMISSIONS.PLATFORM_VIEW_AUDIT_LOGS, platformOnly: true },
      { to: '/admin/data', label: 'Global Data', permission: PERMISSIONS.PLATFORM_GLOBAL_DATA_READ, platformOnly: true, superAdminOnly: true }
    ]
  },
  {
    id: 'settings',
    match: (path) =>
      path.startsWith('/admin/settings') ||
      path.startsWith('/admin/integrations') ||
      path.startsWith('/admin/ai-usage'),
    tabs: [
      { to: '/admin/settings', label: 'Platform Settings', permission: PERMISSIONS.PLATFORM_MANAGE_SETTINGS, platformOnly: true, adminOnlyRoute: true },
      { to: '/admin/integrations', label: 'Integrations', permission: PERMISSIONS.INTEGRATIONS_READ, platformOnly: true },
      { to: '/admin/ai-usage', label: 'AI Monitoring', permission: PERMISSIONS.AI_USAGE_READ, platformOnly: true }
    ]
  }
];

// Simplified Institution Portal Navigation: 3 logical entries
const INSTITUTION_NAV_ITEMS = [
  {
    to: '/institution-admin',
    label: 'Overview',
    icon: 'dashboard',
    end: true,
    matchPaths: ['/institution-admin', '/institution-admin/analytics']
  },
  {
    to: '/institution-admin/members',
    label: 'Members',
    icon: 'users',
    matchPaths: ['/institution-admin/members', '/institution-admin/invitations', '/institution-admin/departments']
  },
  {
    to: '/institution-admin/settings',
    label: 'Settings & Audit',
    icon: 'settings'
  }
];

const BREADCRUMB_LABELS = Object.freeze({
  admin: 'Admin Center',
  'institution-admin': 'Institution Portal',
  'organization-applications': 'Org Applications',
  data: 'Global Data',
  'audit-logs': 'Audit Logs',
  quota: 'Execution Quota',
  recruitment: 'Recruitment',
  'ai-usage': 'AI Monitoring'
});

const AdminLayout = ({ mode = 'platform' }) => {
  const { user, activeInstitutionId, setActiveInstitutionId } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const { hasPermission } = usePermission();
  const {
    isPlatformSuperAdmin,
    isPlatformAdmin,
    isPlatformPrivileged,
    canonicalPlatformRole,
    accountType,
    institutionScopes,
    hasRole
  } = useRole();
  const location = useLocation();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [institutionNames, setInstitutionNames] = useState({});

  const adminInstScopes = useMemo(
    () => institutionScopes.filter((s) => s.role === 'INSTITUTION_ADMIN'),
    [institutionScopes]
  );

  useEffect(() => {
    if (mode !== 'institution' || adminInstScopes.length === 0) return undefined;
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
        setInstitutionNames(map);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [mode, adminInstScopes.length]);

  const canNavigateBreadcrumb = useCallback(
    (path) => {
      if (path === '/admin' || path === '/admin/institutions') {
        return isPlatformPrivileged;
      }
      return true;
    },
    [isPlatformPrivileged]
  );

  const breadcrumbs = useMemo(() => {
    const segments = location.pathname.split('/').filter(Boolean);
    return segments.map((seg, idx) => {
      const path = `/${segments.slice(0, idx + 1).join('/')}`;
      return {
        label: isObjectIdLike(seg) ? 'Details' : BREADCRUMB_LABELS[seg] || seg.replace(/-/g, ' '),
        path,
        clickable: canNavigateBreadcrumb(path)
      };
    });
  }, [location.pathname, canNavigateBreadcrumb]);

  const canSeeItem = useCallback(
    (item) => {
      if (item.superAdminOnly && !isPlatformSuperAdmin) return false;
      if (isPlatformSuperAdmin) return true;
      if (item.adminOnlyRoute && !isPlatformAdmin) return false;
      if (item.platformOnly && !isPlatformPrivileged) return false;
      if (item.permission && !hasPermission(item.permission)) return false;
      if (item.anyPermission && !item.anyPermission.some((p) => hasPermission(p))) return false;
      if (item.roles && !hasRole(item.roles)) return false;
      return true;
    },
    [isPlatformSuperAdmin, isPlatformAdmin, isPlatformPrivileged, hasPermission, hasRole]
  );

  const resolveItemTarget = (item) => {
    if (item.fallbackTo && item.fallbackPermission && !isPlatformAdmin && !hasPermission(item.fallbackPermission)) {
      return item.fallbackTo;
    }
    return item.to;
  };

  const isNavItemActive = (item, navIsActive) => {
    if (item.matchPaths) {
      return item.matchPaths.includes(location.pathname);
    }
    if (item.matchPrefixes) {
      return item.matchPrefixes.some(
        (prefix) => location.pathname === prefix || location.pathname.startsWith(`${prefix}/`)
      );
    }
    return navIsActive;
  };

  const activeHub = useMemo(() => {
    if (mode !== 'platform') return null;
    const matched = PLATFORM_HUB_TABS.find((hub) => hub.match(location.pathname));
    if (!matched) return null;
    const visibleTabs = matched.tabs.filter(canSeeItem);
    return visibleTabs.length > 1 ? { ...matched, tabs: visibleTabs } : null;
  }, [mode, location.pathname, canSeeItem]);

  const showScopedDocumentsNav =
    mode === 'platform' &&
    !isPlatformPrivileged &&
    hasPermission(PERMISSIONS.INSTITUTIONS_MANAGE_DOCUMENTS, null);

  const displayRole = resolveDisplayRole({
    canonicalPlatformRole,
    accountType,
    institutionScopes,
    activeInstitutionId
  });

  return (
    <div className={`adm-shell ${isDark ? 'adm-dark' : ''}`}>
      {mobileOpen && (
        <div
          className="adm-sidebar-backdrop"
          onClick={() => setMobileOpen(false)}
          aria-hidden="true"
        />
      )}

      <aside
        className={`adm-sidebar ${collapsed ? 'collapsed' : ''} ${mobileOpen ? 'mobile-open' : ''}`}
        aria-label="Administration Navigation"
      >
        <div className="adm-sidebar-head">
          {!collapsed && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', minWidth: 0 }}>
              <BrandMark size={24} showWordmark={false} />
              <span className="adm-sidebar-title">
                {mode === 'institution' ? 'Institution Portal' : 'Admin Center'}
              </span>
            </div>
          )}
          <button
            type="button"
            className="adm-btn adm-btn-sm adm-desktop-collapse"
            onClick={() => setCollapsed((c) => !c)}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? <PanelLeftOpen size={15} /> : <PanelLeftClose size={15} />}
          </button>
          <button
            type="button"
            className="adm-btn adm-btn-sm adm-mobile-close"
            onClick={() => setMobileOpen(false)}
            aria-label="Close navigation"
          >
            <X size={15} />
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
                  onClick={() => setMobileOpen(false)}
                  className={({ isActive }) =>
                    `adm-nav-item ${isNavItemActive(item, isActive) ? 'active' : ''}`
                  }
                  title={item.label}
                >
                  <span className="adm-nav-icon">
                    <NavIcon name={item.icon} />
                  </span>
                  {!collapsed && <span>{item.label}</span>}
                </NavLink>
              ))}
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
                        to={resolveItemTarget(item)}
                        end={item.end}
                        onClick={() => setMobileOpen(false)}
                        className={({ isActive }) =>
                          `adm-nav-item ${isNavItemActive(item, isActive) ? 'active' : ''}`
                        }
                        title={item.label}
                      >
                        <span className="adm-nav-icon">
                          <NavIcon name={item.icon} />
                        </span>
                        {!collapsed && <span>{item.label}</span>}
                      </NavLink>
                    ))}
                  </div>
                );
              })}

              {showScopedDocumentsNav && (
                <div className="adm-nav-group">
                  {!collapsed && <div className="adm-nav-group-label">Verification</div>}
                  <NavLink
                    to="/admin/documents"
                    onClick={() => setMobileOpen(false)}
                    className={({ isActive }) => `adm-nav-item ${isActive ? 'active' : ''}`}
                    title="Document Queue"
                  >
                    <span className="adm-nav-icon">
                      <NavIcon name="documents" />
                    </span>
                    {!collapsed && <span>Document Queue</span>}
                  </NavLink>
                </div>
              )}
            </>
          )}
        </nav>

        <div className="adm-sidebar-footer">
          {mode === 'institution' && isPlatformPrivileged && (
            <Link to="/admin" className="adm-nav-item" title="Platform Admin" onClick={() => setMobileOpen(false)}>
              <span className="adm-nav-icon">
                <NavIcon name="roles" />
              </span>
              {!collapsed && <span>Platform Admin</span>}
            </Link>
          )}
          {mode === 'platform' && adminInstScopes.length > 0 && (
            <Link to="/institution-admin" className="adm-nav-item" title="Institution Portal" onClick={() => setMobileOpen(false)}>
              <span className="adm-nav-icon">
                <NavIcon name="institutions" />
              </span>
              {!collapsed && <span>Institution Portal</span>}
            </Link>
          )}
          <Link to="/dashboard" className="adm-nav-item" title="Back to SpaceOne" onClick={() => setMobileOpen(false)}>
            <span className="adm-nav-icon">
              <NavIcon name="back" />
            </span>
            {!collapsed && <span>Back to SpaceOne</span>}
          </Link>
        </div>
      </aside>

      <div className="adm-main">
        <header className="adm-topbar">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', minWidth: 0 }}>
            <button
              type="button"
              className="adm-btn adm-btn-sm adm-mobile-toggle"
              onClick={() => setMobileOpen(true)}
              aria-label="Open admin navigation"
            >
              <Menu size={17} />
            </button>

            <div className="adm-breadcrumbs" aria-label="Breadcrumb">
              <Link to="/dashboard">SpaceOne</Link>
              {breadcrumbs.map((crumb, idx) => (
                <span key={crumb.path} style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
                  <span>/</span>
                  {idx === breadcrumbs.length - 1 || !crumb.clickable ? (
                    <strong style={{ textTransform: 'capitalize' }}>{crumb.label}</strong>
                  ) : (
                    <Link to={crumb.path} style={{ textTransform: 'capitalize' }}>
                      {crumb.label}
                    </Link>
                  )}
                </span>
              ))}
            </div>
          </div>

          <div className="adm-topbar-actions">
            {mode === 'institution' && adminInstScopes.length > 0 && (
              <select
                className="adm-select"
                aria-label="Active institution scope"
                value={activeInstitutionId || adminInstScopes[0]?.institutionId || ''}
                onChange={(e) => setActiveInstitutionId(e.target.value)}
              >
                {adminInstScopes.map((scope) => {
                  const instName =
                    institutionNames[String(scope.institutionId)] || 'Institution';
                  return (
                    <option key={scope.institutionId} value={scope.institutionId}>
                      {instName} ({formatRoleLabel(scope.role)})
                    </option>
                  );
                })}
              </select>
            )}

            <span className="adm-badge adm-badge-accent">{displayRole}</span>
            <UserAvatar user={user} size={28} singleInitial />
            <span className="adm-topbar-email adm-topbar-name" title={user?.name || 'Administrator'}>
              {user?.name || 'Administrator'}
            </span>
            <NotificationBell compact />
            <button
              type="button"
              className="adm-btn adm-btn-sm"
              onClick={toggleTheme}
              aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              data-testid="admin-theme-toggle"
            >
              {isDark ? <Sun size={15} /> : <Moon size={15} />}
              <span className="adm-theme-label">{isDark ? 'Light' : 'Dark'}</span>
            </button>
          </div>
        </header>

        {activeHub && (
          <nav className="adm-hub-tabs" aria-label="Section views">
            {activeHub.tabs.map((tab) => (
              <NavLink
                key={tab.to}
                to={tab.to}
                end={tab.end}
                className={({ isActive }) => `adm-hub-tab ${isActive ? 'active' : ''}`}
              >
                {tab.label}
              </NavLink>
            ))}
          </nav>
        )}

        <section className="adm-content">
          <Outlet />
        </section>
      </div>
    </div>
  );
};

export default AdminLayout;
