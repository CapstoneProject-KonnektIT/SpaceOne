import { useEffect, useState } from 'react';
import { Eye, Lock, ShieldCheck } from 'lucide-react';
import { recruitmentAPI } from '../../services/api';
import LoadingState from '../../components/ui/LoadingState';
import StatusBadge from '../../components/ui/StatusBadge';
import { formatDate, formatStatusLabel } from '../../utils/formatters';
import '../../styles/recruitment.css';

const SHARING_SECTIONS = [
  { key: 'basicProfile', label: 'Basic Professional Profile', desc: 'Name, headline, bio, location, and work experience summary' },
  { key: 'education', label: 'Education & Institutions', desc: 'Degree history, graduation year, and verified institution affiliation' },
  { key: 'skills', label: 'Technical Skills', desc: 'Self-curated technical skills list used for matching' },
  { key: 'projects', label: 'Projects', desc: 'Project descriptions, tech stacks, and optional repository/demo links' },
  { key: 'achievements', label: 'Achievements', desc: 'Awards, hackathon placements, and recognition items' },
  { key: 'certifications', label: 'Certifications', desc: 'Verified credentials and external course certificates' },
  { key: 'codingActivity', label: 'Coding Arena Activity', desc: 'Count of solved SpaceOne problems (solutions & hidden tests never shared)' },
  { key: 'externalCodingLinks', label: 'External Coding Profile Links', desc: 'User-entered coding platform URLs without scraping' },
  { key: 'connectedProfiles', label: 'Connected Platform Summaries', desc: 'Synced GitHub/Codeforces/LinkedIn profiles marked visible to recruiters (private data & tokens never shared)' },
  { key: 'skillIntelligence', label: 'Verified Skill Intelligence Summary', desc: 'Evidence-backed skill strengths and provenance indicators (requires human review)' },
  { key: 'learningAchievements', label: 'Learning Progress', desc: 'Completed or active course titles (exam answers never shared)' },
  { key: 'contactInfo', label: 'Direct Contact Info (Requires Request Approval)', desc: 'Email & phone remain hidden unless enabled here AND you accept a contact request' }
];

const CareerVisibilityPage = () => {
  const [visibility, setVisibility] = useState(null);
  const [accessHistory, setAccessHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadData = async () => {
    const [visRes, histRes] = await Promise.all([
      recruitmentAPI.getMyVisibility(),
      recruitmentAPI.listMyAccessHistory({ limit: 20 })
    ]);
    if (visRes.success) setVisibility(visRes.data?.visibility || null);
    if (histRes.success) setAccessHistory(histRes.data?.entries || []);
  };

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        await loadData();
      } catch (err) {
        if (active) setError(err.message || 'Unable to load privacy preferences.');
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const handleSave = async (e) => {
    e.preventDefault();
    if (!visibility) return;
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const res = await recruitmentAPI.updateMyVisibility({
        discoverability: visibility.discoverability,
        sharing: visibility.sharing,
        opportunityNotificationsEnabled: visibility.opportunityNotificationsEnabled,
        preferredSkills: visibility.preferredSkills
      });
      if (res.success) {
        setVisibility(res.data?.visibility || visibility);
        setNotice('Career Profile privacy and sharing controls saved.');
      }
      const histRes = await recruitmentAPI.listMyAccessHistory({ limit: 20 });
      if (histRes.success) setAccessHistory(histRes.data?.entries || []);
    } catch (err) {
      setError(err.message || 'Unable to save privacy preferences.');
    } finally {
      setSaving(false);
    }
  };

  const handleRestoreOrg = async (orgId) => {
    try {
      const res = await recruitmentAPI.restoreOrgConsent(orgId);
      if (res.success) setVisibility(res.data?.visibility);
    } catch (err) {
      setError(err.message || 'Unable to restore access.');
    }
  };

  if (loading) return <LoadingState message="Loading Career Profile privacy settings..." />;

  return (
    <div className="so-profile-shell" style={{ maxWidth: 1020 }}>
      <div className="adm-page-header">
        <div>
          <h1 className="adm-page-title">Career Profile Visibility &amp; Consent</h1>
          <p className="adm-page-sub">
            Privacy defaults to Private. Control exactly how recruiters discover you and which Career Passport sections they may view.
          </p>
        </div>
        {visibility && (
          <StatusBadge
            status={visibility.discoverability}
            label={formatStatusLabel(visibility.discoverability)}
          />
        )}
      </div>

      {error && <div className="alert-error">{error}</div>}
      {notice && <div className="alert-success">{notice}</div>}

      <form onSubmit={handleSave} style={{ display: 'flex', flexDirection: 'column', gap: '1.15rem' }}>
        <section className="card" style={{ padding: '1.25rem' }}>
          <h2 style={{ margin: '0 0 0.75rem', fontSize: '1rem', display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
            <Eye size={17} />
            <span>Recruiter Discoverability Mode</span>
          </h2>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
            {[
              {
                value: 'PRIVATE',
                title: 'Private (Default)',
                desc: 'Hidden from all external recruiter searches. Only organizations you directly apply to receive your chosen application snapshot.'
              },
              {
                value: 'INSTITUTION_ONLY',
                title: 'Institution Only',
                desc: 'Visible only within your verified academic institution placement portals, never external marketplace recruiters.'
              },
              {
                value: 'RECRUITER_DISCOVERABLE',
                title: 'Recruiter Discoverable',
                desc: 'Verified recruiter organizations on SpaceOne can discover your profile and invite you to opportunities.'
              }
            ].map((opt) => (
              <label
                key={opt.value}
                style={{
                  display: 'flex',
                  gap: '0.75rem',
                  alignItems: 'flex-start',
                  padding: '0.75rem',
                  borderRadius: 8,
                  border:
                    visibility?.discoverability === opt.value
                      ? '1px solid var(--color-primary)'
                      : '1px solid var(--color-border)',
                  cursor: 'pointer'
                }}
              >
                <input
                  type="radio"
                  name="discoverability"
                  value={opt.value}
                  checked={visibility?.discoverability === opt.value}
                  onChange={() =>
                    setVisibility((v) => ({ ...v, discoverability: opt.value }))
                  }
                />
                <div>
                  <div style={{ fontWeight: 600 }}>{opt.title}</div>
                  <div style={{ fontSize: '0.82rem', color: 'var(--color-text-secondary)' }}>
                    {opt.desc}
                  </div>
                </div>
              </label>
            ))}
          </div>
        </section>

        <section className="card" style={{ padding: '1.25rem' }}>
          <h2 style={{ margin: '0 0 0.5rem', fontSize: '1rem', display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
            <Lock size={17} />
            <span>Section-Level Sharing Controls</span>
          </h2>
          {SHARING_SECTIONS.map((sec) => (
            <div key={sec.key} className="rec-switch-row">
              <div>
                <strong>{sec.label}</strong>
                <div style={{ fontSize: '0.8rem', color: 'var(--color-text-muted)' }}>
                  {sec.desc}
                </div>
              </div>
              <input
                type="checkbox"
                checked={Boolean(visibility?.sharing?.[sec.key])}
                onChange={(e) =>
                  setVisibility((v) => ({
                    ...v,
                    sharing: { ...(v?.sharing || {}), [sec.key]: e.target.checked }
                  }))
                }
                aria-label={sec.label}
              />
            </div>
          ))}

          <div className="rec-switch-row">
            <div>
              <strong>Opportunity Match Notifications</strong>
              <div style={{ fontSize: '0.8rem', color: 'var(--color-text-muted)' }}>
                Receive notifications when verified recruiters publish matching opportunities.
              </div>
            </div>
            <input
              type="checkbox"
              checked={Boolean(visibility?.opportunityNotificationsEnabled)}
              onChange={(e) =>
                setVisibility((v) => ({
                  ...v,
                  opportunityNotificationsEnabled: e.target.checked
                }))
              }
            />
          </div>

          <div style={{ marginTop: '1rem' }}>
            <button type="submit" className="btn btn-primary btn-sm" disabled={saving}>
              <ShieldCheck size={15} />
              <span>{saving ? 'Saving Consent Settings...' : 'Save Privacy Preferences'}</span>
            </button>
          </div>
        </section>
      </form>

      {(visibility?.revokedOrganizationIds || []).length > 0 && (
        <section className="card" style={{ padding: '1.25rem' }}>
          <h2 style={{ margin: '0 0 0.65rem', fontSize: '1rem' }}>Blocked / Revoked Organizations</h2>
          {visibility.revokedOrganizationIds.map((org) => (
            <div key={org._id || org} className="rec-switch-row">
              <span>{org.companyName || org}</span>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => handleRestoreOrg(org._id || org)}
              >
                Restore Access
              </button>
            </div>
          ))}
        </section>
      )}

      <section className="card" style={{ padding: '1.25rem' }}>
        <h2 style={{ margin: '0 0 0.75rem', fontSize: '1rem' }}>Profile Access &amp; Consent Audit Log</h2>
        {accessHistory.length === 0 ? (
          <p style={{ margin: 0, fontSize: '0.85rem', color: 'var(--color-text-muted)' }}>
            No recruiter views or consent events logged yet.
          </p>
        ) : (
          <div className="rec-timeline">
            {accessHistory.map((item) => (
              <div key={item._id} className="rec-timeline-item">
                <div>{item.summary}</div>
                <div style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)' }}>
                  {item.organizationId?.companyName ? `${item.organizationId.companyName} • ` : ''}
                  {formatDate(item.createdAt)}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};

export default CareerVisibilityPage;
