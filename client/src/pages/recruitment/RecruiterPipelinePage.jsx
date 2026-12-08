import { useEffect, useState } from 'react';
import { GitBranch, MessageSquarePlus } from 'lucide-react';
import { recruiterAPI } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import LoadingState from '../../components/ui/LoadingState';
import EmptyState from '../../components/ui/EmptyState';
import StatusBadge from '../../components/ui/StatusBadge';
import { formatDate, formatStatusLabel } from '../../utils/formatters';

const PIPELINE_STAGES = [
  'DISCOVERED',
  'SHORTLISTED',
  'CONTACTED',
  'APPLICATION_RECEIVED',
  'SCREENING',
  'INTERVIEW',
  'SELECTED',
  'REJECTED'
];

const RecruiterPipelinePage = () => {
  const { activeRecruiterOrgId, activeInstitutionId } = useAuth();
  const [entries, setEntries] = useState([]);
  const [opportunities, setOpportunities] = useState([]);
  const [filters, setFilters] = useState({ opportunityId: '', stage: '' });
  const [activeEntry, setActiveEntry] = useState(null);
  const [noteInput, setNoteInput] = useState('');
  const [decisionForm, setDecisionForm] = useState({ outcome: 'PENDING', summary: '' });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadPipeline = async (nextFilters = filters) => {
    try {
      const res = await recruiterAPI.listPipeline(nextFilters);
      if (res.success) setEntries(res.data?.entries || []);
    } catch (err) {
      setError(err.message || 'Unable to load recruitment pipeline.');
    }
  };

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [pipeRes, oppRes] = await Promise.all([
          recruiterAPI.listPipeline({}),
          recruiterAPI.listOpportunities({ limit: 50 })
        ]);
        if (!active) return;
        setActiveEntry(null);
        setError('');
        if (pipeRes.success) setEntries(pipeRes.data?.entries || []);
        if (oppRes.success) setOpportunities(oppRes.data?.opportunities || []);
      } catch (err) {
        if (active) setError(err.message || 'Unable to load pipeline.');
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [activeRecruiterOrgId, activeInstitutionId]);

  const handleStageChange = async (entryId, nextStage) => {
    setError('');
    try {
      const res = await recruiterAPI.updatePipelineEntry(entryId, { stage: nextStage });
      if (res.success && res.data?.entry) {
        setEntries((prev) => prev.map((e) => (e._id === entryId ? res.data.entry : e)));
        if (activeEntry?._id === entryId) setActiveEntry(res.data.entry);
      }
    } catch (err) {
      setError(err.message || 'Unable to move stage.');
    }
  };

  const handleAddNote = async (e) => {
    e.preventDefault();
    if (!activeEntry || !noteInput.trim()) return;
    try {
      const res = await recruiterAPI.addPipelineNote(activeEntry._id, { content: noteInput });
      if (res.success && res.data?.entry) {
        setActiveEntry(res.data.entry);
        setEntries((prev) => prev.map((it) => (it._id === activeEntry._id ? res.data.entry : it)));
        setNoteInput('');
      }
    } catch (err) {
      setError(err.message || 'Unable to add note.');
    }
  };

  const handleSaveDecision = async (e) => {
    e.preventDefault();
    if (!activeEntry) return;
    try {
      const res = await recruiterAPI.updatePipelineEntry(activeEntry._id, { decision: decisionForm });
      if (res.success && res.data?.entry) {
        setActiveEntry(res.data.entry);
        setEntries((prev) => prev.map((it) => (it._id === activeEntry._id ? res.data.entry : it)));
      }
    } catch (err) {
      setError(err.message || 'Unable to save decision.');
    }
  };

  if (loading) return <LoadingState message="Loading talent pipeline..." />;

  return (
    <div className="rec-shell-page">
      <div className="adm-page-header">
        <div>
          <h1 className="adm-page-title">Talent Pipeline</h1>
          <p className="adm-page-sub">
            Track candidate stages, internal recruiter notes, and hiring decisions per opportunity (private to your organization).
          </p>
        </div>
      </div>

      {error && <div className="alert-error">{error}</div>}

      <div className="rec-filter-bar">
        <select
          className="adm-select"
          value={filters.opportunityId}
          onChange={(e) => {
            const next = { ...filters, opportunityId: e.target.value };
            setFilters(next);
            loadPipeline(next);
          }}
        >
          <option value="">All Opportunities</option>
          {opportunities.map((o) => (
            <option key={o._id} value={o._id}>{o.title}</option>
          ))}
        </select>
        <select
          className="adm-select"
          value={filters.stage}
          onChange={(e) => {
            const next = { ...filters, stage: e.target.value };
            setFilters(next);
            loadPipeline(next);
          }}
        >
          <option value="">All Stages</option>
          {PIPELINE_STAGES.map((st) => (
            <option key={st} value={st}>{formatStatusLabel(st)}</option>
          ))}
        </select>
      </div>

      {activeEntry && (
        <div className="card" style={{ padding: '1.25rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.85rem' }}>
            <div>
              <h2 style={{ margin: 0, fontSize: '1.05rem' }}>
                {activeEntry.candidateId?.name} — {activeEntry.opportunityId?.title}
              </h2>
              <span style={{ fontSize: '0.78rem', color: 'var(--color-text-muted)' }}>
                Private organization notes &amp; stage audit (never visible to candidates)
              </span>
            </div>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => setActiveEntry(null)}>
              Close Drawer
            </button>
          </div>

          <div className="rec-grid-2">
            <div>
              <h3 style={{ margin: '0 0 0.5rem', fontSize: '0.9rem' }}>Private Recruiter Notes</h3>
              <form onSubmit={handleAddNote} style={{ display: 'flex', gap: '0.5rem', marginBottom: '0.75rem' }}>
                <input
                  className="adm-input"
                  style={{ flex: 1 }}
                  placeholder="Add an internal evaluation note..."
                  value={noteInput}
                  onChange={(e) => setNoteInput(e.target.value)}
                />
                <button type="submit" className="btn btn-primary btn-sm">
                  <MessageSquarePlus size={14} /> Add Note
                </button>
              </form>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
                {(activeEntry.privateNotes || []).length === 0 ? (
                  <p style={{ margin: 0, fontSize: '0.82rem', color: 'var(--color-text-muted)' }}>No internal notes yet.</p>
                ) : (
                  activeEntry.privateNotes.map((n, idx) => (
                    <div key={n._id || idx} style={{ padding: '0.6rem', borderRadius: 6, background: 'var(--color-surface-subtle)', fontSize: '0.84rem' }}>
                      <div>{n.content}</div>
                      <div style={{ fontSize: '0.74rem', color: 'var(--color-text-muted)', marginTop: '0.2rem' }}>
                        {n.authorId?.name || 'Recruiter'} • {formatDate(n.createdAt)}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div>
              <h3 style={{ margin: '0 0 0.5rem', fontSize: '0.9rem' }}>Hiring Decision &amp; Stage History</h3>
              <form onSubmit={handleSaveDecision} style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', marginBottom: '0.85rem' }}>
                <select
                  className="adm-select"
                  value={decisionForm.outcome}
                  onChange={(e) => setDecisionForm((p) => ({ ...p, outcome: e.target.value }))}
                >
                  <option value="PENDING">Decision: Pending</option>
                  <option value="SELECTED">Decision: Selected</option>
                  <option value="ON_HOLD">Decision: On Hold</option>
                  <option value="REJECTED">Decision: Rejected</option>
                </select>
                <input
                  className="adm-input"
                  placeholder="Decision rationale summary..."
                  value={decisionForm.summary}
                  onChange={(e) => setDecisionForm((p) => ({ ...p, summary: e.target.value }))}
                />
                <button type="submit" className="btn btn-secondary btn-sm" style={{ alignSelf: 'flex-start' }}>
                  Record Decision
                </button>
              </form>

              <div className="rec-timeline">
                {(activeEntry.stageHistory || []).map((h, i) => (
                  <div key={`sh-${i}`} className="rec-timeline-item">
                    <strong>{formatStatusLabel(h.toStage)}</strong>
                    {h.reason ? ` — ${h.reason}` : ''}
                    <div style={{ fontSize: '0.74rem', color: 'var(--color-text-muted)' }}>
                      {h.changedBy?.name || 'System'} • {formatDate(h.changedAt)}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {entries.length === 0 ? (
        <EmptyState
          title="No candidates in pipeline yet"
          description="Candidates appear here automatically when they apply or when you add them from Talent Search."
          icon={GitBranch}
        />
      ) : (
        <div className="adm-card">
          <div className="adm-table-wrap">
            <table className="adm-table">
              <thead>
                <tr>
                  <th>Candidate</th>
                  <th>Opportunity</th>
                  <th>Current Stage</th>
                  <th>Decision</th>
                  <th>Move Stage</th>
                  <th>Notes &amp; History</th>
                </tr>
              </thead>
              <tbody>
                {entries.map((entry) => (
                  <tr key={entry._id}>
                    <td>
                      <div style={{ fontWeight: 600 }}>{entry.candidateId?.name}</div>
                      <div style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)' }}>
                        {entry.candidateId?.careerProfile?.headline || ''}
                      </div>
                    </td>
                    <td>{entry.opportunityId?.title}</td>
                    <td>
                      <StatusBadge status={entry.stage} label={formatStatusLabel(entry.stage)} />
                    </td>
                    <td>{entry.decision?.outcome ? formatStatusLabel(entry.decision.outcome) : '—'}</td>
                    <td>
                      <select
                        className="adm-select"
                        value={entry.stage}
                        onChange={(e) => handleStageChange(entry._id, e.target.value)}
                      >
                        {PIPELINE_STAGES.map((st) => (
                          <option key={st} value={st}>{formatStatusLabel(st)}</option>
                        ))}
                      </select>
                    </td>
                    <td>
                      <button
                        type="button"
                        className="adm-btn adm-btn-sm"
                        onClick={() => {
                          setActiveEntry(entry);
                          setDecisionForm({
                            outcome: entry.decision?.outcome || 'PENDING',
                            summary: entry.decision?.summary || ''
                          });
                        }}
                      >
                        Notes ({(entry.privateNotes || []).length})
                      </button>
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

export default RecruiterPipelinePage;
