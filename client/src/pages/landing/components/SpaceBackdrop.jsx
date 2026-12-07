import { memo } from 'react';

// Deterministic Mulberry32 PRNG stratified across 10 x 8 viewport cells (80 stars total)
// Guarantees even full-viewport distribution with zero right/diagonal clustering.
function createMulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const STAR_LAYERS = (() => {
  const rand = createMulberry32(20261207);
  const far = [];
  const mid = [];
  const near = [];

  const cols = 10;
  const rows = 8;
  let accentCount = 0;

  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < cols; col += 1) {
      const idx = row * cols + col;
      // Keep the top-left nav brand zone (<24% x <12%) free of overlapping stars
      const x = Number(((col + 0.15 + rand() * 0.7) * (100 / cols)).toFixed(2));
      const y =
        row === 0 && col < 3
          ? Number((14 + rand() * 10).toFixed(2))
          : Number(((row + 0.15 + rand() * 0.7) * (100 / rows)).toFixed(2));

      const layerPick = idx % 10;
      if (layerPick < 5) {
        far.push({
          id: idx,
          x,
          y,
          size: rand() < 0.65 ? 1 : 1.5,
          opacity: Number((0.25 + rand() * 0.18).toFixed(2))
        });
      } else if (layerPick < 8) {
        mid.push({
          id: idx,
          x,
          y,
          size: rand() < 0.5 ? 1.5 : 2,
          opacity: Number((0.42 + rand() * 0.2).toFixed(2))
        });
      } else {
        const allowLarge = accentCount < 4 && rand() > 0.72;
        if (allowLarge) accentCount += 1;
        near.push({
          id: idx,
          x,
          y,
          size: allowLarge ? 2.5 : 2,
          opacity: Number((0.6 + rand() * 0.2).toFixed(2))
        });
      }
    }
  }

  return { far, mid, near };
})();

/**
 * Deep space canvas backdrop shared across all SpaceOne scenes:
 * - Navy vertical gradient (#040611 -> #0A1230 -> #040611)
 * - Balanced two-corner static nebula glow (anchors empty left half cleanly)
 * - 80 crisp 1px-2.5px CSS stars evenly stratified across 3 depth layers
 * - Only nearest layer drifts (<= 3%) with scroll; static in STATIC tier
 */
const SpaceBackdrop = memo(({ qualityTier = 'FULL' }) => {
  const driftAllowed = qualityTier !== 'STATIC';

  return (
    <div className="lp-space-backdrop" aria-hidden="true">
      <div className="lp-nebula-layer" />

      <div className="lp-stars-layer is-far">
        {STAR_LAYERS.far.map((s) => (
          <span
            key={s.id}
            className="lp-star-dot"
            style={{ left: `${s.x}%`, top: `${s.y}%`, width: `${s.size}px`, height: `${s.size}px`, opacity: s.opacity }}
          />
        ))}
      </div>

      <div className="lp-stars-layer is-mid">
        {STAR_LAYERS.mid.map((s) => (
          <span
            key={s.id}
            className="lp-star-dot"
            style={{ left: `${s.x}%`, top: `${s.y}%`, width: `${s.size}px`, height: `${s.size}px`, opacity: s.opacity }}
          />
        ))}
      </div>

      <div className={`lp-stars-layer is-near ${driftAllowed ? 'is-drifting' : ''}`}>
        {STAR_LAYERS.near.map((s) => (
          <span
            key={s.id}
            className="lp-star-dot"
            style={{ left: `${s.x}%`, top: `${s.y}%`, width: `${s.size}px`, height: `${s.size}px`, opacity: s.opacity }}
          />
        ))}
      </div>
    </div>
  );
});

SpaceBackdrop.displayName = 'SpaceBackdrop';

export default SpaceBackdrop;
