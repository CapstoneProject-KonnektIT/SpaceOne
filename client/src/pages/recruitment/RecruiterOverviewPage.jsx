import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Briefcase, FileText, Bookmark, Mail, Compass, ArrowRight, GraduationCap } from 'lucide-react';
import { recruiterAPI } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { usePermission } from '../../hooks/usePermission';
import { useRole } from '../../hooks/useRole';
import { PERMISSIONS } from '../../constants/rbac';
import StatCard from '../../components/ui/StatCard';
import StatusBadge from '../../components/ui/StatusBadge';
import LoadingState from '../../components/ui/LoadingState';
import EmptyState from '../../components/ui/EmptyState';
import { formatDate, formatStatusLabel } from '../../utils/formatters';

const RecruiterOverviewPage = () => {
  const { activeInstitutionId, activeRecruiterOrgId } = useAuth();
  const { hasPermission } = usePermission();
  const { isPlacementHead } = useRole();
  const showPlacementAnalytics = isPlacementHead(activeInstitutionId);
  const canManageOpps = hasPermission(PERMISSIONS.RECRUITMENT_VIEW, activeInstitutionId, activeRecruiterOrgId);
  const canAiSearch = hasPermission(PERMISSIONS.RECRUITER_AI_SEARCH, activeInstitutionId, activeRecruiterOrgId);
  const canPipeline =
    hasPermission(PERMISSIONS.RECRUITER_PIPELINE_MANAGE, activeInstitutionId, activeRecruiterOrgId) ||
    hasPermission(PERMISSIONS.RECRUITMENT_MANAGE_APPLICATIONS, activeInstitutionId, activeRecruiterOrgId);
  const canViewApps = hasPermission(PERMISSIONS.RECRUITMENT_VIEW_APPLICANTS, activeInstitutionId, activeRecruiterOrgId);
  const canFindTalent =
    hasPermission(PERMISSIONS.RECRUITER_CANDIDATES_SEARCH, activeInstitutionId, activeRecruiterOrgId) ||
    hasPermission(PERMISSIONS.CAREER_VIEW_TALENT_POOL, activeInstitutionId, activeRecruiterOrgId);
  const [data, setData] = useState(null);
  const [placementAnalytics, setPlacementAnalytics] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [res, placementRes] = await Promise.all([
          recruiterAPI.getOverview(),
          showPlacementAnalytics
            ? recruiterAPI
                .getPlacementAnalytics(
                  activeInstitutionId ? { institutionId: activeInstitutionId } : {}
                )
                .catch(() => null)
            : Promise.resolve(null)
        ]);
        if (!active) return;
        if (res.success) {
          setData(res.data);
          setError('');
        }
        if (placementRes?.success) {
          setPlacementAnalytics(placementRes.data || null);
        } else {
          setPlacementAnalytics(null);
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
  }, [activeInstitutionId, activeRecruiterOrgId, showPlacementAnalytics]);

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
          {canManageOpps && (
            <Link to="/recruiter/opportunities" className="btn btn-secondary btn-sm">
              Manage Opportunities
            </Link>
          )}
          {canAiSearch && (
            <Link to="/recruiter/ai-search" className="btn btn-primary btn-sm">
              <Compass size={15} strokeWidth={1.5} />
              <span>AI Talent Search</span>
            </Link>
          )}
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
            {canPipeline && (
              <Link to="/recruiter/pipeline" className="btn btn-secondary btn-sm">
                Open Pipeline
              </Link>
            )}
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
            {canViewApps && (
              <Link to="/recruiter/applications" className="btn btn-secondary btn-sm">
                View All
              </Link>
            )}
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
          {canFindTalent && (
            <Link to="/recruiter/talent" className="btn btn-secondary btn-sm">
              Find Talent <ArrowRight size={14} />
            </Link>
          )}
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

      {placementAnalytics && !placementAnalytics.requiresInstitutionSelection && (
        <section className="card" style={{ padding: '1.15rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
            <h2 style={{ margin: 0, fontSize: '1.02rem', display: 'inline-flex', alignItems: 'center', gap: '0.45rem' }}>
              <GraduationCap size={17} /> Campus Placement Analytics
            </h2>
            <Link to="/recruiter/talent" className="btn btn-secondary btn-sm">
              Open Campus Directory <ArrowRight size={14} />
            </Link>
          </div>

          <div className="adm-stat-grid">
            <StatCard
              label="Total Campus Students"
              value={placementAnalytics.summary?.totalStudents ?? 0}
              subtitle={`${placementAnalytics.summary?.inProcessStudents ?? 0} in active process`}
            />
            <StatCard
              label="Placed Students"
              value={placementAnalytics.summary?.placedStudents ?? 0}
              subtitle={`${placementAnalytics.summary?.totalOffers ?? 0} total offers`}
            />
            <StatCard
              label="Placement Rate"
              value={`${placementAnalytics.summary?.placementRatePercent ?? 0}%`}
              subtitle={`${placementAnalytics.summary?.participatingCompanies ?? 0} companies with applicants`}
            />
            <StatCard
              label="Unplaced Students"
              value={placementAnalytics.summary?.unplacedStudents ?? 0}
              subtitle={`${placementAnalytics.summary?.totalApplications ?? 0} total applications`}
            />
          </div>

          <div className="rec-grid-2">
            <div>
              <h3 style={{ margin: '0 0 0.5rem', fontSize: '0.92rem' }}>Department Placement Breakdown</h3>
              {(placementAnalytics.byDepartment || []).length === 0 ? (
                <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--color-text-muted)' }}>No student department data yet.</p>
              ) : (
                <div className="adm-table-wrap">
                  <table className="adm-table">
                    <thead>
                      <tr>
                        <th>Department</th>
                        <th>Placed / Total</th>
                        <th>Rate</th>
                      </tr>
                    </thead>
                    <tbody>
                      {placementAnalytics.byDepartment.map((dept) => (
                        <tr key={dept.code || dept.name}>
                          <td>{dept.name} ({dept.code})</td>
                          <td>{dept.placedStudents} / {dept.totalStudents}</td>
                          <td>{dept.placementRatePercent}%</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div>
              <h3 style={{ margin: '0 0 0.5rem', fontSize: '0.92rem' }}>Company Offers &amp; Hiring Activity</h3>
              {(placementAnalytics.companyOffers || []).length === 0 ? (
                <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--color-text-muted)' }}>No campus employer offers recorded yet.</p>
              ) : (
                <div className="adm-table-wrap">
                  <table className="adm-table">
                    <thead>
                      <tr>
                        <th>Company</th>
                        <th>Applications</th>
                        <th>Offers (Selected)</th>
                      </tr>
                    </thead>
                    <tbody>
                      {placementAnalytics.companyOffers.map((co) => (
                        <tr key={co.companyName}>
                          <td>{co.companyName}</td>
                          <td>{co.totalApplications}</td>
                          <td>{co.selectedCount}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>

          {(placementAnalytics.unplacedStudents || []).length > 0 && (
            <div>
              <h3 style={{ margin: '0 0 0.5rem', fontSize: '0.92rem' }}>
                Unplaced Students Follow-up ({placementAnalytics.unplacedStudents.length})
              </h3>
              <div className="adm-table-wrap">
                <table className="adm-table">
                  <thead>
                    <tr>
                      <th>Student</th>
                      <th>Department</th>
                      <th>Batch</th>
                      <th>Coding Solved</th>
                      <th>Applications</th>
                    </tr>
                  </thead>
                  <tbody>
                    {placementAnalytics.unplacedStudents.slice(0, 10).map((st) => (
                      <tr key={st.id}>
                        <td>
                          <Link to={`/recruiter/talent/${st.id}`}>{st.name}</Link>
                          <div style={{ fontSize: '0.74rem', color: 'var(--color-text-muted)' }}>{st.email}</div>
                        </td>
                        <td>{st.department ? `${st.department.name} (${st.department.code})` : '—'}</td>
                        <td>{st.batch || st.graduationYear || '—'}</td>
                        <td>{st.codingSolved ?? 0}</td>
                        <td>{st.applicationsCount ?? 0}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </section>
      )}
    </div>
  );
};

export default RecruiterOverviewPage;
