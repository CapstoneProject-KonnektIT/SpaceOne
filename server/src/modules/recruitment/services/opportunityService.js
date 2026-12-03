const crypto = require('crypto');
const mongoose = require('mongoose');
const {
  JobOpportunity,
  SavedOpportunity,
  JobApplication,
  CandidateVisibility,
  RecruiterOrganization,
  RecruitmentActivity
} = require('../models');
const { OPPORTUNITY_TYPES, WORK_MODES } = require('../models/JobOpportunity');
const adminSettingsService = require('../../rbac/services/adminSettingsService');
const auditService = require('../../rbac/auditService');
const notificationService = require('../../notifications/services/notificationService');
const { createHttpError } = require('./txHelper');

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

  if (payload.opportunityType !== undefined) {
    fields.opportunityType = OPPORTUNITY_TYPES.includes(payload.opportunityType)
      ? payload.opportunityType
      : 'INTERNSHIP';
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
  if (payload.applicationDeadline !== undefined) {
    fields.applicationDeadline = payload.applicationDeadline
      ? new Date(payload.applicationDeadline)
      : null;
  }
  if (payload.openings !== undefined) {
    const openings = Number(payload.openings);
    fields.openings = Number.isInteger(openings) && openings >= 1 ? Math.min(openings, 1000) : 1;
  }
  if (payload.applicationInstructions !== undefined) {
    fields.applicationInstructions = String(payload.applicationInstructions || '').trim().slice(0, 1500);
  }

  return fields;
};

const createOpportunity = async ({ organizationId, actor, payload = {}, ipAddress = '' }) => {
  const fields = parseOpportunityFields(payload, { isUpdate: false });
  const opp = await JobOpportunity.create({
    ...fields,
    organizationId,
    createdBy: actor._id,
    slug: slugifyTitle(fields.title),
    status: 'DRAFT'
  });

  await Promise.all([
    RecruitmentActivity.create({
      organizationId,
      actorId: actor._id,
      opportunityId: opp._id,
      action: 'opportunity.created',
      visibilityScope: 'ORG_ONLY',
      summary: `${actor.name} created opportunity "${opp.title}"`
    }),
    auditService.recordAuditEvent({
      actorId: actor._id,
      action: 'recruitment.opportunity.created',
      ipAddress,
      status: 'SUCCESS',
      metadata: { organizationId: String(organizationId), opportunityId: opp._id.toString() }
    })
  ]);

  return opp.toObject();
};

const listOrgOpportunities = async (organizationId, query = {}) => {
  const page = Math.max(parseInt(query.page, 10) || 1, 1);
  const limit = Math.min(Math.max(parseInt(query.limit, 10) || 20, 1), 100);
  const skip = (page - 1) * limit;

  const filter = { organizationId };
  if (query.status && typeof query.status === 'string') {
    filter.status = query.status.trim().toUpperCase();
  }
  if (query.q && typeof query.q === 'string' && query.q.trim()) {
    const regex = new RegExp(query.q.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = [{ title: regex }, { location: regex }, { requiredSkills: regex }];
  }

  const [opportunities, total] = await Promise.all([
    JobOpportunity.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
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
      ...o,
      applicantCount: countMap.get(o._id.toString()) || 0
    })),
    meta: { page, limit, total, pages: Math.ceil(total / limit) || 1 }
  };
};

const getOrgOpportunityDetail = async ({ organizationId, opportunityId }) => {
  if (!mongoose.isValidObjectId(opportunityId)) {
    throw createHttpError('Invalid opportunity ID', 400);
  }
  const opp = await JobOpportunity.findOne({
    _id: opportunityId,
    organizationId
  })
    .populate('organizationId', 'companyName slug logoUrl verificationStatus')
    .lean();

  if (!opp) {
    throw createHttpError('Opportunity not found in your organization', 404);
  }
  return opp;
};

const updateOpportunity = async ({
  organizationId,
  opportunityId,
  actor,
  payload = {},
  ipAddress = ''
}) => {
  if (!mongoose.isValidObjectId(opportunityId)) {
    throw createHttpError('Invalid opportunity ID', 400);
  }

  const opp = await JobOpportunity.findOne({ _id: opportunityId, organizationId });
  if (!opp) {
    throw createHttpError('Opportunity not found in your organization', 404);
  }

  const fields = parseOpportunityFields(payload, { isUpdate: true });
  Object.assign(opp, fields);
  await opp.save();

  await Promise.all([
    RecruitmentActivity.create({
      organizationId,
      actorId: actor._id,
      opportunityId: opp._id,
      action: 'opportunity.updated',
      visibilityScope: 'ORG_ONLY',
      summary: `${actor.name} updated "${opp.title}"`
    }),
    auditService.recordAuditEvent({
      actorId: actor._id,
      action: 'recruitment.opportunity.updated',
      ipAddress,
      status: 'SUCCESS',
      metadata: { organizationId: String(organizationId), opportunityId: opp._id.toString() }
    })
  ]);

  return opp.toObject();
};

const notifyMatchingOptedInStudents = async ({ opp, org, actorId }) => {
  const candidates = await CandidateVisibility.find({
    opportunityNotificationsEnabled: true,
    discoverability: { $in: ['RECRUITER_DISCOVERABLE', 'INSTITUTION_ONLY'] },
    revokedOrganizationIds: { $ne: opp.organizationId }
  })
    .select('userId preferredOpportunityTypes preferredSkills')
    .lean();

  if (candidates.length === 0) return;

  const oppSkillsLower = new Set((opp.requiredSkills || []).map((s) => s.toLowerCase()));
  const recipientIds = candidates
    .filter((vis) => {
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

  if (recipientIds.length === 0) return;

  await notificationService.createBulkNotifications({
    recipientIds,
    senderId: actorId,
    type: 'RECRUITMENT_OPPORTUNITY_PUBLISHED',
    title: `New Opportunity: ${opp.title}`,
    message: `${org?.companyName || 'A verified organization'} posted "${opp.title}" matching your career preferences.`,
    resourceType: 'opportunity',
    resourceId: opp._id,
    actionUrl: `/careers/opportunities`,
    dedupeKey: `opp-pub:${opp._id}`
  });
};

const transitionOpportunityStatus = async ({
  organizationId,
  opportunityId,
  targetStatus,
  actor,
  ipAddress = ''
}) => {
  if (!mongoose.isValidObjectId(opportunityId)) {
    throw createHttpError('Invalid opportunity ID', 400);
  }

  const [opp, org, settings] = await Promise.all([
    JobOpportunity.findOne({ _id: opportunityId, organizationId }),
    RecruiterOrganization.findById(organizationId).lean(),
    adminSettingsService.getOrCreateSettings()
  ]);

  if (!opp) {
    throw createHttpError('Opportunity not found in your organization', 404);
  }
  if (!org) {
    throw createHttpError('Recruiter organization not found', 404);
  }

  let nextStatus = targetStatus;
  if (targetStatus === 'PUBLISHED') {
    if (org.verificationStatus !== 'VERIFIED') {
      throw createHttpError('Organization must be verified before publishing opportunities', 403);
    }
    if (settings?.recruitmentSettings?.requireOpportunityApproval) {
      nextStatus = 'PENDING_APPROVAL';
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
      organizationId,
      actorId: actor._id,
      opportunityId: opp._id,
      action: `opportunity.${nextStatus.toLowerCase()}`,
      visibilityScope: 'ORG_ONLY',
      summary: `${actor.name} changed "${opp.title}" status to ${nextStatus}`
    }),
    auditService.recordAuditEvent({
      actorId: actor._id,
      action: `recruitment.opportunity.${nextStatus.toLowerCase()}`,
      ipAddress,
      status: 'SUCCESS',
      metadata: { organizationId: String(organizationId), opportunityId: opp._id.toString() }
    })
  ]);

  if (nextStatus === 'PUBLISHED') {
    await notifyMatchingOptedInStudents({ opp, org, actorId: actor._id }).catch(() => {});
  }

  return opp.toObject();
};

const listPublicOpportunities = async ({ userId, query = {} }) => {
  const page = Math.max(parseInt(query.page, 10) || 1, 1);
  const limit = Math.min(Math.max(parseInt(query.limit, 10) || 12, 1), 50);
  const skip = (page - 1) * limit;

  const verifiedOrgIds = await RecruiterOrganization.find({
    verificationStatus: 'VERIFIED'
  }).distinct('_id');

  if (verifiedOrgIds.length === 0) {
    return { opportunities: [], meta: { page, limit, total: 0, pages: 1 } };
  }

  const filter = {
    organizationId: { $in: verifiedOrgIds },
    status: 'PUBLISHED'
  };

  if (query.type && OPPORTUNITY_TYPES.includes(query.type)) {
    filter.opportunityType = query.type;
  }
  if (query.workMode && WORK_MODES.includes(query.workMode)) {
    filter.workMode = query.workMode;
  }
  if (query.location && typeof query.location === 'string' && query.location.trim()) {
    filter.location = new RegExp(query.location.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
  }
  if (query.skills && typeof query.skills === 'string' && query.skills.trim()) {
    const skillRegexes = query.skills
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .map((s) => new RegExp(s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i'));
    if (skillRegexes.length > 0) {
      filter.$and = filter.$and || [];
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
    filter.$and = filter.$and || [];
    filter.$and.push({
      $or: [{ title: regex }, { description: regex }, { requiredSkills: regex }, { location: regex }]
    });
  }

  if ((query.savedOnly === 'true' || query.savedOnly === true) && userId) {
    const savedIds = await SavedOpportunity.find({ userId }).distinct('opportunityId');
    filter._id = { $in: savedIds };
  }

  const [rows, total, savedDocs, appliedDocs] = await Promise.all([
    JobOpportunity.find(filter)
      .populate('organizationId', 'companyName slug logoUrl industry headquarters verificationStatus website')
      .select('-reports')
      .sort({ publishedAt: -1, createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    JobOpportunity.countDocuments(filter),
    userId ? SavedOpportunity.find({ userId }).select('opportunityId').lean() : Promise.resolve([]),
    userId
      ? JobApplication.find({ candidateId: userId, status: { $ne: 'WITHDRAWN' } })
          .select('opportunityId status')
          .lean()
      : Promise.resolve([])
  ]);

  const savedSet = new Set(savedDocs.map((s) => s.opportunityId.toString()));
  const appliedMap = new Map(appliedDocs.map((a) => [a.opportunityId.toString(), a.status]));

  return {
    opportunities: rows.map((opp) => ({
      ...opp,
      organization: opp.organizationId,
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
    .populate('organizationId', 'companyName slug logoUrl website industry headquarters organizationSize verificationStatus')
    .select('-reports')
    .lean();

  if (!opp || opp.organizationId?.verificationStatus !== 'VERIFIED') {
    throw createHttpError('Opportunity not found', 404);
  }

  const [saved, app] = userId
    ? await Promise.all([
        SavedOpportunity.exists({ userId, opportunityId }),
        JobApplication.findOne({ opportunityId, candidateId: userId }).select('status _id').lean()
      ])
    : [false, null];

  return {
    ...opp,
    organization: opp.organizationId,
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

module.exports = {
  createOpportunity,
  listOrgOpportunities,
  getOrgOpportunityDetail,
  updateOpportunity,
  transitionOpportunityStatus,
  listPublicOpportunities,
  getPublicOpportunityDetail,
  saveOpportunity,
  unsaveOpportunity,
  reportOpportunity
};
