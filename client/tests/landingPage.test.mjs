import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const clientRoot = path.resolve(__dirname, '..');
const landingDir = path.join(clientRoot, 'src/pages/landing');

describe('SpaceOne Public Landing Page — Phase 1 Gateway & Universe Guards', () => {
  it('routes "/" to LandingPage inside PublicLayout without altering existing app/auth/admin routes', () => {
    const appSrc = fs.readFileSync(path.join(clientRoot, 'src/App.jsx'), 'utf8');
    const shellSrc = fs.readFileSync(path.join(clientRoot, 'src/layouts/ShellLayouts.jsx'), 'utf8');

    assert.equal(appSrc.includes('<PublicLayout />'), true);
    assert.equal(appSrc.includes('<LandingPage />'), true);
    assert.equal(appSrc.includes('path="/login"'), true);
    assert.equal(appSrc.includes('path="/register"'), true);
    assert.equal(appSrc.includes('path="/dashboard"'), true);
    assert.equal(shellSrc.includes("pathname === '/'"), true);
  });

  it('renders CSS-mask "SpaceOne" wordmark inside preserve-3d outer lid with backface-visibility hidden and aria-hidden', () => {
    const laptopSrc = fs.readFileSync(path.join(landingDir, 'components/SpaceOneLaptop.jsx'), 'utf8');
    const cssSrc = fs.readFileSync(path.join(landingDir, 'styles/landing.css'), 'utf8');

    assert.equal(laptopSrc.includes('SpaceOne'), true);
    assert.equal(laptopSrc.includes('lp-lid-outer'), true);
    assert.equal(laptopSrc.includes('aria-hidden="true"'), true);
    assert.equal(cssSrc.includes('transform-style: preserve-3d'), true);
    assert.equal(cssSrc.includes('backface-visibility: hidden'), true);
    assert.equal(cssSrc.includes('mask-image'), true);
    assert.equal(cssSrc.includes('--lid-angle'), true);
    assert.equal(cssSrc.includes('--stage-yaw'), true);
    assert.equal(cssSrc.includes('--stage-pitch'), true);
    assert.equal(cssSrc.includes('lp-laptop-shadow-ambient'), false);
  });

  it('enforces Scene 1 Gateway & Scene 2 Universe inventories, copy, and honest Career Passport disclaimers', () => {
    const navSrc = fs.readFileSync(path.join(landingDir, 'components/LandingNav.jsx'), 'utf8');
    const heroSrc = fs.readFileSync(path.join(landingDir, 'components/HeroSection.jsx'), 'utf8');
    const codeSrc = fs.readFileSync(path.join(landingDir, 'components/CodeTypewriter.jsx'), 'utf8');
    const universeSrc = fs.readFileSync(path.join(landingDir, 'sections/UniverseSection.jsx'), 'utf8');
    const passportSrc = fs.readFileSync(path.join(landingDir, 'sections/PassportSection.jsx'), 'utf8');
    const dataSrc = fs.readFileSync(path.join(landingDir, 'landingData.js'), 'utf8');
    const footerSrc = fs.readFileSync(path.join(landingDir, 'components/LandingFooter.jsx'), 'utf8');
    const uCssSrc = fs.readFileSync(path.join(landingDir, 'styles/landingUniverse.css'), 'utf8');

    // Exact Hero copy & zero floating cards
    assert.equal(heroSrc.includes('One Space.'), true);
    assert.equal(heroSrc.includes('Every Possibility.'), true);
    assert.equal(heroSrc.includes('Explore Platform'), true);
    assert.equal(heroSrc.includes('lp-sat-panel'), false);
    assert.equal(heroSrc.includes('lp-static-scenes-stack'), false);

    // Token-by-token RoadmapCard in minimal editor chrome (no preview pane & no duplicated SpaceOne in editor chrome)
    assert.equal(dataSrc.includes('RoadmapCard'), true);
    assert.equal(codeSrc.includes('lp-ed-preview-pane'), false);
    assert.equal(codeSrc.includes('JSX · UTF-8'), true);
    assert.equal(codeSrc.includes('JSX · SpaceOne'), false);

    // Shared 1280px nav + hero shell, measured center offsets, and explicit two-line Hero copy
    assert.equal(heroSrc.includes('lp-hero-line'), true);
    assert.equal(heroSrc.includes('--lap-center-dx'), true);
    assert.equal(uCssSrc.includes('--lp-shell-max: 1280px'), true);
    assert.equal(uCssSrc.includes('font-size: 8.6px'), false);

    // Nav inventory & skip paths
    assert.equal(navSrc.includes('#universe'), true);
    assert.equal(navSrc.includes('#get-started'), true);
    assert.equal(navSrc.includes('global-theme-toggle'), false);

    // Scene 2 Universe 5 worlds & headline
    assert.equal(universeSrc.includes('One universe. Five worlds.'), true);
    for (const world of ['Learning', 'Coding Arena', 'AI Intelligence', 'Career Passport', 'Recruitment']) {
      assert.equal(dataSrc.includes(world), true, `Missing world: ${world}`);
    }

    // Runways & scaling cap
    assert.equal(uCssSrc.includes('170vh'), true);
    assert.equal(uCssSrc.includes('190vh'), true);
    assert.equal(uCssSrc.includes('100svh'), true);

    // Passport & dead routes still guarded
    assert.equal(passportSrc.includes('not automatically synced'), true);
    for (const deadRoute of ['/about', '/contact', '/privacy', '/terms']) {
      assert.equal(footerSrc.includes(deadRoute), false, `Unexpected dead route in footer: ${deadRoute}`);
    }
  });
});
