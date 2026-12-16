import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Compass, ShieldAlert, Search, UserCheck, Briefcase, GitCompare } from 'lucide-react';
import { aiAPI, recruiterAPI } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import EmptyState from '../../components/ui/EmptyState';
import LoadingState from '../../components/ui/LoadingState';
import AiDisclaimerBanner from '../../components/ai/AiDisclaimerBanner';
import AiFeedbackControls from '../../components/ai/AiFeedbackControls';
import '../../styles/aiIntelligence.css';

const EXAMPLE_QUERY =
  'Find final-year computer science students with strong Java, Spring Boot and PostgreSQL skills, good coding activity and at least two relevant projects.';

const RecruiterAiSearchPage = () => {
  const { activeRecruiterOrgId, activeInstitutionId } = useAuth();
  const [activeTab, setActiveTab] = useState('search'); // 'search' | 'match' | 'compare'

  // Tab 1: NL Search + Conversational Refinement
  const [prompt, setPrompt] = useState('');
  const [conversationId, setConversationId] = useState('');
  const [previousCriteria, setPreviousCriteria] = useState(null);
  const [refinementPrompt, setRefinementPrompt] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [response, setResponse] = useState(null);

  // Tab 2: Opportunity Matching
  const [opportunities, setOpportunities] = useState([]);
  const [selectedOppId, setSelectedOppId] = useState('');
  const [matchLoading, setMatchLoading] = useState(false);
  const [matchError, setMatchError] = useState('');
  const [matchEnvelope, setMatchEnvelope] = useState(null);

  // Tab 3: Candidate Comparison
  const [selectedCompareIds, setSelectedCompareIds] = useState([]);
  const [compareSkillsText, setCompareSkillsText] = useState('Java, Spring Boot, PostgreSQL');
  const [compareLoading, setCompareLoading] = useState(false);
  const [compareError, setCompareError] = useState('');
  const [compareEnvelope, setCompareEnvelope] = useState(null);

  useEffect(() => {
    recruiterAPI
      .listOpportunities({ limit: 30 })
      .then((res) => {
        const list = res.data?.opportunities || [];
        setOpportunities(list);
        setSelectedOppId(list[0]?._id || '');
      })
      .catch(() => {});
  }, [activeRecruiterOrgId, activeInstitutionId]);

  const executeSearch = async (queryText, isRefinement = false) => {
    setLoading(true);
    setError('');
    try {
      const res = await aiAPI.recruiterSearch({
        prompt: queryText,
        limit: 12,
        ...(isRefinement && previousCriteria ? { previousCriteria } : {}),
        ...(isRefinement && conversationId ? { conversationId } : {})
      });
      if (res.success) {
        setResponse(res.data);
        setPreviousCriteria(res.data?.parsedCriteria || null);
        if (res.data?.conversationId) setConversationId(res.data.conversationId);
        if (isRefinement) setRefinementPrompt('');
      }
    } catch (err) {
      setError(err.message || 'Unable to execute AI talent search.');
      setResponse(null);
    } finally {
      setLoading(false);
    }
  };

  const handleSearch = async (e) => {
    e.preventDefault();
    if (!prompt.trim()) return;
    await executeSearch(prompt.trim(), false);
  };

  const handleRefine = async (e) => {
    e.preventDefault();
    if (!refinementPrompt.trim()) return;
    await executeSearch(refinementPrompt.trim(), true);
  };

  const handleOpportunityMatch = async (e) => {
    e.preventDefault();
    if (!selectedOppId) return;
    setMatchLoading(true);
    setMatchError('');
    try {
      const res = await aiAPI.recruiterMatch({ opportunityId: selectedOppId, limit: 12 });
      setMatchEnvelope(res.data || null);
    } catch (err) {
      setMatchError(err.message || 'Unable to match candidates for this opportunity.');
    } finally {
      setMatchLoading(false);
    }
  };

  const toggleCompareCandidate = (candidateId) => {
    setSelectedCompareIds((prev) =>
      prev.includes(candidateId)
        ? prev.filter((id) => id !== candidateId)
        : prev.length < 5
          ? [...prev, candidateId]
          : prev
    );
  };

  const handleCompare = async () => {
    if (selectedCompareIds.length < 2) {
      setCompareError('Select between 2 and 5 candidates from Search or Opportunity Match first.');
      return;
    }
    setCompareLoading(true);
    setCompareError('');
    try {
      const res = await aiAPI.recruiterCompare({
        candidateIds: selectedCompareIds,
        opportunityId: selectedOppId || undefined,
        requiredSkills: compareSkillsText
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
      });
      setCompareEnvelope(res.data || null);
    } catch (err) {
      setCompareError(err.message || 'Unable to compare selected candidates.');
    } finally {
      setCompareLoading(false);
    }
  };

  return (
    <div className="rec-shell-page">
      <div className="adm-page-header">
        <div>
          <h1 className="adm-page-title">AI Talent Intelligence</h1>
          <p className="adm-page-sub">
            Explainable candidate search, opportunity matching, and comparison across consented Career Passport profiles.
          </p>
        </div>
        {selectedCompareIds.length > 0 && (
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => setActiveTab('compare')}
          >
            <GitCompare size={14} />
            <span>Compare Selected ({selectedCompareIds.length})</span>
          </button>
        )}
      </div>

      <div className="ai-tabs-row" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'search'}
          className={`ai-tab-pill ${activeTab === 'search' ? 'active' : ''}`}
          onClick={() => setActiveTab('search')}
        >
          <Search size={14} />
          <span>Natural Language Search</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'match'}
          className={`ai-tab-pill ${activeTab === 'match' ? 'active' : ''}`}
          onClick={() => setActiveTab('match')}
        >
          <Briefcase size={14} />
          <span>Opportunity Matching</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'compare'}
          className={`ai-tab-pill ${activeTab === 'compare' ? 'active' : ''}`}
          onClick={() => setActiveTab('compare')}
        >
          <GitCompare size={14} />
          <span>Candidate Comparison ({selectedCompareIds.length})</span>
        </button>
      </div>

      {activeTab === 'search' && (
        <>
          <form className="card" style={{ padding: '1.25rem' }} onSubmit={handleSearch}>
            <label htmlFor="ai-talent-prompt" style={{ display: 'block', fontWeight: 600, marginBottom: '0.5rem' }}>
              Describe your ideal candidate requirements
            </label>
            <textarea
              id="ai-talent-prompt"
              rows={3}
              style={{ width: '100%' }}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder={EXAMPLE_QUERY}
              required
              minLength={5}
            />
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '0.75rem', flexWrap: 'wrap', gap: '0.5rem' }}>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setPrompt(EXAMPLE_QUERY)}
              >
                Use Example Requirement
              </button>
              <button type="submit" className="btn btn-primary btn-sm" disabled={loading}>
                <Search size={14} />
                <span>{loading ? 'Analyzing Talent Pool...' : 'Find Matching Talent'}</span>
              </button>
            </div>
          </form>

          {response && (
            <form className="card" style={{ padding: '0.95rem 1.15rem', display: 'flex', gap: '0.6rem', flexWrap: 'wrap', alignItems: 'center' }} onSubmit={handleRefine}>
              <input
                className="form-input"
                style={{ flex: '1 1 260px' }}
                placeholder='Refine search (e.g. "Require Docker and at least 1 coding solution")'
                value={refinementPrompt}
                onChange={(e) => setRefinementPrompt(e.target.value)}
                minLength={5}
              />
              <button type="submit" className="btn btn-secondary btn-sm" disabled={loading}>
                Refine Criteria
              </button>
            </form>
          )}

          {error && <div className="alert-error">{error}</div>}
          {loading && <LoadingState message="Parsing requirements and evaluating consented profiles..." />}

          {response && !loading && (
            <>
              <div className="rec-banner">
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                  <Compass size={16} strokeWidth={1.5} style={{ color: 'var(--color-text-secondary)' }} />
                  <span>
                    <strong>Mode:</strong>{' '}
                    {response.aiMode === 'GEMINI_HYBRID'
                      ? `Gemini Hybrid (${response.geminiStatus?.model || 'gemini'}) + Deterministic Eligibility`
                      : 'Deterministic Structured Engine'}
                  </span>
                  {(response.parsedCriteria?.skills || []).map((sk) => (
                    <span key={sk} className="rec-chip rec-chip-accent">{sk}</span>
                  ))}
                </div>
              </div>

              <div className="rec-banner rec-banner-warn">
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <ShieldAlert size={16} />
                  <span>{response.humanReviewNotice}</span>
                </div>
              </div>

              {(response.results || []).length === 0 ? (
                <EmptyState
                  title="No matching discoverable candidates"
                  description="No opted-in candidates currently match your hard criteria. Try loosening project or year requirements."
                />
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
                  {response.results.map((item) => {
                    const isPicked = selectedCompareIds.includes(item.candidate.id);
                    return (
                      <article key={item.candidate.id} className="card" style={{ padding: '1.15rem' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '0.75rem' }}>
                          <div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
                              <h3 style={{ margin: 0, fontSize: '1.02rem' }}>{item.candidate.name}</h3>
                              <span className="rec-ai-score-pill">{item.matchPercentage}% Match</span>
                            </div>
                            <p style={{ margin: '0.25rem 0 0', fontSize: '0.84rem', color: 'var(--color-text-secondary)' }}>
                              {item.candidate.headline || 'Discoverable SpaceOne Learner'}
                            </p>
                          </div>
                          <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap' }}>
                            <button
                              type="button"
                              className={`btn btn-sm ${isPicked ? 'btn-primary' : 'btn-outline'}`}
                              onClick={() => toggleCompareCandidate(item.candidate.id)}
                            >
                              {isPicked ? 'Selected for Compare' : 'Select Compare'}
                            </button>
                            <Link to={`/recruiter/talent/${item.candidate.id}`} className="btn btn-secondary btn-sm">
                              <UserCheck size={14} />
                              <span>Inspect Career Passport</span>
                            </Link>
                          </div>
                        </div>

                        <p style={{ margin: '0.7rem 0 0.55rem', fontSize: '0.88rem', lineHeight: 1.5 }}>
                          {item.explanation}
                        </p>

                        {(item.evidence || []).length > 0 && (
                          <ul style={{ margin: '0.5rem 0 0', paddingLeft: '1.2rem', fontSize: '0.82rem', color: 'var(--color-text-secondary)' }}>
                            {item.evidence.map((ev, idx) => (
                              <li key={`${item.candidate.id}-ev-${idx}`}>{ev}</li>
                            ))}
                          </ul>
                        )}
                      </article>
                    );
                  })}
                  <AiFeedbackControls feature="RECRUITER_SEARCH" />
                </div>
              )}
            </>
          )}
        </>
      )}

      {activeTab === 'match' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <form className="card" style={{ padding: '1.15rem', display: 'flex', gap: '0.75rem', flexWrap: 'wrap', alignItems: 'flex-end' }} onSubmit={handleOpportunityMatch}>
            <div style={{ flex: '1 1 280px' }}>
              <label style={{ fontSize: '0.82rem', fontWeight: 600 }}>Organization Opportunity</label>
              <select className="form-input" value={selectedOppId} onChange={(e) => setSelectedOppId(e.target.value)}>
                <option value="">Select an opportunity...</option>
                {opportunities.map((opp) => (
                  <option key={opp._id} value={opp._id}>
                    {opp.title} ({opp.opportunityType})
                  </option>
                ))}
              </select>
            </div>
            <button type="submit" className="btn btn-primary btn-sm" disabled={!selectedOppId || matchLoading}>
              {matchLoading ? 'Matching...' : 'Match Discoverable Candidates'}
            </button>
          </form>

          {matchError && <div className="alert-error">{matchError}</div>}
          {matchEnvelope && (
            <>
              <AiDisclaimerBanner aiMeta={matchEnvelope.aiMeta} />
              {(matchEnvelope.verifiedData?.matches || []).length === 0 ? (
                <EmptyState title="No matching discoverable candidates" description="Adjust skill requirements or wait for matching opted-in profiles." />
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.8rem' }}>
                  {matchEnvelope.verifiedData.matches.map((m) => (
                    <article key={m.candidate.id} className="card" style={{ padding: '1rem' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
                        <div>
                          <strong>{m.candidate.name}</strong> <span className="rec-ai-score-pill">{m.matchPercentage}% Match</span>
                        </div>
                        <div style={{ display: 'flex', gap: '0.4rem' }}>
                          <button type="button" className="btn btn-outline btn-sm" onClick={() => toggleCompareCandidate(m.candidate.id)}>
                            {selectedCompareIds.includes(m.candidate.id) ? 'Selected' : 'Add to Compare'}
                          </button>
                          <Link to={`/recruiter/talent/${m.candidate.id}`} className="btn btn-secondary btn-sm">Profile</Link>
                        </div>
                      </div>
                      <p style={{ margin: '0.5rem 0 0', fontSize: '0.85rem' }}>{m.explanation}</p>
                    </article>
                  ))}
                  <AiFeedbackControls feature="RECRUITER_MATCH" />
                </div>
              )}
            </>
          )}
        </div>
      )}

      {activeTab === 'compare' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <div className="card" style={{ padding: '1.15rem', display: 'flex', gap: '0.75rem', flexWrap: 'wrap', alignItems: 'flex-end' }}>
            <div style={{ flex: '1 1 280px' }}>
              <label style={{ fontSize: '0.82rem', fontWeight: 600 }}>Target Skills Baseline ({selectedCompareIds.length}/5 candidates selected)</label>
              <input className="form-input" value={compareSkillsText} onChange={(e) => setCompareSkillsText(e.target.value)} />
            </div>
            <button type="button" className="btn btn-primary btn-sm" disabled={compareLoading || selectedCompareIds.length < 2} onClick={handleCompare}>
              {compareLoading ? 'Comparing...' : 'Run Evidence Comparison'}
            </button>
          </div>
          {compareError && <div className="alert-error">{compareError}</div>}
          {compareEnvelope && (
            <>
              <AiDisclaimerBanner aiMeta={compareEnvelope.aiMeta} />
              {compareEnvelope.aiInsights?.summary && (
                <div className="card" style={{ padding: '1rem' }}>
                  <strong>AI Synthesis</strong>
                  <p style={{ margin: '0.35rem 0 0', fontSize: '0.86rem' }}>{compareEnvelope.aiInsights.summary}</p>
                </div>
              )}
              <div className="card" style={{ padding: '1rem', overflowX: 'auto' }}>
                <table className="adm-table">
                  <thead>
                    <tr>
                      <th>Candidate</th>
                      <th>Match %</th>
                      <th>Skills Coverage</th>
                      <th>Coding Solved</th>
                      <th>Projects</th>
                      <th>Experience</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(compareEnvelope.verifiedData?.comparisonMatrix || []).map((row) => (
                      <tr key={row.candidateId}>
                        <td><strong>{row.name}</strong></td>
                        <td>{row.score}%</td>
                        <td>{row.skillCoverageRatio}</td>
                        <td>{row.codingSolved}</td>
                        <td>{row.projectsCount}</td>
                        <td>{row.experienceYears} yr(s)</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <AiFeedbackControls feature="RECRUITER_COMPARE" />
            </>
          )}
        </div>
      )}
    </div>
  );
};

export default RecruiterAiSearchPage;
