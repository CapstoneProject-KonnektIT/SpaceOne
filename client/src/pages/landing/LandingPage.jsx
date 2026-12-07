import { lazy, Suspense, useMemo, useRef } from 'react';
import LandingNav from './components/LandingNav';
import SpaceBackdrop from './components/SpaceBackdrop';
import ModuleRail from './components/ModuleRail';
import HeroSection from './components/HeroSection';
import UniverseSection from './sections/UniverseSection';
import LandingFooter from './components/LandingFooter';
import {
  usePrefersReducedMotion,
  useQualityTier,
  useSharedScrollController,
  useViewportTier
} from './hooks/useLandingMotion';
import './styles/landing.css';
import './styles/landingLitUpgrade.css';
import './styles/landingUniverse.css';

const LearningSection = lazy(() => import('./sections/LearningSection'));
const ArenaSection = lazy(() => import('./sections/ArenaSection'));
const IntelligenceSection = lazy(() => import('./sections/IntelligenceSection'));
const PassportSection = lazy(() => import('./sections/PassportSection'));
const RecruitmentSection = lazy(() => import('./sections/RecruitmentSection'));
const EcosystemSection = lazy(() => import('./sections/EcosystemSection'));
const FinalCtaSection = lazy(() => import('./sections/FinalCtaSection'));

const SCENE_IDS = [
  'hero',
  'universe',
  'learning',
  'arena',
  'intelligence',
  'passport',
  'recruitment',
  'ecosystem',
  'get-started'
];

const SectionPlaceholder = ({ height = 560 }) => (
  <div
    className="lp-lazy-placeholder is-dark"
    style={{ minHeight: `${height}px` }}
    aria-hidden="true"
  />
);

const LandingPage = () => {
  const rootRef = useRef(null);
  const reducedMotion = usePrefersReducedMotion();
  const tier = useViewportTier();
  const qualityTier = useQualityTier(reducedMotion, tier);

  // Optional deterministic QA query params (?lpProgress=0..1 for hero timeline, ?lpHeroScroll=0..1, ?lpUniverse=0..1)
  const { forcedProgress, forcedScenes } = useMemo(() => {
    if (typeof window === 'undefined') return { forcedProgress: null, forcedScenes: null };
    const params = new URLSearchParams(window.location.search);
    const parseNum = (key) => {
      const raw = params.get(key);
      if (raw === null || raw === '') return null;
      const num = Number(raw);
      return Number.isFinite(num) ? Math.min(1, Math.max(0, num)) : null;
    };
    const pTimeline = parseNum('lpProgress');
    const pHeroScroll = parseNum('lpHeroScroll');
    const pUniv = parseNum('lpUniverse');
    const map = {};
    if (pHeroScroll !== null) map.hero = pHeroScroll;
    if (pUniv !== null) map.universe = pUniv;
    return {
      forcedProgress: pTimeline,
      forcedScenes: Object.keys(map).length > 0 ? map : null
    };
  }, []);

  const scrollState = useSharedScrollController(rootRef, SCENE_IDS, {
    disabled: qualityTier === 'STATIC',
    forcedScenes
  });

  return (
    <div
      ref={rootRef}
      className={`so-lp-root is-quality-${qualityTier.toLowerCase()} is-tier-${tier}`}
    >
      <SpaceBackdrop qualityTier={qualityTier} />
      <LandingNav scrolled={scrollState.navScrolled} reducedMotion={reducedMotion} />
      <ModuleRail
        visible={scrollState.showRail && tier !== 'mobile'}
        activeScene={scrollState.activeScene}
        reducedMotion={reducedMotion}
      />

      <main id="main-content" className="lp-main">
        <HeroSection
          reducedMotion={reducedMotion}
          tier={tier}
          qualityTier={qualityTier}
          inView={scrollState.heroInView}
          forcedProgress={forcedProgress}
        />

        <UniverseSection
          reducedMotion={reducedMotion}
          tier={tier}
          qualityTier={qualityTier}
        />

        <Suspense fallback={<SectionPlaceholder height={600} />}>
          <LearningSection reducedMotion={reducedMotion} />
        </Suspense>

        <Suspense fallback={<SectionPlaceholder height={620} />}>
          <ArenaSection reducedMotion={reducedMotion} />
        </Suspense>

        <Suspense fallback={<SectionPlaceholder height={600} />}>
          <IntelligenceSection reducedMotion={reducedMotion} />
        </Suspense>

        <Suspense fallback={<SectionPlaceholder height={560} />}>
          <PassportSection reducedMotion={reducedMotion} />
        </Suspense>

        <Suspense fallback={<SectionPlaceholder height={580} />}>
          <RecruitmentSection reducedMotion={reducedMotion} />
        </Suspense>

        <Suspense fallback={<SectionPlaceholder height={580} />}>
          <EcosystemSection reducedMotion={reducedMotion} />
        </Suspense>

        <Suspense fallback={<SectionPlaceholder height={500} />}>
          <FinalCtaSection reducedMotion={reducedMotion} />
        </Suspense>
      </main>

      <LandingFooter />
    </div>
  );
};

export default LandingPage;
