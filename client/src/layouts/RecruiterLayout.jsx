import { useMemo, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import {
  LayoutDashboard,
  Users,
  Bookmark,
  Briefcase,
  FileText,
  GitBranch,
  Sparkles,
  Building2,
  Settings,
  ArrowLeft,
  PanelLeftClose,
  PanelLeftOpen,
  Menu,
  Sun,
  Moon,
  X,
  AlertTriangle
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { usePermission } from '../hooks/usePermission';
import { useRole } from '../hooks/useRole';
import { PERMISSIONS } from '../constants/rbac';
import { formatRoleLabel, formatStatusLabel } from '../utils/formatters';
import BrandMark from '../components/ui/BrandMark';
import NotificationBell from '../components/ui/NotificationBell';
import StatusBadge from '../components/ui/StatusBadge';
import '../styles/admin.css';
import '../styles/recruitment.css';

// Exact 9 navigation entries specified for Recruiter & Placement Portal
const RECRUITER_NAV_ITEMS = [
  { to: '/recruiter', label: 'Overview', icon: 'overview', end: true, anyPermission: [PERMISSIONS.RECRUITMENT_ACCESS, PERMISSIONS.RECRUITER_ORGANIZATION_READ, PERMISSIONS.EMPLOYER_ORGANIZATION_VIEW] },
  { to: '/recruiter/talent', label: 'Find Talent', icon: 'talent', anyPermission: [PERMISSIONS.RECRUITER_CANDIDATES_SEARCH] },
  { to: '/recruiter/saved', label: 'Saved Candidates', icon: 'saved', anyPermission: [PERMISSIONS.RECRUITER_CANDIDATES_SAVE] },
  { to: '/recruiter/opportunities', label: 'Opportunities', icon: 'opportunities', anyPermission: [PERMISSIONS.RECRUITMENT_VIEW, PERMISSIONS.RECRUITER_OPPORTUNITIES_READ] },
  { to: '/recruiter/applications', label: 'Applications', icon: 'applications', anyPermission: [PERMISSIONS.RECRUITMENT_VIEW_APPLICANTS, PERMISSIONS.RECRUITER_APPLICATIONS_READ] },
  { to: '/recruiter/pipeline', label: 'Talent Pipeline', icon: 'pipeline', anyPermission: [PERMISSIONS.RECRUITER_PIPELINE_MANAGE] },
  { to: '/recruiter/ai-search', label: 'AI Talent Search', icon: 'ai', anyPermission: [PERMISSIONS.RECRUITER_AI_SEARCH] },
  { to: '/recruiter/organization', label: 'Organization', icon: 'organization', anyPermission: [PERMISSIONS.RECRUITER_ORGANIZATION_READ, PERMISSIONS.EMPLOYER_ORGANIZATION_VIEW, PERMISSIONS.EMPLOYER_TEAM_VIEW] },
  { to: '/recruiter/settings', label: 'Settings', icon: 'settings', anyPermission: [PERMISSIONS.RECRUITER_ORGANIZATION_READ, PERMISSIONS.EMPLOYER_ORGANIZATION_VIEW, PERMISSIONS.RECRUITMENT_ACCESS] }
];

const RecruiterIcon = ({ name }) => {
  const props = { size: 17, strokeWidth: 1.9, 'aria-hidden': true };
  switch (name) {
    case 'overview':
      return <LayoutDashboard {...props} />;
    case 'talent':
      return <Users {...props} />;
    case 'saved':
      return <Bookmark {...props} />;
    case 'opportunities':
      return <Briefcase {...props} />;
    case 'applications':
      return <FileText {...props} />;
    case 'pipeline':
      return <GitBranch {...props} />;
    case 'ai':
      return <Sparkles {...props} />;
    case 'organization':
      return <Building2 {...props} />;
    case 'settings':
      return <Settings {...props} />;
    default:
      return <LayoutDashboard {...props} />;
  }
};

const BREADCRUMB_MAP = Object.freeze({
  recruiter: 'Recruiter Portal',
  talent: 'Find Talent',
  saved: 'Saved Candidates',
  opportunities: 'Opportunities',
  applications: 'Applications',
  pipeline: 'Talent Pipeline',
  'ai-search': 'AI Talent Search',
  organization: 'Organization',
  settings: 'Settings'
});

const RecruiterLayout = () => {
  const { user, activeInstitutionId, activeRecruiterOrgId, setActiveRecruiterOrgId } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const { hasPermission } = usePermission();
  const {
    isPlatformSuperAdmin,
    isPlatformAdmin,
    isPlacementHead,
    recruiterScopes
  } = useRole();
  const location = useLocation();

  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const activeScope = useMemo(() => {
    if (!Array.isArray(recruiterScopes) || recruiterScopes.length === 0) return null;
    return (
      recruiterScopes.find((s) => String(s.organizationId) === String(activeRecruiterOrgId)) ||
      recruiterScopes[0]
    );
  }, [recruiterScopes, activeRecruiterOrgId]);

  const visibleNavItems = useMemo(() => {
    if (isPlatformSuperAdmin) return RECRUITER_NAV_ITEMS;
    const orgId = activeScope?.organizationId || activeRecruiterOrgId;
    return RECRUITER_NAV_ITEMS.filter((item) => {
      if (item.anyPermission && item.anyPermission.length > 0) {
        return item.anyPermission.some((p) => hasPermission(p, activeInstitutionId, orgId));
      }
      return !item.permission || hasPermission(item.permission, activeInstitutionId, orgId);
    });
  }, [isPlatformSuperAdmin, activeScope, activeInstitutionId, activeRecruiterOrgId, hasPermission]);

  const breadcrumbs = useMemo(() => {
    const parts = location.pathname.split('/').filter(Boolean);
    return parts.slice(0, 2).map((seg, idx) => ({
      label: BREADCRUMB_MAP[seg] || (idx === 1 && parts[0] === 'recruiter' ? 'Candidate Profile' : seg),
      to: `/${parts.slice(0, idx + 1).join('/')}`
    }));
  }, [location.pathname]);

  const isVerified = activeScope?.verificationStatus === 'VERIFIED';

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
        aria-label="Recruiter Navigation"
      >
        <div className="adm-sidebar-head">
          {!collapsed && (
            <Link
              to="/recruiter"
              style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', minWidth: 0, textDecoration: 'none', color: 'inherit' }}
              onClick={() => setMobileOpen(false)}
            >
              <BrandMark size={24} showWordmark={false} />
              <span className="adm-sidebar-title">Recruiter Portal</span>
            </Link>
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
          <div className="adm-nav-group">
            {!collapsed && <div className="adm-nav-group-label">Talent Acquisition</div>}
            {visibleNavItems.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                onClick={() => setMobileOpen(false)}
                className={({ isActive }) => `adm-nav-item ${isActive ? 'active' : ''}`}
                title={collapsed ? item.label : undefined}
              >
                <span className="adm-nav-icon">
                  <RecruiterIcon name={item.icon} />
                </span>
                {!collapsed && <span>{item.label}</span>}
              </NavLink>
            ))}
          </div>
        </nav>

        <div className="adm-sidebar-footer">
          <Link
            to="/dashboard"
            className="adm-nav-item"
            onClick={() => setMobileOpen(false)}
            title={collapsed ? 'Back to SpaceOne' : undefined}
          >
            <span className="adm-nav-icon">
              <ArrowLeft size={16} />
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
              aria-label="Open navigation"
            >
              <Menu size={17} />
            </button>

            <div className="adm-breadcrumbs" aria-label="Breadcrumb">
              <Link to="/dashboard">SpaceOne</Link>
              {breadcrumbs.map((bc, idx) => (
                <span key={bc.to} style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
                  <span>/</span>
                  {idx === breadcrumbs.length - 1 ? (
                    <strong>{bc.label}</strong>
                  ) : (
                    <Link to={bc.to}>{bc.label}</Link>
                  )}
                </span>
              ))}
            </div>
          </div>

          <div className="adm-topbar-actions">
            {recruiterScopes.length > 1 ? (
              <select
                className="adm-select"
                style={{ maxWidth: 200 }}
                value={activeScope?.organizationId || ''}
                onChange={(e) => setActiveRecruiterOrgId(e.target.value)}
                aria-label="Active recruiter organization"
              >
                {recruiterScopes.map((s) => (
                  <option key={s.organizationId} value={s.organizationId}>
                    {s.organizationName || 'Organization'}
                  </option>
                ))}
              </select>
            ) : activeScope ? (
              <span style={{ fontSize: '0.84rem', fontWeight: 600 }}>
                {activeScope.organizationName}
              </span>
            ) : null}

            {activeScope && (
              <StatusBadge
                status={activeScope.verificationStatus || 'PENDING'}
                label={formatStatusLabel(activeScope.verificationStatus || 'PENDING')}
              />
            )}

            <span className="adm-badge adm-badge-accent">
              {isPlatformSuperAdmin
                ? 'Super Admin (Global)'
                : isPlacementHead()
                  ? 'Placement Head'
                  : isPlatformAdmin
                    ? 'Platform Admin'
                    : formatRoleLabel(activeScope?.role || 'RECRUITER')}
            </span>

            <span className="adm-topbar-email" title={user?.email || ''}>
              {user?.name || user?.email}
            </span>

            <NotificationBell compact />

            <button
              type="button"
              className="adm-btn adm-btn-sm"
              onClick={toggleTheme}
              aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            >
              {isDark ? <Sun size={15} /> : <Moon size={15} />}
              <span className="adm-theme-label">{isDark ? 'Light' : 'Dark'}</span>
            </button>
          </div>
        </header>

        <section className="adm-content">
          {activeScope && !isVerified && (
            <div className="rec-banner rec-banner-warn" style={{ marginBottom: '1rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <AlertTriangle size={16} />
                <span>
                  <strong>Organization verification status: {formatStatusLabel(activeScope.verificationStatus)}.</strong>{' '}
                  Candidate search, contact requests, AI Talent Search, and publishing live opportunities unlock once verified by SpaceOne Platform Admins.
                </span>
              </div>
              <Link to="/recruiter/organization" className="btn btn-secondary btn-sm">
                Verification Details
              </Link>
            </div>
          )}

          <Outlet />
        </section>
      </div>
    </div>
  );
};

export default RecruiterLayout;
