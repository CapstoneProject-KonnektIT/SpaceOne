const mongoose = require('mongoose');
const {
  RecruiterOrganization,
  RecruiterMembership,
  RecruiterVerification,
  JobOpportunity,
  JobApplication
} = require('../models');
const { VERIFICATION_STATUSES } = require('../models/RecruiterOrganization');
const auditService = require('../../rbac/auditService');
const notificationService = require('../../notifications/services/notificationService');
const adminSettingsService = require('../../rbac/services/adminSettingsService');
const { createHttpError } = require('./txHelper');

const getAdminRecruitmentOverview = async () => {
  const [
    totalOrgs,
    pendingOrgs,
    verifiedOrgs,
    suspendedOrgs,
    publishedOpportunities,
    pendingApprovalOpps,
    reportedOpportunities,
    totalApplications
  ] = await Promise.all([
    RecruiterOrganization.countDocuments({}),
    RecruiterOrganization.countDocuments({ verificationStatus: 'PENDING' }),
    RecruiterOrganization.countDocuments({ verificationStatus: 'VERIFIED' }),
    RecruiterOrganization.countDocuments({ verificationStatus: 'SUSPENDED' }),
    JobOpportunity.countDocuments({ status: 'PUBLISHED' }),
    JobOpportunity.countDocuments({ status: 'PENDING_APPROVAL' }),
    JobOpportunity.countDocuments({ reportedCount: { $gt: 0 } }),
    JobApplication.countDocuments({})
  ]);

  return {
    organizations: {
      total: totalOrgs,
      pending: pendingOrgs,
      verified: verifiedOrgs,
      suspended: suspendedOrgs
    },
    opportunities: {
      published: publishedOpportunities,
      pendingApproval: pendingApprovalOpps,
      reported: reportedOpportunities
    },
    applications: {
      total: totalApplications
    }
  };
};

const listOrganizations = async (query = {}) => {
  const page = Math.max(parseInt(query.page, 10) || 1, 1);
  const limit = Math.min(Math.max(parseInt(query.limit, 10) || 20, 1), 100);
  const skip = (page - 1) * limit;

  const filter = {};
  if (query.status && VERIFICATION_STATUSES.includes(query.status)) {
    filter.verificationStatus = query.status;
  }
  if (query.q && typeof query.q === 'string' && query.q.trim()) {
    const regex = new RegExp(query.q.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = [{ companyName: regex }, { industry: regex }, { contactEmail: regex }];
  }

  const [orgs, total] = await Promise.all([
    RecruiterOrganization.find(filter)
      .populate('createdBy', 'name email')
      .populate('verifiedBy', 'name email')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    RecruiterOrganization.countDocuments(filter)
  ]);

  const orgIds = orgs.map((o) => o._id);
  const [verifications, oppCounts, memCounts] = await Promise.all([
    orgIds.length > 0
      ? RecruiterVerification.find({ organizationId: { $in: orgIds } })
          .sort({ createdAt: -1 })
          .lean()
      : [],
    orgIds.length > 0
      ? JobOpportunity.aggregate([
          { $match: { organizationId: { $in: orgIds } } },
          { $group: { _id: '$organizationId', count: { $sum: 1 } } }
        ])
      : [],
    orgIds.length > 0
      ? RecruiterMembership.aggregate([
          { $match: { organizationId: { $in: orgIds }, status: 'ACTIVE' } },
          { $group: { _id: '$organizationId', count: { $sum: 1 } } }
        ])
      : []
  ]);

  const latestVerMap = new Map();
  for (const v of verifications) {
    const k = v.organizationId.toString();
    if (!latestVerMap.has(k)) latestVerMap.set(k, v);
  }
  const oppMap = new Map(oppCounts.map((c) => [c._id.toString(), c.count]));
  const memMap = new Map(memCounts.map((c) => [c._id.toString(), c.count]));

  return {
    organizations: orgs.map((o) => ({
      ...o,
      latestVerification: latestVerMap.get(o._id.toString()) || null,
      opportunityCount: oppMap.get(o._id.toString()) || 0,
      memberCount: memMap.get(o._id.toString()) || 0
    })),
    meta: { page, limit, total, pages: Math.ceil(total / limit) || 1 }
  };
};

const reviewOrganizationVerification = async ({
  orgId,
  status,
  reviewComment = '',
  actor,
  ipAddress = ''
}) => {
  if (!mongoose.isValidObjectId(orgId)) {
    throw createHttpError('Invalid organization ID', 400);
  }
  if (!['VERIFIED', 'REJECTED', 'SUSPENDED', 'PENDING'].includes(status)) {
    throw createHttpError('Invalid verification status', 400);
  }

  const org = await RecruiterOrganization.findById(orgId);
  if (!org) {
    throw createHttpError('Recruiter organization not found', 404);
  }

  const cleanComment = String(reviewComment || '').trim().slice(0, 1000);
  org.verificationStatus = status;
  org.verificationNotes = cleanComment;
  if (status === 'VERIFIED') {
    org.verifiedBy = actor._id;
    org.verifiedAt = new Date();
  }
  await org.save();

  const latestVer = await RecruiterVerification.findOne({ organizationId: org._id }).sort({
    createdAt: -1
  });
  if (latestVer) {
    latestVer.status = status;
    latestVer.reviewedBy = actor._id;
    latestVer.reviewedAt = new Date();
    latestVer.reviewComment = cleanComment;
    await latestVer.save();
  }

  if (status === 'SUSPENDED') {
    await JobOpportunity.updateMany(
      { organizationId: org._id, status: 'PUBLISHED' },
      { $set: { status: 'CLOSED', closedAt: new Date() } }
    );
  }

  const orgAdmins = await RecruiterMembership.find({
    organizationId: org._id,
    role: { $in: ['RECRUITER_ADMIN', 'EMPLOYER_ADMIN'] },
    status: 'ACTIVE'
  })
    .select('userId')
    .lean();

  await Promise.all([
    auditService.recordAuditEvent({
      actorId: actor._id,
      action: `recruitment.admin.org_${status.toLowerCase()}`,
      ipAddress,
      status: 'SUCCESS',
      metadata: {
        organizationId: org._id.toString(),
        companyName: org.companyName,
        reviewComment: cleanComment
      }
    }),
    notificationService.createBulkNotifications({
      recipientIds: orgAdmins.map((m) => m.userId),
      senderId: actor._id,
      type: 'RECRUITMENT_ORG_VERIFICATION',
      title: `Organization Verification: ${status}`,
      message: `${org.companyName} verification status updated to ${status}${cleanComment ? `: ${cleanComment}` : '.'}`,
      resourceType: 'recruiter_org',
      resourceId: org._id,
      actionUrl: '/recruiter/organization'
    })
  ]);

  return org.toObject();
};

const listAdminOpportunities = async (query = {}) => {
  const page = Math.max(parseInt(query.page, 10) || 1, 1);
  const limit = Math.min(Math.max(parseInt(query.limit, 10) || 20, 1), 100);
  const skip = (page - 1) * limit;

  const filter = {};
  if (query.status && typeof query.status === 'string') {
    filter.status = query.status.trim().toUpperCase();
  }
  if (query.reportedOnly === 'true' || query.reportedOnly === true) {
    filter.reportedCount = { $gt: 0 };
  }
  if (query.q && typeof query.q === 'string' && query.q.trim()) {
    const regex = new RegExp(query.q.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = [{ title: regex }, { location: regex }];
  }

  const [opportunities, total] = await Promise.all([
    JobOpportunity.find(filter)
      .populate('organizationId', 'companyName slug verificationStatus')
      .populate('createdBy', 'name email')
      .sort({ reportedCount: -1, createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    JobOpportunity.countDocuments(filter)
  ]);

  return {
    opportunities,
    meta: { page, limit, total, pages: Math.ceil(total / limit) || 1 }
  };
};

const moderateOpportunity = async ({
  opportunityId,
  action,
  note = '',
  actor,
  ipAddress = ''
}) => {
  if (!mongoose.isValidObjectId(opportunityId)) {
    throw createHttpError('Invalid opportunity ID', 400);
  }
  if (!['APPROVE', 'CLOSE', 'ARCHIVE', 'DISMISS_REPORTS'].includes(action)) {
    throw createHttpError('Invalid moderation action', 400);
  }

  const opp = await JobOpportunity.findById(opportunityId);
  if (!opp) {
    throw createHttpError('Opportunity not found', 404);
  }

  if (action === 'APPROVE') {
    opp.status = 'PUBLISHED';
    opp.publishedAt = opp.publishedAt || new Date();
  } else if (action === 'CLOSE') {
    opp.status = 'CLOSED';
    opp.closedAt = new Date();
    for (const r of opp.reports || []) {
      if (r.status === 'OPEN') r.status = 'ACTIONED';
    }
    opp.reportedCount = 0;
  } else if (action === 'ARCHIVE') {
    opp.status = 'ARCHIVED';
    for (const r of opp.reports || []) {
      if (r.status === 'OPEN') r.status = 'ACTIONED';
    }
    opp.reportedCount = 0;
  } else if (action === 'DISMISS_REPORTS') {
    for (const r of opp.reports || []) {
      if (r.status === 'OPEN') r.status = 'DISMISSED';
    }
    opp.reportedCount = 0;
  }

  await opp.save();

  await auditService.recordAuditEvent({
    actorId: actor._id,
    action: `recruitment.admin.opportunity_${action.toLowerCase()}`,
    ipAddress,
    status: 'SUCCESS',
    metadata: {
      opportunityId: opp._id.toString(),
      organizationId: opp.organizationId.toString(),
      note: String(note || '').trim().slice(0, 500)
    }
  });

  return opp.toObject();
};

const listRecruitmentAuditLogs = async (query = {}) => {
  return auditService.queryAuditLogs({
    ...query,
    resource: 'recruitment.'
  });
};

const getRecruitmentSettings = async () => {
  const settings = await adminSettingsService.getOrCreateSettings();
  return {
    recruitmentEnabled: settings.featureFlags?.recruitmentEnabled !== false,
    recruitmentSettings: settings.recruitmentSettings || {
      requireOpportunityApproval: false,
      aiTalentSearchEnabled: true,
      maxDailyInvitationsPerOrg: 50
    }
  };
};

const updateRecruitmentSettings = async ({ updates = {}, actor, ipAddress = '' }) => {
  const payload = {};
  if (updates.recruitmentEnabled !== undefined) {
    payload.featureFlags = { recruitmentEnabled: Boolean(updates.recruitmentEnabled) };
  }
  if (updates.recruitmentSettings && typeof updates.recruitmentSettings === 'object') {
    payload.recruitmentSettings = updates.recruitmentSettings;
  }
  const updated = await adminSettingsService.updatePlatformSettings({
    updates: payload,
    actor,
    ipAddress
  });
  return {
    recruitmentEnabled: updated.featureFlags?.recruitmentEnabled !== false,
    recruitmentSettings: updated.recruitmentSettings
  };
};

module.exports = {
  getAdminRecruitmentOverview,
  listOrganizations,
  reviewOrganizationVerification,
  listAdminOpportunities,
  moderateOpportunity,
  listRecruitmentAuditLogs,
  getRecruitmentSettings,
  updateRecruitmentSettings
};
