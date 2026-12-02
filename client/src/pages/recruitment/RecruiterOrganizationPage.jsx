import { useEffect, useState } from 'react';
import { Building2, ShieldCheck, UserPlus, Trash2 } from 'lucide-react';
import { recruiterAPI } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useRole } from '../../hooks/useRole';
import LoadingState from '../../components/ui/LoadingState';
import StatusBadge from '../../components/ui/StatusBadge';
import ConfirmDialog from '../../components/ui/ConfirmDialog';
import { formatDate, formatRoleLabel, formatStatusLabel } from '../../utils/formatters';

const RecruiterOrganizationPage = () => {
  const { activeRecruiterOrgId, refreshSession } = useAuth();
  const { isRecruiterAdmin } = useRole();
  const canAdminOrg = isRecruiterAdmin(activeRecruiterOrgId);

  const [org, setOrg] = useState(null);
  const [members, setMembers] = useState([]);
  const [verHistory, setVerHistory] = useState([]);
  const [orgForm, setOrgForm] = useState({});
  const [verForm, setVerForm] = useState({ businessEmailDomain: '', registrationNumber: '', notes: '' });
  const [inviteForm, setInviteForm] = useState({ email: '', role: 'RECRUITER' });
  const [removeTarget, setRemoveTarget] = useState(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadAll = async () => {
    const [orgRes, memRes, verRes] = await Promise.all([
      recruiterAPI.getOrganization(),
      recruiterAPI.listMembers(),
      recruiterAPI.getVerification()
    ]);
    if (orgRes.success && orgRes.data?.organization) {
      const o = orgRes.data.organization;
      setOrg(o);
      setOrgForm({
        companyName: o.companyName || '',
        industry: o.industry || '',
        website: o.website || '',
        headquarters: o.headquarters || '',
        organizationSize: o.organizationSize || '11-50',
        contactEmail: o.contactEmail || '',
        contactPhone: o.contactPhone || '',
        description: o.description || ''
      });
    }
    if (memRes.success) setMembers(memRes.data?.members || []);
    if (verRes.success) setVerHistory(verRes.data?.history || []);
  };

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        await loadAll();
      } catch (err) {
        if (active) setError(err.message || 'Unable to load organization workspace.');
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [activeRecruiterOrgId]);

  const handleSaveOrg = async (e) => {
    e.preventDefault();
    setError('');
    setNotice('');
    try {
      await recruiterAPI.updateOrganization(orgForm);
      await refreshSession();
      await loadAll();
      setNotice('Organization profile updated.');
    } catch (err) {
      setError(err.message || 'Unable to update organization.');
    }
  };

  const handleSubmitVerification = async (e) => {
    e.preventDefault();
    setError('');
    setNotice('');
    try {
      await recruiterAPI.submitVerification(verForm);
      setVerForm({ businessEmailDomain: '', registrationNumber: '', notes: '' });
      await loadAll();
      setNotice('Verification request submitted for Platform Admin review.');
    } catch (err) {
      setError(err.message || 'Unable to submit verification request.');
    }
  };

  const handleAddMember = async (e) => {
    e.preventDefault();
    setError('');
    setNotice('');
    try {
      await recruiterAPI.addMember(inviteForm);
      setInviteForm({ email: '', role: 'RECRUITER' });
      await loadAll();
      setNotice('Team member added.');
    } catch (err) {
      setError(err.message || 'Unable to add recruiter member.');
    }
  };

  const handleRemoveMember = async () => {
    if (!removeTarget) return;
    try {
      await recruiterAPI.removeMember(removeTarget.id);
      setRemoveTarget(null);
      await loadAll();
      setNotice('Team member removed.');
    } catch (err) {
      setError(err.message || 'Unable to remove team member.');
    }
  };

  if (loading) return <LoadingState message="Loading organization details..." />;

  return (
    <div className="rec-shell-page">
      <div className="adm-page-header">
        <div>
          <h1 className="adm-page-title">Organization &amp; Team</h1>
          <p className="adm-page-sub">Company profile, verification standing, and scoped recruiter members.</p>
        </div>
        {org && (
          <StatusBadge
            status={org.verificationStatus}
            label={`Verification: ${formatStatusLabel(org.verificationStatus)}`}
          />
        )}
      </div>

      {error && <div className="alert-error">{error}</div>}
      {notice && <div className="alert-success">{notice}</div>}

      <div className="rec-grid-2">
        <section className="card" style={{ padding: '1.25rem' }}>
          <h2 style={{ margin: '0 0 0.85rem', fontSize: '1rem', display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
            <Building2 size={17} />
            <span>Organization Profile</span>
          </h2>
          <form onSubmit={handleSaveOrg} style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            <div className="form-group">
              <label>Company Name</label>
              <input
                disabled={!canAdminOrg}
                value={orgForm.companyName || ''}
                onChange={(e) => setOrgForm((p) => ({ ...p, companyName: e.target.value }))}
              />
            </div>
            <div className="rec-grid-2">
              <div className="form-group">
                <label>Industry</label>
                <input
                  disabled={!canAdminOrg}
                  value={orgForm.industry || ''}
                  onChange={(e) => setOrgForm((p) => ({ ...p, industry: e.target.value }))}
                />
              </div>
              <div className="form-group">
                <label>Headquarters</label>
                <input
                  disabled={!canAdminOrg}
                  value={orgForm.headquarters || ''}
                  onChange={(e) => setOrgForm((p) => ({ ...p, headquarters: e.target.value }))}
                />
              </div>
            </div>
            <div className="form-group">
              <label>Website</label>
              <input
                disabled={!canAdminOrg}
                value={orgForm.website || ''}
                onChange={(e) => setOrgForm((p) => ({ ...p, website: e.target.value }))}
              />
            </div>
            <div className="form-group">
              <label>Description</label>
              <textarea
                rows={3}
                disabled={!canAdminOrg}
                value={orgForm.description || ''}
                onChange={(e) => setOrgForm((p) => ({ ...p, description: e.target.value }))}
              />
            </div>
            {canAdminOrg && (
              <button type="submit" className="btn btn-primary btn-sm" style={{ alignSelf: 'flex-end' }}>
                Save Organization Profile
              </button>
            )}
          </form>
        </section>

        <section className="card" style={{ padding: '1.25rem' }}>
          <h2 style={{ margin: '0 0 0.85rem', fontSize: '1rem', display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
            <ShieldCheck size={17} />
            <span>Verification Request History</span>
          </h2>

          {canAdminOrg && org?.verificationStatus !== 'VERIFIED' && (
            <form onSubmit={handleSubmitVerification} style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem', marginBottom: '1rem', paddingBottom: '1rem', borderBottom: '1px solid var(--color-border-subtle)' }}>
              <input
                className="adm-input"
                placeholder="Work email domain (e.g. company.com)"
                value={verForm.businessEmailDomain}
                onChange={(e) => setVerForm((p) => ({ ...p, businessEmailDomain: e.target.value }))}
              />
              <input
                className="adm-input"
                placeholder="Registration number (EIN / CIN)"
                value={verForm.registrationNumber}
                onChange={(e) => setVerForm((p) => ({ ...p, registrationNumber: e.target.value }))}
              />
              <input
                className="adm-input"
                placeholder="Verification notes or proof URLs"
                value={verForm.notes}
                onChange={(e) => setVerForm((p) => ({ ...p, notes: e.target.value }))}
              />
              <button type="submit" className="btn btn-primary btn-sm" style={{ alignSelf: 'flex-start' }}>
                Submit Verification Update
              </button>
            </form>
          )}

          <div className="rec-timeline">
            {verHistory.map((v) => (
              <div key={v._id} className="rec-timeline-item">
                <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                  <StatusBadge status={v.status} label={formatStatusLabel(v.status)} />
                  <span style={{ fontSize: '0.78rem', color: 'var(--color-text-muted)' }}>
                    {formatDate(v.createdAt)}
                  </span>
                </div>
                {v.reviewComment && (
                  <p style={{ margin: '0.25rem 0 0', fontSize: '0.82rem' }}>{v.reviewComment}</p>
                )}
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Team Members */}
      <section className="card" style={{ padding: '1.25rem' }}>
        <h2 style={{ margin: '0 0 0.85rem', fontSize: '1rem' }}>Recruiter Team Members</h2>

        {canAdminOrg && (
          <form onSubmit={handleAddMember} style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap', marginBottom: '1rem' }}>
            <input
              type="email"
              required
              className="adm-input"
              style={{ flex: '1 1 220px' }}
              placeholder="Existing SpaceOne user email..."
              value={inviteForm.email}
              onChange={(e) => setInviteForm((p) => ({ ...p, email: e.target.value }))}
            />
            <select
              className="adm-select"
              value={inviteForm.role}
              onChange={(e) => setInviteForm((p) => ({ ...p, role: e.target.value }))}
            >
              <option value="RECRUITER">Recruiter</option>
              <option value="RECRUITER_ADMIN">Recruiter Admin</option>
            </select>
            <button type="submit" className="btn btn-primary btn-sm">
              <UserPlus size={14} /> Add Member
            </button>
          </form>
        )}

        <div className="adm-table-wrap">
          <table className="adm-table">
            <thead>
              <tr>
                <th>Member</th>
                <th>Role</th>
                <th>Status</th>
                <th>Joined</th>
                {canAdminOrg && <th>Actions</th>}
              </tr>
            </thead>
            <tbody>
              {members.map((m) => (
                <tr key={m.id}>
                  <td>
                    <div style={{ fontWeight: 600 }}>{m.user?.name || 'User'}</div>
                    <div style={{ fontSize: '0.76rem', color: 'var(--color-text-muted)' }}>{m.user?.email}</div>
                  </td>
                  <td>{formatRoleLabel(m.role)}</td>
                  <td><StatusBadge status={m.status} label={formatStatusLabel(m.status)} /></td>
                  <td>{formatDate(m.joinedAt)}</td>
                  {canAdminOrg && (
                    <td>
                      <button
                        type="button"
                        className="adm-btn adm-btn-sm adm-btn-danger"
                        onClick={() => setRemoveTarget(m)}
                      >
                        <Trash2 size={13} /> Remove
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <ConfirmDialog
        open={Boolean(removeTarget)}
        title="Remove Team Member?"
        message={`Remove ${removeTarget?.user?.name || 'this member'} from your recruiter organization?`}
        confirmLabel="Remove Member"
        danger
        onConfirm={handleRemoveMember}
        onCancel={() => setRemoveTarget(null)}
      />
    </div>
  );
};

export default RecruiterOrganizationPage;
