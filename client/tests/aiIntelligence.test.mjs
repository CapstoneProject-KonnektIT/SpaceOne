import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { aiAPI } from '../src/services/api.js';
import { PERMISSIONS } from '../src/constants/rbac.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const clientSrcDir = path.resolve(__dirname, '../src');

const walkFiles = (dir) => {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...walkFiles(fullPath));
    } else if (/\.(js|jsx|mjs|css)$/.test(entry.name)) {
      files.push(fullPath);
    }
  }
  return files;
};

describe('SpaceOne Frontend AI Intelligence Hub & Security Guards', () => {
  it('exposes complete aiAPI methods and AI RBAC permission constants', () => {
    for (const fnName of [
      'getStatus',
      'getCareerInsights',
      'getCareerReadiness',
      'getSavedCourseRecommendations',
      'generateCourseRecommendations',
      'getCourseRecommendations',
      'listRoadmaps',
      'createRoadmap',
      'updateRoadmapProgress',
      'regenerateRoadmap',
      'toggleRoadmapMilestone',
      'studyAssist',
      'codingHint',
      'codingExplainError',
      'codingReview',
      'codingImprove',
      'recruiterSearch',
      'recruiterMatch',
      'recruiterCompare',
      'teacherGenerateAssessment',
      'teacherPerformance',
      'teacherAssignmentFeedback',
      'teacherCourseAssistant',
      'institutionInsights',
      'institutionReport',
      'hackathonAssistant',
      'moderationTriage',
      'adminUsage',
      'adminInsights',
      'submitFeedback'
    ]) {
      assert.equal(typeof aiAPI[fnName], 'function', `aiAPI.${fnName} must be exported`);
    }

    assert.equal(PERMISSIONS.AI_CAREER_COACH, 'ai:career_coach');
    assert.equal(PERMISSIONS.AI_RECRUITER_INTELLIGENCE, 'ai:recruiter_intelligence');
    assert.equal(PERMISSIONS.AI_USAGE_READ, 'ai:usage_read');
  });

  it('never leaks GEMINI_API_KEY or VITE_GEMINI secrets anywhere in client/src', () => {
    const allSrcFiles = walkFiles(clientSrcDir);
    for (const filePath of allSrcFiles) {
      const content = fs.readFileSync(filePath, 'utf8');
      assert.equal(
        /GEMINI_API_KEY|VITE_GEMINI/i.test(content),
        false,
        `Secret reference found in ${filePath}`
      );
    }
  });

  it('mounts SpaceOne Intelligence (/intelligence) and Admin AI Monitoring (/admin/ai-usage) without breaking layout invariants', () => {
    const appSrc = fs.readFileSync(path.join(clientSrcDir, 'App.jsx'), 'utf8');
    const sidebarSrc = fs.readFileSync(path.join(clientSrcDir, 'components/Sidebar.jsx'), 'utf8');
    const adminLayoutSrc = fs.readFileSync(path.join(clientSrcDir, 'layouts/AdminLayout.jsx'), 'utf8');
    const recAiSrc = fs.readFileSync(path.join(clientSrcDir, 'pages/recruitment/RecruiterAiSearchPage.jsx'), 'utf8');
    const workspaceSrc = fs.readFileSync(path.join(clientSrcDir, 'pages/coding/ProblemWorkspacePage.jsx'), 'utf8');

    assert.equal(appSrc.includes('path="/intelligence"'), true);
    assert.equal(appSrc.includes('path="ai-usage"'), true);
    assert.equal(sidebarSrc.includes('/intelligence'), true);
    assert.equal(adminLayoutSrc.includes('/admin/ai-usage'), true);

    assert.equal(recAiSrc.includes('Opportunity Matching'), true);
    assert.equal(recAiSrc.includes('Candidate Comparison'), true);

    assert.equal(workspaceSrc.includes('AI Coding Assistant'), true);
    assert.equal(workspaceSrc.includes('Hints (L1–L4)'), true);
  });

  it('keeps student AI UI minimal, clutter-free, and strictly on-demand without auto-firing AI requests', () => {
    const intelSrc = fs.readFileSync(path.join(clientSrcDir, 'pages/ai/SpaceOneIntelligencePage.jsx'), 'utf8');
    const passportSrc = fs.readFileSync(path.join(clientSrcDir, 'pages/CareerPassportPage.jsx'), 'utf8');

    // No quota/model technical clutter exposed in student intelligence hub
    assert.equal(intelSrc.includes('Daily Quota'), false);
    assert.equal(intelSrc.includes('getCareerReadiness'), false);
    assert.equal(passportSrc.includes('getCareerReadiness'), false);

    // Must not auto-trigger AI generation in useEffect
    const effectMatch = intelSrc.match(/useEffect\s*\(\(\)\s*=>\s*\{[\s\S]*?\},\s*\[/);
    assert.ok(effectMatch, 'SpaceOneIntelligencePage useEffect should exist');
    assert.equal(/getCareerInsights|generateCourseRecommendations|createRoadmap/.test(effectMatch[0]), false);

    // Core user-controlled student workflows & clean resource action labels
    assert.equal(intelSrc.includes('Analyze My Skills'), true);
    assert.equal(intelSrc.includes('Recommend Courses'), true);
    assert.equal(intelSrc.includes('Create Your Learning Roadmap'), true);
    assert.equal(intelSrc.includes('What do you want to learn?'), true);
    assert.equal(intelSrc.includes('Generate Roadmap'), true);
    assert.equal(intelSrc.includes('Ask AI'), true);
    assert.equal(intelSrc.includes('View Course'), true);
    assert.equal(intelSrc.includes('Visit Course'), true);
  });
});
