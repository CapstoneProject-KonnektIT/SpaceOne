const crypto = require('crypto');
const mongoose = require('mongoose');
const {
  JobOpportunity,
  SavedOpportunity,
  JobApplication,
  CandidateVisibility,
  CandidateInvitation,
  RecruiterOrganization,
  RecruiterMembership,
  RecruitmentActivity
} = require('../models');
const {
  OPPORTUNITY_TYPES,
  WORK_MODES,
  AUDIENCE_SCOPES,
  OPPORTUNITY_VISIBILITIES,
  ALLOWED_ACCOUNT_TYPES
} = require('../models/JobOpportunity');
const User = require('../../identity/models/User');
const Institution = require('../../identity/models/Institution');
const InstitutionMembership = require('../../identity/models/InstitutionMembership');
const ProfessionalProfile = require('../../integrations/models/ProfessionalProfile');
const Exam = require('../../learning/models/Exam');
const CodingProblem = require('../../coding/models/Problem');
const adminSettingsService = require('../../rbac/services/adminSettingsService');
const rbacService = require('../../rbac/rbacService');
const auditService = require('../../rbac/auditService');
const notificationService = require('../../notifications/services/notificationService');
const { RECRUITER_ROLES } = require('../../rbac/roles');
const { PERMISSIONS } = require('../../rbac/permissions');
const { createHttpError, safeHttpUrl } = require('./txHelper');

const isScopedStandardRecruiter = (role) =>
  role === RECRUITER_ROLES.RECRUITER || role === RECRUITER_ROLES.EMPLOYER_RECRUITER;

const slugifyTitle = (title) => {
  const base = String(title || 'opportunity')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
  return `${base || 'role'}-${crypto.randomBytes(3).toString('hex')}`;
};

const sanitizeStringList = (val, maxItems = 25, maxLen = 200) => {
  if (!Array.isArray(val)) return [];
  return [...new Set(val.map((s) => String(s || '').trim().slice(0, maxLen)).filter(Boolean))].slice(
    0,
    maxItems
  );
};

const sanitizeNumberList = (val, min = 1970, max = 2045) => {
  if (!Array.isArray(val)) return [];
  const nums = val
    .map((v) => Number(v))
    .filter((n) => Number.isInteger(n) && n >= min && n <= max);
  return [...new Set(nums)].sort((a, b) => a - b);
};

const sanitizeObjectIdList = (val, maxItems = 50) => {
  if (!Array.isArray(val)) return [];
  return [
    ...new Set(
      val
        .map((v) => String(v || '').trim())
        .filter((v) => {
          if (!v) return false;
          if (!mongoose.isValidObjectId(v)) {
            throw createHttpError(`Invalid organization/user ID: ${v}`, 400);
          }
          return true;
        })
    )
  ].slice(0, maxItems);
};

const normalizeScopeInput = (scopeOrOrgId) => {
  if (scopeOrOrgId && typeof scopeOrOrgId === 'object' && scopeOrOrgId.mode) {
    return scopeOrOrgId;
  }
  return {
    mode: 'RECRUITER_ORG_SCOPED',
    role: RECRUITER_ROLES.RECRUITER_ADMIN,
    isPlatformWide: false,
    authorizedInstitutionIds: [],
    activeInstitutionId: null,
    organizationId: scopeOrOrgId ? String(scopeOrOrgId) : null,
    permissions: []
  };
};

const withComputedStatus = (opp) => {
  if (!opp) return opp;
  const now = new Date();
  const isExpired =
    opp.status === 'PUBLISHED' &&
    opp.applicationDeadline &&
    new Date(opp.applicationDeadline) < now;
  return {
    ...opp,
    status: isExpired ? 'EXPIRED' : opp.status,
    storedStatus: opp.status
  };
};

const validateOpportunityDatesAndEligibility = (fields = {}, existing = null) => {
  const openDate =
    fields.applicationOpenDate !== undefined
      ? fields.applicationOpenDate
      : existing?.applicationOpenDate || null;
  const deadline =
    fields.applicationDeadline !== undefined
      ? fields.applicationDeadline
      : existing?.applicationDeadline || null;

  if (openDate && Number.isNaN(new Date(openDate).getTime())) {
    throw createHttpError('Invalid application opening date', 400);
  }
  if (deadline && Number.isNaN(new Date(deadline).getTime())) {
    throw createHttpError('Invalid application deadline date', 400);
  }
  if (openDate && deadline && new Date(openDate) >= new Date(deadline)) {
    throw createHttpError('Application deadline must be after the application opening date', 400);
  }

  const minCgpa = fields.minCgpa !== undefined ? fields.minCgpa : existing?.minCgpa;
  if (minCgpa !== null && minCgpa !== undefined) {
    if (typeof minCgpa !== 'number' || Number.isNaN(minCgpa) || minCgpa < 0 || minCgpa > 10) {
      throw createHttpError('Minimum CGPA must be a number between 0 and 10', 400);
    }
  }

  const minGrad =
    fields.minGraduationYear !== undefined
      ? fields.minGraduationYear
      : existing?.minGraduationYear;
  const maxGrad =
    fields.maxGraduationYear !== undefined
      ? fields.maxGraduationYear
      : existing?.maxGraduationYear;
  if (minGrad && maxGrad && minGrad > maxGrad) {
    throw createHttpError('Minimum graduation year cannot exceed maximum graduation year', 400);
  }

  const comp = fields.compensation || existing?.compensation;
  if (comp && comp.min !== null && comp.min !== undefined && comp.max !== null && comp.max !== undefined) {
    if (Number(comp.min) > Number(comp.max)) {
      throw createHttpError('Minimum compensation cannot exceed maximum compensation', 400);
    }
  }
};

const parseOpportunityFields = (payload = {}, { isUpdate = false } = {}) => {
  const fields = {};

  if (payload.title !== undefined || !isUpdate) {
    const title = typeof payload.title === 'string' ? payload.title.trim() : '';
    if (title.length < 3) {
      throw createHttpError('Opportunity title must be at least 3 characters', 400);
    }
    fields.title = title.slice(0, 180);
  }

  if (payload.description !== undefined || !isUpdate) {
    const description = typeof payload.description === 'string' ? payload.description.trim() : '';
    if (!description) {
      throw createHttpError('Opportunity description is required', 400);
    }
    fields.description = description.slice(0, 8000);
  }

  if (payload.companyName !== undefined) {
    fields.companyName = String(payload.companyName || '').trim().slice(0, 160);
  }
  if (payload.companyLogo !== undefined) {
    fields.companyLogo = safeHttpUrl(payload.companyLogo);
  }
  if (payload.companyDescription !== undefined) {
    fields.companyDescription = String(payload.companyDescription || '').trim().slice(0, 3000);
  }

  const rawType = payload.opportunityType ?? payload.employmentType;
  if (rawType !== undefined) {
    fields.opportunityType = OPPORTUNITY_TYPES.includes(rawType) ? rawType : 'INTERNSHIP';
  }

  if (payload.responsibilities !== undefined) {
    fields.responsibilities = sanitizeStringList(payload.responsibilities, 20, 400);
  }
  if (payload.requiredSkills !== undefined) {
    fields.requiredSkills = sanitizeStringList(payload.requiredSkills, 30, 60);
  }
  if (payload.preferredSkills !== undefined) {
    fields.preferredSkills = sanitizeStringList(payload.preferredSkills, 30, 60);
  }
  if (payload.eligibilityCriteria !== undefined) {
    fields.eligibilityCriteria = String(payload.eligibilityCriteria || '').trim().slice(0, 2000);
  }
  if (payload.educationRequirement !== undefined) {
    fields.educationRequirement = String(payload.educationRequirement || '').trim().slice(0, 300);
  }
  if (payload.experienceRequirement !== undefined) {
    fields.experienceRequirement = String(payload.experienceRequirement || '').trim().slice(0, 300);
  }
  if (payload.minCgpa !== undefined) {
    fields.minCgpa =
      payload.minCgpa === null || payload.minCgpa === '' ? null : Number(payload.minCgpa);
  }
  if (payload.eligibleCourses !== undefined) {
    fields.eligibleCourses = sanitizeStringList(payload.eligibleCourses, 30, 120);
  }
  if (payload.eligibleDepartments !== undefined) {
    fields.eligibleDepartments = sanitizeStringList(payload.eligibleDepartments, 30, 120);
  }
  if (payload.eligibleGraduationYears !== undefined) {
    fields.eligibleGraduationYears = sanitizeNumberList(payload.eligibleGraduationYears, 1970, 2045);
  }
  if (payload.eligibleOrganizations !== undefined) {
    fields.eligibleOrganizations = sanitizeObjectIdList(payload.eligibleOrganizations, 50);
  }
  if (payload.eligibleInstitutionIds !== undefined && payload.eligibleOrganizations === undefined) {
    fields.eligibleOrganizations = sanitizeObjectIdList(payload.eligibleInstitutionIds, 50);
  }
  if (payload.audienceScope !== undefined && AUDIENCE_SCOPES.includes(payload.audienceScope)) {
    fields.audienceScope = payload.audienceScope;
  }
  if (payload.visibility !== undefined && OPPORTUNITY_VISIBILITIES.includes(payload.visibility)) {
    fields.visibility = payload.visibility;
    if (fields.audienceScope === undefined) {
      fields.audienceScope = payload.visibility;
    }
  } else if (fields.audienceScope !== undefined) {
    if (
      fields.audienceScope === 'INSTITUTION_ONLY' ||
      fields.audienceScope === 'SELECTED_INSTITUTIONS'
    ) {
      fields.visibility = 'SELECTED_INSTITUTIONS';
    } else if (fields.audienceScope === 'INVITATION_ONLY') {
      fields.visibility = 'INVITATION_ONLY';
    } else {
      fields.visibility = 'PUBLIC';
    }
  } else if (!isUpdate) {
    fields.visibility = 'PUBLIC';
    fields.audienceScope = 'PUBLIC';
  }
  if (payload.allowedAccountTypes !== undefined) {
    const rawTypes = Array.isArray(payload.allowedAccountTypes)
      ? payload.allowedAccountTypes
      : [];
    const cleanedTypes = [...new Set(rawTypes.filter((t) => ALLOWED_ACCOUNT_TYPES.includes(t)))];
    fields.allowedAccountTypes =
      cleanedTypes.length > 0 ? cleanedTypes : [...ALLOWED_ACCOUNT_TYPES];
  } else if (!isUpdate) {
    fields.allowedAccountTypes =
      fields.visibility === 'SELECTED_INSTITUTIONS' ? ['STUDENT'] : ['INDIVIDUAL_USER', 'STUDENT'];
  }
  if (payload.industry !== undefined) {
    fields.industry = String(payload.industry || '').trim().slice(0, 80);
  }
  if (payload.additionalQualifications !== undefined) {
    fields.additionalQualifications = sanitizeStringList(payload.additionalQualifications, 25, 200);
  }
  if (payload.minGraduationYear !== undefined) {
    fields.minGraduationYear =
      payload.minGraduationYear === null || payload.minGraduationYear === ''
        ? null
        : Number(payload.minGraduationYear);
  }
  if (payload.maxGraduationYear !== undefined) {
    fields.maxGraduationYear =
      payload.maxGraduationYear === null || payload.maxGraduationYear === ''
        ? null
        : Number(payload.maxGraduationYear);
  }
  if (payload.location !== undefined) {
    fields.location = String(payload.location || '').trim().slice(0, 160);
  }
  if (payload.workMode !== undefined && WORK_MODES.includes(payload.workMode)) {
    fields.workMode = payload.workMode;
  }
  if (payload.compensation && typeof payload.compensation === 'object') {
    fields.compensation = {
      min:
        payload.compensation.min !== undefined && payload.compensation.min !== '' && payload.compensation.min !== null
          ? Number(payload.compensation.min)
          : null,
      max:
        payload.compensation.max !== undefined && payload.compensation.max !== '' && payload.compensation.max !== null
          ? Number(payload.compensation.max)
          : null,
      currency: String(payload.compensation.currency || 'USD').trim().slice(0, 10) || 'USD',
      period: ['HOURLY', 'MONTHLY', 'YEARLY', 'STIPEND'].includes(payload.compensation.period)
        ? payload.compensation.period
        : 'YEARLY',
      visible: Boolean(payload.compensation.visible)
    };
  }
  if (payload.applicationOpenDate !== undefined) {
    fields.applicationOpenDate = payload.applicationOpenDate
      ? new Date(payload.applicationOpenDate)
      : null;
  }
  if (payload.applicationDeadline !== undefined) {
    fields.applicationDeadline = payload.applicationDeadline
      ? new Date(payload.applicationDeadline)
      : null;
  }
  if (payload.openings !== undefined) {
    const openings = Number(payload.openings);
    fields.openings = Number.isInteger(openings) && openings >= 1 ? Math.min(openings, 1000) : 1;
  }
  if (payload.selectionProcess !== undefined) {
    fields.selectionProcess = String(payload.selectionProcess || '').trim().slice(0, 2000);
  }
  if (payload.contactInfo && typeof payload.contactInfo === 'object') {
    fields.contactInfo = {
      name: String(payload.contactInfo.name || '').trim().slice(0, 120),
      email: String(payload.contactInfo.email || '').trim().toLowerCase().slice(0, 254),
      phone: String(payload.contactInfo.phone || '').trim().slice(0, 40)
    };
  }
  if (payload.applicationInstructions !== undefined) {
    fields.applicationInstructions = String(payload.applicationInstructions || '').trim().slice(0, 1500);
  }

  return fields;
};

const validateAndNormalizeLinkedAssessments = async ({
  linkedAssessments,
  recruitmentScope = null,
  ownerInstitutionId = null
}) => {
  if (!linkedAssessments || typeof linkedAssessments !== 'object') {
    return { examIds: [], codingProblemIds: [], instructions: '' };
  }

  const rawExamIds = Array.isArray(linkedAssessments.examIds)
    ? linkedAssessments.examIds.map(String).filter(Boolean)
    : [];
  const rawProblemIds = Array.isArray(linkedAssessments.codingProblemIds)
    ? linkedAssessments.codingProblemIds.map(String).filter(Boolean)
    : [];

  for (const id of [...rawExamIds, ...rawProblemIds]) {
    if (!mongoose.isValidObjectId(id)) {
      throw createHttpError('Invalid assessment resource ID', 400);
    }
  }

  const examIds = [...new Set(rawExamIds)].slice(0, 5);
  const codingProblemIds = [...new Set(rawProblemIds)].slice(0, 10);
  const instructions = String(linkedAssessments.instructions || '').trim().slice(0, 1000);

  if (examIds.length > 0) {
    const exams = await Exam.find({ _id: { $in: examIds } })
      .select('_id title status scope institutionId')
      .lean();
    if (exams.length !== examIds.length) {
      throw createHttpError('One or more linked exams were not found', 404);
    }
    const allowedInstIds = new Set(
      [
        ownerInstitutionId,
        ...(recruitmentScope?.authorizedInstitutionIds || []),
        recruitmentScope?.activeInstitutionId
      ]
        .filter(Boolean)
        .map(String)
    );
    const isPlatformGlobal =
      recruitmentScope?.mode === 'PLATFORM_ALL' || recruitmentScope?.mode === 'PLATFORM_SCOPED';

    for (const exam of exams) {
      if (exam.status !== 'published') {
        throw createHttpError(`Linked exam "${exam.title}" must be published first`, 400);
      }
      if (exam.scope === 'institution') {
        const examInst = exam.institutionId ? String(exam.institutionId) : '';
        if (!isPlatformGlobal && (!examInst || !allowedInstIds.has(examInst))) {
          throw createHttpError(
            `Forbidden: exam "${exam.title}" belongs to another institution`,
            403
          );
        }
      }
    }
  }

  if (codingProblemIds.length > 0) {
    const problems = await CodingProblem.find({ _id: { $in: codingProblemIds } })
      .select('_id title status')
      .lean();
    if (problems.length !== codingProblemIds.length) {
      throw createHttpError('One or more linked coding challenges were not found', 404);
    }
    for (const prob of problems) {
      if (prob.status !== 'PUBLISHED') {
        throw createHttpError(
          `Linked coding challenge "${prob.title}" must be published first`,
          400
        );
      }
    }
  }

  return { examIds, codingProblemIds, instructions };
};

const listLinkableAssessments = async ({ recruitmentScope = null }) => {
  const scope = normalizeScopeInput(recruitmentScope);
  const examFilter = { status: 'published' };

  if (scope.mode === 'INSTITUTION_SCOPED') {
    const instIds = (scope.authorizedInstitutionIds || []).filter((id) =>
      mongoose.isValidObjectId(id)
    );
    examFilter.$or = [{ scope: 'global' }, { scope: 'institution', institutionId: { $in: instIds } }];
  } else if (scope.mode === 'RECRUITER_ORG_SCOPED') {
    examFilter.scope = 'global';
  }

  const [exams, codingProblems] = await Promise.all([
    Exam.find(examFilter)
      .select('_id title durationMinutes passingPercentage scope institutionId')
      .sort({ createdAt: -1 })
      .limit(50)
      .lean(),
    CodingProblem.find({ status: 'PUBLISHED' })
      .select('_id slug title difficulty tags')
      .sort({ difficulty: 1, title: 1 })
      .limit(50)
      .lean()
  ]);

  return {
    exams: exams.map((e) => ({
      id: String(e._id),
      title: e.title,
      durationMinutes: e.durationMinutes,
      passingPercentage: e.passingPercentage,
      scope: e.scope
    })),
    codingProblems: codingProblems.map((p) => ({
      id: String(p._id),
      slug: p.slug,
      title: p.title,
      difficulty: p.difficulty,
      tags: Array.isArray(p.tags) ? p.tags : []
    }))
  };
};

const hasPermissionInScope = (scope, perm) => {
  if (!scope) return false;
  if (scope.mode === 'PLATFORM_ALL') return true;
  const set = new Set(scope.permissions || []);
  return set.has(PERMISSIONS.RECRUITMENT_MANAGE_ALL) || set.has(perm);
};

const assertOpportunityScopeAccess = ({ opp, recruitmentScope, actor, requireManage = false }) => {
  if (!opp) {
    throw createHttpError('Opportunity not found', 404);
  }

  const scope = normalizeScopeInput(recruitmentScope);

  if (scope.mode === 'PLATFORM_ALL' || scope.mode === 'PLATFORM_SCOPED') {
    return;
  }

  if (scope.mode === 'INSTITUTION_SCOPED') {
    const allowedSet = new Set((scope.authorizedInstitutionIds || []).map(String));
    const ownerMatch = opp.ownerInstitutionId && allowedSet.has(String(opp.ownerInstitutionId));
    const eligibleMatch =
      Array.isArray(opp.eligibleOrganizations) &&
      opp.eligibleOrganizations.some((id) => allowedSet.has(String(id)));
    if (!ownerMatch && !eligibleMatch) {
      throw createHttpError(
        'Forbidden: opportunity is outside your authorized institution placement scope',
        403
      );
    }
    return;
  }

  // RECRUITER_ORG_SCOPED
  if (!scope.organizationId || String(opp.organizationId) !== String(scope.organizationId)) {
    throw createHttpError('Opportunity not found in your organization', 404);
  }

  if (requireManage && scope.role === RECRUITER_ROLES.EMPLOYER_VIEWER) {
    throw createHttpError(
      'Forbidden: Employer Viewer has read-only access and cannot modify opportunities',
      403
    );
  }

  if (requireManage && isScopedStandardRecruiter(scope.role)) {
    const actorId = String(actor?._id || actor?.id || '');
    const isCreator = opp.createdBy && String(opp.createdBy) === actorId;
    const isAssigned =
      Array.isArray(opp.assignedRecruiters) &&
      opp.assignedRecruiters.some((id) => String(id) === actorId);
    if (!isCreator && !isAssigned) {
      throw createHttpError(
        'Forbidden: recruiters can only modify or transition opportunities they created or are assigned to',
        403
      );
    }
  }
};

const buildScopeFilter = (scope, actor = null, { onlyOwnedIfRecruiter = false } = {}) => {
  if (scope.mode === 'PLATFORM_ALL' || scope.mode === 'PLATFORM_SCOPED') {
    if (scope.organizationId) {
      return { organizationId: scope.organizationId };
    }
    if (scope.activeInstitutionId) {
      return {
        $or: [
          { ownerInstitutionId: scope.activeInstitutionId },
          { eligibleOrganizations: scope.activeInstitutionId }
        ]
      };
    }
    return {};
  }

  if (scope.mode === 'INSTITUTION_SCOPED') {
    const ids = scope.activeInstitutionId
      ? [scope.activeInstitutionId]
      : scope.authorizedInstitutionIds || [];
    return {
      $or: [{ ownerInstitutionId: { $in: ids } }, { eligibleOrganizations: { $in: ids } }]
    };
  }

  const filter = { organizationId: scope.organizationId };
  if (onlyOwnedIfRecruiter && isScopedStandardRecruiter(scope.role) && actor?._id) {
    filter.$or = [{ createdBy: actor._id }, { assignedRecruiters: actor._id }];
  }
  return filter;
};

const resolveOpportunityVisibility = (opp = {}) => {
  if (opp.visibility && OPPORTUNITY_VISIBILITIES.includes(opp.visibility)) {
    return opp.visibility;
  }
  if (
    opp.audienceScope === 'INSTITUTION_ONLY' ||
    opp.audienceScope === 'SELECTED_INSTITUTIONS'
  ) {
    return 'SELECTED_INSTITUTIONS';
  }
  if (opp.audienceScope === 'INVITATION_ONLY') {
    return 'INVITATION_ONLY';
  }
  if (
    Array.isArray(opp.eligibleOrganizations) &&
    opp.eligibleOrganizations.length > 0 &&
    opp.audienceScope !== 'PUBLIC' &&
    opp.audienceScope !== 'INDIVIDUAL_AND_STUDENTS'
  ) {
    return 'SELECTED_INSTITUTIONS';
  }
  return 'PUBLIC';
};

const evaluateCandidateVisibility = (opp, candidateContext = {}) => {
  const visibility = resolveOpportunityVisibility(opp);

  if (visibility === 'INVITATION_ONLY') {
    const invitedOppIds = new Set((candidateContext.invitedOpportunityIds || []).map(String));
    const oppIdStr = opp._id ? String(opp._id) : '';
    if (!oppIdStr || !invitedOppIds.has(oppIdStr)) {
      return {
        visible: false,
        visibility,
        reason: 'Restricted to invited candidates only'
      };
    }
    return { visible: true, visibility, reason: '' };
  }

  const activeInstIds = new Set((candidateContext.activeInstitutionIds || []).map(String));
  const restrictedOrgs = Array.isArray(opp.eligibleOrganizations)
    ? opp.eligibleOrganizations.map(String).filter(Boolean)
    : [];
  const hasOrgRestriction =
    visibility === 'SELECTED_INSTITUTIONS' ||
    opp.audienceScope === 'INSTITUTION_ONLY' ||
    opp.audienceScope === 'SELECTED_INSTITUTIONS' ||
    restrictedOrgs.length > 0;

  if (hasOrgRestriction) {
    const allowedOrgIds =
      restrictedOrgs.length > 0
        ? restrictedOrgs
        : opp.ownerInstitutionId
          ? [String(opp.ownerInstitutionId)]
          : [];
    const matchesOrg =
      allowedOrgIds.length > 0 && allowedOrgIds.some((id) => activeInstIds.has(id));
    if (!matchesOrg) {
      const explicitIndividualOverride =
        allowedOrgIds.length === 0 &&
        Array.isArray(opp.allowedAccountTypes) &&
        opp.allowedAccountTypes.includes('INDIVIDUAL_USER');
      if (!explicitIndividualOverride) {
        return {
          visible: false,
          visibility,
          reason: 'Restricted to students of selected institutions'
        };
      }
    }
  }

  return { visible: true, visibility, reason: '' };
};

const evaluateCandidateEligibility = (opp, candidateContext = {}, now = new Date()) => {
  const reasons = [];
  const visibilityInfo = evaluateCandidateVisibility(opp, candidateContext);
  if (!opp || opp.status !== 'PUBLISHED') {
    return {
      eligible: false,
      visibility: visibilityInfo.visibility,
      reasons: ['Opportunity is not currently published']
    };
  }

  if (opp.applicationOpenDate && new Date(opp.applicationOpenDate) > now) {
    reasons.push('Applications have not opened yet');
  }
  if (opp.applicationDeadline && new Date(opp.applicationDeadline) < now) {
    reasons.push('Application deadline has expired');
  }

  if (!visibilityInfo.visible && visibilityInfo.reason) {
    reasons.push(visibilityInfo.reason);
  }

  const allowedTypes = Array.isArray(opp.allowedAccountTypes)
    ? opp.allowedAccountTypes.filter((t) => ALLOWED_ACCOUNT_TYPES.includes(t))
    : [];
  if (allowedTypes.length > 0 && allowedTypes.length < ALLOWED_ACCOUNT_TYPES.length) {
    const hasStudentMembershipOrRole =
      Boolean(candidateContext.isStudent) || (candidateContext.activeInstitutionIds || []).length > 0;
    const accountOk = hasStudentMembershipOrRole
      ? allowedTypes.includes('STUDENT')
      : allowedTypes.includes('INDIVIDUAL_USER');
    if (!accountOk) {
      reasons.push(
        allowedTypes.includes('STUDENT')
          ? 'Restricted to enrolled student accounts'
          : 'Restricted to individual user accounts'
      );
    }
  }

  if (opp.minCgpa !== null && opp.minCgpa !== undefined) {
    if (candidateContext.cgpa === null || candidateContext.cgpa === undefined || candidateContext.cgpa < opp.minCgpa) {
      reasons.push(`Requires minimum CGPA of ${opp.minCgpa}`);
    }
  }

  const candidateGrad = candidateContext.graduationYear;
  if (Array.isArray(opp.eligibleGraduationYears) && opp.eligibleGraduationYears.length > 0) {
    if (!candidateGrad || !opp.eligibleGraduationYears.includes(Number(candidateGrad))) {
      reasons.push(`Restricted to graduation cohorts: ${opp.eligibleGraduationYears.join(', ')}`);
    }
  }
  if (opp.minGraduationYear && (!candidateGrad || Number(candidateGrad) < opp.minGraduationYear)) {
    reasons.push(`Minimum graduation year ${opp.minGraduationYear}`);
  }
  if (opp.maxGraduationYear && (!candidateGrad || Number(candidateGrad) > opp.maxGraduationYear)) {
    reasons.push(`Maximum graduation year ${opp.maxGraduationYear}`);
  }

  const allowedCourses = [
    ...(Array.isArray(opp.eligibleCourses) ? opp.eligibleCourses : []),
    ...(Array.isArray(opp.eligibleDepartments) ? opp.eligibleDepartments : [])
  ]
    .map((s) => String(s).trim().toLowerCase())
    .filter(Boolean);

  if (allowedCourses.length > 0) {
    const candidateDepts = (candidateContext.departments || [])
      .map((s) => String(s || '').trim().toLowerCase())
      .filter(Boolean);
    const hasDeptMatch =
      candidateDepts.length > 0 &&
      candidateDepts.some((d) => allowedCourses.some((a) => d.includes(a) || a.includes(d)));
    if (!hasDeptMatch) {
      reasons.push('Restricted to eligible courses/departments');
    }
  }

  return {
    eligible: reasons.length === 0,
    visibility: visibilityInfo.visibility,
    reasons
  };
};

const loadCandidateEligibilityContext = async (userId, candidateDoc = null) => {
  if (!userId) {
    return {
      activeInstitutionIds: [],
      isStudent: false,
      accountType: 'INDIVIDUAL_USER',
      graduationYear: null,
      cgpa: null,
      departments: [],
      invitedOpportunityIds: []
    };
  }

  const shouldQueryUser =
    !candidateDoc && mongoose.connection.readyState === 1;

  const [memberships, profile, invitations, userRow] = await Promise.all([
    rbacService.listActiveInstitutionMemberships(userId),
    ProfessionalProfile.findOne({ userId })
      .select('graduationYear education')
      .lean(),
    CandidateInvitation.find({
      candidateId: userId,
      status: { $in: ['PENDING', 'ACCEPTED'] },
      opportunityId: { $ne: null }
    })
      .select('opportunityId')
      .lean(),
    shouldQueryUser
      ? User.findById(userId).select('platformRole status careerProfile').lean()
      : Promise.resolve(candidateDoc || null)
  ]);

  const activeInstitutionIds = memberships.map((m) => String(m.institutionId));
  const isStudent =
    memberships.some((m) => String(m.role || '').toUpperCase() === 'STUDENT') ||
    String(userRow?.platformRole || '').toUpperCase() === 'STUDENT';
  const invitedOpportunityIds = invitations.map((inv) => String(inv.opportunityId));

  const profileEducation = Array.isArray(profile?.education) ? profile.education : [];
  const fallbackEducation = Array.isArray(userRow?.careerProfile?.education)
    ? userRow.careerProfile.education
    : [];
  const education = profileEducation.length > 0 ? profileEducation : fallbackEducation;

  const departments = education
    .flatMap((ed) => [ed.fieldOfStudy, ed.degree])
    .filter(Boolean);

  let cgpa = null;
  for (const ed of education) {
    if (!ed.grade) continue;
    const match = String(ed.grade).match(/(\d+(?:\.\d+)?)/);
    if (match) {
      const val = Number(match[1]);
      if (!Number.isNaN(val)) {
        cgpa = val > 10 && val <= 100 ? Number((val / 10).toFixed(2)) : Math.min(val, 10);
        break;
      }
    }
  }

  const eduYears = education.map((ed) => Number(ed.endYear)).filter((y) => !Number.isNaN(y) && y >= 1970);
  const graduationYear =
    profile?.graduationYear || userRow?.careerProfile?.graduationYear || eduYears[0] || null;

  return {
    activeInstitutionIds,
    isStudent,
    accountType: isStudent ? 'STUDENT' : 'INDIVIDUAL_USER',
    graduationYear,
    cgpa,
    departments,
    invitedOpportunityIds
  };
};

const createOpportunity = async ({
  recruitmentScope = null,
  organizationId = null,
  actor,
  payload = {},
  ipAddress = ''
}) => {
  const scope = normalizeScopeInput(recruitmentScope || organizationId);
  const fields = parseOpportunityFields(payload, { isUpdate: false });
  validateOpportunityDatesAndEligibility(fields);

  let resolvedOrgId = scope.organizationId || null;
  let ownerInstitutionId = null;

  if (scope.mode === 'INSTITUTION_SCOPED') {
    const allowedSet = new Set((scope.authorizedInstitutionIds || []).map(String));
    const requestedInstIds =
      Array.isArray(fields.eligibleOrganizations) && fields.eligibleOrganizations.length > 0
        ? fields.eligibleOrganizations.map(String)
        : [String(scope.activeInstitutionId || scope.authorizedInstitutionIds[0])];

    const unauthorized = requestedInstIds.filter((id) => !allowedSet.has(id));
    if (unauthorized.length > 0) {
      throw createHttpError(
        'Forbidden: Placement Head can only target their own assigned institution(s)',
        403
      );
    }

    ownerInstitutionId = requestedInstIds[0];
    fields.eligibleOrganizations = requestedInstIds;
    fields.audienceScope = 'INSTITUTION_ONLY';
    fields.visibility = 'SELECTED_INSTITUTIONS';
    fields.allowedAccountTypes = ['STUDENT'];
    resolvedOrgId = null;

    if (!fields.companyName) {
      const inst = await Institution.findById(ownerInstitutionId).select('name').lean();
      if (inst?.name) fields.companyName = inst.name;
    }
  } else if (scope.mode === 'PLATFORM_ALL' || scope.mode === 'PLATFORM_SCOPED') {
    if (payload.organizationId) {
      if (!mongoose.isValidObjectId(payload.organizationId)) {
        throw createHttpError('Invalid recruiter organization ID', 400);
      }
      const org = await RecruiterOrganization.findById(payload.organizationId)
        .select('companyName logoUrl industry')
        .lean();
      if (!org) {
        throw createHttpError('Target recruiter organization not found', 404);
      }
      resolvedOrgId = org._id;
      if (!fields.companyName) fields.companyName = org.companyName;
      if (!fields.companyLogo && org.logoUrl) fields.companyLogo = org.logoUrl;
      if (!fields.industry && org.industry) fields.industry = org.industry;
    }
    if (fields.eligibleOrganizations && fields.eligibleOrganizations.length > 0) {
      const foundCount = await Institution.countDocuments({
        _id: { $in: fields.eligibleOrganizations }
      });
      if (foundCount !== fields.eligibleOrganizations.length) {
        throw createHttpError('One or more eligible institutions do not exist', 404);
      }
      ownerInstitutionId = fields.eligibleOrganizations[0];
    }
    if (!fields.companyName) {
      fields.companyName = 'SpaceOne Partner';
    }
  } else if (resolvedOrgId) {
    if (!fields.companyName || !fields.companyLogo || !fields.industry) {
      const org = await RecruiterOrganization.findById(resolvedOrgId)
        .select('companyName logoUrl industry')
        .lean();
      if (!fields.companyName && org?.companyName) fields.companyName = org.companyName;
      if (!fields.companyLogo && org?.logoUrl) fields.companyLogo = org.logoUrl;
      if (!fields.industry && org?.industry) fields.industry = org.industry;
    }
  }

  if (payload.linkedAssessments !== undefined) {
    fields.linkedAssessments = await validateAndNormalizeLinkedAssessments({
      linkedAssessments: payload.linkedAssessments,
      recruitmentScope: scope,
      ownerInstitutionId
    });
  }

  const opp = await JobOpportunity.create({
    ...fields,
    organizationId: resolvedOrgId || null,
    ownerInstitutionId,
    createdBy: actor._id,
    slug: slugifyTitle(fields.title),
    status: 'DRAFT'
  });

  await Promise.all([
    RecruitmentActivity.create({
      organizationId: resolvedOrgId || null,
      actorId: actor._id,
      opportunityId: opp._id,
      action: 'opportunity.created',
      visibilityScope: resolvedOrgId ? 'ORG_ONLY' : 'PLATFORM_ADMIN',
      summary: `${actor.name} created opportunity "${opp.title}"`
    }),
    auditService.recordAuditEvent({
      actorId: actor._id,
      actorRole: actor.platformRole,
      institutionId: ownerInstitutionId,
      targetEntityType: 'JobOpportunity',
      targetEntityId: opp._id.toString(),
      action: 'recruitment.opportunity.created',
      ipAddress,
      status: 'SUCCESS',
      metadata: {
        scopeMode: scope.mode,
        organizationId: resolvedOrgId ? String(resolvedOrgId) : null,
        ownerInstitutionId: ownerInstitutionId ? String(ownerInstitutionId) : null,
        opportunityId: opp._id.toString()
      }
    })
  ]);

  return withComputedStatus(opp.toObject());
};

const listOrgOpportunities = async (scopeOrOrgId, query = {}, actor = null) => {
  const scope = normalizeScopeInput(scopeOrOrgId);
  const page = Math.max(parseInt(query.page, 10) || 1, 1);
  const limit = Math.min(Math.max(parseInt(query.limit, 10) || 20, 1), 100);
  const skip = (page - 1) * limit;

  const baseFilter = buildScopeFilter(scope, actor);
  const filter =
    scope.mode === 'INSTITUTION_SCOPED' && (query.includePublic === 'true' || query.includePublic === true)
      ? {
          $or: [
            baseFilter,
            {
              status: 'PUBLISHED',
              $or: [{ visibility: 'PUBLIC' }, { audienceScope: { $in: ['PUBLIC', 'INDIVIDUAL_AND_STUDENTS'] } }]
            }
          ]
        }
      : { ...baseFilter };

  if (query.status && typeof query.status === 'string') {
    const requestedStatus = query.status.trim().toUpperCase();
    if (requestedStatus === 'EXPIRED') {
      filter.status = 'PUBLISHED';
      filter.applicationDeadline = { $lt: new Date() };
    } else {
      filter.status = requestedStatus;
    }
  }

  if (query.q && typeof query.q === 'string' && query.q.trim()) {
    const regex = new RegExp(query.q.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$and = filter.$and || [];
    filter.$and.push({
      $or: [{ title: regex }, { companyName: regex }, { location: regex }, { requiredSkills: regex }]
    });
  }

  const [opportunities, total] = await Promise.all([
    JobOpportunity.find(filter)
      .populate('organizationId', 'companyName slug logoUrl verificationStatus')
      .populate('ownerInstitutionId', 'name slug')
      .populate('assignedRecruiters', 'name email')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    JobOpportunity.countDocuments(filter)
  ]);

  const oppIds = opportunities.map((o) => o._id);
  const appCounts =
    oppIds.length > 0
      ? await JobApplication.aggregate([
          { $match: { opportunityId: { $in: oppIds }, status: { $ne: 'WITHDRAWN' } } },
          { $group: { _id: '$opportunityId', count: { $sum: 1 } } }
        ])
      : [];
  const countMap = new Map(appCounts.map((c) => [c._id.toString(), c.count]));

  return {
    opportunities: opportunities.map((o) => ({
      ...withComputedStatus(o),
      applicantCount: countMap.get(o._id.toString()) || 0
    })),
    meta: { page, limit, total, pages: Math.ceil(total / limit) || 1 }
  };
};

const getOrgOpportunityDetail = async ({
  recruitmentScope = null,
  organizationId = null,
  opportunityId,
  actor = null
}) => {
  if (!mongoose.isValidObjectId(opportunityId)) {
    throw createHttpError('Invalid opportunity ID', 400);
  }
  const scope = normalizeScopeInput(recruitmentScope || organizationId);
  const opp = await JobOpportunity.findById(opportunityId)
    .populate('organizationId', 'companyName slug logoUrl verificationStatus')
    .populate('ownerInstitutionId', 'name slug')
    .populate('eligibleOrganizations', 'name slug')
    .populate('assignedRecruiters', 'name email')
    .populate('linkedAssessments.examIds', 'title durationMinutes passingPercentage scope')
    .populate('linkedAssessments.codingProblemIds', 'slug title difficulty tags')
    .lean();

  assertOpportunityScopeAccess({ opp, recruitmentScope: scope, actor, requireManage: false });
  return withComputedStatus(opp);
};

const updateOpportunity = async ({
  recruitmentScope = null,
  organizationId = null,
  opportunityId,
  actor,
  payload = {},
  ipAddress = ''
}) => {
  if (!mongoose.isValidObjectId(opportunityId)) {
    throw createHttpError('Invalid opportunity ID', 400);
  }

  const scope = normalizeScopeInput(recruitmentScope || organizationId);
  const opp = await JobOpportunity.findById(opportunityId);
  assertOpportunityScopeAccess({ opp, recruitmentScope: scope, actor, requireManage: true });

  const fields = parseOpportunityFields(payload, { isUpdate: true });
  validateOpportunityDatesAndEligibility(fields, opp);

  const touchesEligibility =
    fields.minCgpa !== undefined ||
    fields.eligibleCourses !== undefined ||
    fields.eligibleDepartments !== undefined ||
    fields.eligibleGraduationYears !== undefined ||
    fields.eligibleOrganizations !== undefined ||
    fields.audienceScope !== undefined ||
    fields.eligibilityCriteria !== undefined ||
    fields.minGraduationYear !== undefined ||
    fields.maxGraduationYear !== undefined;

  if (
    touchesEligibility &&
    scope.mode !== 'PLATFORM_ALL' &&
    !hasPermissionInScope(scope, PERMISSIONS.RECRUITMENT_MANAGE_ELIGIBILITY) &&
    !hasPermissionInScope(scope, PERMISSIONS.RECRUITMENT_EDIT) &&
    !hasPermissionInScope(scope, PERMISSIONS.RECRUITER_OPPORTUNITIES_UPDATE)
  ) {
    throw createHttpError('Forbidden: missing eligibility management permission', 403);
  }

  if (scope.mode === 'INSTITUTION_SCOPED' && fields.eligibleOrganizations !== undefined) {
    const allowedSet = new Set((scope.authorizedInstitutionIds || []).map(String));
    const unauthorized = fields.eligibleOrganizations.filter((id) => !allowedSet.has(String(id)));
    if (unauthorized.length > 0) {
      throw createHttpError(
        'Forbidden: Placement Head cannot expand eligibility to unauthorized institutions',
        403
      );
    }
  }

  if (payload.linkedAssessments !== undefined) {
    fields.linkedAssessments = await validateAndNormalizeLinkedAssessments({
      linkedAssessments: payload.linkedAssessments,
      recruitmentScope: scope,
      ownerInstitutionId: opp.ownerInstitutionId ? String(opp.ownerInstitutionId) : null
    });
  }

  Object.assign(opp, fields);
  await opp.save();

  await Promise.all([
    RecruitmentActivity.create({
      organizationId: opp.organizationId || null,
      actorId: actor._id,
      opportunityId: opp._id,
      action: 'opportunity.updated',
      visibilityScope: opp.organizationId ? 'ORG_ONLY' : 'PLATFORM_ADMIN',
      summary: `${actor.name} updated "${opp.title}"`
    }),
    auditService.recordAuditEvent({
      actorId: actor._id,
      actorRole: actor.platformRole,
      institutionId: opp.ownerInstitutionId || null,
      targetEntityType: 'JobOpportunity',
      targetEntityId: opp._id.toString(),
      action: 'recruitment.opportunity.updated',
      ipAddress,
      status: 'SUCCESS',
      metadata: { scopeMode: scope.mode, opportunityId: opp._id.toString() }
    })
  ]);

  return withComputedStatus(opp.toObject());
};

const notifyMatchingOptedInStudents = async ({ opp, org, actorId }) => {
  if (!opp || opp.status !== 'PUBLISHED') {
    return;
  }

  const visibility = resolveOpportunityVisibility(opp);
  const visQuery = {
    opportunityNotificationsEnabled: true,
    ...(opp.organizationId ? { revokedOrganizationIds: { $ne: opp.organizationId } } : {})
  };

  let scopedInstitutionId = opp.ownerInstitutionId || null;

  if (visibility === 'INVITATION_ONLY') {
    const invitations = await CandidateInvitation.find({
      opportunityId: opp._id,
      status: { $in: ['PENDING', 'ACCEPTED'] }
    })
      .select('candidateId')
      .lean();
    const invitedIds = [
      ...new Set(
        [
          ...invitations.map((inv) => inv.candidateId),
          ...(Array.isArray(opp.invitedCandidateIds) ? opp.invitedCandidateIds : [])
        ]
          .filter(Boolean)
          .map(String)
      )
    ];
    if (invitedIds.length === 0) return;
    visQuery.userId = { $in: invitedIds };
    visQuery.discoverability = { $in: ['RECRUITER_DISCOVERABLE', 'INSTITUTION_ONLY', 'PRIVATE', 'HIDDEN'] };
  } else {
    const restrictedOrgs = Array.isArray(opp.eligibleOrganizations)
      ? opp.eligibleOrganizations.map(String).filter(Boolean)
      : [];
    const hasOrgRestriction =
      visibility === 'SELECTED_INSTITUTIONS' ||
      opp.audienceScope === 'INSTITUTION_ONLY' ||
      opp.audienceScope === 'SELECTED_INSTITUTIONS' ||
      restrictedOrgs.length > 0;

    if (hasOrgRestriction) {
      const allowedOrgIds =
        restrictedOrgs.length > 0
          ? restrictedOrgs
          : opp.ownerInstitutionId
            ? [String(opp.ownerInstitutionId)]
            : [];
      if (allowedOrgIds.length === 0) return;

      if (allowedOrgIds.length === 1) {
        scopedInstitutionId = allowedOrgIds[0];
      }

      const instStudents = await InstitutionMembership.find({
        institutionId: { $in: allowedOrgIds },
        status: 'ACTIVE',
        role: 'STUDENT'
      })
        .select('userId')
        .lean();

      const allowedUserIds = [...new Set(instStudents.map((m) => String(m.userId)))];
      if (allowedUserIds.length === 0) return;

      visQuery.userId = { $in: allowedUserIds };
      visQuery.discoverability = { $in: ['RECRUITER_DISCOVERABLE', 'INSTITUTION_ONLY'] };
    } else {
      // PUBLIC: opted-in discoverable users platform-wide, plus INSTITUTION_ONLY users only if belonging to ownerInstitutionId
      if (opp.ownerInstitutionId) {
        const ownerStudents = await InstitutionMembership.find({
          institutionId: opp.ownerInstitutionId,
          status: 'ACTIVE'
        })
          .select('userId')
          .lean();
        const ownerUserIds = ownerStudents.map((m) => m.userId);
        visQuery.$or = [
          { discoverability: 'RECRUITER_DISCOVERABLE' },
          ...(ownerUserIds.length > 0
            ? [{ discoverability: 'INSTITUTION_ONLY', userId: { $in: ownerUserIds } }]
            : [])
        ];
      } else {
        visQuery.discoverability = 'RECRUITER_DISCOVERABLE';
      }
    }
  }

  const candidates = await CandidateVisibility.find(visQuery)
    .select('userId preferredOpportunityTypes preferredSkills')
    .lean();

  if (candidates.length === 0) return;

  const oppSkillsLower = new Set((opp.requiredSkills || []).map((s) => s.toLowerCase()));
  const matchedUserIds = candidates
    .filter((vis) => {
      if (visibility === 'INVITATION_ONLY') return true;
      const typeMatch =
        !Array.isArray(vis.preferredOpportunityTypes) ||
        vis.preferredOpportunityTypes.length === 0 ||
        vis.preferredOpportunityTypes.includes(opp.opportunityType);
      const skillMatch =
        !Array.isArray(vis.preferredSkills) ||
        vis.preferredSkills.length === 0 ||
        vis.preferredSkills.some((s) => oppSkillsLower.has(s.toLowerCase()));
      return typeMatch && skillMatch;
    })
    .map((vis) => vis.userId);

  if (matchedUserIds.length === 0) return;

  // Exclude suspended, inactive, deleted, or otherwise ineligible accounts
  const activeUsers = await User.find({
    _id: { $in: matchedUserIds },
    status: 'ACTIVE'
  })
    .select('_id platformRole')
    .lean();

  const allowedTypes = Array.isArray(opp.allowedAccountTypes)
    ? opp.allowedAccountTypes.filter((t) => ALLOWED_ACCOUNT_TYPES.includes(t))
    : [];

  let eligibleUsers = activeUsers;
  if (allowedTypes.length > 0 && allowedTypes.length < ALLOWED_ACCOUNT_TYPES.length) {
    const activeIds = activeUsers.map((u) => u._id);
    const activeStudentMems =
      activeIds.length > 0
        ? await InstitutionMembership.find({
            userId: { $in: activeIds },
            status: 'ACTIVE'
          })
            .select('userId')
            .lean()
        : [];
    const memberSet = new Set(activeStudentMems.map((m) => String(m.userId)));

    eligibleUsers = activeUsers.filter((u) => {
      const hasStudentScope = memberSet.has(String(u._id)) || String(u.platformRole).toUpperCase() === 'STUDENT';
      return hasStudentScope
        ? allowedTypes.includes('STUDENT')
        : allowedTypes.includes('INDIVIDUAL_USER');
    });
  }

  const recipientIds = eligibleUsers.map((u) => u._id);
  if (recipientIds.length === 0) return;

  await notificationService.createBulkNotifications({
    recipientIds,
    senderId: actorId,
    institutionId: scopedInstitutionId,
    type: 'RECRUITMENT_OPPORTUNITY_PUBLISHED',
    title: `New Opportunity: ${opp.title}`,
    message: `${org?.companyName || opp.companyName || 'A verified partner'} posted "${opp.title}" matching your career preferences.`,
    resourceType: 'opportunity',
    resourceId: opp._id,
    actionUrl: `/careers/opportunities`,
    dedupeKey: `opp-pub:${opp._id}`
  });
};

const transitionOpportunityStatus = async ({
  recruitmentScope = null,
  organizationId = null,
  opportunityId,
  targetStatus,
  actor,
  ipAddress = ''
}) => {
  if (!mongoose.isValidObjectId(opportunityId)) {
    throw createHttpError('Invalid opportunity ID', 400);
  }

  const scope = normalizeScopeInput(recruitmentScope || organizationId);
  const opp = await JobOpportunity.findById(opportunityId);
  assertOpportunityScopeAccess({ opp, recruitmentScope: scope, actor, requireManage: true });

  const [org, settings] = await Promise.all([
    opp.organizationId
      ? RecruiterOrganization.findById(opp.organizationId).lean()
      : Promise.resolve(null),
    adminSettingsService.getOrCreateSettings()
  ]);

  let nextStatus = targetStatus;
  if (targetStatus === 'PUBLISHED') {
    if (opp.applicationDeadline && new Date(opp.applicationDeadline) <= new Date()) {
      throw createHttpError('Cannot publish an opportunity whose application deadline has passed', 400);
    }
    if (scope.mode === 'RECRUITER_ORG_SCOPED') {
      if (
        org &&
        (org.organizationStatus === 'SUSPENDED' ||
          org.organizationStatus === 'INACTIVE' ||
          org.verificationStatus === 'SUSPENDED')
      ) {
        throw createHttpError(
          'Suspended or inactive employer organizations cannot publish opportunities',
          403
        );
      }
      if (!org || org.verificationStatus !== 'VERIFIED') {
        throw createHttpError('Organization must be verified before publishing opportunities', 403);
      }
      if (settings?.recruitmentSettings?.requireOpportunityApproval) {
        nextStatus = 'PENDING_APPROVAL';
      } else {
        opp.publishedAt = opp.publishedAt || new Date();
      }
    } else {
      opp.publishedAt = opp.publishedAt || new Date();
    }
  } else if (targetStatus === 'CLOSED') {
    opp.closedAt = new Date();
  }

  opp.status = nextStatus;
  await opp.save();

  await Promise.all([
    RecruitmentActivity.create({
      organizationId: opp.organizationId || null,
      actorId: actor._id,
      opportunityId: opp._id,
      action: `opportunity.${nextStatus.toLowerCase()}`,
      visibilityScope: opp.organizationId ? 'ORG_ONLY' : 'PLATFORM_ADMIN',
      summary: `${actor.name} changed "${opp.title}" status to ${nextStatus}`
    }),
    auditService.recordAuditEvent({
      actorId: actor._id,
      actorRole: actor.platformRole,
      institutionId: opp.ownerInstitutionId || null,
      targetEntityType: 'JobOpportunity',
      targetEntityId: opp._id.toString(),
      action: `recruitment.opportunity.${nextStatus.toLowerCase()}`,
      ipAddress,
      status: 'SUCCESS',
      metadata: { scopeMode: scope.mode, opportunityId: opp._id.toString() }
    })
  ]);

  if (nextStatus === 'PUBLISHED') {
    await notifyMatchingOptedInStudents({ opp, org, actorId: actor._id }).catch(() => {});
  }

  return withComputedStatus(opp.toObject());
};

const assignOpportunityRecruiters = async ({
  recruitmentScope = null,
  organizationId = null,
  opportunityId,
  assignedUserIds = [],
  actor,
  ipAddress = ''
}) => {
  if (!mongoose.isValidObjectId(opportunityId)) {
    throw createHttpError('Invalid opportunity ID', 400);
  }
  const scope = normalizeScopeInput(recruitmentScope || organizationId);
  const opp = await JobOpportunity.findById(opportunityId);
  assertOpportunityScopeAccess({ opp, recruitmentScope: scope, actor, requireManage: true });

  const cleanIds = sanitizeObjectIdList(assignedUserIds, 25);
  if (cleanIds.length > 0) {
    if (scope.mode === 'RECRUITER_ORG_SCOPED') {
      const memberCount = await RecruiterMembership.countDocuments({
        organizationId: scope.organizationId,
        userId: { $in: cleanIds },
        status: 'ACTIVE'
      });
      if (memberCount !== cleanIds.length) {
        throw createHttpError('All assigned recruiters must be active members of your organization', 403);
      }
    } else if (scope.mode === 'INSTITUTION_SCOPED') {
      const [recMembers, instMembers] = await Promise.all([
        RecruiterMembership.find({ userId: { $in: cleanIds }, status: 'ACTIVE' }).distinct('userId'),
        InstitutionMembership.find({
          userId: { $in: cleanIds },
          institutionId: { $in: scope.authorizedInstitutionIds },
          status: 'ACTIVE'
        }).distinct('userId')
      ]);
      const validSet = new Set([...recMembers.map(String), ...instMembers.map(String)]);
      if (cleanIds.some((id) => !validSet.has(id))) {
        throw createHttpError(
          'Assigned users must be active recruiters or authorized placement team members',
          403
        );
      }
    } else {
      const foundUsers = await User.countDocuments({ _id: { $in: cleanIds }, status: 'ACTIVE' });
      if (foundUsers !== cleanIds.length) {
        throw createHttpError('One or more assigned users are invalid or inactive', 400);
      }
    }
  }

  opp.assignedRecruiters = cleanIds;
  await opp.save();

  await auditService.recordAuditEvent({
    actorId: actor._id,
    actorRole: actor.platformRole,
    institutionId: opp.ownerInstitutionId || null,
    targetEntityType: 'JobOpportunity',
    targetEntityId: opp._id.toString(),
    action: 'recruitment.opportunity.assigned',
    ipAddress,
    status: 'SUCCESS',
    metadata: { assignedRecruiters: cleanIds }
  });

  return withComputedStatus(opp.toObject());
};

const getRecruitmentAnalytics = async ({ recruitmentScope = null, organizationId = null, actor = null }) => {
  const scope = normalizeScopeInput(recruitmentScope || organizationId);
  const filter = buildScopeFilter(scope, actor);

  const oppRows = await JobOpportunity.find(filter)
    .select('_id title status applicationDeadline')
    .lean();
  const oppIds = oppRows.map((o) => o._id);

  const now = new Date();
  const statusBreakdown = { DRAFT: 0, PENDING_APPROVAL: 0, PUBLISHED: 0, CLOSED: 0, EXPIRED: 0, ARCHIVED: 0 };
  for (const opp of oppRows) {
    const key =
      opp.status === 'PUBLISHED' && opp.applicationDeadline && new Date(opp.applicationDeadline) < now
        ? 'EXPIRED'
        : opp.status;
    statusBreakdown[key] = (statusBreakdown[key] || 0) + 1;
  }

  const applicationBreakdownRows =
    oppIds.length > 0
      ? await JobApplication.aggregate([
          { $match: { opportunityId: { $in: oppIds } } },
          { $group: { _id: '$status', count: { $sum: 1 } } }
        ])
      : [];
  const applicationStatusBreakdown = applicationBreakdownRows.reduce((acc, row) => {
    acc[row._id] = row.count;
    return acc;
  }, {});

  const totalApplications = Object.values(applicationStatusBreakdown).reduce((a, b) => a + b, 0);

  return {
    scopeMode: scope.mode,
    totalOpportunities: oppRows.length,
    totalApplications,
    opportunityStatusBreakdown: statusBreakdown,
    applicationStatusBreakdown
  };
};

const listPublicOpportunities = async ({ userId, query = {} }) => {
  const page = Math.max(parseInt(query.page, 10) || 1, 1);
  const limit = Math.min(Math.max(parseInt(query.limit, 10) || 12, 1), 50);
  const skip = (page - 1) * limit;
  const now = new Date();

  const verifiedOrgIds = await RecruiterOrganization.find({
    verificationStatus: 'VERIFIED',
    organizationStatus: { $nin: ['SUSPENDED', 'INACTIVE'] }
  }).distinct('_id');

  const sourceCondition =
    verifiedOrgIds.length > 0
      ? { $or: [{ organizationId: { $in: verifiedOrgIds } }, { organizationId: null }] }
      : { organizationId: null };

  const filter = {
    $and: [
      sourceCondition,
      { status: 'PUBLISHED' },
      { $or: [{ applicationDeadline: null }, { applicationDeadline: { $gte: now } }] },
      { $or: [{ applicationOpenDate: null }, { applicationOpenDate: { $lte: now } }] }
    ]
  };

  const rawType = query.type || query.employmentType || query.opportunityType;
  if (rawType && OPPORTUNITY_TYPES.includes(rawType)) {
    filter.opportunityType = rawType;
  }
  if (query.workMode && WORK_MODES.includes(query.workMode)) {
    filter.workMode = query.workMode;
  }
  if (query.location && typeof query.location === 'string' && query.location.trim()) {
    filter.location = new RegExp(query.location.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
  }
  if (query.company && typeof query.company === 'string' && query.company.trim()) {
    filter.companyName = new RegExp(query.company.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
  }
  if (query.title && typeof query.title === 'string' && query.title.trim()) {
    filter.title = new RegExp(query.title.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
  }
  if (query.industry && typeof query.industry === 'string' && query.industry.trim()) {
    filter.industry = new RegExp(query.industry.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
  }
  if (query.minCompensation !== undefined && query.minCompensation !== '') {
    const minComp = Number(query.minCompensation);
    if (!Number.isNaN(minComp) && minComp >= 0) {
      filter.$and.push({ 'compensation.visible': true });
      filter.$and.push({
        $or: [
          { 'compensation.max': { $gte: minComp } },
          { 'compensation.min': { $gte: minComp } }
        ]
      });
    }
  }
  if (query.maxCompensation !== undefined && query.maxCompensation !== '') {
    const maxComp = Number(query.maxCompensation);
    if (!Number.isNaN(maxComp) && maxComp >= 0) {
      filter.$and.push({ 'compensation.visible': true });
      filter.$and.push({
        $or: [
          { 'compensation.min': { $lte: maxComp } },
          { 'compensation.max': { $lte: maxComp } }
        ]
      });
    }
  }
  if (query.deadlineBefore && typeof query.deadlineBefore === 'string') {
    const dt = new Date(query.deadlineBefore);
    if (!Number.isNaN(dt.getTime())) {
      filter.$and.push({ applicationDeadline: { $ne: null, $lte: dt } });
    }
  } else if (query.deadlineDays !== undefined && query.deadlineDays !== '') {
    const days = Number(query.deadlineDays);
    if (Number.isFinite(days) && days > 0 && days <= 365) {
      const cutoff = new Date(now.getTime() + days * 24 * 60 * 60 * 1000);
      filter.$and.push({ applicationDeadline: { $ne: null, $gte: now, $lte: cutoff } });
    }
  }
  if (query.graduationYear !== undefined && query.graduationYear !== '') {
    const gradYr = Number(query.graduationYear);
    if (Number.isInteger(gradYr) && gradYr >= 1970 && gradYr <= 2045) {
      filter.$and.push({
        $or: [
          { eligibleGraduationYears: { $size: 0 } },
          { eligibleGraduationYears: { $exists: false } },
          { eligibleGraduationYears: gradYr }
        ]
      });
      filter.$and.push({
        $or: [{ minGraduationYear: null }, { minGraduationYear: { $lte: gradYr } }]
      });
      filter.$and.push({
        $or: [{ maxGraduationYear: null }, { maxGraduationYear: { $gte: gradYr } }]
      });
    }
  }
  if (query.skills && typeof query.skills === 'string' && query.skills.trim()) {
    const skillRegexes = query.skills
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .map((s) => new RegExp(s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i'));
    if (skillRegexes.length > 0) {
      filter.$and.push({
        $or: [
          { requiredSkills: { $in: skillRegexes } },
          { preferredSkills: { $in: skillRegexes } }
        ]
      });
    }
  }
  if (query.q && typeof query.q === 'string' && query.q.trim()) {
    const regex = new RegExp(query.q.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$and.push({
      $or: [
        { title: regex },
        { companyName: regex },
        { description: regex },
        { requiredSkills: regex },
        { location: regex }
      ]
    });
  }

  if ((query.savedOnly === 'true' || query.savedOnly === true) && userId) {
    const savedIds = await SavedOpportunity.find({ userId }).distinct('opportunityId');
    filter._id = { $in: savedIds };
  }

  const [rows, candidateCtx, savedDocs, appliedDocs] = await Promise.all([
    JobOpportunity.find(filter)
      .populate(
        'organizationId',
        'companyName slug logoUrl industry headquarters organizationSize description verificationStatus organizationStatus website'
      )
      .select('-reports')
      .sort({ publishedAt: -1, createdAt: -1 })
      .lean(),
    loadCandidateEligibilityContext(userId),
    userId ? SavedOpportunity.find({ userId }).select('opportunityId').lean() : Promise.resolve([]),
    userId
      ? JobApplication.find({ candidateId: userId, status: { $ne: 'WITHDRAWN' } })
          .select('opportunityId status')
          .lean()
      : Promise.resolve([])
  ]);

  const campusOnly = query.campusOnly === 'true' || query.campusOnly === true;
  const eligibleOnly = query.eligibleOnly === 'true' || query.eligibleOnly === true;

  const evaluatedRows = rows
    .map((opp) => {
      const visibilityInfo = evaluateCandidateVisibility(opp, candidateCtx);
      const elig = evaluateCandidateEligibility(opp, candidateCtx, now);
      return { opp, visibilityInfo, elig };
    })
    .filter(({ visibilityInfo, elig }) => {
      if (!visibilityInfo.visible) return false;
      if (campusOnly && visibilityInfo.visibility !== 'SELECTED_INSTITUTIONS') return false;
      if (eligibleOnly && !elig.eligible) return false;
      return true;
    });

  const total = evaluatedRows.length;
  const pagedRows = evaluatedRows.slice(skip, skip + limit);

  const savedSet = new Set(savedDocs.map((s) => s.opportunityId.toString()));
  const appliedMap = new Map(appliedDocs.map((a) => [a.opportunityId.toString(), a.status]));

  return {
    opportunities: pagedRows.map(({ opp, visibilityInfo, elig }) => ({
      ...opp,
      visibility: visibilityInfo.visibility,
      eligibility: {
        eligible: elig.eligible,
        reasons: elig.reasons
      },
      organization:
        opp.organizationId || (opp.companyName ? { companyName: opp.companyName } : null),
      savedByMe: savedSet.has(opp._id.toString()),
      myApplicationStatus: appliedMap.get(opp._id.toString()) || null
    })),
    meta: { page, limit, total, pages: Math.ceil(total / limit) || 1 }
  };
};

const getPublicOpportunityDetail = async ({ opportunityId, userId }) => {
  if (!mongoose.isValidObjectId(opportunityId)) {
    throw createHttpError('Invalid opportunity ID', 400);
  }
  const opp = await JobOpportunity.findOne({ _id: opportunityId, status: 'PUBLISHED' })
    .populate(
      'organizationId',
      'companyName slug logoUrl website industry headquarters organizationSize description verificationStatus organizationStatus'
    )
    .select('-reports')
    .lean();

  if (!opp) {
    throw createHttpError('Opportunity not found', 404);
  }
  if (
    opp.organizationId &&
    (opp.organizationId.verificationStatus !== 'VERIFIED' ||
      opp.organizationId.organizationStatus === 'SUSPENDED' ||
      opp.organizationId.organizationStatus === 'INACTIVE')
  ) {
    throw createHttpError('Opportunity not found', 404);
  }

  const candidateCtx = await loadCandidateEligibilityContext(userId);
  const visibilityInfo = evaluateCandidateVisibility(opp, candidateCtx);
  if (!visibilityInfo.visible) {
    if (visibilityInfo.visibility === 'INVITATION_ONLY') {
      throw createHttpError('Opportunity not found', 404);
    }
    throw createHttpError(
      visibilityInfo.reason || 'You are not authorized to view this opportunity',
      403
    );
  }
  const elig = evaluateCandidateEligibility(opp, candidateCtx, new Date());

  const [saved, app] = userId
    ? await Promise.all([
        SavedOpportunity.exists({ userId, opportunityId }),
        JobApplication.findOne({ opportunityId, candidateId: userId }).select('status _id').lean()
      ])
    : [false, null];

  return {
    ...opp,
    visibility: visibilityInfo.visibility,
    eligibility: {
      eligible: elig.eligible,
      reasons: elig.reasons
    },
    organization:
      opp.organizationId || (opp.companyName ? { companyName: opp.companyName } : null),
    savedByMe: Boolean(saved),
    myApplication: app || null
  };
};

const saveOpportunity = async ({ userId, opportunityId }) => {
  if (!mongoose.isValidObjectId(opportunityId)) {
    throw createHttpError('Invalid opportunity ID', 400);
  }
  const opp = await JobOpportunity.findOne({ _id: opportunityId, status: 'PUBLISHED' }).lean();
  if (!opp) {
    throw createHttpError('Published opportunity not found', 404);
  }
  const candidateCtx = await loadCandidateEligibilityContext(userId);
  const vis = evaluateCandidateVisibility(opp, candidateCtx);
  if (!vis.visible) {
    throw createHttpError(vis.reason || 'Opportunity is not visible for your account', 403);
  }

  await SavedOpportunity.updateOne(
    { userId, opportunityId },
    { $setOnInsert: { userId, opportunityId } },
    { upsert: true }
  );
  return { saved: true };
};

const unsaveOpportunity = async ({ userId, opportunityId }) => {
  if (!mongoose.isValidObjectId(opportunityId)) {
    throw createHttpError('Invalid opportunity ID', 400);
  }
  await SavedOpportunity.deleteOne({ userId, opportunityId });
  return { saved: false };
};

const reportOpportunity = async ({ userId, opportunityId, payload = {}, ipAddress = '' }) => {
  if (!mongoose.isValidObjectId(opportunityId)) {
    throw createHttpError('Invalid opportunity ID', 400);
  }
  const reason = typeof payload.reason === 'string' ? payload.reason.trim() : '';
  if (!reason) {
    throw createHttpError('Report reason is required', 400);
  }

  const opp = await JobOpportunity.findById(opportunityId);
  if (!opp) {
    throw createHttpError('Opportunity not found', 404);
  }

  opp.reports.push({
    reportedBy: userId,
    reason: reason.slice(0, 120),
    details: String(payload.details || '').trim().slice(0, 1000),
    status: 'OPEN'
  });
  opp.reportedCount = opp.reports.filter((r) => r.status === 'OPEN').length;
  await opp.save();

  await auditService.recordAuditEvent({
    actorId: userId,
    action: 'recruitment.opportunity.reported',
    ipAddress,
    status: 'SUCCESS',
    metadata: { opportunityId: opp._id.toString(), reason }
  });

  return { reported: true };
};

const checkOpportunityEligibility = async ({ opportunityId, userId }) => {
  if (!mongoose.isValidObjectId(opportunityId)) {
    throw createHttpError('Invalid opportunity ID', 400);
  }
  const opp = await JobOpportunity.findById(opportunityId).lean();
  if (!opp) {
    throw createHttpError('Opportunity not found', 404);
  }

  const candidateCtx = await loadCandidateEligibilityContext(userId);
  const visibilityInfo = evaluateCandidateVisibility(opp, candidateCtx);
  if (!visibilityInfo.visible && visibilityInfo.visibility === 'INVITATION_ONLY') {
    throw createHttpError('Opportunity not found', 404);
  }
  const elig = evaluateCandidateEligibility(opp, candidateCtx, new Date());

  return {
    opportunityId: opp._id.toString(),
    visibility: visibilityInfo.visibility,
    audienceScope: opp.audienceScope,
    eligible: elig.eligible,
    reasons: elig.reasons
  };
};

module.exports = {
  parseOpportunityFields,
  validateOpportunityDatesAndEligibility,
  resolveOpportunityVisibility,
  evaluateCandidateVisibility,
  evaluateCandidateEligibility,
  loadCandidateEligibilityContext,
  checkOpportunityEligibility,
  validateAndNormalizeLinkedAssessments,
  listLinkableAssessments,
  assertOpportunityScopeAccess,
  buildScopeFilter,
  withComputedStatus,
  createOpportunity,
  listOrgOpportunities,
  getOrgOpportunityDetail,
  updateOpportunity,
  transitionOpportunityStatus,
  assignOpportunityRecruiters,
  getRecruitmentAnalytics,
  listPublicOpportunities,
  getPublicOpportunityDetail,
  saveOpportunity,
  unsaveOpportunity,
  reportOpportunity
};
