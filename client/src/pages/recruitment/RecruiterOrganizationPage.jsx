import { useEffect, useState } from 'react';
import { Building2, ShieldCheck, UserPlus, Trash2, Mail, XCircle } from 'lucide-react';
import { recruiterAPI } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useRole } from '../../hooks/useRole';
import { PERMISSIONS } from '../../constants/rbac';
import LoadingState from '../../components/ui/LoadingState';
import StatusBadge from '../../components/ui/StatusBadge';
import ConfirmDialog from '../../components/ui/ConfirmDialog';
import { formatDate, formatRoleLabel, formatStatusLabel } from '../../utils/formatters';

const ASSIGNABLE_TEAM_PERMS = [
  { id: PERMISSIONS.RECRUITMENT_CREATE, label: 'Create Opportunities' },
  { id: PERMISSIONS.RECRUITMENT_EDIT, label: 'Edit Opportunities' },
  { id: PERMISSIONS.RECRUITMENT_PUBLISH, label: 'Publish Opportunities' },
  { id: PERMISSIONS.RECRUITMENT_UNPUBLISH, label: 'Unpublish Opportunities' },
  { id: PERMISSIONS.RECRUITMENT_CLOSE, label: 'Close Opportunities' },
  { id: PERMISSIONS.RECRUITMENT_MANAGE_APPLICATIONS, label: 'Manage Applications' },
  { id: PERMISSIONS.RECRUITER_PIPELINE_MANAGE, label: 'Manage Pipeline' },
  { id: PERMISSIONS.RECRUITER_CANDIDATES_SEARCH, label: 'Search Candidates' }
];

const RecruiterOrganizationPage = () => {
  const { activeRecruiterOrgId, refreshSession } = useAuth();
  const { isRecruiterAdmin, isPlatformSuperAdmin, isPlatformAdmin, recruiterScopes } = useRole();
  const canAdminOrg = isPlatformSuperAdmin || isPlatformAdmin || isRecruiterAdmin(activeRecruiterOrgId);
  const needsOrgSelection =
    (isPlatformSuperAdmin || isPlatformAdmin) &&
    recruiterScopes.length === 0 &&
    !activeRecruiterOrgId;

  const [org, setOrg] = useState(null);
  const [members, setMembers] = useState([]);
  const [teamInvitations, setTeamInvitations] = useState([]);
  const [verHistory, setVerHistory] = useState([]);
  const [orgForm, setOrgForm] = useState({});
  const [verForm, setVerForm] = useState({ businessEmailDomain: '', registrationNumber: '', notes: '' });
  const [inviteForm, setInviteForm] = useState({ email: '', role: 'EMPLOYER_RECRUITER' });
  const [emailInviteForm, setEmailInviteForm] = useState({
    email: '',
    role: 'EMPLOYER_RECRUITER',
    assignedPermissions: [PERMISSIONS.RECRUITMENT_MANAGE_APPLICATIONS]
  });
  const [devInviteToken, setDevInviteToken] = useState('');
  const [removeTarget, setRemoveTarget] = useState(null);

  const [loading, setLoading] = useState(() => !needsOrgSelection);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadAll = async () => {
    const [orgRes, memRes, verRes, invRes] = await Promise.all([
      recruiterAPI.getOrganization(),
      recruiterAPI.listMembers(),
      recruiterAPI.getVerification(),
      recruiterAPI.listTeamInvitations().catch(() => ({ success: false }))
    ]);
    if (orgRes.success && orgRes.data?.organization) {
      const o = orgRes.data.organization;
      setOrg(o);
      setOrgForm({
        companyName: o.companyName || '',
        industry: o.industry || '',
        website: o.website || '',
        logoUrl: o.logoUrl || '',
        headquarters: o.headquarters || '',
        organizationSize: o.organizationSize || '11-50',
        contactEmail: o.contactEmail || '',
        contactPhone: o.contactPhone || '',
        description: o.description || ''
      });
    }
    if (memRes.success) setMembers(memRes.data?.members || []);
    if (verRes.success) setVerHistory(verRes.data?.history || []);
    if (invRes.success) setTeamInvitations(invRes.data?.invitations || []);
  };

  useEffect(() => {
    if (needsOrgSelection) {
      return undefined;
    }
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
  }, [activeRecruiterOrgId, needsOrgSelection]);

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
      setInviteForm({ email: '', role: 'EMPLOYER_RECRUITER' });
      await loadAll();
      setNotice('Team member added.');
    } catch (err) {
      setError(err.message || 'Unable to add recruiter member.');
    }
  };

  const handleSendTeamInvite = async (e) => {
    e.preventDefault();
    setError('');
    setNotice('');
    setDevInviteToken('');
    try {
      const res = await recruiterAPI.inviteTeamMember(emailInviteForm);
      setEmailInviteForm({
        email: '',
        role: 'EMPLOYER_RECRUITER',
        assignedPermissions: [PERMISSIONS.RECRUITMENT_MANAGE_APPLICATIONS]
      });
      if (res?.data?.devInviteToken) {
        setDevInviteToken(res.data.devInviteToken);
      }
      await loadAll();
      setNotice('Employer team invitation issued.');
    } catch (err) {
      setError(err.message || 'Unable to issue team invitation.');
    }
  };

  const handleRevokeTeamInvite = async (invitationId) => {
    setError('');
    setNotice('');
    try {
      await recruiterAPI.revokeTeamInvitation(invitationId);
      await loadAll();
      setNotice('Team invitation revoked.');
    } catch (err) {
      setError(err.message || 'Unable to revoke team invitation.');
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
  if (needsOrgSelection) {
    return (
      <div className="rec-shell-page">
        <div className="card" style={{ padding: '1.5rem' }}>
          <h2 style={{ margin: '0 0 0.4rem', fontSize: '1.05rem' }}>Select an Employer Organization</h2>
          <p style={{ margin: 0, color: 'var(--color-text-secondary)', fontSize: '0.88rem' }}>
            Use the Active Employer Organization selector in the top bar to inspect or manage a specific employer organization profile and team.
          </p>
        </div>
      </div>
    );
  }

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
            <div className="rec-grid-2">
              <div className="form-group">
                <label>Website</label>
                <input
                  disabled={!canAdminOrg}
                  value={orgForm.website || ''}
                  onChange={(e) => setOrgForm((p) => ({ ...p, website: e.target.value }))}
                />
              </div>
              <div className="form-group">
                <label>Company Logo URL</label>
                <input
                  disabled={!canAdminOrg}
                  value={orgForm.logoUrl || ''}
                  placeholder="https://company.com/logo.png"
                  onChange={(e) => setOrgForm((p) => ({ ...p, logoUrl: e.target.value }))}
                />
              </div>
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
              <option value="EMPLOYER_RECRUITER">Employer Recruiter</option>
              <option value="EMPLOYER_ADMIN">Employer Admin</option>
              <option value="EMPLOYER_VIEWER">Employer Viewer (Read Only)</option>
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

      {/* Email Team Invitations */}
      <section className="card" style={{ padding: '1.25rem' }}>
        <h2 style={{ margin: '0 0 0.85rem', fontSize: '1rem', display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
          <Mail size={17} />
          <span>Employer Team Invitations</span>
        </h2>

        {canAdminOrg && (
          <form onSubmit={handleSendTeamInvite} style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', marginBottom: '1rem', paddingBottom: '1rem', borderBottom: '1px solid var(--color-border-subtle)' }}>
            <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
              <input
                type="email"
                required
                className="adm-input"
                style={{ flex: '1 1 220px' }}
                placeholder="Colleague corporate email (e.g. hiring@company.com)"
                value={emailInviteForm.email}
                onChange={(e) => setEmailInviteForm((p) => ({ ...p, email: e.target.value }))}
              />
              <select
                className="adm-select"
                value={emailInviteForm.role}
                onChange={(e) => setEmailInviteForm((p) => ({ ...p, role: e.target.value }))}
              >
                <option value="EMPLOYER_RECRUITER">Employer Recruiter</option>
                <option value="EMPLOYER_ADMIN">Employer Admin</option>
                <option value="EMPLOYER_VIEWER">Employer Viewer (Read Only)</option>
              </select>
              <button type="submit" className="btn btn-primary btn-sm">
                <Mail size={14} /> Send Invite
              </button>
            </div>

            {emailInviteForm.role === 'EMPLOYER_RECRUITER' && (
              <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', fontSize: '0.8rem' }}>
                {ASSIGNABLE_TEAM_PERMS.map((perm) => {
                  const checked = emailInviteForm.assignedPermissions.includes(perm.id);
                  return (
                    <label key={perm.id} style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', cursor: 'pointer' }}>
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) =>
                          setEmailInviteForm((p) => ({
                            ...p,
                            assignedPermissions: e.target.checked
                              ? [...p.assignedPermissions, perm.id]
                              : p.assignedPermissions.filter((x) => x !== perm.id)
                          }))
                        }
                      />
                      <span>{perm.label}</span>
                    </label>
                  );
                })}
              </div>
            )}

            {devInviteToken && (
              <div className="alert-banner" style={{ fontSize: '0.82rem' }}>
                Invitation token (non-prod): <code>{devInviteToken}</code>
              </div>
            )}
          </form>
        )}

        {teamInvitations.length === 0 ? (
          <p style={{ margin: 0, fontSize: '0.86rem', color: 'var(--color-text-muted)' }}>
            No team invitations issued yet.
          </p>
        ) : (
          <div className="adm-table-wrap">
            <table className="adm-table">
              <thead>
                <tr>
                  <th>Invited Email</th>
                  <th>Role</th>
                  <th>Status</th>
                  <th>Expires</th>
                  {canAdminOrg && <th>Actions</th>}
                </tr>
              </thead>
              <tbody>
                {teamInvitations.map((inv) => (
                  <tr key={inv._id}>
                    <td>{inv.email}</td>
                    <td>{formatRoleLabel(inv.role)}</td>
                    <td><StatusBadge status={inv.status} label={formatStatusLabel(inv.status)} /></td>
                    <td>{formatDate(inv.expiresAt)}</td>
                    {canAdminOrg && (
                      <td>
                        {inv.status === 'PENDING' && (
                          <button
                            type="button"
                            className="adm-btn adm-btn-sm adm-btn-danger"
                            onClick={() => handleRevokeTeamInvite(inv._id)}
                          >
                            <XCircle size={13} /> Revoke
                          </button>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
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
