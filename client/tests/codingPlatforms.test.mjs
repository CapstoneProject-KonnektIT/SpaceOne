import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  formatDisplayUrl,
  isSafeExternalUrl,
  validateCodingProfileLink
} from '../src/utils/codingProfileLinks.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const clientSrcDir = path.resolve(__dirname, '../src');

describe('Frontend Simplified Coding Profile Links Validation & Architecture Guards', () => {
  it('accepts any free-text platform name and safe HTTP/HTTPS profile URLs', () => {
    const okHttps = validateCodingProfileLink({
      platformName: 'GitHub Portfolio',
      profileUrl: 'https://github.com/spaceone-learner'
    });
    assert.equal(okHttps.valid, true);
    assert.equal(okHttps.normalized.platformName, 'GitHub Portfolio');
    assert.equal(okHttps.normalized.profileUrl, 'https://github.com/spaceone-learner');

    const okHttp = validateCodingProfileLink({
      platformName: 'University Judge',
      profileUrl: 'http://judge.university.edu/users/alex'
    });
    assert.equal(okHttp.valid, true);

    assert.equal(isSafeExternalUrl('https://portfolio.dev/alex'), true);
    assert.equal(formatDisplayUrl('https://portfolio.dev/alex/'), 'portfolio.dev/alex');
  });

  it('rejects missing platform names, unsafe URL schemes, malformed domains, and embedded credentials', () => {
    const empty = validateCodingProfileLink({ platformName: '  ', profileUrl: '' });
    assert.equal(empty.valid, false);
    assert.ok(empty.errors.platformName);
    assert.ok(empty.errors.profileUrl);

    for (const badUrl of [
      'javascript:alert(1)',
      'data:text/html,hi',
      'file:///etc/passwd',
      'https://localhost/me',
      'https://user:pass@example.com/me',
      'not-a-url'
    ]) {
      const res = validateCodingProfileLink({
        platformName: 'My Site',
        profileUrl: badUrl
      });
      assert.equal(res.valid, false, `Expected invalid for ${badUrl}`);
      assert.ok(res.errors.profileUrl);
      assert.equal(isSafeExternalUrl(badUrl), false);
    }

    const unsafeName = validateCodingProfileLink({
      platformName: '<img src=x>',
      profileUrl: 'https://example.com/me'
    });
    assert.equal(unsafeName.valid, false);
    assert.ok(unsafeName.errors.platformName);
  });

  it('removes Coding Workspace and predefined platform registries while preserving Coding Arena and Career Passport Coding Profiles', () => {
    // Obsolete Coding Workspace & predefined registry files must not exist
    assert.equal(fs.existsSync(path.join(clientSrcDir, 'pages/coding/CodingWorkspacePage.jsx')), false);
    assert.equal(fs.existsSync(path.join(clientSrcDir, 'constants/codingPlatforms.js')), false);
    assert.equal(fs.existsSync(path.join(clientSrcDir, 'components/profile/PlatformIcon.jsx')), false);

    // Internal Coding Arena must remain intact
    assert.equal(fs.existsSync(path.join(clientSrcDir, 'pages/coding/ProblemsPage.jsx')), true);
    assert.equal(fs.existsSync(path.join(clientSrcDir, 'pages/coding/ProblemWorkspacePage.jsx')), true);

    const appSource = fs.readFileSync(path.join(clientSrcDir, 'App.jsx'), 'utf8');
    assert.equal(appSource.includes('/coding-workspace'), false);
    assert.equal(appSource.includes('/coding'), true);

    const sidebarSource = fs.readFileSync(path.join(clientSrcDir, 'components/Sidebar.jsx'), 'utf8');
    assert.equal(sidebarSource.includes('/coding-workspace'), false);

    const profileSectionSource = fs.readFileSync(
      path.join(clientSrcDir, 'components/profile/CodingProfilesSection.jsx'),
      'utf8'
    );
    assert.equal(profileSectionSource.includes('Coding Profiles'), true);
    assert.equal(profileSectionSource.includes('Add Profile Link'), true);
    assert.equal(profileSectionSource.includes('<select'), false);
    assert.equal(/leetcode|hackerrank|codechef|codeforces/i.test(profileSectionSource), false);

    const passportSource = fs.readFileSync(
      path.join(clientSrcDir, 'pages/CareerPassportPage.jsx'),
      'utf8'
    );
    assert.equal(passportSource.includes('Coding Profiles'), true);
    assert.equal(passportSource.includes('target="_blank"'), true);
    assert.equal(passportSource.includes('rel="noopener noreferrer"'), true);
    assert.equal(passportSource.includes('/coding-workspace'), false);
    assert.equal(/leetcode|hackerrank|codechef|codeforces/i.test(passportSource), false);
  });
});
