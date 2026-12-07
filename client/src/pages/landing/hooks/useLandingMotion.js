import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { DURATIONS } from '../primitives/motionTokens';

const clamp01 = (v) => Math.min(1, Math.max(0, v));
const lerp = (a, b, t) => a + (b - a) * t;
const easeOutCubic = (t) => 1 - Math.pow(1 - clamp01(t), 3);
const easeInOutCubic = (t) =>
  t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

export function usePrefersReducedMotion() {
  const [reduced, setReduced] = useState(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return undefined;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = (e) => setReduced(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  return reduced;
}

export function useViewportTier() {
  const getTier = () => {
    if (typeof window === 'undefined') return 'desktop';
    const w = window.innerWidth;
    if (w < 700) return 'mobile';
    if (w < 1100) return 'tablet';
    return 'desktop';
  };

  const [tier, setTier] = useState(getTier);

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    let raf = 0;
    const handleResize = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => setTier(getTier()));
    };
    window.addEventListener('resize', handleResize, { passive: true });
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', handleResize);
    };
  }, []);

  return tier;
}

/**
 * Hardware/capability-aware quality tier detection:
 * - STATIC: prefers-reduced-motion
 * - LITE: touch / narrow viewport / low CPU hardwareConcurrency
 * - FULL: desktop + fine pointer + adequate CPU
 */
export function useQualityTier(reducedMotion = false, viewportTier = 'desktop') {
  return useMemo(() => {
    if (reducedMotion) return 'STATIC';
    if (typeof window === 'undefined') return 'FULL';
    if (viewportTier !== 'desktop') return 'LITE';

    const finePointer =
      typeof window.matchMedia === 'function'
        ? window.matchMedia('(hover: hover) and (pointer: fine)').matches
        : true;
    if (!finePointer) return 'LITE';

    const cores =
      typeof navigator !== 'undefined' && Number.isFinite(navigator.hardwareConcurrency)
        ? navigator.hardwareConcurrency
        : 8;
    if (cores <= 4) return 'LITE';

    return 'FULL';
  }, [reducedMotion, viewportTier]);
}

export function useTabVisible() {
  const [tabVisible, setTabVisible] = useState(() =>
    typeof document === 'undefined' ? true : document.visibilityState !== 'hidden'
  );

  useEffect(() => {
    if (typeof document === 'undefined') return undefined;
    const onVis = () => setTabVisible(document.visibilityState !== 'hidden');
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);

  return tabVisible;
}

/**
 * Single shared rAF scroll + resize controller for the entire landing page.
 * Writes normalized 0..1 scene progresses as CSS custom properties on rootRef
 * (--lp-page-progress, --lp-p-<sceneId>) without per-frame React re-renders.
 * Only updates React state on discrete threshold crossings (navScrolled, showRail, activeScene).
 */
export function useSharedScrollController(
  rootRef,
  sceneIds = [],
  { disabled = false, forcedScenes = null } = {}
) {
  const [navScrolled, setNavScrolled] = useState(false);
  const [showRail, setShowRail] = useState(false);
  const [activeScene, setActiveScene] = useState(sceneIds[0] || 'hero');
  const [heroInView, setHeroInView] = useState(true);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof document === 'undefined') return undefined;

    const root = rootRef.current;
    if (root && forcedScenes) {
      Object.entries(forcedScenes).forEach(([id, val]) => {
        if (Number.isFinite(val)) {
          root.style.setProperty(`--lp-p-${id}`, clamp01(val).toFixed(4));
        }
      });
    }

    let rafId = 0;

    const measure = () => {
      rafId = 0;
      const host = rootRef.current;
      const vh = Math.max(1, window.innerHeight);
      const scrollY = window.scrollY;
      const maxScroll = Math.max(1, document.documentElement.scrollHeight - vh);
      const pageProgress = clamp01(scrollY / maxScroll);

      if (host) {
        host.style.setProperty('--lp-page-progress', pageProgress.toFixed(4));
      }

      const nextNavScrolled = scrollY > 80;
      setNavScrolled((prev) => (prev === nextNavScrolled ? prev : nextNavScrolled));

      let nextActive = sceneIds[0] || 'hero';
      let heroExitBottom = vh * 0.9;
      let nextHeroInView = true;

      for (const id of sceneIds) {
        const el = document.getElementById(id);
        if (!el) continue;
        const rect = el.getBoundingClientRect();

        if (id === 'hero') {
          heroExitBottom = rect.bottom;
          nextHeroInView = rect.bottom > 0 && rect.top < vh;
        }

        const forcedVal = forcedScenes?.[id];
        let p = 0;
        if (Number.isFinite(forcedVal)) {
          p = clamp01(forcedVal);
        } else if (!disabled) {
          const runway = el.offsetHeight - vh;
          if (runway > 16) {
            // Pinned runway progress: 0 when top hits 0, 1 when bottom hits vh
            p = clamp01(-rect.top / runway);
          } else if (id === 'hero') {
            // Unpinned mobile hero never fades out or translates at scroll 0
            p = 0;
          } else {
            // Unpinned scene transit progress across viewport
            const totalSpan = Math.max(1, el.offsetHeight + vh);
            p = clamp01((vh - rect.top) / totalSpan);
          }
        } else {
          p = id === 'hero' ? 0 : 1;
        }

        if (host) {
          host.style.setProperty(`--lp-p-${id}`, p.toFixed(4));
        }

        const triggerLine = vh * 0.35;
        if (rect.top <= triggerLine && rect.bottom > triggerLine) {
          nextActive = id;
        } else if (rect.top <= triggerLine) {
          nextActive = id;
        }
      }

      const nextShowRail = heroExitBottom <= vh * 0.42;
      setHeroInView((prev) => (prev === nextHeroInView ? prev : nextHeroInView));
      setShowRail((prev) => (prev === nextShowRail ? prev : nextShowRail));
      setActiveScene((prev) => (prev === nextActive ? prev : nextActive));
    };

    const schedule = () => {
      if (!rafId) rafId = requestAnimationFrame(measure);
    };

    rafId = requestAnimationFrame(measure);
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule, { passive: true });
    window.addEventListener('hashchange', schedule);

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
      window.removeEventListener('hashchange', schedule);
    };
  }, [rootRef, sceneIds, disabled, forcedScenes]);

  return {
    navScrolled,
    showRail,
    activeScene,
    heroInView
  };
}

/**
 * Visibility + tab-focus gate used to start and pause loops & animated sequences
 * whenever an element scrolls off-screen or the browser tab is backgrounded.
 */
export function useVisibilityGate(ref, { threshold = 0.14 } = {}) {
  const [isVisible, setIsVisible] = useState(false);
  const [hasEntered, setHasEntered] = useState(
    () => typeof IntersectionObserver === 'undefined'
  );
  const tabVisible = useTabVisible();

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') return undefined;

    const obs = new IntersectionObserver(
      (entries) => {
        const latest = entries[entries.length - 1];
        if (!latest) return;
        const intersecting = latest.isIntersecting;
        setIsVisible(intersecting);
        if (intersecting) {
          setHasEntered(true);
        }
      },
      { threshold }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [ref, threshold]);

  return {
    isVisible,
    hasEntered,
    tabVisible,
    isActive: isVisible && tabVisible
  };
}

/**
 * Dynamic scrollspy tracker kept for any secondary consumers.
 */
export function useActiveSection(sectionIds) {
  const [activeId, setActiveId] = useState('');

  useEffect(() => {
    if (typeof window === 'undefined' || typeof document === 'undefined') {
      return undefined;
    }

    let raf = 0;
    const computeActive = () => {
      raf = 0;
      const offset = 130;
      let current = '';

      for (const id of sectionIds) {
        const el = document.getElementById(id);
        if (!el) continue;
        const rect = el.getBoundingClientRect();
        if (rect.top <= offset && rect.bottom > offset) {
          current = id;
          break;
        }
        if (rect.top <= offset) {
          current = id;
        }
      }

      setActiveId((prev) => (prev === current ? prev : current));
    };

    const scheduleCheck = () => {
      if (!raf) raf = requestAnimationFrame(computeActive);
    };

    raf = requestAnimationFrame(computeActive);
    window.addEventListener('scroll', scheduleCheck, { passive: true });
    window.addEventListener('resize', scheduleCheck, { passive: true });
    return () => {
      if (raf) cancelAnimationFrame(raf);
      window.removeEventListener('scroll', scheduleCheck);
      window.removeEventListener('resize', scheduleCheck);
    };
  }, [sectionIds]);

  return activeId;
}

/**
 * Exact 5.0s Hero sequence keyframes from normalized progress [0, 1]:
 *  0.00-0.10 (0.0-0.5s): Closed laptop facing lid-side, "SpaceOne" mark legible
 *  0.08-0.48 (0.4-2.4s): Smooth orbit 200deg->8deg yaw & lid opens 0->105.5->104deg settle (no bounce)
 *  0.48-0.58 (2.4-2.9s): Screen powers on + bloom + particle burst + 2 orbit rings draw
 *  0.58-1.00 (2.9-5.0s): Editor appears and token reveal completes (<3s)
 */
export function computeTimelineFrame(progress, { isMobile = false } = {}) {
  const p = clamp01(progress);
  const startYaw = isMobile ? 168 : 196;
  const endYaw = isMobile ? -4 : -8;
  const startPitch = isMobile ? 16 : 18;
  const endPitch = isMobile ? 8 : 8.2;

  let stageYaw = startYaw;
  let stagePitch = startPitch;
  if (p > 0.08 && p < 0.48) {
    const t = easeInOutCubic((p - 0.08) / 0.4);
    stageYaw = lerp(startYaw, endYaw, t);
    stagePitch = lerp(startPitch, endPitch, t);
  } else if (p >= 0.48) {
    stageYaw = endYaw;
    stagePitch = endPitch;
  }

  let lidAngle = 0;
  if (p >= 0.08 && p < 0.39) {
    const t = easeOutCubic((p - 0.08) / 0.31);
    lidAngle = lerp(0, 95, t);
  } else if (p >= 0.39 && p < 0.44) {
    const t = easeOutCubic((p - 0.39) / 0.05);
    lidAngle = lerp(95, 105.5, t);
  } else if (p >= 0.44 && p < 0.48) {
    const t = easeInOutCubic((p - 0.44) / 0.04);
    lidAngle = lerp(105.5, 104, t);
  } else if (p >= 0.48) {
    lidAngle = 104;
  }

  const screenPower = p <= 0.47 ? 0 : p >= 0.56 ? 1 : easeOutCubic((p - 0.47) / 0.09);
  const editorPower = p <= 0.55 ? 0 : p >= 0.62 ? 1 : easeOutCubic((p - 0.55) / 0.07);
  const ringsDrawn = p >= 0.48;
  const typingStarted = p >= 0.58;
  const isComplete = p >= 0.999;

  return {
    progress: p,
    lidAngle,
    stageYaw,
    stagePitch,
    screenPower,
    editorPower,
    ringsDrawn,
    typingStarted,
    isComplete
  };
}

/**
 * DOM-variable-driven 5.0s hero opening sequence (zero per-frame React re-renders).
 * Drives CSS vars directly on stageRef.current and flips discrete phase milestones.
 * Any user scroll, pointer press, or key immediately skips cleanly to finished state.
 */
export function useLaptopTimeline({
  stageRef,
  reducedMotion = false,
  isMobile = false,
  inView = true,
  forcedProgress = null
} = {}) {
  const TOTAL_MS = isMobile ? DURATIONS.heroSequenceMobileMs : DURATIONS.heroSequenceMs;
  const isForced = Number.isFinite(forcedProgress);
  const tabVisible = useTabVisible();

  const initialP = isForced ? clamp01(forcedProgress) : reducedMotion ? 1 : 0;
  const initialFrame = useMemo(
    () => computeTimelineFrame(initialP, { isMobile }),
    [initialP, isMobile]
  );

  const [skipped, setSkipped] = useState(false);
  const [phase, setPhase] = useState(() => ({
    screenOn: initialFrame.screenPower >= 0.15,
    ringsDrawn: initialFrame.ringsDrawn,
    editorVisible: initialFrame.editorPower > 0.05,
    typingStarted: initialFrame.typingStarted,
    instantCode: reducedMotion || (isForced && forcedProgress >= 1),
    isComplete: initialFrame.isComplete
  }));

  const elapsedRef = useRef(initialP * TOTAL_MS);
  const lastTsRef = useRef(null);
  const completedRef = useRef(initialFrame.isComplete);

  const applyFrameToDom = useCallback(
    (frame) => {
      const node = stageRef?.current;
      if (!node) return;
      const openFactor = clamp01(frame.lidAngle / 104);
      const sheenPos = Math.round(
        22 + (frame.lidAngle / 110) * 44 + ((frame.stageYaw % 360) / 360) * 18
      );
      node.style.setProperty('--lid-angle', `${frame.lidAngle.toFixed(2)}deg`);
      node.style.setProperty('--stage-yaw', `${frame.stageYaw.toFixed(2)}deg`);
      node.style.setProperty('--stage-pitch', `${frame.stagePitch.toFixed(2)}deg`);
      node.style.setProperty('--screen-power', frame.screenPower.toFixed(3));
      node.style.setProperty('--open-factor', openFactor.toFixed(3));
      node.style.setProperty('--sheen-pos', `${sheenPos}%`);
    },
    [stageRef]
  );

  const syncMilestones = useCallback((frame, instantCodeFlag = false) => {
    const nextScreenOn = frame.screenPower >= 0.15;
    const nextRings = frame.ringsDrawn;
    const nextEditor = frame.editorPower > 0.05;
    const nextTyping = frame.typingStarted;
    const nextDone = frame.isComplete;

    setPhase((prev) => {
      if (
        prev.screenOn === nextScreenOn &&
        prev.ringsDrawn === nextRings &&
        prev.editorVisible === nextEditor &&
        prev.typingStarted === nextTyping &&
        prev.instantCode === (prev.instantCode || instantCodeFlag) &&
        prev.isComplete === nextDone
      ) {
        return prev;
      }
      return {
        screenOn: nextScreenOn,
        ringsDrawn: nextRings,
        editorVisible: nextEditor,
        typingStarted: nextTyping,
        instantCode: prev.instantCode || instantCodeFlag,
        isComplete: nextDone
      };
    });
  }, []);

  const skipToEnd = useCallback(() => {
    if (isForced || completedRef.current) return;
    completedRef.current = true;
    elapsedRef.current = TOTAL_MS;
    lastTsRef.current = null;
    const endFrame = computeTimelineFrame(1, { isMobile });
    applyFrameToDom(endFrame);
    syncMilestones(endFrame, true);
    setSkipped(true);
  }, [TOTAL_MS, isMobile, isForced, applyFrameToDom, syncMilestones]);

  // Apply initial/forced/reducedMotion state immediately on mount or param change
  useEffect(() => {
    const targetP = isForced ? clamp01(forcedProgress) : reducedMotion ? 1 : elapsedRef.current / TOTAL_MS;
    const frame = computeTimelineFrame(targetP, { isMobile });
    completedRef.current = frame.isComplete;
    applyFrameToDom(frame);
    syncMilestones(frame, (isForced && forcedProgress >= 1) || reducedMotion);
  }, [isForced, forcedProgress, reducedMotion, isMobile, TOTAL_MS, applyFrameToDom, syncMilestones]);

  // Master rAF loop updating CSS custom properties directly on DOM
  useEffect(() => {
    if (isForced || reducedMotion || skipped || completedRef.current || !inView || !tabVisible) {
      lastTsRef.current = null;
      return undefined;
    }

    let rafId = 0;
    const tick = (now) => {
      if (lastTsRef.current === null) {
        lastTsRef.current = now;
      }
      const delta = Math.min(64, Math.max(0, now - lastTsRef.current));
      lastTsRef.current = now;
      elapsedRef.current = Math.min(TOTAL_MS, elapsedRef.current + delta);

      const p = elapsedRef.current / TOTAL_MS;
      const frame = computeTimelineFrame(p, { isMobile });
      applyFrameToDom(frame);
      syncMilestones(frame, false);

      if (p < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        completedRef.current = true;
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
      lastTsRef.current = null;
    };
  }, [isForced, reducedMotion, skipped, inView, tabVisible, TOTAL_MS, isMobile, applyFrameToDom, syncMilestones]);

  // Expose live phase + initial frame defaults
  return {
    initialFrame,
    forcedCodeFraction: isForced ? clamp01((forcedProgress - 0.58) / 0.42) : null,
    tabVisible,
    skipped,
    skipToEnd,
    ...phase
  };
}

/**
 * One-shot IntersectionObserver reveal at ~14% visibility (disabled in reduced-motion mode).
 */
export function useRevealOnce(ref, { reducedMotion = false } = {}) {
  const [observedVisible, setObservedVisible] = useState(
    () => reducedMotion || typeof IntersectionObserver === 'undefined'
  );

  useEffect(() => {
    if (reducedMotion || observedVisible) return undefined;
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') return undefined;

    const obs = new IntersectionObserver(
      (entries) => {
        const latest = entries[entries.length - 1];
        if (latest && latest.isIntersecting) {
          setObservedVisible(true);
          obs.disconnect();
        }
      },
      { threshold: 0.14 }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [ref, reducedMotion, observedVisible]);

  return reducedMotion || observedVisible;
}
