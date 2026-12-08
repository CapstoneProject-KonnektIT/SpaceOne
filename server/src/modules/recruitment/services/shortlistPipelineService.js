const mongoose = require('mongoose');
const User = require('../../identity/models/User');
const {
  CandidateShortlist,
  CandidateInvitation,
  CandidateVisibility,
  JobOpportunity,
  RecruiterOrganization,
  RecruitmentPipeline,
  RecruitmentActivity
} = require('../models');
const { PIPELINE_STAGES, DECISION_OUTCOMES } = require('../models/RecruitmentPipeline');
const candidateDiscoveryService = require('./candidateDiscoveryService');
const auditService = require('../../rbac/auditService');
const notificationService = require('../../notifications/services/notificationService');
const { createHttpError } = require('./txHelper');

const assertDiscoverableForOrg = async (organizationId, candidateId) => {
  const user = await User.findById(candidateId).select('_id name status careerProfile').lean();
  if (!user || user.status !== 'ACTIVE') {
    throw createHttpError('Candidate not found', 404);
  }
  const vis = await CandidateVisibility.findOne({ userId: candidateId }).lean();
  const isRevoked =
    vis &&
    Array.isArray(vis.revokedOrganizationIds) &&
    vis.revokedOrganizationIds.some((id) => id.toString() === String(organizationId));
  if (isRevoked) {
    throw createHttpError('Candidate has revoked access for your organization', 403);
  }
  if (vis?.discoverability !== 'RECRUITER_DISCOVERABLE') {
    throw createHttpError('Candidate profile is not discoverable to recruiters', 403);
  }
  return { user, vis };
};

const listShortlists = async (organizationId, query = {}) => {
  const filter = { organizationId };
  if (query.listName && typeof query.listName === 'string' && query.listName.trim()) {
    filter.listName = query.listName.trim();
  }

  const rows = await CandidateShortlist.find(filter)
    .populate('candidateId', 'name avatarUrl status careerProfile')
    .populate('opportunityId', 'title opportunityType')
    .populate('savedBy', 'name')
    .sort({ createdAt: -1 })
    .lean();

  const candidateIds = rows.map((r) => r.candidateId?._id).filter(Boolean);
  const visDocs =
    candidateIds.length > 0
      ? await CandidateVisibility.find({ userId: { $in: candidateIds } }).lean()
      : [];
  const visMap = new Map(visDocs.map((v) => [v.userId.toString(), v]));

  const items = [];
  for (const row of rows) {
    const u = row.candidateId;
    if (!u || u.status !== 'ACTIVE') continue;
    const vis = visMap.get(u._id.toString());
    const revoked =
      vis &&
      Array.isArray(vis.revokedOrganizationIds) &&
      vis.revokedOrganizationIds.some((id) => id.toString() === String(organizationId));
    if (revoked) continue;

    const sharing = vis?.sharing || {};
    const cp = u.careerProfile || {};
    items.push({
      id: row._id,
      listName: row.listName,
      tags: row.tags || [],
      privateNotes: row.privateNotes || '',
      opportunity: row.opportunityId || null,
      savedBy: row.savedBy || null,
      createdAt: row.createdAt,
      candidate: {
        id: u._id.toString(),
        name: sharing.basicProfile !== false ? u.name : 'Candidate',
        avatarUrl: sharing.basicProfile !== false ? u.avatarUrl || '' : '',
        headline: sharing.basicProfile !== false ? cp.headline || '' : '',
        skills: sharing.skills !== false ? cp.skills || [] : [],
        graduationYear: sharing.education !== false ? cp.graduationYear || null : null
      }
    });
  }

  return items;
};

const saveCandidate = async ({ organizationId, actor, payload = {}, ipAddress = '' }) => {
  const candidateId = payload.candidateId;
  if (!mongoose.isValidObjectId(candidateId)) {
    throw createHttpError('Invalid candidate ID', 400);
  }
  await assertDiscoverableForOrg(organizationId, candidateId);

  const listName =
    typeof payload.listName === 'string' && payload.listName.trim()
      ? payload.listName.trim().slice(0, 80)
      : 'Shortlist';
  const tags = Array.isArray(payload.tags)
    ? [...new Set(payload.tags.map((t) => String(t || '').trim().slice(0, 40)).filter(Boolean))].slice(0, 10)
    : [];
  const opportunityId =
    payload.opportunityId && mongoose.isValidObjectId(payload.opportunityId)
      ? payload.opportunityId
      : null;

  const doc = await CandidateShortlist.findOneAndUpdate(
    { organizationId, candidateId, listName },
    {
      $set: {
        savedBy: actor._id,
        tags,
        opportunityId,
        privateNotes: String(payload.privateNotes || '').trim().slice(0, 1500)
      }
    },
    { upsert: true, returnDocument: 'after' }
  );

  await Promise.all([
    RecruitmentActivity.create({
      organizationId,
      actorId: actor._id,
      candidateId,
      opportunityId,
      action: 'candidate.shortlisted',
      visibilityScope: 'ORG_ONLY',
      summary: `${actor.name} saved candidate to "${listName}"`
    }),
    auditService.recordAuditEvent({
      actorId: actor._id,
      targetUserId: candidateId,
      action: 'recruitment.candidate.shortlisted',
      ipAddress,
      status: 'SUCCESS',
      metadata: { organizationId: String(organizationId), listName }
    })
  ]);

  return doc.toObject();
};

const removeShortlist = async ({ organizationId, candidateId }) => {
  if (!mongoose.isValidObjectId(candidateId)) {
    throw createHttpError('Invalid candidate ID', 400);
  }
  await CandidateShortlist.deleteMany({ organizationId, candidateId });
  return { removed: true };
};

const sendInvitation = async ({ organizationId, actor, payload = {}, ipAddress = '' }) => {
  const { candidateId, opportunityId } = payload;
  if (!mongoose.isValidObjectId(candidateId) || !mongoose.isValidObjectId(opportunityId)) {
    throw createHttpError('Valid candidateId and opportunityId are required', 400);
  }

  await assertDiscoverableForOrg(organizationId, candidateId);

  const [opp, org] = await Promise.all([
    JobOpportunity.findOne({ _id: opportunityId, organizationId }).lean(),
    RecruiterOrganization.findById(organizationId).select('companyName verificationStatus').lean()
  ]);
  if (!opp) {
    throw createHttpError('Opportunity not found in your organization', 404);
  }
  if (opp.status !== 'PUBLISHED') {
    throw createHttpError('You can only invite candidates to published opportunities', 400);
  }

  const existingPending = await CandidateInvitation.findOne({
    organizationId,
    opportunityId,
    candidateId,
    status: 'PENDING'
  }).lean();
  if (existingPending) {
    throw createHttpError('An active invitation for this opportunity is already pending', 409);
  }

  const message = typeof payload.message === 'string' ? payload.message.trim().slice(0, 1500) : '';

  const invitation = await CandidateInvitation.create({
    organizationId,
    opportunityId,
    candidateId,
    sentBy: actor._id,
    message,
    status: 'PENDING'
  });

  // Sync or create pipeline entry in CONTACTED stage if still DISCOVERED/SHORTLISTED
  const pipe = await RecruitmentPipeline.findOne({ organizationId, opportunityId, candidateId });
  if (!pipe) {
    await RecruitmentPipeline.create({
      organizationId,
      opportunityId,
      candidateId,
      stage: 'CONTACTED',
      stageHistory: [
        {
          fromStage: '',
          toStage: 'CONTACTED',
          changedBy: actor._id,
          reason: 'Sent opportunity invitation',
          changedAt: new Date()
        }
      ]
    });
  } else if (['DISCOVERED', 'SHORTLISTED'].includes(pipe.stage)) {
    const fromStage = pipe.stage;
    pipe.stage = 'CONTACTED';
    pipe.stageHistory.push({
      fromStage,
      toStage: 'CONTACTED',
      changedBy: actor._id,
      reason: 'Sent opportunity invitation',
      changedAt: new Date()
    });
    await pipe.save();
  }

  await Promise.all([
    RecruitmentActivity.create({
      organizationId,
      actorId: actor._id,
      candidateId,
      opportunityId,
      action: 'invitation.sent',
      visibilityScope: 'ORG_ONLY',
      summary: `${actor.name} invited candidate to "${opp.title}"`
    }),
    auditService.recordAuditEvent({
      actorId: actor._id,
      targetUserId: candidateId,
      action: 'recruitment.invitation.sent',
      ipAddress,
      status: 'SUCCESS',
      metadata: {
        organizationId: String(organizationId),
        opportunityId: opp._id.toString(),
        invitationId: invitation._id.toString()
      }
    }),
    notificationService.createBulkNotifications({
      recipientIds: [candidateId],
      senderId: actor._id,
      type: 'RECRUITMENT_INVITATION_RECEIVED',
      title: `Invitation: ${opp.title} at ${org?.companyName || 'Recruiter'}`,
      message: `${org?.companyName || 'A verified recruiter'} invited you to apply for "${opp.title}".`,
      resourceType: 'invitation',
      resourceId: invitation._id,
      actionUrl: '/careers/invitations',
      dedupeKey: `inv-new:${invitation._id}`
    })
  ]);

  return CandidateInvitation.findById(invitation._id)
    .populate('opportunityId', 'title opportunityType workMode location')
    .populate('candidateId', 'name avatarUrl')
    .lean();
};

const listOrgInvitations = async (organizationId) => {
  return CandidateInvitation.find({ organizationId })
    .populate('opportunityId', 'title opportunityType status')
    .populate('candidateId', 'name avatarUrl careerProfile.headline')
    .populate('sentBy', 'name')
    .sort({ createdAt: -1 })
    .lean();
};

const listMyInvitations = async (candidateId) => {
  return CandidateInvitation.find({ candidateId })
    .populate('organizationId', 'companyName slug logoUrl industry headquarters website verificationStatus')
    .populate('opportunityId', 'title slug opportunityType location workMode status applicationDeadline description requiredSkills')
    .populate('sentBy', 'name')
    .sort({ createdAt: -1 })
    .lean();
};

const respondToInvitation = async ({
  invitationId,
  userId,
  action,
  responseNote = '',
  ipAddress = ''
}) => {
  if (!mongoose.isValidObjectId(invitationId)) {
    throw createHttpError('Invalid invitation ID', 400);
  }
  if (!['ACCEPTED', 'DECLINED'].includes(action)) {
    throw createHttpError('Action must be ACCEPTED or DECLINED', 400);
  }

  const invitation = await CandidateInvitation.findOne({
    _id: invitationId,
    candidateId: userId
  });
  if (!invitation) {
    throw createHttpError('Invitation not found', 404);
  }
  if (invitation.status !== 'PENDING') {
    throw createHttpError(`Invitation already ${invitation.status.toLowerCase()}`, 400);
  }

  invitation.status = action;
  invitation.respondedAt = new Date();
  invitation.responseNote = String(responseNote || '').trim().slice(0, 800);
  await invitation.save();

  const [opp, org] = await Promise.all([
    JobOpportunity.findById(invitation.opportunityId).select('title').lean(),
    RecruiterOrganization.findById(invitation.organizationId).select('companyName').lean()
  ]);

  await Promise.all([
    RecruitmentActivity.create({
      organizationId: invitation.organizationId,
      actorId: userId,
      candidateId: userId,
      opportunityId: invitation.opportunityId,
      action: `invitation.${action.toLowerCase()}`,
      visibilityScope: 'ORG_ONLY',
      summary: `Candidate ${action.toLowerCase()} invitation for "${opp?.title || 'Opportunity'}"`
    }),
    auditService.recordAuditEvent({
      actorId: userId,
      action: `recruitment.invitation.${action.toLowerCase()}`,
      ipAddress,
      status: 'SUCCESS',
      metadata: {
        organizationId: invitation.organizationId.toString(),
        invitationId: invitation._id.toString()
      }
    }),
    notificationService.createBulkNotifications({
      recipientIds: [invitation.sentBy],
      senderId: userId,
      type: 'RECRUITMENT_INVITATION_RESPONDED',
      title: `Invitation ${action === 'ACCEPTED' ? 'Accepted' : 'Declined'}: ${opp?.title || 'Opportunity'}`,
      message: `Candidate ${action.toLowerCase()} your invitation for "${opp?.title || 'Opportunity'}" (${org?.companyName || ''}).`,
      resourceType: 'invitation',
      resourceId: invitation._id,
      actionUrl: '/recruiter/pipeline',
      dedupeKey: `inv-resp:${invitation._id}:${action}`
    })
  ]);

  return CandidateInvitation.findById(invitation._id)
    .populate('organizationId', 'companyName slug')
    .populate('opportunityId', 'title opportunityType')
    .lean();
};

const buildPipelineScopeFilter = (recruitmentScope, organizationId) => {
  const effectiveOrgId = recruitmentScope?.organizationId || organizationId || null;
  if (!recruitmentScope || recruitmentScope.mode === 'RECRUITER_ORG_SCOPED') {
    return { organizationId: effectiveOrgId };
  }
  if (recruitmentScope.mode === 'INSTITUTION_SCOPED') {
    const authInstIds = recruitmentScope.authorizedInstitutionIds || [];
    return { ownerInstitutionId: { $in: authInstIds } };
  }
  if (effectiveOrgId) {
    return { organizationId: effectiveOrgId };
  }
  return {};
};

const listPipeline = async ({ recruitmentScope = null, organizationId = null, query = {} }) => {
  const filter = buildPipelineScopeFilter(recruitmentScope, organizationId);
  if (query.opportunityId && mongoose.isValidObjectId(query.opportunityId)) {
    filter.opportunityId = query.opportunityId;
  }
  if (query.stage && PIPELINE_STAGES.includes(query.stage)) {
    filter.stage = query.stage;
  }

  const entries = await RecruitmentPipeline.find(filter)
    .populate('opportunityId', 'title opportunityType status')
    .populate('candidateId', 'name avatarUrl status careerProfile.headline careerProfile.skills careerProfile.graduationYear')
    .populate('privateNotes.authorId', 'name')
    .populate('stageHistory.changedBy', 'name')
    .sort({ updatedAt: -1 })
    .lean();

  return entries.filter((e) => e.candidateId && e.candidateId.status === 'ACTIVE');
};

const addCandidateToPipeline = async ({
  recruitmentScope = null,
  organizationId = null,
  actor,
  payload = {},
  ipAddress = ''
}) => {
  const { candidateId, opportunityId, stage = 'DISCOVERED', reason = '' } = payload;
  if (!mongoose.isValidObjectId(candidateId) || !mongoose.isValidObjectId(opportunityId)) {
    throw createHttpError('Valid candidateId and opportunityId are required', 400);
  }
  if (!PIPELINE_STAGES.includes(stage)) {
    throw createHttpError('Invalid pipeline stage', 400);
  }

  const oppQuery = { _id: opportunityId, ...buildPipelineScopeFilter(recruitmentScope, organizationId) };
  const opp = await JobOpportunity.findOne(oppQuery).lean();
  if (!opp) {
    throw createHttpError('Opportunity not found in your authorized scope', 404);
  }

  const targetOrgId = opp.organizationId || null;
  const targetInstId = opp.ownerInstitutionId || null;

  const vis = await CandidateVisibility.findOne({ userId: candidateId }).lean();
  const isDiscoverable =
    vis?.discoverability === 'RECRUITER_DISCOVERABLE' ||
    (recruitmentScope?.mode === 'INSTITUTION_SCOPED' && vis?.discoverability === 'INSTITUTION_ONLY');
  const isRevoked =
    targetOrgId &&
    vis &&
    Array.isArray(vis.revokedOrganizationIds) &&
    vis.revokedOrganizationIds.some((id) => id.toString() === String(targetOrgId));
  if (isRevoked || !isDiscoverable) {
    const JobApplication = require('../models/JobApplication');
    const applied = await JobApplication.exists({ opportunityId: opp._id, candidateId });
    if (!applied || isRevoked) {
      throw createHttpError('Candidate cannot be added due to privacy or consent settings', 403);
    }
  }

  const matchKey = targetOrgId
    ? { organizationId: targetOrgId, opportunityId, candidateId }
    : { ownerInstitutionId: targetInstId, opportunityId, candidateId };
  let entry = await RecruitmentPipeline.findOne(matchKey);
  if (entry) {
    if (entry.stage !== stage) {
      const fromStage = entry.stage;
      entry.stage = stage;
      entry.stageHistory.push({
        fromStage,
        toStage: stage,
        changedBy: actor._id,
        reason: String(reason || '').trim().slice(0, 600),
        changedAt: new Date()
      });
      await entry.save();
    }
  } else {
    entry = await RecruitmentPipeline.create({
      organizationId: targetOrgId,
      ownerInstitutionId: targetInstId,
      opportunityId,
      candidateId,
      stage,
      stageHistory: [
        {
          fromStage: '',
          toStage: stage,
          changedBy: actor._id,
          reason: String(reason || 'Added to pipeline').trim().slice(0, 600),
          changedAt: new Date()
        }
      ]
    });
  }

  await Promise.all([
    RecruitmentActivity.create({
      organizationId: targetOrgId,
      actorId: actor._id,
      candidateId,
      opportunityId,
      action: 'pipeline.added',
      visibilityScope: targetOrgId ? 'ORG_ONLY' : 'PLATFORM_ADMIN',
      summary: `${actor.name} placed candidate in ${stage} for "${opp.title}"`
    }),
    auditService.recordAuditEvent({
      actorId: actor._id,
      targetUserId: candidateId,
      action: 'recruitment.pipeline.added',
      ipAddress,
      status: 'SUCCESS',
      metadata: {
        organizationId: targetOrgId ? String(targetOrgId) : null,
        ownerInstitutionId: targetInstId ? String(targetInstId) : null,
        opportunityId: opp._id.toString(),
        stage
      }
    })
  ]);

  return RecruitmentPipeline.findById(entry._id)
    .populate('opportunityId', 'title opportunityType')
    .populate('candidateId', 'name avatarUrl careerProfile.headline careerProfile.skills')
    .populate('privateNotes.authorId', 'name')
    .lean();
};

const updatePipelineStage = async ({
  recruitmentScope = null,
  organizationId = null,
  entryId,
  actor,
  payload = {},
  ipAddress = ''
}) => {
  if (!mongoose.isValidObjectId(entryId)) {
    throw createHttpError('Invalid pipeline entry ID', 400);
  }
  const scopeFilter = buildPipelineScopeFilter(recruitmentScope, organizationId);
  const entry = await RecruitmentPipeline.findOne({ _id: entryId, ...scopeFilter });
  if (!entry) {
    throw createHttpError('Pipeline entry not found in your authorized scope', 404);
  }

  if (payload.stage !== undefined) {
    if (!PIPELINE_STAGES.includes(payload.stage)) {
      throw createHttpError('Invalid pipeline stage', 400);
    }
    if (entry.stage !== payload.stage) {
      const fromStage = entry.stage;
      entry.stage = payload.stage;
      entry.stageHistory.push({
        fromStage,
        toStage: payload.stage,
        changedBy: actor._id,
        reason: String(payload.reason || '').trim().slice(0, 600),
        changedAt: new Date()
      });
    }
  }

  if (payload.decision && typeof payload.decision === 'object') {
    const outcome = payload.decision.outcome || '';
    if (!DECISION_OUTCOMES.includes(outcome)) {
      throw createHttpError('Invalid decision outcome', 400);
    }
    entry.decision = {
      outcome,
      summary: String(payload.decision.summary || '').trim().slice(0, 1200),
      decidedBy: actor._id,
      decidedAt: new Date()
    };
  }

  await entry.save();

  await Promise.all([
    RecruitmentActivity.create({
      organizationId: entry.organizationId || null,
      actorId: actor._id,
      candidateId: entry.candidateId,
      opportunityId: entry.opportunityId,
      action: 'pipeline.stage_updated',
      visibilityScope: entry.organizationId ? 'ORG_ONLY' : 'PLATFORM_ADMIN',
      summary: `${actor.name} moved candidate to stage ${entry.stage}`
    }),
    auditService.recordAuditEvent({
      actorId: actor._id,
      targetUserId: entry.candidateId,
      action: 'recruitment.pipeline.updated',
      ipAddress,
      status: 'SUCCESS',
      metadata: {
        organizationId: entry.organizationId ? String(entry.organizationId) : null,
        ownerInstitutionId: entry.ownerInstitutionId ? String(entry.ownerInstitutionId) : null,
        entryId: entry._id.toString(),
        stage: entry.stage
      }
    })
  ]);

  return RecruitmentPipeline.findById(entry._id)
    .populate('opportunityId', 'title opportunityType')
    .populate('candidateId', 'name avatarUrl careerProfile.headline careerProfile.skills')
    .populate('privateNotes.authorId', 'name')
    .populate('stageHistory.changedBy', 'name')
    .lean();
};

const addPrivateNote = async ({
  recruitmentScope = null,
  organizationId = null,
  entryId,
  actor,
  content,
  ipAddress = ''
}) => {
  if (!mongoose.isValidObjectId(entryId)) {
    throw createHttpError('Invalid pipeline entry ID', 400);
  }
  const clean = typeof content === 'string' ? content.trim() : '';
  if (!clean) {
    throw createHttpError('Note content is required', 400);
  }

  const scopeFilter = buildPipelineScopeFilter(recruitmentScope, organizationId);
  const entry = await RecruitmentPipeline.findOne({ _id: entryId, ...scopeFilter });
  if (!entry) {
    throw createHttpError('Pipeline entry not found in your authorized scope', 404);
  }

  entry.privateNotes.push({
    authorId: actor._id,
    content: clean.slice(0, 2000),
    createdAt: new Date()
  });
  await entry.save();

  await Promise.all([
    RecruitmentActivity.create({
      organizationId: entry.organizationId || null,
      actorId: actor._id,
      candidateId: entry.candidateId,
      opportunityId: entry.opportunityId,
      action: 'pipeline.note_added',
      visibilityScope: entry.organizationId ? 'ORG_ONLY' : 'PLATFORM_ADMIN',
      summary: `${actor.name} added an internal pipeline note`
    }),
    auditService.recordAuditEvent({
      actorId: actor._id,
      targetUserId: entry.candidateId,
      action: 'recruitment.pipeline.note_added',
      ipAddress,
      status: 'SUCCESS',
      metadata: {
        organizationId: entry.organizationId ? String(entry.organizationId) : null,
        entryId: entry._id.toString()
      }
    })
  ]);

  return RecruitmentPipeline.findById(entry._id)
    .populate('opportunityId', 'title opportunityType')
    .populate('candidateId', 'name avatarUrl careerProfile.headline careerProfile.skills')
    .populate('privateNotes.authorId', 'name')
    .populate('stageHistory.changedBy', 'name')
    .lean();
};

const listOrganizationActivity = async (organizationId, query = {}) => {
  const limit = Math.min(Math.max(parseInt(query.limit, 10) || 40, 1), 100);
  return RecruitmentActivity.find({
    organizationId,
    visibilityScope: 'ORG_ONLY'
  })
    .populate('actorId', 'name')
    .populate('opportunityId', 'title')
    .sort({ createdAt: -1 })
    .limit(limit)
    .lean();
};

module.exports = {
  listShortlists,
  saveCandidate,
  removeShortlist,
  sendInvitation,
  listOrgInvitations,
  listMyInvitations,
  respondToInvitation,
  listPipeline,
  addCandidateToPipeline,
  updatePipelineStage,
  addPrivateNote,
  listOrganizationActivity
};
