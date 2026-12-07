/**
 * Shared accessible smooth-scroll helper honoring reduced motion and sticky navbar clearance.
 */
export function smoothScrollToId(id, reducedMotion = false) {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  const target = document.getElementById(id);
  if (!target) return;

  const isPinnedHeroOrUniverse = id === 'universe';
  const offset = isPinnedHeroOrUniverse ? 0 : 72;
  const top = Math.max(0, target.getBoundingClientRect().top + window.scrollY - offset);

  window.scrollTo({
    top,
    behavior: reducedMotion ? 'auto' : 'smooth'
  });

  if (typeof target.focus === 'function') {
    target.focus({ preventScroll: true });
  }
}
