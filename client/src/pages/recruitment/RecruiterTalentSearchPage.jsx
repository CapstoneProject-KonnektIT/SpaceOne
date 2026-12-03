import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bookmark, Code2, MapPin, Search, UserCheck } from 'lucide-react';
import { recruiterAPI } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import LoadingState from '../../components/ui/LoadingState';
import EmptyState from '../../components/ui/EmptyState';
import PaginationBar from '../../components/ui/PaginationBar';
import StatusBadge from '../../components/ui/StatusBadge';
import { formatStatusLabel } from '../../utils/formatters';

const RecruiterTalentSearchPage = () => {
  const { activeRecruiterOrgId } = useAuth();
  const [filters, setFilters] = useState({
    q: '',
    skills: '',
    education: '',
    graduationYear: '',
    minExperience: '',
    minProjects: '',
    minCodingSolved: '',
    location: '',
    hasAchievements: false,
    sort: 'codingActivity',
    page: 1,
    limit: 12
  });
  const [candidates, setCandidates] = useState([]);
  const [meta, setMeta] = useState({ page: 1, pages: 1, total: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [savingId, setSavingId] = useState('');

  const runSearch = useCallback(async (nextFilters) => {
    setLoading(true);
    setError('');
    try {
      const res = await recruiterAPI.searchCandidates(nextFilters);
      if (res.success) {
        setCandidates(res.data?.candidates || []);
        setMeta(res.data?.meta || { page: 1, pages: 1, total: 0 });
      }
    } catch (err) {
      setError(err.message || 'Unable to search candidates.');
      setCandidates([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await recruiterAPI.searchCandidates({ page: 1, limit: 12, sort: 'codingActivity' });
        if (active && res.success) {
          setCandidates(res.data?.candidates || []);
          setMeta(res.data?.meta || { page: 1, pages: 1, total: 0 });
          setError('');
        }
      } catch (err) {
        if (active) setError(err.message || 'Unable to load talent directory.');
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [activeRecruiterOrgId]);

  const handleSubmitFilters = (e) => {
    e.preventDefault();
    const updated = { ...filters, page: 1 };
    setFilters(updated);
    runSearch(updated);
  };

  const handleToggleSave = async (candidate) => {
    setSavingId(candidate.id);
    try {
      if (candidate.isSaved) {
        await recruiterAPI.removeShortlist(candidate.id);
      } else {
        await recruiterAPI.saveCandidate({ candidateId: candidate.id });
      }
      setCandidates((prev) =>
        prev.map((c) => (c.id === candidate.id ? { ...c, isSaved: !c.isSaved } : c))
      );
    } catch (err) {
      setError(err.message || 'Unable to update shortlist.');
    } finally {
      setSavingId('');
    }
  };

  return (
    <div className="rec-shell-page">
      <div className="adm-page-header">
        <div>
          <h1 className="adm-page-title">Find Talent</h1>
          <p className="adm-page-sub">
            Search discoverable candidates strictly within their permitted Career Passport sharing preferences.
          </p>
        </div>
      </div>

      <form className="rec-filter-bar" onSubmit={handleSubmitFilters}>
        <input
          className="adm-input"
          style={{ flex: '1 1 220px' }}
          placeholder="Search name, headline, project, or keyword..."
          value={filters.q}
          onChange={(e) => setFilters((p) => ({ ...p, q: e.target.value }))}
        />
        <input
          className="adm-input"
          style={{ flex: '1 1 180px' }}
          placeholder="Skills (comma-separated)"
          value={filters.skills}
          onChange={(e) => setFilters((p) => ({ ...p, skills: e.target.value }))}
        />
        <input
          className="adm-input"
          style={{ width: 150 }}
          placeholder="Education / Degree"
          value={filters.education}
          onChange={(e) => setFilters((p) => ({ ...p, education: e.target.value }))}
        />
        <input
          className="adm-input"
          style={{ width: 120 }}
          type="number"
          placeholder="Grad Year"
          value={filters.graduationYear}
          onChange={(e) => setFilters((p) => ({ ...p, graduationYear: e.target.value }))}
        />
        <input
          className="adm-input"
          style={{ width: 115 }}
          type="number"
          min="0"
          placeholder="Min Solved"
          value={filters.minCodingSolved}
          onChange={(e) => setFilters((p) => ({ ...p, minCodingSolved: e.target.value }))}
        />
        <input
          className="adm-input"
          style={{ width: 130 }}
          placeholder="Location"
          value={filters.location}
          onChange={(e) => setFilters((p) => ({ ...p, location: e.target.value }))}
        />
        <select
          className="adm-select"
          value={filters.sort}
          onChange={(e) => setFilters((p) => ({ ...p, sort: e.target.value }))}
        >
          <option value="codingActivity">Sort: Coding Activity</option>
          <option value="experience">Sort: Experience</option>
          <option value="projects">Sort: Projects</option>
          <option value="name">Sort: Name</option>
        </select>
        <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.82rem' }}>
          <input
            type="checkbox"
            checked={filters.hasAchievements}
            onChange={(e) => setFilters((p) => ({ ...p, hasAchievements: e.target.checked }))}
          />
          Has Achievements
        </label>
        <button type="submit" className="btn btn-primary btn-sm">
          <Search size={14} />
          <span>Search</span>
        </button>
      </form>

      {error && <div className="alert-error">{error}</div>}

      {loading ? (
        <LoadingState message="Discovering permitted candidates..." />
      ) : candidates.length === 0 ? (
        <EmptyState
          title="No matching discoverable candidates"
          description="Try broadening your filters or verify that your organization is approved for talent discovery."
        />
      ) : (
        <>
          <div className="rec-grid-3">
            {candidates.map((c) => (
              <article key={c.id} className="rec-candidate-card">
                <div>
                  <div className="rec-candidate-head">
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', minWidth: 0 }}>
                      <div className="rec-avatar">
                        {c.avatarUrl ? <img src={c.avatarUrl} alt={c.name} /> : c.name.slice(0, 2).toUpperCase()}
                      </div>
                      <div style={{ minWidth: 0 }}>
                        <h3 style={{ margin: 0, fontSize: '0.96rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {c.name}
                        </h3>
                        <p style={{ margin: '0.15rem 0 0', fontSize: '0.8rem', color: 'var(--color-text-secondary)' }}>
                          {c.headline || 'SpaceOne Candidate'}
                        </p>
                      </div>
                    </div>
                    <StatusBadge status={c.discoverability} label={formatStatusLabel(c.discoverability)} />
                  </div>

                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.65rem', fontSize: '0.78rem', color: 'var(--color-text-muted)', marginTop: '0.65rem' }}>
                    {c.educationSummary && (
                      <span>
                        {c.educationSummary.degree || c.educationSummary.institution}
                        {c.graduationYear ? ` (${c.graduationYear})` : ''}
                      </span>
                    )}
                    {c.location && (
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.2rem' }}>
                        <MapPin size={12} /> {c.location}
                      </span>
                    )}
                    {c.codingSolvedCount !== null && (
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.2rem' }}>
                        <Code2 size={12} /> {c.codingSolvedCount} solved
                      </span>
                    )}
                  </div>

                  {Array.isArray(c.skills) && c.skills.length > 0 && (
                    <div className="rec-chip-row" style={{ marginTop: '0.65rem' }}>
                      {c.skills.slice(0, 6).map((skill) => (
                        <span key={skill} className="rec-chip">
                          {skill}
                        </span>
                      ))}
                    </div>
                  )}

                  {Array.isArray(c.relevantProjects) && c.relevantProjects.length > 0 && (
                    <p style={{ margin: '0.6rem 0 0', fontSize: '0.78rem', color: 'var(--color-text-secondary)' }}>
                      <strong>Projects:</strong> {c.relevantProjects.map((p) => p.title).join(', ')}
                    </p>
                  )}
                </div>

                <div style={{ display: 'flex', gap: '0.45rem', justifyContent: 'space-between', paddingTop: '0.45rem', borderTop: '1px solid var(--color-border-subtle)' }}>
                  <Link to={`/recruiter/talent/${c.id}`} className="btn btn-primary btn-sm" style={{ flex: 1 }}>
                    <UserCheck size={14} />
                    <span>View Profile</span>
                  </Link>
                  <button
                    type="button"
                    className={`btn btn-sm ${c.isSaved ? 'btn-secondary' : 'btn-outline'}`}
                    onClick={() => handleToggleSave(c)}
                    disabled={savingId === c.id}
                  >
                    <Bookmark size={14} />
                    <span>{c.isSaved ? 'Saved' : 'Save'}</span>
                  </button>
                </div>
              </article>
            ))}
          </div>

          <PaginationBar
            page={meta.page}
            pages={meta.pages}
            total={meta.total}
            onPageChange={(nextPage) => {
              const updated = { ...filters, page: nextPage };
              setFilters(updated);
              runSearch(updated);
            }}
          />
        </>
      )}
    </div>
  );
};

export default RecruiterTalentSearchPage;
