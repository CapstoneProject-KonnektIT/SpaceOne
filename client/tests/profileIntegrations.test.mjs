import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  formatOwnershipLabel,
  formatProvenanceLabel,
  validateManualProfileUrlClient
} from '../src/utils/profileIntegrations.js';
import {
  buildCalendarMonthLabels,
  computeDynamicIntensity,
  filterSubmissionDay,
  formatCalendarHeading,
  formatContributionDate,
  formatContributionTooltip,
  formatSubmissionHeading,
  formatSubmissionTooltip,
  formatVerdictLabel,
  mapContributionLevelToIntensity
} from '../src/utils/githubCalendar.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const clientSrcDir = path.resolve(__dirname, '../src');

describe('Frontend Centralized Profile Integrations & Career Passport UI Guards', () => {
  it('validates manual profile URLs/domains strictly and formats provenance labels honestly', () => {
    assert.equal(validateManualProfileUrlClient({ provider: 'leetcode', username: 'alice_dev' }).valid, true);
    assert.equal(
      validateManualProfileUrlClient({ provider: 'leetcode', profileUrl: 'https://leetcode.com/u/alice_dev/' }).valid,
      true
    );
    assert.equal(
      validateManualProfileUrlClient({ provider: 'codechef', profileUrl: 'https://www.codechef.com/users/chef_alice' }).valid,
      true
    );
    assert.equal(
      validateManualProfileUrlClient({ provider: 'hackerrank', profileUrl: 'https://www.hackerrank.com/profile/alice_hr' }).valid,
      true
    );

    assert.equal(
      validateManualProfileUrlClient({ provider: 'leetcode', profileUrl: 'https://evil.com/u/alice' }).valid,
      false
    );
    assert.equal(
      validateManualProfileUrlClient({ provider: 'codechef', profileUrl: 'https://localhost/users/alice' }).valid,
      false
    );
    assert.equal(
      validateManualProfileUrlClient({ provider: 'hackerrank', profileUrl: 'javascript:alert(1)' }).valid,
      false
    );

    assert.equal(formatProvenanceLabel('OFFICIAL_API'), 'Official API');
    assert.equal(formatProvenanceLabel('USER_REPORTED'), 'User Reported');
    assert.equal(formatOwnershipLabel('VERIFIED_OAUTH'), 'Verified (OAuth)');
    assert.equal(formatOwnershipLabel('UNVERIFIED'), 'Unverified');
  });

  it('wires integrationsAPI cleanly into CareerPassportPage, CareerVisibilityPage, and RecruiterCandidateProfilePage without secrets', () => {
    const apiSrc = fs.readFileSync(path.join(clientSrcDir, 'services/api.js'), 'utf8');
    const passportSrc = fs.readFileSync(path.join(clientSrcDir, 'pages/CareerPassportPage.jsx'), 'utf8');
    const visibilitySrc = fs.readFileSync(path.join(clientSrcDir, 'pages/recruitment/CareerVisibilityPage.jsx'), 'utf8');
    const recruiterProfileSrc = fs.readFileSync(path.join(clientSrcDir, 'pages/recruitment/RecruiterCandidateProfilePage.jsx'), 'utf8');

    assert.equal(apiSrc.includes('export const integrationsAPI'), true);
    assert.equal(apiSrc.includes('/api/v1/integrations/skill-intelligence/analyze'), true);
    assert.equal(passportSrc.includes('ConnectedProfilesPanel'), true);
    assert.equal(passportSrc.includes('SkillIntelligencePanel'), true);
    assert.equal(passportSrc.includes('PersonalizedRoadmapPanel'), true);
    assert.equal(visibilitySrc.includes('connectedProfiles'), true);
    assert.equal(visibilitySrc.includes('skillIntelligence'), true);
    assert.equal(recruiterProfileSrc.includes('connectedProfiles'), true);
    assert.equal(recruiterProfileSrc.includes('skillIntelligence'), true);

    // Ensure frontend files never reference server OAuth secrets or token decryption
    for (const filePath of [
      'components/passport/ConnectedProfilesPanel.jsx',
      'components/passport/ProfessionalProfilePanel.jsx',
      'components/passport/CodingActivityPanel.jsx',
      'components/passport/SkillIntelligencePanel.jsx',
      'components/passport/PersonalizedRoadmapPanel.jsx'
    ]) {
      const src = fs.readFileSync(path.join(clientSrcDir, filePath), 'utf8');
      assert.equal(src.includes('CLIENT_SECRET'), false);
      assert.equal(src.includes('oauthCredentials'), false);
    }
  });

  it('formats GitHub contribution calendar cells, dates, month labels, dark/light tokens, and UI guards accurately', () => {
    assert.equal(mapContributionLevelToIntensity('NONE', 0), 0);
    assert.equal(mapContributionLevelToIntensity('FOURTH_QUARTILE', 0), 0);
    assert.equal(mapContributionLevelToIntensity('FIRST_QUARTILE', 2), 1);
    assert.equal(mapContributionLevelToIntensity('SECOND_QUARTILE', 4), 2);
    assert.equal(mapContributionLevelToIntensity('THIRD_QUARTILE', 7), 3);
    assert.equal(mapContributionLevelToIntensity('FOURTH_QUARTILE', 12), 4);

    assert.equal(formatContributionDate('2026-03-09'), 'Mar 9, 2026');
    assert.equal(formatContributionTooltip({ date: '2026-03-09', count: 0 }), 'No GitHub contributions on Mar 9, 2026');
    assert.equal(formatContributionTooltip({ date: '2026-03-09', count: 1 }), '1 GitHub contribution on Mar 9, 2026');
    assert.equal(formatContributionTooltip({ date: '2026-03-09', count: 5 }), '5 GitHub contributions on Mar 9, 2026');
    assert.equal(formatCalendarHeading(42, 'last'), '42 GitHub contributions in the last year');
    assert.equal(formatCalendarHeading(1, '2025'), '1 GitHub contribution in 2025');

    const monthLabels = buildCalendarMonthLabels([
      { firstDay: '2026-01-04', contributionDays: [{ date: '2026-01-04' }] },
      { firstDay: '2026-01-11', contributionDays: [{ date: '2026-01-11' }] },
      { firstDay: '2026-01-18', contributionDays: [{ date: '2026-01-18' }] },
      { firstDay: '2026-01-25', contributionDays: [{ date: '2026-01-25' }] },
      { firstDay: '2026-02-01', contributionDays: [{ date: '2026-02-01' }] }
    ]);
    assert.deepEqual(monthLabels, [
      { label: 'Jan', weekIndex: 0 },
      { label: 'Feb', weekIndex: 4 }
    ]);

    const apiSrc = fs.readFileSync(path.join(clientSrcDir, 'services/api.js'), 'utf8');
    const activitySrc = fs.readFileSync(path.join(clientSrcDir, 'components/passport/CodingActivityPanel.jsx'), 'utf8');
    const sharedCalSrc = fs.readFileSync(path.join(clientSrcDir, 'components/passport/ActivityCalendar.jsx'), 'utf8');
    const ghCalendarSrc = fs.readFileSync(path.join(clientSrcDir, 'components/passport/GitHubContributionCalendar.jsx'), 'utf8');
    const cfCalendarSrc = fs.readFileSync(path.join(clientSrcDir, 'components/passport/CodeforcesSubmissionCalendar.jsx'), 'utf8');
    const soCalendarSrc = fs.readFileSync(path.join(clientSrcDir, 'components/passport/SpaceOneActivityCalendar.jsx'), 'utf8');
    const calendarCss = fs.readFileSync(path.join(clientSrcDir, 'styles/githubCalendar.css'), 'utf8');

    assert.equal(apiSrc.includes('getGitHubContributions'), true);
    assert.equal(apiSrc.includes('/api/v1/integrations/github/contributions'), true);
    assert.equal(apiSrc.includes('getCodeforcesCalendar'), true);
    assert.equal(apiSrc.includes('/api/v1/integrations/codeforces/calendar'), true);
    assert.equal(apiSrc.includes('getSpaceOneCalendar'), true);
    assert.equal(apiSrc.includes('/api/v1/integrations/spaceone/calendar'), true);

    assert.equal(activitySrc.includes('GitHubContributionCalendar'), true);
    assert.equal(activitySrc.includes('CodeforcesSubmissionCalendar'), true);
    assert.equal(activitySrc.includes('SpaceOneActivityCalendar'), true);
    assert.equal(sharedCalSrc.includes('role="tooltip"'), true);
    assert.equal(ghCalendarSrc.includes('Zero recorded GitHub contributions'), true);
    assert.equal(ghCalendarSrc.includes('CLIENT_SECRET'), false);
    assert.equal(cfCalendarSrc.includes('ActivityCalendar'), true);
    assert.equal(soCalendarSrc.includes('ActivityCalendar'), true);
    assert.equal(calendarCss.includes(":root[data-theme='light']"), true);
    assert.equal(calendarCss.includes(":root[data-theme='dark']"), true);
    assert.equal(calendarCss.includes('.so-gh-cal--codeforces'), true);
    assert.equal(calendarCss.includes('.so-gh-cal--spaceone'), true);
    assert.equal(calendarCss.includes('--gh-cal-4'), true);

    // Filter, intensity, tooltip, and verdict helpers
    assert.equal(computeDynamicIntensity(0, 8), 0);
    assert.equal(computeDynamicIntensity(1, 8), 1);
    assert.equal(computeDynamicIntensity(4, 8), 2);
    assert.equal(computeDynamicIntensity(6, 8), 3);
    assert.equal(computeDynamicIntensity(8, 8), 4);

    const sampleDay = {
      date: '2026-03-09',
      total: 3,
      accepted: 1,
      unsuccessful: 2,
      submissions: [
        { id: '1', isAccepted: true },
        { id: '2', isAccepted: false },
        { id: '3', isAccepted: false }
      ]
    };
    assert.equal(filterSubmissionDay(sampleDay, 'all', 'codeforces').count, 3);
    assert.equal(filterSubmissionDay(sampleDay, 'accepted', 'codeforces').count, 1);
    assert.equal(filterSubmissionDay(sampleDay, 'unsuccessful', 'codeforces').count, 2);
    assert.equal(filterSubmissionDay(sampleDay, 'failed', 'spaceone').submissions.length, 2);
    assert.equal(
      formatSubmissionTooltip(sampleDay, 'codeforces'),
      'Mar 9, 2026: 3 submissions (1 accepted, 2 unsuccessful)'
    );
    assert.equal(
      formatSubmissionTooltip(sampleDay, 'spaceone'),
      'Mar 9, 2026: 3 submissions (1 accepted, 2 failed)'
    );
    assert.equal(formatSubmissionHeading(10, '2025', 'submissions'), '10 submissions in 2025');
    assert.equal(formatVerdictLabel('OK'), 'Accepted');
    assert.equal(formatVerdictLabel('TIME_LIMIT_EXCEEDED'), 'Time Limit Exceeded');
  });
});
