import { useEffect, useState } from 'react';
import { Briefcase, Plus, Eye, CheckCircle2, Archive, XCircle } from 'lucide-react';
import { recruiterAPI } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import LoadingState from '../../components/ui/LoadingState';
import EmptyState from '../../components/ui/EmptyState';
import StatusBadge from '../../components/ui/StatusBadge';
import ConfirmDialog from '../../components/ui/ConfirmDialog';
import { formatDate, formatStatusLabel } from '../../utils/formatters';

const BLANK_OPP = {
  title: '',
  opportunityType: 'INTERNSHIP',
  location: 'Remote',
  workMode: 'REMOTE',
  openings: 1,
  requiredSkillsText: '',
  preferredSkillsText: '',
  educationRequirement: '',
  experienceRequirement: '',
  eligibilityCriteria: '',
  description: '',
  responsibilitiesText: '',
  applicationInstructions: '',
  applicationDeadline: '',
  compVisible: false,
  compMin: '',
  compMax: '',
  compCurrency: 'USD'
};

const RecruiterOpportunitiesPage = () => {
  const { activeRecruiterOrgId } = useAuth();
  const [opportunities, setOpportunities] = useState([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [editingId, setEditingId] = useState(null);
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState(BLANK_OPP);
  const [previewOpp, setPreviewOpp] = useState(null);
  const [confirmAction, setConfirmAction] = useState(null);

  const loadList = async (status = statusFilter) => {
    try {
      const res = await recruiterAPI.listOpportunities({ status });
      if (res.success) setOpportunities(res.data?.opportunities || []);
    } catch (err) {
      setError(err.message || 'Unable to load opportunities.');
    }
  };

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await recruiterAPI.listOpportunities({});
        if (active && res.success) {
          setOpportunities(res.data?.opportunities || []);
        }
      } catch (err) {
        if (active) setError(err.message || 'Unable to load opportunities.');
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [activeRecruiterOrgId]);

  const openCreateForm = () => {
    setEditingId(null);
    setForm(BLANK_OPP);
    setFormOpen(true);
  };

  const openEditForm = (opp) => {
    setEditingId(opp._id);
    setForm({
      title: opp.title || '',
      opportunityType: opp.opportunityType || 'INTERNSHIP',
      location: opp.location || '',
      workMode: opp.workMode || 'REMOTE',
      openings: opp.openings || 1,
      requiredSkillsText: (opp.requiredSkills || []).join(', '),
      preferredSkillsText: (opp.preferredSkills || []).join(', '),
      educationRequirement: opp.educationRequirement || '',
      experienceRequirement: opp.experienceRequirement || '',
      eligibilityCriteria: opp.eligibilityCriteria || '',
      description: opp.description || '',
      responsibilitiesText: (opp.responsibilities || []).join('\n'),
      applicationInstructions: opp.applicationInstructions || '',
      applicationDeadline: opp.applicationDeadline ? opp.applicationDeadline.slice(0, 10) : '',
      compVisible: Boolean(opp.compensation?.visible),
      compMin: opp.compensation?.min ?? '',
      compMax: opp.compensation?.max ?? '',
      compCurrency: opp.compensation?.currency || 'USD'
    });
    setFormOpen(true);
  };

  const handleSaveForm = async (e) => {
    e.preventDefault();
    setError('');
    setNotice('');
    const payload = {
      title: form.title,
      opportunityType: form.opportunityType,
      location: form.location,
      workMode: form.workMode,
      openings: Number(form.openings) || 1,
      requiredSkills: form.requiredSkillsText.split(',').map((s) => s.trim()).filter(Boolean),
      preferredSkills: form.preferredSkillsText.split(',').map((s) => s.trim()).filter(Boolean),
      educationRequirement: form.educationRequirement,
      experienceRequirement: form.experienceRequirement,
      eligibilityCriteria: form.eligibilityCriteria,
      description: form.description,
      responsibilities: form.responsibilitiesText.split('\n').map((s) => s.trim()).filter(Boolean),
      applicationInstructions: form.applicationInstructions,
      applicationDeadline: form.applicationDeadline || null,
      compensation: {
        visible: form.compVisible,
        min: form.compMin === '' ? null : Number(form.compMin),
        max: form.compMax === '' ? null : Number(form.compMax),
        currency: form.compCurrency
      }
    };

    try {
      if (editingId) {
        await recruiterAPI.updateOpportunity(editingId, payload);
        setNotice('Opportunity updated.');
      } else {
        await recruiterAPI.createOpportunity(payload);
        setNotice('Draft opportunity created.');
      }
      setFormOpen(false);
      await loadList(statusFilter);
    } catch (err) {
      setError(err.message || 'Unable to save opportunity.');
    }
  };

  const handlePublish = async (oppId) => {
    setError('');
    setNotice('');
    try {
      await recruiterAPI.publishOpportunity(oppId);
      setNotice('Opportunity publish request processed.');
      await loadList(statusFilter);
    } catch (err) {
      setError(err.message || 'Unable to publish opportunity.');
    }
  };

  const handleConfirmTransition = async () => {
    if (!confirmAction) return;
    try {
      if (confirmAction.type === 'close') {
        await recruiterAPI.closeOpportunity(confirmAction.opp._id);
      } else if (confirmAction.type === 'archive') {
        await recruiterAPI.archiveOpportunity(confirmAction.opp._id);
      }
      setConfirmAction(null);
      await loadList(statusFilter);
    } catch (err) {
      setError(err.message || 'Action failed.');
    }
  };

  if (loading) return <LoadingState message="Loading organization opportunities..." />;

  return (
    <div className="rec-shell-page">
      <div className="adm-page-header">
        <div>
          <h1 className="adm-page-title">Opportunities</h1>
          <p className="adm-page-sub">Create, preview, publish, and manage jobs and internships for your organization.</p>
        </div>
        <button type="button" className="btn btn-primary btn-sm" onClick={openCreateForm}>
          <Plus size={14} />
          <span>New Opportunity</span>
        </button>
      </div>

      {error && <div className="alert-error">{error}</div>}
      {notice && <div className="alert-success">{notice}</div>}

      <div className="adm-toolbar">
        <select
          className="adm-select"
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            loadList(e.target.value);
          }}
        >
          <option value="">All Statuses</option>
          <option value="DRAFT">Draft</option>
          <option value="PENDING_APPROVAL">Pending Approval</option>
          <option value="PUBLISHED">Published</option>
          <option value="CLOSED">Closed</option>
          <option value="ARCHIVED">Archived</option>
        </select>
      </div>

      {formOpen && (
        <div className="card" style={{ padding: '1.25rem' }}>
          <h2 style={{ margin: '0 0 1rem', fontSize: '1.05rem' }}>
            {editingId ? 'Edit Opportunity' : 'Create Opportunity'}
          </h2>
          <form onSubmit={handleSaveForm} style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
            <div className="rec-grid-2">
              <div className="form-group">
                <label>Title *</label>
                <input required value={form.title} onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))} />
              </div>
              <div className="form-group">
                <label>Opportunity Type</label>
                <select value={form.opportunityType} onChange={(e) => setForm((p) => ({ ...p, opportunityType: e.target.value }))}>
                  <option value="INTERNSHIP">Internship</option>
                  <option value="FULL_TIME">Full Time</option>
                  <option value="PART_TIME">Part Time</option>
                  <option value="CONTRACT">Contract</option>
                  <option value="APPRENTICESHIP">Apprenticeship</option>
                  <option value="GRADUATE_PROGRAM">Graduate Program</option>
                  <option value="OTHER">Other</option>
                </select>
              </div>
            </div>

            <div className="rec-grid-3">
              <div className="form-group">
                <label>Work Mode</label>
                <select value={form.workMode} onChange={(e) => setForm((p) => ({ ...p, workMode: e.target.value }))}>
                  <option value="REMOTE">Remote</option>
                  <option value="HYBRID">Hybrid</option>
                  <option value="ON_SITE">On-Site</option>
                </select>
              </div>
              <div className="form-group">
                <label>Location</label>
                <input value={form.location} onChange={(e) => setForm((p) => ({ ...p, location: e.target.value }))} />
              </div>
              <div className="form-group">
                <label>Openings</label>
                <input type="number" min="1" value={form.openings} onChange={(e) => setForm((p) => ({ ...p, openings: e.target.value }))} />
              </div>
            </div>

            <div className="rec-grid-2">
              <div className="form-group">
                <label>Required Skills (comma-separated)</label>
                <input value={form.requiredSkillsText} onChange={(e) => setForm((p) => ({ ...p, requiredSkillsText: e.target.value }))} placeholder="Java, Spring Boot, PostgreSQL" />
              </div>
              <div className="form-group">
                <label>Preferred Skills (comma-separated)</label>
                <input value={form.preferredSkillsText} onChange={(e) => setForm((p) => ({ ...p, preferredSkillsText: e.target.value }))} />
              </div>
            </div>

            <div className="form-group">
              <label>Description *</label>
              <textarea required rows={3} value={form.description} onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))} />
            </div>

            <div className="rec-grid-2">
              <div className="form-group">
                <label>Eligibility Criteria</label>
                <input value={form.eligibilityCriteria} onChange={(e) => setForm((p) => ({ ...p, eligibilityCriteria: e.target.value }))} />
              </div>
              <div className="form-group">
                <label>Application Deadline</label>
                <input type="date" value={form.applicationDeadline} onChange={(e) => setForm((p) => ({ ...p, applicationDeadline: e.target.value }))} />
              </div>
            </div>

            <div style={{ display: 'flex', gap: '0.5rem', justifyContent: 'flex-end' }}>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setFormOpen(false)}>
                Cancel
              </button>
              <button type="submit" className="btn btn-primary btn-sm">
                Save Opportunity
              </button>
            </div>
          </form>
        </div>
      )}

      {previewOpp && (
        <div className="card" style={{ padding: '1.15rem', background: 'var(--color-surface-subtle)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.6rem' }}>
            <h3 style={{ margin: 0 }}>{previewOpp.title} (Preview)</h3>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => setPreviewOpp(null)}>
              Close Preview
            </button>
          </div>
          <p style={{ fontSize: '0.86rem', color: 'var(--color-text-secondary)' }}>{previewOpp.description}</p>
          <div className="rec-chip-row">
            {(previewOpp.requiredSkills || []).map((s) => (
              <span key={s} className="rec-chip">{s}</span>
            ))}
          </div>
        </div>
      )}

      {opportunities.length === 0 ? (
        <EmptyState
          title="No opportunities yet"
          description="Create your first job or internship listing to attract applicants."
          icon={Briefcase}
        />
      ) : (
        <div className="adm-card">
          <div className="adm-table-wrap">
            <table className="adm-table">
              <thead>
                <tr>
                  <th>Role</th>
                  <th>Type / Mode</th>
                  <th>Status</th>
                  <th>Applicants</th>
                  <th>Created</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {opportunities.map((opp) => (
                  <tr key={opp._id}>
                    <td>
                      <strong>{opp.title}</strong>
                      <div style={{ fontSize: '0.76rem', color: 'var(--color-text-muted)' }}>
                        {opp.location || 'Remote'} • {opp.openings || 1} opening(s)
                      </div>
                    </td>
                    <td>
                      {formatStatusLabel(opp.opportunityType)} • {formatStatusLabel(opp.workMode)}
                    </td>
                    <td>
                      <StatusBadge status={opp.status} label={formatStatusLabel(opp.status)} />
                    </td>
                    <td>{opp.applicantCount ?? 0}</td>
                    <td>{formatDate(opp.createdAt)}</td>
                    <td>
                      <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
                        <button type="button" className="adm-btn adm-btn-sm" onClick={() => setPreviewOpp(opp)}>
                          <Eye size={13} /> Preview
                        </button>
                        <button type="button" className="adm-btn adm-btn-sm" onClick={() => openEditForm(opp)}>
                          Edit
                        </button>
                        {opp.status === 'DRAFT' && (
                          <button type="button" className="adm-btn adm-btn-sm adm-btn-primary" onClick={() => handlePublish(opp._id)}>
                            <CheckCircle2 size={13} /> Publish
                          </button>
                        )}
                        {opp.status === 'PUBLISHED' && (
                          <button type="button" className="adm-btn adm-btn-sm" onClick={() => setConfirmAction({ type: 'close', opp })}>
                            <XCircle size={13} /> Close
                          </button>
                        )}
                        {opp.status !== 'ARCHIVED' && (
                          <button type="button" className="adm-btn adm-btn-sm" onClick={() => setConfirmAction({ type: 'archive', opp })}>
                            <Archive size={13} /> Archive
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(confirmAction)}
        title={`${confirmAction?.type === 'close' ? 'Close' : 'Archive'} Opportunity?`}
        message={`Update "${confirmAction?.opp?.title || 'this listing'}" status?`}
        confirmLabel={confirmAction?.type === 'close' ? 'Close Listing' : 'Archive'}
        danger={confirmAction?.type === 'archive'}
        onConfirm={handleConfirmTransition}
        onCancel={() => setConfirmAction(null)}
      />
    </div>
  );
};

export default RecruiterOpportunitiesPage;
