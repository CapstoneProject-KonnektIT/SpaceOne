const crypto = require('crypto');
const mongoose = require('mongoose');
const User = require('../../identity/models/User');
const {
  RecruiterOrganization,
  RecruiterMembership,
  RecruiterVerification,
  JobOpportunity,
  JobApplication,
  CandidateShortlist,
  CandidateInvitation,
  RecruitmentPipeline,
  RecruitmentActivity,
  CandidateVisibility
} = require('../models');
const { ORGANIZATION_SIZES } = require('../models/RecruiterOrganization');
const { RECRUITER_ROLES } = require('../../rbac/roles');
const { RECRUITER_ASSIGNABLE_PERMISSIONS } = require('../../rbac/permissions');
const auditService = require('../../rbac/auditService');
const notificationService = require('../../notifications/services/notificationService');
const { runInTransaction, sessionOpts, createHttpError, safeHttpUrl } = require('./txHelper');

const slugifyCompany = (name) => {
  const base = String(name || 'org')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
  const suffix = crypto.randomBytes(3).toString('hex');
  return `${base || 'org'}-${suffix}`;
};

const sanitizeAssignablePermissions = (perms) => {
  if (!Array.isArray(perms)) return [];
  const allowed = new Set(RECRUITER_ASSIGNABLE_PERMISSIONS);
  return [...new Set(perms.filter((p) => typeof p === 'string' && allowed.has(p)))];
};

const registerOrganization = async ({ actor, payload = {}, ipAddress = '' }) => {
  const companyName = typeof payload.companyName === 'string' ? payload.companyName.trim() : '';
  if (companyName.length < 2) {
    throw createHttpError('Company name must be at least 2 characters', 400);
  }

  const existingAdminOrgs = await RecruiterMembership.countDocuments({
    userId: actor._id,
    status: 'ACTIVE'
  });
  if (existingAdminOrgs >= 5) {
    throw createHttpError('Maximum active recruiter organization limit reached for this account', 400);
  }

  const slug = slugifyCompany(companyName);
  const orgSize = ORGANIZATION_SIZES.includes(payload.organizationSize)
    ? payload.organizationSize
    : '11-50';

  const result = await runInTransaction(async (session) => {
    const opts = sessionOpts(session);

    const [org] = await RecruiterOrganization.create(
      [
        {
          companyName: companyName.slice(0, 160),
          slug,
          logoUrl: safeHttpUrl(payload.logoUrl || ''),
          website: safeHttpUrl(payload.website || ''),
          industry: String(payload.industry || '').trim().slice(0, 120),
          description: String(payload.description || '').trim().slice(0, 3000),
          headquarters: String(payload.headquarters || '').trim().slice(0, 180),
          organizationSize: orgSize,
          contactEmail: String(payload.contactEmail || actor.email || '')
            .trim()
            .toLowerCase()
            .slice(0, 254),
          contactPhone: String(payload.contactPhone || '').trim().slice(0, 40),
          verificationStatus: 'PENDING',
          createdBy: actor._id
        }
      ],
      opts
    );

    const [membership] = await RecruiterMembership.create(
      [
        {
          organizationId: org._id,
          userId: actor._id,
          role: RECRUITER_ROLES.RECRUITER_ADMIN,
          status: 'ACTIVE',
          invitedBy: actor._id,
          joinedAt: new Date()
        }
      ],
      opts
    );

    const supportingLinks = Array.isArray(payload.supportingLinks)
      ? payload.supportingLinks.map((u) => safeHttpUrl(u)).filter(Boolean).slice(0, 5)
      : [];

    const [verification] = await RecruiterVerification.create(
      [
        {
          organizationId: org._id,
          submittedBy: actor._id,
          status: 'PENDING',
          businessEmailDomain: String(payload.businessEmailDomain || '').trim().toLowerCase().slice(0, 120),
          registrationNumber: String(payload.registrationNumber || '').trim().slice(0, 120),
          supportingLinks,
          notes: String(payload.verificationNotes || '').trim().slice(0, 1500)
        }
      ],
      opts
    );

    await RecruitmentActivity.create(
      [
        {
          organizationId: org._id,
          actorId: actor._id,
          action: 'organization.registered',
          visibilityScope: 'ORG_ONLY',
          summary: `${actor.name} registered recruiter organization "${org.companyName}"`
        }
      ],
      opts
    );

    return { organization: org, membership, verification };
  });

  await auditService.recordAuditEvent({
    actorId: actor._id,
    action: 'recruitment.organization.registered',
    ipAddress,
    status: 'SUCCESS',
    metadata: {
      organizationId: result.organization._id.toString(),
      companyName: result.organization.companyName
    }
  });

  return result;
};

const listMyOrganizations = async (userId) => {
  const memberships = await RecruiterMembership.find({
    userId,
    status: { $in: ['ACTIVE', 'INVITED'] }
  })
    .populate('organizationId')
    .sort({ createdAt: 1 })
    .lean();

  return memberships
    .filter((m) => m.organizationId)
    .map((m) => ({
      membershipId: m._id,
      role: m.role,
      status: m.status,
      assignedPermissions: m.assignedPermissions || [],
      joinedAt: m.joinedAt,
      organization: m.organizationId
    }));
};

const getOrganizationDetail = async (orgId) => {
  const organization = await RecruiterOrganization.findById(orgId).lean();
  if (!organization) {
    throw createHttpError('Recruiter organization not found', 404);
  }
  const latestVerification = await RecruiterVerification.findOne({ organizationId: orgId })
    .sort({ createdAt: -1 })
    .lean();
  return { organization, latestVerification };
};

const updateOrganization = async ({ orgId, actor, updates = {}, ipAddress = '' }) => {
  const org = await RecruiterOrganization.findById(orgId);
  if (!org) {
    throw createHttpError('Recruiter organization not found', 404);
  }

  const changedFields = [];
  if (typeof updates.companyName === 'string' && updates.companyName.trim().length >= 2) {
    org.companyName = updates.companyName.trim().slice(0, 160);
    changedFields.push('companyName');
  }
  if (updates.logoUrl !== undefined) {
    org.logoUrl = safeHttpUrl(updates.logoUrl || '');
    changedFields.push('logoUrl');
  }
  if (updates.website !== undefined) {
    org.website = safeHttpUrl(updates.website || '');
    changedFields.push('website');
  }
  if (typeof updates.industry === 'string') {
    org.industry = updates.industry.trim().slice(0, 120);
    changedFields.push('industry');
  }
  if (typeof updates.description === 'string') {
    org.description = updates.description.trim().slice(0, 3000);
    changedFields.push('description');
  }
  if (typeof updates.headquarters === 'string') {
    org.headquarters = updates.headquarters.trim().slice(0, 180);
    changedFields.push('headquarters');
  }
  if (ORGANIZATION_SIZES.includes(updates.organizationSize)) {
    org.organizationSize = updates.organizationSize;
    changedFields.push('organizationSize');
  }
  if (typeof updates.contactEmail === 'string') {
    org.contactEmail = updates.contactEmail.trim().toLowerCase().slice(0, 254);
    changedFields.push('contactEmail');
  }
  if (typeof updates.contactPhone === 'string') {
    org.contactPhone = updates.contactPhone.trim().slice(0, 40);
    changedFields.push('contactPhone');
  }

  if (updates.settings && typeof updates.settings === 'object') {
    if (!org.settings) org.settings = {};
    if (['REMOTE', 'HYBRID', 'ON_SITE'].includes(updates.settings.defaultWorkMode)) {
      org.settings.defaultWorkMode = updates.settings.defaultWorkMode;
      changedFields.push('settings.defaultWorkMode');
    }
    if (updates.settings.autoCloseExpiredOpportunities !== undefined) {
      org.settings.autoCloseExpiredOpportunities = Boolean(updates.settings.autoCloseExpiredOpportunities);
      changedFields.push('settings.autoCloseExpiredOpportunities');
    }
    if (updates.settings.requireNoteOnRejection !== undefined) {
      org.settings.requireNoteOnRejection = Boolean(updates.settings.requireNoteOnRejection);
      changedFields.push('settings.requireNoteOnRejection');
    }
  }

  await org.save();

  await Promise.all([
    RecruitmentActivity.create({
      organizationId: org._id,
      actorId: actor._id,
      action: 'organization.updated',
      visibilityScope: 'ORG_ONLY',
      summary: `${actor.name} updated organization profile (${changedFields.join(', ') || 'settings'})`
    }),
    auditService.recordAuditEvent({
      actorId: actor._id,
      action: 'recruitment.organization.updated',
      ipAddress,
      status: 'SUCCESS',
      metadata: { organizationId: org._id.toString(), changedFields }
    })
  ]);

  return org.toObject();
};

const listMembers = async (orgId) => {
  const members = await RecruiterMembership.find({
    organizationId: orgId,
    status: { $ne: 'REMOVED' }
  })
    .populate('userId', 'name email avatarUrl status')
    .populate('invitedBy', 'name email')
    .sort({ role: -1, createdAt: 1 })
    .lean();

  return members.map((m) => ({
    id: m._id,
    organizationId: m.organizationId,
    user: m.userId,
    role: m.role,
    status: m.status,
    assignedPermissions: m.assignedPermissions || [],
    invitedBy: m.invitedBy,
    joinedAt: m.joinedAt,
    createdAt: m.createdAt
  }));
};

const addOrInviteMember = async ({ orgId, actor, payload = {}, ipAddress = '' }) => {
  const email = typeof payload.email === 'string' ? payload.email.trim().toLowerCase() : '';
  if (!email) {
    throw createHttpError('Member email is required', 400);
  }

  const targetUser = await User.findOne({ email }).select('_id name email status').lean();
  if (!targetUser) {
    throw createHttpError('No SpaceOne account found for that email address', 404);
  }
  if (targetUser.status !== 'ACTIVE') {
    throw createHttpError('Target user account is not active', 400);
  }

  const role =
    payload.role === RECRUITER_ROLES.RECRUITER_ADMIN
      ? RECRUITER_ROLES.RECRUITER_ADMIN
      : RECRUITER_ROLES.RECRUITER;

  const assignedPermissions =
    role === RECRUITER_ROLES.RECRUITER
      ? sanitizeAssignablePermissions(payload.assignedPermissions)
      : [];

  let membership = await RecruiterMembership.findOne({
    organizationId: orgId,
    userId: targetUser._id
  });

  if (membership && membership.status === 'ACTIVE') {
    throw createHttpError('This user is already an active member of your recruiter organization', 409);
  }

  if (membership) {
    membership.role = role;
    membership.status = 'ACTIVE';
    membership.assignedPermissions = assignedPermissions;
    membership.invitedBy = actor._id;
    membership.joinedAt = new Date();
    await membership.save();
  } else {
    membership = await RecruiterMembership.create({
      organizationId: orgId,
      userId: targetUser._id,
      role,
      status: 'ACTIVE',
      assignedPermissions,
      invitedBy: actor._id,
      joinedAt: new Date()
    });
  }

  const org = await RecruiterOrganization.findById(orgId).select('companyName').lean();

  await Promise.all([
    RecruitmentActivity.create({
      organizationId: orgId,
      actorId: actor._id,
      targetUserId: targetUser._id,
      action: 'member.added',
      visibilityScope: 'ORG_ONLY',
      summary: `${actor.name} added ${targetUser.name} as ${role}`
    }),
    auditService.recordAuditEvent({
      actorId: actor._id,
      targetUserId: targetUser._id,
      action: 'recruitment.member.added',
      ipAddress,
      status: 'SUCCESS',
      metadata: { organizationId: String(orgId), role }
    }),
    notificationService.createBulkNotifications({
      recipientIds: [targetUser._id],
      senderId: actor._id,
      type: 'RECRUITMENT_ORG_VERIFICATION',
      title: `Added to ${org?.companyName || 'Recruiter Organization'}`,
      message: `You were added as ${role === 'RECRUITER_ADMIN' ? 'Recruiter Admin' : 'Recruiter'} to ${org?.companyName || 'a recruiter organization'}.`,
      resourceType: 'recruiter_org',
      resourceId: orgId,
      actionUrl: '/recruiter'
    })
  ]);

  return RecruiterMembership.findById(membership._id)
    .populate('userId', 'name email avatarUrl status')
    .lean();
};

const ensureAnotherAdminRemains = async (orgId, excludingMemberId) => {
  const otherAdmins = await RecruiterMembership.countDocuments({
    organizationId: orgId,
    _id: { $ne: excludingMemberId },
    role: RECRUITER_ROLES.RECRUITER_ADMIN,
    status: 'ACTIVE'
  });
  if (otherAdmins === 0) {
    throw createHttpError(
      'Organization must keep at least one active Recruiter Admin',
      400
    );
  }
};

const updateMember = async ({ orgId, memberId, actor, updates = {}, ipAddress = '' }) => {
  if (!mongoose.isValidObjectId(memberId)) {
    throw createHttpError('Invalid member ID', 400);
  }

  const member = await RecruiterMembership.findOne({
    _id: memberId,
    organizationId: orgId,
    status: { $ne: 'REMOVED' }
  });
  if (!member) {
    throw createHttpError('Recruiter member not found in this organization', 404);
  }

  const nextRole =
    updates.role && Object.values(RECRUITER_ROLES).includes(updates.role)
      ? updates.role
      : member.role;
  const nextStatus =
    updates.status && ['ACTIVE', 'SUSPENDED'].includes(updates.status)
      ? updates.status
      : member.status;

  if (
    member.role === RECRUITER_ROLES.RECRUITER_ADMIN &&
    (nextRole !== RECRUITER_ROLES.RECRUITER_ADMIN || nextStatus !== 'ACTIVE')
  ) {
    await ensureAnotherAdminRemains(orgId, member._id);
  }

  member.role = nextRole;
  member.status = nextStatus;
  if (updates.assignedPermissions !== undefined) {
    member.assignedPermissions =
      nextRole === RECRUITER_ROLES.RECRUITER
        ? sanitizeAssignablePermissions(updates.assignedPermissions)
        : [];
  }

  await member.save();

  await Promise.all([
    RecruitmentActivity.create({
      organizationId: orgId,
      actorId: actor._id,
      action: 'member.updated',
      visibilityScope: 'ORG_ONLY',
      summary: `${actor.name} updated recruiter member permissions/role`,
      metadata: { memberId: member._id.toString(), role: member.role, status: member.status }
    }),
    auditService.recordAuditEvent({
      actorId: actor._id,
      targetUserId: member.userId,
      action: 'recruitment.member.updated',
      ipAddress,
      status: 'SUCCESS',
      metadata: { organizationId: String(orgId), role: member.role, status: member.status }
    })
  ]);

  return RecruiterMembership.findById(member._id)
    .populate('userId', 'name email avatarUrl status')
    .lean();
};

const removeMember = async ({ orgId, memberId, actor, ipAddress = '' }) => {
  if (!mongoose.isValidObjectId(memberId)) {
    throw createHttpError('Invalid member ID', 400);
  }

  const member = await RecruiterMembership.findOne({
    _id: memberId,
    organizationId: orgId,
    status: { $ne: 'REMOVED' }
  });
  if (!member) {
    throw createHttpError('Recruiter member not found in this organization', 404);
  }

  if (member.role === RECRUITER_ROLES.RECRUITER_ADMIN) {
    await ensureAnotherAdminRemains(orgId, member._id);
  }

  member.status = 'REMOVED';
  await member.save();

  await Promise.all([
    RecruitmentActivity.create({
      organizationId: orgId,
      actorId: actor._id,
      action: 'member.removed',
      visibilityScope: 'ORG_ONLY',
      summary: `${actor.name} removed a team member from the organization`
    }),
    auditService.recordAuditEvent({
      actorId: actor._id,
      targetUserId: member.userId,
      action: 'recruitment.member.removed',
      ipAddress,
      status: 'SUCCESS',
      metadata: { organizationId: String(orgId) }
    })
  ]);

  return { removed: true };
};

const submitVerification = async ({ orgId, actor, payload = {}, ipAddress = '' }) => {
  const org = await RecruiterOrganization.findById(orgId);
  if (!org) {
    throw createHttpError('Recruiter organization not found', 404);
  }
  if (org.verificationStatus === 'SUSPENDED') {
    throw createHttpError('Suspended organizations cannot submit new verification requests', 403);
  }

  const supportingLinks = Array.isArray(payload.supportingLinks)
    ? payload.supportingLinks.map((u) => safeHttpUrl(u)).filter(Boolean).slice(0, 8)
    : [];

  const verification = await RecruiterVerification.create({
    organizationId: org._id,
    submittedBy: actor._id,
    status: 'PENDING',
    businessEmailDomain: String(payload.businessEmailDomain || '').trim().toLowerCase().slice(0, 120),
    registrationNumber: String(payload.registrationNumber || '').trim().slice(0, 120),
    supportingLinks,
    notes: String(payload.notes || '').trim().slice(0, 1500)
  });

  if (org.verificationStatus === 'REJECTED') {
    org.verificationStatus = 'PENDING';
    await org.save();
  }

  await Promise.all([
    RecruitmentActivity.create({
      organizationId: org._id,
      actorId: actor._id,
      action: 'organization.verification_submitted',
      visibilityScope: 'ORG_ONLY',
      summary: `${actor.name} submitted organization verification request`
    }),
    auditService.recordAuditEvent({
      actorId: actor._id,
      action: 'recruitment.organization.verification_submitted',
      ipAddress,
      status: 'SUCCESS',
      metadata: { organizationId: org._id.toString(), verificationId: verification._id.toString() }
    })
  ]);

  return verification.toObject();
};

const getVerificationStatus = async (orgId) => {
  const [organization, history] = await Promise.all([
    RecruiterOrganization.findById(orgId)
      .select('companyName verificationStatus verificationNotes verifiedAt')
      .lean(),
    RecruiterVerification.find({ organizationId: orgId })
      .populate('submittedBy', 'name email')
      .populate('reviewedBy', 'name email')
      .sort({ createdAt: -1 })
      .limit(10)
      .lean()
  ]);

  if (!organization) {
    throw createHttpError('Recruiter organization not found', 404);
  }

  return { organization, history };
};

const getRecruiterOverview = async (orgId) => {
  const org = await RecruiterOrganization.findById(orgId).lean();
  if (!org) {
    throw createHttpError('Recruiter organization not found', 404);
  }

  const [
    activeOpportunities,
    totalOpportunities,
    totalApplications,
    shortlistedCandidates,
    pendingInvitations,
    recentApplications,
    recentActivity,
    stageAgg,
    discoverableVisibilities
  ] = await Promise.all([
    JobOpportunity.countDocuments({ organizationId: orgId, status: 'PUBLISHED' }),
    JobOpportunity.countDocuments({ organizationId: orgId }),
    JobApplication.countDocuments({ organizationId: orgId, status: { $ne: 'WITHDRAWN' } }),
    CandidateShortlist.countDocuments({ organizationId: orgId }),
    CandidateInvitation.countDocuments({ organizationId: orgId, status: 'PENDING' }),
    JobApplication.find({ organizationId: orgId })
      .populate('opportunityId', 'title opportunityType')
      .populate('candidateId', 'name avatarUrl careerProfile.headline')
      .sort({ createdAt: -1 })
      .limit(6)
      .lean(),
    RecruitmentActivity.find({ organizationId: orgId, visibilityScope: 'ORG_ONLY' })
      .populate('actorId', 'name')
      .sort({ createdAt: -1 })
      .limit(10)
      .lean(),
    RecruitmentPipeline.aggregate([
      { $match: { organizationId: new mongoose.Types.ObjectId(orgId) } },
      { $group: { _id: '$stage', count: { $sum: 1 } } }
    ]),
    org.verificationStatus === 'VERIFIED'
      ? CandidateVisibility.find({
          discoverability: 'RECRUITER_DISCOVERABLE',
          revokedOrganizationIds: { $ne: org._id }
        })
          .sort({ consentUpdatedAt: -1 })
          .limit(5)
          .lean()
      : Promise.resolve([])
  ]);

  let candidateRecommendations = [];
  if (discoverableVisibilities.length > 0) {
    const userIds = discoverableVisibilities.map((v) => v.userId);
    const visMap = new Map(discoverableVisibilities.map((v) => [v.userId.toString(), v]));
    const users = await User.find({ _id: { $in: userIds }, status: 'ACTIVE' })
      .select('name avatarUrl careerProfile')
      .lean();

    candidateRecommendations = users.map((u) => {
      const v = visMap.get(u._id.toString()) || {};
      const sharing = v.sharing || {};
      const cp = u.careerProfile || {};
      return {
        id: u._id.toString(),
        name: sharing.basicProfile !== false ? u.name : 'Discoverable Candidate',
        avatarUrl: sharing.basicProfile !== false ? u.avatarUrl : '',
        headline: sharing.basicProfile !== false ? cp.headline || '' : '',
        skills: sharing.skills !== false ? (cp.skills || []).slice(0, 6) : [],
        graduationYear: sharing.education !== false ? cp.graduationYear || null : null
      };
    });
  }

  return {
    organization: org,
    stats: {
      activeOpportunities,
      totalOpportunities,
      totalApplications,
      shortlistedCandidates,
      pendingInvitations
    },
    pipelineStages: stageAgg.reduce((acc, row) => {
      acc[row._id] = row.count;
      return acc;
    }, {}),
    recentApplications: recentApplications.map((a) => ({
      id: a._id,
      status: a.status,
      createdAt: a.createdAt,
      opportunity: a.opportunityId
        ? {
            id: a.opportunityId._id,
            title: a.opportunityId.title,
            opportunityType: a.opportunityId.opportunityType
          }
        : null,
      candidate: a.candidateId
        ? {
            id: a.candidateId._id,
            name: a.candidateId.name,
            avatarUrl: a.candidateId.avatarUrl || '',
            headline: a.candidateId.careerProfile?.headline || ''
          }
        : null
    })),
    recentActivity,
    candidateRecommendations
  };
};

module.exports = {
  registerOrganization,
  listMyOrganizations,
  getOrganizationDetail,
  updateOrganization,
  listMembers,
  addOrInviteMember,
  updateMember,
  removeMember,
  submitVerification,
  getVerificationStatus,
  getRecruiterOverview
};
