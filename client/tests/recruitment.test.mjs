import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  RECRUITER_ROLES,
  PERMISSIONS,
  evaluateHasRecruiterRole,
  evaluateHasPermission,
  evaluateHasRole
} from '../src/constants/rbac.js';
import { formatRoleLabel, formatStatusLabel, resolveDisplayRole } from '../src/utils/formatters.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const clientSrcDir = path.resolve(__dirname, '../src');

describe('Frontend Recruitment & Talent Marketplace Architecture Guards', () => {
  it('evaluates recruiter roles, permissions, and humanizes recruitment labels', () => {
    const recRbac = {
      canonicalPlatformRole: null,
      platformPermissions: [PERMISSIONS.RECRUITMENT_OPPORTUNITIES_READ],
      institutionScopes: [],
      recruiterScopes: [
        {
          organizationId: 'org-1',
          organizationName: 'Acme Talent',
          role: RECRUITER_ROLES.RECRUITER,
          permissions: [
            PERMISSIONS.RECRUITER_ORGANIZATION_READ,
            PERMISSIONS.RECRUITER_CANDIDATES_SEARCH,
            PERMISSIONS.RECRUITER_AI_SEARCH
          ]
        }
      ]
    };

    assert.equal(evaluateHasRecruiterRole(recRbac, [RECRUITER_ROLES.RECRUITER], 'org-1'), true);
    assert.equal(evaluateHasRecruiterRole(recRbac, [RECRUITER_ROLES.RECRUITER_ADMIN], 'org-1'), false);
    assert.equal(evaluateHasRole(recRbac, {}, [RECRUITER_ROLES.RECRUITER], null, 'org-1'), true);
    assert.equal(
      evaluateHasPermission(recRbac, PERMISSIONS.RECRUITER_CANDIDATES_SEARCH, null, 'org-1'),
      true
    );
    assert.equal(
      evaluateHasPermission(recRbac, PERMISSIONS.RECRUITER_MEMBERS_MANAGE, null, 'org-1'),
      false
    );
    assert.equal(
      evaluateHasPermission(recRbac, PERMISSIONS.RECRUITER_CANDIDATES_SEARCH, null, 'org-2'),
      false
    );

    assert.equal(formatRoleLabel('RECRUITER_ADMIN'), 'Recruiter Admin');
    assert.equal(formatRoleLabel('RECRUITER'), 'Recruiter');
    assert.equal(formatStatusLabel('RECRUITER_DISCOVERABLE'), 'Discoverable');
    assert.equal(formatStatusLabel('UNDER_REVIEW'), 'Under Review');
    assert.equal(
      resolveDisplayRole({ recruiterScopes: recRbac.recruiterScopes, activeRecruiterOrgId: 'org-1' }),
      'Recruiter'
    );
  });

  it('mounts standalone RecruiterLayout with 9 nav entries and student Careers links without breaking AdminLayout', () => {
    const appSource = fs.readFileSync(path.join(clientSrcDir, 'App.jsx'), 'utf8');
    const recruiterLayoutSrc = fs.readFileSync(
      path.join(clientSrcDir, 'layouts/RecruiterLayout.jsx'),
      'utf8'
    );
    const sidebarSrc = fs.readFileSync(path.join(clientSrcDir, 'components/Sidebar.jsx'), 'utf8');
    const adminLayoutSrc = fs.readFileSync(path.join(clientSrcDir, 'layouts/AdminLayout.jsx'), 'utf8');

    const instAdminIdx = appSource.indexOf('<AdminLayout mode="institution" />');
    const recruiterIdx = appSource.indexOf('<RecruiterLayout />');
    assert.ok(instAdminIdx > -1 && recruiterIdx > instAdminIdx);

    const navMatches = recruiterLayoutSrc.match(/to:\s*'\/recruiter[^']*'/g) || [];
    assert.equal(navMatches.length, 9, 'RecruiterLayout must define 9 primary navigation items');

    assert.equal(sidebarSrc.includes('/careers/opportunities'), true);
    assert.equal(sidebarSrc.includes('/careers/applications'), true);
    assert.equal(sidebarSrc.includes('/careers/invitations'), true);
    assert.equal(sidebarSrc.includes('/careers/visibility'), true);

    assert.equal(adminLayoutSrc.includes('/admin/recruitment'), true);
    assert.equal(appSource.includes('<Route path="recruitment"'), true);
  });
});
