const crypto = require('crypto');
const mongoose = require('mongoose');
const Hackathon = require('../models/Hackathon');
const HackathonTeam = require('../models/HackathonTeam');
const HackathonSubmission = require('../models/HackathonSubmission');
const Institution = require('../../identity/models/Institution');
const InstitutionMembership = require('../../identity/models/InstitutionMembership');
const notificationService = require('../../notifications/services/notificationService');
const auditService = require('../../rbac/auditService');
const { isPlatformAdminRole, INSTITUTION_ROLES } = require('../../rbac/roles');

const ORGANIZER_INST_ROLES = [
  INSTITUTION_ROLES.INSTITUTION_ADMIN,
  INSTITUTION_ROLES.INSTITUTION_TEACHER,
  'TEACHER',
  INSTITUTION_ROLES.PLACEMENT_HEAD
];

const createHttpError = (message, statusCode) => {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
};

const safeHttpUrl = (rawUrl, fieldName) => {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString().slice(0, 500);
    }
  } catch {
    // Reject invalid URL below
  }
  throw createHttpError(`${fieldName} must be a valid HTTP or HTTPS URL`, 400);
};

const makeSlug = (title) => {
  const base = String(title || 'hackathon')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48) || 'hackathon';
  return `${base}-${crypto.randomBytes(3).toString('hex')}`;
};

const filterActiveInstitutionMemberships = async (memberships = []) => {
  if (!memberships.length) return [];
  const instIds = [...new Set(memberships.map((m) => m.institutionId).filter(Boolean))];
  if (instIds.length === 0) return [];
  const activeInsts = await Institution.find({ _id: { $in: instIds }, status: 'ACTIVE' })
    .select('_id')
    .lean();
  const activeSet = new Set(activeInsts.map((i) => String(i._id)));
  return memberships.filter((m) => m.institutionId && activeSet.has(String(m.institutionId)));
};

const assertEventScopeAccess = async (actor, hackathon) => {
  if (isPlatformAdminRole(actor?.platformRole)) return;
  if (hackathon.scope === 'INSTITUTION') {
    if (!actor || !actor._id) {
      throw createHttpError('Authentication required for institution hackathons', 401);
    }
    const [institution, member] = await Promise.all([
      Institution.findById(hackathon.institutionId).select('status').lean(),
      InstitutionMembership.findOne({
        userId: actor._id,
        institutionId: hackathon.institutionId,
        status: 'ACTIVE'
      })
        .select('_id')
        .lean()
    ]);
    if (!institution || institution.status !== 'ACTIVE' || !member) {
      throw createHttpError('Forbidden: you must belong to an active institution to access this hackathon', 403);
    }
  }
};

const assertOrganizerAccess = async (actor, scope, institutionId) => {
  if (isPlatformAdminRole(actor?.platformRole)) return;
  if (scope === 'INSTITUTION') {
    if (!institutionId || !mongoose.isValidObjectId(institutionId)) {
      throw createHttpError('Valid institutionId is required for institution hackathons', 400);
    }
    const [institution, mem] = await Promise.all([
      Institution.findById(institutionId).select('status').lean(),
      InstitutionMembership.findOne({
        userId: actor._id,
        institutionId,
        status: 'ACTIVE',
        role: { $in: ORGANIZER_INST_ROLES }
      })
        .select('_id')
        .lean()
    ]);
    if (!institution || institution.status !== 'ACTIVE' || !mem) {
      throw createHttpError('Forbidden: organizer privileges required in an active institution', 403);
    }
    return;
  }

  const staffMemberships = await InstitutionMembership.find({
    userId: actor._id,
    status: 'ACTIVE',
    role: { $in: ORGANIZER_INST_ROLES }
  })
    .select('institutionId')
    .lean();
  const activeStaff = await filterActiveInstitutionMemberships(staffMemberships);
  if (activeStaff.length === 0) {
    throw createHttpError('Forbidden: only authorized organizers or admins can manage hackathons', 403);
  }
};

const canManageHackathon = async (actor, hackathon) => {
  if (isPlatformAdminRole(actor?.platformRole)) return true;
  if (hackathon.scope === 'INSTITUTION' && hackathon.institutionId) {
    const institution = await Institution.findById(hackathon.institutionId).select('status').lean();
    if (!institution || institution.status !== 'ACTIVE') {
      return false;
    }
    if (String(hackathon.organizerId) === String(actor?._id)) return true;
    const mem = await InstitutionMembership.findOne({
      userId: actor._id,
      institutionId: hackathon.institutionId,
      status: 'ACTIVE',
      role: { $in: [INSTITUTION_ROLES.INSTITUTION_ADMIN, INSTITUTION_ROLES.PLACEMENT_HEAD] }
    })
      .select('_id')
      .lean();
    return Boolean(mem);
  }
  return String(hackathon.organizerId) === String(actor?._id);
};

const listHackathons = async ({ actor, query = {} }) => {
  const isPlatAdmin = isPlatformAdminRole(actor?.platformRole);
  const rawMemberships = actor?._id
    ? await InstitutionMembership.find({ userId: actor._id, status: 'ACTIVE' })
        .select('institutionId')
        .lean()
    : [];
  const memberships = await filterActiveInstitutionMemberships(rawMemberships);
  const instIds = memberships.map((m) => m.institutionId);

  const filter = {};
  if (query.status && Hackathon.HACKATHON_STATUSES.includes(query.status)) {
    filter.status = query.status;
  } else if (!isPlatAdmin) {
    filter.status = { $nin: ['DRAFT', 'ARCHIVED'] };
  }

  if (query.scope === 'INSTITUTION') {
    filter.scope = 'INSTITUTION';
    if (!isPlatAdmin) {
      filter.institutionId = { $in: instIds };
    }
  } else if (query.scope === 'GLOBAL') {
    filter.scope = 'GLOBAL';
  } else if (!isPlatAdmin) {
    filter.$or = [
      { scope: 'GLOBAL' },
      { scope: 'INSTITUTION', institutionId: { $in: instIds } },
      ...(actor?._id ? [{ organizerId: actor._id }] : [])
    ];
  }

  const hackathons = await Hackathon.find(filter)
    .populate('institutionId', 'name code')
    .populate('organizerId', 'name')
    .sort({ createdAt: -1 })
    .limit(50)
    .lean();

  return { hackathons };
};

const getHackathonDetail = async ({ hackathonId, actor }) => {
  const hackathon = await Hackathon.findById(hackathonId)
    .populate('institutionId', 'name code')
    .populate('organizerId', 'name email')
    .populate('judges', 'name email')
    .lean();

  if (!hackathon) {
    throw createHttpError('Hackathon not found', 404);
  }

  await assertEventScopeAccess(actor, hackathon);

  const [teams, submissions] = await Promise.all([
    HackathonTeam.find({ hackathonId: hackathon._id, status: 'ACTIVE' })
      .populate('leaderId', 'name')
      .populate('memberIds', 'name avatarUrl')
      .sort({ createdAt: 1 })
      .lean(),
    HackathonSubmission.find({ hackathonId: hackathon._id })
      .populate('teamId', 'name track')
      .sort({ averageScore: -1, submittedAt: 1 })
      .lean()
  ]);

  const actorIdStr = actor?._id ? String(actor._id) : '';
  const myTeam =
    teams.find((t) => (t.memberIds || []).some((m) => String(m._id || m) === actorIdStr)) || null;
  const mySubmission = myTeam
    ? submissions.find((s) => String(s.teamId?._id || s.teamId) === String(myTeam._id)) || null
    : null;

  const isJudgeOrManager =
    (await canManageHackathon(actor, hackathon)) ||
    (hackathon.judges || []).some((j) => String(j._id || j) === actorIdStr);

  const publicLeaderboard = submissions.map((s, idx) => ({
    rank: idx + 1,
    submissionId: s._id,
    teamId: s.teamId?._id || s.teamId,
    teamName: s.teamId?.name || 'Team',
    projectTitle: s.projectTitle,
    track: s.track,
    techStack: s.techStack || [],
    averageScore: s.averageScore,
    status: s.status,
    repoUrl: s.repoUrl,
    demoUrl: s.demoUrl
  }));

  return {
    hackathon,
    teams: teams.map((t) => ({
      ...t,
      inviteCode:
        isJudgeOrManager || (myTeam && String(myTeam._id) === String(t._id)) ? t.inviteCode : undefined
    })),
    myTeam,
    mySubmission,
    submissions: isJudgeOrManager ? submissions : [],
    leaderboard: publicLeaderboard,
    canManage: await canManageHackathon(actor, hackathon),
    canJudge: isJudgeOrManager
  };
};

const createHackathon = async ({ actor, payload = {} }) => {
  const scope = payload.scope === 'INSTITUTION' ? 'INSTITUTION' : 'GLOBAL';
  const institutionId = scope === 'INSTITUTION' ? payload.institutionId : null;

  await assertOrganizerAccess(actor, scope, institutionId);
  if (institutionId) {
    const exists = await Institution.exists({ _id: institutionId });
    if (!exists) throw createHttpError('Institution not found', 404);
  }

  const title = String(payload.title || '').trim();
  if (title.length < 3) {
    throw createHttpError('Hackathon title must be at least 3 characters', 400);
  }

  const minTeamSize = Math.max(1, Number(payload.minTeamSize) || 1);
  const maxTeamSize = Math.max(minTeamSize, Math.min(10, Number(payload.maxTeamSize) || 4));
  const status = Hackathon.HACKATHON_STATUSES.includes(payload.status)
    ? payload.status
    : 'REGISTRATION_OPEN';

  const judges = Array.isArray(payload.judges)
    ? payload.judges.filter((id) => mongoose.isValidObjectId(id))
    : [];

  const hackathon = await Hackathon.create({
    title: title.slice(0, 180),
    slug: makeSlug(title),
    summary: String(payload.summary || '').trim().slice(0, 500),
    description: String(payload.description || '').trim().slice(0, 5000),
    theme: String(payload.theme || '').trim().slice(0, 160),
    tracks: Array.isArray(payload.tracks)
      ? payload.tracks.map((t) => String(t || '').trim().slice(0, 80)).filter(Boolean).slice(0, 10)
      : [],
    scope,
    institutionId,
    organizerId: actor._id,
    status,
    registrationOpensAt: payload.registrationOpensAt || null,
    registrationClosesAt: payload.registrationClosesAt || null,
    startsAt: payload.startsAt || null,
    endsAt: payload.endsAt || null,
    minTeamSize,
    maxTeamSize,
    judges
  });

  return hackathon.toObject();
};

const updateHackathon = async ({ hackathonId, actor, payload = {} }) => {
  const hackathon = await Hackathon.findById(hackathonId);
  if (!hackathon) throw createHttpError('Hackathon not found', 404);

  if (!(await canManageHackathon(actor, hackathon))) {
    throw createHttpError('Forbidden: you do not have permission to update this hackathon', 403);
  }

  if (typeof payload.title === 'string' && payload.title.trim().length >= 3) {
    hackathon.title = payload.title.trim().slice(0, 180);
  }
  if (typeof payload.summary === 'string') {
    hackathon.summary = payload.summary.trim().slice(0, 500);
  }
  if (typeof payload.description === 'string') {
    hackathon.description = payload.description.trim().slice(0, 5000);
  }
  if (typeof payload.theme === 'string') {
    hackathon.theme = payload.theme.trim().slice(0, 160);
  }
  if (Hackathon.HACKATHON_STATUSES.includes(payload.status)) {
    hackathon.status = payload.status;
  }
  if (Array.isArray(payload.judges)) {
    hackathon.judges = payload.judges.filter((id) => mongoose.isValidObjectId(id));
  }

  await hackathon.save();
  return hackathon.toObject();
};

const createTeam = async ({ hackathonId, actor, payload = {} }) => {
  const hackathon = await Hackathon.findById(hackathonId);
  if (!hackathon) throw createHttpError('Hackathon not found', 404);
  await assertEventScopeAccess(actor, hackathon);

  if (!['REGISTRATION_OPEN', 'IN_PROGRESS'].includes(hackathon.status)) {
    throw createHttpError('Team registration is not open for this hackathon', 400);
  }

  const existingTeam = await HackathonTeam.findOne({
    hackathonId: hackathon._id,
    memberIds: actor._id
  }).lean();
  if (existingTeam) {
    throw createHttpError('You are already registered on a team for this hackathon', 409);
  }

  const name = String(payload.name || '').trim();
  if (name.length < 2) {
    throw createHttpError('Team name must be at least 2 characters', 400);
  }

  const inviteCode = crypto.randomBytes(4).toString('hex').toUpperCase();
  const team = await HackathonTeam.create({
    hackathonId: hackathon._id,
    name: name.slice(0, 100),
    inviteCode,
    leaderId: actor._id,
    memberIds: [actor._id],
    track: String(payload.track || '').trim().slice(0, 80)
  });

  return team.toObject();
};

const joinTeam = async ({ hackathonId, actor, inviteCode = '' }) => {
  const hackathon = await Hackathon.findById(hackathonId);
  if (!hackathon) throw createHttpError('Hackathon not found', 404);
  await assertEventScopeAccess(actor, hackathon);

  if (!['REGISTRATION_OPEN', 'IN_PROGRESS'].includes(hackathon.status)) {
    throw createHttpError('Team registration is not open for this hackathon', 400);
  }

  const already = await HackathonTeam.findOne({
    hackathonId: hackathon._id,
    memberIds: actor._id
  }).lean();
  if (already) {
    throw createHttpError('You are already on a team for this hackathon', 409);
  }

  const cleanCode = String(inviteCode || '').trim().toUpperCase();
  if (!cleanCode) throw createHttpError('Team invite code is required', 400);

  const team = await HackathonTeam.findOne({
    hackathonId: hackathon._id,
    inviteCode: cleanCode,
    status: 'ACTIVE'
  });
  if (!team) {
    throw createHttpError('Team invite code not found for this hackathon', 404);
  }

  if (team.memberIds.length >= hackathon.maxTeamSize) {
    throw createHttpError(`Team is already at maximum size (${hackathon.maxTeamSize})`, 400);
  }

  team.memberIds.push(actor._id);
  await team.save();
  return team.toObject();
};

const submitProject = async ({ hackathonId, actor, payload = {} }) => {
  const hackathon = await Hackathon.findById(hackathonId);
  if (!hackathon) throw createHttpError('Hackathon not found', 404);
  await assertEventScopeAccess(actor, hackathon);

  if (!['REGISTRATION_OPEN', 'IN_PROGRESS'].includes(hackathon.status)) {
    throw createHttpError('Project submissions are closed for this hackathon', 400);
  }

  const team = await HackathonTeam.findOne({
    hackathonId: hackathon._id,
    memberIds: actor._id,
    status: 'ACTIVE'
  });
  if (!team) {
    throw createHttpError('Join or create an active team before submitting a project', 403);
  }

  const projectTitle = String(payload.projectTitle || '').trim();
  const summary = String(payload.summary || '').trim();
  if (projectTitle.length < 2 || summary.length < 5) {
    throw createHttpError('Project title and summary are required', 400);
  }

  const repoUrl = safeHttpUrl(payload.repoUrl, 'Repository URL');
  const demoUrl = safeHttpUrl(payload.demoUrl, 'Demo URL');
  const techStack = Array.isArray(payload.techStack)
    ? payload.techStack.map((t) => String(t || '').trim().slice(0, 40)).filter(Boolean).slice(0, 12)
    : [];

  const submission = await HackathonSubmission.findOneAndUpdate(
    { hackathonId: hackathon._id, teamId: team._id },
    {
      $set: {
        submittedBy: actor._id,
        projectTitle: projectTitle.slice(0, 160),
        summary: summary.slice(0, 2000),
        repoUrl,
        demoUrl,
        track: String(payload.track || team.track || '').trim().slice(0, 80),
        techStack,
        submittedAt: new Date()
      }
    },
    { returnDocument: 'after', upsert: true, setDefaultsOnInsert: true }
  ).lean();

  return submission;
};

const scoreSubmission = async ({ hackathonId, submissionId, actor, payload = {}, ipAddress = '' }) => {
  const hackathon = await Hackathon.findById(hackathonId);
  if (!hackathon) throw createHttpError('Hackathon not found', 404);

  const actorIdStr = String(actor._id);
  const isAssignedJudge = (hackathon.judges || []).some((j) => String(j) === actorIdStr);
  const isManager = await canManageHackathon(actor, hackathon);
  if (!isAssignedJudge && !isManager) {
    throw createHttpError('Forbidden: only assigned judges or organizers can score submissions', 403);
  }

  const submission = await HackathonSubmission.findOne({
    _id: submissionId,
    hackathonId: hackathon._id
  });
  if (!submission) {
    throw createHttpError('Submission not found for this hackathon', 404);
  }

  const parseCriterion = (val, label) => {
    const n = Number(val);
    if (!Number.isFinite(n) || n < 0 || n > 10) {
      throw createHttpError(`${label} score must be between 0 and 10`, 400);
    }
    return Math.round(n * 10) / 10;
  };

  const innovation = parseCriterion(payload.innovation, 'Innovation');
  const execution = parseCriterion(payload.execution, 'Execution');
  const impact = parseCriterion(payload.impact, 'Impact');
  const total = Math.round((innovation + execution + impact) * 10) / 10;
  const feedback = String(payload.feedback || '').trim().slice(0, 1000);

  const existingIdx = submission.scores.findIndex((s) => String(s.judgeId) === actorIdStr);
  const entry = {
    judgeId: actor._id,
    innovation,
    execution,
    impact,
    total,
    feedback,
    scoredAt: new Date()
  };

  if (existingIdx >= 0) {
    submission.scores[existingIdx] = entry;
  } else {
    submission.scores.push(entry);
  }

  const sumTotal = submission.scores.reduce((acc, s) => acc + (s.total || 0), 0);
  submission.averageScore =
    submission.scores.length > 0 ? Math.round((sumTotal / submission.scores.length) * 100) / 100 : 0;
  submission.status = 'SCORED';
  await submission.save();

  await auditService.recordAuditEvent({
    actorId: actor._id,
    targetEntityType: 'HackathonSubmission',
    targetEntityId: submission._id.toString(),
    action: 'hackathon.submission.scored',
    ipAddress,
    status: 'SUCCESS',
    metadata: {
      hackathonId: hackathon._id.toString(),
      total,
      averageScore: submission.averageScore
    }
  });

  return submission.toObject();
};

const postAnnouncement = async ({ hackathonId, actor, payload = {}, ipAddress = '' }) => {
  const hackathon = await Hackathon.findById(hackathonId);
  if (!hackathon) throw createHttpError('Hackathon not found', 404);

  if (!(await canManageHackathon(actor, hackathon))) {
    throw createHttpError('Forbidden: organizer privileges required to post announcements', 403);
  }

  const title = String(payload.title || '').trim();
  const message = String(payload.message || '').trim();
  if (title.length < 2 || message.length < 2) {
    throw createHttpError('Announcement title and message are required', 400);
  }

  hackathon.announcements.push({
    title: title.slice(0, 180),
    message: message.slice(0, 1000),
    postedBy: actor._id,
    postedAt: new Date()
  });
  await hackathon.save();

  const savedAnnouncement = hackathon.announcements[hackathon.announcements.length - 1];
  const teams = await HackathonTeam.find({ hackathonId: hackathon._id, status: 'ACTIVE' })
    .select('memberIds')
    .lean();
  const recipientIds = [
    ...new Set(
      teams.flatMap((t) => (t.memberIds || []).map((id) => String(id)))
    )
  ].filter((id) => id !== String(actor._id));

  let notificationSummary = { recipientCount: 0, createdCount: 0 };
  if (recipientIds.length > 0) {
    notificationSummary = await notificationService.createBulkNotifications({
      recipientIds,
      senderId: actor._id,
      institutionId: hackathon.institutionId || null,
      type: 'HACKATHON_UPDATE',
      title: `${hackathon.title}: ${savedAnnouncement.title}`,
      message: savedAnnouncement.message,
      resourceType: 'hackathon',
      resourceId: hackathon._id,
      actionUrl: '/hackathons',
      dedupeKey: `hackathon:announcement:${hackathon._id.toString()}:${savedAnnouncement._id.toString()}`
    });
  }

  await auditService.recordAuditEvent({
    actorId: actor._id,
    targetEntityType: 'Hackathon',
    targetEntityId: hackathon._id.toString(),
    action: 'hackathon.announcement.posted',
    ipAddress,
    status: 'SUCCESS',
    metadata: { recipientCount: recipientIds.length }
  });

  return {
    announcement: savedAnnouncement.toObject(),
    notificationSummary
  };
};

module.exports = {
  listHackathons,
  getHackathonDetail,
  createHackathon,
  updateHackathon,
  createTeam,
  joinTeam,
  submitProject,
  scoreSubmission,
  postAnnouncement
};
