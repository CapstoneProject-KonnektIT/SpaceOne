import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Calendar, FileText } from 'lucide-react';
import { recruiterAPI } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import LoadingState from '../../components/ui/LoadingState';
import EmptyState from '../../components/ui/EmptyState';
import StatusBadge from '../../components/ui/StatusBadge';
import { formatDate, formatStatusLabel } from '../../utils/formatters';

const STATUS_ACTIONS = ['UNDER_REVIEW', 'SHORTLISTED', 'INTERVIEW', 'SELECTED', 'REJECTED'];

const RecruiterApplicationsPage = () => {
  const { activeRecruiterOrgId } = useAuth();
  const [applications, setApplications] = useState([]);
  const [opportunities, setOpportunities] = useState([]);
  const [filters, setFilters] = useState({ opportunityId: '', status: '', q: '' });
  const [selectedApp, setSelectedApp] = useState(null);
  const [statusUpdate, setStatusUpdate] = useState({
    status: 'UNDER_REVIEW',
    note: '',
    scheduledAt: '',
    mode: 'VIDEO',
    meetingLink: ''
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadData = async (nextFilters = filters) => {
    try {
      const [appRes, oppRes] = await Promise.all([
        recruiterAPI.listApplications(nextFilters),
        recruiterAPI.listOpportunities({ limit: 50 })
      ]);
      if (appRes.success) setApplications(appRes.data?.applications || []);
      if (oppRes.success) setOpportunities(oppRes.data?.opportunities || []);
    } catch (err) {
      setError(err.message || 'Unable to load applications.');
    }
  };

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [appRes, oppRes] = await Promise.all([
          recruiterAPI.listApplications({}),
          recruiterAPI.listOpportunities({ limit: 50 })
        ]);
        if (!active) return;
        if (appRes.success) setApplications(appRes.data?.applications || []);
        if (oppRes.success) setOpportunities(oppRes.data?.opportunities || []);
      } catch (err) {
        if (active) setError(err.message || 'Unable to load applications.');
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [activeRecruiterOrgId]);

  const handleOpenUpdate = (app) => {
    setSelectedApp(app);
    setStatusUpdate({
      status: app.status === 'SUBMITTED' ? 'UNDER_REVIEW' : app.status,
      note: '',
      scheduledAt: app.interviewDetails?.scheduledAt
        ? app.interviewDetails.scheduledAt.slice(0, 16)
        : '',
      mode: app.interviewDetails?.mode || 'VIDEO',
      meetingLink: app.interviewDetails?.meetingLink || ''
    });
  };

  const handleApplyStatus = async (e) => {
    e.preventDefault();
    if (!selectedApp) return;
    setError('');
    setNotice('');
    try {
      const body = {
        status: statusUpdate.status,
        note: statusUpdate.note
      };
      if (statusUpdate.status === 'INTERVIEW' || statusUpdate.scheduledAt) {
        body.interviewDetails = {
          scheduledAt: statusUpdate.scheduledAt || null,
          mode: statusUpdate.mode,
          meetingLink: statusUpdate.meetingLink
        };
      }
      await recruiterAPI.updateApplicationStatus(selectedApp.id, body);
      setNotice('Application updated and candidate notified.');
      setSelectedApp(null);
      await loadData(filters);
    } catch (err) {
      setError(err.message || 'Unable to update application status.');
    }
  };

  if (loading) return <LoadingState message="Loading organization applications..." />;

  return (
    <div className="rec-shell-page">
      <div className="adm-page-header">
        <div>
          <h1 className="adm-page-title">Applications</h1>
          <p className="adm-page-sub">Review candidate Career Passport snapshots, advance statuses, and schedule interviews.</p>
        </div>
      </div>

      {error && <div className="alert-error">{error}</div>}
      {notice && <div className="alert-success">{notice}</div>}

      <div className="rec-filter-bar">
        <input
          className="adm-input"
          style={{ flex: '1 1 200px' }}
          placeholder="Filter by candidate name or skill..."
          value={filters.q}
          onChange={(e) => {
            const next = { ...filters, q: e.target.value };
            setFilters(next);
            loadData(next);
          }}
        />
        <select
          className="adm-select"
          value={filters.opportunityId}
          onChange={(e) => {
            const next = { ...filters, opportunityId: e.target.value };
            setFilters(next);
            loadData(next);
          }}
        >
          <option value="">All Opportunities</option>
          {opportunities.map((o) => (
            <option key={o._id} value={o._id}>
              {o.title}
            </option>
          ))}
        </select>
        <select
          className="adm-select"
          value={filters.status}
          onChange={(e) => {
            const next = { ...filters, status: e.target.value };
            setFilters(next);
            loadData(next);
          }}
        >
          <option value="">All Statuses</option>
          <option value="SUBMITTED">Submitted</option>
          <option value="UNDER_REVIEW">Under Review</option>
          <option value="SHORTLISTED">Shortlisted</option>
          <option value="INTERVIEW">Interview</option>
          <option value="SELECTED">Selected</option>
          <option value="REJECTED">Rejected</option>
          <option value="WITHDRAWN">Withdrawn</option>
        </select>
      </div>

      {selectedApp && (
        <div className="card" style={{ padding: '1.25rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.85rem' }}>
            <h2 style={{ margin: 0, fontSize: '1.05rem' }}>
              Review: {selectedApp.candidate?.name} — {selectedApp.opportunity?.title}
            </h2>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => setSelectedApp(null)}>
              Close
            </button>
          </div>

          {selectedApp.coverNote && (
            <div style={{ padding: '0.75rem', borderRadius: 8, background: 'var(--color-surface-subtle)', marginBottom: '0.85rem', fontSize: '0.86rem' }}>
              <strong>Cover Note:</strong> {selectedApp.coverNote}
            </div>
          )}

          {Array.isArray(selectedApp.careerPassportSnapshot?.skills) && (
            <div className="rec-chip-row" style={{ marginBottom: '0.85rem' }}>
              {selectedApp.careerPassportSnapshot.skills.map((s) => (
                <span key={s} className="rec-chip">{s}</span>
              ))}
            </div>
          )}

          <form onSubmit={handleApplyStatus} style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            <div className="rec-grid-2">
              <div className="form-group">
                <label>Next Status</label>
                <select
                  value={statusUpdate.status}
                  onChange={(e) => setStatusUpdate((p) => ({ ...p, status: e.target.value }))}
                >
                  {STATUS_ACTIONS.map((st) => (
                    <option key={st} value={st}>
                      {formatStatusLabel(st)}
                    </option>
                  ))}
                </select>
              </div>
              <div className="form-group">
                <label>Status Update Note (Shared in Candidate Timeline)</label>
                <input
                  value={statusUpdate.note}
                  onChange={(e) => setStatusUpdate((p) => ({ ...p, note: e.target.value }))}
                  placeholder="Optional message for the applicant"
                />
              </div>
            </div>

            {statusUpdate.status === 'INTERVIEW' && (
              <div className="rec-grid-3">
                <div className="form-group">
                  <label><Calendar size={13} /> Interview Date &amp; Time</label>
                  <input
                    type="datetime-local"
                    value={statusUpdate.scheduledAt}
                    onChange={(e) => setStatusUpdate((p) => ({ ...p, scheduledAt: e.target.value }))}
                  />
                </div>
                <div className="form-group">
                  <label>Mode</label>
                  <select
                    value={statusUpdate.mode}
                    onChange={(e) => setStatusUpdate((p) => ({ ...p, mode: e.target.value }))}
                  >
                    <option value="VIDEO">Video</option>
                    <option value="PHONE">Phone</option>
                    <option value="IN_PERSON">In Person</option>
                    <option value="OTHER">Other</option>
                  </select>
                </div>
                <div className="form-group">
                  <label>Meeting Link / Location</label>
                  <input
                    value={statusUpdate.meetingLink}
                    onChange={(e) => setStatusUpdate((p) => ({ ...p, meetingLink: e.target.value }))}
                    placeholder="https://meet..."
                  />
                </div>
              </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
              <button type="submit" className="btn btn-primary btn-sm">
                Save Status Update
              </button>
            </div>
          </form>
        </div>
      )}

      {applications.length === 0 ? (
        <EmptyState
          title="No matching applications"
          description="Applications received across your published opportunities will appear here."
          icon={FileText}
        />
      ) : (
        <div className="adm-card">
          <div className="adm-table-wrap">
            <table className="adm-table">
              <thead>
                <tr>
                  <th>Candidate</th>
                  <th>Opportunity</th>
                  <th>Status</th>
                  <th>Applied</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {applications.map((app) => (
                  <tr key={app.id}>
                    <td>
                      <div style={{ fontWeight: 600 }}>{app.candidate?.name || 'Candidate'}</div>
                      <div style={{ fontSize: '0.76rem', color: 'var(--color-text-muted)' }}>
                        {(app.candidate?.skills || []).slice(0, 4).join(', ')}
                      </div>
                    </td>
                    <td>{app.opportunity?.title || 'Opportunity'}</td>
                    <td>
                      <StatusBadge status={app.status} label={formatStatusLabel(app.status)} />
                    </td>
                    <td>{formatDate(app.createdAt)}</td>
                    <td>
                      <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
                        {app.candidate?.id && (
                          <Link to={`/recruiter/talent/${app.candidate.id}`} className="adm-btn adm-btn-sm">
                            Profile
                          </Link>
                        )}
                        {app.status !== 'WITHDRAWN' && (
                          <button type="button" className="adm-btn adm-btn-sm adm-btn-primary" onClick={() => handleOpenUpdate(app)}>
                            Review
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
    </div>
  );
};

export default RecruiterApplicationsPage;
