const crypto = require('crypto');
const mongoose = require('mongoose');
const User = require('../../identity/models/User');
const {
  RecruiterOrganization,
  RecruiterMembership,
  RecruiterVerification,
  EmployerInvitation,
  JobOpportunity,
  JobApplication,
  CandidateShortlist,
  CandidateInvitation,
  RecruitmentPipeline,
  RecruitmentActivity,
  CandidateVisibility
} = require('../models');
const { ORGANIZATION_SIZES } = require('../models/RecruiterOrganization');
const { RECRUITER_ROLES, isSuperAdminRole, isPlatformAdminRole } = require('../../rbac/roles');
const { PERMISSIONS, RECRUITER_ASSIGNABLE_PERMISSIONS } = require('../../rbac/permissions');
const rbacService = require('../../rbac/rbacService');
const auditService = require('../../rbac/auditService');
const { invalidateUserAuthorization } = require('../../rbac/sessionSecurity');
const emailService = require('../../identity/services/emailService');
const notificationService = require('../../notifications/services/notificationService');
const { runInTransaction, sessionOpts, createHttpError, safeHttpUrl } = require('./txHelper');

const ADMIN_RECRUITER_ROLES = [
  RECRUITER_ROLES.RECRUITER_ADMIN,
  RECRUITER_ROLES.EMPLOYER_ADMIN
];
const STANDARD_RECRUITER_ROLES = [
  RECRUITER_ROLES.RECRUITER,
  RECRUITER_ROLES.EMPLOYER_RECRUITER
];
const isOrgAdminRole = (role) => ADMIN_RECRUITER_ROLES.includes(role);
const isStandardRecruiterRole = (role) => STANDARD_RECRUITER_ROLES.includes(role);
const SIMPLE_EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const normalizeTeamRole = (requestedRole) => {
  if (!requestedRole || typeof requestedRole !== 'string') {
    return RECRUITER_ROLES.EMPLOYER_RECRUITER;
  }
  const clean = requestedRole.trim().toUpperCase();
  if (Object.values(RECRUITER_ROLES).includes(clean)) {
    return clean;
  }
  throw createHttpError(`Invalid employer team role: ${requestedRole}`, 400);
};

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

const listMyOrganizations = async (userId, actor = null) => {
  const memberships = await RecruiterMembership.find({
    userId,
    status: { $in: ['ACTIVE', 'INVITED'] }
  })
    .populate('organizationId')
    .sort({ createdAt: 1 })
    .lean();

  const personal = memberships
    .filter((m) => m.organizationId)
    .map((m) => ({
      membershipId: m._id,
      role: m.role,
      status: m.status,
      assignedPermissions: m.assignedPermissions || [],
      joinedAt: m.joinedAt,
      organization: m.organizationId
    }));

  const canListAllPlatformOrgs =
    actor &&
    (isSuperAdminRole(actor.platformRole) ||
      (isPlatformAdminRole(actor.platformRole) &&
        (() => {
          const perms = new Set(rbacService.getPlatformPermissions(actor));
          return perms.has(PERMISSIONS.RECRUITMENT_ACCESS) || perms.has(PERMISSIONS.RECRUITMENT_MANAGE_ALL);
        })()));

  if (!canListAllPlatformOrgs) {
    return personal;
  }

  const seenOrgIds = new Set(personal.map((p) => String(p.organization._id)));
  const allOrgs = await RecruiterOrganization.find({ organizationStatus: { $ne: 'INACTIVE' } })
    .sort({ verificationStatus: 1, companyName: 1 })
    .lean();

  const platformRoleLabel = isSuperAdminRole(actor.platformRole)
    ? 'PLATFORM_SUPER_ADMIN'
    : 'PLATFORM_ADMIN';

  const platformEntries = allOrgs
    .filter((org) => !seenOrgIds.has(String(org._id)))
    .map((org) => ({
      membershipId: null,
      role: platformRoleLabel,
      status: 'ACTIVE',
      assignedPermissions: [],
      joinedAt: null,
      organization: org
    }));

  return [...personal, ...platformEntries];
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

  const role = normalizeTeamRole(payload.role || RECRUITER_ROLES.RECRUITER);

  const assignedPermissions = isStandardRecruiterRole(role)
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
  await invalidateUserAuthorization(targetUser._id, `Added to ${org?.companyName || 'employer organization'}`);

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
    role: { $in: ADMIN_RECRUITER_ROLES },
    status: 'ACTIVE'
  });
  if (otherAdmins === 0) {
    throw createHttpError(
      'Organization must keep at least one active Employer / Recruiter Admin',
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
    isOrgAdminRole(member.role) &&
    (!isOrgAdminRole(nextRole) || nextStatus !== 'ACTIVE')
  ) {
    await ensureAnotherAdminRemains(orgId, member._id);
  }

  member.role = nextRole;
  member.status = nextStatus;
  if (nextRole === RECRUITER_ROLES.EMPLOYER_VIEWER || isOrgAdminRole(nextRole)) {
    member.assignedPermissions = [];
  } else if (updates.assignedPermissions !== undefined) {
    member.assignedPermissions = isStandardRecruiterRole(nextRole)
      ? sanitizeAssignablePermissions(updates.assignedPermissions)
      : [];
  }

  await member.save();
  await invalidateUserAuthorization(member.userId, `Employer membership updated to ${member.role}/${member.status}`);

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

  if (isOrgAdminRole(member.role)) {
    await ensureAnotherAdminRemains(orgId, member._id);
  }

  member.status = 'REMOVED';
  await member.save();
  await invalidateUserAuthorization(member.userId, 'Removed from employer organization');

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

const getRecruiterOverview = async (orgIdOrScope, actor = null) => {
  const isScopeObj = orgIdOrScope && typeof orgIdOrScope === 'object' && orgIdOrScope.mode;
  const scope = isScopeObj ? orgIdOrScope : { mode: 'RECRUITER_ORG_SCOPED', organizationId: orgIdOrScope };

  if (scope.mode !== 'RECRUITER_ORG_SCOPED' || !scope.organizationId) {
    const opportunityService = require('./opportunityService');
    const oppFilter = opportunityService.buildScopeFilter(scope, actor);
    const scopedOppIds = await JobOpportunity.find(oppFilter).distinct('_id');
    const [activeOpportunities, totalOpportunities, totalApplications, recentApplications] =
      await Promise.all([
        JobOpportunity.countDocuments({ ...oppFilter, status: 'PUBLISHED' }),
        JobOpportunity.countDocuments(oppFilter),
        scopedOppIds.length > 0
          ? JobApplication.countDocuments({
              opportunityId: { $in: scopedOppIds },
              status: { $ne: 'WITHDRAWN' }
            })
          : 0,
        scopedOppIds.length > 0
          ? JobApplication.find({ opportunityId: { $in: scopedOppIds } })
              .populate('opportunityId', 'title opportunityType')
              .populate('candidateId', 'name avatarUrl careerProfile.headline')
              .sort({ createdAt: -1 })
              .limit(6)
              .lean()
          : []
      ]);

    return {
      organization: {
        companyName:
          scope.mode === 'INSTITUTION_SCOPED'
            ? 'Institutional Placement Portal'
            : 'SpaceOne Global Recruitment',
        verificationStatus: 'VERIFIED'
      },
      scope,
      stats: {
        activeOpportunities,
        totalOpportunities,
        totalApplications,
        shortlistedCandidates: 0,
        pendingInvitations: 0
      },
      pipelineStages: {},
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
      recentActivity: [],
      candidateRecommendations: []
    };
  }

  const orgId = scope.organizationId;
  const org = await RecruiterOrganization.findById(orgId).lean();
  if (!org) {
    throw createHttpError('Recruiter organization not found', 404);
  }

  const [
    activeOpportunities,
    draftOpportunities,
    closedOpportunities,
    totalOpportunities,
    totalApplications,
    awaitingReviewApplications,
    interviewsScheduled,
    selectedCandidates,
    shortlistedCandidates,
    pendingInvitations,
    recentApplications,
    recentActivity,
    stageAgg,
    discoverableVisibilities
  ] = await Promise.all([
    JobOpportunity.countDocuments({ organizationId: orgId, status: 'PUBLISHED' }),
    JobOpportunity.countDocuments({ organizationId: orgId, status: 'DRAFT' }),
    JobOpportunity.countDocuments({ organizationId: orgId, status: { $in: ['CLOSED', 'EXPIRED'] } }),
    JobOpportunity.countDocuments({ organizationId: orgId }),
    JobApplication.countDocuments({ organizationId: orgId, status: { $ne: 'WITHDRAWN' } }),
    JobApplication.countDocuments({
      organizationId: orgId,
      status: { $in: ['SUBMITTED', 'APPLIED', 'UNDER_REVIEW'] }
    }),
    JobApplication.countDocuments({
      organizationId: orgId,
      status: { $in: ['INTERVIEW', 'INTERVIEW_SCHEDULED'] }
    }),
    JobApplication.countDocuments({ organizationId: orgId, status: 'SELECTED' }),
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
      draftOpportunities,
      closedOpportunities,
      totalOpportunities,
      totalApplications,
      awaitingReviewApplications,
      interviewsScheduled,
      selectedCandidates,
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

const inviteTeamMember = async ({ orgId, actor, payload = {}, ipAddress = '' }) => {
  const email = typeof payload.email === 'string' ? payload.email.trim().toLowerCase() : '';
  if (!email || !SIMPLE_EMAIL_REGEX.test(email)) {
    throw createHttpError('A valid email address is required for team invitation', 400);
  }

  const org = await RecruiterOrganization.findById(orgId).lean();
  if (!org) {
    throw createHttpError('Employer organization not found', 404);
  }
  if (org.organizationStatus === 'SUSPENDED' || org.verificationStatus === 'SUSPENDED') {
    throw createHttpError('Suspended organizations cannot invite team members', 403);
  }
  if (org.organizationStatus === 'INACTIVE') {
    throw createHttpError('Inactive organizations cannot invite team members', 403);
  }

  const role = normalizeTeamRole(payload.role || RECRUITER_ROLES.EMPLOYER_RECRUITER);
  const assignedPermissions = isStandardRecruiterRole(role)
    ? sanitizeAssignablePermissions(payload.assignedPermissions)
    : [];

  await EmployerInvitation.updateMany(
    { organizationId: org._id, email, status: 'PENDING' },
    { $set: { status: 'REVOKED', revokedAt: new Date(), revokedBy: actor._id } }
  );

  const rawToken = crypto.randomBytes(24).toString('hex');
  const tokenHash = EmployerInvitation.hashToken(rawToken);
  const expiryHours = 72;

  const invitation = await EmployerInvitation.create({
    organizationId: org._id,
    email,
    role,
    assignedPermissions,
    tokenHash,
    status: 'PENDING',
    invitedBy: actor._id,
    expiresAt: new Date(Date.now() + expiryHours * 60 * 60 * 1000)
  });

  if (emailService.isSmtpConfigured() || emailService.hasCustomTransporter()) {
    try {
      const roleLabel = role.replace(/_/g, ' ');
      await emailService.sendEmployerTeamInviteEmail({
        to: email,
        companyName: org.companyName,
        roleLabel,
        inviteToken: rawToken,
        expiryHours
      });
    } catch {
      // Do not fail invitation creation if SMTP delivery is unavailable
    }
  }

  await Promise.all([
    RecruitmentActivity.create({
      organizationId: org._id,
      actorId: actor._id,
      action: 'team.invitation_sent',
      visibilityScope: 'ORG_ONLY',
      summary: `${actor.name} invited ${email} as ${role}`
    }),
    auditService.recordAuditEvent({
      actorId: actor._id,
      action: 'employer.team.invited',
      ipAddress,
      status: 'SUCCESS',
      metadata: {
        organizationId: org._id.toString(),
        email,
        role
      }
    })
  ]);

  const jsonInvite = typeof invitation.toJSON === 'function' ? invitation.toJSON() : { ...invitation };
  return {
    invitation: jsonInvite,
    ...(process.env.NODE_ENV !== 'production' ? { devInviteToken: rawToken } : {})
  };
};

const listTeamInvitations = async (orgId) => {
  const invitations = await EmployerInvitation.find({ organizationId: orgId })
    .populate('invitedBy', 'name email')
    .sort({ createdAt: -1 })
    .lean();
  return invitations.map((inv) => {
    const clean = { ...inv };
    delete clean.tokenHash;
    return clean;
  });
};

const revokeTeamInvitation = async ({ orgId, invitationId, actor, ipAddress = '' }) => {
  if (!mongoose.isValidObjectId(invitationId)) {
    throw createHttpError('Invalid invitation ID', 400);
  }
  const invitation = await EmployerInvitation.findOne({
    _id: invitationId,
    organizationId: orgId
  });
  if (!invitation) {
    throw createHttpError('Invitation not found in this organization', 404);
  }
  if (invitation.status !== 'PENDING') {
    throw createHttpError(`Cannot revoke an invitation that is already ${invitation.status}`, 400);
  }

  invitation.status = 'REVOKED';
  invitation.revokedAt = new Date();
  invitation.revokedBy = actor._id;
  await invitation.save();

  await auditService.recordAuditEvent({
    actorId: actor._id,
    action: 'employer.team.invitation_revoked',
    ipAddress,
    status: 'SUCCESS',
    metadata: {
      organizationId: String(orgId),
      invitationId: invitation._id.toString(),
      email: invitation.email
    }
  });

  return typeof invitation.toJSON === 'function' ? invitation.toJSON() : invitation;
};

const acceptTeamInvitation = async ({ rawToken, actor, ipAddress = '' }) => {
  const cleanToken = String(rawToken || '').trim();
  if (!cleanToken) {
    throw createHttpError('Invitation token is required', 400);
  }
  if (!actor?._id || !actor?.email) {
    throw createHttpError('Authentication required to accept employer team invitation', 401);
  }

  const tokenHash = EmployerInvitation.hashToken(cleanToken);
  const invitation = await EmployerInvitation.findOne({ tokenHash });
  if (!invitation) {
    throw createHttpError('Invalid or unknown employer invitation token', 404);
  }
  if (invitation.status !== 'PENDING') {
    throw createHttpError(`Invitation is no longer valid (status: ${invitation.status})`, 400);
  }
  if (invitation.expiresAt && new Date(invitation.expiresAt) <= new Date()) {
    invitation.status = 'EXPIRED';
    await invitation.save();
    throw createHttpError('Employer team invitation has expired', 400);
  }

  if (String(actor.email).trim().toLowerCase() !== String(invitation.email).trim().toLowerCase()) {
    throw createHttpError(
      'Forbidden: this invitation was issued for a different email address',
      403
    );
  }

  const org = await RecruiterOrganization.findById(invitation.organizationId).lean();
  if (!org) {
    throw createHttpError('Employer organization no longer exists', 404);
  }
  if (org.organizationStatus === 'SUSPENDED' || org.verificationStatus === 'SUSPENDED') {
    throw createHttpError('Cannot join a suspended employer organization', 403);
  }
  if (org.organizationStatus === 'INACTIVE') {
    throw createHttpError('Cannot join an inactive employer organization', 403);
  }

  const membership = await RecruiterMembership.findOneAndUpdate(
    { organizationId: org._id, userId: actor._id },
    {
      $set: {
        role: invitation.role,
        assignedPermissions:
          invitation.role === RECRUITER_ROLES.EMPLOYER_VIEWER || isOrgAdminRole(invitation.role)
            ? []
            : sanitizeAssignablePermissions(invitation.assignedPermissions),
        status: 'ACTIVE',
        invitedBy: invitation.invitedBy,
        joinedAt: new Date()
      }
    },
    { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true }
  );

  invitation.status = 'ACCEPTED';
  invitation.acceptedAt = new Date();
  invitation.acceptedBy = actor._id;
  await invitation.save();

  await invalidateUserAuthorization(
    actor._id,
    `Accepted ${invitation.role} invitation for ${org.companyName}`
  );

  await Promise.all([
    RecruitmentActivity.create({
      organizationId: org._id,
      actorId: actor._id,
      action: 'team.invitation_accepted',
      visibilityScope: 'ORG_ONLY',
      summary: `${actor.name} joined ${org.companyName} as ${invitation.role}`
    }),
    auditService.recordAuditEvent({
      actorId: actor._id,
      action: 'employer.team.invitation_accepted',
      ipAddress,
      status: 'SUCCESS',
      metadata: {
        organizationId: org._id.toString(),
        invitationId: invitation._id.toString(),
        role: invitation.role
      }
    })
  ]);

  return {
    organization: org,
    membership: typeof membership.toObject === 'function' ? membership.toObject() : membership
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
  inviteTeamMember,
  listTeamInvitations,
  revokeTeamInvitation,
  acceptTeamInvitation,
  submitVerification,
  getVerificationStatus,
  getRecruiterOverview
};
