import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  formatAuditAction,
  formatDetailKey,
  formatFeatureFlagLabel,
  formatRoleLabel,
  formatStatusLabel,
  formatUserAgent,
  isObjectIdLike
} from '../src/utils/formatters.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const clientSrcDir = path.resolve(__dirname, '../src');

describe('UX Audit Phase 1 & Phase 2 Regression Guards', () => {
  it('humanizes role keys, status codes, audit actions, feature flags, and user agents', () => {
    assert.equal(formatRoleLabel('PLATFORM_SUPER_ADMIN'), 'Super Admin');
    assert.equal(formatRoleLabel('INSTITUTION_TEACHER'), 'Teacher');
    assert.equal(formatRoleLabel('INDIVIDUAL_USER'), 'Learner');
    assert.equal(formatRoleLabel('USER'), 'Learner');

    assert.equal(formatStatusLabel('ACTIVE'), 'Active');
    assert.equal(formatStatusLabel('NOT_CONFIGURED'), 'Not Configured');
    assert.equal(formatStatusLabel('pending'), 'Pending');

    assert.equal(formatAuditAction('rbac.platform_role.updated'), 'Rbac platform role updated');
    assert.equal(formatFeatureFlagLabel('googleOAuthEnabled'), 'Google Sign-In');
    assert.equal(formatFeatureFlagLabel('codingArenaEnabled'), 'Coding Arena');
    assert.equal(formatDetailKey('readyState'), 'Connection State');

    assert.equal(
      formatUserAgent(
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36'
      ),
      'Chrome on Windows'
    );
    assert.equal(isObjectIdLike('65f1a2b3c4d5e6f708091011'), true);
    assert.equal(isObjectIdLike('institutions'), false);
  });

  it('separates public, auth, focus, app, and standalone admin route shells without nesting AdminLayout inside AppLayout', () => {
    const appSource = fs.readFileSync(path.join(clientSrcDir, 'App.jsx'), 'utf8');

    assert.equal(appSource.includes('<PublicLayout />'), true);
    assert.equal(appSource.includes('<AuthLayout />'), true);
    assert.equal(appSource.includes('<FocusLayout />'), true);
    assert.equal(appSource.includes('<AppLayout />'), true);
    assert.equal(appSource.includes('<AdminLayout mode="platform" />'), true);
    assert.equal(appSource.includes('<AdminLayout mode="institution" />'), true);

    // Ensure AdminLayout is rendered as a top-level route shell (not nested inside AppLayout)
    const appLayoutIdx = appSource.indexOf('<AppLayout />');
    const platformAdminIdx = appSource.indexOf('<AdminLayout mode="platform" />');
    const instAdminIdx = appSource.indexOf('<AdminLayout mode="institution" />');
    assert.ok(appLayoutIdx > -1 && platformAdminIdx > appLayoutIdx && instAdminIdx > platformAdminIdx);

    // Ensure AppLayout route closes before Platform Admin starts
    const betweenAppAndAdmin = appSource.slice(appLayoutIdx, platformAdminIdx);
    assert.equal(betweenAppAndAdmin.includes('</Route>'), true);

    // Route guards for Phase 1 authoring routes must exist
    assert.equal(appSource.includes('PERMISSIONS.LEARNING_CREATE_COURSE'), true);
    assert.equal(appSource.includes('PERMISSIONS.ASSIGNMENTS_CREATE'), true);
    assert.equal(appSource.includes('PERMISSIONS.CODING_CREATE_PROBLEM'), true);
  });

  it('simplifies Platform Admin navigation to 8 entries in 4 groups and Institution Portal to 3 entries', () => {
    const adminLayoutSource = fs.readFileSync(path.join(clientSrcDir, 'layouts/AdminLayout.jsx'), 'utf8');

    // Extract PLATFORM_NAV_GROUPS array slice and count items
    const groupsMatch = adminLayoutSource.match(
      /const PLATFORM_NAV_GROUPS = \[([\s\S]*?)\n\];/
    );
    assert.ok(groupsMatch, 'PLATFORM_NAV_GROUPS definition should exist');
    const groupLabels = groupsMatch[1].match(/^\s*label:\s*'[^']+',\s*\n\s*items:/gm) || [];
    const navItems = groupsMatch[1].match(/to:\s*'\/admin[^']*'/g) || [];
    assert.equal(groupLabels.length, 4, 'Expected 4 Platform Admin nav groups');
    assert.equal(navItems.length, 8, 'Expected 8 Platform Admin nav items');
    assert.equal(groupsMatch[1].includes("badge: 'Soon'"), false, 'No Coming Soon pills in Platform Admin nav');

    // Extract INSTITUTION_NAV_ITEMS array slice and count entries (Overview, Members, Settings & Audit)
    const instMatch = adminLayoutSource.match(
      /const INSTITUTION_NAV_ITEMS = \[([\s\S]*?)\n\];/
    );
    assert.ok(instMatch, 'INSTITUTION_NAV_ITEMS definition should exist');
    const instItems = instMatch[1].match(/to:\s*'\/institution-admin[^']*'/g) || [];
    assert.equal(instItems.length, 3, 'Expected 3 Institution Portal nav entries');
  });

  it('removes Coming Soon placeholders from primary Sidebar and duplicate shortcuts from TopNavbar profile menu', () => {
    const sidebarSource = fs.readFileSync(path.join(clientSrcDir, 'components/Sidebar.jsx'), 'utf8');
    assert.equal(sidebarSource.includes("badge: 'Soon'"), false);
    assert.equal(sidebarSource.includes("to: '/hackathons'"), false);
    assert.equal(sidebarSource.includes("to: '/community'"), false);

    const topNavSource = fs.readFileSync(path.join(clientSrcDir, 'components/TopNavbar.jsx'), 'utf8');
    assert.equal(topNavSource.includes('Create Problem (Admin)'), false);
    assert.equal(topNavSource.includes('Coding Analytics'), false);
    assert.equal(topNavSource.includes('resolveDisplayRole'), true);
  });

  it('fixes AdminCodingQuotaPage backend DTO bindings and removes admin quota ledger from learner CodingProgressPage', () => {
    const progressSource = fs.readFileSync(
      path.join(clientSrcDir, 'pages/coding/CodingProgressPage.jsx'),
      'utf8'
    );
    assert.equal(progressSource.includes('getQuotaStatus'), false);
    assert.equal(progressSource.includes('execution quota health'), false);

    const modulesSource = fs.readFileSync(
      path.join(clientSrcDir, 'pages/admin/AdminModulesPages.jsx'),
      'utf8'
    );
    assert.equal(modulesSource.includes('quota?.usage?.monthlyRuns'), true);
    assert.equal(modulesSource.includes('quota?.usage?.dailyRuns'), true);
    assert.equal(modulesSource.includes('r.reservedRuns'), true);
    assert.equal(modulesSource.includes('adminSettleReservation'), true);
  });

  it('wires forgot/reset password routes, fixes ExamPlayer, CodingProgress, CoursePlayer defects, and removes legacy unused files', () => {
    const appSource = fs.readFileSync(path.join(clientSrcDir, 'App.jsx'), 'utf8');
    assert.equal(appSource.includes('/forgot-password'), true);
    assert.equal(appSource.includes('/reset-password'), true);

    const examPlayerSource = fs.readFileSync(
      path.join(clientSrcDir, 'pages/learning/ExamPlayerPage.jsx'),
      'utf8'
    );
    assert.equal(examPlayerSource.includes('opt.id || opt._id'), true);
    assert.equal(examPlayerSource.includes('currentQ.marks'), true);
    assert.equal(examPlayerSource.includes('ConfirmDialog'), true);

    const codingProgressSource = fs.readFileSync(
      path.join(clientSrcDir, 'pages/coding/CodingProgressPage.jsx'),
      'utf8'
    );
    assert.equal(codingProgressSource.includes('COMPILE_ERROR'), true);
    assert.equal(codingProgressSource.includes('Array.isArray(languageBreakdown)'), true);

    const coursePlayerSource = fs.readFileSync(
      path.join(clientSrcDir, 'pages/learning/CoursePlayerPage.jsx'),
      'utf8'
    );
    assert.equal(coursePlayerSource.includes('Promise.allSettled'), true);
    assert.equal(/\balert\s*\(/.test(coursePlayerSource), false);

    assert.equal(fs.existsSync(path.join(clientSrcDir, 'components/Navbar.jsx')), false);
    assert.equal(fs.existsSync(path.join(clientSrcDir, 'pages/AdminDashboardPage.jsx')), false);
  });

  it('uses dedicated FocusLayout Coding IDE without technical execution limits in ProblemWorkspacePage', () => {
    const appSrc = fs.readFileSync(path.join(clientSrcDir, 'App.jsx'), 'utf8');
    const workspaceSrc = fs.readFileSync(
      path.join(clientSrcDir, 'pages/coding/ProblemWorkspacePage.jsx'),
      'utf8'
    );

    const focusIdx = appSrc.indexOf('<Route element={<FocusLayout />}>');
    const appLayoutIdx = appSrc.indexOf('<Route element={<AppLayout />}>');
    const codingRouteIdx = appSrc.indexOf('path="/coding/problems/:idOrSlug"');

    assert.ok(focusIdx !== -1 && appLayoutIdx !== -1 && codingRouteIdx !== -1);
    assert.ok(codingRouteIdx > focusIdx && codingRouteIdx < appLayoutIdx);

    assert.match(workspaceSrc, /import '\.\.\/\.\.\/styles\/codingIde\.css'/);
    assert.match(workspaceSrc, /spaceOneLightTheme/);
    assert.match(workspaceSrc, /spaceOneDarkTheme/);
    assert.match(workspaceSrc, /Test Results/);
    assert.match(workspaceSrc, /Custom Input/);
    assert.match(workspaceSrc, /Output/);
    assert.match(workspaceSrc, /Submission Details/);

    assert.doesNotMatch(workspaceSrc, /timeLimitSeconds/);
    assert.doesNotMatch(workspaceSrc, /memoryLimitMb/);
    assert.doesNotMatch(workspaceSrc, /problem\.checker/);
    assert.doesNotMatch(workspaceSrc, /executionTimeMs/);
  });
});
