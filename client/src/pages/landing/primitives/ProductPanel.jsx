import { useCallback, useRef } from 'react';
import { MAX_TILT_DEG } from './motionTokens';

/**
 * Shared "Lit Interface" panel primitive used across hero satellites, orbit previews,
 * bento tiles, AI sequence, Career Passport connected cards, Recruitment, and Audience stage.
 * - Top 1px edge-lit rim highlight + darker bottom border + layered elevation shadow.
 * - Optional pointer-follow glow (--px, --py) on dark panels and <=4deg tilt on fine pointers only.
 */
const ProductPanel = ({
  title = '',
  icon: Icon = null,
  tag = 'Product preview',
  tone = 'dark',
  interactiveGlow = true,
  tilt = false,
  className = '',
  style = undefined,
  headerRight = null,
  children,
  ...rest
}) => {
  const panelRef = useRef(null);

  const handlePointerMove = useCallback(
    (e) => {
      const el = panelRef.current;
      if (!el || (!interactiveGlow && !tilt)) return;
      if (typeof window !== 'undefined' && window.matchMedia) {
        if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
        if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      }

      const rect = el.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const rx = (e.clientX - rect.left) / rect.width;
      const ry = (e.clientY - rect.top) / rect.height;

      if (interactiveGlow) {
        el.style.setProperty('--px', `${Math.round(rx * 100)}%`);
        el.style.setProperty('--py', `${Math.round(ry * 100)}%`);
        el.style.setProperty('--glow-active', '1');
      }

      if (tilt) {
        const tiltY = ((rx - 0.5) * 2 * MAX_TILT_DEG).toFixed(2);
        const tiltX = ((0.5 - ry) * 2 * MAX_TILT_DEG).toFixed(2);
        el.style.setProperty('--tilt-x', `${tiltX}deg`);
        el.style.setProperty('--tilt-y', `${tiltY}deg`);
      }
    },
    [interactiveGlow, tilt]
  );

  const handlePointerLeave = useCallback(() => {
    const el = panelRef.current;
    if (!el) return;
    el.style.setProperty('--glow-active', '0');
    el.style.setProperty('--tilt-x', '0deg');
    el.style.setProperty('--tilt-y', '0deg');
  }, []);

  const showHeader = Boolean(title || tag || headerRight);

  return (
    <div
      ref={panelRef}
      className={`lp-panel is-${tone} ${interactiveGlow && tone === 'dark' ? 'has-glow' : ''} ${
        tilt ? 'has-tilt' : ''
      } ${className}`}
      style={style}
      onPointerMove={interactiveGlow || tilt ? handlePointerMove : undefined}
      onPointerLeave={interactiveGlow || tilt ? handlePointerLeave : undefined}
      {...rest}
    >
      {showHeader && (
        <div className="lp-panel-head">
          <div className="lp-panel-title-wrap">
            {Icon && <Icon size={14} className="lp-panel-icon" aria-hidden="true" />}
            {title && <span className="lp-panel-title">{title}</span>}
          </div>
          <div className="lp-panel-head-right">
            {headerRight}
            {tag && <span className="lp-preview-tag">{tag}</span>}
          </div>
        </div>
      )}
      <div className="lp-panel-body">{children}</div>
    </div>
  );
};

export default ProductPanel;
