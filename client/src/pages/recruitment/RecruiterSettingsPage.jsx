import { useEffect, useState } from 'react';
import { Settings } from 'lucide-react';
import { recruiterAPI } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useRole } from '../../hooks/useRole';
import LoadingState from '../../components/ui/LoadingState';

const RecruiterSettingsPage = () => {
  const { activeRecruiterOrgId } = useAuth();
  const { isRecruiterAdmin, isPlatformSuperAdmin, isPlatformAdmin, recruiterScopes } = useRole();
  const canAdminOrg = isPlatformSuperAdmin || isPlatformAdmin || isRecruiterAdmin(activeRecruiterOrgId);
  const needsOrgSelection =
    (isPlatformSuperAdmin || isPlatformAdmin) &&
    recruiterScopes.length === 0 &&
    !activeRecruiterOrgId;

  const [settings, setSettings] = useState({
    defaultWorkMode: 'REMOTE',
    autoCloseExpiredOpportunities: true,
    requireNoteOnRejection: false
  });
  const [loading, setLoading] = useState(() => !needsOrgSelection);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    if (needsOrgSelection) {
      return undefined;
    }
    let active = true;
    (async () => {
      try {
        const res = await recruiterAPI.getOrganization();
        if (active && res.success && res.data?.organization?.settings) {
          setSettings((prev) => ({ ...prev, ...res.data.organization.settings }));
        }
      } catch (err) {
        if (active) setError(err.message || 'Unable to load settings.');
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [activeRecruiterOrgId, needsOrgSelection]);

  const handleSave = async (e) => {
    e.preventDefault();
    setError('');
    setNotice('');
    try {
      await recruiterAPI.updateOrganization({ settings });
      setNotice('Organization workflow preferences saved.');
    } catch (err) {
      setError(err.message || 'Unable to save preferences.');
    }
  };

  if (loading) return <LoadingState message="Loading organization settings..." />;
  if (needsOrgSelection) {
    return (
      <div className="rec-shell-page">
        <div className="card" style={{ padding: '1.5rem' }}>
          <h2 style={{ margin: '0 0 0.4rem', fontSize: '1.05rem' }}>Select an Employer Organization</h2>
          <p style={{ margin: 0, color: 'var(--color-text-secondary)', fontSize: '0.88rem' }}>
            Use the Active Employer Organization selector in the top bar to view or update employer workflow preferences.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="rec-shell-page">
      <div className="adm-page-header">
        <div>
          <h1 className="adm-page-title">Recruiter Settings</h1>
          <p className="adm-page-sub">Default hiring preferences scoped to your active organization.</p>
        </div>
      </div>

      {error && <div className="alert-error">{error}</div>}
      {notice && <div className="alert-success">{notice}</div>}

      <form className="card" style={{ padding: '1.25rem', maxWidth: 640 }} onSubmit={handleSave}>
        <h2 style={{ margin: '0 0 0.85rem', fontSize: '1rem', display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
          <Settings size={17} />
          <span>Workflow Preferences</span>
        </h2>

        <div className="form-group" style={{ marginBottom: '0.85rem' }}>
          <label>Default Work Mode for New Opportunities</label>
          <select
            disabled={!canAdminOrg}
            value={settings.defaultWorkMode}
            onChange={(e) => setSettings((p) => ({ ...p, defaultWorkMode: e.target.value }))}
          >
            <option value="REMOTE">Remote</option>
            <option value="HYBRID">Hybrid</option>
            <option value="ON_SITE">On-Site</option>
          </select>
        </div>

        <div className="rec-switch-row">
          <div>
            <strong>Auto-close expired opportunities</strong>
            <div style={{ fontSize: '0.8rem', color: 'var(--color-text-muted)' }}>
              Prevent new submissions once the application deadline has passed.
            </div>
          </div>
          <input
            type="checkbox"
            disabled={!canAdminOrg}
            checked={settings.autoCloseExpiredOpportunities}
            onChange={(e) =>
              setSettings((p) => ({ ...p, autoCloseExpiredOpportunities: e.target.checked }))
            }
          />
        </div>

        <div className="rec-switch-row">
          <div>
            <strong>Require note on rejection decisions</strong>
            <div style={{ fontSize: '0.8rem', color: 'var(--color-text-muted)' }}>
              Prompt recruiters to log a brief status note when updating an application to Rejected.
            </div>
          </div>
          <input
            type="checkbox"
            disabled={!canAdminOrg}
            checked={settings.requireNoteOnRejection}
            onChange={(e) =>
              setSettings((p) => ({ ...p, requireNoteOnRejection: e.target.checked }))
            }
          />
        </div>

        {canAdminOrg && (
          <div style={{ marginTop: '1rem' }}>
            <button type="submit" className="btn btn-primary btn-sm">
              Save Preferences
            </button>
          </div>
        )}
      </form>
    </div>
  );
};

export default RecruiterSettingsPage;
