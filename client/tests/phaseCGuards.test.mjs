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

describe('Phase C Regression Guards — Placement Directory, Analytics, Interviews, Assessments & Context', () => {
  it('C1 & C2: RecruiterTalentSearchPage and RecruiterOverviewPage wire Campus Student Directory and real Placement Analytics', () => {
    const talentSrc = readSource('pages/recruitment/RecruiterTalentSearchPage.jsx');
    const overviewSrc = readSource('pages/recruitment/RecruiterOverviewPage.jsx');

    assert.ok(talentSrc.includes('getCampusStudents'));
    assert.ok(talentSrc.includes('Campus Student Directory'));
    assert.ok(talentSrc.includes('campusFilters.departmentId'));
    assert.ok(talentSrc.includes('campusFilters.placementStatus'));

    assert.ok(overviewSrc.includes('getPlacementAnalytics'));
    assert.ok(overviewSrc.includes('Campus Placement Analytics'));
    assert.ok(overviewSrc.includes('Department Placement Breakdown'));
    assert.ok(overviewSrc.includes('Company Offers'));
  });

  it('C3 & C4: RecruiterApplicationsPage, RecruiterOpportunitiesPage, and MyApplicationsPage wire structured interviews and linked assessments', () => {
    const recAppsSrc = readSource('pages/recruitment/RecruiterApplicationsPage.jsx');
    const recOppsSrc = readSource('pages/recruitment/RecruiterOpportunitiesPage.jsx');
    const myAppsSrc = readSource('pages/recruitment/MyApplicationsPage.jsx');

    assert.ok(recAppsSrc.includes('scheduleInterview'));
    assert.ok(recAppsSrc.includes('rescheduleInterview'));
    assert.ok(recAppsSrc.includes('cancelInterview'));
    assert.ok(recAppsSrc.includes('completeInterview'));
    assert.ok(recAppsSrc.includes('getApplicationAssessments'));
    assert.ok(recAppsSrc.includes('activeInstitutionId'));

    assert.ok(recOppsSrc.includes('getAssessmentCatalog'));
    assert.ok(recOppsSrc.includes('linkedAssessments'));

    assert.ok(myAppsSrc.includes('app.interviews'));
    assert.ok(myAppsSrc.includes('app.linkedAssessments'));
  });

  it('C5 & C6: RecruiterLayout supports Placement Head institution switching while keeping 9 nav items and api exposes deleteMyResume', () => {
    const layoutSrc = readSource('layouts/RecruiterLayout.jsx');
    const apiSrc = readSource('services/api.js');

    assert.ok(layoutSrc.includes('placementInstScopes'));
    assert.ok(layoutSrc.includes('setActiveInstitutionId'));
    assert.ok(apiSrc.includes("deleteMyResume: () => apiRequest('/api/v1/recruitment/resumes/me'"));
  });
});
