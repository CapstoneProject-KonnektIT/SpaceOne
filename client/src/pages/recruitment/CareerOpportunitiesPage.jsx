import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Bookmark,
  Briefcase,
  Building2,
  CheckCircle2,
  ExternalLink,
  FileUp,
  Flag,
  MapPin,
  Search
} from 'lucide-react';
import { recruitmentAPI } from '../../services/api';
import { useRole } from '../../hooks/useRole';
import { INSTITUTION_ROLES } from '../../constants/rbac';
import LoadingState from '../../components/ui/LoadingState';
import EmptyState from '../../components/ui/EmptyState';
import PaginationBar from '../../components/ui/PaginationBar';
import StatusBadge from '../../components/ui/StatusBadge';
import { formatDate, formatStatusLabel } from '../../utils/formatters';
import '../../styles/recruitment.css';

const formatCompensation = (comp) => {
  if (!comp || !comp.visible || (comp.min == null && comp.max == null)) return null;
  const curr = comp.currency || 'USD';
  const period = comp.period ? ` / ${formatStatusLabel(comp.period).toLowerCase()}` : '';
  if (comp.min != null && comp.max != null) {
    return `${curr} ${Number(comp.min).toLocaleString()} – ${Number(comp.max).toLocaleString()}${period}`;
  }
  const single = comp.min ?? comp.max;
  return `${curr} ${Number(single).toLocaleString()}${period}`;
};

const CompanyLogoBadge = ({ logoUrl, companyName }) => {
  if (logoUrl) {
    return (
      <img
        src={logoUrl}
        alt={`${companyName || 'Company'} logo`}
        style={{
          width: 40,
          height: 40,
          borderRadius: 10,
          objectFit: 'cover',
          border: '1px solid var(--color-border-subtle)',
          flexShrink: 0
        }}
      />
    );
  }
  const initial = (companyName || 'C').trim().charAt(0).toUpperCase();
  return (
    <div
      aria-hidden="true"
      style={{
        width: 40,
        height: 40,
        borderRadius: 10,
        background: 'rgba(99, 102, 241, 0.14)',
        color: 'var(--color-primary, #6366f1)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        fontWeight: 700,
        fontSize: '0.95rem',
        flexShrink: 0
      }}
    >
      {initial}
    </div>
  );
};

const CareerOpportunitiesPage = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const { institutionScopes, canonicalPlatformRole } = useRole();
  const hasStudentScope =
    institutionScopes.some((s) => s.role === INSTITUTION_ROLES.STUDENT) ||
    canonicalPlatformRole === 'STUDENT';
  const isCampusScope = hasStudentScope && searchParams.get('scope') === 'campus';

  const [filters, setFilters] = useState({
    q: '',
    title: '',
    company: '',
    industry: '',
    type: '',
    workMode: '',
    skills: '',
    location: '',
    minCompensation: '',
    deadlineDays: '',
    graduationYear: '',
    savedOnly: false,
    page: 1
  });
  const [opportunities, setOpportunities] = useState([]);
  const [meta, setMeta] = useState({ page: 1, pages: 1, total: 0 });
  const [selectedOpp, setSelectedOpp] = useState(null);
  const [eligibilityInfo, setEligibilityInfo] = useState(null);
  const [savedResume, setSavedResume] = useState(null);

  // Guided multi-step apply workflow (1: Resume & Details, 2: Review & Confirm, 3: Confirmed)
  const [applyOpen, setApplyOpen] = useState(false);
  const [applyStep, setApplyStep] = useState(1);
  const [resumeMode, setResumeMode] = useState('PROFILE'); // PROFILE | UPLOAD | LINK | NONE
  const [uploadedResume, setUploadedResume] = useState(null);
  const [resumeUrl, setResumeUrl] = useState('');
  const [uploadingResume, setUploadingResume] = useState(false);
  const [coverNote, setCoverNote] = useState('');
  const [qualifications, setQualifications] = useState({
    highestQualification: '',
    experienceYears: '',
    headline: '',
    portfolioUrl: ''
  });

  const [reportForm, setReportForm] = useState({ open: false, reason: '', details: '' });
  const [loading, setLoading] = useState(true);
  const [applying, setApplying] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const fetchList = async (nextFilters = filters, campusFlag = isCampusScope) => {
    setLoading(true);
    setError('');
    try {
      const res = await recruitmentAPI.listOpportunities({
        ...nextFilters,
        campusOnly: campusFlag ? 'true' : '',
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
        const [oppRes, resRes] = await Promise.all([
          recruitmentAPI.listOpportunities({
            page: 1,
            campusOnly: isCampusScope ? 'true' : ''
          }),
          recruitmentAPI.getMyResume().catch(() => ({ success: false }))
        ]);
        if (!active) return;
        if (oppRes.success) {
          setOpportunities(oppRes.data?.opportunities || []);
          setMeta(oppRes.data?.meta || { page: 1, pages: 1, total: 0 });
        }
        if (resRes.success && resRes.data?.resume) {
          setSavedResume(resRes.data.resume);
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
  }, [isCampusScope]);

  const handleSelectOpportunity = async (opp) => {
    setError('');
    setNotice('');
    setApplyOpen(false);
    setApplyStep(1);
    setEligibilityInfo(opp.eligibility || null);
    setSelectedOpp(opp);

    try {
      const [detailRes, eligRes] = await Promise.all([
        recruitmentAPI.getOpportunity(opp._id).catch(() => ({ success: false })),
        recruitmentAPI.checkEligibility(opp._id).catch(() => ({ success: false }))
      ]);
      if (detailRes.success && detailRes.data?.opportunity) {
        setSelectedOpp((prev) =>
          prev?._id === opp._id ? { ...prev, ...detailRes.data.opportunity } : prev
        );
      }
      if (eligRes.success && eligRes.data) {
        setEligibilityInfo(eligRes.data);
      }
    } catch {
      // Keep card-level eligibility summary cleanly
    }
  };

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
      setError(err.message || 'Unable to update saved state.');
    }
  };

  const handleResumeFileSelect = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    if (file.size > 4 * 1024 * 1024) {
      setError('Resume file must be 4 MB or smaller.');
      return;
    }

    setUploadingResume(true);
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const res = await recruitmentAPI.uploadResume({
          fileName: file.name,
          mimeType: file.type,
          contentBase64: reader.result
        });
        if (res.success && res.data?.resume) {
          setUploadedResume(res.data.resume);
          setSavedResume(res.data.resume);
          setResumeMode('UPLOAD');
          setNotice(`Uploaded ${res.data.resume.fileName} securely.`);
        }
      } catch (err) {
        setError(err.message || 'Unable to upload resume file.');
      } finally {
        setUploadingResume(false);
      }
    };
    reader.onerror = () => {
      setUploadingResume(false);
      setError('Unable to read selected file.');
    };
    reader.readAsDataURL(file);
  };

  const resolvedResumeSummary = () => {
    if (resumeMode === 'UPLOAD' && uploadedResume) {
      return { source: 'UPLOAD', ...uploadedResume };
    }
    if (resumeMode === 'PROFILE' && savedResume?.resumeId) {
      return { source: 'PROFILE', ...savedResume };
    }
    if (resumeMode === 'LINK' && resumeUrl.trim()) {
      return { source: 'LINK', url: resumeUrl.trim(), fileName: 'External Resume Link' };
    }
    return { source: 'NONE' };
  };

  const handleConfirmApply = async () => {
    if (!selectedOpp) return;
    setApplying(true);
    setError('');
    setNotice('');
    try {
      const chosenResume = resolvedResumeSummary();
      await recruitmentAPI.applyToOpportunity(selectedOpp._id, {
        coverNote,
        resume: chosenResume,
        applicantQualifications: {
          highestQualification: qualifications.highestQualification,
          experienceYears: qualifications.experienceYears,
          headline: qualifications.headline,
          portfolioUrl: qualifications.portfolioUrl
        }
      });
      setApplyStep(3);
      setNotice(
        `Application submitted to ${selectedOpp.organization?.companyName || selectedOpp.companyName || 'employer'} using your Career Passport.`
      );
      setOpportunities((prev) =>
        prev.map((item) =>
          item._id === selectedOpp._id ? { ...item, myApplicationStatus: 'APPLIED' } : item
        )
      );
      setSelectedOpp((prev) =>
        prev ? { ...prev, myApplicationStatus: 'APPLIED' } : prev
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

  const activeEligibility = eligibilityInfo || selectedOpp?.eligibility || null;
  const isEligibleToApply = activeEligibility ? activeEligibility.eligible : true;

  return (
    <div className="so-profile-shell" style={{ maxWidth: 1180 }}>
      <div className="adm-page-header" style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.75rem' }}>
        <div>
          <h1 className="adm-page-title">
            {isCampusScope ? 'Campus Placement Opportunities' : 'Career Opportunities'}
          </h1>
          <p className="adm-page-sub">
            {isCampusScope
              ? 'Institution-curated placement roles for enrolled students at your campus.'
              : 'Discover verified public roles from direct employers and authorized opportunities matching your SpaceOne account.'}
          </p>
        </div>

        {hasStudentScope && (
          <div style={{ display: 'flex', gap: '0.45rem', alignItems: 'center' }}>
            <button
              type="button"
              className={`btn btn-sm ${!isCampusScope ? 'btn-primary' : 'btn-outline'}`}
              onClick={() => setSearchParams({})}
            >
              All Opportunities
            </button>
            <button
              type="button"
              className={`btn btn-sm ${isCampusScope ? 'btn-primary' : 'btn-outline'}`}
              onClick={() => setSearchParams({ scope: 'campus' })}
            >
              Campus Placement
            </button>
          </div>
        )}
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
          style={{ flex: '1 1 180px' }}
          placeholder="Search keyword or skill..."
          value={filters.q}
          onChange={(e) => setFilters((p) => ({ ...p, q: e.target.value }))}
        />
        <input
          className="adm-input"
          style={{ width: 145 }}
          placeholder="Job title..."
          value={filters.title}
          onChange={(e) => setFilters((p) => ({ ...p, title: e.target.value }))}
        />
        <input
          className="adm-input"
          style={{ width: 140 }}
          placeholder="Company..."
          value={filters.company}
          onChange={(e) => setFilters((p) => ({ ...p, company: e.target.value }))}
        />
        <input
          className="adm-input"
          style={{ width: 135 }}
          placeholder="Industry..."
          value={filters.industry}
          onChange={(e) => setFilters((p) => ({ ...p, industry: e.target.value }))}
        />
        <select
          className="adm-select"
          value={filters.type}
          onChange={(e) => setFilters((p) => ({ ...p, type: e.target.value }))}
        >
          <option value="">All Employment Types</option>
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
          style={{ width: 140 }}
          placeholder="Required skills..."
          value={filters.skills}
          onChange={(e) => setFilters((p) => ({ ...p, skills: e.target.value }))}
        />
        <input
          className="adm-input"
          style={{ width: 125 }}
          placeholder="Location..."
          value={filters.location}
          onChange={(e) => setFilters((p) => ({ ...p, location: e.target.value }))}
        />
        <input
          type="number"
          className="adm-input"
          style={{ width: 125 }}
          placeholder="Min comp..."
          min={0}
          value={filters.minCompensation}
          onChange={(e) => setFilters((p) => ({ ...p, minCompensation: e.target.value }))}
        />
        <select
          className="adm-select"
          value={filters.deadlineDays}
          onChange={(e) => setFilters((p) => ({ ...p, deadlineDays: e.target.value }))}
        >
          <option value="">Any Deadline</option>
          <option value="7">Due within 7 days</option>
          <option value="14">Due within 14 days</option>
          <option value="30">Due within 30 days</option>
        </select>
        <input
          type="number"
          className="adm-input"
          style={{ width: 105 }}
          placeholder="Grad year"
          min={2000}
          max={2040}
          value={filters.graduationYear}
          onChange={(e) => setFilters((p) => ({ ...p, graduationYear: e.target.value }))}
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
        <section className="card" style={{ padding: '1.35rem', marginBottom: '1rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '0.75rem' }}>
            <div style={{ display: 'flex', gap: '0.85rem', alignItems: 'flex-start' }}>
              <CompanyLogoBadge
                logoUrl={selectedOpp.organization?.logoUrl || selectedOpp.companyLogo}
                companyName={selectedOpp.organization?.companyName || selectedOpp.companyName}
              />
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                  <h2 style={{ margin: 0, fontSize: '1.2rem' }}>{selectedOpp.title}</h2>
                  <StatusBadge status={selectedOpp.opportunityType} label={formatStatusLabel(selectedOpp.opportunityType)} />
                  <StatusBadge status={selectedOpp.visibility || 'PUBLIC'} label={formatStatusLabel(selectedOpp.visibility || 'PUBLIC')} />
                </div>
                <p style={{ margin: '0.25rem 0 0', fontSize: '0.88rem', color: 'var(--color-text-secondary)' }}>
                  <strong>{selectedOpp.organization?.companyName || selectedOpp.companyName}</strong>
                  {(selectedOpp.industry || selectedOpp.organization?.industry)
                    ? ` • ${selectedOpp.industry || selectedOpp.organization?.industry}`
                    : ''}
                  {selectedOpp.location ? ` • ${selectedOpp.location}` : ''}
                  {selectedOpp.workMode ? ` (${formatStatusLabel(selectedOpp.workMode)})` : ''}
                  {selectedOpp.applicationDeadline ? ` • Apply by ${formatDate(selectedOpp.applicationDeadline)}` : ''}
                </p>
                {formatCompensation(selectedOpp.compensation) && (
                  <p style={{ margin: '0.2rem 0 0', fontSize: '0.84rem', fontWeight: 600 }}>
                    Compensation: {formatCompensation(selectedOpp.compensation)}
                  </p>
                )}
              </div>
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

          {/* Company Profile Box */}
          {(selectedOpp.organization?.description || selectedOpp.organization?.website || selectedOpp.organization?.headquarters || selectedOpp.companyDescription) && (
            <div
              style={{
                margin: '0.9rem 0',
                padding: '0.8rem 0.95rem',
                borderRadius: 8,
                background: 'var(--color-surface-subtle)',
                fontSize: '0.85rem'
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap', marginBottom: '0.35rem' }}>
                <strong style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                  <Building2 size={14} /> Company Profile — {selectedOpp.organization?.companyName || selectedOpp.companyName}
                </strong>
                <div style={{ display: 'flex', gap: '0.75rem', fontSize: '0.8rem', color: 'var(--color-text-muted)' }}>
                  {selectedOpp.organization?.headquarters && <span>{selectedOpp.organization.headquarters}</span>}
                  {selectedOpp.organization?.organizationSize && <span>{selectedOpp.organization.organizationSize} employees</span>}
                  {selectedOpp.organization?.website && (
                    <a href={selectedOpp.organization.website} target="_blank" rel="noopener noreferrer" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.2rem' }}>
                      Website <ExternalLink size={12} />
                    </a>
                  )}
                </div>
              </div>
              <p style={{ margin: 0, color: 'var(--color-text-secondary)', lineHeight: 1.5 }}>
                {selectedOpp.companyDescription || selectedOpp.organization?.description}
              </p>
            </div>
          )}

          <p style={{ margin: '0.9rem 0', fontSize: '0.9rem', lineHeight: 1.6, whiteSpace: 'pre-wrap' }}>
            {selectedOpp.description}
          </p>

          {/* Eligibility Breakdown */}
          <div style={{ padding: '0.75rem 0.9rem', borderRadius: 8, background: 'var(--color-surface-subtle)', marginBottom: '0.85rem', fontSize: '0.85rem' }}>
            <div><strong>Eligibility Requirements:</strong></div>
            <ul style={{ margin: '0.35rem 0 0', paddingLeft: '1.15rem', lineHeight: 1.55 }}>
              {selectedOpp.eligibilityCriteria && <li>{selectedOpp.eligibilityCriteria}</li>}
              {selectedOpp.educationRequirement && <li>Education: {selectedOpp.educationRequirement}</li>}
              {selectedOpp.experienceRequirement && <li>Experience: {selectedOpp.experienceRequirement}</li>}
              {selectedOpp.minCgpa != null && <li>Minimum CGPA: {selectedOpp.minCgpa}</li>}
              {Array.isArray(selectedOpp.eligibleGraduationYears) && selectedOpp.eligibleGraduationYears.length > 0 && (
                <li>Graduation Years: {selectedOpp.eligibleGraduationYears.join(', ')}</li>
              )}
              {(selectedOpp.additionalQualifications || []).map((qItem, idx) => (
                <li key={idx}>{qItem}</li>
              ))}
              {!selectedOpp.eligibilityCriteria &&
                !selectedOpp.educationRequirement &&
                !selectedOpp.experienceRequirement &&
                selectedOpp.minCgpa == null &&
                (!selectedOpp.eligibleGraduationYears || selectedOpp.eligibleGraduationYears.length === 0) &&
                (!selectedOpp.additionalQualifications || selectedOpp.additionalQualifications.length === 0) && (
                  <li>Open to all eligible registered SpaceOne users.</li>
                )}
            </ul>
          </div>

          {activeEligibility && (
            <div
              className={activeEligibility.eligible ? 'alert-success' : 'alert-error'}
              style={{ marginBottom: '0.85rem', fontSize: '0.84rem' }}
            >
              {activeEligibility.eligible
                ? 'Eligibility Check: Your SpaceOne profile meets all criteria to apply for this opportunity.'
                : `Not Eligible to Apply: ${(activeEligibility.reasons || []).join('; ') || 'Criteria not met'}`}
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

          {selectedOpp.myApplicationStatus || applyStep === 3 ? (
            <div className="alert-success" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem' }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
                <CheckCircle2 size={16} />
                <span>
                  Application submitted ({formatStatusLabel(selectedOpp.myApplicationStatus || 'APPLIED')})
                </span>
              </span>
              <Link to="/careers/applications" className="btn btn-secondary btn-sm" style={{ textDecoration: 'none' }}>
                Track Application Status
              </Link>
            </div>
          ) : !isEligibleToApply ? (
            <button type="button" className="btn btn-secondary btn-sm" disabled>
              Eligibility Criteria Not Met
            </button>
          ) : !applyOpen ? (
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => {
                setApplyOpen(true);
                setApplyStep(1);
              }}
            >
              Apply Now
            </button>
          ) : applyStep === 1 ? (
            <div style={{ paddingTop: '0.85rem', borderTop: '1px solid var(--color-border-subtle)', display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
              <h3 style={{ margin: 0, fontSize: '0.96rem' }}>
                Step 1 of 2: Resume &amp; Qualifications (SpaceOne Profile + Career Passport)
              </h3>

              <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
                {savedResume?.resumeId && (
                  <button
                    type="button"
                    className={`btn btn-sm ${resumeMode === 'PROFILE' ? 'btn-primary' : 'btn-outline'}`}
                    onClick={() => setResumeMode('PROFILE')}
                  >
                    Saved Profile Resume ({savedResume.fileName})
                  </button>
                )}
                <label className={`btn btn-sm ${resumeMode === 'UPLOAD' ? 'btn-primary' : 'btn-outline'}`} style={{ cursor: 'pointer' }}>
                  <FileUp size={14} />
                  <span>{uploadingResume ? 'Uploading...' : uploadedResume ? `Uploaded: ${uploadedResume.fileName}` : 'Upload PDF / DOC / DOCX'}</span>
                  <input
                    type="file"
                    accept=".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                    onChange={handleResumeFileSelect}
                    style={{ display: 'none' }}
                    disabled={uploadingResume}
                  />
                </label>
                <button
                  type="button"
                  className={`btn btn-sm ${resumeMode === 'LINK' ? 'btn-primary' : 'btn-outline'}`}
                  onClick={() => setResumeMode('LINK')}
                >
                  Paste Resume Link
                </button>
                <button
                  type="button"
                  className={`btn btn-sm ${resumeMode === 'NONE' ? 'btn-primary' : 'btn-outline'}`}
                  onClick={() => setResumeMode('NONE')}
                >
                  Career Passport Only
                </button>
              </div>

              {resumeMode === 'LINK' && (
                <input
                  type="url"
                  className="adm-input"
                  placeholder="https://drive.google.com/... or portfolio resume link"
                  value={resumeUrl}
                  onChange={(e) => setResumeUrl(e.target.value)}
                />
              )}

              <div className="rec-grid-2">
                <input
                  className="adm-input"
                  placeholder="Highest qualification / degree / track (optional)"
                  value={qualifications.highestQualification}
                  onChange={(e) => setQualifications((p) => ({ ...p, highestQualification: e.target.value }))}
                />
                <input
                  type="number"
                  min={0}
                  max={60}
                  className="adm-input"
                  placeholder="Years of experience (optional)"
                  value={qualifications.experienceYears}
                  onChange={(e) => setQualifications((p) => ({ ...p, experienceYears: e.target.value }))}
                />
                <input
                  className="adm-input"
                  placeholder="Headline (e.g. Full-Stack JavaScript Developer)"
                  value={qualifications.headline}
                  onChange={(e) => setQualifications((p) => ({ ...p, headline: e.target.value }))}
                />
                <input
                  type="url"
                  className="adm-input"
                  placeholder="Portfolio / GitHub URL (optional)"
                  value={qualifications.portfolioUrl}
                  onChange={(e) => setQualifications((p) => ({ ...p, portfolioUrl: e.target.value }))}
                />
              </div>

              <textarea
                id="opp-cover-note"
                rows={2}
                placeholder="Optional cover note highlighting relevant experience or projects..."
                value={coverNote}
                onChange={(e) => setCoverNote(e.target.value)}
              />

              <div style={{ display: 'flex', gap: '0.5rem' }}>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => setApplyStep(2)}
                  disabled={uploadingResume}
                >
                  Review Application
                </button>
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => setApplyOpen(false)}>
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            <div style={{ paddingTop: '0.85rem', borderTop: '1px solid var(--color-border-subtle)', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
              <h3 style={{ margin: 0, fontSize: '0.96rem' }}>Step 2 of 2: Review &amp; Confirm Submission</h3>
              <div style={{ padding: '0.8rem', borderRadius: 8, background: 'var(--color-surface-subtle)', fontSize: '0.85rem', lineHeight: 1.55 }}>
                <div><strong>Role:</strong> {selectedOpp.title} ({selectedOpp.organization?.companyName || selectedOpp.companyName})</div>
                <div>
                  <strong>Attached Resume:</strong>{' '}
                  {resolvedResumeSummary().source === 'NONE'
                    ? 'SpaceOne Career Passport Snapshot Only'
                    : resolvedResumeSummary().fileName || resolvedResumeSummary().url}
                </div>
                {qualifications.highestQualification && (
                  <div><strong>Qualification:</strong> {qualifications.highestQualification}</div>
                )}
                {coverNote && <div><strong>Cover Note:</strong> {coverNote}</div>}
              </div>
              <div style={{ display: 'flex', gap: '0.5rem' }}>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={handleConfirmApply}
                  disabled={applying}
                >
                  {applying ? 'Submitting Application...' : 'Confirm & Submit Application'}
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setApplyStep(1)}
                  disabled={applying}
                >
                  Back to Edit
                </button>
              </div>
            </div>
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
            {opportunities.map((opp) => {
              const compLabel = formatCompensation(opp.compensation);
              const oppEligible = opp.eligibility ? opp.eligibility.eligible : true;
              return (
                <article key={opp._id} className="rec-candidate-card">
                  <div>
                    <div className="rec-candidate-head" style={{ gap: '0.65rem' }}>
                      <div style={{ display: 'flex', gap: '0.65rem', alignItems: 'center', minWidth: 0 }}>
                        <CompanyLogoBadge
                          logoUrl={opp.organization?.logoUrl || opp.companyLogo}
                          companyName={opp.organization?.companyName || opp.companyName}
                        />
                        <div style={{ minWidth: 0 }}>
                          <h3 style={{ margin: 0, fontSize: '1.02rem' }}>{opp.title}</h3>
                          <p style={{ margin: '0.2rem 0 0', fontSize: '0.84rem', color: 'var(--color-text-secondary)' }}>
                            {opp.organization?.companyName || opp.companyName || 'Organization'}
                            {(opp.industry || opp.organization?.industry) ? ` • ${opp.industry || opp.organization?.industry}` : ''}
                          </p>
                        </div>
                      </div>
                      <StatusBadge status={opp.opportunityType} label={formatStatusLabel(opp.opportunityType)} />
                    </div>

                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.65rem', fontSize: '0.78rem', color: 'var(--color-text-muted)', marginTop: '0.55rem' }}>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.2rem' }}>
                        <MapPin size={12} /> {opp.location || 'Remote'} ({formatStatusLabel(opp.workMode)})
                      </span>
                      {compLabel && <span>{compLabel}</span>}
                      {opp.applicationDeadline && <span>Due {formatDate(opp.applicationDeadline)}</span>}
                      <span style={{ fontWeight: 600, color: oppEligible ? 'var(--success, #22c55e)' : 'var(--warning, #f59e0b)' }}>
                        {oppEligible ? 'Eligible' : 'Criteria Restricted'}
                      </span>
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
                      onClick={() => handleSelectOpportunity(opp)}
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
              );
            })}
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
