import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const CLIENT_SRC = path.resolve(__dirname, '../src');

const readSource = (relPath) =>
  fs.readFileSync(path.join(CLIENT_SRC, relPath), 'utf8');

describe('Phase E Regression Guards — Exam Studio, Community, Hackathons & Admin Center', () => {
  it('E1: mounts ExamBuilderPage at /exams/studio and exposes updateExam/questionBank APIs', () => {
    const appSrc = readSource('App.jsx');
    const apiSrc = readSource('services/api.js');
    const listSrc = readSource('pages/learning/ExamsListPage.jsx');
    const studioSrc = readSource('pages/learning/ExamBuilderPage.jsx');

    assert.ok(appSrc.includes('path="/exams/studio"'));
    assert.ok(appSrc.includes('ExamBuilderPage'));
    assert.ok(listSrc.includes('/exams/studio'));
    assert.ok(studioSrc.includes('Question Banks'));
    assert.ok(apiSrc.includes('updateExam:'));
    assert.ok(apiSrc.includes('listQuestionBanks:'));
  });

  it('E2 & E3: CommunityPage and HackathonsPage replace Coming Soon stubs with live APIs', () => {
    const communitySrc = readSource('pages/CommunityPage.jsx');
    const hackathonsSrc = readSource('pages/HackathonsPage.jsx');

    assert.equal(communitySrc.includes('Coming soon'), false);
    assert.ok(communitySrc.includes('communityAPI'));
    assert.ok(communitySrc.includes('Report Content'));

    assert.equal(hackathonsSrc.includes('Coming soon'), false);
    assert.ok(hackathonsSrc.includes('hackathonAPI'));
    assert.ok(hackathonsSrc.includes('Live Leaderboard'));
  });

  it('E5: AdminCommunityPage and AdminHackathonsPage integrate live Admin Center controls without breaking nav counts', () => {
    const modulesSrc = readSource('pages/admin/AdminModulesPages.jsx');
    const adminLayoutSrc = readSource('layouts/AdminLayout.jsx');

    assert.ok(modulesSrc.includes('communityAPI'));
    assert.ok(modulesSrc.includes('hackathonAPI'));
    assert.ok(modulesSrc.includes('to="/exams/studio"'));
    assert.ok(adminLayoutSrc.includes('/admin/community'));
    assert.ok(adminLayoutSrc.includes('/admin/hackathons'));
  });
});
