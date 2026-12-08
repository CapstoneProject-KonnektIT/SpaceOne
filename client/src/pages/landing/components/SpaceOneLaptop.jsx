import { memo } from 'react';
import { KEYBOARD_ROWS } from '../landingData';

/**
 * Physical "SpaceOne" lid wordmark rendered inside .lp-lid-outer (preserve-3d hierarchy):
 * - CSS mask-image over metallic soft-white/silver gradient with 1px inset deboss
 *   and sheen sweep driven by the lid angle (--sheen-pos).
 */
const SpaceOneLidWordmark = () => (
  <div className="lp-lid-logo" aria-hidden="true">
    <span className="lp-lid-mask lp-lid-mask-deboss" />
    <span className="lp-lid-mask lp-lid-mask-metal" />
    <span className="lp-lid-mask lp-lid-mask-sheen" />
    <span className="lp-sr-only">SpaceOne</span>
  </div>
);

const KeyboardDeck = memo(() => (
  <div className="lp-keyboard-well">
    {KEYBOARD_ROWS.map((row) => (
      <div
        key={row.id}
        className={`lp-kb-row ${row.height === 'sm' ? 'lp-kb-row-sm' : ''}`}
      >
        {row.keys.map((k) =>
          k.arrows ? (
            <div key={k.id} className="lp-kb-arrow-cluster" style={{ flex: k.w || 3 }}>
              <span className="lp-key lp-key-arrow">‹</span>
              <span className="lp-kb-arrow-stack">
                <span className="lp-key lp-key-arrow-half">˄</span>
                <span className="lp-key lp-key-arrow-half">˅</span>
              </span>
              <span className="lp-key lp-key-arrow">›</span>
            </div>
          ) : (
            <span
              key={k.id}
              className={`lp-key ${k.roundDot ? 'lp-key-power' : ''}`}
              style={{ flex: k.w || 1 }}
            >
              {k.label ? (
                <span
                  className={`lp-key-label ${
                    k.align === 'left' ? 'is-left' : k.align === 'right' ? 'is-right' : ''
                  }`}
                >
                  {k.label}
                </span>
              ) : null}
            </span>
          )
        )}
      </div>
    ))}
  </div>
));

KeyboardDeck.displayName = 'KeyboardDeck';

/**
 * Physically accurate 3D CSS aluminium SpaceOne laptop (~16:10 lid).
 * - Fixed canonical inner stage (680x520) scaled uniformly by ONE CSS variable (--lap-scale).
 * - Single shared camera pose applied once to .lp-laptop-rig (no roll, no skew, no independent camera transforms).
 * - Recessed visible rear hinge cylinder + mid-tone brushed silver deck + readable individual keys.
 */
const SpaceOneLaptop = ({
  stageRef = null,
  mode = 'hero',
  levitate = false,
  initialFrame = null,
  debugLines = false,
  children
}) => {
  const isCta = mode === 'cta';
  const effectiveAngle = isCta ? 13.5 : (initialFrame?.lidAngle ?? 104);
  const effectiveYaw = isCta ? 202 : (initialFrame?.stageYaw ?? -8);
  const effectivePitch = isCta ? 20 : (initialFrame?.stagePitch ?? 10.5);
  const effectivePower = isCta ? 0.35 : (initialFrame?.screenPower ?? 1);
  const openFactor = Math.min(1, Math.max(0, effectiveAngle / 104));

  const stageStyle = {
    '--lid-angle': `${effectiveAngle}deg`,
    '--stage-yaw': `${effectiveYaw}deg`,
    '--stage-pitch': `${effectivePitch}deg`,
    '--screen-power': effectivePower,
    '--open-factor': openFactor,
    '--sheen-pos': '38%'
  };

  return (
    <div
      className={`lp-laptop-shell ${levitate ? 'is-levitating' : ''}`}
      data-testid={mode === 'hero' ? 'hero-laptop-assembly' : 'cta-laptop-assembly'}
    >
      <div
        ref={stageRef}
        className={`lp-laptop-stage ${isCta ? 'is-cta' : ''}`}
        style={stageStyle}
        aria-hidden="true"
      >
        <div className="lp-laptop-underglow" />

        <div className="lp-laptop-float">
          <div className="lp-laptop-rig">
            {/* Lower Mid-Tone Brushed Aluminium Deck & Individual Keys */}
            <div className="lp-base-group">
              <div className="lp-base-top">
                <div className="lp-brushed-metal" />
                <div className="lp-deck-screen-spill" />
                <div className="lp-hinge-channel" />
                <div className="lp-hinge-shadow" />
                <div className="lp-speaker-grille is-left" />
                <div className="lp-speaker-grille is-right" />
                <KeyboardDeck />
                <div className="lp-trackpad" />
              </div>
              <div className="lp-base-front">
                <span className="lp-thumb-scoop" />
                {debugLines && <span className="lp-debug-ray is-base-front" />}
              </div>
              <div className="lp-base-back" />
              <div className="lp-base-left" />
              <div className="lp-base-right" />
              <div className="lp-base-bottom" />
              <div className="lp-hinge-cylinder" />
            </div>

            {/* Preserve-3D Lid Assembly Pivoting Inside the Recessed Rear Hinge */}
            <div className="lp-lid-pivot">
              <div className="lp-lid-edge lp-lid-edge-top" />
              <div className="lp-lid-edge lp-lid-edge-bottom" />
              <div className="lp-lid-edge lp-lid-edge-left" />
              <div className="lp-lid-edge lp-lid-edge-right" />

              <div className="lp-lid-outer">
                <div className="lp-brushed-metal" />
                <div className="lp-lid-sheen" />
                <div className="lp-lid-chamfer" />
                <SpaceOneLidWordmark />
              </div>

              <div className="lp-lid-inner">
                {debugLines && (
                  <>
                    <span className="lp-debug-ray is-lid-top" />
                    <span className="lp-debug-ray is-lid-bottom" />
                  </>
                )}
                <div className="lp-bezel">
                  <span className="lp-camera-dot" />
                  <div className="lp-screen">
                    <div className="lp-screen-content">{children}</div>
                    <div className="lp-screen-glare" />
                    <div className="lp-screen-vignette" />
                    <div className="lp-screen-poweroff" />
                  </div>
                  <div className="lp-bezel-chin">SpaceOne</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default SpaceOneLaptop;
