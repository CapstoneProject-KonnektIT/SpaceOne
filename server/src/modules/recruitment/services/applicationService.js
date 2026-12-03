const mongoose = require('mongoose');
const {
  JobOpportunity,
  JobApplication,
  RecruiterOrganization,
  RecruiterMembership,
  RecruitmentPipeline,
  RecruitmentActivity
} = require('../models');
const { APPLICATION_STATUSES } = require('../models/JobApplication');
const candidateDiscoveryService = require('./candidateDiscoveryService');
const auditService = require('../../rbac/auditService');
const notificationService = require('../../notifications/services/notificationService');
const { runInTransaction, sessionOpts, createHttpError } = require('./txHelper');

const STATUS_TO_PIPELINE_STAGE = Object.freeze({
  SUBMITTED: 'APPLICATION_RECEIVED',
  UNDER_REVIEW: 'SCREENING',
  SHORTLISTED: 'SHORTLISTED',
  INTERVIEW: 'INTERVIEW',
  SELECTED: 'SELECTED',
  REJECTED: 'REJECTED'
});

const applyToOpportunity = async ({
  opportunityId,
  candidate,
  payload = {},
  ipAddress = ''
}) => {
  if (!mongoose.isValidObjectId(opportunityId)) {
    throw createHttpError('Invalid opportunity ID', 400);
  }

  const opp = await JobOpportunity.findById(opportunityId).lean();
  if (!opp || opp.status !== 'PUBLISHED') {
    throw createHttpError('This opportunity is not open for applications', 400);
  }

  if (opp.applicationDeadline && new Date(opp.applicationDeadline) < new Date()) {
    throw createHttpError('The application deadline for this opportunity has passed', 400);
  }

  const org = await RecruiterOrganization.findById(opp.organizationId).lean();
  if (!org || org.verificationStatus !== 'VERIFIED') {
    throw createHttpError('Recruiter organization is not verified for active hiring', 403);
  }

  const existing = await JobApplication.findOne({
    opportunityId: opp._id,
    candidateId: candidate._id
  }).lean();

  if (existing) {
    throw createHttpError(
      existing.status === 'WITHDRAWN'
        ? 'You have already submitted an application record for this opportunity'
        : 'You have already applied to this opportunity',
      409
    );
  }

  const snapshot = await candidateDiscoveryService.buildConsentedPassportSnapshot(candidate._id);
  const coverNote = typeof payload.coverNote === 'string' ? payload.coverNote.trim().slice(0, 2000) : '';

  const appDoc = await runInTransaction(async (session) => {
    const opts = sessionOpts(session);
    const [created] = await JobApplication.create(
      [
        {
          opportunityId: opp._id,
          organizationId: org._id,
          candidateId: candidate._id,
          status: 'SUBMITTED',
          coverNote,
          careerPassportSnapshot: snapshot,
          statusHistory: [
            {
              status: 'SUBMITTED',
              changedBy: candidate._id,
              note: 'Application submitted via Career Passport',
              changedAt: new Date()
            }
          ]
        }
      ],
      opts
    );

    const existingPipe = await RecruitmentPipeline.findOne({
      organizationId: org._id,
      opportunityId: opp._id,
      candidateId: candidate._id
    }).session(session);

    if (existingPipe) {
      const fromStage = existingPipe.stage;
      existingPipe.applicationId = created._id;
      existingPipe.stage = 'APPLICATION_RECEIVED';
      existingPipe.stageHistory.push({
        fromStage,
        toStage: 'APPLICATION_RECEIVED',
        changedBy: candidate._id,
        reason: 'Candidate submitted application',
        changedAt: new Date()
      });
      await existingPipe.save(opts);
    } else {
      await RecruitmentPipeline.create(
        [
          {
            organizationId: org._id,
            opportunityId: opp._id,
            candidateId: candidate._id,
            applicationId: created._id,
            stage: 'APPLICATION_RECEIVED',
            stageHistory: [
              {
                fromStage: '',
                toStage: 'APPLICATION_RECEIVED',
                changedBy: candidate._id,
                reason: 'Candidate submitted application',
                changedAt: new Date()
              }
            ]
          }
        ],
        opts
      );
    }

    await RecruitmentActivity.create(
      [
        {
          organizationId: org._id,
          actorId: candidate._id,
          candidateId: candidate._id,
          opportunityId: opp._id,
          action: 'application.submitted',
          visibilityScope: 'ORG_ONLY',
          summary: `${candidate.name} applied for "${opp.title}"`
        }
      ],
      opts
    );

    return created;
  });

  const orgRecruiters = await RecruiterMembership.find({
    organizationId: org._id,
    status: 'ACTIVE'
  })
    .select('userId')
    .lean();

  await Promise.all([
    auditService.recordAuditEvent({
      actorId: candidate._id,
      action: 'recruitment.application.submitted',
      ipAddress,
      status: 'SUCCESS',
      metadata: {
        opportunityId: opp._id.toString(),
        organizationId: org._id.toString(),
        applicationId: appDoc._id.toString()
      }
    }),
    notificationService.createBulkNotifications({
      recipientIds: orgRecruiters.map((m) => m.userId),
      senderId: candidate._id,
      type: 'RECRUITMENT_APPLICATION_RECEIVED',
      title: `New application for ${opp.title}`,
      message: `${candidate.name} applied to ${opp.title} at ${org.companyName}.`,
      resourceType: 'application',
      resourceId: appDoc._id,
      actionUrl: '/recruiter/applications',
      dedupeKey: `app-new:${appDoc._id}`
    })
  ]);

  return appDoc.toObject();
};

const listMyApplications = async (candidateId, query = {}) => {
  const page = Math.max(parseInt(query.page, 10) || 1, 1);
  const limit = Math.min(Math.max(parseInt(query.limit, 10) || 20, 1), 100);
  const skip = (page - 1) * limit;

  const filter = { candidateId };
  if (query.status && APPLICATION_STATUSES.includes(query.status)) {
    filter.status = query.status;
  }

  const [applications, total] = await Promise.all([
    JobApplication.find(filter)
      .populate('opportunityId', 'title slug opportunityType location workMode status applicationDeadline')
      .populate('organizationId', 'companyName slug logoUrl industry headquarters')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    JobApplication.countDocuments(filter)
  ]);

  // Never include internal pipeline/recruiter notes
  return {
    applications: applications.map((app) => ({
      id: app._id,
      status: app.status,
      coverNote: app.coverNote,
      statusHistory: (app.statusHistory || []).map((h) => ({
        status: h.status,
        note: h.note,
        changedAt: h.changedAt
      })),
      interviewDetails: app.interviewDetails || null,
      withdrawnAt: app.withdrawnAt,
      createdAt: app.createdAt,
      updatedAt: app.updatedAt,
      opportunity: app.opportunityId || null,
      organization: app.organizationId || null
    })),
    meta: { page, limit, total, pages: Math.ceil(total / limit) || 1 }
  };
};

const withdrawApplication = async ({ applicationId, userId, ipAddress = '' }) => {
  if (!mongoose.isValidObjectId(applicationId)) {
    throw createHttpError('Invalid application ID', 400);
  }

  const app = await JobApplication.findOne({
    _id: applicationId,
    candidateId: userId
  });
  if (!app) {
    throw createHttpError('Application not found', 404);
  }
  if (['SELECTED', 'REJECTED', 'WITHDRAWN'].includes(app.status)) {
    throw createHttpError(`Cannot withdraw an application in ${app.status} status`, 400);
  }

  app.status = 'WITHDRAWN';
  app.withdrawnAt = new Date();
  app.statusHistory.push({
    status: 'WITHDRAWN',
    changedBy: userId,
    note: 'Withdrawn by candidate',
    changedAt: new Date()
  });
  await app.save();

  const [opp, orgRecruiters] = await Promise.all([
    JobOpportunity.findById(app.opportunityId).select('title').lean(),
    RecruiterMembership.find({ organizationId: app.organizationId, status: 'ACTIVE' })
      .select('userId')
      .lean()
  ]);

  await Promise.all([
    RecruitmentActivity.create({
      organizationId: app.organizationId,
      actorId: userId,
      candidateId: userId,
      opportunityId: app.opportunityId,
      action: 'application.withdrawn',
      visibilityScope: 'ORG_ONLY',
      summary: `Candidate withdrew application for "${opp?.title || 'Opportunity'}"`
    }),
    auditService.recordAuditEvent({
      actorId: userId,
      action: 'recruitment.application.withdrawn',
      ipAddress,
      status: 'SUCCESS',
      metadata: { applicationId: app._id.toString() }
    }),
    notificationService.createBulkNotifications({
      recipientIds: orgRecruiters.map((m) => m.userId),
      senderId: userId,
      type: 'RECRUITMENT_APPLICATION_WITHDRAWN',
      title: `Application withdrawn: ${opp?.title || 'Opportunity'}`,
      message: `A candidate withdrew their application for ${opp?.title || 'your opportunity'}.`,
      resourceType: 'application',
      resourceId: app._id,
      actionUrl: '/recruiter/applications',
      dedupeKey: `app-wd:${app._id}`
    })
  ]);

  return app.toObject();
};

const listOrganizationApplications = async ({ organizationId, query = {} }) => {
  const page = Math.max(parseInt(query.page, 10) || 1, 1);
  const limit = Math.min(Math.max(parseInt(query.limit, 10) || 20, 1), 100);
  const skip = (page - 1) * limit;

  const filter = { organizationId };
  if (query.opportunityId && mongoose.isValidObjectId(query.opportunityId)) {
    filter.opportunityId = query.opportunityId;
  }
  if (query.status && APPLICATION_STATUSES.includes(query.status)) {
    filter.status = query.status;
  }

  const [rows, total] = await Promise.all([
    JobApplication.find(filter)
      .populate('opportunityId', 'title opportunityType workMode location')
      .populate('candidateId', 'name avatarUrl careerProfile.headline careerProfile.skills careerProfile.graduationYear')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    JobApplication.countDocuments(filter)
  ]);

  const search = typeof query.q === 'string' ? query.q.trim().toLowerCase() : '';
  const items = search
    ? rows.filter((r) => {
        const name = r.candidateId?.name || '';
        const oppTitle = r.opportunityId?.title || '';
        const skills = (r.candidateId?.careerProfile?.skills || []).join(' ');
        return `${name} ${oppTitle} ${skills}`.toLowerCase().includes(search);
      })
    : rows;

  return {
    applications: items.map((r) => ({
      id: r._id,
      status: r.status,
      coverNote: r.coverNote,
      careerPassportSnapshot: r.careerPassportSnapshot,
      statusHistory: r.statusHistory,
      interviewDetails: r.interviewDetails,
      createdAt: r.createdAt,
      updatedAt: r.updatedAt,
      opportunity: r.opportunityId || null,
      candidate: r.candidateId
        ? {
            id: r.candidateId._id,
            name: r.candidateId.name,
            avatarUrl: r.candidateId.avatarUrl || '',
            headline: r.candidateId.careerProfile?.headline || '',
            skills: r.candidateId.careerProfile?.skills || [],
            graduationYear: r.candidateId.careerProfile?.graduationYear || null
          }
        : null
    })),
    meta: { page, limit, total, pages: Math.ceil(total / limit) || 1 }
  };
};

const updateApplicationStatus = async ({
  organizationId,
  applicationId,
  payload = {},
  actor,
  ipAddress = ''
}) => {
  if (!mongoose.isValidObjectId(applicationId)) {
    throw createHttpError('Invalid application ID', 400);
  }

  const nextStatus = typeof payload.status === 'string' ? payload.status.trim().toUpperCase() : '';
  if (!['UNDER_REVIEW', 'SHORTLISTED', 'INTERVIEW', 'SELECTED', 'REJECTED'].includes(nextStatus)) {
    throw createHttpError('Invalid target application status', 400);
  }

  const app = await JobApplication.findOne({ _id: applicationId, organizationId });
  if (!app) {
    throw createHttpError('Application not found in your organization', 404);
  }
  if (app.status === 'WITHDRAWN') {
    throw createHttpError('Cannot modify an application withdrawn by the candidate', 400);
  }

  const note = typeof payload.note === 'string' ? payload.note.trim().slice(0, 600) : '';
  app.status = nextStatus;
  app.statusHistory.push({
    status: nextStatus,
    changedBy: actor._id,
    note,
    changedAt: new Date()
  });

  if (payload.interviewDetails && typeof payload.interviewDetails === 'object') {
    const iv = payload.interviewDetails;
    app.interviewDetails = {
      scheduledAt: iv.scheduledAt ? new Date(iv.scheduledAt) : app.interviewDetails?.scheduledAt || null,
      mode: ['VIDEO', 'PHONE', 'IN_PERSON', 'OTHER'].includes(iv.mode)
        ? iv.mode
        : app.interviewDetails?.mode || 'VIDEO',
      meetingLink:
        iv.meetingLink !== undefined
          ? String(iv.meetingLink || '').trim().slice(0, 400)
          : app.interviewDetails?.meetingLink || '',
      location:
        iv.location !== undefined
          ? String(iv.location || '').trim().slice(0, 200)
          : app.interviewDetails?.location || '',
      notes:
        iv.notes !== undefined
          ? String(iv.notes || '').trim().slice(0, 800)
          : app.interviewDetails?.notes || ''
    };
  }

  await app.save();

  const mappedStage = STATUS_TO_PIPELINE_STAGE[nextStatus];
  if (mappedStage) {
    const pipe = await RecruitmentPipeline.findOne({
      organizationId,
      opportunityId: app.opportunityId,
      candidateId: app.candidateId
    });
    if (pipe && pipe.stage !== mappedStage) {
      const fromStage = pipe.stage;
      pipe.stage = mappedStage;
      pipe.stageHistory.push({
        fromStage,
        toStage: mappedStage,
        changedBy: actor._id,
        reason: note || `Application moved to ${nextStatus}`,
        changedAt: new Date()
      });
      await pipe.save();
    }
  }

  const [opp, org] = await Promise.all([
    JobOpportunity.findById(app.opportunityId).select('title').lean(),
    RecruiterOrganization.findById(organizationId).select('companyName').lean()
  ]);

  await Promise.all([
    RecruitmentActivity.create({
      organizationId,
      actorId: actor._id,
      candidateId: app.candidateId,
      opportunityId: app.opportunityId,
      action: `application.status.${nextStatus.toLowerCase()}`,
      visibilityScope: 'ORG_ONLY',
      summary: `${actor.name} updated application for "${opp?.title || 'Opportunity'}" to ${nextStatus}`
    }),
    auditService.recordAuditEvent({
      actorId: actor._id,
      targetUserId: app.candidateId,
      action: 'recruitment.application.status_updated',
      ipAddress,
      status: 'SUCCESS',
      metadata: {
        organizationId: String(organizationId),
        applicationId: app._id.toString(),
        status: nextStatus
      }
    }),
    notificationService.createBulkNotifications({
      recipientIds: [app.candidateId],
      senderId: actor._id,
      type: 'RECRUITMENT_APPLICATION_STATUS',
      title: `Application Update: ${opp?.title || 'Opportunity'}`,
      message: `${org?.companyName || 'Recruiter'} updated your application status to ${nextStatus.replace(/_/g, ' ')}.`,
      resourceType: 'application',
      resourceId: app._id,
      actionUrl: '/careers/applications',
      dedupeKey: `app-stat:${app._id}:${app.statusHistory.length}`
    })
  ]);

  return app.toObject();
};

module.exports = {
  applyToOpportunity,
  listMyApplications,
  withdrawApplication,
  listOrganizationApplications,
  updateApplicationStatus
};
