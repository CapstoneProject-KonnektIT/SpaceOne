import { useRef, useState } from 'react';
import { UNIVERSE_WORLDS } from '../landingData';
import { smoothScrollToId } from '../components/scrollHelpers';
import { useRevealOnce } from '../hooks/useLandingMotion';

/**
 * Computes unit-percentage offset toward center (50, 50) so every planet's
 * terminator gradient strictly lights the center-facing hemisphere.
 */
function getLitGradientCoords(x, y) {
  const dx = 50 - x;
  const dy = 50 - y;
  const dist = Math.hypot(dx, dy) || 1;
  return {
    litX: `${(50 + (dx / dist) * 32).toFixed(1)}%`,
    litY: `${(50 + (dy / dist) * 32).toFixed(1)}%`
  };
}

/**
 * Scene 2: The Universe Awakens
 * Strict element inventory:
 *  - Shared starfield & nebula (behind scene)
 *  - Center core glow (single light source)
 *  - Five planets with orbit paths on a shallow directional spiral
 *  - Headline: "One universe. Five worlds."
 *  - Planet names appear ONLY on hover/focus (desktop), tap-for-name (tablet),
 *    and visible vertical chain (mobile <700px).
 * Scroll runway: 90vh extra (190vh total desktop, ~154vh tablet, unpinned mobile).
 */
const UniverseSection = ({
  reducedMotion = false,
  tier = 'desktop'
}) => {
  const sectionRef = useRef(null);
  const visible = useRevealOnce(sectionRef, { reducedMotion });
  const [focusedWorld, setFocusedWorld] = useState(null);

  const isDesktopSticky = tier === 'desktop' && !reducedMotion;
  const isTabletSticky = tier === 'tablet' && !reducedMotion;
  const isMobile = tier === 'mobile';

  const handleWorldActivate = (worldId) => {
    setFocusedWorld(worldId);
    smoothScrollToId(worldId, reducedMotion);
  };

  return (
    <section
      id="universe"
      ref={sectionRef}
      tabIndex={-1}
      className={`lp-universe-runway ${isDesktopSticky ? 'is-desktop-sticky' : ''} ${
        isTabletSticky ? 'is-tablet-sticky' : ''
      } ${reducedMotion ? 'is-reduced' : ''} ${visible ? 'is-visible' : ''}`}
      aria-labelledby="lp-universe-heading"
    >
      <div className="lp-universe-stage">
        <div className="lp-universe-inner">
          <h2 id="lp-universe-heading" className="lp-universe-heading">
            One universe. Five worlds.
          </h2>

          {!isMobile ? (
            <div className="lp-universe-field" role="region" aria-label="SpaceOne module worlds">
              <div className="lp-universe-camera">
                {/* Single central light source illuminating all five worlds */}
                <div className="lp-universe-core-glow" aria-hidden="true" />

                {/* Concentric spiral orbit paths matched 1:1 with percentage planet coordinates */}
                <svg className="lp-universe-orbits" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
                  {UNIVERSE_WORLDS.map((w, idx) => {
                    const active = focusedWorld === w.id;
                    return (
                      <ellipse
                        key={w.id}
                        cx="50"
                        cy="50"
                        rx={w.orbitRx}
                        ry={w.orbitRy}
                        style={{ '--orbit-idx': idx }}
                        className={`lp-universe-orbit-path ${active ? 'is-active' : ''}`}
                        vectorEffect="non-scaling-stroke"
                      />
                    );
                  })}
                </svg>

                {/* Five interactive planets lit strictly from center core */}
                {UNIVERSE_WORLDS.map((w, idx) => {
                  const { litX, litY } = getLitGradientCoords(w.x, w.y);
                  const active = focusedWorld === w.id;
                  const sizePx = tier === 'tablet' ? Math.round(w.size * 0.78) : w.size;

                  return (
                    <button
                      key={w.id}
                      type="button"
                      className={`lp-planet-btn is-shape-${w.shape} ${active ? 'is-active' : ''}`}
                      style={{
                        left: `${w.x}%`,
                        top: `${w.y}%`,
                        '--planet-size': `${sizePx}px`,
                        '--planet-color': w.color,
                        '--planet-rim': w.rimColor || w.color,
                        '--lit-x': litX,
                        '--lit-y': litY,
                        '--emerge-dx': `${(50 - w.x).toFixed(1)}%`,
                        '--emerge-dy': `${(50 - w.y).toFixed(1)}%`,
                        '--planet-idx': idx
                      }}
                      aria-label={`${w.name} — explore chapter`}
                      onMouseEnter={() => setFocusedWorld(w.id)}
                      onMouseLeave={() => setFocusedWorld((prev) => (prev === w.id ? null : prev))}
                      onFocus={() => setFocusedWorld(w.id)}
                      onBlur={() => setFocusedWorld((prev) => (prev === w.id ? null : prev))}
                      onClick={() => handleWorldActivate(w.id)}
                    >
                      <span className="lp-planet-orb" aria-hidden="true">
                        {w.shape === 'network' && (
                          <svg className="lp-planet-veins" viewBox="0 0 40 40">
                            <path
                              d="M10 14 L20 20 L30 13 M20 20 L15 30 M20 20 L28 28"
                              fill="none"
                              stroke="rgba(242,245,255,0.58)"
                              strokeWidth="1.2"
                              strokeLinecap="round"
                            />
                            <circle cx="10" cy="14" r="1.6" fill="#F2F5FF" />
                            <circle cx="20" cy="20" r="2" fill="#F2F5FF" />
                            <circle cx="30" cy="13" r="1.5" fill="#F2F5FF" />
                            <circle cx="15" cy="30" r="1.4" fill="#F2F5FF" />
                            <circle cx="28" cy="28" r="1.5" fill="#F2F5FF" />
                          </svg>
                        )}
                        {w.shape === 'tilted-ring' && <span className="lp-planet-ring-thin" />}
                        {w.shape === 'wide-ring' && <span className="lp-planet-ring-wide" />}
                        {w.shape === 'moons-gold-rim' && (
                          <>
                            <span className="lp-planet-moon is-m1" />
                            <span className="lp-planet-moon is-m2" />
                          </>
                        )}
                      </span>
                      <span className="lp-planet-name">{w.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            /* Mobile <700px: Vertical chain linking cleanly to chapters (no hover-only labels) */
            <ol className="lp-universe-mobile-chain">
              {UNIVERSE_WORLDS.map((w) => (
                <li key={w.id} className="lp-universe-mobile-step">
                  <button
                    type="button"
                    className="lp-universe-mobile-btn"
                    onClick={() => handleWorldActivate(w.id)}
                  >
                    <span
                      className={`lp-planet-orb is-mobile-orb is-shape-${w.shape}`}
                      style={{
                        '--planet-size': '34px',
                        '--planet-color': w.color,
                        '--planet-rim': w.rimColor || w.color,
                        '--lit-x': '32%',
                        '--lit-y': '32%'
                      }}
                      aria-hidden="true"
                    >
                      {w.shape === 'tilted-ring' && <span className="lp-planet-ring-thin" />}
                      {w.shape === 'wide-ring' && <span className="lp-planet-ring-wide" />}
                      {w.shape === 'moons-gold-rim' && <span className="lp-planet-moon is-m1" />}
                    </span>
                    <span className="lp-universe-mobile-label">{w.name}</span>
                  </button>
                </li>
              ))}
            </ol>
          )}
        </div>
      </div>
    </section>
  );
};

export default UniverseSection;
