/**
 * Admin Institution, Membership & Document Verification Service
 *
 * Reuses Institution, InstitutionMembership, Tenant, TenantDocument,
 * DocumentVerificationHistory, and CustomField models with strict
 * tenant isolation and audit logging.
 */

const mongoose = require('mongoose');
const crypto = require('crypto');
const Institution = require('../../identity/models/Institution');
const OrganizationApplication = require('../../identity/models/OrganizationApplication');
const InstitutionMembership = require('../../identity/models/InstitutionMembership');
const User = require('../../identity/models/User');
const VerificationToken = require('../../identity/models/VerificationToken');
const emailService = require('../../identity/services/emailService');
const Tenant = require('../../../models/tenantModel');
const UserTenant = require('../../../models/userTenantModel');
const TenantDocument = require('../../../models/tenantDocumentModel');
const DocumentVerificationHistory = require('../../../models/documentVerificationHistoryModel');
const CustomField = require('../../../models/customFieldModel');
const { Course, Exam, Enrollment } = require('../../learning/models');
const { Problem: CodingProblem, Submission: CodingSubmission } = require('../../coding/models');
const AuditLog = require('../models/AuditLog');
const auditService = require('../auditService');
const { invalidateUserAuthorization } = require('../sessionSecurity');
const membershipService = require('../../identity/services/membershipService');
const {
  INSTITUTION_ROLES,
  MEMBERSHIP_MODEL_ROLE_VALUES,
  normalizeInstitutionRole,
  isPlatformAdminRole,
  isSuperAdminRole
} = require('../roles');

const createHttpError = (message, statusCode) => {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
};

const ALLOWED_INST_SORTS = Object.freeze({
  createdAt: 'createdAt',
  name: 'name',
  status: 'status',
  verificationStatus: 'verificationStatus'
});

const listInstitutions = async (query = {}) => {
  const { q, status, verificationStatus, institutionType, sortBy = 'createdAt', sortOrder = 'desc' } = query;
  const filter = {};

  if (q && typeof q === 'string' && q.trim()) {
    const escaped = q.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(escaped, 'i');
    filter.$or = [{ name: regex }, { slug: regex }];
  }
  if (status && ['ACTIVE', 'INACTIVE', 'SUSPENDED'].includes(status)) {
    filter.status = status;
  }
  if (verificationStatus && ['PENDING', 'VERIFIED', 'REJECTED'].includes(verificationStatus)) {
    filter.verificationStatus = verificationStatus;
  }
  if (
    institutionType &&
    ['UNIVERSITY', 'COLLEGE', 'HIGH_SCHOOL', 'ORGANIZATION', 'OTHER'].includes(institutionType)
  ) {
    filter.institutionType = institutionType;
  }

  const page = Math.max(parseInt(query.page, 10) || 1, 1);
  const limit = Math.min(Math.max(parseInt(query.limit, 10) || 20, 1), 100);
  const skip = (page - 1) * limit;
  const sortField = ALLOWED_INST_SORTS[sortBy] || 'createdAt';
  const sortDir = String(sortOrder).toLowerCase() === 'asc' ? 1 : -1;

  const [institutions, total] = await Promise.all([
    Institution.find(filter).sort({ [sortField]: sortDir }).skip(skip).limit(limit).lean(),
    Institution.countDocuments(filter)
  ]);

  const instIds = institutions.map((i) => i._id);
  const memberStats =
    instIds.length > 0
      ? await InstitutionMembership.aggregate([
          { $match: { institutionId: { $in: instIds } } },
          {
            $group: {
              _id: { institutionId: '$institutionId', role: '$role', status: '$status' },
              count: { $sum: 1 }
            }
          }
        ])
      : [];

  const statsMap = new Map();
  for (const row of memberStats) {
    const id = String(row._id.institutionId);
    if (!statsMap.has(id)) {
      statsMap.set(id, {
        totalMembers: 0,
        activeMembers: 0,
        invitedMembers: 0,
        students: 0,
        teachers: 0,
        moderators: 0,
        institutionAdmins: 0
      });
    }
    const bucket = statsMap.get(id);
    bucket.totalMembers += row.count;
    if (row._id.status === 'INVITED') {
      bucket.invitedMembers += row.count;
    }
    if (row._id.status === 'ACTIVE') {
      bucket.activeMembers += row.count;
      const canonical = normalizeInstitutionRole(row._id.role);
      if (canonical === INSTITUTION_ROLES.STUDENT) bucket.students += row.count;
      if (canonical === INSTITUTION_ROLES.INSTITUTION_TEACHER) bucket.teachers += row.count;
      if (canonical === INSTITUTION_ROLES.INSTITUTION_MODERATOR) bucket.moderators += row.count;
      if (canonical === INSTITUTION_ROLES.INSTITUTION_ADMIN) bucket.institutionAdmins += row.count;
    }
  }

  return {
    institutions: institutions.map((inst) => ({
      ...inst,
      verificationStatus: inst.verificationStatus || 'PENDING',
      memberCounts: statsMap.get(String(inst._id)) || {
        totalMembers: 0,
        activeMembers: 0,
        invitedMembers: 0,
        students: 0,
        teachers: 0,
        moderators: 0,
        institutionAdmins: 0
      }
    })),
    meta: {
      page,
      limit,
      total,
      pages: Math.ceil(total / limit) || 1
    }
  };
};

const createInstitution = async ({ payload = {}, actor, ipAddress = '' }) => {
  const {
    name,
    slug,
    institutionType,
    description = '',
    website = '',
    officialEmail = '',
    officialDomain = '',
    contactPersonName = '',
    contactEmail = '',
    contactPhone = '',
    address = '',
    country = '',
    verificationStatus = 'VERIFIED',
    initialAdmin = null
  } = payload;
  if (!name || typeof name !== 'string' || name.trim().length < 2) {
    throw createHttpError('Institution name (min 2 characters) is required', 400);
  }
  const hasInitialAdmin = Boolean(initialAdmin && initialAdmin.email && String(initialAdmin.email).includes('@'));
  const created = await membershipService.createInstitution({
    name,
    slug,
    institutionType,
    description,
    website,
    officialEmail,
    officialDomain,
    contactPersonName: contactPersonName || initialAdmin?.name || '',
    contactEmail: contactEmail || initialAdmin?.email || '',
    contactPhone,
    address,
    country,
    verificationStatus,
    approvedBy: actor._id,
    assignCreatorAsAdmin: !hasInitialAdmin,
    createdByUserId: actor._id
  });

  let provisionedAdmin = null;
  if (hasInitialAdmin) {
    provisionedAdmin = await provisionOrganizationAdmin({
      institution: created,
      adminName: initialAdmin.name || contactPersonName || `${created.name} Admin`,
      adminEmail: initialAdmin.email,
      password: initialAdmin.password || '',
      actor,
      ipAddress
    });
  }

  await auditService.recordAuditEvent({
    actorId: actor._id,
    actorRole: actor.platformRole,
    institutionId: created._id,
    targetEntityType: 'ORGANIZATION',
    targetEntityId: created._id.toString(),
    action: 'institution.created',
    ipAddress,
    status: 'SUCCESS',
    metadata: {
      name: created.name,
      slug: created.slug,
      institutionType: created.institutionType,
      provisionedAdminEmail: provisionedAdmin?.user?.email || null
    }
  });

  if (provisionedAdmin) {
    const obj = created.toJSON ? created.toJSON() : { ...created };
    obj.provisionedAdmin = provisionedAdmin;
    return obj;
  }
  return created;
};

const provisionOrganizationAdmin = async ({
  institution,
  adminName,
  adminEmail,
  password = '',
  actor,
  ipAddress = ''
}) => {
  const normalizedEmail = String(adminEmail || '').trim().toLowerCase();
  if (!normalizedEmail || !normalizedEmail.includes('@')) {
    throw createHttpError('Valid administrator email is required', 400);
  }

  let user = await User.findOne({ email: normalizedEmail });
  let isNewUser = false;
  let setupInviteSent = false;

  if (!user) {
    isNewUser = true;
    const useInvite = !password || String(password).length < 8;
    const initialSecret = useInvite ? `${crypto.randomBytes(24).toString('hex')}!A1a` : password;
    const passwordHash = await User.hashPassword(initialSecret);

    user = await User.create({
      name: String(adminName || `${institution.name} Administrator`).trim().slice(0, 100),
      email: normalizedEmail,
      passwordHash,
      platformRole: 'USER',
      status: 'ACTIVE',
      isEmailVerified: !useInvite,
      emailVerifiedAt: useInvite ? null : new Date()
    });

    if (useInvite) {
      const rawSetupToken = crypto.randomBytes(32).toString('hex');
      await VerificationToken.create({
        userId: user._id,
        purpose: 'ACCOUNT_SETUP',
        tokenHash: VerificationToken.hashToken(rawSetupToken),
        expiresAt: new Date(Date.now() + 72 * 60 * 60 * 1000)
      });
      if (emailService.isSmtpConfigured() || emailService.hasCustomTransporter()) {
        try {
          await emailService.sendAccountSetupEmail({
            to: normalizedEmail,
            userName: user.name,
            setupToken: rawSetupToken,
            organizationName: institution.name,
            roleLabel: 'Institution Admin'
          });
          setupInviteSent = true;
        } catch {
          setupInviteSent = false;
        }
      }
    }
  }

  const membership = await InstitutionMembership.findOneAndUpdate(
    { userId: user._id, institutionId: institution._id },
    {
      $set: {
        role: INSTITUTION_ROLES.INSTITUTION_ADMIN,
        status: 'ACTIVE',
        invitedBy: actor._id,
        joinedAt: new Date()
      }
    },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );

  await invalidateUserAuthorization(user._id, `Provisioned as INSTITUTION_ADMIN for ${institution.name}`);

  await auditService.recordAuditEvent({
    actorId: actor._id,
    actorRole: actor.platformRole,
    targetUserId: user._id,
    targetEntityType: 'ORGANIZATION',
    targetEntityId: institution._id.toString(),
    institutionId: institution._id,
    action: 'organization.admin_provisioned',
    ipAddress,
    status: 'SUCCESS',
    metadata: {
      adminEmail: normalizedEmail,
      isNewUser,
      setupInviteSent
    }
  });

  return {
    user: user.toJSON(),
    membership,
    isNewUser,
    setupInviteSent
  };
};

const getInstitutionDetail = async (institutionId) => {
  const institution = await Institution.findById(institutionId)
    .populate('createdBy', 'name email')
    .populate('approvedBy', 'name email')
    .lean();
  if (!institution) {
    throw createHttpError('Institution not found', 404);
  }

  // Resolve matching Tenant record (if any) by matching slug for document & custom-field views
  const linkedTenant = await Tenant.findOne({ slug: institution.slug }).lean();
  const tenantId = linkedTenant?._id || null;

  const [
    memberAgg,
    invitations,
    coursesCount,
    examsCount,
    codingProblemsCount,
    codingSubmissionsCount,
    documents,
    customFields,
    recentAuditLogs
  ] = await Promise.all([
    InstitutionMembership.aggregate([
      { $match: { institutionId: institution._id } },
      { $group: { _id: { role: '$role', status: '$status' }, count: { $sum: 1 } } }
    ]),
    InstitutionMembership.find({ institutionId: institution._id, status: 'INVITED' })
      .populate('userId', 'name email status')
      .populate('invitedBy', 'name email')
      .sort({ createdAt: -1 })
      .limit(50)
      .lean(),
    Course.countDocuments({ institutionId: institution._id }),
    Exam.countDocuments({ institutionId: institution._id }),
    CodingProblem.countDocuments({ institutionId: institution._id }),
    CodingSubmission.countDocuments({ institutionId: institution._id }),
    tenantId
      ? TenantDocument.find({ tenantId })
          .populate('documentTypeId', 'name key')
          .populate('uploadedBy', 'name email')
          .populate('verifiedBy', 'name email')
          .sort({ createdAt: -1 })
          .limit(50)
          .lean()
      : [],
    tenantId
      ? CustomField.find({ $or: [{ ownerScope: 'platform' }, { tenantId }] })
          .sort({ createdAt: -1 })
          .limit(50)
          .lean()
      : CustomField.find({ ownerScope: 'platform' }).sort({ createdAt: -1 }).limit(50).lean(),
    AuditLog.find({ institutionId: institution._id })
      .populate('actorId', 'name email platformRole')
      .populate('targetUserId', 'name email')
      .sort({ createdAt: -1 })
      .limit(30)
      .lean()
  ]);

  const docIds = documents.map((d) => d._id);
  const verificationHistory =
    docIds.length > 0
      ? await DocumentVerificationHistory.find({ tenantDocumentId: { $in: docIds } })
          .populate('reviewerId', 'name email')
          .sort({ reviewedAt: -1 })
          .limit(50)
          .lean()
      : [];

  const counts = {
    totalMembers: 0,
    activeMembers: 0,
    invitedMembers: 0,
    suspendedMembers: 0,
    students: 0,
    teachers: 0,
    moderators: 0,
    institutionAdmins: 0
  };
  for (const row of memberAgg) {
    counts.totalMembers += row.count;
    if (row._id.status === 'INVITED') counts.invitedMembers += row.count;
    if (row._id.status === 'SUSPENDED') counts.suspendedMembers += row.count;
    if (row._id.status === 'ACTIVE') {
      counts.activeMembers += row.count;
      const canonical = normalizeInstitutionRole(row._id.role);
      if (canonical === INSTITUTION_ROLES.STUDENT) counts.students += row.count;
      if (canonical === INSTITUTION_ROLES.INSTITUTION_TEACHER) counts.teachers += row.count;
      if (canonical === INSTITUTION_ROLES.INSTITUTION_MODERATOR) counts.moderators += row.count;
      if (canonical === INSTITUTION_ROLES.INSTITUTION_ADMIN) counts.institutionAdmins += row.count;
    }
  }

  // Enrollment count for courses belonging to this institution
  const instCourseIds = await Course.distinct('_id', { institutionId: institution._id });
  const enrollmentsCount =
    instCourseIds.length > 0
      ? await Enrollment.countDocuments({ courseId: { $in: instCourseIds } })
      : 0;

  return {
    institution: {
      ...institution,
      verificationStatus: institution.verificationStatus || 'PENDING'
    },
    linkedTenantId: tenantId ? String(tenantId) : null,
    memberCounts: counts,
    invitations,
    analytics: {
      courses: coursesCount,
      enrollments: enrollmentsCount,
      exams: examsCount,
      codingProblems: codingProblemsCount,
      codingSubmissions: codingSubmissionsCount
    },
    documents,
    verificationHistory,
    customFields,
    auditLogs: recentAuditLogs
  };
};

const updateInstitution = async ({ institutionId, updates = {}, actor, ipAddress = '' }) => {
  const institution = await Institution.findById(institutionId);
  if (!institution) {
    throw createHttpError('Institution not found', 404);
  }

  const allowed = [
    'name',
    'institutionType',
    'description',
    'website',
    'officialEmail',
    'officialDomain',
    'contactPersonName',
    'contactEmail',
    'contactPhone',
    'address',
    'country'
  ];
  const changedFields = [];
  for (const field of allowed) {
    if (updates[field] !== undefined) {
      if (field === 'name' && (typeof updates.name !== 'string' || updates.name.trim().length < 2)) {
        throw createHttpError('Institution name must be at least 2 characters', 400);
      }
      institution[field] = typeof updates[field] === 'string' ? updates[field].trim() : updates[field];
      changedFields.push(field);
    }
  }

  await institution.save();

  await auditService.recordAuditEvent({
    actorId: actor._id,
    institutionId: institution._id,
    action: 'institution.updated',
    ipAddress,
    status: 'SUCCESS',
    metadata: { changedFields }
  });

  return institution;
};

const approveInstitution = async ({ institutionId, reason = '', actor, ipAddress = '' }) => {
  const institution = await Institution.findById(institutionId);
  if (!institution) throw createHttpError('Institution not found', 404);

  institution.verificationStatus = 'VERIFIED';
  institution.status = 'ACTIVE';
  institution.approvedAt = new Date();
  institution.approvedBy = actor._id;
  await institution.save();

  await auditService.recordAuditEvent({
    actorId: actor._id,
    institutionId: institution._id,
    action: 'institution.approved',
    ipAddress,
    status: 'SUCCESS',
    metadata: { reason: reason ? String(reason).trim().slice(0, 500) : '' }
  });

  return institution;
};

const suspendInstitution = async ({ institutionId, reason, actor, ipAddress = '' }) => {
  if (!reason || typeof reason !== 'string' || reason.trim().length < 3) {
    throw createHttpError('A suspension reason (at least 3 characters) is required', 400);
  }
  const institution = await Institution.findById(institutionId);
  if (!institution) throw createHttpError('Institution not found', 404);

  institution.status = 'SUSPENDED';
  institution.suspendedAt = new Date();
  institution.suspensionReason = reason.trim();
  await institution.save();

  await auditService.recordAuditEvent({
    actorId: actor._id,
    institutionId: institution._id,
    action: 'institution.suspended',
    ipAddress,
    status: 'SUCCESS',
    metadata: { reason: reason.trim() }
  });

  return institution;
};

const activateInstitution = async ({ institutionId, reason = '', actor, ipAddress = '' }) => {
  const institution = await Institution.findById(institutionId);
  if (!institution) throw createHttpError('Institution not found', 404);

  institution.status = 'ACTIVE';
  institution.suspendedAt = null;
  institution.suspensionReason = '';
  await institution.save();

  await auditService.recordAuditEvent({
    actorId: actor._id,
    institutionId: institution._id,
    action: 'institution.activated',
    ipAddress,
    status: 'SUCCESS',
    metadata: { reason: reason ? String(reason).trim().slice(0, 500) : '' }
  });

  return institution;
};

const listInstitutionMembers = async (institutionId, query = {}) => {
  const { q, role, status } = query;
  const filter = { institutionId };

  if (role && MEMBERSHIP_MODEL_ROLE_VALUES.includes(role)) {
    filter.role = role;
  }
  if (status && ['INVITED', 'ACTIVE', 'SUSPENDED', 'COMPLETED', 'WITHDRAWN', 'REMOVED'].includes(status)) {
    filter.status = status;
  }

  if (q && typeof q === 'string' && q.trim()) {
    const escaped = q.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(escaped, 'i');
    const matchedUsers = await User.distinct('_id', { $or: [{ name: regex }, { email: regex }] });
    filter.userId = { $in: matchedUsers };
  }

  const page = Math.max(parseInt(query.page, 10) || 1, 1);
  const limit = Math.min(Math.max(parseInt(query.limit, 10) || 50, 1), 100);
  const skip = (page - 1) * limit;

  const [members, total] = await Promise.all([
    InstitutionMembership.find(filter)
      .populate('userId', 'name email platformRole status isEmailVerified avatarUrl')
      .populate('invitedBy', 'name email')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit),
    InstitutionMembership.countDocuments(filter)
  ]);

  return {
    members,
    meta: { page, limit, total, pages: Math.ceil(total / limit) || 1 }
  };
};

const addInstitutionMember = async ({
  institutionId,
  email,
  role = 'STUDENT',
  status = 'INVITED',
  actor,
  ipAddress = ''
}) => {
  if (!email || typeof email !== 'string') {
    throw createHttpError('Member email is required', 400);
  }
  if (!MEMBERSHIP_MODEL_ROLE_VALUES.includes(role)) {
    throw createHttpError(`Invalid institution role: ${role}`, 400);
  }
  const canonicalRole = normalizeInstitutionRole(role);
  if (canonicalRole === INSTITUTION_ROLES.INSTITUTION_ADMIN && !isPlatformAdminRole(actor.platformRole)) {
    throw createHttpError(
      'Forbidden: platform administrator authorization is required to assign INSTITUTION_ADMIN',
      403
    );
  }

  if (status === 'ACTIVE') {
    const [institution, targetUser] = await Promise.all([
      Institution.findById(institutionId),
      User.findOne({ email: email.trim().toLowerCase() })
    ]);
    if (!institution) throw createHttpError('Institution not found', 404);
    if (!targetUser) throw createHttpError('No SpaceOne user account found with this email address', 404);

    let membership = await InstitutionMembership.findOne({
      userId: targetUser._id,
      institutionId
    });
    if (membership) {
      if (membership.status === 'ACTIVE') {
        throw createHttpError('User is already an active member of this institution', 409);
      }
      membership.role = role;
      membership.status = 'ACTIVE';
      membership.joinedAt = new Date();
      membership.invitedBy = actor._id;
      await membership.save();
    } else {
      membership = await InstitutionMembership.create({
        userId: targetUser._id,
        institutionId,
        role,
        status: 'ACTIVE',
        joinedAt: new Date(),
        invitedBy: actor._id
      });
    }

    await invalidateUserAuthorization(targetUser._id, 'Added to institution by administrator');
    await auditService.recordAuditEvent({
      actorId: actor._id,
      targetUserId: targetUser._id,
      institutionId,
      action: 'rbac.membership.added',
      ipAddress,
      status: 'SUCCESS',
      metadata: { email: targetUser.email, role, status: 'ACTIVE' }
    });
    return membership;
  }

  return membershipService.inviteMember({
    institutionId,
    email,
    role,
    invitedByUserId: actor._id
  });
};

const updateInstitutionMember = async ({
  institutionId,
  membershipId,
  role,
  status,
  confirm,
  reason = '',
  actor,
  ipAddress = ''
}) => {
  const membership = await InstitutionMembership.findOne({
    _id: membershipId,
    institutionId
  });
  if (!membership) {
    throw createHttpError('Institution membership not found', 404);
  }

  if (String(membership.userId) === String(actor._id)) {
    throw createHttpError('Forbidden: users cannot modify their own institution membership', 403);
  }

  const actorIsPlatformAdmin = isPlatformAdminRole(actor.platformRole);
  if (
    !actorIsPlatformAdmin &&
    normalizeInstitutionRole(membership.role) === INSTITUTION_ROLES.INSTITUTION_ADMIN
  ) {
    throw createHttpError(
      'Forbidden: platform administrator authorization is required to modify an INSTITUTION_ADMIN',
      403
    );
  }

  const previousRole = membership.role;
  const previousStatus = membership.status;

  if (role !== undefined) {
    if (confirm !== true) {
      throw createHttpError('Explicit confirmation (confirm: true) is required for role changes', 400);
    }
    if (!MEMBERSHIP_MODEL_ROLE_VALUES.includes(role)) {
      throw createHttpError(`Invalid institution membership role: ${role}`, 400);
    }
    if (
      !actorIsPlatformAdmin &&
      normalizeInstitutionRole(role) === INSTITUTION_ROLES.INSTITUTION_ADMIN
    ) {
      throw createHttpError(
        'Forbidden: platform administrator authorization is required to promote to INSTITUTION_ADMIN',
        403
      );
    }
    membership.role = role;
  }

  if (status !== undefined) {
    const allowedStatuses = ['INVITED', 'ACTIVE', 'SUSPENDED', 'COMPLETED', 'WITHDRAWN', 'REMOVED'];
    if (!allowedStatuses.includes(status)) {
      throw createHttpError(`Invalid membership status: ${status}`, 400);
    }
    membership.status = status;
    if (status === 'ACTIVE' && !membership.joinedAt) {
      membership.joinedAt = new Date();
    }
    if (status === 'COMPLETED' && !membership.completedAt) {
      membership.completedAt = new Date();
    }
  }

  await membership.save();

  await invalidateUserAuthorization(
    membership.userId,
    'Institution membership updated by administrator'
  );

  await auditService.recordAuditEvent({
    actorId: actor._id,
    targetUserId: membership.userId,
    institutionId,
    action: role !== undefined ? 'rbac.membership.role_updated' : 'rbac.membership.status_updated',
    ipAddress,
    status: 'SUCCESS',
    metadata: {
      membershipId: membership._id.toString(),
      previousRole,
      newRole: membership.role,
      previousStatus,
      newStatus: membership.status,
      ...(reason ? { reason: String(reason).trim().slice(0, 500) } : {})
    }
  });

  return membership;
};

const removeInstitutionMember = async ({
  institutionId,
  membershipId,
  reason = '',
  actor,
  ipAddress = ''
}) => {
  return updateInstitutionMember({
    institutionId,
    membershipId,
    status: 'REMOVED',
    reason: reason || 'Removed by administrator',
    actor,
    ipAddress
  });
};

const listAllMemberships = async (query = {}) => {
  const { q, institutionId, role, status } = query;
  const filter = {};

  if (institutionId && mongoose.isValidObjectId(institutionId)) {
    filter.institutionId = institutionId;
  }
  if (role && MEMBERSHIP_MODEL_ROLE_VALUES.includes(role)) {
    filter.role = role;
  }
  if (status && ['INVITED', 'ACTIVE', 'SUSPENDED', 'COMPLETED', 'WITHDRAWN', 'REMOVED'].includes(status)) {
    filter.status = status;
  }
  if (q && typeof q === 'string' && q.trim()) {
    const escaped = q.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(escaped, 'i');
    const matchedUsers = await User.distinct('_id', { $or: [{ name: regex }, { email: regex }] });
    filter.userId = { $in: matchedUsers };
  }

  const page = Math.max(parseInt(query.page, 10) || 1, 1);
  const limit = Math.min(Math.max(parseInt(query.limit, 10) || 20, 1), 100);
  const skip = (page - 1) * limit;

  const [memberships, total] = await Promise.all([
    InstitutionMembership.find(filter)
      .populate('userId', 'name email platformRole status')
      .populate('institutionId', 'name slug institutionType status')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    InstitutionMembership.countDocuments(filter)
  ]);

  return {
    memberships,
    meta: { page, limit, total, pages: Math.ceil(total / limit) || 1 }
  };
};

const resolveAllowedTenantIdsForUser = async (userId) => {
  const [legacyMemberships, modernMemberships] = await Promise.all([
    UserTenant.find({
      userId,
      membershipStatus: 'active',
      role: { $in: ['tpo', 'tenantAdmin'] }
    }).lean(),
    InstitutionMembership.find({
      userId,
      status: 'ACTIVE',
      role: { $in: ['INSTITUTION_ADMIN', 'INSTITUTION_MODERATOR', 'TENANT_ADMIN', 'TPO', 'MODERATOR'] }
    })
      .populate('institutionId', 'slug')
      .lean()
  ]);

  const ids = new Set(legacyMemberships.map((m) => String(m.tenantId)));
  const slugs = modernMemberships.map((m) => m.institutionId?.slug).filter(Boolean);
  if (slugs.length > 0) {
    const linkedTenants = await Tenant.find({ slug: { $in: slugs } }).select('_id').lean();
    for (const t of linkedTenants) {
      ids.add(String(t._id));
    }
  }
  return Array.from(ids);
};

const listDocuments = async ({ query = {}, actor }) => {
  const { status, tenantId } = query;
  const filter = {};
  if (status && ['pending', 'verified', 'rejected'].includes(status)) {
    filter.verificationStatus = status;
  }

  const actorIsPlatformStaff =
    isPlatformAdminRole(actor.platformRole) || actor.platformRole === 'PLATFORM_SUPPORT';

  if (!actorIsPlatformStaff) {
    const allowedTenantIds = await resolveAllowedTenantIdsForUser(actor._id);
    if (tenantId) {
      if (!allowedTenantIds.includes(String(tenantId))) {
        throw createHttpError('Forbidden: you do not have document review access to this tenant', 403);
      }
      filter.tenantId = tenantId;
    } else if (allowedTenantIds.length === 0) {
      return { documents: [], meta: { page: 1, limit: 20, total: 0, pages: 1 } };
    } else {
      filter.tenantId = { $in: allowedTenantIds };
    }
  } else if (tenantId && mongoose.isValidObjectId(tenantId)) {
    filter.tenantId = tenantId;
  }

  const page = Math.max(parseInt(query.page, 10) || 1, 1);
  const limit = Math.min(Math.max(parseInt(query.limit, 10) || 20, 1), 100);
  const skip = (page - 1) * limit;

  const [documents, total] = await Promise.all([
    TenantDocument.find(filter)
      .populate('tenantId', 'name slug tenantType status')
      .populate('documentTypeId', 'name key')
      .populate('uploadedBy', 'name email')
      .populate('verifiedBy', 'name email')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    TenantDocument.countDocuments(filter)
  ]);

  return {
    documents,
    meta: { page, limit, total, pages: Math.ceil(total / limit) || 1 }
  };
};

const reviewDocument = async ({ documentId, decision, rejectionReason = '', actor, ipAddress = '' }) => {
  if (!['verified', 'rejected'].includes(decision)) {
    throw createHttpError("decision must be 'verified' or 'rejected'", 400);
  }
  if (decision === 'rejected' && (!rejectionReason || rejectionReason.trim().length < 3)) {
    throw createHttpError('A rejectionReason (at least 3 characters) is required when rejecting', 400);
  }

  const doc = await TenantDocument.findById(documentId);
  if (!doc) {
    throw createHttpError('Tenant document not found', 404);
  }

  if (!isPlatformAdminRole(actor.platformRole)) {
    const allowedTenantIds = await resolveAllowedTenantIdsForUser(actor._id);
    if (!allowedTenantIds.includes(String(doc.tenantId))) {
      throw createHttpError('Forbidden: insufficient tenant permissions to review this document', 403);
    }
  }

  const previousStatus = doc.verificationStatus;
  doc.verificationStatus = decision;
  doc.verifiedBy = actor._id;
  doc.verifiedAt = new Date();
  doc.rejectionReason = decision === 'rejected' ? rejectionReason.trim() : '';
  await doc.save();

  const existingVersions = await DocumentVerificationHistory.countDocuments({ tenantDocumentId: doc._id });
  await DocumentVerificationHistory.create({
    tenantDocumentId: doc._id,
    submissionVersion: existingVersions + 1,
    fileReference: doc.fileReference || 'document',
    reviewerId: actor._id,
    decision,
    reason: decision === 'rejected' ? doc.rejectionReason : '',
    reviewedAt: doc.verifiedAt
  }).catch(() => {});

  await auditService.recordAuditEvent({
    actorId: actor._id,
    action: `document.${decision}`,
    ipAddress,
    status: 'SUCCESS',
    metadata: {
      documentId: doc._id.toString(),
      tenantId: String(doc.tenantId),
      previousStatus,
      newStatus: decision
    }
  });

  return doc;
};

const deleteInstitution = async ({
  institutionId,
  reason,
  hardDelete = false,
  actor,
  ipAddress = ''
}) => {
  if (!reason || typeof reason !== 'string' || reason.trim().length < 3) {
    throw createHttpError('A deletion reason (at least 3 characters) is required', 400);
  }
  if (!isSuperAdminRole(actor.platformRole)) {
    throw createHttpError('Forbidden: only PLATFORM_SUPER_ADMIN may delete institutions', 403);
  }

  const institution = await Institution.findById(institutionId);
  if (!institution) {
    throw createHttpError('Institution not found', 404);
  }

  const [courses, exams, problems, memberships] = await Promise.all([
    Course.countDocuments({ institutionId: institution._id }),
    Exam.countDocuments({ institutionId: institution._id }),
    CodingProblem.countDocuments({ institutionId: institution._id }),
    InstitutionMembership.countDocuments({ institutionId: institution._id })
  ]);

  let deletionMode = 'soft';
  if (hardDelete && courses + exams + problems + memberships === 0) {
    await Institution.deleteOne({ _id: institution._id });
    deletionMode = 'hard';
  } else {
    institution.status = 'INACTIVE';
    institution.suspensionReason = reason.trim().slice(0, 500);
    await institution.save();
    await InstitutionMembership.updateMany(
      { institutionId: institution._id, status: { $in: ['ACTIVE', 'INVITED'] } },
      { status: 'REMOVED' }
    );
  }

  await auditService.recordAuditEvent({
    actorId: actor._id,
    institutionId: institution._id,
    action: 'institution.deleted',
    ipAddress,
    status: 'SUCCESS',
    metadata: {
      name: institution.name,
      slug: institution.slug,
      deletionMode,
      reason: reason.trim().slice(0, 500)
    }
  });

  return {
    institutionId: String(institution._id),
    name: institution.name,
    deletionMode
  };
};

// ============================================================================
// Organization Onboarding Applications (Hybrid Public Review & Provisioning)
// ============================================================================

const listOrganizationApplications = async (query = {}) => {
  const { q, status, organizationType, applicationCategory } = query;
  const filter = {};
  if (applicationCategory === 'EMPLOYER' || organizationType === 'EMPLOYER') {
    filter.applicationCategory = 'EMPLOYER';
  } else {
    filter.applicationCategory = { $ne: 'EMPLOYER' };
  }
  if (q && typeof q === 'string' && q.trim()) {
    const regex = new RegExp(q.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = [
      { organizationName: regex },
      { officialEmail: regex },
      { officialDomain: regex },
      { contactPersonName: regex },
      { contactEmail: regex }
    ];
  }
  if (status && ['PENDING', 'UNDER_REVIEW', 'APPROVED', 'REJECTED', 'SUSPENDED'].includes(status)) {
    filter.status = status;
  }
  if (
    organizationType &&
    ['UNIVERSITY', 'COLLEGE', 'HIGH_SCHOOL', 'ORGANIZATION', 'OTHER'].includes(organizationType)
  ) {
    filter.organizationType = organizationType;
  }

  const page = Math.max(parseInt(query.page, 10) || 1, 1);
  const limit = Math.min(Math.max(parseInt(query.limit, 10) || 20, 1), 100);
  const skip = (page - 1) * limit;

  const [applications, total] = await Promise.all([
    OrganizationApplication.find(filter)
      .populate('reviewedBy', 'name email')
      .populate('provisionedInstitutionId', 'name slug status verificationStatus')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    OrganizationApplication.countDocuments(filter)
  ]);

  return {
    applications,
    meta: { page, limit, total, pages: Math.ceil(total / limit) || 1 }
  };
};

const getOrganizationApplicationDetail = async (applicationId) => {
  const application = await OrganizationApplication.findById(applicationId)
    .populate('reviewedBy', 'name email platformRole')
    .populate('internalNotes.authorId', 'name email platformRole')
    .populate('provisionedInstitutionId', 'name slug status verificationStatus')
    .populate('provisionedAdminUserId', 'name email status isEmailVerified')
    .lean();

  if (!application) {
    throw createHttpError('Organization application not found', 404);
  }
  return application;
};

const reviewOrganizationApplication = async ({
  applicationId,
  status = null,
  internalNote = '',
  actor,
  ipAddress = ''
}) => {
  const app = await OrganizationApplication.findById(applicationId);
  if (!app) {
    throw createHttpError('Organization application not found', 404);
  }

  if (status) {
    if (!['PENDING', 'UNDER_REVIEW', 'SUSPENDED'].includes(status)) {
      throw createHttpError('Review status update must be PENDING, UNDER_REVIEW, or SUSPENDED', 400);
    }
    if (app.status === 'APPROVED' && status !== 'SUSPENDED') {
      throw createHttpError('Approved applications cannot revert to PENDING or UNDER_REVIEW', 409);
    }
    app.status = status;
    app.reviewedBy = actor._id;
    app.reviewedAt = new Date();
  }

  if (internalNote && typeof internalNote === 'string' && internalNote.trim()) {
    app.internalNotes.push({
      note: internalNote.trim().slice(0, 1000),
      authorId: actor._id,
      createdAt: new Date()
    });
  }

  await app.save();

  await auditService.recordAuditEvent({
    actorId: actor._id,
    actorRole: actor.platformRole,
    targetEntityType: 'ORGANIZATION_APPLICATION',
    targetEntityId: app._id.toString(),
    action: 'organization.application.reviewed',
    ipAddress,
    status: 'SUCCESS',
    metadata: { status: app.status, noteAdded: Boolean(internalNote && internalNote.trim()) }
  });

  return app;
};

const approveOrganizationApplication = async ({
  applicationId,
  internalNote = '',
  actor,
  ipAddress = ''
}) => {
  const app = await OrganizationApplication.findById(applicationId);
  if (!app) {
    throw createHttpError('Organization application not found', 404);
  }

  // Idempotency / retry safety: prevent duplicate tenant creation if already approved
  if (app.status === 'APPROVED' && app.provisionedInstitutionId) {
    const existingInst = await Institution.findById(app.provisionedInstitutionId).lean();
    if (existingInst) {
      return {
        application: app,
        institution: existingInst,
        alreadyProvisioned: true
      };
    }
  }

  let institution = app.provisionedInstitutionId
    ? await Institution.findById(app.provisionedInstitutionId)
    : null;

  if (!institution) {
    institution = await membershipService.createInstitution({
      name: app.organizationName,
      institutionType: app.organizationType,
      description: app.description,
      website: app.website,
      officialEmail: app.officialEmail,
      officialDomain: app.officialDomain,
      contactPersonName: app.contactPersonName,
      contactEmail: app.contactEmail,
      contactPhone: app.contactNumber,
      address: app.address,
      country: app.country,
      verificationStatus: 'VERIFIED',
      approvedBy: actor._id,
      assignCreatorAsAdmin: false,
      createdByUserId: actor._id
    });
  }

  const provisionedAdmin = await provisionOrganizationAdmin({
    institution,
    adminName: app.contactPersonName || `${app.organizationName} Admin`,
    adminEmail: app.contactEmail || app.officialEmail,
    actor,
    ipAddress
  });

  app.status = 'APPROVED';
  app.reviewedBy = actor._id;
  app.reviewedAt = new Date();
  app.provisionedInstitutionId = institution._id;
  app.provisionedAdminUserId = provisionedAdmin.user._id;
  if (internalNote && typeof internalNote === 'string' && internalNote.trim()) {
    app.internalNotes.push({
      note: internalNote.trim().slice(0, 1000),
      authorId: actor._id,
      createdAt: new Date()
    });
  }
  await app.save();

  await auditService.recordAuditEvent({
    actorId: actor._id,
    actorRole: actor.platformRole,
    targetUserId: provisionedAdmin.user._id,
    targetEntityType: 'ORGANIZATION_APPLICATION',
    targetEntityId: app._id.toString(),
    institutionId: institution._id,
    action: 'organization.application.approved',
    ipAddress,
    status: 'SUCCESS',
    metadata: {
      organizationName: institution.name,
      institutionSlug: institution.slug,
      adminEmail: provisionedAdmin.user.email,
      setupInviteSent: provisionedAdmin.setupInviteSent
    }
  });

  return {
    application: app,
    institution,
    provisionedAdmin,
    alreadyProvisioned: false
  };
};

const rejectOrganizationApplication = async ({
  applicationId,
  reason,
  internalNote = '',
  actor,
  ipAddress = ''
}) => {
  if (!reason || typeof reason !== 'string' || reason.trim().length < 3) {
    throw createHttpError('A rejection reason (at least 3 characters) is required', 400);
  }
  const app = await OrganizationApplication.findById(applicationId);
  if (!app) {
    throw createHttpError('Organization application not found', 404);
  }
  if (app.status === 'APPROVED') {
    throw createHttpError('Cannot reject an already approved organization application', 409);
  }

  app.status = 'REJECTED';
  app.reviewDecisionReason = reason.trim().slice(0, 1000);
  app.reviewedBy = actor._id;
  app.reviewedAt = new Date();
  if (internalNote && typeof internalNote === 'string' && internalNote.trim()) {
    app.internalNotes.push({
      note: internalNote.trim().slice(0, 1000),
      authorId: actor._id,
      createdAt: new Date()
    });
  }
  await app.save();

  await auditService.recordAuditEvent({
    actorId: actor._id,
    actorRole: actor.platformRole,
    targetEntityType: 'ORGANIZATION_APPLICATION',
    targetEntityId: app._id.toString(),
    action: 'organization.application.rejected',
    ipAddress,
    status: 'SUCCESS',
    metadata: {
      organizationName: app.organizationName,
      reason: app.reviewDecisionReason
    }
  });

  return app;
};

module.exports = {
  listInstitutions,
  createInstitution,
  getInstitutionDetail,
  updateInstitution,
  approveInstitution,
  suspendInstitution,
  activateInstitution,
  deleteInstitution,
  listOrganizationApplications,
  getOrganizationApplicationDetail,
  reviewOrganizationApplication,
  approveOrganizationApplication,
  rejectOrganizationApplication,
  listInstitutionMembers,
  addInstitutionMember,
  updateInstitutionMember,
  removeInstitutionMember,
  listAllMemberships,
  listDocuments,
  reviewDocument
};
