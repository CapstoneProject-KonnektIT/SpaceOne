import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bookmark, Code2, GraduationCap, MapPin, Search, UserCheck } from 'lucide-react';
import { recruiterAPI } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useRole } from '../../hooks/useRole';
import LoadingState from '../../components/ui/LoadingState';
import EmptyState from '../../components/ui/EmptyState';
import PaginationBar from '../../components/ui/PaginationBar';
import StatusBadge from '../../components/ui/StatusBadge';
import UserAvatar from '../../components/ui/UserAvatar';
import { formatStatusLabel } from '../../utils/formatters';

const RecruiterTalentSearchPage = () => {
  const { activeRecruiterOrgId, activeInstitutionId } = useAuth();
  const { isPlacementHead } = useRole();
  const isCampusPlacement = isPlacementHead(activeInstitutionId);
  const [directoryTab, setDirectoryTab] = useState(() => (isCampusPlacement ? 'campus' : 'pool'));

  const [campusFilters, setCampusFilters] = useState({
    q: '',
    departmentId: '',
    batch: '',
    placementStatus: '',
    minCgpa: '',
    page: 1,
    limit: 25
  });
  const [campusStudents, setCampusStudents] = useState([]);
  const [campusDepartments, setCampusDepartments] = useState([]);
  const [campusMeta, setCampusMeta] = useState({ page: 1, pages: 1, total: 0 });
  const [campusLoading, setCampusLoading] = useState(false);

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

  const runCampusSearch = useCallback(async (nextFilters) => {
    setCampusLoading(true);
    setError('');
    try {
      const res = await recruiterAPI.getCampusStudents({
        ...nextFilters,
        ...(activeInstitutionId ? { institutionId: activeInstitutionId } : {})
      });
      if (res.success) {
        setCampusStudents(res.data?.students || []);
        setCampusDepartments(res.data?.departments || []);
        setCampusMeta(res.data?.meta || { page: 1, pages: 1, total: 0 });
      }
    } catch (err) {
      setError(err.message || 'Unable to load campus student directory.');
      setCampusStudents([]);
    } finally {
      setCampusLoading(false);
    }
  }, [activeInstitutionId]);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [poolRes, campusRes] = await Promise.all([
          recruiterAPI.searchCandidates({ page: 1, limit: 12, sort: 'codingActivity' }),
          isCampusPlacement
            ? recruiterAPI
                .getCampusStudents({
                  page: 1,
                  limit: 25,
                  ...(activeInstitutionId ? { institutionId: activeInstitutionId } : {})
                })
                .catch(() => null)
            : Promise.resolve(null)
        ]);
        if (!active) return;
        if (poolRes.success) {
          setCandidates(poolRes.data?.candidates || []);
          setMeta(poolRes.data?.meta || { page: 1, pages: 1, total: 0 });
          setError('');
        }
        if (campusRes?.success) {
          setCampusStudents(campusRes.data?.students || []);
          setCampusDepartments(campusRes.data?.departments || []);
          setCampusMeta(campusRes.data?.meta || { page: 1, pages: 1, total: 0 });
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
  }, [activeRecruiterOrgId, activeInstitutionId, isCampusPlacement]);

  const handleSubmitCampusFilters = (e) => {
    e.preventDefault();
    const updated = { ...campusFilters, page: 1 };
    setCampusFilters(updated);
    runCampusSearch(updated);
  };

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
          <h1 className="adm-page-title">
            {directoryTab === 'campus' ? 'Campus Student Directory' : 'Find Talent'}
          </h1>
          <p className="adm-page-sub">
            {directoryTab === 'campus'
              ? 'View institution students across departments, cohorts, coding progress, and placement status.'
              : 'Search discoverable candidates strictly within their permitted Career Passport sharing preferences.'}
          </p>
        </div>
        {isCampusPlacement && (
          <div style={{ display: 'flex', gap: '0.45rem' }} role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={directoryTab === 'campus'}
              className={`btn btn-sm ${directoryTab === 'campus' ? 'btn-primary' : 'btn-outline'}`}
              onClick={() => setDirectoryTab('campus')}
            >
              <GraduationCap size={14} /> Campus Student Directory
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={directoryTab === 'pool'}
              className={`btn btn-sm ${directoryTab === 'pool' ? 'btn-primary' : 'btn-outline'}`}
              onClick={() => setDirectoryTab('pool')}
            >
              Discoverable Talent Pool
            </button>
          </div>
        )}
      </div>

      {directoryTab === 'campus' && isCampusPlacement ? (
        <>
          <form className="rec-filter-bar" onSubmit={handleSubmitCampusFilters}>
            <input
              className="adm-input"
              style={{ flex: '1 1 200px' }}
              placeholder="Search student name, email, department, skill..."
              value={campusFilters.q}
              onChange={(e) => setCampusFilters((p) => ({ ...p, q: e.target.value }))}
            />
            <select
              className="adm-select"
              value={campusFilters.departmentId}
              onChange={(e) => setCampusFilters((p) => ({ ...p, departmentId: e.target.value }))}
              aria-label="Filter by department"
            >
              <option value="">All Departments</option>
              {campusDepartments.map((d) => (
                <option key={d._id} value={d._id}>
                  {d.code} — {d.name}
                </option>
              ))}
            </select>
            <input
              className="adm-input"
              style={{ width: 120 }}
              placeholder="Batch (2026)"
              value={campusFilters.batch}
              onChange={(e) => setCampusFilters((p) => ({ ...p, batch: e.target.value }))}
            />
            <select
              className="adm-select"
              value={campusFilters.placementStatus}
              onChange={(e) => setCampusFilters((p) => ({ ...p, placementStatus: e.target.value }))}
              aria-label="Filter by placement status"
            >
              <option value="">All Placement Statuses</option>
              <option value="PLACED">Placed</option>
              <option value="IN_PROCESS">In Process</option>
              <option value="UNPLACED">Unplaced</option>
            </select>
            <input
              type="number"
              step="0.1"
              min="0"
              max="10"
              className="adm-input"
              style={{ width: 115 }}
              placeholder="Min CGPA"
              value={campusFilters.minCgpa}
              onChange={(e) => setCampusFilters((p) => ({ ...p, minCgpa: e.target.value }))}
            />
            <button type="submit" className="btn btn-primary btn-sm">
              <Search size={14} /> Filter Students
            </button>
          </form>

          {error && <div className="alert-error">{error}</div>}
          {campusLoading || loading ? (
            <LoadingState message="Loading campus student directory..." />
          ) : campusStudents.length === 0 ? (
            <EmptyState
              title="No campus students matched"
              description="Adjust department, batch, or placement status filters."
              icon={GraduationCap}
            />
          ) : (
            <div className="adm-card">
              <div className="adm-table-wrap">
                <table className="adm-table">
                  <thead>
                    <tr>
                      <th>Student</th>
                      <th>Department / Batch</th>
                      <th>CGPA</th>
                      <th>Coding / Courses</th>
                      <th>Applications</th>
                      <th>Placement Status</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {campusStudents.map((st) => (
                      <tr key={st.id}>
                        <td>
                          <div style={{ fontWeight: 600 }}>{st.name}</div>
                          <div style={{ fontSize: '0.76rem', color: 'var(--color-text-muted)' }}>
                            {st.email}
                          </div>
                        </td>
                        <td>
                          <div>{st.department ? `${st.department.code} — ${st.department.name}` : '—'}</div>
                          <div style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)' }}>
                            {st.batch || (st.graduationYear ? `Class of ${st.graduationYear}` : 'No batch')}
                          </div>
                        </td>
                        <td>{st.cgpa !== null ? st.cgpa : '—'}</td>
                        <td>
                          {st.codingSolved} solved · {st.completedCourses} courses
                        </td>
                        <td>
                          {st.applicationsCount} total ({st.selectedCount} selected)
                        </td>
                        <td>
                          <StatusBadge
                            status={st.placementStatus === 'PLACED' ? 'ACTIVE' : st.placementStatus === 'IN_PROCESS' ? 'PENDING' : 'DRAFT'}
                            label={formatStatusLabel(st.placementStatus)}
                          />
                        </td>
                        <td>
                          <Link to={`/recruiter/talent/${st.id}`} className="adm-btn adm-btn-sm">
                            Profile
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <PaginationBar
                page={campusMeta.page}
                pages={campusMeta.pages}
                total={campusMeta.total}
                onPageChange={(nextPage) => {
                  const updated = { ...campusFilters, page: nextPage };
                  setCampusFilters(updated);
                  runCampusSearch(updated);
                }}
              />
            </div>
          )}
        </>
      ) : (
        <>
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
                      <UserAvatar user={c} size={40} className="rec-avatar" />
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
        </>
      )}
    </div>
  );
};

export default RecruiterTalentSearchPage;
