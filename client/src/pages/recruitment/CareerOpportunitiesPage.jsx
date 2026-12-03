import { useEffect, useState } from 'react';
import { Bookmark, Briefcase, CheckCircle2, Flag, MapPin, Search } from 'lucide-react';
import { recruitmentAPI } from '../../services/api';
import LoadingState from '../../components/ui/LoadingState';
import EmptyState from '../../components/ui/EmptyState';
import PaginationBar from '../../components/ui/PaginationBar';
import StatusBadge from '../../components/ui/StatusBadge';
import { formatDate, formatStatusLabel } from '../../utils/formatters';
import '../../styles/recruitment.css';

const CareerOpportunitiesPage = () => {
  const [filters, setFilters] = useState({
    q: '',
    type: '',
    workMode: '',
    skills: '',
    location: '',
    savedOnly: false,
    page: 1
  });
  const [opportunities, setOpportunities] = useState([]);
  const [meta, setMeta] = useState({ page: 1, pages: 1, total: 0 });
  const [selectedOpp, setSelectedOpp] = useState(null);
  const [coverNote, setCoverNote] = useState('');
  const [reportForm, setReportForm] = useState({ open: false, reason: '', details: '' });
  const [loading, setLoading] = useState(true);
  const [applying, setApplying] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const fetchList = async (nextFilters = filters) => {
    setLoading(true);
    setError('');
    try {
      const res = await recruitmentAPI.listOpportunities({
        ...nextFilters,
        savedOnly: nextFilters.savedOnly ? 'true' : ''
      });
      if (res.success) {
        setOpportunities(res.data?.opportunities || []);
        setMeta(res.data?.meta || { page: 1, pages: 1, total: 0 });
      }
    } catch (err) {
      setError(err.message || 'Unable to load career opportunities.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await recruitmentAPI.listOpportunities({ page: 1 });
        if (active && res.success) {
          setOpportunities(res.data?.opportunities || []);
          setMeta(res.data?.meta || { page: 1, pages: 1, total: 0 });
        }
      } catch (err) {
        if (active) setError(err.message || 'Unable to load career opportunities.');
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const handleToggleSave = async (opp) => {
    try {
      if (opp.savedByMe) {
        await recruitmentAPI.unsaveOpportunity(opp._id);
      } else {
        await recruitmentAPI.saveOpportunity(opp._id);
      }
      setOpportunities((prev) =>
        prev.map((item) =>
          item._id === opp._id ? { ...item, savedByMe: !item.savedByMe } : item
        )
      );
      if (selectedOpp?._id === opp._id) {
        setSelectedOpp((prev) => (prev ? { ...prev, savedByMe: !prev.savedByMe } : prev));
      }
    } catch (err) {
      setError(err.message || 'Unable to update bookmark.');
    }
  };

  const handleApply = async (e) => {
    e.preventDefault();
    if (!selectedOpp) return;
    setApplying(true);
    setError('');
    setNotice('');
    try {
      await recruitmentAPI.applyToOpportunity(selectedOpp._id, { coverNote });
      setNotice(`Application submitted to ${selectedOpp.organization?.companyName || 'organization'} using your Career Passport.`);
      setCoverNote('');
      setOpportunities((prev) =>
        prev.map((item) =>
          item._id === selectedOpp._id ? { ...item, myApplicationStatus: 'SUBMITTED' } : item
        )
      );
      setSelectedOpp((prev) =>
        prev ? { ...prev, myApplicationStatus: 'SUBMITTED' } : prev
      );
    } catch (err) {
      setError(err.message || 'Unable to submit application.');
    } finally {
      setApplying(false);
    }
  };

  const handleSubmitReport = async (e) => {
    e.preventDefault();
    if (!selectedOpp || !reportForm.reason.trim()) return;
    try {
      await recruitmentAPI.reportOpportunity(selectedOpp._id, {
        reason: reportForm.reason,
        details: reportForm.details
      });
      setReportForm({ open: false, reason: '', details: '' });
      setNotice('Thank you. Your report has been queued for Platform Admin review.');
    } catch (err) {
      setError(err.message || 'Unable to report opportunity.');
    }
  };

  return (
    <div className="so-profile-shell" style={{ maxWidth: 1180 }}>
      <div className="adm-page-header">
        <div>
          <h1 className="adm-page-title">Career Opportunities</h1>
          <p className="adm-page-sub">
            Verified jobs, internships, and programs curated from authorized organizations. Apply using your SpaceOne Career Passport.
          </p>
        </div>
      </div>

      <form
        className="rec-filter-bar"
        onSubmit={(e) => {
          e.preventDefault();
          const next = { ...filters, page: 1 };
          setFilters(next);
          fetchList(next);
        }}
      >
        <input
          className="adm-input"
          style={{ flex: '1 1 200px' }}
          placeholder="Search title, skill, or keyword..."
          value={filters.q}
          onChange={(e) => setFilters((p) => ({ ...p, q: e.target.value }))}
        />
        <select
          className="adm-select"
          value={filters.type}
          onChange={(e) => setFilters((p) => ({ ...p, type: e.target.value }))}
        >
          <option value="">All Types</option>
          <option value="INTERNSHIP">Internship</option>
          <option value="FULL_TIME">Full Time</option>
          <option value="PART_TIME">Part Time</option>
          <option value="CONTRACT">Contract</option>
          <option value="APPRENTICESHIP">Apprenticeship</option>
          <option value="GRADUATE_PROGRAM">Graduate Program</option>
        </select>
        <select
          className="adm-select"
          value={filters.workMode}
          onChange={(e) => setFilters((p) => ({ ...p, workMode: e.target.value }))}
        >
          <option value="">Any Work Mode</option>
          <option value="REMOTE">Remote</option>
          <option value="HYBRID">Hybrid</option>
          <option value="ON_SITE">On-Site</option>
        </select>
        <input
          className="adm-input"
          style={{ width: 150 }}
          placeholder="Required skills..."
          value={filters.skills}
          onChange={(e) => setFilters((p) => ({ ...p, skills: e.target.value }))}
        />
        <input
          className="adm-input"
          style={{ width: 130 }}
          placeholder="Location..."
          value={filters.location}
          onChange={(e) => setFilters((p) => ({ ...p, location: e.target.value }))}
        />
        <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.82rem' }}>
          <input
            type="checkbox"
            checked={filters.savedOnly}
            onChange={(e) => {
              const next = { ...filters, savedOnly: e.target.checked, page: 1 };
              setFilters(next);
              fetchList(next);
            }}
          />
          Saved only
        </label>
        <button type="submit" className="btn btn-primary btn-sm">
          <Search size={14} /> Search
        </button>
      </form>

      {error && <div className="alert-error">{error}</div>}
      {notice && <div className="alert-success">{notice}</div>}

      {selectedOpp && (
        <section className="card" style={{ padding: '1.35rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '0.75rem' }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                <h2 style={{ margin: 0, fontSize: '1.2rem' }}>{selectedOpp.title}</h2>
                <StatusBadge status={selectedOpp.opportunityType} label={formatStatusLabel(selectedOpp.opportunityType)} />
              </div>
              <p style={{ margin: '0.25rem 0 0', fontSize: '0.88rem', color: 'var(--color-text-secondary)' }}>
                <strong>{selectedOpp.organization?.companyName}</strong>
                {selectedOpp.location ? ` • ${selectedOpp.location}` : ''}
                {selectedOpp.workMode ? ` (${formatStatusLabel(selectedOpp.workMode)})` : ''}
                {selectedOpp.applicationDeadline ? ` • Apply by ${formatDate(selectedOpp.applicationDeadline)}` : ''}
              </p>
            </div>
            <div style={{ display: 'flex', gap: '0.45rem' }}>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => setReportForm((p) => ({ ...p, open: !p.open }))}
              >
                <Flag size={13} /> Report
              </button>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setSelectedOpp(null)}>
                Close
              </button>
            </div>
          </div>

          <p style={{ margin: '0.9rem 0', fontSize: '0.9rem', lineHeight: 1.6, whiteSpace: 'pre-wrap' }}>
            {selectedOpp.description}
          </p>

          {selectedOpp.eligibilityCriteria && (
            <div style={{ padding: '0.7rem 0.9rem', borderRadius: 8, background: 'var(--color-surface-subtle)', marginBottom: '0.85rem', fontSize: '0.85rem' }}>
              <strong>Eligibility:</strong> {selectedOpp.eligibilityCriteria}
            </div>
          )}

          <div className="rec-chip-row" style={{ marginBottom: '1rem' }}>
            {(selectedOpp.requiredSkills || []).map((sk) => (
              <span key={sk} className="rec-chip rec-chip-accent">{sk}</span>
            ))}
          </div>

          {reportForm.open && (
            <form onSubmit={handleSubmitReport} style={{ padding: '0.85rem', borderRadius: 8, border: '1px solid var(--color-border)', marginBottom: '0.85rem', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
              <strong>Report Opportunity Concern</strong>
              <input
                required
                className="adm-input"
                placeholder="Reason (e.g. misleading requirements, spam)"
                value={reportForm.reason}
                onChange={(e) => setReportForm((p) => ({ ...p, reason: e.target.value }))}
              />
              <textarea
                rows={2}
                placeholder="Additional details (optional)"
                value={reportForm.details}
                onChange={(e) => setReportForm((p) => ({ ...p, details: e.target.value }))}
              />
              <button type="submit" className="btn btn-secondary btn-sm" style={{ alignSelf: 'flex-start' }}>
                Submit Report
              </button>
            </form>
          )}

          {selectedOpp.myApplicationStatus ? (
            <div className="alert-success" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
              <CheckCircle2 size={16} />
              <span>Application already submitted ({formatStatusLabel(selectedOpp.myApplicationStatus)})</span>
            </div>
          ) : (
            <form onSubmit={handleApply} style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem', paddingTop: '0.75rem', borderTop: '1px solid var(--color-border-subtle)' }}>
              <label htmlFor="opp-cover-note" style={{ fontWeight: 600, fontSize: '0.86rem' }}>
                Apply using your consented SpaceOne Career Passport
              </label>
              <textarea
                id="opp-cover-note"
                rows={2}
                placeholder="Optional cover note highlighting relevant projects or coursework..."
                value={coverNote}
                onChange={(e) => setCoverNote(e.target.value)}
              />
              <button type="submit" className="btn btn-primary btn-sm" style={{ alignSelf: 'flex-start' }} disabled={applying}>
                {applying ? 'Submitting Application...' : 'Submit Application'}
              </button>
            </form>
          )}
        </section>
      )}

      {loading ? (
        <LoadingState message="Loading published opportunities..." />
      ) : opportunities.length === 0 ? (
        <EmptyState
          title="No matching opportunities found"
          description="Check back soon or adjust your search filters."
          icon={Briefcase}
        />
      ) : (
        <>
          <div className="rec-grid-2">
            {opportunities.map((opp) => (
              <article key={opp._id} className="rec-candidate-card">
                <div>
                  <div className="rec-candidate-head">
                    <div>
                      <h3 style={{ margin: 0, fontSize: '1.02rem' }}>{opp.title}</h3>
                      <p style={{ margin: '0.2rem 0 0', fontSize: '0.84rem', color: 'var(--color-text-secondary)' }}>
                        {opp.organization?.companyName || 'Organization'}
                      </p>
                    </div>
                    <StatusBadge status={opp.opportunityType} label={formatStatusLabel(opp.opportunityType)} />
                  </div>

                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.65rem', fontSize: '0.78rem', color: 'var(--color-text-muted)', marginTop: '0.5rem' }}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.2rem' }}>
                      <MapPin size={12} /> {opp.location || 'Remote'} ({formatStatusLabel(opp.workMode)})
                    </span>
                    {opp.applicationDeadline && <span>Due {formatDate(opp.applicationDeadline)}</span>}
                  </div>

                  <div className="rec-chip-row" style={{ marginTop: '0.65rem' }}>
                    {(opp.requiredSkills || []).slice(0, 5).map((sk) => (
                      <span key={sk} className="rec-chip">{sk}</span>
                    ))}
                  </div>
                </div>

                <div style={{ display: 'flex', gap: '0.5rem', justifyContent: 'space-between', alignItems: 'center', paddingTop: '0.5rem', borderTop: '1px solid var(--color-border-subtle)' }}>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => setSelectedOpp(opp)}
                  >
                    {opp.myApplicationStatus ? 'View Application' : 'View & Apply'}
                  </button>
                  <button
                    type="button"
                    className={`btn btn-sm ${opp.savedByMe ? 'btn-secondary' : 'btn-outline'}`}
                    onClick={() => handleToggleSave(opp)}
                  >
                    <Bookmark size={14} /> {opp.savedByMe ? 'Saved' : 'Save'}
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
              const next = { ...filters, page: nextPage };
              setFilters(next);
              fetchList(next);
            }}
          />
        </>
      )}
    </div>
  );
};

export default CareerOpportunitiesPage;
