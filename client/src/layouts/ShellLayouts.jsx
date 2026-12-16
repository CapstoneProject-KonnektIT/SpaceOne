import { useState } from 'react';
import { Link, Outlet, useLocation } from 'react-router-dom';
import { Menu, Moon, Sun, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import BrandMark from '../components/ui/BrandMark';

const ThemeToggleButton = () => {
  const { isDark, toggleTheme } = useTheme();
  return (
    <button
      type="button"
      className="topbar-icon-btn"
      onClick={toggleTheme}
      aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
      title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
      data-testid="global-theme-toggle"
    >
      {isDark ? <Sun size={17} strokeWidth={1.5} /> : <Moon size={17} strokeWidth={1.5} />}
    </button>
  );
};

/**
 * Public marketing shell (responsive sticky topbar with mobile drawer, no left sidebar).
 */
export const PublicLayout = () => {
  const { user } = useAuth();
  const { pathname } = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  if (pathname === '/') {
    return <Outlet />;
  }

  return (
    <div className="so-shell-page">
      <header className="so-public-header">
        <div className="so-public-header-left">
          <Link to="/" style={{ textDecoration: 'none' }} onClick={() => setMobileMenuOpen(false)}>
            <BrandMark size={28} />
          </Link>
          <nav className="so-public-nav" aria-label="Public Navigation">
            <Link to="/courses" className="so-public-nav-link">
              Courses
            </Link>
            <Link to="/coding" className="so-public-nav-link">
              Coding Arena
            </Link>
            <Link to="/exams" className="so-public-nav-link">
              Assessments
            </Link>
          </nav>
        </div>

        <div className="so-public-actions">
          <ThemeToggleButton />
          <div className="so-public-cta-desktop">
            {user ? (
              <Link to="/dashboard" className="btn btn-primary" style={{ padding: '0.42rem 0.95rem', fontSize: '0.84rem' }}>
                Dashboard
              </Link>
            ) : (
              <>
                <Link to="/login" className="btn btn-secondary" style={{ padding: '0.42rem 0.85rem', fontSize: '0.84rem' }}>
                  Sign in
                </Link>
                <Link to="/register" className="btn btn-primary" style={{ padding: '0.42rem 0.95rem', fontSize: '0.84rem' }}>
                  Get started
                </Link>
              </>
            )}
          </div>
          <button
            type="button"
            className="topbar-icon-btn so-public-mobile-toggle"
            aria-label={mobileMenuOpen ? 'Close menu' : 'Open menu'}
            aria-expanded={mobileMenuOpen}
            onClick={() => setMobileMenuOpen((v) => !v)}
          >
            {mobileMenuOpen ? <X size={18} strokeWidth={1.5} /> : <Menu size={18} strokeWidth={1.5} />}
          </button>
        </div>
      </header>

      {mobileMenuOpen && (
        <div className="so-public-mobile-drawer" role="dialog" aria-label="Mobile Navigation">
          <Link to="/courses" className="so-public-mobile-link" onClick={() => setMobileMenuOpen(false)}>
            Courses
          </Link>
          <Link to="/coding" className="so-public-mobile-link" onClick={() => setMobileMenuOpen(false)}>
            Coding Arena
          </Link>
          <Link to="/exams" className="so-public-mobile-link" onClick={() => setMobileMenuOpen(false)}>
            Assessments
          </Link>
          <div className="so-public-mobile-ctas">
            {user ? (
              <Link to="/dashboard" className="btn btn-primary" onClick={() => setMobileMenuOpen(false)}>
                Dashboard
              </Link>
            ) : (
              <>
                <Link to="/login" className="btn btn-secondary" onClick={() => setMobileMenuOpen(false)}>
                  Sign in
                </Link>
                <Link to="/register" className="btn btn-primary" onClick={() => setMobileMenuOpen(false)}>
                  Get started
                </Link>
              </>
            )}
          </div>
        </div>
      )}

      <main className="so-public-main">
        <Outlet />
      </main>
    </div>
  );
};

/**
 * Clean distraction-free Authentication shell (minimal header, no sidebar/search).
 */
export const AuthLayout = () => (
  <div className="so-auth-shell">
    <header className="so-auth-header">
      <Link to="/" style={{ textDecoration: 'none' }}>
        <BrandMark size={26} />
      </Link>
      <ThemeToggleButton />
    </header>
    <main className="so-auth-main">
      <Outlet />
    </main>
  </div>
);

/**
 * Distraction-free Focus Player shell for Course Player & Timed Exam Player (no left sidebar).
 */
export const FocusLayout = () => (
  <div className="so-focus-shell">
    <main className="so-focus-main">
      <Outlet />
    </main>
  </div>
);
