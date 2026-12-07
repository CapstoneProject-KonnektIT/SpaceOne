import { useEffect, useState } from 'react';
import { Calendar, FileText, XCircle } from 'lucide-react';
import { recruitmentAPI } from '../../services/api';
import LoadingState from '../../components/ui/LoadingState';
import EmptyState from '../../components/ui/EmptyState';
import StatusBadge from '../../components/ui/StatusBadge';
import ConfirmDialog from '../../components/ui/ConfirmDialog';
import { formatDate, formatStatusLabel } from '../../utils/formatters';
import '../../styles/recruitment.css';

const MyApplicationsPage = () => {
  const [applications, setApplications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [withdrawTarget, setWithdrawTarget] = useState(null);

  const loadApplications = async () => {
    try {
      const res = await recruitmentAPI.listMyApplications({});
      if (res.success) setApplications(res.data?.applications || []);
    } catch (err) {
      setError(err.message || 'Unable to load applications.');
    }
  };

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await recruitmentAPI.listMyApplications({});
        if (active && res.success) setApplications(res.data?.applications || []);
      } catch (err) {
        if (active) setError(err.message || 'Unable to load your applications.');
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const handleConfirmWithdraw = async () => {
    if (!withdrawTarget) return;
    try {
      await recruitmentAPI.withdrawApplication(withdrawTarget.id);
      setWithdrawTarget(null);
      await loadApplications();
    } catch (err) {
      setError(err.message || 'Unable to withdraw application.');
    }
  };

  if (loading) return <LoadingState message="Loading your applications..." />;

  return (
    <div className="so-profile-shell" style={{ maxWidth: 1080 }}>
      <div className="adm-page-header">
        <div>
          <h1 className="adm-page-title">My Applications</h1>
          <p className="adm-page-sub">Track status timelines, interview details, and active submissions.</p>
        </div>
      </div>

      {error && <div className="alert-error">{error}</div>}

      {applications.length === 0 ? (
        <EmptyState
          title="No applications submitted yet"
          description="Explore Career Opportunities to apply using your Career Passport."
          icon={FileText}
        />
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          {applications.map((app) => {
            const canWithdraw = !['SELECTED', 'REJECTED', 'WITHDRAWN'].includes(app.status);
            return (
              <article key={app.id} className="card" style={{ padding: '1.25rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '0.75rem' }}>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', flexWrap: 'wrap' }}>
                      <h2 style={{ margin: 0, fontSize: '1.08rem' }}>
                        {app.opportunity?.title || 'Opportunity'}
                      </h2>
                      <StatusBadge status={app.status} label={formatStatusLabel(app.status)} />
                    </div>
                    <p style={{ margin: '0.2rem 0 0', fontSize: '0.85rem', color: 'var(--color-text-secondary)' }}>
                      {app.organization?.companyName || app.opportunity?.companyName || 'Organization'} • Applied {formatDate(app.createdAt)}
                      {app.resume?.fileName ? ` • Resume: ${app.resume.fileName}` : ''}
                    </p>
                  </div>

                  {canWithdraw && (
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      onClick={() => setWithdrawTarget(app)}
                    >
                      <XCircle size={14} />
                      <span>Withdraw</span>
                    </button>
                  )}
                </div>

                {['INTERVIEW', 'INTERVIEW_SCHEDULED'].includes(app.status) && app.interviewDetails?.scheduledAt && (
                  <div className="rec-banner" style={{ marginTop: '0.85rem' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                      <Calendar size={15} style={{ color: 'var(--color-primary)' }} />
                      <span>
                        <strong>Interview Scheduled:</strong>{' '}
                        {new Date(app.interviewDetails.scheduledAt).toLocaleString()} (
                        {formatStatusLabel(app.interviewDetails.mode || 'VIDEO')})
                      </span>
                      {app.interviewDetails.meetingLink && (
                        <a href={app.interviewDetails.meetingLink} target="_blank" rel="noopener noreferrer">
                          Join Link
                        </a>
                      )}
                    </div>
                  </div>
                )}

                {Array.isArray(app.statusHistory) && app.statusHistory.length > 0 && (
                  <div style={{ marginTop: '0.9rem' }}>
                    <div style={{ fontSize: '0.78rem', fontWeight: 700, textTransform: 'uppercase', color: 'var(--color-text-muted)', marginBottom: '0.45rem' }}>
                      Application Progress Timeline
                    </div>
                    <div className="rec-timeline">
                      {app.statusHistory.map((step, i) => (
                        <div key={`st-${i}`} className="rec-timeline-item">
                          <strong>{formatStatusLabel(step.status)}</strong>
                          {step.note ? ` — ${step.note}` : ''}
                          <span style={{ marginLeft: '0.45rem', fontSize: '0.75rem', color: 'var(--color-text-muted)' }}>
                            ({formatDate(step.changedAt)})
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(withdrawTarget)}
        title="Withdraw Application?"
        message={`Withdraw your application for "${withdrawTarget?.opportunity?.title || 'this opportunity'}"?`}
        confirmLabel="Withdraw Application"
        danger
        onConfirm={handleConfirmWithdraw}
        onCancel={() => setWithdrawTarget(null)}
      />
    </div>
  );
};

export default MyApplicationsPage;
