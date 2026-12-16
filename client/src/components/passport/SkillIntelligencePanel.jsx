import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  BookOpen,
  Code2,
  ExternalLink,
  History,
  RefreshCw,
  Compass,
  TrendingUp
} from 'lucide-react';
import StatusBadge from '../ui/StatusBadge';
import EmptyState from '../ui/EmptyState';
import { formatDate } from '../../utils/formatters';
import { isSafeExternalUrl } from '../../utils/codingProfileLinks';

const SkillIntelligencePanel = ({
  analysis,
  history = [],
  reanalysisStatus,
  analyzing = false,
  onRunAnalysis,
  onGenerateRoadmap
}) => {
  const rec = analysis?.recommendations || {};
  const comparison = analysis?.progressComparison || null;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      {/* Action & Continuous Reanalysis Banner */}
      <section className="card" style={{ padding: '1.25rem 1.4rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '0.85rem' }}>
          <div style={{ maxWidth: 680 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
              <Compass size={16} strokeWidth={1.5} style={{ color: 'var(--color-text-secondary)' }} />
              <h2 className="dash-panel-title" style={{ margin: 0 }}>AI Skill Intelligence</h2>
              {analysis && (
                <StatusBadge
                  status="ACTIVE"
                  label={`v${analysis.analysisVersion} • Confidence: ${analysis.confidence || 'LOW'}`}
                />
              )}
              {reanalysisStatus?.recommended && (
                <StatusBadge status="PENDING" label="New Evidence Available" />
              )}
            </div>
            <p style={{ margin: '0.35rem 0 0', fontSize: '0.84rem', color: 'var(--color-text-secondary)', lineHeight: 1.55 }}>
              {analysis?.summary ||
                'Run an on-demand analysis combining your connected GitHub, Codeforces, SpaceOne Coding Arena, courses, and professional profile.'}
            </p>
          </div>
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              disabled={analyzing}
              onClick={() => onRunAnalysis('MANUAL_REQUEST')}
            >
              <RefreshCw size={14} />
              <span>{analyzing ? 'Analyzing...' : analysis ? 'Re-run Analysis' : 'Generate Skill Analysis'}</span>
            </button>
            {analysis && (
              <button type="button" className="btn btn-outline btn-sm" onClick={onGenerateRoadmap}>
                Build Roadmap from Gaps
              </button>
            )}
          </div>
        </div>

        {reanalysisStatus?.recommended && (
          <div style={{ marginTop: '0.75rem', fontSize: '0.8rem', color: 'var(--color-text-secondary)' }}>
            New activity detected ({reanalysisStatus.reasons.join(', ')}) — click Re-run Analysis to refresh your skill profile.
          </div>
        )}
      </section>

      {!analysis ? (
        <EmptyState
          icon={Compass}
          title="No skill analysis generated yet"
          description="Connect your coding profiles or complete Coding Arena challenges, then run Skill Analysis on demand."
        />
      ) : (
        <>
          {/* Progress Over Time */}
          {comparison && (
            <section className="card" style={{ padding: '1.1rem 1.25rem', background: 'var(--color-surface-subtle)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', marginBottom: '0.45rem', fontSize: '0.88rem', fontWeight: 600 }}>
                <TrendingUp size={15} />
                <span>Progress Since v{comparison.comparedAgainstVersion} ({formatDate(comparison.comparedAgainstDate)})</span>
              </div>
              <div style={{ fontSize: '0.82rem', color: 'var(--color-text-secondary)', display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
                <div>
                  <strong>Newly demonstrated skills:</strong>{' '}
                  {comparison.newlyDemonstratedSkills?.length > 0 ? comparison.newlyDemonstratedSkills.join(', ') : 'None yet'}
                </div>
                <div>
                  <strong>Resolved gaps:</strong>{' '}
                  {comparison.resolvedGaps?.length > 0 ? comparison.resolvedGaps.join(', ') : 'Ongoing'}
                </div>
              </div>
            </section>
          )}

          {/* Demonstrated Strengths & Improvement Areas */}
          <div className="rec-grid-2">
            <section className="card" style={{ padding: '1.2rem' }}>
              <h3 style={{ margin: '0 0 0.7rem', fontSize: '0.94rem' }}>Demonstrated Strengths</h3>
              {(analysis.strengths || []).length === 0 ? (
                <p style={{ margin: 0, fontSize: '0.83rem', color: 'var(--color-text-secondary)' }}>
                  No strong evidence-backed skills detected yet.
                </p>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
                  {analysis.strengths.map((st, idx) => (
                    <div key={`st-${idx}`} style={{ paddingBottom: '0.55rem', borderBottom: '1px solid var(--color-border-subtle)' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.4rem' }}>
                        <strong style={{ fontSize: '0.88rem' }}>{st.skill}</strong>
                        <StatusBadge status="ACTIVE" label={`${st.category} • ${st.confidence}`} />
                      </div>
                      <p style={{ margin: '0.25rem 0 0', fontSize: '0.8rem', color: 'var(--color-text-secondary)' }}>
                        {st.evidence}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="card" style={{ padding: '1.2rem' }}>
              <h3 style={{ margin: '0 0 0.7rem', fontSize: '0.94rem' }}>Skills Requiring Improvement</h3>
              {(analysis.improvementAreas || []).length === 0 ? (
                <p style={{ margin: 0, fontSize: '0.83rem', color: 'var(--color-text-secondary)' }}>
                  No specific gaps flagged right now.
                </p>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.7rem' }}>
                  {analysis.improvementAreas.map((gap, idx) => (
                    <div key={`gap-${idx}`} style={{ paddingBottom: '0.55rem', borderBottom: '1px solid var(--color-border-subtle)' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.4rem' }}>
                        <strong style={{ fontSize: '0.88rem' }}>{gap.skill}</strong>
                        <StatusBadge status="PENDING" label={`${gap.confidence} confidence`} />
                      </div>
                      <div style={{ fontSize: '0.8rem', color: 'var(--color-text-secondary)', marginTop: '0.25rem' }}>
                        <div>{gap.observation}</div>
                        <div style={{ marginTop: '0.2rem' }}>
                          <strong>Evidence ({gap.sourcePlatform}):</strong> {gap.evidence}
                        </div>
                        {gap.recommendedAction && (
                          <div style={{ marginTop: '0.2rem', color: 'var(--color-text-primary)' }}>
                            <strong>Next Action:</strong> {gap.recommendedAction}
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>

          {/* Grounded Recommendations */}
          <div className="rec-grid-2">
            <section className="card" style={{ padding: '1.2rem' }}>
              <h3 style={{ margin: '0 0 0.65rem', fontSize: '0.92rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                <BookOpen size={15} />
                <span>Recommended SpaceOne Courses</span>
              </h3>
              {(rec.spaceoneCourses || []).length === 0 ? (
                <p style={{ margin: 0, fontSize: '0.82rem', color: 'var(--color-text-secondary)' }}>
                  Browse the <Link to="/courses">SpaceOne course catalog</Link> for more tracks.
                </p>
              ) : (
                rec.spaceoneCourses.map((c) => (
                  <div key={c.courseId} style={{ padding: '0.45rem 0', borderBottom: '1px solid var(--color-border-subtle)' }}>
                    <Link to={`/courses/${c.courseId}`} style={{ fontWeight: 600, fontSize: '0.86rem' }}>
                      {c.title}
                    </Link>
                    <div style={{ fontSize: '0.78rem', color: 'var(--color-text-secondary)' }}>
                      {c.deterministicReason}
                    </div>
                  </div>
                ))
              )}
            </section>

            <section className="card" style={{ padding: '1.2rem' }}>
              <h3 style={{ margin: '0 0 0.65rem', fontSize: '0.92rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                <Code2 size={15} />
                <span>Recommended Coding Challenges &amp; Projects</span>
              </h3>
              {(rec.codingChallenges || []).map((ch) => (
                <div key={ch.problemId} style={{ padding: '0.45rem 0', borderBottom: '1px solid var(--color-border-subtle)' }}>
                  <Link to={ch.url} style={{ fontWeight: 600, fontSize: '0.86rem' }}>
                    {ch.title} ({ch.difficulty})
                  </Link>
                  <div style={{ fontSize: '0.78rem', color: 'var(--color-text-secondary)' }}>{ch.reason}</div>
                </div>
              ))}
              {(rec.projects || []).length > 0 && (
                <div style={{ marginTop: '0.6rem', fontSize: '0.81rem' }}>
                  <strong>Suggested Projects:</strong>
                  <ul style={{ margin: '0.3rem 0 0', paddingLeft: '1.1rem', color: 'var(--color-text-secondary)' }}>
                    {rec.projects.map((p, idx) => (
                      <li key={`proj-${idx}`}>{p}</li>
                    ))}
                  </ul>
                </div>
              )}
            </section>
          </div>

          {/* External Resources & Insufficient Evidence */}
          {(rec.externalResources || []).length > 0 && (
            <section className="card" style={{ padding: '1.15rem' }}>
              <h3 style={{ margin: '0 0 0.55rem', fontSize: '0.9rem' }}>Verified External Learning Resources</h3>
              <div className="rec-grid-2">
                {rec.externalResources.map((ext) => (
                  <div key={ext.id} style={{ fontSize: '0.82rem' }}>
                    {isSafeExternalUrl(ext.url) && (
                      <a href={ext.url} target="_blank" rel="noopener noreferrer" style={{ fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
                        <span>{ext.title} ({ext.platform})</span>
                        <ExternalLink size={12} />
                      </a>
                    )}
                    <div style={{ color: 'var(--color-text-secondary)', fontSize: '0.77rem' }}>{ext.reason}</div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Limitations & Insufficient Evidence */}
          <section className="card" style={{ padding: '1rem 1.2rem', background: 'var(--color-surface-subtle)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontWeight: 600, fontSize: '0.84rem', marginBottom: '0.35rem' }}>
              <AlertTriangle size={14} />
              <span>Evidence Scope &amp; Limitations</span>
            </div>
            {(analysis.insufficientEvidence || []).length > 0 && (
              <div style={{ fontSize: '0.8rem', color: 'var(--color-text-secondary)', marginBottom: '0.35rem' }}>
                Insufficient evidence recorded for: {analysis.insufficientEvidence.map((i) => i.skill).join(', ')}.
              </div>
            )}
            <ul style={{ margin: 0, paddingLeft: '1.1rem', fontSize: '0.78rem', color: 'var(--color-text-secondary)' }}>
              {(analysis.limitations || []).map((lim, i) => (
                <li key={`lim-${i}`}>{lim}</li>
              ))}
            </ul>
          </section>

          {history.length > 1 && (
            <section className="card" style={{ padding: '1rem 1.2rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontWeight: 600, fontSize: '0.86rem', marginBottom: '0.5rem' }}>
                <History size={14} />
                <span>Analysis History</span>
              </div>
              {history.map((item) => (
                <div key={item._id} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem', padding: '0.25rem 0', color: 'var(--color-text-secondary)' }}>
                  <span>v{item.analysisVersion} — {item.triggerReason} ({item.confidence})</span>
                  <span>{formatDate(item.createdAt)}</span>
                </div>
              ))}
            </section>
          )}
        </>
      )}
    </div>
  );
};

export default SkillIntelligencePanel;
