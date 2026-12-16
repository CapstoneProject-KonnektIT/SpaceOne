import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const clientRoot = path.resolve(__dirname, '..');
const landingDir = path.join(clientRoot, 'src/pages/landing');

describe('SpaceOne Public Landing Page — Scroll Hero, Routes & Unslop Guards', () => {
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

  it('renders sticky scroll-based HeroSection with IntersectionObserver, CSS animation-timeline, and clean styles', () => {
    const pageSrc = fs.readFileSync(path.join(landingDir, 'LandingPage.jsx'), 'utf8');
    const heroSrc = fs.readFileSync(path.join(landingDir, 'components/HeroSection.jsx'), 'utf8');
    const codeSrc = fs.readFileSync(path.join(landingDir, 'components/CodeTypewriter.jsx'), 'utf8');
    const cssSrc = fs.readFileSync(path.join(landingDir, 'styles/landing.css'), 'utf8');
    const dataSrc = fs.readFileSync(path.join(landingDir, 'landingData.js'), 'utf8');

    assert.equal(pageSrc.includes('SpaceBackdrop'), false);
    assert.equal(pageSrc.includes('ModuleRail'), false);
    assert.equal(heroSrc.includes('lp-scroll-hero'), true);
    assert.equal(heroSrc.includes('IntersectionObserver'), true);
    assert.equal(heroSrc.includes('Coursework, code, and verified careers in one workspace'), true);
    assert.equal(heroSrc.includes('One Space.'), false);
    assert.equal(heroSrc.includes('lp-workbench-frame'), true);
    assert.equal(heroSrc.includes('Explore platform'), true);
    assert.equal(dataSrc.includes('RoadmapCard'), true);
    assert.equal(codeSrc.includes('JSX · UTF-8'), true);

    assert.equal(cssSrc.includes('animation-timeline'), true);
    assert.equal(cssSrc.includes('background-clip: text'), false);
    assert.equal(cssSrc.includes('linear-gradient'), false);
    assert.equal(cssSrc.includes('lp-nebula-layer'), false);
    assert.equal(cssSrc.includes('lpLaptopLevitate'), false);
    assert.equal(cssSrc.includes('transition: all'), false);
  });

  it('keeps condensed slop-free landing bands, honest Career Passport copy, and valid footer links', () => {
    const navSrc = fs.readFileSync(path.join(landingDir, 'components/LandingNav.jsx'), 'utf8');
    const heroSrc = fs.readFileSync(path.join(landingDir, 'components/HeroSection.jsx'), 'utf8');
    const arenaSrc = fs.readFileSync(path.join(landingDir, 'sections/ArenaSection.jsx'), 'utf8');
    const learnSrc = fs.readFileSync(path.join(landingDir, 'sections/LearningSection.jsx'), 'utf8');
    const passportSrc = fs.readFileSync(path.join(landingDir, 'sections/PassportSection.jsx'), 'utf8');
    const ctaSrc = fs.readFileSync(path.join(landingDir, 'sections/FinalCtaSection.jsx'), 'utf8');
    const dataSrc = fs.readFileSync(path.join(landingDir, 'landingData.js'), 'utf8');
    const footerSrc = fs.readFileSync(path.join(landingDir, 'components/LandingFooter.jsx'), 'utf8');

    for (const anchor of ['#hero', '#arena', '#learning', '#passport']) {
      assert.equal(navSrc.includes(anchor), true, `Missing nav anchor: ${anchor}`);
    }
    assert.equal(navSrc.includes('global-theme-toggle'), false);

    for (const chap of ['Coding Arena', 'Courses & exams', 'Career Passport', 'Consent hiring']) {
      assert.equal(dataSrc.includes(chap), true, `Missing hero chapter: ${chap}`);
    }

    for (const src of [heroSrc, arenaSrc, learnSrc, passportSrc, ctaSrc]) {
      assert.equal(src.includes('lp-eyebrow'), false, 'Found unwanted lp-eyebrow');
      assert.equal(src.includes('Sparkles'), false, 'Found unwanted Sparkles icon');
      assert.equal(src.includes('<ArrowRight'), false, 'Found unwanted ArrowRight icon');
    }

    assert.equal(passportSrc.includes('not automatically synced'), true);
    for (const deadRoute of ['/about', '/contact', '/privacy', '/terms']) {
      assert.equal(footerSrc.includes(deadRoute), false, `Unexpected dead route in footer: ${deadRoute}`);
    }
  });
});
