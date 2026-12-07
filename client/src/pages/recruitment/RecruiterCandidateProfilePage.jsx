import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Award,
  Bookmark,
  BookOpen,
  Code2,
  ExternalLink,
  GitBranch,
  GraduationCap,
  Mail,
  Send,
  ShieldCheck
} from 'lucide-react';
import { recruiterAPI } from '../../services/api';
import LoadingState from '../../components/ui/LoadingState';
import StatusBadge from '../../components/ui/StatusBadge';
import { isSafeExternalUrl, formatDisplayUrl } from '../../utils/codingProfileLinks';
import { formatStatusLabel } from '../../utils/formatters';

const RecruiterCandidateProfilePage = () => {
  const { candidateId } = useParams();
  const [candidate, setCandidate] = useState(null);
  const [opportunities, setOpportunities] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [selectedOppId, setSelectedOppId] = useState('');
  const [actionMessage, setActionMessage] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [candRes, oppRes] = await Promise.all([
          recruiterAPI.getCandidateProfile(candidateId),
          recruiterAPI.listOpportunities({ status: 'PUBLISHED', limit: 50 }).catch(() => null)
        ]);
        if (!active) return;
        if (candRes.success) setCandidate(candRes.data?.candidate || null);
        const opps = oppRes?.data?.opportunities || [];
        setOpportunities(opps);
        if (opps[0]) setSelectedOppId(opps[0]._id);
      } catch (err) {
        if (active) setError(err.message || 'Unable to load candidate Career Passport.');
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [candidateId]);

  const handleSave = async () => {
    setBusy(true);
    setNotice('');
    try {
      if (candidate.isSaved) {
        await recruiterAPI.removeShortlist(candidate.id);
        setCandidate((c) => ({ ...c, isSaved: false }));
        setNotice('Removed candidate from shortlist.');
      } else {
        await recruiterAPI.saveCandidate({ candidateId: candidate.id });
        setCandidate((c) => ({ ...c, isSaved: true }));
        setNotice('Saved candidate to shortlist.');
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleRequestContact = async () => {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await recruiterAPI.requestContact(candidate.id, {
        opportunityId: selectedOppId || undefined,
        message: actionMessage || 'We would like to connect regarding an open role.'
      });
      setCandidate((c) => ({
        ...c,
        contact: { ...(c.contact || {}), requestStatus: 'PENDING' }
      }));
      setNotice('Contact request sent. Contact details become visible only if accepted by the candidate.');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleInvite = async () => {
    if (!selectedOppId) {
      setError('Publish an opportunity first before sending an invitation.');
      return;
    }
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await recruiterAPI.sendInvitation({
        candidateId: candidate.id,
        opportunityId: selectedOppId,
        message: actionMessage || 'We invite you to review and apply to this opportunity.'
      });
      setNotice('Opportunity invitation sent to candidate.');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleAddToPipeline = async () => {
    if (!selectedOppId) {
      setError('Select a published opportunity to add candidate to its pipeline.');
      return;
    }
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await recruiterAPI.addToPipeline({
        candidateId: candidate.id,
        opportunityId: selectedOppId,
        stage: 'SHORTLISTED'
      });
      setNotice('Candidate added to Talent Pipeline (Shortlisted).');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  if (loading) return <LoadingState message="Loading consented Career Passport..." />;

  if (error && !candidate) {
    return (
      <div className="rec-shell-page">
        <Link to="/recruiter/talent" className="btn btn-secondary btn-sm" style={{ alignSelf: 'flex-start' }}>
          <ArrowLeft size={14} />
          <span>Back to Talent Search</span>
        </Link>
        <div className="card" style={{ padding: '1.5rem' }}>
          <p className="alert-error" style={{ margin: 0 }}>{error}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="rec-shell-page">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
        <Link to="/recruiter/talent" className="btn btn-secondary btn-sm">
          <ArrowLeft size={14} />
          <span>Back to Talent Search</span>
        </Link>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.8rem', color: 'var(--color-text-muted)' }}>
          <ShieldCheck size={15} />
          <span>Consent-filtered Career Passport view (logged for candidate transparency)</span>
        </span>
      </div>

      {error && <div className="alert-error">{error}</div>}
      {notice && <div className="alert-success">{notice}</div>}

      {/* Candidate Header */}
      <section className="card" style={{ padding: '1.35rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '1rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
            <div className="rec-avatar" style={{ width: 56, height: 56, fontSize: '1.15rem' }}>
              {candidate.avatarUrl ? (
                <img src={candidate.avatarUrl} alt={candidate.name} />
              ) : (
                candidate.name.slice(0, 2).toUpperCase()
              )}
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                <h1 style={{ margin: 0, fontSize: '1.3rem' }}>{candidate.name}</h1>
                <StatusBadge status={candidate.discoverability} label={formatStatusLabel(candidate.discoverability)} />
              </div>
              <p style={{ margin: '0.25rem 0 0', color: 'var(--color-text-secondary)', fontSize: '0.9rem' }}>
                {candidate.headline || 'SpaceOne Candidate'}
                {candidate.location ? ` • ${candidate.location}` : ''}
                {candidate.graduationYear ? ` • Class of ${candidate.graduationYear}` : ''}
              </p>
            </div>
          </div>

          <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap' }}>
            <button type="button" className="btn btn-secondary btn-sm" onClick={handleSave} disabled={busy}>
              <Bookmark size={14} />
              <span>{candidate.isSaved ? 'Saved' : 'Save Candidate'}</span>
            </button>
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={handleRequestContact}
              disabled={busy || candidate.contact?.authorized || candidate.contact?.requestStatus === 'PENDING'}
            >
              <Mail size={14} />
              <span>
                {candidate.contact?.authorized
                  ? 'Contact Granted'
                  : candidate.contact?.requestStatus === 'PENDING'
                    ? 'Contact Requested'
                    : 'Request Contact'}
              </span>
            </button>
          </div>
        </div>

        {candidate.bio && (
          <p style={{ margin: '1rem 0 0', fontSize: '0.9rem', lineHeight: 1.6, color: 'var(--color-text-secondary)' }}>
            {candidate.bio}
          </p>
        )}

        {/* Recruiter Actions Bar */}
        <div style={{ marginTop: '1rem', paddingTop: '1rem', borderTop: '1px solid var(--color-border-subtle)', display: 'flex', flexWrap: 'wrap', gap: '0.55rem', alignItems: 'center' }}>
          <select
            className="adm-select"
            value={selectedOppId}
            onChange={(e) => setSelectedOppId(e.target.value)}
            aria-label="Target opportunity"
          >
            {opportunities.length === 0 ? (
              <option value="">No published opportunities</option>
            ) : (
              opportunities.map((o) => (
                <option key={o._id} value={o._id}>
                  {o.title}
                </option>
              ))
            )}
          </select>
          <input
            className="adm-input"
            style={{ flex: '1 1 200px' }}
            placeholder="Optional note for invitation / pipeline..."
            value={actionMessage}
            onChange={(e) => setActionMessage(e.target.value)}
          />
          <button type="button" className="btn btn-primary btn-sm" onClick={handleInvite} disabled={busy || !selectedOppId}>
            <Send size={14} />
            <span>Invite to Opportunity</span>
          </button>
          <button type="button" className="btn btn-secondary btn-sm" onClick={handleAddToPipeline} disabled={busy || !selectedOppId}>
            <GitBranch size={14} />
            <span>Add to Pipeline</span>
          </button>
        </div>
      </section>

      {/* Contact Authorization */}
      <section className="card" style={{ padding: '1.15rem' }}>
        <h2 style={{ margin: '0 0 0.5rem', fontSize: '0.98rem' }}>Contact Details</h2>
        {candidate.contact?.authorized ? (
          <div style={{ display: 'flex', gap: '1.5rem', flexWrap: 'wrap', fontSize: '0.9rem' }}>
            <span><strong>Email:</strong> {candidate.contact.email}</span>
            {candidate.contact.phone && <span><strong>Phone:</strong> {candidate.contact.phone}</span>}
          </div>
        ) : (
          <p style={{ margin: 0, fontSize: '0.86rem', color: 'var(--color-text-muted)' }}>
            Contact details are private until the candidate enables contact sharing and accepts your contact request.
          </p>
        )}
      </section>

      <div className="rec-grid-2">
        {candidate.permittedSections?.skills && (
          <section className="card" style={{ padding: '1.15rem' }}>
            <h2 style={{ margin: '0 0 0.75rem', fontSize: '0.98rem' }}>Skills</h2>
            {(candidate.skills || []).length === 0 ? (
              <p style={{ margin: 0, fontSize: '0.85rem', color: 'var(--color-text-muted)' }}>No skills listed.</p>
            ) : (
              <div className="rec-chip-row">
                {candidate.skills.map((s) => (
                  <span key={s} className="rec-chip rec-chip-accent">{s}</span>
                ))}
              </div>
            )}
          </section>
        )}

        {candidate.permittedSections?.codingActivity && (
          <section className="card" style={{ padding: '1.15rem' }}>
            <h2 style={{ margin: '0 0 0.75rem', fontSize: '0.98rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
              <Code2 size={16} />
              <span>SpaceOne Coding Activity</span>
            </h2>
            <p style={{ margin: 0, fontSize: '0.9rem' }}>
              <strong>{candidate.codingActivity?.totalSolved ?? 0}</strong> verified Coding Arena problem(s) solved
            </p>
          </section>
        )}
      </div>

      {candidate.permittedSections?.education && (
        <section className="card" style={{ padding: '1.15rem' }}>
          <h2 style={{ margin: '0 0 0.75rem', fontSize: '0.98rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
            <GraduationCap size={16} />
            <span>Education &amp; Institutional Standing</span>
          </h2>
          {(candidate.institutions || []).length > 0 && (
            <div className="rec-chip-row" style={{ marginBottom: '0.65rem' }}>
              {candidate.institutions.map((inst) => (
                <span key={inst.institutionId} className="rec-chip">
                  {inst.name}
                </span>
              ))}
            </div>
          )}
          {(candidate.education || []).length === 0 ? (
            <p style={{ margin: 0, fontSize: '0.85rem', color: 'var(--color-text-muted)' }}>No formal education records shared.</p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
              {candidate.education.map((ed, idx) => (
                <div key={`ed-${idx}`} style={{ paddingBottom: '0.5rem', borderBottom: '1px solid var(--color-border-subtle)' }}>
                  <div style={{ fontWeight: 600 }}>{ed.institution}</div>
                  <div style={{ fontSize: '0.84rem', color: 'var(--color-text-secondary)' }}>
                    {ed.degree}{ed.fieldOfStudy ? ` — ${ed.fieldOfStudy}` : ''}{ed.endYear ? ` (${ed.endYear})` : ''}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {candidate.permittedSections?.projects && (
        <section className="card" style={{ padding: '1.15rem' }}>
          <h2 style={{ margin: '0 0 0.75rem', fontSize: '0.98rem' }}>Projects</h2>
          {(candidate.projects || []).length === 0 ? (
            <p style={{ margin: 0, fontSize: '0.85rem', color: 'var(--color-text-muted)' }}>No projects listed.</p>
          ) : (
            <div className="rec-grid-2">
              {candidate.projects.map((proj, idx) => (
                <div key={`proj-${idx}`} className="card" style={{ padding: '0.9rem', background: 'var(--color-surface-subtle)' }}>
                  <div style={{ fontWeight: 600 }}>{proj.title}</div>
                  {proj.description && (
                    <p style={{ margin: '0.35rem 0', fontSize: '0.84rem', color: 'var(--color-text-secondary)' }}>
                      {proj.description}
                    </p>
                  )}
                  <div className="rec-chip-row" style={{ marginTop: '0.45rem' }}>
                    {(proj.techStack || []).map((t) => (
                      <span key={t} className="rec-chip">{t}</span>
                    ))}
                  </div>
                  <div style={{ display: 'flex', gap: '0.75rem', marginTop: '0.5rem', fontSize: '0.8rem' }}>
                    {isSafeExternalUrl(proj.repoUrl) && (
                      <a href={proj.repoUrl} target="_blank" rel="noopener noreferrer">
                        Repository <ExternalLink size={11} />
                      </a>
                    )}
                    {isSafeExternalUrl(proj.liveUrl) && (
                      <a href={proj.liveUrl} target="_blank" rel="noopener noreferrer">
                        Live Demo <ExternalLink size={11} />
                      </a>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      <div className="rec-grid-2">
        {candidate.permittedSections?.achievements && (
          <section className="card" style={{ padding: '1.15rem' }}>
            <h2 style={{ margin: '0 0 0.75rem', fontSize: '0.98rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
              <Award size={16} />
              <span>Achievements &amp; Certifications</span>
            </h2>
            {[...(candidate.achievements || []), ...(candidate.certifications || [])].length === 0 ? (
              <p style={{ margin: 0, fontSize: '0.85rem', color: 'var(--color-text-muted)' }}>None listed.</p>
            ) : (
              <ul style={{ margin: 0, paddingLeft: '1.1rem', fontSize: '0.86rem', display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                {(candidate.achievements || []).map((a, idx) => (
                  <li key={`ach-${idx}`}>
                    <strong>{a.title}</strong>{a.issuer ? ` — ${a.issuer}` : ''}
                  </li>
                ))}
                {(candidate.certifications || []).map((cert, idx) => (
                  <li key={`cert-${idx}`}>
                    <strong>{cert.title}</strong>{cert.issuer ? ` — ${cert.issuer}` : ''}
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}

        {candidate.permittedSections?.externalCodingLinks && (
          <section className="card" style={{ padding: '1.15rem' }}>
            <h2 style={{ margin: '0 0 0.75rem', fontSize: '0.98rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
              <BookOpen size={16} />
              <span>External Profiles &amp; Learning</span>
            </h2>
            {(candidate.externalCodingLinks || []).map((link) => (
              <div key={link.id} style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.35rem', fontSize: '0.86rem' }}>
                <strong>{link.platformName}</strong>
                {isSafeExternalUrl(link.profileUrl) && (
                  <a href={link.profileUrl} target="_blank" rel="noopener noreferrer">
                    {formatDisplayUrl(link.profileUrl)} <ExternalLink size={11} />
                  </a>
                )}
              </div>
            ))}
            {(candidate.learningAchievements || []).length > 0 && (
              <div className="rec-chip-row" style={{ marginTop: '0.6rem' }}>
                {candidate.learningAchievements.map((l, i) => (
                  <span key={`lrn-${i}`} className="rec-chip">
                    {l.courseTitle} ({l.status})
                  </span>
                ))}
              </div>
            )}
          </section>
        )}
      </div>

      {candidate.permittedSections?.connectedProfiles && (candidate.connectedProfiles || []).length > 0 && (
        <section className="card" style={{ padding: '1.15rem' }}>
          <h2 style={{ margin: '0 0 0.75rem', fontSize: '0.98rem' }}>
            Connected External Profiles (Consented Summary)
          </h2>
          <div className="rec-grid-2">
            {candidate.connectedProfiles.map((conn) => (
              <div key={conn.provider} className="card" style={{ padding: '0.85rem', background: 'var(--color-surface-subtle)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
                  <strong style={{ textTransform: 'capitalize' }}>{conn.provider}</strong>
                  <StatusBadge
                    status={conn.ownershipStatus?.startsWith('VERIFIED') ? 'VERIFIED' : 'ACTIVE'}
                    label={`${conn.provenance} • ${formatStatusLabel(conn.ownershipStatus)}`}
                  />
                </div>
                <div style={{ fontSize: '0.84rem', color: 'var(--color-text-secondary)', marginTop: '0.35rem' }}>
                  {conn.username ? `@${conn.username}` : 'Linked account'}
                  {conn.metricsSummary?.currentRating != null && ` • Rating ${conn.metricsSummary.currentRating}`}
                  {conn.metricsSummary?.uniqueSolvedCount != null && ` • ${conn.metricsSummary.uniqueSolvedCount} unique solved`}
                  {conn.metricsSummary?.publicRepoCount != null && ` • ${conn.metricsSummary.publicRepoCount} public repo(s)`}
                </div>
                {Array.isArray(conn.selectedRepositories) && conn.selectedRepositories.length > 0 && (
                  <div className="rec-chip-row" style={{ marginTop: '0.5rem' }}>
                    {conn.selectedRepositories.map((r) => (
                      <span key={r.repoId} className="rec-chip">
                        {r.name}{r.language ? ` (${r.language})` : ''}
                      </span>
                    ))}
                  </div>
                )}
                {isSafeExternalUrl(conn.profileUrl) && (
                  <a
                    href={conn.profileUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', marginTop: '0.45rem', fontSize: '0.8rem' }}
                  >
                    <span>View {conn.provider} profile</span>
                    <ExternalLink size={11} />
                  </a>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {candidate.permittedSections?.skillIntelligence && candidate.skillIntelligence && (
        <section className="card" style={{ padding: '1.15rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '0.6rem' }}>
            <h2 style={{ margin: 0, fontSize: '0.98rem' }}>Evidence-Backed Skill Intelligence</h2>
            <StatusBadge
              status="ACTIVE"
              label={`Confidence: ${candidate.skillIntelligence.confidence || 'LOW'}`}
            />
          </div>
          {(candidate.skillIntelligence.strengths || []).length > 0 ? (
            <div className="rec-chip-row">
              {candidate.skillIntelligence.strengths.map((st, idx) => (
                <span key={`si-${idx}`} className="rec-chip rec-chip-accent">
                  {st.skill} ({(st.sources || []).join(', ')})
                </span>
              ))}
            </div>
          ) : (
            <p style={{ margin: 0, fontSize: '0.85rem', color: 'var(--color-text-muted)' }}>
              Insufficient multi-source evidence yet.
            </p>
          )}
          <p style={{ margin: '0.6rem 0 0', fontSize: '0.8rem', color: 'var(--color-text-muted)' }}>
            {candidate.skillIntelligence.advisoryNote}
          </p>
        </section>
      )}
    </div>
  );
};

export default RecruiterCandidateProfilePage;
