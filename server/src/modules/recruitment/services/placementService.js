const mongoose = require('mongoose');
const Institution = require('../../identity/models/Institution');
const InstitutionMembership = require('../../identity/models/InstitutionMembership');
const Department = require('../../identity/models/Department');
const CodingSubmission = require('../../coding/models/Submission');
const Enrollment = require('../../learning/models/Enrollment');
const { JobApplication } = require('../models');
const { createHttpError } = require('./txHelper');

const extractStudentCgpa = (user = {}) => {
  const edu = Array.isArray(user?.careerProfile?.education)
    ? user.careerProfile.education
    : [];
  for (const row of edu) {
    if (!row?.grade) continue;
    const match = String(row.grade).match(/(\d+(?:\.\d+)?)/);
    if (match) {
      const val = Number(match[1]);
      if (!Number.isNaN(val)) {
        return val > 10 && val <= 100 ? Number((val / 10).toFixed(2)) : Math.min(val, 10);
      }
    }
  }
  return null;
};

/**
 * Resolves the authorized institution scope for campus student directory & placement analytics.
 */
const resolvePlacementInstitutionIds = async ({ recruitmentScope, queryInstitutionId = '' }) => {
  if (!recruitmentScope) {
    throw createHttpError('Forbidden: recruitment scope is required', 403);
  }

  if (recruitmentScope.mode === 'INSTITUTION_SCOPED') {
    const rawAllowedIds = (recruitmentScope.authorizedInstitutionIds || []).map(String);
    const activeInsts =
      rawAllowedIds.length > 0
        ? await Institution.find({ _id: { $in: rawAllowedIds }, status: 'ACTIVE' })
            .select('_id')
            .lean()
        : [];
    const allowedIds = activeInsts.map((i) => String(i._id));
    if (queryInstitutionId) {
      if (!mongoose.isValidObjectId(queryInstitutionId)) {
        throw createHttpError('Invalid institutionId filter', 400);
      }
      if (!allowedIds.includes(String(queryInstitutionId))) {
        throw createHttpError('Forbidden: institution is outside your active placement scope', 403);
      }
      return { institutionIds: [queryInstitutionId], requiresInstitutionSelection: false };
    }
    if (allowedIds.length === 0) {
      throw createHttpError('Forbidden: no active institution placement scope available', 403);
    }
    if (
      recruitmentScope.activeInstitutionId &&
      allowedIds.includes(String(recruitmentScope.activeInstitutionId))
    ) {
      return {
        institutionIds: [String(recruitmentScope.activeInstitutionId)],
        requiresInstitutionSelection: false
      };
    }
    return { institutionIds: allowedIds, requiresInstitutionSelection: false };
  }

  if (recruitmentScope.mode === 'PLATFORM_ALL' || recruitmentScope.mode === 'PLATFORM_SCOPED') {
    if (queryInstitutionId) {
      if (!mongoose.isValidObjectId(queryInstitutionId)) {
        throw createHttpError('Invalid institutionId filter', 400);
      }
      const inst = await Institution.findById(queryInstitutionId).select('_id').lean();
      if (!inst) {
        throw createHttpError('Institution not found', 404);
      }
      return { institutionIds: [String(inst._id)], requiresInstitutionSelection: false };
    }
    const institutions = await Institution.find({ status: 'ACTIVE' })
      .select('_id name slug institutionType')
      .sort({ name: 1 })
      .limit(100)
      .lean();
    return {
      institutionIds: [],
      requiresInstitutionSelection: true,
      institutions
    };
  }

  throw createHttpError(
    'Forbidden: campus student directory and placement analytics are restricted to Placement Heads and authorized Platform Admins',
    403
  );
};

const loadCampusStudentDataset = async ({ institutionIds, departmentId = '', batch = '' }) => {
  if (!institutionIds || institutionIds.length === 0) {
    return { records: [], departments: [], applications: [] };
  }

  const instObjectIds = institutionIds.map((id) => new mongoose.Types.ObjectId(id));
  const memFilter = {
    institutionId: { $in: instObjectIds },
    role: 'STUDENT',
    status: 'ACTIVE'
  };

  if (departmentId) {
    if (!mongoose.isValidObjectId(departmentId)) {
      throw createHttpError('Invalid departmentId filter', 400);
    }
    memFilter.departmentId = new mongoose.Types.ObjectId(departmentId);
  }
  if (batch && typeof batch === 'string' && batch.trim()) {
    const escaped = batch.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    memFilter.batch = new RegExp(`^${escaped}$`, 'i');
  }

  const [memberships, departments] = await Promise.all([
    InstitutionMembership.find(memFilter)
      .populate(
        'userId',
        'name email avatarUrl status careerProfile.headline careerProfile.skills careerProfile.graduationYear careerProfile.education'
      )
      .populate('institutionId', 'name slug')
      .populate('departmentId', 'name code status')
      .sort({ createdAt: -1 })
      .lean(),
    Department.find({ institutionId: { $in: instObjectIds }, status: 'ACTIVE' })
      .select('_id name code institutionId')
      .sort({ name: 1 })
      .lean()
  ]);

  const activeMemberships = memberships.filter(
    (m) => m.userId && m.userId._id && m.userId.status === 'ACTIVE'
  );
  const studentIds = [...new Set(activeMemberships.map((m) => String(m.userId._id)))];

  if (studentIds.length === 0) {
    return { records: [], departments, applications: [] };
  }

  const studentObjectIds = studentIds.map((id) => new mongoose.Types.ObjectId(id));

  const [applications, solvedAgg, completedEnrollAgg] = await Promise.all([
    JobApplication.find({ candidateId: { $in: studentObjectIds } })
      .populate('organizationId', 'companyName')
      .populate('opportunityId', 'title companyName organizationId ownerInstitutionId')
      .select('candidateId opportunityId organizationId ownerInstitutionId status createdAt updatedAt')
      .lean(),
    CodingSubmission.aggregate([
      { $match: { userId: { $in: studentObjectIds }, verdict: 'ACCEPTED' } },
      { $group: { _id: { userId: '$userId', problemId: '$problemId' } } },
      { $group: { _id: '$_id.userId', totalSolved: { $sum: 1 } } }
    ]),
    Enrollment.aggregate([
      { $match: { userId: { $in: studentObjectIds }, status: 'completed' } },
      { $group: { _id: '$userId', completedCourses: { $sum: 1 } } }
    ])
  ]);

  const codingMap = new Map(solvedAgg.map((r) => [String(r._id), r.totalSolved]));
  const courseMap = new Map(completedEnrollAgg.map((r) => [String(r._id), r.completedCourses]));

  const appStatsByStudent = new Map();
  for (const app of applications) {
    const sid = String(app.candidateId);
    if (!appStatsByStudent.has(sid)) {
      appStatsByStudent.set(sid, {
        totalApplications: 0,
        selectedCount: 0,
        activeProcessCount: 0,
        placedCompanies: new Set(),
        latestStatus: null,
        latestUpdatedAt: 0
      });
    }
    const stat = appStatsByStudent.get(sid);
    if (app.status !== 'WITHDRAWN') {
      stat.totalApplications += 1;
    }
    if (app.status === 'SELECTED') {
      stat.selectedCount += 1;
      const compName =
        app.organizationId?.companyName || app.opportunityId?.companyName || 'Verified Employer';
      stat.placedCompanies.add(compName);
    } else if (
      ['SUBMITTED', 'APPLIED', 'UNDER_REVIEW', 'SHORTLISTED', 'ASSESSMENT', 'INTERVIEW', 'INTERVIEW_SCHEDULED'].includes(
        app.status
      )
    ) {
      stat.activeProcessCount += 1;
    }
    const ts = new Date(app.updatedAt || app.createdAt || 0).getTime();
    if (ts >= stat.latestUpdatedAt) {
      stat.latestUpdatedAt = ts;
      stat.latestStatus = app.status;
    }
  }

  // Deduplicate per student when viewing multiple authorized institutions
  const seenStudents = new Set();
  const records = [];
  for (const mem of activeMemberships) {
    const sid = String(mem.userId._id);
    if (seenStudents.has(sid)) continue;
    seenStudents.add(sid);

    const appStat = appStatsByStudent.get(sid);
    const selectedCount = appStat?.selectedCount || 0;
    const activeProcessCount = appStat?.activeProcessCount || 0;
    const placementStatus =
      selectedCount > 0 ? 'PLACED' : activeProcessCount > 0 ? 'IN_PROCESS' : 'UNPLACED';

    records.push({
      id: sid,
      membershipId: String(mem._id),
      name: mem.userId.name,
      email: mem.userId.email,
      avatarUrl: mem.userId.avatarUrl || '',
      headline: mem.userId.careerProfile?.headline || '',
      skills: Array.isArray(mem.userId.careerProfile?.skills) ? mem.userId.careerProfile.skills : [],
      graduationYear: mem.userId.careerProfile?.graduationYear || null,
      cgpa: extractStudentCgpa(mem.userId),
      batch: mem.batch || '',
      institution: mem.institutionId
        ? { id: String(mem.institutionId._id), name: mem.institutionId.name }
        : null,
      department: mem.departmentId
        ? { id: String(mem.departmentId._id), name: mem.departmentId.name, code: mem.departmentId.code }
        : null,
      codingSolved: codingMap.get(sid) || 0,
      completedCourses: courseMap.get(sid) || 0,
      applicationsCount: appStat?.totalApplications || 0,
      selectedCount,
      latestApplicationStatus: appStat?.latestStatus || null,
      placedCompanies: appStat ? Array.from(appStat.placedCompanies) : [],
      placementStatus
    });
  }

  return { records, departments, applications };
};

const getCampusStudentDirectory = async ({ recruitmentScope, query = {} }) => {
  const scopeInfo = await resolvePlacementInstitutionIds({
    recruitmentScope,
    queryInstitutionId: query.institutionId || ''
  });

  if (scopeInfo.requiresInstitutionSelection) {
    return {
      students: [],
      departments: [],
      institutions: scopeInfo.institutions,
      requiresInstitutionSelection: true,
      meta: { page: 1, limit: 25, total: 0, pages: 1 }
    };
  }

  const { records, departments } = await loadCampusStudentDataset({
    institutionIds: scopeInfo.institutionIds,
    departmentId: query.departmentId || '',
    batch: query.batch || ''
  });

  let filtered = records;

  if (query.placementStatus) {
    const target = String(query.placementStatus).trim().toUpperCase();
    if (['PLACED', 'IN_PROCESS', 'UNPLACED'].includes(target)) {
      filtered = filtered.filter((s) => s.placementStatus === target);
    }
  }

  if (query.graduationYear !== undefined && query.graduationYear !== '') {
    const gy = Number(query.graduationYear);
    if (!Number.isNaN(gy)) {
      filtered = filtered.filter((s) => Number(s.graduationYear) === gy);
    }
  }

  if (query.minCgpa !== undefined && query.minCgpa !== '') {
    const minC = Number(query.minCgpa);
    if (!Number.isNaN(minC)) {
      filtered = filtered.filter((s) => s.cgpa !== null && s.cgpa >= minC);
    }
  }

  if (query.q && typeof query.q === 'string' && query.q.trim()) {
    const qLower = query.q.trim().toLowerCase();
    filtered = filtered.filter((s) =>
      `${s.name} ${s.email} ${s.batch} ${s.department?.name || ''} ${s.department?.code || ''} ${(s.skills || []).join(' ')}`
        .toLowerCase()
        .includes(qLower)
    );
  }

  const page = Math.max(parseInt(query.page, 10) || 1, 1);
  const limit = Math.min(Math.max(parseInt(query.limit, 10) || 25, 1), 100);
  const skip = (page - 1) * limit;
  const paged = filtered.slice(skip, skip + limit);

  return {
    students: paged,
    departments,
    requiresInstitutionSelection: false,
    meta: {
      page,
      limit,
      total: filtered.length,
      pages: Math.ceil(filtered.length / limit) || 1
    }
  };
};

const getPlacementAnalytics = async ({ recruitmentScope, query = {} }) => {
  const scopeInfo = await resolvePlacementInstitutionIds({
    recruitmentScope,
    queryInstitutionId: query.institutionId || ''
  });

  if (scopeInfo.requiresInstitutionSelection) {
    return {
      requiresInstitutionSelection: true,
      institutions: scopeInfo.institutions,
      summary: {
        totalStudents: 0,
        placedStudents: 0,
        inProcessStudents: 0,
        unplacedStudents: 0,
        placementRatePercent: 0,
        totalApplications: 0,
        totalOffers: 0,
        participatingCompanies: 0
      },
      byDepartment: [],
      byBatch: [],
      companyOffers: [],
      unplacedStudents: []
    };
  }

  const { records, applications } = await loadCampusStudentDataset({
    institutionIds: scopeInfo.institutionIds
  });

  const totalStudents = records.length;
  const placedStudents = records.filter((r) => r.placementStatus === 'PLACED').length;
  const inProcessStudents = records.filter((r) => r.placementStatus === 'IN_PROCESS').length;
  const unplacedList = records.filter((r) => r.placementStatus === 'UNPLACED');
  const unplacedStudentsCount = unplacedList.length;
  const placementRatePercent =
    totalStudents > 0 ? Number(((placedStudents / totalStudents) * 100).toFixed(1)) : 0;

  const deptBuckets = new Map();
  const batchBuckets = new Map();

  for (const s of records) {
    const deptKey = s.department?.id || 'UNASSIGNED';
    if (!deptBuckets.has(deptKey)) {
      deptBuckets.set(deptKey, {
        departmentId: s.department?.id || null,
        code: s.department?.code || 'UNASSIGNED',
        name: s.department?.name || 'Unassigned',
        totalStudents: 0,
        placedStudents: 0,
        unplacedStudents: 0
      });
    }
    const dRow = deptBuckets.get(deptKey);
    dRow.totalStudents += 1;
    if (s.placementStatus === 'PLACED') dRow.placedStudents += 1;
    if (s.placementStatus === 'UNPLACED') dRow.unplacedStudents += 1;

    const batchKey = s.batch || (s.graduationYear ? String(s.graduationYear) : 'Unassigned');
    if (!batchBuckets.has(batchKey)) {
      batchBuckets.set(batchKey, {
        batch: batchKey,
        totalStudents: 0,
        placedStudents: 0,
        unplacedStudents: 0
      });
    }
    const bRow = batchBuckets.get(batchKey);
    bRow.totalStudents += 1;
    if (s.placementStatus === 'PLACED') bRow.placedStudents += 1;
    if (s.placementStatus === 'UNPLACED') bRow.unplacedStudents += 1;
  }

  const companyBuckets = new Map();
  let totalOffers = 0;
  let activeApplications = 0;

  for (const app of applications) {
    if (app.status !== 'WITHDRAWN') {
      activeApplications += 1;
    }
    const compName =
      app.organizationId?.companyName || app.opportunityId?.companyName || 'Campus / Partner Drive';
    if (!companyBuckets.has(compName)) {
      companyBuckets.set(compName, {
        companyName: compName,
        opportunityIds: new Set(),
        totalApplications: 0,
        selectedCount: 0
      });
    }
    const cRow = companyBuckets.get(compName);
    if (app.opportunityId?._id) cRow.opportunityIds.add(String(app.opportunityId._id));
    if (app.status !== 'WITHDRAWN') cRow.totalApplications += 1;
    if (app.status === 'SELECTED') {
      cRow.selectedCount += 1;
      totalOffers += 1;
    }
  }

  const withRate = (rows) =>
    rows.map((r) => ({
      ...r,
      placementRatePercent:
        r.totalStudents > 0 ? Number(((r.placedStudents / r.totalStudents) * 100).toFixed(1)) : 0
    }));

  const companyOffers = Array.from(companyBuckets.values())
    .map((c) => ({
      companyName: c.companyName,
      opportunityCount: c.opportunityIds.size,
      totalApplications: c.totalApplications,
      selectedCount: c.selectedCount
    }))
    .sort((a, b) => b.selectedCount - a.selectedCount || b.totalApplications - a.totalApplications);

  return {
    requiresInstitutionSelection: false,
    summary: {
      totalStudents,
      placedStudents,
      inProcessStudents,
      unplacedStudents: unplacedStudentsCount,
      placementRatePercent,
      totalApplications: activeApplications,
      totalOffers,
      participatingCompanies: companyOffers.length
    },
    byDepartment: withRate(Array.from(deptBuckets.values())).sort((a, b) =>
      a.name.localeCompare(b.name)
    ),
    byBatch: withRate(Array.from(batchBuckets.values())).sort((a, b) =>
      b.batch.localeCompare(a.batch)
    ),
    companyOffers,
    unplacedStudents: unplacedList.slice(0, 50)
  };
};

module.exports = {
  resolvePlacementInstitutionIds,
  getCampusStudentDirectory,
  getPlacementAnalytics
};
