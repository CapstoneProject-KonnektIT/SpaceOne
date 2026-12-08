import { useEffect, useRef } from 'react';
import { PARTICLE_CAPS } from '../primitives/motionTokens';

/**
 * Single lightweight 2D particle canvas capped for hero burst (<=20),
 * Arena tunnel (<=40), and Passport convergence (<=30).
 * Completely disabled in LITE / STATIC quality tiers and paused when hidden.
 */
const ParticleCanvas = ({
  mode = 'burst',
  active = false,
  qualityTier = 'FULL',
  tabVisible = true,
  className = ''
}) => {
  const canvasRef = useRef(null);

  useEffect(() => {
    if (qualityTier !== 'FULL' || !active || !tabVisible) return undefined;
    const canvas = canvasRef.current;
    if (!canvas) return undefined;

    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;

    const count =
      mode === 'tunnel'
        ? PARTICLE_CAPS.arenaTunnel
        : mode === 'converge'
          ? PARTICLE_CAPS.passportConverge
          : PARTICLE_CAPS.heroBurst;

    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const width = canvas.clientWidth || 560;
    const height = canvas.clientHeight || 340;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const cx = width / 2;
    const cy = height / 2;
    const particles = Array.from({ length: count }, (_, idx) => {
      const angle = (idx / count) * Math.PI * 2 + (idx % 3) * 0.19;
      const speed = 1.1 + (idx % 5) * 0.42;
      return {
        angle,
        speed,
        radius: 1.2 + (idx % 3) * 0.55,
        hue: idx % 2 === 0 ? 'rgba(199, 210, 254,' : 'rgba(99, 102, 241,'
      };
    });

    const durationMs = 1000;
    let startTs = null;
    let rafId = 0;

    const draw = (now) => {
      if (startTs === null) startTs = now;
      const elapsed = now - startTs;
      const t = Math.min(1, elapsed / durationMs);

      ctx.clearRect(0, 0, width, height);

      const alpha = t < 0.25 ? t / 0.25 : Math.max(0, 1 - (t - 0.25) / 0.75);
      for (const pt of particles) {
        const dist = (mode === 'converge' ? 1 - t : t) * 145 * pt.speed;
        const x = cx + Math.cos(pt.angle) * dist;
        const y = cy + Math.sin(pt.angle) * (dist * 0.66);
        ctx.beginPath();
        ctx.arc(x, y, pt.radius, 0, Math.PI * 2);
        ctx.fillStyle = `${pt.hue} ${(alpha * 0.78).toFixed(3)})`;
        ctx.fill();
      }

      if (t < 1) {
        rafId = requestAnimationFrame(draw);
      } else {
        ctx.clearRect(0, 0, width, height);
      }
    };

    rafId = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(rafId);
      ctx.clearRect(0, 0, width, height);
    };
  }, [mode, active, qualityTier, tabVisible]);

  if (qualityTier !== 'FULL') return null;

  return <canvas ref={canvasRef} className={`lp-particle-canvas ${className}`} aria-hidden="true" />;
};

export default ParticleCanvas;
