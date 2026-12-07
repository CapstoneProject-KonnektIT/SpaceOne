import { Link, useLocation } from 'react-router-dom';
import {
  LayoutGrid,
  BookOpen,
  Code2,
  ClipboardCheck,
  Award,
  Shield,
  Building2,
  FileCheck2,
  Settings,
  Briefcase,
  FileText,
  Send,
  Eye,
  Sparkles,
  PanelLeftClose,
  PanelLeftOpen
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useRole } from '../hooks/useRole';
import { usePermission } from '../hooks/usePermission';
import { INSTITUTION_ROLES, PERMISSIONS } from '../constants/rbac';
import { resolveDisplayRole } from '../utils/formatters';
import BrandMark from './ui/BrandMark';

const NAV_ITEMS = [
  {
    key: 'home',
    label: 'Home',
    to: '/dashboard',
    publicTo: '/',
    exact: true,
    icon: LayoutGrid
  },
  {
    key: 'learn',
    label: 'Learn',
    to: '/courses',
    matchPrefixes: ['/courses', '/assignments', '/lessons'],
    icon: BookOpen
  },
  {
    key: 'coding',
    label: 'Coding Arena',
    to: '/coding',
    matchPrefixes: ['/coding'],
    icon: Code2
  },
  {
    key: 'assessments',
    label: 'Assessments',
    to: '/exams',
    matchPrefixes: ['/exams'],
    icon: ClipboardCheck
  },
  {
    key: 'passport',
    label: 'Career Passport',
    to: '/passport',
    matchPrefixes: ['/passport'],
    icon: Award
  },
  {
    key: 'intelligence',
    label: 'SpaceOne Intelligence',
    to: '/intelligence',
    matchPrefixes: ['/intelligence'],
    icon: Sparkles,
    authOnly: true
  }
];

const Sidebar = ({
  isOpen = false,
  collapsed = false,
  onToggleCollapse = () => {},
  onClose = () => {}
}) => {
  const { user, activeInstitutionId, activeRecruiterOrgId } = useAuth();
  const {
    isPlatformSuperAdmin,
    isPlatformPrivileged,
    canonicalPlatformRole,
    accountType,
    institutionScopes,
    recruiterScopes
  } = useRole();
  const { hasPermission } = usePermission();
  const location = useLocation();

  const hasInstAdminScope = institutionScopes.some((s) => s.role === INSTITUTION_ROLES.INSTITUTION_ADMIN);
  const hasPlacementHeadScope = institutionScopes.some((s) => s.role === INSTITUTION_ROLES.PLACEMENT_HEAD);
  const hasStudentScope =
    institutionScopes.some((s) => s.role === INSTITUTION_ROLES.STUDENT) ||
    canonicalPlatformRole === 'STUDENT';
  const canManageDocuments =
    !isPlatformPrivileged &&
    !hasInstAdminScope &&
    hasPermission(PERMISSIONS.INSTITUTIONS_MANAGE_DOCUMENTS, null);

  const isItemActive = (item) => {
    const current = location.pathname;
    if (item.exact) {
      return user ? current === '/dashboard' || current === '/' : current === '/';
    }
    if (item.matchPrefixes) {
      return item.matchPrefixes.some((p) =>
        p === '/coding'
          ? current === '/coding' || current.startsWith('/coding/')
          : current.startsWith(p)
      );
    }
    return current === item.to;
  };

  const isSettingsActive =
    location.pathname.startsWith('/profile') || location.pathname.startsWith('/settings');

  const displayRole = resolveDisplayRole({
    canonicalPlatformRole,
    accountType,
    institutionScopes,
    activeInstitutionId,
    recruiterScopes,
    activeRecruiterOrgId
  });
  const hasRecruiterScope = Array.isArray(recruiterScopes) && recruiterScopes.length > 0;
  const hasExplicitRecruitmentAccess =
    hasPermission(PERMISSIONS.RECRUITMENT_ACCESS, null, null) ||
    hasPermission(PERMISSIONS.RECRUITMENT_MANAGE_ALL, null, null);
  const canAccessRecruitmentPortal =
    isPlatformSuperAdmin || hasPlacementHeadScope || hasRecruiterScope || hasExplicitRecruitmentAccess;
  const userInitial = user?.name ? user.name.charAt(0).toUpperCase() : 'U';

  return (
    <>
      {isOpen && (
        <div
          className="app-sidebar-backdrop"
          onClick={onClose}
          aria-hidden="true"
        />
      )}

      <aside className={`app-sidebar ${isOpen ? 'mobile-open' : ''} ${collapsed ? 'desktop-collapsed' : ''}`}>
        <div className="sidebar-brand-wrapper">
          <Link to={user ? '/dashboard' : '/'} className="sidebar-brand-link" onClick={onClose}>
            <BrandMark size={26} showWordmark={!collapsed} />
          </Link>
          <button
            type="button"
            className="topbar-icon-btn so-sidebar-collapse-btn"
            onClick={onToggleCollapse}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? <PanelLeftOpen size={17} /> : <PanelLeftClose size={17} />}
          </button>
        </div>

        <nav className="sidebar-nav-list" aria-label="Main Navigation">
          {!collapsed && <div className="so-sidebar-group-label">Platform</div>}
          {NAV_ITEMS.filter((item) => !item.authOnly || user).map((item) => {
            const active = isItemActive(item);
            const targetUrl = !user && item.publicTo ? item.publicTo : item.to;
            const Icon = item.icon;

            return (
              <Link
                key={item.key}
                to={targetUrl}
                onClick={onClose}
                className={`sidebar-nav-link ${active ? 'active' : ''}`}
                aria-current={active ? 'page' : undefined}
                title={collapsed ? item.label : undefined}
              >
                <span className="sidebar-nav-icon">
                  <Icon size={18} strokeWidth={1.9} />
                </span>
                {!collapsed && <span className="sidebar-nav-label">{item.label}</span>}
              </Link>
            );
          })}

          {(isPlatformPrivileged || hasInstAdminScope || canManageDocuments || user) && (
            <>
              {user && (
                <>
                  {!collapsed && (
                    <div className="so-sidebar-group-label" style={{ marginTop: '0.75rem' }}>
                      Careers
                    </div>
                  )}
                  {[
                    { to: '/careers/opportunities', label: 'Career Opportunities', icon: Briefcase, isCampus: false },
                    ...(hasStudentScope
                      ? [{ to: '/careers/opportunities?scope=campus', label: 'Campus Placement', icon: Building2, isCampus: true }]
                      : []),
                    { to: '/careers/applications', label: 'My Applications', icon: FileText },
                    { to: '/careers/invitations', label: 'Recruiter Invitations', icon: Send },
                    { to: '/careers/visibility', label: 'Career Profile Visibility', icon: Eye }
                  ].map((cItem) => {
                    const isCampusRoute = location.search.includes('scope=campus');
                    const active = cItem.to.startsWith('/careers/opportunities')
                      ? location.pathname === '/careers/opportunities' && Boolean(cItem.isCampus) === isCampusRoute
                      : location.pathname.startsWith(cItem.to);
                    const CIcon = cItem.icon;
                    return (
                      <Link
                        key={cItem.to}
                        to={cItem.to}
                        onClick={onClose}
                        className={`sidebar-nav-link ${active ? 'active' : ''}`}
                        aria-current={active ? 'page' : undefined}
                        title={collapsed ? cItem.label : undefined}
                      >
                        <span className="sidebar-nav-icon">
                          <CIcon size={18} strokeWidth={1.9} />
                        </span>
                        {!collapsed && <span className="sidebar-nav-label">{cItem.label}</span>}
                      </Link>
                    );
                  })}
                </>
              )}

              {(canAccessRecruitmentPortal || hasInstAdminScope || isPlatformPrivileged || canManageDocuments) && (
                <>
                  {!collapsed && (
                    <div className="so-sidebar-group-label" style={{ marginTop: '0.75rem' }}>
                      Management
                    </div>
                  )}

                  {canAccessRecruitmentPortal && (
                    <Link
                      to="/recruiter"
                      onClick={onClose}
                      className={`sidebar-nav-link ${location.pathname === '/recruiter' || (location.pathname.startsWith('/recruiter/') && !location.pathname.startsWith('/recruiter/onboarding')) ? 'active' : ''}`}
                      aria-current={location.pathname.startsWith('/recruiter') ? 'page' : undefined}
                      title={collapsed ? 'For Recruiters' : undefined}
                    >
                      <span className="sidebar-nav-icon">
                        <Briefcase size={18} strokeWidth={1.9} />
                      </span>
                      {!collapsed && <span className="sidebar-nav-label">For Recruiters</span>}
                    </Link>
                  )}

                  {hasInstAdminScope && (
                    <Link
                      to="/institution-admin"
                      onClick={onClose}
                      className={`sidebar-nav-link ${location.pathname.startsWith('/institution-admin') ? 'active' : ''}`}
                      aria-current={location.pathname.startsWith('/institution-admin') ? 'page' : undefined}
                      title={collapsed ? 'Institution Portal' : undefined}
                    >
                      <span className="sidebar-nav-icon">
                        <Building2 size={18} strokeWidth={1.9} />
                      </span>
                      {!collapsed && <span className="sidebar-nav-label">Institution Portal</span>}
                    </Link>
                  )}

                  {isPlatformPrivileged && (
                    <Link
                      to="/admin"
                      onClick={onClose}
                      className={`sidebar-nav-link ${location.pathname.startsWith('/admin') ? 'active' : ''}`}
                      aria-current={location.pathname.startsWith('/admin') ? 'page' : undefined}
                      title={collapsed ? 'Admin Center' : undefined}
                    >
                      <span className="sidebar-nav-icon">
                        <Shield size={18} strokeWidth={1.9} />
                      </span>
                      {!collapsed && <span className="sidebar-nav-label">Admin Center</span>}
                    </Link>
                  )}

                  {canManageDocuments && (
                    <Link
                      to="/admin/documents"
                      onClick={onClose}
                      className={`sidebar-nav-link ${location.pathname.startsWith('/admin/documents') ? 'active' : ''}`}
                      aria-current={location.pathname.startsWith('/admin/documents') ? 'page' : undefined}
                      title={collapsed ? 'Document Queue' : undefined}
                    >
                      <span className="sidebar-nav-icon">
                        <FileCheck2 size={18} strokeWidth={1.9} />
                      </span>
                      {!collapsed && <span className="sidebar-nav-label">Document Queue</span>}
                    </Link>
                  )}
                </>
              )}

              {user && (
                <Link
                  to="/profile"
                  onClick={onClose}
                  className={`sidebar-nav-link ${isSettingsActive ? 'active' : ''}`}
                  aria-current={isSettingsActive ? 'page' : undefined}
                  title={collapsed ? 'Account & Settings' : undefined}
                >
                  <span className="sidebar-nav-icon">
                    <Settings size={18} strokeWidth={1.9} />
                  </span>
                  {!collapsed && <span className="sidebar-nav-label">Settings</span>}
                </Link>
              )}
            </>
          )}
        </nav>

        {user && (
          <div className="sidebar-bottom-section">
            <Link
              to="/profile"
              onClick={onClose}
              className="so-sidebar-user-card"
              title={collapsed ? `${user.name} (${displayRole})` : undefined}
            >
              <span className="so-sidebar-avatar">{userInitial}</span>
              {!collapsed && (
                <span className="so-sidebar-user-meta">
                  <span className="so-sidebar-user-name">{user.name}</span>
                  <span className="so-sidebar-user-role">{displayRole}</span>
                </span>
              )}
            </Link>
          </div>
        )}
      </aside>
    </>
  );
};

export default Sidebar;
