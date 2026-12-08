/**
 * Admin Dashboard Aggregation Service
 *
 * Computes real platform-wide KPIs, trends, and module statistics directly
 * from MongoDB aggregation pipelines and indexed counts. Never fabricates
 * data for unimplemented future modules.
 */

const User = require('../../identity/models/User');
const Institution = require('../../identity/models/Institution');
const OrganizationApplication = require('../../identity/models/OrganizationApplication');
const InstitutionMembership = require('../../identity/models/InstitutionMembership');
const RefreshSession = require('../../identity/models/RefreshSession');
const TenantDocument = require('../../../models/tenantDocumentModel');
const { RecruiterMembership } = require('../../recruitment/models');
const {
  Course,
  Enrollment,
  Assignment,
  AssignmentSubmission,
  Exam,
  ExamAttempt,
  QuestionBank
} = require('../../learning/models');
const {
  Problem: CodingProblem,
  Submission: CodingSubmission,
  ProviderUsage,
  ExecutionReservation,
  QuotaDiscrepancy
} = require('../../coding/models');
const AuditLog = require('../models/AuditLog');
const { normalizeInstitutionRole } = require('../roles');

const SECURITY_ACTION_REGEX =
  /^(auth\.user\.login_failed|rbac\.|auth\.user\.password_changed|auth\.session\.)/i;

const resolveDateWindow = (daysParam) => {
  const days = Math.min(Math.max(parseInt(daysParam, 10) || 30, 1), 365);
  const end = new Date();
  const start = new Date(end.getTime() - days * 24 * 60 * 60 * 1000);
  return { days, start, end };
};

const getDashboardOverview = async ({ days = 30 } = {}) => {
  const window = resolveDateWindow(days);
  const sinceWindow = window.start;

  const [
    userFacet,
    institutionFacet,
    membershipRoleCounts,
    courseCount,
    enrollmentCount,
    examCount,
    attemptCount,
    codingProblemFacet,
    codingSubmissionCount,
    pendingDocumentsCount,
    recentSecurityEventsCount,
    activeSessionsCount,
    reuseAlertsCount,
    newUsersInWindow,
    enrollmentsInWindow,
    submissionsInWindow,
    individualUsersCount,
    activeRecruitersList,
    pendingOrgAppsCount,
    recentAdminActions
  ] = await Promise.all([
    User.aggregate([
      {
        $facet: {
          totals: [
            {
              $group: {
                _id: null,
                total: { $sum: 1 },
                active: { $sum: { $cond: [{ $eq: ['$status', 'ACTIVE'] }, 1, 0] } },
                suspended: { $sum: { $cond: [{ $eq: ['$status', 'SUSPENDED'] }, 1, 0] } },
                deactivated: { $sum: { $cond: [{ $eq: ['$status', 'DEACTIVATED'] }, 1, 0] } },
                verifiedEmail: { $sum: { $cond: [{ $eq: ['$isEmailVerified', true] }, 1, 0] } }
              }
            }
          ]
        }
      }
    ]),
    Institution.aggregate([
      {
        $group: {
          _id: null,
          total: { $sum: 1 },
          active: { $sum: { $cond: [{ $eq: ['$status', 'ACTIVE'] }, 1, 0] } },
          suspended: { $sum: { $cond: [{ $eq: ['$status', 'SUSPENDED'] }, 1, 0] } },
          pendingVerification: {
            $sum: { $cond: [{ $eq: ['$verificationStatus', 'PENDING'] }, 1, 0] }
          }
        }
      }
    ]),
    InstitutionMembership.aggregate([
      { $match: { status: 'ACTIVE' } },
      { $group: { _id: '$role', count: { $sum: 1 } } }
    ]),
    Course.countDocuments({}),
    Enrollment.countDocuments({}),
    Exam.countDocuments({}),
    ExamAttempt.countDocuments({}),
    CodingProblem.aggregate([
      {
        $group: {
          _id: '$status',
          count: { $sum: 1 }
        }
      }
    ]),
    CodingSubmission.countDocuments({}),
    TenantDocument.countDocuments({ verificationStatus: 'pending' }),
    AuditLog.countDocuments({
      createdAt: { $gte: sinceWindow },
      $or: [{ status: 'FAILURE' }, { action: SECURITY_ACTION_REGEX }]
    }),
    RefreshSession.countDocuments({ isRevoked: false, expiresAt: { $gt: new Date() } }),
    RefreshSession.countDocuments({
      isRevoked: true,
      revokedReason: /reuse detected/i,
      updatedAt: { $gte: sinceWindow }
    }),
    User.countDocuments({ createdAt: { $gte: sinceWindow } }),
    Enrollment.countDocuments({ createdAt: { $gte: sinceWindow } }),
    CodingSubmission.countDocuments({ createdAt: { $gte: sinceWindow } }),
    User.countDocuments({ platformRole: { $in: ['USER', 'INDIVIDUAL_USER'] }, status: 'ACTIVE' }),
    RecruiterMembership.distinct('userId', { status: 'ACTIVE' }),
    OrganizationApplication.countDocuments({ status: { $in: ['PENDING', 'UNDER_REVIEW'] } }),
    AuditLog.find({})
      .populate('actorId', 'name email platformRole')
      .populate('targetUserId', 'name email')
      .populate('institutionId', 'name slug')
      .sort({ createdAt: -1 })
      .limit(10)
      .lean()
  ]);

  const u = userFacet[0]?.totals?.[0] || {
    total: 0,
    active: 0,
    suspended: 0,
    deactivated: 0,
    verifiedEmail: 0
  };
  const inst = institutionFacet[0] || {
    total: 0,
    active: 0,
    suspended: 0,
    pendingVerification: 0
  };

  const roleTotals = {
    STUDENT: 0,
    INSTITUTION_TEACHER: 0,
    INSTITUTION_MODERATOR: 0,
    INSTITUTION_ADMIN: 0
  };
  for (const row of membershipRoleCounts) {
    const canonical = normalizeInstitutionRole(row._id);
    if (canonical && Object.prototype.hasOwnProperty.call(roleTotals, canonical)) {
      roleTotals[canonical] += row.count;
    }
  }

  const codingByStatus = { PUBLISHED: 0, DRAFT: 0, ARCHIVED: 0 };
  for (const row of codingProblemFacet) {
    const key = String(row._id || '').toUpperCase();
    if (Object.prototype.hasOwnProperty.call(codingByStatus, key)) {
      codingByStatus[key] = row.count;
    }
  }

  return {
    window: {
      days: window.days,
      from: window.start.toISOString(),
      to: window.end.toISOString()
    },
    users: {
      total: u.total,
      active: u.active,
      suspended: u.suspended,
      deactivated: u.deactivated,
      verifiedEmail: u.verifiedEmail,
      unverifiedEmail: Math.max(0, u.total - u.verifiedEmail),
      newInWindow: newUsersInWindow,
      individualUsers: individualUsersCount,
      recruiters: Array.isArray(activeRecruitersList) ? activeRecruitersList.length : 0
    },
    institutions: {
      total: inst.total,
      active: inst.active,
      suspended: inst.suspended,
      pendingVerification: inst.pendingVerification,
      pendingApplications: pendingOrgAppsCount,
      pendingDocuments: pendingDocumentsCount
    },
    memberships: {
      students: roleTotals.STUDENT,
      teachers: roleTotals.INSTITUTION_TEACHER,
      moderators: roleTotals.INSTITUTION_MODERATOR,
      institutionAdmins: roleTotals.INSTITUTION_ADMIN
    },
    learning: {
      courses: courseCount,
      enrollments: enrollmentCount,
      enrollmentsInWindow,
      exams: examCount,
      assessmentAttempts: attemptCount
    },
    coding: {
      totalProblems: codingByStatus.PUBLISHED + codingByStatus.DRAFT + codingByStatus.ARCHIVED,
      publishedProblems: codingByStatus.PUBLISHED,
      draftProblems: codingByStatus.DRAFT,
      archivedProblems: codingByStatus.ARCHIVED,
      submissions: codingSubmissionCount,
      submissionsInWindow
    },
    security: {
      recentSecurityEvents: recentSecurityEventsCount,
      recentSecurityEvents7d: recentSecurityEventsCount,
      activeSessions: activeSessionsCount,
      tokenReuseAlerts: reuseAlertsCount,
      tokenReuseAlerts7d: reuseAlertsCount
    },
    recentAdminActions,
    futureModules: {
      community: { implemented: false, pendingModerationReports: null },
      hackathons: { implemented: false, participationCount: null },
      careerPassport: { implemented: false, verifiedCredentials: null }
    }
  };
};

const aggregateDailySeries = async (Model, dateField, start, end, extraMatch = {}) => {
  const rows = await Model.aggregate([
    {
      $match: {
        ...extraMatch,
        [dateField]: { $gte: start, $lte: end }
      }
    },
    {
      $group: {
        _id: {
          $dateToString: { format: '%Y-%m-%d', date: `$${dateField}` }
        },
        count: { $sum: 1 }
      }
    },
    { $sort: { _id: 1 } }
  ]);

  return rows.map((r) => ({ date: r._id, count: r.count }));
};

const getDashboardActivity = async ({ days = 30 } = {}) => {
  const window = resolveDateWindow(days);

  const [
    userRegistrations,
    institutionGrowth,
    learningEnrollments,
    codingSubmissions,
    examAttempts,
    recentAdminActivity
  ] = await Promise.all([
    aggregateDailySeries(User, 'createdAt', window.start, window.end),
    aggregateDailySeries(Institution, 'createdAt', window.start, window.end),
    aggregateDailySeries(Enrollment, 'createdAt', window.start, window.end),
    aggregateDailySeries(CodingSubmission, 'createdAt', window.start, window.end),
    aggregateDailySeries(ExamAttempt, 'createdAt', window.start, window.end),
    AuditLog.find({})
      .populate('actorId', 'name email platformRole')
      .populate('targetUserId', 'name email')
      .populate('institutionId', 'name slug')
      .sort({ createdAt: -1 })
      .limit(15)
      .lean()
  ]);

  return {
    window: {
      days: window.days,
      from: window.start.toISOString(),
      to: window.end.toISOString()
    },
    trends: {
      userRegistrations,
      institutionGrowth,
      learningEnrollments,
      codingSubmissions,
      examAttempts
    },
    recentAdminActivity
  };
};

const getModuleStatistics = async () => {
  const [
    coursesByStatus,
    assignmentsCount,
    assignmentSubmissionsCount,
    examsByStatus,
    questionBanksCount,
    codingVerdicts,
    openReservationsCount,
    discrepanciesCount,
    latestUsage,
    documentsByStatus
  ] = await Promise.all([
    Course.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
    Assignment.countDocuments({}),
    AssignmentSubmission.countDocuments({}),
    Exam.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
    QuestionBank.countDocuments({}),
    CodingSubmission.aggregate([{ $group: { _id: '$verdict', count: { $sum: 1 } } }]),
    ProviderUsage.aggregate([{ $group: { _id: null, total: { $sum: '$inFlightCount' } } }]),
    QuotaDiscrepancy.countDocuments({}),
    ProviderUsage.findOne({}).sort({ updatedAt: -1 }).lean(),
    TenantDocument.aggregate([{ $group: { _id: '$verificationStatus', count: { $sum: 1 } } }])
  ]);

  const toMap = (rows) =>
    rows.reduce((acc, row) => {
      acc[row._id || 'unknown'] = row.count;
      return acc;
    }, {});

  const todayKey = new Date().toISOString().slice(0, 10);
  const dailyRuns = latestUsage?.days?.[todayKey]?.dailyRuns || 0;
  const openReservations =
    openReservationsCount?.[0]?.total ?? latestUsage?.inFlightCount ?? 0;

  return {
    modules: {
      learning: {
        implemented: true,
        coursesByStatus: toMap(coursesByStatus),
        assignments: assignmentsCount,
        assignmentSubmissions: assignmentSubmissionsCount
      },
      assessments: {
        implemented: true,
        examsByStatus: toMap(examsByStatus),
        questionBanks: questionBanksCount
      },
      coding: {
        implemented: true,
        verdicts: toMap(codingVerdicts),
        openReservations,
        discrepancies: discrepanciesCount,
        quotaUsage: latestUsage
          ? {
              month: latestUsage.month,
              monthKey: latestUsage.month,
              monthlyRuns: latestUsage.monthlyRuns || 0,
              monthlyUsed: latestUsage.monthlyRuns || 0,
              dailyRuns,
              dailyUsed: dailyRuns,
              inFlightCount: latestUsage.inFlightCount || 0
            }
          : null
      },
      documents: {
        implemented: true,
        byVerificationStatus: toMap(documentsByStatus)
      },
      community: {
        implemented: false,
        status: 'COMING_SOON'
      },
      hackathons: {
        implemented: false,
        status: 'COMING_SOON'
      },
      careerPassport: {
        implemented: false,
        status: 'COMING_SOON'
      }
    }
  };
};

module.exports = {
  getDashboardOverview,
  getDashboardActivity,
  getModuleStatistics
};
