import { useEffect, useState } from 'react';
import {
  Briefcase,
  Plus,
  Eye,
  CheckCircle2,
  Archive,
  XCircle,
  RotateCcw,
  Users,
  UserPlus
} from 'lucide-react';
import { recruiterAPI } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { usePermission } from '../../hooks/usePermission';
import { useRole } from '../../hooks/useRole';
import { PERMISSIONS } from '../../constants/rbac';
import LoadingState from '../../components/ui/LoadingState';
import EmptyState from '../../components/ui/EmptyState';
import StatusBadge from '../../components/ui/StatusBadge';
import ConfirmDialog from '../../components/ui/ConfirmDialog';
import { formatDate, formatStatusLabel } from '../../utils/formatters';

const BLANK_OPP = {
  title: '',
  companyName: '',
  companyDescription: '',
  industry: '',
  opportunityType: 'INTERNSHIP',
  location: 'Remote',
  workMode: 'REMOTE',
  openings: 1,
  requiredSkillsText: '',
  preferredSkillsText: '',
  additionalQualificationsText: '',
  educationRequirement: '',
  experienceRequirement: '',
  minCgpa: '',
  eligibleCoursesText: '',
  eligibleDepartmentsText: '',
  eligibleGraduationYearsText: '',
  visibility: 'PUBLIC',
  audienceScope: 'PUBLIC',
  allowedAccountTypes: ['INDIVIDUAL_USER', 'STUDENT'],
  eligibilityCriteria: '',
  selectionProcess: '',
  description: '',
  responsibilitiesText: '',
  applicationInstructions: '',
  applicationOpenDate: '',
  applicationDeadline: '',
  compVisible: false,
  compMin: '',
  compMax: '',
  compCurrency: 'USD',
  contactName: '',
  contactEmail: '',
  contactPhone: '',
  linkedExamIds: [],
  linkedProblemIds: [],
  assessmentInstructions: ''
};

const RecruiterOpportunitiesPage = () => {
  const { activeInstitutionId, activeRecruiterOrgId } = useAuth();
  const { hasPermission } = usePermission();
  const { isPlatformSuperAdmin, isPlacementHead } = useRole();

  const canCreate =
    isPlatformSuperAdmin ||
    hasPermission(PERMISSIONS.RECRUITMENT_CREATE, activeInstitutionId, activeRecruiterOrgId) ||
    hasPermission(PERMISSIONS.RECRUITMENT_MANAGE_ALL, activeInstitutionId, activeRecruiterOrgId);
  const canEdit =
    isPlatformSuperAdmin ||
    hasPermission(PERMISSIONS.RECRUITMENT_EDIT, activeInstitutionId, activeRecruiterOrgId) ||
    hasPermission(PERMISSIONS.RECRUITMENT_MANAGE_ALL, activeInstitutionId, activeRecruiterOrgId);
  const canPublish =
    isPlatformSuperAdmin ||
    hasPermission(PERMISSIONS.RECRUITMENT_PUBLISH, activeInstitutionId, activeRecruiterOrgId) ||
    hasPermission(PERMISSIONS.RECRUITMENT_MANAGE_ALL, activeInstitutionId, activeRecruiterOrgId);
  const canUnpublish =
    canPublish ||
    hasPermission(PERMISSIONS.RECRUITMENT_UNPUBLISH, activeInstitutionId, activeRecruiterOrgId);
  const canClose =
    isPlatformSuperAdmin ||
    hasPermission(PERMISSIONS.RECRUITMENT_CLOSE, activeInstitutionId, activeRecruiterOrgId) ||
    hasPermission(PERMISSIONS.RECRUITMENT_MANAGE_ALL, activeInstitutionId, activeRecruiterOrgId);
  const canArchive =
    isPlatformSuperAdmin ||
    hasPermission(PERMISSIONS.RECRUITMENT_ARCHIVE, activeInstitutionId, activeRecruiterOrgId) ||
    hasPermission(PERMISSIONS.RECRUITMENT_MANAGE_ALL, activeInstitutionId, activeRecruiterOrgId);
  const canAssign =
    isPlatformSuperAdmin ||
    hasPermission(PERMISSIONS.RECRUITMENT_ASSIGN, activeInstitutionId, activeRecruiterOrgId) ||
    hasPermission(PERMISSIONS.RECRUITMENT_MANAGE_ALL, activeInstitutionId, activeRecruiterOrgId);
  const canViewApplicants =
    isPlatformSuperAdmin ||
    hasPermission(PERMISSIONS.RECRUITMENT_VIEW_APPLICANTS, activeInstitutionId, activeRecruiterOrgId) ||
    hasPermission(PERMISSIONS.RECRUITMENT_MANAGE_ALL, activeInstitutionId, activeRecruiterOrgId);
  const canManageEligibility =
    isPlatformSuperAdmin ||
    hasPermission(PERMISSIONS.RECRUITMENT_MANAGE_ELIGIBILITY, activeInstitutionId, activeRecruiterOrgId) ||
    hasPermission(PERMISSIONS.RECRUITMENT_MANAGE_ALL, activeInstitutionId, activeRecruiterOrgId);

  const [opportunities, setOpportunities] = useState([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [editingId, setEditingId] = useState(null);
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState(BLANK_OPP);
  const [assessmentCatalog, setAssessmentCatalog] = useState({ exams: [], codingProblems: [] });
  const [previewOpp, setPreviewOpp] = useState(null);
  const [confirmAction, setConfirmAction] = useState(null);
  const [applicantsModal, setApplicantsModal] = useState({ open: false, opp: null, items: [], loading: false });
  const [assignModal, setAssignModal] = useState({ open: false, opp: null, userIdsText: '' });

  const loadList = async (status = statusFilter) => {
    try {
      const res = await recruiterAPI.listOpportunities({ status });
      if (res.success) setOpportunities(res.data?.opportunities || []);
    } catch (err) {
      setError(err.message || 'Unable to load opportunities.');
    }
  };

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [res, catRes] = await Promise.all([
          recruiterAPI.listOpportunities({}),
          recruiterAPI.getAssessmentCatalog().catch(() => null)
        ]);
        if (!active) return;
        if (res.success) {
          setOpportunities(res.data?.opportunities || []);
        }
        if (catRes?.success && catRes.data) {
          setAssessmentCatalog({
            exams: catRes.data.exams || [],
            codingProblems: catRes.data.codingProblems || []
          });
        }
      } catch (err) {
        if (active) setError(err.message || 'Unable to load opportunities.');
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [activeInstitutionId, activeRecruiterOrgId]);

  const openCreateForm = () => {
    setEditingId(null);
    const campusOnly = isPlacementHead();
    setForm({
      ...BLANK_OPP,
      visibility: campusOnly ? 'SELECTED_INSTITUTIONS' : 'PUBLIC',
      audienceScope: campusOnly ? 'INSTITUTION_ONLY' : 'PUBLIC',
      allowedAccountTypes: campusOnly ? ['STUDENT'] : ['INDIVIDUAL_USER', 'STUDENT']
    });
    setFormOpen(true);
  };

  const openEditForm = (opp) => {
    setEditingId(opp._id);
    const resolvedVis =
      opp.visibility ||
      (opp.audienceScope === 'INSTITUTION_ONLY' || opp.audienceScope === 'SELECTED_INSTITUTIONS'
        ? 'SELECTED_INSTITUTIONS'
        : opp.audienceScope === 'INVITATION_ONLY'
          ? 'INVITATION_ONLY'
          : 'PUBLIC');
    setForm({
      title: opp.title || '',
      companyName: opp.companyName || opp.organizationId?.companyName || '',
      companyDescription: opp.companyDescription || '',
      industry: opp.industry || opp.organizationId?.industry || '',
      opportunityType: opp.opportunityType || 'INTERNSHIP',
      location: opp.location || '',
      workMode: opp.workMode || 'REMOTE',
      openings: opp.openings || 1,
      requiredSkillsText: (opp.requiredSkills || []).join(', '),
      preferredSkillsText: (opp.preferredSkills || []).join(', '),
      additionalQualificationsText: (opp.additionalQualifications || []).join('\n'),
      educationRequirement: opp.educationRequirement || '',
      experienceRequirement: opp.experienceRequirement || '',
      minCgpa: opp.minCgpa ?? '',
      eligibleCoursesText: (opp.eligibleCourses || []).join(', '),
      eligibleDepartmentsText: (opp.eligibleDepartments || []).join(', '),
      eligibleGraduationYearsText: (opp.eligibleGraduationYears || []).join(', '),
      visibility: resolvedVis,
      audienceScope: opp.audienceScope || resolvedVis,
      allowedAccountTypes:
        Array.isArray(opp.allowedAccountTypes) && opp.allowedAccountTypes.length > 0
          ? opp.allowedAccountTypes
          : resolvedVis === 'SELECTED_INSTITUTIONS'
            ? ['STUDENT']
            : ['INDIVIDUAL_USER', 'STUDENT'],
      eligibilityCriteria: opp.eligibilityCriteria || '',
      selectionProcess: opp.selectionProcess || '',
      description: opp.description || '',
      responsibilitiesText: (opp.responsibilities || []).join('\n'),
      applicationInstructions: opp.applicationInstructions || '',
      applicationOpenDate: opp.applicationOpenDate ? opp.applicationOpenDate.slice(0, 10) : '',
      applicationDeadline: opp.applicationDeadline ? opp.applicationDeadline.slice(0, 10) : '',
      compVisible: Boolean(opp.compensation?.visible),
      compMin: opp.compensation?.min ?? '',
      compMax: opp.compensation?.max ?? '',
      compCurrency: opp.compensation?.currency || 'USD',
      contactName: opp.contactInfo?.name || '',
      contactEmail: opp.contactInfo?.email || '',
      contactPhone: opp.contactInfo?.phone || '',
      linkedExamIds: (opp.linkedAssessments?.examIds || []).map((e) =>
        typeof e === 'object' ? String(e._id || e.id) : String(e)
      ),
      linkedProblemIds: (opp.linkedAssessments?.codingProblemIds || []).map((p) =>
        typeof p === 'object' ? String(p._id || p.id) : String(p)
      ),
      assessmentInstructions: opp.linkedAssessments?.instructions || ''
    });
    setFormOpen(true);
  };

  const handleSaveForm = async (e) => {
    e.preventDefault();
    setError('');
    setNotice('');
    const payload = {
      title: form.title,
      companyName: form.companyName,
      companyDescription: form.companyDescription,
      industry: form.industry,
      opportunityType: form.opportunityType,
      location: form.location,
      workMode: form.workMode,
      openings: Number(form.openings) || 1,
      requiredSkills: form.requiredSkillsText.split(',').map((s) => s.trim()).filter(Boolean),
      preferredSkills: form.preferredSkillsText.split(',').map((s) => s.trim()).filter(Boolean),
      additionalQualifications: (form.additionalQualificationsText || '').split('\n').map((s) => s.trim()).filter(Boolean),
      educationRequirement: form.educationRequirement,
      experienceRequirement: form.experienceRequirement,
      description: form.description,
      responsibilities: form.responsibilitiesText.split('\n').map((s) => s.trim()).filter(Boolean),
      selectionProcess: form.selectionProcess,
      applicationInstructions: form.applicationInstructions,
      applicationOpenDate: form.applicationOpenDate || null,
      applicationDeadline: form.applicationDeadline || null,
      compensation: {
        visible: form.compVisible,
        min: form.compMin === '' ? null : Number(form.compMin),
        max: form.compMax === '' ? null : Number(form.compMax),
        currency: form.compCurrency
      },
      contactInfo: {
        name: form.contactName,
        email: form.contactEmail,
        phone: form.contactPhone
      },
      linkedAssessments: {
        examIds: form.linkedExamIds || [],
        codingProblemIds: form.linkedProblemIds || [],
        instructions: form.assessmentInstructions || ''
      },
      ...(canManageEligibility || canEdit
        ? {
            minCgpa: form.minCgpa === '' ? null : Number(form.minCgpa),
            eligibleCourses: form.eligibleCoursesText.split(',').map((s) => s.trim()).filter(Boolean),
            eligibleDepartments: form.eligibleDepartmentsText.split(',').map((s) => s.trim()).filter(Boolean),
            eligibleGraduationYears: form.eligibleGraduationYearsText
              .split(',')
              .map((s) => Number(s.trim()))
              .filter((n) => Number.isInteger(n) && n >= 1970),
            audienceScope: form.visibility || form.audienceScope,
            visibility: form.visibility || 'PUBLIC',
            allowedAccountTypes:
              Array.isArray(form.allowedAccountTypes) && form.allowedAccountTypes.length > 0
                ? form.allowedAccountTypes
                : ['INDIVIDUAL_USER', 'STUDENT'],
            eligibilityCriteria: form.eligibilityCriteria
          }
        : {})
    };

    try {
      if (editingId) {
        await recruiterAPI.updateOpportunity(editingId, payload);
        setNotice('Opportunity updated.');
      } else {
        await recruiterAPI.createOpportunity(payload);
        setNotice('Draft opportunity created.');
      }
      setFormOpen(false);
      await loadList(statusFilter);
    } catch (err) {
      setError(err.message || 'Unable to save opportunity.');
    }
  };

  const handlePublish = async (oppId) => {
    setError('');
    setNotice('');
    try {
      await recruiterAPI.publishOpportunity(oppId);
      setNotice('Opportunity published.');
      await loadList(statusFilter);
    } catch (err) {
      setError(err.message || 'Unable to publish opportunity.');
    }
  };

  const handleUnpublish = async (oppId) => {
    setError('');
    setNotice('');
    try {
      await recruiterAPI.unpublishOpportunity(oppId);
      setNotice('Opportunity moved back to DRAFT.');
      await loadList(statusFilter);
    } catch (err) {
      setError(err.message || 'Unable to unpublish opportunity.');
    }
  };

  const handleOpenApplicants = async (opp) => {
    setApplicantsModal({ open: true, opp, items: [], loading: true });
    try {
      const res = await recruiterAPI.listOpportunityApplicants(opp._id);
      setApplicantsModal({
        open: true,
        opp,
        items: res.data?.applications || [],
        loading: false
      });
    } catch (err) {
      setApplicantsModal({ open: false, opp: null, items: [], loading: false });
      setError(err.message || 'Unable to load applicants.');
    }
  };

  const handleSaveAssignment = async (e) => {
    e.preventDefault();
    if (!assignModal.opp) return;
    try {
      const assignedRecruiters = assignModal.userIdsText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      await recruiterAPI.assignOpportunity(assignModal.opp._id, { assignedRecruiters });
      setNotice(`Updated recruiter assignments for "${assignModal.opp.title}".`);
      setAssignModal({ open: false, opp: null, userIdsText: '' });
      await loadList(statusFilter);
    } catch (err) {
      setError(err.message || 'Unable to assign recruiters.');
    }
  };

  const handleConfirmTransition = async () => {
    if (!confirmAction) return;
    try {
      if (confirmAction.type === 'close') {
        await recruiterAPI.closeOpportunity(confirmAction.opp._id);
      } else if (confirmAction.type === 'archive') {
        await recruiterAPI.archiveOpportunity(confirmAction.opp._id);
      }
      setConfirmAction(null);
      await loadList(statusFilter);
    } catch (err) {
      setError(err.message || 'Action failed.');
    }
  };

  if (loading) return <LoadingState message="Loading scoped opportunities..." />;

  return (
    <div className="rec-shell-page">
      <div className="adm-page-header">
        <div>
          <h1 className="adm-page-title">Opportunities</h1>
          <p className="adm-page-sub">
            Create, manage eligibility, publish, assign, and review applicants within your authorized scope.
          </p>
        </div>
        {canCreate && (
          <button type="button" className="btn btn-primary btn-sm" onClick={openCreateForm}>
            <Plus size={14} />
            <span>New Opportunity</span>
          </button>
        )}
      </div>

      {error && <div className="alert-error">{error}</div>}
      {notice && <div className="alert-success">{notice}</div>}

      <div className="adm-toolbar">
        <select
          className="adm-select"
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            loadList(e.target.value);
          }}
        >
          <option value="">All Statuses</option>
          <option value="DRAFT">Draft</option>
          <option value="PENDING_APPROVAL">Pending Approval</option>
          <option value="PUBLISHED">Published</option>
          <option value="CLOSED">Closed</option>
          <option value="EXPIRED">Expired</option>
          <option value="ARCHIVED">Archived</option>
        </select>
      </div>

      {formOpen && (
        <div className="card" style={{ padding: '1.25rem' }}>
          <h2 style={{ margin: '0 0 1rem', fontSize: '1.05rem' }}>
            {editingId ? 'Edit Opportunity' : 'Create Opportunity'}
          </h2>
          <form onSubmit={handleSaveForm} style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
            <div className="rec-grid-3">
              <div className="form-group">
                <label>Title *</label>
                <input required value={form.title} onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))} />
              </div>
              <div className="form-group">
                <label>Company Name</label>
                <input value={form.companyName} onChange={(e) => setForm((p) => ({ ...p, companyName: e.target.value }))} placeholder="Acme Corp" />
              </div>
              <div className="form-group">
                <label>Employment Type</label>
                <select value={form.opportunityType} onChange={(e) => setForm((p) => ({ ...p, opportunityType: e.target.value }))}>
                  <option value="INTERNSHIP">Internship</option>
                  <option value="FULL_TIME">Full Time</option>
                  <option value="PART_TIME">Part Time</option>
                  <option value="CONTRACT">Contract</option>
                  <option value="APPRENTICESHIP">Apprenticeship</option>
                  <option value="GRADUATE_PROGRAM">Graduate Program</option>
                  <option value="OTHER">Other</option>
                </select>
              </div>
            </div>

            <div className="rec-grid-3">
              <div className="form-group">
                <label>Work Mode</label>
                <select value={form.workMode} onChange={(e) => setForm((p) => ({ ...p, workMode: e.target.value }))}>
                  <option value="REMOTE">Remote</option>
                  <option value="HYBRID">Hybrid</option>
                  <option value="ON_SITE">On-Site</option>
                </select>
              </div>
              <div className="form-group">
                <label>Location</label>
                <input value={form.location} onChange={(e) => setForm((p) => ({ ...p, location: e.target.value }))} />
              </div>
              <div className="form-group">
                <label>Number of Openings</label>
                <input type="number" min="1" value={form.openings} onChange={(e) => setForm((p) => ({ ...p, openings: e.target.value }))} />
              </div>
            </div>

            <div className="rec-grid-2">
              <div className="form-group">
                <label>Required Skills (comma-separated)</label>
                <input value={form.requiredSkillsText} onChange={(e) => setForm((p) => ({ ...p, requiredSkillsText: e.target.value }))} placeholder="Java, React, SQL" />
              </div>
              <div className="form-group">
                <label>Preferred Skills (comma-separated)</label>
                <input value={form.preferredSkillsText} onChange={(e) => setForm((p) => ({ ...p, preferredSkillsText: e.target.value }))} />
              </div>
            </div>

            <div className="form-group">
              <label>Company Description</label>
              <textarea rows={2} value={form.companyDescription} onChange={(e) => setForm((p) => ({ ...p, companyDescription: e.target.value }))} />
            </div>

            <div className="form-group">
              <label>Job Description *</label>
              <textarea required rows={3} value={form.description} onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))} />
            </div>

            <div className="rec-grid-3">
              <div className="form-group">
                <label>Min Compensation (optional)</label>
                <input type="number" min="0" value={form.compMin} onChange={(e) => setForm((p) => ({ ...p, compMin: e.target.value }))} />
              </div>
              <div className="form-group">
                <label>Max Compensation (optional)</label>
                <input type="number" min="0" value={form.compMax} onChange={(e) => setForm((p) => ({ ...p, compMax: e.target.value }))} />
              </div>
              <div className="form-group" style={{ justifyContent: 'flex-end' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                  <input type="checkbox" checked={form.compVisible} onChange={(e) => setForm((p) => ({ ...p, compVisible: e.target.checked }))} />
                  <span>Show Salary Range Publicly</span>
                </label>
              </div>
            </div>

            <div className="rec-grid-3">
              <div className="form-group">
                <label>Minimum CGPA (0-10)</label>
                <input type="number" step="0.1" min="0" max="10" disabled={!canManageEligibility && !canEdit} value={form.minCgpa} onChange={(e) => setForm((p) => ({ ...p, minCgpa: e.target.value }))} />
              </div>
              <div className="form-group">
                <label>Eligible Courses (comma-separated)</label>
                <input disabled={!canManageEligibility && !canEdit} value={form.eligibleCoursesText} onChange={(e) => setForm((p) => ({ ...p, eligibleCoursesText: e.target.value }))} placeholder="B.Tech, MCA" />
              </div>
              <div className="form-group">
                <label>Eligible Graduation Years</label>
                <input disabled={!canManageEligibility && !canEdit} value={form.eligibleGraduationYearsText} onChange={(e) => setForm((p) => ({ ...p, eligibleGraduationYearsText: e.target.value }))} placeholder="2026, 2027" />
              </div>
            </div>

            <div className="rec-grid-3">
              <div className="form-group">
                <label>Eligible Departments</label>
                <input disabled={!canManageEligibility && !canEdit} value={form.eligibleDepartmentsText} onChange={(e) => setForm((p) => ({ ...p, eligibleDepartmentsText: e.target.value }))} placeholder="CSE, ECE" />
              </div>
              <div className="form-group">
                <label>Application Opening Date</label>
                <input type="date" value={form.applicationOpenDate} onChange={(e) => setForm((p) => ({ ...p, applicationOpenDate: e.target.value }))} />
              </div>
              <div className="form-group">
                <label>Application Deadline</label>
                <input type="date" value={form.applicationDeadline} onChange={(e) => setForm((p) => ({ ...p, applicationDeadline: e.target.value }))} />
              </div>
            </div>

            <div className="rec-grid-2">
              <div className="form-group">
                <label>Selection Process</label>
                <input value={form.selectionProcess} onChange={(e) => setForm((p) => ({ ...p, selectionProcess: e.target.value }))} placeholder="OA -> Technical Round -> HR" />
              </div>
              <div className="form-group">
                <label>Additional Eligibility Notes</label>
                <input value={form.eligibilityCriteria} onChange={(e) => setForm((p) => ({ ...p, eligibilityCriteria: e.target.value }))} />
              </div>
            </div>

            <div className="rec-grid-3">
              <div className="form-group">
                <label>Industry</label>
                <input
                  value={form.industry || ''}
                  onChange={(e) => setForm((p) => ({ ...p, industry: e.target.value }))}
                  placeholder="Software / Fintech / Consulting"
                />
              </div>
              <div className="form-group">
                <label>Visibility Type</label>
                <select
                  disabled={isPlacementHead()}
                  value={form.visibility || form.audienceScope}
                  onChange={(e) => {
                    const nextVis = e.target.value;
                    setForm((p) => ({
                      ...p,
                      visibility: nextVis,
                      audienceScope: nextVis,
                      allowedAccountTypes:
                        nextVis === 'SELECTED_INSTITUTIONS'
                          ? ['STUDENT']
                          : p.allowedAccountTypes?.length
                            ? p.allowedAccountTypes
                            : ['INDIVIDUAL_USER', 'STUDENT']
                    }));
                  }}
                >
                  <option value="PUBLIC">PUBLIC (All Eligible SpaceOne Users)</option>
                  <option value="SELECTED_INSTITUTIONS">SELECTED_INSTITUTIONS (Campus Only)</option>
                  <option value="INVITATION_ONLY">INVITATION_ONLY (Private Invites)</option>
                </select>
              </div>
              <div className="form-group">
                <label>Allowed Account Types</label>
                <div style={{ display: 'flex', gap: '0.85rem', alignItems: 'center', minHeight: 38 }}>
                  {['INDIVIDUAL_USER', 'STUDENT'].map((acct) => (
                    <label key={acct} style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.82rem', cursor: 'pointer' }}>
                      <input
                        type="checkbox"
                        disabled={isPlacementHead()}
                        checked={(form.allowedAccountTypes || []).includes(acct)}
                        onChange={(e) =>
                          setForm((p) => {
                            const curr = p.allowedAccountTypes || [];
                            const next = e.target.checked
                              ? [...new Set([...curr, acct])]
                              : curr.filter((x) => x !== acct);
                            return { ...p, allowedAccountTypes: next };
                          })
                        }
                      />
                      <span>{acct === 'INDIVIDUAL_USER' ? 'Individual Users' : 'Students'}</span>
                    </label>
                  ))}
                </div>
              </div>
            </div>

            <div className="rec-grid-3">
              <div className="form-group">
                <label>Contact Name</label>
                <input value={form.contactName} onChange={(e) => setForm((p) => ({ ...p, contactName: e.target.value }))} />
              </div>
              <div className="form-group">
                <label>Contact Email</label>
                <input type="email" value={form.contactEmail} onChange={(e) => setForm((p) => ({ ...p, contactEmail: e.target.value }))} />
              </div>
              <div className="form-group">
                <label>Additional Qualifications (one per line)</label>
                <textarea
                  rows={2}
                  value={form.additionalQualificationsText || ''}
                  onChange={(e) => setForm((p) => ({ ...p, additionalQualificationsText: e.target.value }))}
                  placeholder="Open source contributions or portfolio projects"
                />
              </div>
            </div>

            {(assessmentCatalog.exams.length > 0 || assessmentCatalog.codingProblems.length > 0) && (
              <div style={{ padding: '0.85rem', borderRadius: 10, border: '1px solid var(--color-border-subtle)', display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
                <strong style={{ fontSize: '0.88rem' }}>Linked Recruitment Assessments (Optional)</strong>
                <div className="rec-grid-2">
                  <div>
                    <div style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--color-text-muted)', marginBottom: '0.35rem' }}>
                      Published Exams (Max 5)
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem', maxHeight: 140, overflowY: 'auto' }}>
                      {assessmentCatalog.exams.map((ex) => {
                        const checked = (form.linkedExamIds || []).includes(ex.id);
                        return (
                          <label key={ex.id} style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.82rem', cursor: 'pointer' }}>
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={(e) =>
                                setForm((p) => ({
                                  ...p,
                                  linkedExamIds: e.target.checked
                                    ? [...new Set([...(p.linkedExamIds || []), ex.id])].slice(0, 5)
                                    : (p.linkedExamIds || []).filter((id) => id !== ex.id)
                                }))
                              }
                            />
                            <span>{ex.title} ({ex.durationMinutes}m)</span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                  <div>
                    <div style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--color-text-muted)', marginBottom: '0.35rem' }}>
                      Published Coding Challenges (Max 10)
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem', maxHeight: 140, overflowY: 'auto' }}>
                      {assessmentCatalog.codingProblems.map((prob) => {
                        const checked = (form.linkedProblemIds || []).includes(prob.id);
                        return (
                          <label key={prob.id} style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.82rem', cursor: 'pointer' }}>
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={(e) =>
                                setForm((p) => ({
                                  ...p,
                                  linkedProblemIds: e.target.checked
                                    ? [...new Set([...(p.linkedProblemIds || []), prob.id])].slice(0, 10)
                                    : (p.linkedProblemIds || []).filter((id) => id !== prob.id)
                                }))
                              }
                            />
                            <span>{prob.title} ({prob.difficulty})</span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                </div>
                <input
                  className="adm-input"
                  placeholder="Assessment instructions for candidates (optional)"
                  value={form.assessmentInstructions || ''}
                  onChange={(e) => setForm((p) => ({ ...p, assessmentInstructions: e.target.value }))}
                />
              </div>
            )}

            <div style={{ display: 'flex', gap: '0.5rem', justifyContent: 'flex-end' }}>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setFormOpen(false)}>
                Cancel
              </button>
              <button type="submit" className="btn btn-primary btn-sm">
                Save Opportunity
              </button>
            </div>
          </form>
        </div>
      )}

      {previewOpp && (
        <div className="card" style={{ padding: '1.15rem', background: 'var(--color-surface-subtle)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.6rem' }}>
            <h3 style={{ margin: 0 }}>{previewOpp.title} (Preview)</h3>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => setPreviewOpp(null)}>
              Close Preview
            </button>
          </div>
          <p style={{ fontSize: '0.86rem', color: 'var(--color-text-secondary)' }}>{previewOpp.description}</p>
          {previewOpp.selectionProcess && (
            <p style={{ fontSize: '0.82rem' }}><strong>Selection Process:</strong> {previewOpp.selectionProcess}</p>
          )}
          <div className="rec-chip-row">
            {(previewOpp.requiredSkills || []).map((s) => (
              <span key={s} className="rec-chip">{s}</span>
            ))}
          </div>
        </div>
      )}

      {opportunities.length === 0 ? (
        <EmptyState
          title="No opportunities yet"
          description="Create your first job or campus placement listing to attract eligible applicants."
          icon={Briefcase}
        />
      ) : (
        <div className="adm-card">
          <div className="adm-table-wrap">
            <table className="adm-table">
              <thead>
                <tr>
                  <th>Role &amp; Company</th>
                  <th>Type / Mode</th>
                  <th>Status</th>
                  <th>Applicants</th>
                  <th>Deadline</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {opportunities.map((opp) => (
                  <tr key={opp._id}>
                    <td>
                      <strong>{opp.title}</strong>
                      <div style={{ fontSize: '0.76rem', color: 'var(--color-text-muted)' }}>
                        {opp.companyName || opp.organizationId?.companyName || 'SpaceOne'} • {opp.location || 'Remote'} • {opp.openings || 1} opening(s)
                      </div>
                    </td>
                    <td>
                      {formatStatusLabel(opp.opportunityType)} • {formatStatusLabel(opp.workMode)}
                    </td>
                    <td>
                      <StatusBadge status={opp.status} label={formatStatusLabel(opp.status)} />
                    </td>
                    <td>{opp.applicantCount ?? 0}</td>
                    <td>{opp.applicationDeadline ? formatDate(opp.applicationDeadline) : 'No deadline'}</td>
                    <td>
                      <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
                        <button type="button" className="adm-btn adm-btn-sm" onClick={() => setPreviewOpp(opp)}>
                          <Eye size={13} /> Preview
                        </button>
                        {canViewApplicants && (
                          <button type="button" className="adm-btn adm-btn-sm" onClick={() => handleOpenApplicants(opp)}>
                            <Users size={13} /> Applicants
                          </button>
                        )}
                        {canEdit && (
                          <button type="button" className="adm-btn adm-btn-sm" onClick={() => openEditForm(opp)}>
                            Edit
                          </button>
                        )}
                        {canAssign && (
                          <button
                            type="button"
                            className="adm-btn adm-btn-sm"
                            onClick={() =>
                              setAssignModal({
                                open: true,
                                opp,
                                userIdsText: (opp.assignedRecruiters || []).map((u) => u._id || u).join(', ')
                              })
                            }
                          >
                            <UserPlus size={13} /> Assign
                          </button>
                        )}
                        {canPublish && opp.status === 'DRAFT' && (
                          <button type="button" className="adm-btn adm-btn-sm adm-btn-primary" onClick={() => handlePublish(opp._id)}>
                            <CheckCircle2 size={13} /> Publish
                          </button>
                        )}
                        {canUnpublish && opp.status === 'PUBLISHED' && (
                          <button type="button" className="adm-btn adm-btn-sm" onClick={() => handleUnpublish(opp._id)}>
                            <RotateCcw size={13} /> Unpublish
                          </button>
                        )}
                        {canClose && opp.status === 'PUBLISHED' && (
                          <button type="button" className="adm-btn adm-btn-sm" onClick={() => setConfirmAction({ type: 'close', opp })}>
                            <XCircle size={13} /> Close
                          </button>
                        )}
                        {canArchive && opp.status !== 'ARCHIVED' && (
                          <button type="button" className="adm-btn adm-btn-sm" onClick={() => setConfirmAction({ type: 'archive', opp })}>
                            <Archive size={13} /> Archive
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {applicantsModal.open && (
        <div className="adm-modal-backdrop" role="dialog" aria-modal="true" aria-label="Opportunity Applicants">
          <div className="adm-modal" style={{ maxWidth: '640px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
              <h3 style={{ margin: 0 }}>Applicants — {applicantsModal.opp?.title}</h3>
              <button
                type="button"
                className="adm-btn adm-btn-sm"
                onClick={() => setApplicantsModal({ open: false, opp: null, items: [], loading: false })}
              >
                Close
              </button>
            </div>
            {applicantsModal.loading ? (
              <LoadingState message="Loading applicants..." />
            ) : applicantsModal.items.length === 0 ? (
              <div className="adm-empty">No applications received yet.</div>
            ) : (
              <div className="adm-table-wrap">
                <table className="adm-table">
                  <thead>
                    <tr>
                      <th>Candidate</th>
                      <th>Status</th>
                      <th>Applied</th>
                    </tr>
                  </thead>
                  <tbody>
                    {applicantsModal.items.map((a) => (
                      <tr key={a.id}>
                        <td>
                          <strong>{a.candidate?.name || 'Candidate'}</strong>
                          <div style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)' }}>
                            {(a.candidate?.skills || []).slice(0, 4).join(', ')}
                          </div>
                        </td>
                        <td>{formatStatusLabel(a.status)}</td>
                        <td>{formatDate(a.createdAt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {assignModal.open && (
        <div className="adm-modal-backdrop" role="dialog" aria-modal="true" aria-label="Assign Recruiters">
          <div className="adm-modal" style={{ maxWidth: '480px' }}>
            <h3 style={{ marginTop: 0 }}>Assign Recruiters — {assignModal.opp?.title}</h3>
            <form onSubmit={handleSaveAssignment} style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
              <label style={{ fontSize: '0.82rem', fontWeight: 600 }}>
                Authorized User IDs (comma-separated)
                <input
                  className="adm-input"
                  style={{ width: '100%', marginTop: '0.35rem' }}
                  placeholder="65f1a2b3..."
                  value={assignModal.userIdsText}
                  onChange={(e) => setAssignModal((p) => ({ ...p, userIdsText: e.target.value }))}
                />
              </label>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
                <button
                  type="button"
                  className="adm-btn adm-btn-sm"
                  onClick={() => setAssignModal({ open: false, opp: null, userIdsText: '' })}
                >
                  Cancel
                </button>
                <button type="submit" className="adm-btn adm-btn-sm adm-btn-primary">
                  Save Assignment
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(confirmAction)}
        title={`${confirmAction?.type === 'close' ? 'Close' : 'Archive'} Opportunity?`}
        message={`Update "${confirmAction?.opp?.title || 'this listing'}" status?`}
        confirmLabel={confirmAction?.type === 'close' ? 'Close Listing' : 'Archive'}
        danger={confirmAction?.type === 'archive'}
        onConfirm={handleConfirmTransition}
        onCancel={() => setConfirmAction(null)}
      />
    </div>
  );
};

export default RecruiterOpportunitiesPage;
