import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Menu, X } from 'lucide-react';
import { useAuth } from '../../../context/AuthContext';
import BrandMark from '../../../components/ui/BrandMark';
import { smoothScrollToId } from './scrollHelpers';

/**
 * Scene 1 & Global Cinematic Navigation:
 * - Uses shared .lp-shell-container so logo left edge aligns with Hero text column
 *   and CTA right edge aligns with Hero laptop column.
 * - Includes an intentional 2px SpaceOne Indigo scroll-progress line pinned at top: 0.
 * - Transparent at top, dark blurred scrim after 80px.
 */
const LandingNav = ({ scrolled = false, reducedMotion = false }) => {
  const { user } = useAuth();
  const [drawerOpen, setDrawerOpen] = useState(false);

  const dialogRef = useRef(null);
  const triggerRef = useRef(null);

  const closeDrawer = useCallback(() => {
    setDrawerOpen(false);
    requestAnimationFrame(() => triggerRef.current?.focus());
  }, []);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return undefined;

    if (drawerOpen) {
      if (!dialog.open && typeof dialog.showModal === 'function') {
        dialog.showModal();
      }
      document.body.style.overflow = 'hidden';
    } else {
      if (dialog.open && typeof dialog.close === 'function') {
        dialog.close();
      }
      document.body.style.overflow = '';
    }

    return () => {
      document.body.style.overflow = '';
    };
  }, [drawerOpen]);

  // Focus trap inside mobile sheet when open
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!drawerOpen || !dialog) return undefined;

    const handleKeyDown = (e) => {
      if (e.key !== 'Tab') return;
      const focusables = dialog.querySelectorAll(
        'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])'
      );
      if (!focusables.length) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];

      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };

    dialog.addEventListener('keydown', handleKeyDown);
    return () => dialog.removeEventListener('keydown', handleKeyDown);
  }, [drawerOpen]);

  const handleAnchorClick = (e, id) => {
    e.preventDefault();
    if (drawerOpen) setDrawerOpen(false);
    smoothScrollToId(id, reducedMotion);
  };

  return (
    <>
      <div className="lp-skip-links">
        <a className="lp-skip-link" href="#main-content">
          Skip to main content
        </a>
        <a
          className="lp-skip-link is-secondary"
          href="#get-started"
          onClick={(e) => handleAnchorClick(e, 'get-started')}
        >
          Skip to final section
        </a>
      </div>

      {/* Intentional 2px SpaceOne Indigo scroll-progress line */}
      <div className="lp-top-scroll-track" aria-hidden="true">
        <div className="lp-top-scroll-bar" />
      </div>

      <header className={`lp-nav-header ${scrolled ? 'is-scrolled' : ''}`}>
        <div className="lp-nav-inner lp-shell-container">
          <Link to="/" className="lp-nav-brand" aria-label="SpaceOne Home">
            <BrandMark size={26} />
          </Link>

          <nav className="lp-nav-links" aria-label="Landing Navigation">
            <a
              href="#universe"
              className="lp-nav-link"
              onClick={(e) => handleAnchorClick(e, 'universe')}
            >
              Platform
            </a>
          </nav>

          <div className="lp-nav-actions">
            <div className="lp-nav-desktop-ctas">
              {user ? (
                <Link to="/dashboard" className="lp-btn lp-btn-primary lp-btn-sm">
                  Dashboard
                  <ArrowRight size={15} className="lp-arrow" />
                </Link>
              ) : (
                <>
                  <Link to="/login" className="lp-btn lp-btn-ghost lp-btn-sm">
                    Sign in
                  </Link>
                  <Link to="/register" className="lp-btn lp-btn-primary lp-btn-sm">
                    Get Started
                    <ArrowRight size={15} className="lp-arrow" />
                  </Link>
                </>
              )}
            </div>

            <button
              ref={triggerRef}
              type="button"
              className="lp-icon-btn lp-mobile-menu-trigger"
              aria-label="Open navigation menu"
              aria-expanded={drawerOpen}
              aria-controls="lp-mobile-drawer"
              onClick={() => setDrawerOpen(true)}
            >
              <Menu size={20} />
            </button>
          </div>
        </div>
      </header>

      <dialog
        ref={dialogRef}
        id="lp-mobile-drawer"
        className="lp-mobile-drawer-dialog"
        aria-label="Mobile Navigation"
        onCancel={(e) => {
          e.preventDefault();
          closeDrawer();
        }}
        onClick={(e) => {
          if (e.target === dialogRef.current) closeDrawer();
        }}
      >
        <div className="lp-mobile-drawer-sheet">
          <div className="lp-mobile-drawer-top">
            <BrandMark size={26} />
            <button
              type="button"
              className="lp-icon-btn"
              aria-label="Close navigation menu"
              onClick={closeDrawer}
              autoFocus
            >
              <X size={20} />
            </button>
          </div>

          <nav className="lp-mobile-drawer-links" aria-label="Mobile Sections">
            <a
              href="#universe"
              className="lp-mobile-drawer-link"
              onClick={(e) => handleAnchorClick(e, 'universe')}
            >
              Platform
            </a>
            <a
              href="#learning"
              className="lp-mobile-drawer-link"
              onClick={(e) => handleAnchorClick(e, 'learning')}
            >
              Learning
            </a>
            <a
              href="#arena"
              className="lp-mobile-drawer-link"
              onClick={(e) => handleAnchorClick(e, 'arena')}
            >
              Coding Arena
            </a>
            <a
              href="#intelligence"
              className="lp-mobile-drawer-link"
              onClick={(e) => handleAnchorClick(e, 'intelligence')}
            >
              AI Intelligence
            </a>
            <a
              href="#passport"
              className="lp-mobile-drawer-link"
              onClick={(e) => handleAnchorClick(e, 'passport')}
            >
              Career Passport
            </a>
            <a
              href="#recruitment"
              className="lp-mobile-drawer-link"
              onClick={(e) => handleAnchorClick(e, 'recruitment')}
            >
              Recruitment
            </a>
          </nav>

          <div className="lp-mobile-drawer-ctas">
            {user ? (
              <Link
                to="/dashboard"
                className="lp-btn lp-btn-primary lp-btn-full"
                onClick={() => setDrawerOpen(false)}
              >
                Dashboard
                <ArrowRight size={16} />
              </Link>
            ) : (
              <>
                <Link
                  to="/login"
                  className="lp-btn lp-btn-secondary lp-btn-full"
                  onClick={() => setDrawerOpen(false)}
                >
                  Sign in
                </Link>
                <Link
                  to="/register"
                  className="lp-btn lp-btn-primary lp-btn-full"
                  onClick={() => setDrawerOpen(false)}
                >
                  Get Started
                  <ArrowRight size={16} />
                </Link>
              </>
            )}
          </div>
        </div>
      </dialog>
    </>
  );
};

export default LandingNav;
