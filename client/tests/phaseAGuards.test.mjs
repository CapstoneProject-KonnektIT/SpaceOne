import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  INSTITUTION_ROLES,
  normalizeInstitutionRole
} from '../src/constants/rbac.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const clientRoot = path.resolve(__dirname, '..');
const readClient = (relPath) => fs.readFileSync(path.join(clientRoot, relPath), 'utf8');

describe('Phase A Regression Guards — Critical Bugs, RBAC & Route Safety', () => {
  it('A1 (BUG-001): extracts string institutionId safely in ProfilePage and never passes a populated object to acceptInvitation', () => {
    const profileSrc = readClient('src/pages/ProfilePage.jsx');
    assert.ok(profileSrc.includes('extractInstitutionId'));
    assert.ok(profileSrc.includes("cleanId === '[object Object]'"));
    assert.equal(
      /const instId = m\.institutionId \|\| m\.institution\?\._id/.test(profileSrc),
      false
    );
  });

  it('A2 (BUG-002): hides employer-only nav entries from Placement Heads and guards /recruiter child routes in App.jsx', () => {
    const layoutSrc = readClient('src/layouts/RecruiterLayout.jsx');
    const appSrc = readClient('src/App.jsx');
    const orgPage = readClient('src/pages/recruitment/RecruiterOrganizationPage.jsx');
    const settingsPage = readClient('src/pages/recruitment/RecruiterSettingsPage.jsx');
    const savedPage = readClient('src/pages/recruitment/RecruiterSavedCandidatesPage.jsx');

    assert.ok(layoutSrc.includes('employerOnly: true'));
    assert.ok(layoutSrc.includes('listMyOrganizations()'));
    assert.ok(layoutSrc.includes('Active employer organization context'));
    assert.ok(appSrc.includes('path="organization" element={<RecruiterOrganizationPage />}'));
    assert.ok(appSrc.includes('PERMISSIONS.EMPLOYER_ORGANIZATION_VIEW'));
    assert.ok(orgPage.includes('needsOrgSelection'));
    assert.ok(settingsPage.includes('needsOrgSelection'));
    assert.ok(savedPage.includes('needsOrgSelection'));
  });

  it('A4 (BUG-004): DashboardPage links to /institution-admin and /admin/documents instead of broken /institution', () => {
    const dashSrc = readClient('src/pages/DashboardPage.jsx');
    assert.equal(dashSrc.includes('to="/institution"'), false);
    assert.ok(dashSrc.includes('to="/institution-admin"'));
    assert.ok(dashSrc.includes('to="/admin/documents"'));
  });

  it('A5 (BUG-005): preserves legacy tpo -> INSTITUTION_MODERATOR mapping separately from PLACEMENT_HEAD', () => {
    assert.equal(normalizeInstitutionRole('tpo'), INSTITUTION_ROLES.INSTITUTION_MODERATOR);
    assert.equal(normalizeInstitutionRole('PLACEMENT_HEAD'), INSTITUTION_ROLES.PLACEMENT_HEAD);
    assert.equal(normalizeInstitutionRole('placement_head'), INSTITUTION_ROLES.PLACEMENT_HEAD);
  });
});
