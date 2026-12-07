import { useEffect, useMemo, useRef } from 'react';
import { Link } from 'react-router-dom';
import { ArrowDown, ArrowRight } from 'lucide-react';
import { useAuth } from '../../../context/AuthContext';
import { useLaptopTimeline } from '../hooks/useLandingMotion';
import { smoothScrollToId } from './scrollHelpers';
import SpaceOneLaptop from './SpaceOneLaptop';
import CodeTypewriter from './CodeTypewriter';
import ParticleCanvas from './ParticleCanvas';

/**
 * Scene 1: Gateway (Hero)
 * - Shared .lp-shell-container (max-width 1280px) aligned with LandingNav.
 * - Desktop >=1100px: 2-column grid (46% left-aligned copy, 54% uniformly scaled 3D laptop).
 * - Dynamically measures slot & viewport to guarantee:
 *    * Rendered lid width ~630-720px at 1440px, never cropped at 1920/1440/1366/1280
 *    * Scroll centering translates laptop cleanly from right column to exact viewport center.
 */
const HeroSection = ({
  reducedMotion = false,
  tier = 'desktop',
  qualityTier = 'FULL',
  inView = true,
  forcedProgress = null
}) => {
  const { user } = useAuth();
  const frameRef = useRef(null);
  const stageShellRef = useRef(null);
  const slotRef = useRef(null);
  const laptopStageRef = useRef(null);

  const isMobile = tier === 'mobile';
  const isTablet = tier === 'tablet';
  const isDesktopSticky = tier === 'desktop' && !reducedMotion;
  const isTabletSticky = isTablet && !reducedMotion;

  const debugLines = useMemo(() => {
    if (typeof window === 'undefined') return false;
    return new URLSearchParams(window.location.search).get('lpDebugLines') === '1';
  }, []);

  const timeline = useLaptopTimeline({
    stageRef: laptopStageRef,
    reducedMotion,
    isMobile,
    inView,
    forcedProgress
  });

  // Dynamically compute uniform --lap-scale + measured scroll-to-center (dx, dy)
  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const shell = stageShellRef.current;
    const slot = slotRef.current;
    if (!shell || !slot) return undefined;

    const updateLayoutMetrics = () => {
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const shellWidth = shell.clientWidth || vw;

      const canonicalW = 680;
      const canonicalH = 520;

      let scale = 1;
      if (vw >= 1100) {
        // Rendered lid width ~630-700px at 1440px; height <= 62% vh; >= 24px bottom margin
        const maxWidthTarget = Math.min(700, shellWidth * 0.99);
        const maxHeightTarget = Math.min(vh * 0.61, Math.max(300, vh - 144));
        scale = Math.min(maxWidthTarget / canonicalW, maxHeightTarget / canonicalH, 1.06);
        // Guarantee minimum reasonable desktop size if viewport allows
        scale = Math.max(0.55, scale);
      } else if (vw >= 700) {
        const maxWidthTarget = Math.min(640, vw * 0.84, shellWidth);
        const maxHeightTarget = Math.min(vh * 0.44, Math.max(240, vh - 390));
        scale = Math.min(maxWidthTarget / canonicalW, maxHeightTarget / canonicalH);
        scale = Math.max(0.45, scale);
      } else {
        const maxWidthTarget = Math.min(vw * 0.92, vw - 36);
        scale = Math.min(maxWidthTarget / canonicalW, 0.56);
        scale = Math.max(0.42, scale);
      }

      shell.style.setProperty('--lap-scale', scale.toFixed(4));

      // Compute exact delta from invariant un-translated resting center to viewport center
      const shellRect = shell.getBoundingClientRect();
      const restCenterX =
        vw >= 1100 ? shellRect.right - (canonicalW * scale) / 2 : shellRect.left + shellRect.width / 2;
      const restCenterY = shellRect.top + shellRect.height / 2;

      const dx = vw / 2 - restCenterX;
      const dy = vh / 2 - restCenterY;

      shell.style.setProperty('--lap-center-dx', `${dx.toFixed(1)}px`);
      shell.style.setProperty('--lap-center-dy', `${dy.toFixed(1)}px`);
      slot.style.setProperty('--lap-center-dx', `${dx.toFixed(1)}px`);
      slot.style.setProperty('--lap-center-dy', `${dy.toFixed(1)}px`);
    };

    updateLayoutMetrics();
    const rafId = requestAnimationFrame(updateLayoutMetrics);

    let ro;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(updateLayoutMetrics);
      ro.observe(shell);
    }
    window.addEventListener('resize', updateLayoutMetrics, { passive: true });
    return () => {
      cancelAnimationFrame(rafId);
      ro?.disconnect();
      window.removeEventListener('resize', updateLayoutMetrics);
    };
  }, [tier]);

  // Skip opening sequence cleanly on first user scroll, click, or non-modifier key
  const { skipToEnd, isComplete } = timeline;
  useEffect(() => {
    if (reducedMotion || Number.isFinite(forcedProgress) || isComplete) return undefined;

    const handleScrollSkip = () => {
      if (window.scrollY > 4) skipToEnd();
    };
    const handlePointerSkip = () => skipToEnd();
    const handleKeySkip = (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.key === 'Shift') return;
      skipToEnd();
    };

    window.addEventListener('scroll', handleScrollSkip, { passive: true });
    window.addEventListener('pointerdown', handlePointerSkip, { passive: true });
    window.addEventListener('keydown', handleKeySkip, { passive: true });

    return () => {
      window.removeEventListener('scroll', handleScrollSkip);
      window.removeEventListener('pointerdown', handlePointerSkip);
      window.removeEventListener('keydown', handleKeySkip);
    };
  }, [reducedMotion, forcedProgress, isComplete, skipToEnd]);

  const levitating =
    qualityTier !== 'STATIC' &&
    inView &&
    timeline.tabVisible &&
    !Number.isFinite(forcedProgress);

  const showBurst =
    qualityTier === 'FULL' &&
    timeline.screenOn &&
    !timeline.skipped &&
    !Number.isFinite(forcedProgress);

  return (
    <section
      id="hero"
      tabIndex={-1}
      className={`lp-hero-runway ${isDesktopSticky ? 'is-desktop-sticky' : ''} ${
        isTabletSticky ? 'is-tablet-sticky' : ''
      } ${reducedMotion ? 'is-reduced' : ''}`}
      aria-labelledby="lp-hero-title"
    >
      <div className="lp-hero-sticky-stage">
        <div ref={frameRef} className="lp-hero-frame lp-shell-container">
          <div className="lp-hero-grid">
            {/* Left Column (46%): Two Non-Wrapping H1 Lines + Support Copy + CTAs */}
            <div className="lp-hero-copy">
              <h1 id="lp-hero-title" className="lp-hero-title">
                <span className="lp-hero-line">One Space.</span>
                <span className="lp-hero-line lp-hero-gradient-word">Every Possibility.</span>
              </h1>

              <p className="lp-hero-sub">
                Learn. Build. Innovate. Grow. Everything you need to move forward, connected in one place.
              </p>

              <div className="lp-hero-ctas">
                <Link
                  to={user ? '/dashboard' : '/register'}
                  className="lp-btn lp-btn-primary lp-hero-cta-btn"
                >
                  {user ? 'Open Dashboard' : 'Get Started'}
                  <ArrowRight size={16} className="lp-arrow" />
                </Link>

                <a
                  href="#universe"
                  className="lp-btn lp-btn-hero-secondary lp-hero-cta-btn"
                  onClick={(e) => {
                    e.preventDefault();
                    skipToEnd();
                    smoothScrollToId('universe', reducedMotion);
                  }}
                >
                  Explore Platform
                  <ArrowDown size={15} />
                </a>
              </div>
            </div>

            {/* Right Column (54%): Camera-Aligned Orbit Rings + SpaceOne 3D Laptop */}
            <div ref={stageShellRef} className="lp-hero-stage-shell">
              <div
                className={`lp-hero-ambient-bloom ${timeline.screenOn ? 'is-lit' : ''}`}
                aria-hidden="true"
              />

              <ParticleCanvas
                mode="burst"
                active={showBurst}
                qualityTier={qualityTier}
                tabVisible={timeline.tabVisible}
                className="lp-hero-burst-canvas"
              />

              <div ref={slotRef} className="lp-hero-laptop-slot">
                {/* Two thin 3D-tilted rings concentric with laptop center */}
                <div
                  className={`lp-hero-rings-3d ${timeline.ringsDrawn ? 'is-drawn' : ''}`}
                  aria-hidden="true"
                >
                  <span className="lp-orbit-ring-3d is-inner" />
                  <span className="lp-orbit-ring-3d is-outer" />
                </div>

                <SpaceOneLaptop
                  stageRef={laptopStageRef}
                  mode="hero"
                  levitate={levitating}
                  initialFrame={timeline.initialFrame}
                  debugLines={debugLines}
                >
                  <div className="lp-screen-layer lp-hero-code-screen">
                    <CodeTypewriter
                      visible={timeline.editorVisible}
                      typingActive={timeline.typingStarted}
                      instant={timeline.instantCode}
                    />
                  </div>
                  <div className="lp-screen-navy-portal" aria-hidden="true" />
                </SpaceOneLaptop>
              </div>
            </div>
          </div>
        </div>

        {/* Seamless luminous-navy dissolve crossfade as laptop scales through viewport (<=1.75x) */}
        <div className="lp-runway-dissolve-veil lp-hero-navy-veil" aria-hidden="true" />
      </div>
    </section>
  );
};

export default HeroSection;
