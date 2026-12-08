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

describe('Phase D Regression Guards — Avatar Editor, Targeted Notifications, Dead Code Removal & Layout Invariants', () => {
  it('D1: ProfilePage and AdminUserDetailPage remove manual Avatar URL fields and integrate AvatarEditorModal & UserAvatar', () => {
    const profileSrc = readSource('pages/ProfilePage.jsx');
    const adminUserSrc = readSource('pages/admin/AdminUserDetailPage.jsx');
    const apiSrc = readSource('services/api.js');

    assert.equal(profileSrc.includes('Avatar URL (optional)'), false);
    assert.equal(profileSrc.includes('id="prof-avatar"'), false);
    assert.ok(profileSrc.includes('AvatarEditorModal'));
    assert.ok(profileSrc.includes('UserAvatar'));

    assert.equal(adminUserSrc.includes('Avatar URL'), false);
    assert.ok(adminUserSrc.includes('UserAvatar'));

    assert.ok(apiSrc.includes("uploadAvatar: (body) => apiRequest('/api/v1/users/me/avatar'"));
    assert.ok(apiSrc.includes("deleteAvatar: () => apiRequest('/api/v1/users/me/avatar'"));
  });

  it('D1: UserAvatar is rendered consistently across Sidebar, TopNavbar, AdminLayout, RecruiterLayout & CareerPassport', () => {
    for (const file of [
      'components/Sidebar.jsx',
      'components/TopNavbar.jsx',
      'layouts/AdminLayout.jsx',
      'layouts/RecruiterLayout.jsx',
      'pages/CareerPassportPage.jsx',
      'pages/recruitment/RecruiterCandidateProfilePage.jsx',
      'pages/recruitment/RecruiterTalentSearchPage.jsx'
    ]) {
      assert.ok(readSource(file).includes('UserAvatar'), `${file} must render UserAvatar`);
    }
  });

  it('D2 & D3: NotificationsPage is wired at /notifications and NotificationBell links to /notifications', () => {
    const appSrc = readSource('App.jsx');
    const bellSrc = readSource('components/ui/NotificationBell.jsx');
    const notifSrc = readSource('pages/NotificationsPage.jsx');
    const apiSrc = readSource('services/api.js');

    assert.ok(appSrc.includes('path="/notifications"'));
    assert.ok(appSrc.includes('NotificationsPage'));
    assert.ok(bellSrc.includes('/notifications'));
    assert.ok(notifSrc.includes('Preview Audience'));
    assert.ok(notifSrc.includes('Recent Dispatch History'));
    assert.ok(apiSrc.includes('/api/v1/notifications/dispatch'));
  });

  it('D4: removes verified dead files while preserving PermissionGuard/RoleGuard and Admin/Recruiter nav invariants', () => {
    const deadFiles = [
      'pages/HomePage.jsx',
      'components/SocialAuthButtons.jsx',
      'pages/coding/codingThemes.js',
      'pages/landing/components/ScreenScenes.jsx',
      'pages/landing/sections/RolesSection.jsx'
    ];
    for (const rel of deadFiles) {
      assert.equal(fs.existsSync(path.join(CLIENT_SRC, rel)), false, `${rel} must be removed`);
    }

    assert.equal(fs.existsSync(path.join(CLIENT_SRC, 'components/PermissionGuard.jsx')), true);
    assert.equal(fs.existsSync(path.join(CLIENT_SRC, 'components/RoleGuard.jsx')), true);

    const adminLayoutSrc = readSource('layouts/AdminLayout.jsx');
    assert.ok(adminLayoutSrc.includes('const PLATFORM_NAV_GROUPS'));
    assert.ok(adminLayoutSrc.includes('const INSTITUTION_NAV_ITEMS'));

    const recruiterLayoutSrc = readSource('layouts/RecruiterLayout.jsx');
    assert.ok(recruiterLayoutSrc.includes('const RECRUITER_NAV_ITEMS'));
  });
});
