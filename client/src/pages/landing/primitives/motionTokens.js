// Shared motion vocabulary for the SpaceOne public landing experience.
// Transform & opacity only, uniform easing, strict quality-tier & reduced-motion discipline.

export const EASE_PRIMARY = 'cubic-bezier(0.22, 0.8, 0.2, 1)';

export const DURATIONS = {
  hover: 170,
  transition: 400,
  reveal: 600,
  heroSequenceMs: 5000,
  heroSequenceMobileMs: 4600,
  typingMaxMs: 2200
};

export const STAGGER = {
  planet: 80,
  heroPanel: 180,
  aiStage: 700,
  testTick: 280
};

export const PARTICLE_CAPS = {
  heroBurst: 20,
  arenaTunnel: 40,
  passportConverge: 30
};

export const HERO_SCALING = {
  maxScale: 1.75
};

export const MAX_TILT_DEG = 4;
export const MAX_MAGNETIC_PX = 6;
