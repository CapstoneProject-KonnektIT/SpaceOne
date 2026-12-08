import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Trophy, Users, Send, Plus, Megaphone, Award, ExternalLink } from 'lucide-react';
import { hackathonAPI } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useRole } from '../hooks/useRole';
import { formatDateTime } from '../utils/adminFormatters';
import StatusBadge from '../components/ui/StatusBadge';
import LoadingState from '../components/ui/LoadingState';
import EmptyState from '../components/ui/EmptyState';

const HackathonsPage = () => {
  const { user, activeInstitutionId } = useAuth();
  const { isPlatformAdmin, isInstructorOrAdmin, isPlacementHead } = useRole();

  const [hackathons, setHackathons] = useState([]);
  const [selectedDetail, setSelectedDetail] = useState(null);
  const [loading, setLoading] = useState(true);
  const [scopeFilter, setScopeFilter] = useState('');
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  // Create Hackathon form
  const [showCreate, setShowCreate] = useState(false);
  const [createForm, setCreateForm] = useState({
    title: '',
    theme: '',
    summary: '',
    description: '',
    scope: 'GLOBAL',
    maxTeamSize: 4
  });

  // Team / Submission / Judge / Announcement forms
  const [teamName, setTeamName] = useState('');
  const [joinCode, setJoinCode] = useState('');
  const [subForm, setSubForm] = useState({
    projectTitle: '',
    summary: '',
    repoUrl: '',
    demoUrl: '',
    techStackText: ''
  });
  const [annForm, setAnnForm] = useState({ title: '', message: '' });
  const [scoreForms, setScoreForms] = useState({});

  const canOrganize = isPlatformAdmin || isInstructorOrAdmin() || isPlacementHead(activeInstitutionId);

  const loadHackathons = useCallback(async () => {
    try {
      const res = await hackathonAPI.list({ scope: scopeFilter || undefined });
      setHackathons(res?.data?.hackathons || []);
      setError('');
    } catch (err) {
      setError(err.message || 'Unable to load hackathons.');
    } finally {
      setLoading(false);
    }
  }, [scopeFilter]);

  useEffect(() => {
    if (!user) return undefined;
    let active = true;
    Promise.resolve().then(() => {
      if (active) loadHackathons();
    });
    return () => {
      active = false;
    };
  }, [user, loadHackathons]);

  if (!user) {
    return (
      <div className="so-preview-page">
        <h1 style={{ margin: '0 0 0.5rem', fontSize: '1.45rem' }}>Hackathons &amp; Events</h1>
        <p style={{ color: 'var(--color-text-secondary)', fontSize: '0.92rem' }}>
          Sign in to join engineering sprints, form squads, submit projects, and view live leaderboards.
        </p>
        <div style={{ display: 'flex', gap: '0.65rem', marginTop: '0.85rem' }}>
          <Link to="/login" className="btn btn-primary">Sign In</Link>
          <Link to="/coding" className="btn btn-secondary">Coding Arena</Link>
        </div>
      </div>
    );
  }

  const openHackathon = async (id) => {
    setError('');
    try {
      const res = await hackathonAPI.getDetail(id);
      const d = res?.data || null;
      setSelectedDetail(d);
      if (d?.mySubmission) {
        setSubForm({
          projectTitle: d.mySubmission.projectTitle || '',
          summary: d.mySubmission.summary || '',
          repoUrl: d.mySubmission.repoUrl || '',
          demoUrl: d.mySubmission.demoUrl || '',
          techStackText: (d.mySubmission.techStack || []).join(', ')
        });
      }
    } catch (err) {
      setError(err.message || 'Unable to load hackathon details.');
    }
  };

  const handleCreateHackathon = async (e) => {
    e.preventDefault();
    setError('');
    setNotice('');
    try {
      const res = await hackathonAPI.create({
        ...createForm,
        maxTeamSize: Number(createForm.maxTeamSize) || 4,
        institutionId: createForm.scope === 'INSTITUTION' ? activeInstitutionId : undefined
      });
      setShowCreate(false);
      setCreateForm({ title: '', theme: '', summary: '', description: '', scope: 'GLOBAL', maxTeamSize: 4 });
      setNotice('Hackathon created and open for registration.');
      await loadHackathons();
      if (res?.data?.hackathon?._id) {
        await openHackathon(res.data.hackathon._id);
      }
    } catch (err) {
      setError(err.message || 'Unable to create hackathon.');
    }
  };

  const handleCreateTeam = async (e) => {
    e.preventDefault();
    if (!selectedDetail?.hackathon?._id) return;
    setError('');
    setNotice('');
    try {
      await hackathonAPI.createTeam(selectedDetail.hackathon._id, { name: teamName.trim() });
      setTeamName('');
      setNotice('Team created! Share your invite code with teammates.');
      await openHackathon(selectedDetail.hackathon._id);
    } catch (err) {
      setError(err.message || 'Unable to create team.');
    }
  };

  const handleJoinTeam = async (e) => {
    e.preventDefault();
    if (!selectedDetail?.hackathon?._id) return;
    setError('');
    setNotice('');
    try {
      await hackathonAPI.joinTeam(selectedDetail.hackathon._id, { inviteCode: joinCode.trim() });
      setJoinCode('');
      setNotice('Joined team successfully.');
      await openHackathon(selectedDetail.hackathon._id);
    } catch (err) {
      setError(err.message || 'Unable to join team.');
    }
  };

  const handleSubmitProject = async (e) => {
    e.preventDefault();
    if (!selectedDetail?.hackathon?._id) return;
    setError('');
    setNotice('');
    try {
      await hackathonAPI.submitProject(selectedDetail.hackathon._id, {
        projectTitle: subForm.projectTitle.trim(),
        summary: subForm.summary.trim(),
        repoUrl: subForm.repoUrl.trim(),
        demoUrl: subForm.demoUrl.trim(),
        techStack: subForm.techStackText
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean)
      });
      setNotice('Project submission saved.');
      await openHackathon(selectedDetail.hackathon._id);
    } catch (err) {
      setError(err.message || 'Unable to submit project.');
    }
  };

  const handlePostAnnouncement = async (e) => {
    e.preventDefault();
    if (!selectedDetail?.hackathon?._id) return;
    setError('');
    setNotice('');
    try {
      const res = await hackathonAPI.postAnnouncement(selectedDetail.hackathon._id, {
        title: annForm.title.trim(),
        message: annForm.message.trim()
      });
      setAnnForm({ title: '', message: '' });
      setNotice(
        `Announcement posted (${res?.data?.notificationSummary?.createdCount || 0} participant notifications sent).`
      );
      await openHackathon(selectedDetail.hackathon._id);
    } catch (err) {
      setError(err.message || 'Unable to post announcement.');
    }
  };

  const handleScoreSubmission = async (submissionId) => {
    if (!selectedDetail?.hackathon?._id) return;
    const f = scoreForms[submissionId] || { innovation: 8, execution: 8, impact: 8, feedback: '' };
    setError('');
    setNotice('');
    try {
      await hackathonAPI.scoreSubmission(selectedDetail.hackathon._id, submissionId, f);
      setNotice('Submission scored and leaderboard updated.');
      await openHackathon(selectedDetail.hackathon._id);
    } catch (err) {
      setError(err.message || 'Unable to score submission.');
    }
  };

  return (
    <div style={{ maxWidth: 1120, margin: '0 auto', display: 'grid', gap: '1.1rem' }}>
      <header className="card" style={{ padding: '1.15rem 1.35rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.85rem' }}>
        <div>
          <h1 style={{ margin: 0, fontSize: '1.35rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <Trophy size={20} />
            <span>Hackathons &amp; Engineering Events</span>
          </h1>
          <p style={{ margin: '0.2rem 0 0', fontSize: '0.86rem', color: 'var(--color-text-secondary)' }}>
            Compete in team sprints, submit builds, receive judge feedback, and climb live leaderboards.
          </p>
        </div>

        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
          <select
            className="form-input"
            style={{ width: 'auto' }}
            value={scopeFilter}
            onChange={(e) => setScopeFilter(e.target.value)}
            aria-label="Filter hackathons by scope"
          >
            <option value="">All Events</option>
            <option value="GLOBAL">Global Events</option>
            <option value="INSTITUTION">Institution Events</option>
          </select>
          {canOrganize && (
            <button type="button" className="btn btn-primary btn-sm" onClick={() => setShowCreate((v) => !v)}>
              <Plus size={14} />
              <span>{showCreate ? 'Close' : 'Host Hackathon'}</span>
            </button>
          )}
        </div>
      </header>

      {error && <div className="alert-error">{error}</div>}
      {notice && <div className="alert-success">{notice}</div>}

      {showCreate && canOrganize && (
        <form className="card" onSubmit={handleCreateHackathon} style={{ padding: '1.15rem 1.35rem', display: 'grid', gap: '0.75rem' }}>
          <h2 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 700 }}>Create Hackathon Event</h2>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '0.65rem' }}>
            <input
              type="text"
              className="form-input"
              placeholder="Event title"
              value={createForm.title}
              onChange={(e) => setCreateForm((p) => ({ ...p, title: e.target.value }))}
              required
            />
            <input
              type="text"
              className="form-input"
              placeholder="Theme (e.g. AI Developer Tools)"
              value={createForm.theme}
              onChange={(e) => setCreateForm((p) => ({ ...p, theme: e.target.value }))}
            />
            <select
              className="form-input"
              value={createForm.scope}
              onChange={(e) => setCreateForm((p) => ({ ...p, scope: e.target.value }))}
            >
              <option value="GLOBAL">Global</option>
              {activeInstitutionId && <option value="INSTITUTION">Active Institution</option>}
            </select>
            <input
              type="number"
              min="1"
              max="10"
              className="form-input"
              placeholder="Max team size"
              value={createForm.maxTeamSize}
              onChange={(e) => setCreateForm((p) => ({ ...p, maxTeamSize: e.target.value }))}
            />
          </div>
          <input
            type="text"
            className="form-input"
            placeholder="One-line summary"
            value={createForm.summary}
            onChange={(e) => setCreateForm((p) => ({ ...p, summary: e.target.value }))}
          />
          <textarea
            rows={3}
            className="form-input"
            placeholder="Rules, schedule, and judging criteria..."
            value={createForm.description}
            onChange={(e) => setCreateForm((p) => ({ ...p, description: e.target.value }))}
          />
          <div>
            <button type="submit" className="btn btn-primary btn-sm">Launch Event</button>
          </div>
        </form>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: selectedDetail ? 'repeat(auto-fit, minmax(330px, 1fr))' : '1fr', gap: '1rem', alignItems: 'start' }}>
        <section className="card" style={{ padding: '1rem', display: 'grid', gap: '0.65rem' }}>
          {loading ? (
            <LoadingState label="Loading hackathons..." />
          ) : hackathons.length === 0 ? (
            <EmptyState
              title="No hackathons scheduled yet"
              description="Authorized organizers and platform admins can launch global or campus hackathons."
            />
          ) : (
            hackathons.map((h) => (
              <div
                key={h._id}
                style={{
                  padding: '0.85rem',
                  border: selectedDetail?.hackathon?._id === h._id ? '1.5px solid var(--color-accent)' : '1px solid var(--color-border)',
                  borderRadius: 10,
                  display: 'grid',
                  gap: '0.4rem'
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                  <strong style={{ fontSize: '0.98rem' }}>{h.title}</strong>
                  <div style={{ display: 'flex', gap: '0.35rem' }}>
                    <StatusBadge status={h.status} label={h.status} />
                    <StatusBadge status="ACTIVE" label={h.scope === 'INSTITUTION' ? h.institutionId?.name || 'Campus' : 'Global'} />
                  </div>
                </div>
                {h.theme && <div style={{ fontSize: '0.8rem', color: 'var(--color-accent)' }}>Theme: {h.theme}</div>}
                <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--color-text-secondary)' }}>
                  {h.summary || h.description || 'Team-based engineering sprint.'}
                </p>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '0.25rem' }}>
                  <span style={{ fontSize: '0.76rem', color: 'var(--color-text-muted)' }}>
                    Max team size: {h.maxTeamSize}
                  </span>
                  <button type="button" className="btn btn-primary btn-sm" onClick={() => openHackathon(h._id)}>
                    Open Event
                  </button>
                </div>
              </div>
            ))
          )}
        </section>

        {selectedDetail && (
          <section className="card" style={{ padding: '1.1rem', display: 'grid', gap: '1rem' }}>
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
                <h2 style={{ margin: 0, fontSize: '1.15rem' }}>{selectedDetail.hackathon.title}</h2>
                <StatusBadge status={selectedDetail.hackathon.status} label={selectedDetail.hackathon.status} />
              </div>
              <p style={{ margin: '0.35rem 0 0', fontSize: '0.86rem', color: 'var(--color-text-secondary)' }}>
                {selectedDetail.hackathon.description || selectedDetail.hackathon.summary}
              </p>
            </div>

            {/* Team Registration */}
            <div style={{ padding: '0.85rem', border: '1px solid var(--color-border)', borderRadius: 10, display: 'grid', gap: '0.65rem' }}>
              <h3 style={{ margin: 0, fontSize: '0.94rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                <Users size={15} />
                <span>Your Squad</span>
              </h3>
              {selectedDetail.myTeam ? (
                <div style={{ fontSize: '0.85rem' }}>
                  <strong>{selectedDetail.myTeam.name}</strong> • Invite Code:{' '}
                  <code>{selectedDetail.myTeam.inviteCode}</code> • Members ({selectedDetail.myTeam.memberIds?.length || 1}/{selectedDetail.hackathon.maxTeamSize}):{' '}
                  {(selectedDetail.myTeam.memberIds || []).map((m) => m.name).join(', ')}
                </div>
              ) : (
                <div style={{ display: 'grid', gap: '0.5rem' }}>
                  <form onSubmit={handleCreateTeam} style={{ display: 'flex', gap: '0.45rem' }}>
                    <input
                      type="text"
                      className="form-input"
                      placeholder="New team name"
                      value={teamName}
                      onChange={(e) => setTeamName(e.target.value)}
                      required
                    />
                    <button type="submit" className="btn btn-primary btn-sm">Create Team</button>
                  </form>
                  <form onSubmit={handleJoinTeam} style={{ display: 'flex', gap: '0.45rem' }}>
                    <input
                      type="text"
                      className="form-input"
                      placeholder="Or enter invite code"
                      value={joinCode}
                      onChange={(e) => setJoinCode(e.target.value)}
                      required
                    />
                    <button type="submit" className="btn btn-secondary btn-sm">Join Team</button>
                  </form>
                </div>
              )}
            </div>

            {/* Project Submission */}
            {selectedDetail.myTeam && (
              <form onSubmit={handleSubmitProject} style={{ padding: '0.85rem', border: '1px solid var(--color-border)', borderRadius: 10, display: 'grid', gap: '0.55rem' }}>
                <h3 style={{ margin: 0, fontSize: '0.94rem' }}>Project Submission</h3>
                <input
                  type="text"
                  className="form-input"
                  placeholder="Project title"
                  value={subForm.projectTitle}
                  onChange={(e) => setSubForm((p) => ({ ...p, projectTitle: e.target.value }))}
                  required
                />
                <textarea
                  rows={2}
                  className="form-input"
                  placeholder="Architecture & problem solved..."
                  value={subForm.summary}
                  onChange={(e) => setSubForm((p) => ({ ...p, summary: e.target.value }))}
                  required
                />
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem' }}>
                  <input
                    type="url"
                    className="form-input"
                    placeholder="Repository URL (https://...)"
                    value={subForm.repoUrl}
                    onChange={(e) => setSubForm((p) => ({ ...p, repoUrl: e.target.value }))}
                  />
                  <input
                    type="url"
                    className="form-input"
                    placeholder="Live Demo URL (https://...)"
                    value={subForm.demoUrl}
                    onChange={(e) => setSubForm((p) => ({ ...p, demoUrl: e.target.value }))}
                  />
                </div>
                <input
                  type="text"
                  className="form-input"
                  placeholder="Tech stack (comma separated)"
                  value={subForm.techStackText}
                  onChange={(e) => setSubForm((p) => ({ ...p, techStackText: e.target.value }))}
                />
                <div>
                  <button type="submit" className="btn btn-primary btn-sm">
                    <Send size={13} />
                    <span>{selectedDetail.mySubmission ? 'Update Submission' : 'Submit Project'}</span>
                  </button>
                </div>
              </form>
            )}

            {/* Announcements */}
            <div style={{ padding: '0.85rem', border: '1px solid var(--color-border)', borderRadius: 10, display: 'grid', gap: '0.5rem' }}>
              <h3 style={{ margin: 0, fontSize: '0.94rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                <Megaphone size={15} />
                <span>Announcements ({selectedDetail.hackathon.announcements?.length || 0})</span>
              </h3>
              {(selectedDetail.hackathon.announcements || []).map((a) => (
                <div key={a._id} style={{ fontSize: '0.83rem', paddingBottom: '0.4rem', borderBottom: '1px solid var(--color-border-subtle)' }}>
                  <strong>{a.title}</strong> — {a.message}
                  <div style={{ fontSize: '0.74rem', color: 'var(--color-text-muted)' }}>{formatDateTime(a.postedAt)}</div>
                </div>
              ))}
              {selectedDetail.canManage && (
                <form onSubmit={handlePostAnnouncement} style={{ display: 'grid', gap: '0.45rem', marginTop: '0.35rem' }}>
                  <input
                    type="text"
                    className="form-input"
                    placeholder="Announcement title"
                    value={annForm.title}
                    onChange={(e) => setAnnForm((p) => ({ ...p, title: e.target.value }))}
                    required
                  />
                  <input
                    type="text"
                    className="form-input"
                    placeholder="Broadcast message to participants..."
                    value={annForm.message}
                    onChange={(e) => setAnnForm((p) => ({ ...p, message: e.target.value }))}
                    required
                  />
                  <div>
                    <button type="submit" className="btn btn-secondary btn-sm">Post &amp; Notify Teams</button>
                  </div>
                </form>
              )}
            </div>

            {/* Judging Panel (Organizers / Judges) */}
            {selectedDetail.canJudge && selectedDetail.submissions?.length > 0 && (
              <div style={{ padding: '0.85rem', border: '1px solid var(--color-border)', borderRadius: 10, display: 'grid', gap: '0.6rem' }}>
                <h3 style={{ margin: 0, fontSize: '0.94rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                  <Award size={15} />
                  <span>Judging Rubric</span>
                </h3>
                {selectedDetail.submissions.map((sub) => {
                  const sf = scoreForms[sub._id] || { innovation: 8, execution: 8, impact: 8, feedback: '' };
                  return (
                    <div key={sub._id} style={{ padding: '0.6rem', border: '1px solid var(--color-border)', borderRadius: 8, display: 'grid', gap: '0.45rem' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.84rem' }}>
                        <strong>{sub.projectTitle} ({sub.teamId?.name || 'Team'})</strong>
                        <span>Avg: {sub.averageScore} / 30</span>
                      </div>
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.4rem' }}>
                        <input
                          type="number"
                          min="0"
                          max="10"
                          className="form-input"
                          value={sf.innovation}
                          onChange={(e) => setScoreForms((p) => ({ ...p, [sub._id]: { ...sf, innovation: Number(e.target.value) } }))}
                          aria-label="Innovation score"
                        />
                        <input
                          type="number"
                          min="0"
                          max="10"
                          className="form-input"
                          value={sf.execution}
                          onChange={(e) => setScoreForms((p) => ({ ...p, [sub._id]: { ...sf, execution: Number(e.target.value) } }))}
                          aria-label="Execution score"
                        />
                        <input
                          type="number"
                          min="0"
                          max="10"
                          className="form-input"
                          value={sf.impact}
                          onChange={(e) => setScoreForms((p) => ({ ...p, [sub._id]: { ...sf, impact: Number(e.target.value) } }))}
                          aria-label="Impact score"
                        />
                      </div>
                      <div>
                        <button type="button" className="btn btn-primary btn-sm" onClick={() => handleScoreSubmission(sub._id)}>
                          Save Score
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Leaderboard */}
            <div style={{ padding: '0.85rem', border: '1px solid var(--color-border)', borderRadius: 10, display: 'grid', gap: '0.45rem' }}>
              <h3 style={{ margin: 0, fontSize: '0.94rem' }}>Live Leaderboard</h3>
              {selectedDetail.leaderboard.length === 0 ? (
                <p style={{ margin: 0, fontSize: '0.82rem', color: 'var(--color-text-muted)' }}>No submissions yet.</p>
              ) : (
                selectedDetail.leaderboard.map((row) => (
                  <div key={row.submissionId} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.84rem', gap: '0.5rem' }}>
                    <span>
                      <strong>#{row.rank}</strong> {row.projectTitle} ({row.teamName})
                      {row.repoUrl && (
                        <a href={row.repoUrl} target="_blank" rel="noreferrer" style={{ marginLeft: 8, display: 'inline-flex', alignItems: 'center' }}>
                          <ExternalLink size={12} />
                        </a>
                      )}
                    </span>
                    <strong>{row.averageScore} / 30</strong>
                  </div>
                ))
              )}
            </div>
          </section>
        )}
      </div>
    </div>
  );
};

export default HackathonsPage;
