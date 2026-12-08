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

describe('Phase B Regression Guards — Onboarding, DTO Alignment, Departments & Invitations', () => {
  it('B1 & B2: AdminOrgApplicationsPage aligns DTO fields, supports NEEDS_INFO, and starts review explicitly', () => {
    const src = readSource('pages/admin/AdminOrgApplicationsPage.jsx');
    assert.ok(src.includes("status: 'UNDER_REVIEW'"));
    assert.ok(src.includes('<option value="NEEDS_INFO">Needs Info</option>'));
    assert.ok(src.includes('requestOrgApplicationInfo'));
    assert.ok(src.includes('res.data?.provisionedAdmin'));
    assert.ok(src.includes('res.data?.alreadyProvisioned'));
    assert.ok(src.includes('selectedApp.contactNumber'));
    assert.ok(src.includes('selectedApp.reviewDecisionReason'));
    assert.ok(src.includes('additionalInfoRequestNote'));
    assert.ok(src.includes('additionalInfoResponse'));
    assert.equal(src.includes('adminProvisioning?.setupToken'), false);
  });

  it('B1: AdminInstitutionsPage reads provisionedAdmin without nonexistent initialAdminSetup?.setupToken', () => {
    const src = readSource('pages/admin/AdminInstitutionsPage.jsx');
    assert.ok(src.includes('institution?.provisionedAdmin'));
    assert.equal(src.includes('initialAdminSetup?.setupToken'), false);
  });

  it('B1 & B2: OrganizationApplyPage uses canonical ORG_TYPES, OTP verification, and status/response workflow', () => {
    const src = readSource('pages/OrganizationApplyPage.jsx');
    assert.ok(src.includes("value: 'HIGH_SCHOOL'"));
    assert.ok(src.includes("value: 'ORGANIZATION'"));
    assert.equal(src.includes("'TRAINING_INSTITUTE'"), false);
    assert.equal(src.includes("'CORPORATE'"), false);
    assert.ok(src.includes('sendApplicationOtp'));
    assert.ok(src.includes('verifyApplicationOtp'));
    assert.ok(src.includes('getApplicationStatus'));
    assert.ok(src.includes('respondToAdditionalInfo'));
    assert.ok(src.includes('contactNumber: form.contactPhone'));
  });

  it('B3 & B4: AdminInstitutionDetailPage and AdminMembershipsPage expose Departments, PLACEMENT_HEAD, and Resend/Revoke invites while preserving Institution Portal nav invariants', () => {
    const detailSrc = readSource('pages/admin/AdminInstitutionDetailPage.jsx');
    const membershipsSrc = readSource('pages/admin/AdminMembershipsPage.jsx');
    const profileSrc = readSource('pages/ProfilePage.jsx');
    const layoutSrc = readSource('layouts/AdminLayout.jsx');

    assert.ok(detailSrc.includes("key: 'departments'"));
    assert.ok(detailSrc.includes('createInstitutionDepartment'));
    assert.ok(detailSrc.includes('resendInstitutionInvitation'));
    assert.ok(detailSrc.includes('revokeInstitutionInvitation'));
    assert.ok(detailSrc.includes('<option value="PLACEMENT_HEAD">Placement Head</option>'));

    assert.ok(membershipsSrc.includes('<option value="PLACEMENT_HEAD">Placement Head</option>'));
    assert.ok(profileSrc.includes('invitationExpiresAt'));
    assert.ok(profileSrc.includes('Invitation Expired'));
    assert.ok(layoutSrc.includes("'/institution-admin/departments'"));
  });
});
