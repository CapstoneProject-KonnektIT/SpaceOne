import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const CLIENT_SRC = path.resolve(__dirname, '../src');

const readSource = (relPath) => fs.readFileSync(path.join(CLIENT_SRC, relPath), 'utf8');

describe('Institution Suspension & Permanent Deletion UI Guards', () => {
  it('renders separate warning Suspend/Reactivate and destructive Permanently Delete actions on AdminInstitutionsPage & AdminInstitutionDetailPage', () => {
    const listSrc = readSource('pages/admin/AdminInstitutionsPage.jsx');
    const detailSrc = readSource('pages/admin/AdminInstitutionDetailPage.jsx');
    const modalSrc = readSource('components/admin/AdminUI.jsx');
    const cssSrc = readSource('styles/admin.css');
    const apiSrc = readSource('services/api.js');

    // Distinct warning vs danger styles exist
    assert.ok(cssSrc.includes('.adm-btn-warning'));
    assert.ok(cssSrc.includes('.adm-btn-danger'));
    assert.ok(cssSrc.includes('.adm-action-row'));

    // Both pages expose independent buttons (not combined in one dropdown)
    for (const pageSrc of [listSrc, detailSrc]) {
      assert.ok(pageSrc.includes('Suspend Institution'));
      assert.ok(pageSrc.includes('Reactivate Institution'));
      assert.ok(pageSrc.includes('Permanently Delete Institution'));
      assert.ok(pageSrc.includes('adm-btn-warning'));
      assert.ok(pageSrc.includes('adm-btn-danger'));
      assert.ok(pageSrc.includes('expectedConfirmText'));
      assert.ok(pageSrc.includes('AdminConfirmModal'));
      assert.ok(pageSrc.includes('cannot be undone'));
      assert.ok(pageSrc.includes('user accounts'));
      assert.equal(pageSrc.includes('Delete / Archive Institution'), false);
    }

    // AdminConfirmModal supports warning variant and exact institution name confirmation input
    assert.ok(modalSrc.includes("resolvedVariant === 'warning'"));
    assert.ok(modalSrc.includes('adm-btn-warning'));
    assert.ok(modalSrc.includes('expectedConfirmText'));
    assert.ok(modalSrc.includes('typedConfirmText.trim() === expectedText'));

    // API client passes confirmInstitutionName & separate reactivate endpoint
    assert.ok(apiSrc.includes('confirmInstitutionName'));
    assert.ok(apiSrc.includes('reactivateInstitution:'));
  });

  it('removes Custom Fields and Documents Verification from Institution Portal, renders display name in AdminLayout topbar, and removes Coming Soon dead UI', () => {
    const adminLayoutSrc = readSource('layouts/AdminLayout.jsx');
    const detailSrc = readSource('pages/admin/AdminInstitutionDetailPage.jsx');
    const appSrc = readSource('App.jsx');
    const uiSrc = readSource('components/admin/AdminUI.jsx');
    const modulesSrc = readSource('pages/admin/AdminModulesPages.jsx');

    // Institution Portal removes Documents Verification & Custom Fields
    assert.equal(adminLayoutSrc.includes('/institution-admin/documents'), false);
    assert.equal(adminLayoutSrc.includes('/institution-admin/custom-fields'), false);
    assert.equal(appSrc.includes('customFields'), false);
    assert.equal(appSrc.includes('defaultTab="documents"'), false);
    assert.equal(detailSrc.includes("key: 'customFields'"), false);
    assert.equal(detailSrc.includes("key: 'documents'"), false);

    // Top-right AdminLayout displays account display name instead of raw email
    assert.ok(adminLayoutSrc.includes("user?.name || 'Administrator'"));
    assert.ok(adminLayoutSrc.includes('<UserAvatar user={user}'));
    assert.equal(adminLayoutSrc.includes('{user?.email}'), false);

    // Removes Coming Soon dead UI & unused /admin/career route alias
    assert.equal(uiSrc.includes('AdminComingSoon'), false);
    assert.equal(modulesSrc.includes('AdminCareerPage'), false);
    assert.equal(appSrc.includes('path="career"'), false);
  });
});
