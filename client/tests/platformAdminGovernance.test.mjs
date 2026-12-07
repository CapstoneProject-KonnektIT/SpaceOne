import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  INSTITUTION_ROLES,
  PERMISSIONS,
  INSTITUTION_ROLE_HIERARCHY,
  evaluateHasInstitutionRole
} from '../src/constants/rbac.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const clientRoot = path.resolve(__dirname, '..');
const serverRoot = path.resolve(clientRoot, '..', 'server');

const readClient = (relPath) => fs.readFileSync(path.join(clientRoot, relPath), 'utf8');
const readServer = (relPath) => fs.readFileSync(path.join(serverRoot, relPath), 'utf8');

describe('Platform Administration, Unified Auth & Recruitment Governance (Client)', () => {
  it('gates For Recruiters strictly to authorized roles/permissions while keeping student Careers separate', () => {
    const sidebar = readClient('src/components/Sidebar.jsx');
    assert.match(sidebar, /canAccessRecruitmentPortal && \(\s*<Link\s+to="\/recruiter"/);
    assert.match(sidebar, /For Recruiters/);
    assert.match(
      sidebar,
      /const canAccessRecruitmentPortal =\s*isPlatformSuperAdmin \|\| hasPlacementHeadScope \|\| hasRecruiterScope \|\| hasExplicitRecruitmentAccess/
    );
    assert.equal(sidebar.includes('to="/recruiter/onboarding"'), false);
    assert.match(sidebar, /canAccessRecruitmentPortal \|\| hasInstAdminScope \|\| isPlatformPrivileged \|\| canManageDocuments/);
    assert.ok(sidebar.includes("'/careers/opportunities'"));
  });

  it('guards /recruiter and /recruiter/onboarding with recruitment permissions and mounts unified/admin routes in App.jsx', () => {
    const appSrc = readClient('src/App.jsx');
    assert.match(appSrc, /path="\/recruiter\/onboarding"/);
    assert.match(appSrc, /PERMISSIONS\.RECRUITMENT_ACCESS/);
    assert.match(appSrc, /PERMISSIONS\.RECRUITMENT_MANAGE_ALL/);
    assert.match(appSrc, /path="\/setup-account" element=\{<SetupAccountPage \/>\}/);
    assert.match(appSrc, /path="\/organizations\/apply" element=\{<OrganizationApplyPage \/>\}/);
    assert.match(appSrc, /path="organization-applications" element=\{<AdminOrgApplicationsPage \/>\}/);
    assert.match(appSrc, /requiredPlatformRoles=\{\['PLATFORM_SUPER_ADMIN'\]\}/);
    assert.match(appSrc, /path="data" element=\{<AdminGlobalDataPage \/>\}/);
  });

  it('keeps ONE unified /login portal with organization credentials lookup toggle', () => {
    const loginSrc = readClient('src/pages/LoginPage.jsx');
    const appSrc = readClient('src/App.jsx');
    assert.match(loginSrc, /Continue with organization credentials/);
    assert.match(loginSrc, /authAPI\.lookupOrganization/);
    assert.match(loginSrc, /\/organizations\/apply/);
    assert.equal(appSrc.includes('/org-login'), false);
  });

  it('preserves AdminLayout 4-group/8-item structure while adding Applications and Global Data hub tabs', () => {
    const layoutSrc = readClient('src/layouts/AdminLayout.jsx');
    const groupsMatch = layoutSrc.match(/const PLATFORM_NAV_GROUPS = \[\s*([\s\S]*?)\n\];/);
    assert.ok(groupsMatch);
    assert.equal((groupsMatch[1].match(/label:\s*'/g) || []).length - (groupsMatch[1].match(/to:\s*'/g) || []).length, 4);
    assert.equal((groupsMatch[1].match(/to:\s*'/g) || []).length, 8);
    assert.match(layoutSrc, /\/admin\/organization-applications/);
    assert.match(layoutSrc, /\/admin\/data/);
    assert.match(layoutSrc, /superAdminOnly:\s*true/);
  });

  it('registers PLACEMENT_HEAD without INSTITUTION_ADMIN rank inheritance and keeps all 13 recruitment permissions synchronized', () => {
    assert.equal(INSTITUTION_ROLES.PLACEMENT_HEAD, 'PLACEMENT_HEAD');
    assert.equal(INSTITUTION_ROLE_HIERARCHY[INSTITUTION_ROLES.PLACEMENT_HEAD], 0);

    // INSTITUTION_ADMIN must NOT inherit PLACEMENT_HEAD role checks
    const instAdminRbac = {
      institutionScopes: [{ institutionId: 'inst-1', role: INSTITUTION_ROLES.INSTITUTION_ADMIN }]
    };
    assert.equal(
      evaluateHasInstitutionRole(instAdminRbac, [INSTITUTION_ROLES.PLACEMENT_HEAD], 'inst-1'),
      false
    );

    const clientRbac = readClient('src/constants/rbac.js');
    const serverPerms = readServer('src/modules/rbac/permissions.js');

    for (const [constantName, key] of [
      ['USERS_MANAGE_PERMISSIONS', 'users:manage_permissions'],
      ['INSTITUTIONS_REVIEW_APPLICATIONS', 'institutions:review_applications'],
      ['PLATFORM_GLOBAL_DATA_READ', 'platform:global_data_read'],
      ['PLATFORM_GLOBAL_DATA_MANAGE', 'platform:global_data_manage'],
      ['RECRUITMENT_ACCESS', 'recruitment.access'],
      ['RECRUITMENT_VIEW', 'recruitment.view'],
      ['RECRUITMENT_CREATE', 'recruitment.create'],
      ['RECRUITMENT_EDIT', 'recruitment.edit'],
      ['RECRUITMENT_PUBLISH', 'recruitment.publish'],
      ['RECRUITMENT_CLOSE', 'recruitment.close'],
      ['RECRUITMENT_ARCHIVE', 'recruitment.archive'],
      ['RECRUITMENT_ASSIGN', 'recruitment.assign'],
      ['RECRUITMENT_VIEW_APPLICANTS', 'recruitment.view_applicants'],
      ['RECRUITMENT_MANAGE_APPLICATIONS', 'recruitment.manage_applications'],
      ['RECRUITMENT_VIEW_ANALYTICS', 'recruitment.view_analytics'],
      ['RECRUITMENT_MANAGE_ELIGIBILITY', 'recruitment.manage_eligibility'],
      ['RECRUITMENT_MANAGE_ALL', 'recruitment.manage_all']
    ]) {
      assert.match(clientRbac, new RegExp(`${constantName}:\\s*'${key.replace('.', '\\.')}'`));
      assert.match(serverPerms, new RegExp(`${constantName}:\\s*'${key.replace('.', '\\.')}'`));
    }

    assert.equal(PERMISSIONS.RECRUITMENT_CREATE, 'recruitment.create');
  });

  it('wires full opportunity creation and lifecycle actions in RecruiterOpportunitiesPage', () => {
    const oppPage = readClient('src/pages/recruitment/RecruiterOpportunitiesPage.jsx');
    for (const token of [
      'companyName',
      'companyDescription',
      'minCgpa',
      'eligibleCoursesText',
      'eligibleDepartmentsText',
      'eligibleGraduationYearsText',
      'applicationOpenDate',
      'applicationDeadline',
      'selectionProcess',
      'unpublishOpportunity',
      'assignOpportunity',
      'listOpportunityApplicants',
      'EXPIRED',
      'SELECTED_INSTITUTIONS',
      'INVITATION_ONLY',
      'RECRUITMENT_UNPUBLISH'
    ]) {
      assert.ok(oppPage.includes(token), `Expected ${token} in RecruiterOpportunitiesPage`);
    }
  });

  it('registers direct Employer RBAC roles, permissions, public onboarding routes, and keeps RecruiterLayout at 9 nav items', () => {
    const clientRbac = readClient('src/constants/rbac.js');
    const serverPerms = readServer('src/modules/rbac/permissions.js');
    const appSrc = readClient('src/App.jsx');
    const regSrc = readClient('src/pages/RegisterPage.jsx');
    const recLayout = readClient('src/layouts/RecruiterLayout.jsx');

    for (const roleKey of ['EMPLOYER_ADMIN', 'EMPLOYER_RECRUITER', 'EMPLOYER_VIEWER']) {
      assert.ok(clientRbac.includes(roleKey), `Expected ${roleKey} in client rbac.js`);
    }

    for (const [constantName, key] of [
      ['RECRUITMENT_UNPUBLISH', 'recruitment.unpublish'],
      ['EMPLOYER_ORGANIZATION_VIEW', 'employer.organization.view'],
      ['EMPLOYER_ORGANIZATION_UPDATE', 'employer.organization.update'],
      ['EMPLOYER_ORGANIZATION_MANAGE_SETTINGS', 'employer.organization.manage_settings'],
      ['EMPLOYER_TEAM_VIEW', 'employer.team.view'],
      ['EMPLOYER_TEAM_INVITE', 'employer.team.invite'],
      ['EMPLOYER_TEAM_MANAGE', 'employer.team.manage'],
      ['EMPLOYER_TEAM_REMOVE', 'employer.team.remove'],
      ['EMPLOYER_MEMBERSHIP_ASSIGN_ROLES', 'employer.membership.assign_roles']
    ]) {
      assert.match(clientRbac, new RegExp(`${constantName}:\\s*'${key.replace('.', '\\.')}'`));
      assert.match(serverPerms, new RegExp(`${constantName}:\\s*'${key.replace('.', '\\.')}'`));
    }

    assert.match(appSrc, /path="\/employer\/register" element=\{<EmployerRegisterPage \/>\}/);
    assert.match(appSrc, /path="\/employer\/invitations\/accept" element=\{<AcceptEmployerInvitePage \/>\}/);
    assert.ok(regSrc.includes('Employer / Company'));
    assert.ok(regSrc.includes('/employer/register'));

    const navMatches = recLayout.match(/to:\s*'\/recruiter/g) || [];
    assert.equal(navMatches.length, 9);
  });

  it('keeps Campus Placement conditional for students while exposing Public Career Opportunities & guided resume apply for all users', () => {
    const sidebar = readClient('src/components/Sidebar.jsx');
    const careerPage = readClient('src/pages/recruitment/CareerOpportunitiesPage.jsx');
    const appsPage = readClient('src/pages/recruitment/MyApplicationsPage.jsx');
    const recOpps = readClient('src/pages/recruitment/RecruiterOpportunitiesPage.jsx');

    assert.ok(sidebar.includes('hasStudentScope'));
    assert.ok(sidebar.includes('Campus Placement'));
    assert.ok(sidebar.includes("'/careers/opportunities?scope=campus'"));

    for (const token of [
      'industry',
      'minCompensation',
      'deadlineDays',
      'uploadResume',
      'Review &amp; Confirm',
      'Campus Placement',
      'eligibility'
    ]) {
      assert.ok(careerPage.includes(token), `Expected ${token} in CareerOpportunitiesPage`);
    }

    assert.ok(appsPage.includes('INTERVIEW_SCHEDULED'));
    assert.ok(appsPage.includes('app.resume'));
    assert.ok(recOpps.includes('allowedAccountTypes'));
  });
});
