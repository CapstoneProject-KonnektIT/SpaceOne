import { lazy, Suspense, useRef } from 'react';
import LandingNav from './components/LandingNav';
import HeroSection from './components/HeroSection';
import LandingFooter from './components/LandingFooter';
import {
  usePrefersReducedMotion,
  useQualityTier,
  useSharedScrollController,
  useViewportTier
} from './hooks/useLandingMotion';
import './styles/landing.css';

const ArenaSection = lazy(() => import('./sections/ArenaSection'));
const LearningSection = lazy(() => import('./sections/LearningSection'));
const PassportSection = lazy(() => import('./sections/PassportSection'));
const FinalCtaSection = lazy(() => import('./sections/FinalCtaSection'));

const SCENE_IDS = ['hero', 'arena', 'learning', 'passport', 'get-started'];

const SectionPlaceholder = ({ height = 480 }) => (
  <div
    className="lp-lazy-placeholder"
    style={{ minHeight: `${height}px` }}
    aria-hidden="true"
  />
);

const LandingPage = () => {
  const rootRef = useRef(null);
  const reducedMotion = usePrefersReducedMotion();
  const tier = useViewportTier();
  const qualityTier = useQualityTier(reducedMotion, tier);

  const scrollState = useSharedScrollController(rootRef, SCENE_IDS, {
    disabled: qualityTier === 'STATIC'
  });

  return (
    <div
      ref={rootRef}
      className={`so-lp-root is-tier-${tier} ${reducedMotion ? 'is-reduced' : ''}`}
    >
      <LandingNav scrolled={scrollState.navScrolled} reducedMotion={reducedMotion} />

      <main id="main-content" className="lp-main">
        <HeroSection reducedMotion={reducedMotion} />

        <Suspense fallback={<SectionPlaceholder height={520} />}>
          <ArenaSection reducedMotion={reducedMotion} />
        </Suspense>

        <Suspense fallback={<SectionPlaceholder height={520} />}>
          <LearningSection reducedMotion={reducedMotion} />
        </Suspense>

        <Suspense fallback={<SectionPlaceholder height={480} />}>
          <PassportSection />
        </Suspense>

        <Suspense fallback={<SectionPlaceholder height={360} />}>
          <FinalCtaSection />
        </Suspense>
      </main>

      <LandingFooter />
    </div>
  );
};

export default LandingPage;
