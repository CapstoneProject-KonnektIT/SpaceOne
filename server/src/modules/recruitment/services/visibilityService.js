const mongoose = require('mongoose');
const InstitutionMembership = require('../../identity/models/InstitutionMembership');
const rbacService = require('../../rbac/rbacService');
const {
  CandidateVisibility,
  CandidateContactRequest,
  RecruiterOrganization,
  RecruitmentActivity
} = require('../models');
const { DISCOVERABILITY_MODES } = require('../models/CandidateVisibility');
const { OPPORTUNITY_TYPES } = require('../models/JobOpportunity');
const auditService = require('../../rbac/auditService');
const notificationService = require('../../notifications/services/notificationService');
const { createHttpError } = require('./txHelper');

const SHARING_BOOLEAN_KEYS = Object.freeze([
  'basicProfile',
  'education',
  'skills',
  'projects',
  'achievements',
  'certifications',
  'codingActivity',
  'externalCodingLinks',
  'learningAchievements',
  'contactInfo'
]);

const getOrCreateVisibility = async (userId) => {
  let doc = await CandidateVisibility.findOne({ userId });
  if (!doc) {
    doc = await CandidateVisibility.create({
      userId,
      discoverability: 'PRIVATE'
    });
  }
  return doc;
};

const updateMyVisibility = async ({ userId, updates = {}, ipAddress = '' }) => {
  const doc = await getOrCreateVisibility(userId);
  const changed = [];

  if (
    typeof updates.discoverability === 'string' &&
    DISCOVERABILITY_MODES.includes(updates.discoverability)
  ) {
    doc.discoverability = updates.discoverability;
    changed.push(`discoverability=${updates.discoverability}`);
  }

  if (Array.isArray(updates.allowedInstitutionIds)) {
    const validIds = updates.allowedInstitutionIds.filter((id) => mongoose.isValidObjectId(id));
    if (validIds.length > 0) {
      // Only allow active institutions the user actively belongs to
      const activeMemberships = await rbacService.listActiveInstitutionMemberships(userId);
      const validSet = new Set(validIds.map(String));
      doc.allowedInstitutionIds = activeMemberships
        .filter((m) => validSet.has(String(m.institutionId)))
        .map((m) => m.institutionId);
    } else {
      doc.allowedInstitutionIds = [];
    }
    changed.push('allowedInstitutionIds');
  }

  if (updates.sharing && typeof updates.sharing === 'object') {
    if (!doc.sharing) doc.sharing = {};
    for (const key of SHARING_BOOLEAN_KEYS) {
      if (updates.sharing[key] !== undefined) {
        doc.sharing[key] = Boolean(updates.sharing[key]);
        changed.push(`sharing.${key}`);
      }
    }
  }

  if (updates.opportunityNotificationsEnabled !== undefined) {
    doc.opportunityNotificationsEnabled = Boolean(updates.opportunityNotificationsEnabled);
    changed.push('opportunityNotificationsEnabled');
  }

  if (Array.isArray(updates.preferredOpportunityTypes)) {
    doc.preferredOpportunityTypes = [
      ...new Set(
        updates.preferredOpportunityTypes.filter((t) => OPPORTUNITY_TYPES.includes(t))
      )
    ];
    changed.push('preferredOpportunityTypes');
  }

  if (Array.isArray(updates.preferredSkills)) {
    doc.preferredSkills = [
      ...new Set(
        updates.preferredSkills
          .map((s) => String(s || '').trim().slice(0, 60))
          .filter(Boolean)
      )
    ].slice(0, 30);
    changed.push('preferredSkills');
  }

  doc.consentUpdatedAt = new Date();
  await doc.save();

  await Promise.all([
    auditService.recordAuditEvent({
      actorId: userId,
      targetUserId: userId,
      action: 'recruitment.visibility.updated',
      ipAddress,
      status: 'SUCCESS',
      metadata: {
        discoverability: doc.discoverability,
        contactInfo: Boolean(doc.sharing?.contactInfo),
        changed
      }
    }),
    RecruitmentActivity.create({
      actorId: userId,
      candidateId: userId,
      action: 'visibility.updated',
      visibilityScope: 'CANDIDATE_AUDIT',
      summary: `Updated Career Profile discoverability to ${doc.discoverability}`
    })
  ]);

  return CandidateVisibility.findById(doc._id)
    .populate('revokedOrganizationIds', 'companyName slug')
    .lean();
};

const revokeOrganizationConsent = async ({ userId, organizationId, ipAddress = '' }) => {
  if (!mongoose.isValidObjectId(organizationId)) {
    throw createHttpError('Invalid organization ID', 400);
  }
  const org = await RecruiterOrganization.findById(organizationId)
    .select('_id companyName')
    .lean();
  if (!org) {
    throw createHttpError('Recruiter organization not found', 404);
  }

  const doc = await getOrCreateVisibility(userId);
  const already = (doc.revokedOrganizationIds || []).some(
    (id) => id.toString() === String(organizationId)
  );
  if (!already) {
    doc.revokedOrganizationIds.push(org._id);
  }
  doc.consentUpdatedAt = new Date();
  await doc.save();

  // Revoke any active or pending contact sharing requests for that organization
  await CandidateContactRequest.updateMany(
    {
      organizationId: org._id,
      candidateId: userId,
      status: { $in: ['PENDING', 'ACCEPTED'] }
    },
    {
      $set: { status: 'REVOKED', revokedAt: new Date() }
    }
  );

  await Promise.all([
    auditService.recordAuditEvent({
      actorId: userId,
      targetUserId: userId,
      action: 'recruitment.consent.revoked',
      ipAddress,
      status: 'SUCCESS',
      metadata: { organizationId: org._id.toString(), companyName: org.companyName }
    }),
    RecruitmentActivity.create({
      organizationId: org._id,
      actorId: userId,
      candidateId: userId,
      action: 'consent.revoked',
      visibilityScope: 'CANDIDATE_AUDIT',
      summary: `Revoked profile and contact sharing access for ${org.companyName}`
    })
  ]);

  return CandidateVisibility.findById(doc._id)
    .populate('revokedOrganizationIds', 'companyName slug')
    .lean();
};

const restoreOrganizationConsent = async ({ userId, organizationId, ipAddress = '' }) => {
  if (!mongoose.isValidObjectId(organizationId)) {
    throw createHttpError('Invalid organization ID', 400);
  }
  const doc = await getOrCreateVisibility(userId);
  doc.revokedOrganizationIds = (doc.revokedOrganizationIds || []).filter(
    (id) => id.toString() !== String(organizationId)
  );
  doc.consentUpdatedAt = new Date();
  await doc.save();

  await auditService.recordAuditEvent({
    actorId: userId,
    targetUserId: userId,
    action: 'recruitment.consent.restored',
    ipAddress,
    status: 'SUCCESS',
    metadata: { organizationId: String(organizationId) }
  });

  return CandidateVisibility.findById(doc._id)
    .populate('revokedOrganizationIds', 'companyName slug')
    .lean();
};

const listMyAccessHistory = async (userId, query = {}) => {
  const page = Math.max(parseInt(query.page, 10) || 1, 1);
  const limit = Math.min(Math.max(parseInt(query.limit, 10) || 20, 1), 100);
  const skip = (page - 1) * limit;

  const filter = {
    candidateId: userId,
    visibilityScope: 'CANDIDATE_AUDIT'
  };

  const [entries, total] = await Promise.all([
    RecruitmentActivity.find(filter)
      .populate('organizationId', 'companyName slug industry verificationStatus')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    RecruitmentActivity.countDocuments(filter)
  ]);

  return {
    entries,
    meta: {
      page,
      limit,
      total,
      pages: Math.ceil(total / limit) || 1
    }
  };
};

const listMyContactRequests = async (userId) => {
  return CandidateContactRequest.find({ candidateId: userId })
    .populate('organizationId', 'companyName slug logoUrl industry headquarters verificationStatus')
    .populate('opportunityId', 'title opportunityType workMode location')
    .populate('requestedBy', 'name')
    .sort({ createdAt: -1 })
    .lean();
};

const respondToContactRequest = async ({ requestId, userId, action, ipAddress = '' }) => {
  if (!mongoose.isValidObjectId(requestId)) {
    throw createHttpError('Invalid contact request ID', 400);
  }
  if (!['ACCEPTED', 'REJECTED', 'REVOKED'].includes(action)) {
    throw createHttpError('Action must be ACCEPTED, REJECTED, or REVOKED', 400);
  }

  const reqDoc = await CandidateContactRequest.findOne({
    _id: requestId,
    candidateId: userId
  });
  if (!reqDoc) {
    throw createHttpError('Contact request not found', 404);
  }

  reqDoc.status = action;
  if (action === 'REVOKED') {
    reqDoc.revokedAt = new Date();
  } else {
    reqDoc.respondedAt = new Date();
  }
  await reqDoc.save();

  // If accepted, ensure sharing.contactInfo is opt-in enabled on candidate's visibility record
  if (action === 'ACCEPTED') {
    const vis = await getOrCreateVisibility(userId);
    if (!vis.sharing) vis.sharing = {};
    vis.sharing.contactInfo = true;
    vis.consentUpdatedAt = new Date();
    await vis.save();
  }

  const org = await RecruiterOrganization.findById(reqDoc.organizationId)
    .select('companyName')
    .lean();

  await Promise.all([
    auditService.recordAuditEvent({
      actorId: userId,
      targetUserId: userId,
      action: `recruitment.contact_request.${action.toLowerCase()}`,
      ipAddress,
      status: 'SUCCESS',
      metadata: {
        requestId: reqDoc._id.toString(),
        organizationId: reqDoc.organizationId.toString()
      }
    }),
    RecruitmentActivity.create({
      organizationId: reqDoc.organizationId,
      actorId: userId,
      candidateId: userId,
      action: `contact_request.${action.toLowerCase()}`,
      visibilityScope: 'CANDIDATE_AUDIT',
      summary: `Contact request from ${org?.companyName || 'Recruiter'} marked as ${action}`
    }),
    notificationService.createBulkNotifications({
      recipientIds: [reqDoc.requestedBy],
      senderId: userId,
      type: 'RECRUITMENT_CONTACT_RESPONDED',
      title: `Contact Request ${action === 'ACCEPTED' ? 'Accepted' : action === 'REJECTED' ? 'Declined' : 'Revoked'}`,
      message: `A candidate has ${action.toLowerCase()} your contact request for ${org?.companyName || 'your organization'}.`,
      resourceType: 'contact_request',
      resourceId: reqDoc._id,
      actionUrl: `/recruiter/talent/${userId}`,
      dedupeKey: `contact-resp:${reqDoc._id}:${action}`
    })
  ]);

  return CandidateContactRequest.findById(reqDoc._id)
    .populate('organizationId', 'companyName slug logoUrl')
    .lean();
};

module.exports = {
  SHARING_BOOLEAN_KEYS,
  getOrCreateVisibility,
  updateMyVisibility,
  revokeOrganizationConsent,
  restoreOrganizationConsent,
  listMyAccessHistory,
  listMyContactRequests,
  respondToContactRequest
};
