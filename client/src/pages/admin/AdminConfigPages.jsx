import { useEffect, useState } from 'react';
import { adminAPI } from '../../services/api';
import { useRole } from '../../hooks/useRole';
import {
  AdminSkeleton,
  AdminToast,
  formatDateTime,
  statusBadgeClass
} from '../../components/admin/AdminUI';

export const AdminIntegrationsPage = () => {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState(null);

  useEffect(() => {
    adminAPI
      .getIntegrations()
      .then((res) => setData(res.data))
      .catch((err) => setToast({ type: 'error', text: err.message || 'Failed to load integrations' }))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div>
      <div className="adm-page-header">
        <div>
          <h1 className="adm-page-title">External Integrations &amp; Provider Status</h1>
          <p className="adm-page-sub">
            Live non-secret configuration status read from server environment validators
          </p>
        </div>
        {data?.environment && <span className="adm-badge">ENV: {data.environment}</span>}
      </div>

      <AdminToast toast={toast} onDismiss={() => setToast(null)} />

      {data?.secretManagementNotice && (
        <div className="adm-card" style={{ fontSize: '0.83rem', color: 'var(--adm-text-muted)' }}>
          {data.secretManagementNotice}
        </div>
      )}

      {loading ? (
        <AdminSkeleton rows={5} />
      ) : (
        <div className="adm-grid-2">
          {(data?.integrations || []).map((item) => (
            <div key={item.id} className="adm-card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
                <div>
                  <h3 className="adm-card-title" style={{ margin: 0 }}>{item.name}</h3>
                  <div style={{ fontSize: '0.75rem', color: 'var(--adm-text-muted)' }}>{item.category}</div>
                </div>
                <span className={`adm-badge ${statusBadgeClass(item.status)}`}>{item.status}</span>
              </div>
              <div style={{ fontSize: '0.8rem', marginTop: '0.5rem' }}>
                {Object.entries(item.details || {}).map(([k, v]) => (
                  <div key={k} style={{ marginBottom: '0.2rem' }}>
                    <span style={{ color: 'var(--adm-text-muted)' }}>{k}: </span>
                    <code>{String(v)}</code>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export const AdminSettingsPage = () => {
  const { isPlatformSuperAdmin } = useRole();
  const [settings, setSettings] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState(null);

  useEffect(() => {
    adminAPI
      .getSettings()
      .then((res) => setSettings(res.data?.settings || null))
      .catch((err) => setToast({ type: 'error', text: err.message || 'Failed to load platform settings' }))
      .finally(() => setLoading(false));
  }, []);

  const handleSave = async (e) => {
    e.preventDefault();
    if (!settings) return;
    setSaving(true);
    try {
      const res = await adminAPI.updateSettings({
        platformName: settings.platformName,
        platformDescription: settings.platformDescription,
        maintenanceMode: settings.maintenanceMode,
        registrationEnabled: settings.registrationEnabled,
        emailVerificationRequired: settings.emailVerificationRequired,
        defaultAccountPolicies: settings.defaultAccountPolicies,
        featureFlags: settings.featureFlags,
        notificationSettings: settings.notificationSettings
      });
      setSettings(res.data?.settings || settings);
      setToast({ type: 'success', text: 'Platform settings saved to MongoDB and recorded in AuditLog.' });
    } catch (err) {
      setToast({ type: 'error', text: err.message || 'Failed to save settings' });
    } finally {
      setSaving(false);
    }
  };

  if (loading && !settings) return <AdminSkeleton rows={6} />;

  return (
    <div>
      <div className="adm-page-header">
        <div>
          <h1 className="adm-page-title">Platform Settings &amp; Feature Governance</h1>
          <p className="adm-page-sub">
            MongoDB-persisted operational policies (changes restricted to PLATFORM_SUPER_ADMIN)
          </p>
        </div>
        {!isPlatformSuperAdmin && (
          <span className="adm-badge adm-badge-warn">Read-Only (Super Admin Required to Edit)</span>
        )}
      </div>

      <AdminToast toast={toast} onDismiss={() => setToast(null)} />

      {settings && (
        <form onSubmit={handleSave}>
          <div className="adm-grid-2">
            <div className="adm-card">
              <h3 className="adm-card-title">General &amp; Account Policies</h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.7rem' }}>
                <label style={{ fontSize: '0.8rem', fontWeight: 600 }}>
                  Platform Name
                  <input
                    className="adm-input"
                    style={{ width: '100%', marginTop: '0.25rem' }}
                    disabled={!isPlatformSuperAdmin}
                    value={settings.platformName || ''}
                    onChange={(e) => setSettings((s) => ({ ...s, platformName: e.target.value }))}
                  />
                </label>
                <label style={{ fontSize: '0.8rem', fontWeight: 600 }}>
                  Description
                  <textarea
                    className="adm-textarea"
                    rows={2}
                    style={{ width: '100%', marginTop: '0.25rem' }}
                    disabled={!isPlatformSuperAdmin}
                    value={settings.platformDescription || ''}
                    onChange={(e) => setSettings((s) => ({ ...s, platformDescription: e.target.value }))}
                  />
                </label>
                <label style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', fontSize: '0.84rem' }}>
                  <input
                    type="checkbox"
                    disabled={!isPlatformSuperAdmin}
                    checked={Boolean(settings.maintenanceMode)}
                    onChange={(e) => setSettings((s) => ({ ...s, maintenanceMode: e.target.checked }))}
                  />
                  <span>Maintenance Mode</span>
                </label>
                <label style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', fontSize: '0.84rem' }}>
                  <input
                    type="checkbox"
                    disabled={!isPlatformSuperAdmin}
                    checked={Boolean(settings.registrationEnabled)}
                    onChange={(e) => setSettings((s) => ({ ...s, registrationEnabled: e.target.checked }))}
                  />
                  <span>Allow New User Registration</span>
                </label>
                <label style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', fontSize: '0.84rem' }}>
                  <input
                    type="checkbox"
                    disabled={!isPlatformSuperAdmin}
                    checked={Boolean(settings.emailVerificationRequired)}
                    onChange={(e) => setSettings((s) => ({ ...s, emailVerificationRequired: e.target.checked }))}
                  />
                  <span>Require Email OTP Verification</span>
                </label>
                <label style={{ fontSize: '0.8rem', fontWeight: 600 }}>
                  Support Contact Email
                  <input
                    type="email"
                    className="adm-input"
                    style={{ width: '100%', marginTop: '0.25rem' }}
                    disabled={!isPlatformSuperAdmin}
                    value={settings.notificationSettings?.supportEmail || ''}
                    onChange={(e) =>
                      setSettings((s) => ({
                        ...s,
                        notificationSettings: { ...s.notificationSettings, supportEmail: e.target.value }
                      }))
                    }
                  />
                </label>
              </div>
            </div>

            <div className="adm-card">
              <h3 className="adm-card-title">Module &amp; Feature Flags</h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
                {Object.entries(settings.featureFlags || {}).map(([flag, val]) => (
                  <label key={flag} style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', fontSize: '0.84rem' }}>
                    <input
                      type="checkbox"
                      disabled={!isPlatformSuperAdmin}
                      checked={Boolean(val)}
                      onChange={(e) =>
                        setSettings((s) => ({
                          ...s,
                          featureFlags: { ...s.featureFlags, [flag]: e.target.checked }
                        }))
                      }
                    />
                    <code>{flag}</code>
                  </label>
                ))}
              </div>
              <div style={{ fontSize: '0.76rem', color: 'var(--adm-text-muted)', marginTop: '1rem' }}>
                Last updated: {formatDateTime(settings.updatedAt)}
                {settings.updatedBy?.email ? ` by ${settings.updatedBy.email}` : ''}
              </div>
            </div>
          </div>

          {isPlatformSuperAdmin && (
            <button type="submit" className="adm-btn adm-btn-primary" disabled={saving}>
              {saving ? 'Saving...' : 'Save Platform Settings'}
            </button>
          )}
        </form>
      )}
    </div>
  );
};
