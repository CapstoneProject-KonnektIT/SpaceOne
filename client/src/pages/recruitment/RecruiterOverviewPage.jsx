import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Briefcase, FileText, Bookmark, Mail, Sparkles, ArrowRight } from 'lucide-react';
import { recruiterAPI } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import StatCard from '../../components/ui/StatCard';
import StatusBadge from '../../components/ui/StatusBadge';
import LoadingState from '../../components/ui/LoadingState';
import EmptyState from '../../components/ui/EmptyState';
import { formatDate, formatStatusLabel } from '../../utils/formatters';

const RecruiterOverviewPage = () => {
  const { activeInstitutionId, activeRecruiterOrgId } = useAuth();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await recruiterAPI.getOverview();
        if (active && res.success) {
          setData(res.data);
          setError('');
        }
      } catch (err) {
        if (active) setError(err.message || 'Unable to load recruiter overview.');
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [activeInstitutionId, activeRecruiterOrgId]);

  if (loading) return <LoadingState message="Loading organization recruitment overview..." />;

  if (error) {
    return (
      <div className="card" style={{ padding: '1.25rem' }}>
        <p className="alert-error" style={{ margin: 0 }}>{error}</p>
      </div>
    );
  }

  const stats = data?.stats || {};
  const pipelineStages = Object.entries(data?.pipelineStages || {});
  const totalPipelineCount = pipelineStages.reduce((sum, [, c]) => sum + c, 0);

  return (
    <div className="rec-shell-page">
      <div className="adm-page-header">
        <div>
          <h1 className="adm-page-title">
            {data?.organization?.companyName || 'Recruiter'} Overview
          </h1>
          <p className="adm-page-sub">
            Live hiring metrics, recent applications, and discoverable candidate activity.
          </p>
        </div>
        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
          <Link to="/recruiter/opportunities" className="btn btn-secondary btn-sm">
            Manage Opportunities
          </Link>
          <Link to="/recruiter/ai-search" className="btn btn-primary btn-sm">
            <Sparkles size={14} />
            <span>AI Talent Search</span>
          </Link>
        </div>
      </div>

      <div className="adm-stat-grid">
        <StatCard
          label="Active Opportunities"
          value={stats.activeOpportunities ?? 0}
          subtitle={`${stats.draftOpportunities ?? 0} drafts · ${stats.closedOpportunities ?? 0} closed`}
          icon={Briefcase}
        />
        <StatCard
          label="Applications"
          value={stats.totalApplications ?? 0}
          subtitle={`${stats.awaitingReviewApplications ?? 0} awaiting review`}
          icon={FileText}
        />
        <StatCard
          label="Interviews / Selected"
          value={stats.interviewsScheduled ?? 0}
          subtitle={`${stats.selectedCandidates ?? 0} selected · ${stats.shortlistedCandidates ?? 0} shortlisted`}
          icon={Bookmark}
        />
        <StatCard
          label="Pending Invitations"
          value={stats.pendingInvitations ?? 0}
          subtitle={`${stats.totalOpportunities ?? 0} total opportunities`}
          icon={Mail}
        />
      </div>

      {totalPipelineCount > 0 && (
        <div className="card" style={{ padding: '1rem 1.25rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
            <h2 style={{ margin: 0, fontSize: '0.96rem' }}>Talent Pipeline Distribution</h2>
            <Link to="/recruiter/pipeline" className="btn btn-secondary btn-sm">
              Open Pipeline
            </Link>
          </div>
          <div className="rec-chip-row">
            {pipelineStages.map(([stage, count]) => (
              <span key={stage} className="rec-chip">
                <strong>{formatStatusLabel(stage)}:</strong> {count}
              </span>
            ))}
          </div>
        </div>
      )}

      <div className="rec-grid-2">
        <section className="card" style={{ padding: '1.15rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.85rem' }}>
            <h2 style={{ margin: 0, fontSize: '1rem' }}>Recent Applications</h2>
            <Link to="/recruiter/applications" className="btn btn-secondary btn-sm">
              View All
            </Link>
          </div>
          {(data?.recentApplications || []).length === 0 ? (
            <EmptyState
              title="No applications yet"
              description="Published opportunities will appear here as candidates apply."
            />
          ) : (
            <div className="adm-table-wrap">
              <table className="adm-table">
                <thead>
                  <tr>
                    <th>Candidate</th>
                    <th>Opportunity</th>
                    <th>Status</th>
                    <th>Applied</th>
                  </tr>
                </thead>
                <tbody>
                  {data.recentApplications.map((app) => (
                    <tr key={app.id}>
                      <td>
                        <div style={{ fontWeight: 600 }}>{app.candidate?.name || 'Candidate'}</div>
                        <div style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)' }}>
                          {app.candidate?.headline || 'SpaceOne Learner'}
                        </div>
                      </td>
                      <td>{app.opportunity?.title || 'Opportunity'}</td>
                      <td>
                        <StatusBadge status={app.status} label={formatStatusLabel(app.status)} />
                      </td>
                      <td>{formatDate(app.createdAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="card" style={{ padding: '1.15rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.85rem' }}>
            <h2 style={{ margin: 0, fontSize: '1rem' }}>Recent Team Activity</h2>
          </div>
          {(data?.recentActivity || []).length === 0 ? (
            <EmptyState
              title="No activity recorded"
              description="Organization actions and stage changes are tracked here."
            />
          ) : (
            <div className="rec-timeline">
              {data.recentActivity.slice(0, 6).map((act) => (
                <div key={act._id} className="rec-timeline-item">
                  <div style={{ fontWeight: 500 }}>{act.summary}</div>
                  <div style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)' }}>
                    {formatDate(act.createdAt)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      <section className="card" style={{ padding: '1.15rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.85rem' }}>
          <h2 style={{ margin: 0, fontSize: '1rem' }}>Discoverable Candidate Recommendations</h2>
          <Link to="/recruiter/talent" className="btn btn-secondary btn-sm">
            Find Talent <ArrowRight size={14} />
          </Link>
        </div>
        {(data?.candidateRecommendations || []).length === 0 ? (
          <EmptyState
            title="No recommendations available yet"
            description="Verified organizations see discoverable candidates matching platform visibility consent."
          />
        ) : (
          <div className="rec-grid-3">
            {data.candidateRecommendations.map((c) => (
              <div key={c.id} className="rec-candidate-card">
                <div>
                  <div style={{ fontWeight: 600 }}>{c.name}</div>
                  <div style={{ fontSize: '0.8rem', color: 'var(--color-text-secondary)', marginTop: '0.2rem' }}>
                    {c.headline || 'Discoverable SpaceOne Talent'}
                  </div>
                  <div className="rec-chip-row" style={{ marginTop: '0.55rem' }}>
                    {(c.skills || []).slice(0, 4).map((sk) => (
                      <span key={sk} className="rec-chip">
                        {sk}
                      </span>
                    ))}
                  </div>
                </div>
                <Link to={`/recruiter/talent/${c.id}`} className="btn btn-secondary btn-sm">
                  View Profile
                </Link>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};

export default RecruiterOverviewPage;
