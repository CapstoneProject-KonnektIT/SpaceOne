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
const opportunityService = require('./opportunityService');
const auditService = require('../../rbac/auditService');
const notificationService = require('../../notifications/services/notificationService');
const { RECRUITER_ROLES } = require('../../rbac/roles');
const User = require('../../identity/models/User');
const InstitutionMembership = require('../../identity/models/InstitutionMembership');
const Exam = require('../../learning/models/Exam');
const ExamEvaluation = require('../../learning/models/ExamEvaluation');
const CodingProblem = require('../../coding/models/Problem');
const CodingSubmission = require('../../coding/models/Submission');
const { runInTransaction, sessionOpts, createHttpError, safeHttpUrl } = require('./txHelper');

const INTERVIEW_MODES = ['VIDEO', 'PHONE', 'IN_PERSON', 'OTHER'];

const validateAndSanitizeMeetingLink = (rawLink) => {
  if (rawLink === undefined || rawLink === null || String(rawLink).trim() === '') {
    return '';
  }
  const clean = safeHttpUrl(String(rawLink), 400);
  if (!clean) {
    throw createHttpError(
      'Meeting link must be a valid http:// or https:// URL',
      400
    );
  }
  return clean;
};

const sanitizeInterviewers = (list) => {
  if (!Array.isArray(list)) return [];
  return list
    .map((item) => {
      if (typeof item === 'string') {
        const trimmed = item.trim();
        if (!trimmed) return null;
        return trimmed.includes('@')
          ? { name: trimmed.split('@')[0].slice(0, 100), email: trimmed.toLowerCase().slice(0, 160), role: '' }
          : { name: trimmed.slice(0, 100), email: '', role: '' };
      }
      if (!item || typeof item !== 'object') return null;
      const name = String(item.name || '').trim().slice(0, 100);
      const email = String(item.email || '').trim().toLowerCase().slice(0, 160);
      const role = String(item.role || '').trim().slice(0, 100);
      if (!name && !email) return null;
      return { name: name || email, email, role };
    })
    .filter(Boolean)
    .slice(0, 10);
};

const syncLatestInterviewDetails = (app) => {
  const activeRounds = (app.interviews || [])
    .filter((r) => ['SCHEDULED', 'RESCHEDULED'].includes(r.status) && r.scheduledAt)
    .sort((a, b) => new Date(a.scheduledAt).getTime() - new Date(b.scheduledAt).getTime());

  if (activeRounds.length > 0) {
    const nextRound = activeRounds[0];
    app.interviewDetails = {
      scheduledAt: nextRound.scheduledAt,
      mode: nextRound.mode || 'VIDEO',
      meetingLink: nextRound.meetingLink || '',
      location: nextRound.location || '',
      notes: nextRound.notes || ''
    };
  } else {
    app.interviewDetails = {
      scheduledAt: null,
      mode: '',
      meetingLink: '',
      location: '',
      notes: ''
    };
  }
};

const resolveAssessmentProgressForCandidate = async ({
  linkedAssessments,
  candidateId
}) => {
  const examIds = Array.isArray(linkedAssessments?.examIds)
    ? linkedAssessments.examIds.map(String).filter(Boolean)
    : [];
  const codingProblemIds = Array.isArray(linkedAssessments?.codingProblemIds)
    ? linkedAssessments.codingProblemIds.map(String).filter(Boolean)
    : [];
  const instructions = linkedAssessments?.instructions || '';

  if (examIds.length === 0 && codingProblemIds.length === 0) {
    return { exams: [], codingProblems: [], instructions };
  }

  const [exams, examEvals, codingProblems, codingSubs] = await Promise.all([
    examIds.length > 0
      ? Exam.find({ _id: { $in: examIds } })
          .select('_id title durationMinutes passingPercentage scope status')
          .lean()
      : [],
    examIds.length > 0 && candidateId
      ? ExamEvaluation.find({ userId: candidateId, examId: { $in: examIds } })
          .select('examId percentage passed publishedAt totalScore maxScore')
          .sort({ percentage: -1, publishedAt: -1 })
          .lean()
      : [],
    codingProblemIds.length > 0
      ? CodingProblem.find({ _id: { $in: codingProblemIds } })
          .select('_id slug title difficulty tags status')
          .lean()
      : [],
    codingProblemIds.length > 0 && candidateId
      ? CodingSubmission.find({ userId: candidateId, problemId: { $in: codingProblemIds } })
          .select('problemId verdict createdAt')
          .sort({ createdAt: -1 })
          .lean()
      : []
  ]);

  const evalByExam = new Map();
  for (const ev of examEvals) {
    const key = String(ev.examId);
    if (!evalByExam.has(key)) evalByExam.set(key, ev);
  }

  const subsByProblem = new Map();
  for (const sub of codingSubs) {
    const key = String(sub.problemId);
    if (!subsByProblem.has(key)) {
      subsByProblem.set(key, { count: 0, solved: false, bestVerdict: sub.verdict || null });
    }
    const row = subsByProblem.get(key);
    row.count += 1;
    if (sub.verdict === 'ACCEPTED') {
      row.solved = true;
      row.bestVerdict = 'ACCEPTED';
    }
  }

  return {
    instructions,
    exams: exams.map((exam) => {
      const ev = evalByExam.get(String(exam._id)) || null;
      return {
        id: String(exam._id),
        title: exam.title,
        durationMinutes: exam.durationMinutes,
        passingPercentage: exam.passingPercentage,
        completed: Boolean(ev),
        percentage: ev ? ev.percentage : null,
        passed: ev ? Boolean(ev.passed) : null,
        evaluatedAt: ev ? ev.publishedAt : null
      };
    }),
    codingProblems: codingProblems.map((prob) => {
      const st = subsByProblem.get(String(prob._id)) || {
        count: 0,
        solved: false,
        bestVerdict: null
      };
      return {
        id: String(prob._id),
        slug: prob.slug,
        title: prob.title,
        difficulty: prob.difficulty,
        tags: Array.isArray(prob.tags) ? prob.tags : [],
        solved: st.solved,
        submissionCount: st.count,
        bestVerdict: st.bestVerdict
      };
    })
  };
};

const STATUS_TO_PIPELINE_STAGE = Object.freeze({
  SUBMITTED: 'APPLICATION_RECEIVED',
  APPLIED: 'APPLICATION_RECEIVED',
  UNDER_REVIEW: 'SCREENING',
  ASSESSMENT: 'SCREENING',
  SHORTLISTED: 'SHORTLISTED',
  INTERVIEW: 'INTERVIEW',
  INTERVIEW_SCHEDULED: 'INTERVIEW',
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
  if (!candidate || ['SUSPENDED', 'DELETED', 'INACTIVE'].includes(candidate.status)) {
    throw createHttpError('Your account must be active to apply for opportunities', 403);
  }

  const opp = await JobOpportunity.findById(opportunityId).lean();
  if (!opp || opp.status !== 'PUBLISHED') {
    throw createHttpError('This opportunity is not open for applications', 400);
  }

  let org = null;
  if (opp.organizationId) {
    org = await RecruiterOrganization.findById(opp.organizationId).lean();
    if (
      !org ||
      org.verificationStatus !== 'VERIFIED' ||
      org.organizationStatus === 'SUSPENDED' ||
      org.organizationStatus === 'INACTIVE'
    ) {
      throw createHttpError('Recruiter organization is not active and verified for hiring', 403);
    }
  }

  const candidateCtx = await opportunityService.loadCandidateEligibilityContext(candidate._id, candidate);
  const elig = opportunityService.evaluateCandidateEligibility(opp, candidateCtx, new Date());
  if (!elig.eligible) {
    const isRestricted = elig.reasons.some((r) => /restricted/i.test(r));
    throw createHttpError(
      elig.reasons[0] || 'You do not meet the eligibility criteria for this opportunity',
      isRestricted ? 403 : 400
    );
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

  let resumeDoc = { source: 'NONE', resumeId: '', fileName: '', mimeType: '', url: '', sizeBytes: 0, uploadedAt: null };
  const rawResume = payload.resume && typeof payload.resume === 'object' ? payload.resume : {};
  const requestedSource = String(rawResume.source || (payload.resumeUrl ? 'LINK' : '')).toUpperCase();
  if (requestedSource === 'LINK' || (!requestedSource && payload.resumeUrl)) {
    const cleanUrl = safeHttpUrl(rawResume.url || payload.resumeUrl || '');
    if (!cleanUrl) {
      throw createHttpError('Resume URL must be a valid HTTP or HTTPS link', 400);
    }
    resumeDoc = {
      source: 'LINK',
      resumeId: '',
      fileName: String(rawResume.fileName || 'External Resume').trim().slice(0, 180),
      mimeType: '',
      url: cleanUrl,
      sizeBytes: 0,
      uploadedAt: new Date()
    };
  } else if (requestedSource === 'UPLOAD' || requestedSource === 'PROFILE') {
    const profileResume =
      candidate.careerProfile?.resume?.resumeId
        ? candidate.careerProfile.resume
        : (mongoose.connection.readyState === 1
            ? (await User.findById(candidate._id).select('careerProfile.resume').lean())?.careerProfile?.resume
            : null);
    const chosenId = String(rawResume.resumeId || profileResume?.resumeId || '').trim();
    if (chosenId) {
      resumeDoc = {
        source: requestedSource === 'UPLOAD' ? 'UPLOAD' : 'PROFILE',
        resumeId: chosenId.slice(0, 120),
        fileName: String(rawResume.fileName || profileResume?.fileName || 'resume.pdf').trim().slice(0, 180),
        mimeType: String(rawResume.mimeType || profileResume?.mimeType || 'application/pdf').trim().slice(0, 100),
        url: `/api/v1/recruitment/resumes/${encodeURIComponent(chosenId)}`,
        sizeBytes: Number(rawResume.sizeBytes || profileResume?.sizeBytes || 0) || 0,
        uploadedAt: rawResume.uploadedAt || profileResume?.uploadedAt || new Date()
      };
    }
  }

  const rawQual =
    payload.applicantQualifications && typeof payload.applicantQualifications === 'object'
      ? payload.applicantQualifications
      : {};
  const applicantQualifications = {
    highestQualification: String(rawQual.highestQualification || '').trim().slice(0, 140),
    experienceYears:
      rawQual.experienceYears !== undefined && rawQual.experienceYears !== null && rawQual.experienceYears !== ''
        ? Math.max(0, Math.min(60, Number(rawQual.experienceYears) || 0))
        : null,
    headline: String(rawQual.headline || snapshot?.headline || '').trim().slice(0, 180),
    portfolioUrl: safeHttpUrl(rawQual.portfolioUrl || ''),
    additionalNotes: String(rawQual.additionalNotes || '').trim().slice(0, 1000)
  };

  const appDoc = await runInTransaction(async (session) => {
    const opts = sessionOpts(session);
    const [created] = await JobApplication.create(
      [
        {
          opportunityId: opp._id,
          organizationId: org ? org._id : null,
          ownerInstitutionId: opp.ownerInstitutionId || null,
          candidateId: candidate._id,
          status: 'APPLIED',
          coverNote,
          resume: resumeDoc,
          applicantQualifications,
          careerPassportSnapshot: snapshot,
          statusHistory: [
            {
              status: 'APPLIED',
              changedBy: candidate._id,
              note: 'Application submitted via Career Passport',
              changedAt: new Date()
            }
          ]
        }
      ],
      opts
    );

    const existingPipe = org
      ? await RecruitmentPipeline.findOne({
          organizationId: org._id,
          opportunityId: opp._id,
          candidateId: candidate._id
        }).session(session)
      : null;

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
    } else if (org || opp.ownerInstitutionId) {
      await RecruitmentPipeline.create(
        [
          {
            organizationId: org ? org._id : null,
            ownerInstitutionId: opp.ownerInstitutionId || null,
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
          organizationId: org ? org._id : null,
          actorId: candidate._id,
          candidateId: candidate._id,
          opportunityId: opp._id,
          action: 'application.submitted',
          visibilityScope: org ? 'ORG_ONLY' : 'PLATFORM_ADMIN',
          summary: `${candidate.name} applied for "${opp.title}"`
        }
      ],
      opts
    );

    return created;
  });

  const orgRecruiters = org
    ? await RecruiterMembership.find({
        organizationId: org._id,
        status: 'ACTIVE'
      })
        .select('userId')
        .lean()
    : [];

  await Promise.all([
    auditService.recordAuditEvent({
      actorId: candidate._id,
      action: 'recruitment.application.submitted',
      ipAddress,
      status: 'SUCCESS',
      metadata: {
        opportunityId: opp._id.toString(),
        organizationId: org ? org._id.toString() : null,
        ownerInstitutionId: opp.ownerInstitutionId ? opp.ownerInstitutionId.toString() : null,
        applicationId: appDoc._id.toString()
      }
    }),
    orgRecruiters.length > 0
      ? notificationService.createBulkNotifications({
          recipientIds: orgRecruiters.map((m) => m.userId),
          senderId: candidate._id,
          type: 'RECRUITMENT_APPLICATION_RECEIVED',
          title: `New application for ${opp.title}`,
          message: `${candidate.name} applied to ${opp.title} at ${org?.companyName || opp.companyName || 'SpaceOne'}.`,
          resourceType: 'application',
          resourceId: appDoc._id,
          actionUrl: '/recruiter/applications',
          dedupeKey: `app-new:${appDoc._id}`
        })
      : Promise.resolve()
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
      .select('-privateNotes')
      .populate(
        'opportunityId',
        'title slug companyName industry opportunityType location workMode status applicationDeadline companyLogo linkedAssessments'
      )
      .populate('organizationId', 'companyName slug logoUrl industry headquarters')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    JobApplication.countDocuments(filter)
  ]);

  const enriched = await Promise.all(
    applications.map(async (app) => {
      const la = app.opportunityId?.linkedAssessments;
      const hasLinked =
        (Array.isArray(la?.examIds) && la.examIds.length > 0) ||
        (Array.isArray(la?.codingProblemIds) && la.codingProblemIds.length > 0);
      const linkedAssessmentSummary = hasLinked
        ? await resolveAssessmentProgressForCandidate({
            linkedAssessments: la,
            candidateId
          })
        : null;

      const oppSummary = app.opportunityId ? { ...app.opportunityId } : null;
      if (oppSummary) {
        delete oppSummary.linkedAssessments;
      }

      const safe = {
        id: app._id,
        status: app.status,
        coverNote: app.coverNote,
        resume: app.resume || null,
        applicantQualifications: app.applicantQualifications || null,
        statusHistory: (app.statusHistory || []).map((h) => ({
          status: h.status,
          note: h.note,
          changedAt: h.changedAt
        })),
        interviewDetails: app.interviewDetails || null,
        interviews: Array.isArray(app.interviews) ? app.interviews : [],
        linkedAssessments: linkedAssessmentSummary,
        withdrawnAt: app.withdrawnAt,
        createdAt: app.createdAt,
        updatedAt: app.updatedAt,
        opportunity: oppSummary,
        organization: app.organizationId || null
      };
      delete safe.privateNotes;
      return safe;
    })
  );

  // Never include internal pipeline/recruiter privateNotes for students/candidates
  return {
    applications: enriched,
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

const listOrganizationApplications = async ({
  recruitmentScope = null,
  organizationId = null,
  query = {},
  actor = null
}) => {
  const page = Math.max(parseInt(query.page, 10) || 1, 1);
  const limit = Math.min(Math.max(parseInt(query.limit, 10) || 20, 1), 100);
  const skip = (page - 1) * limit;

  const scope = recruitmentScope || {
    mode: 'RECRUITER_ORG_SCOPED',
    role: RECRUITER_ROLES.RECRUITER_ADMIN,
    organizationId
  };

  let oppIdsFilter = null;
  if (
    scope.mode === 'INSTITUTION_SCOPED' ||
    (scope.mode === 'RECRUITER_ORG_SCOPED' &&
      (scope.role === RECRUITER_ROLES.RECRUITER ||
        scope.role === RECRUITER_ROLES.EMPLOYER_RECRUITER))
  ) {
    const oppQuery = opportunityService.buildScopeFilter(scope, actor, {
      onlyOwnedIfRecruiter: true
    });
    const scopedOpps = await JobOpportunity.find(oppQuery).select('_id').lean();
    oppIdsFilter = scopedOpps.map((o) => o._id);
  }

  const filter = {};
  if (scope.mode === 'INSTITUTION_SCOPED') {
    const instIds = scope.activeInstitutionId
      ? [scope.activeInstitutionId]
      : scope.authorizedInstitutionIds || [];
    const instStudentIds =
      instIds.length > 0
        ? await InstitutionMembership.find({
            institutionId: { $in: instIds },
            status: 'ACTIVE'
          }).distinct('userId')
        : [];
    filter.candidateId = { $in: instStudentIds };
  }
  if (scope.mode === 'RECRUITER_ORG_SCOPED' && scope.organizationId) {
    filter.organizationId = scope.organizationId;
  }
  if (oppIdsFilter !== null) {
    if (query.opportunityId && mongoose.isValidObjectId(query.opportunityId)) {
      const allowed = oppIdsFilter.some((id) => String(id) === String(query.opportunityId));
      if (!allowed) {
        throw createHttpError('Forbidden: opportunity is outside your applicant viewing scope', 403);
      }
      filter.opportunityId = query.opportunityId;
    } else {
      filter.opportunityId = { $in: oppIdsFilter };
    }
  } else if (query.opportunityId && mongoose.isValidObjectId(query.opportunityId)) {
    if (scope.mode === 'RECRUITER_ORG_SCOPED' && scope.organizationId) {
      const targetOpp = await JobOpportunity.findById(query.opportunityId)
        .select('organizationId')
        .lean();
      if (!targetOpp || String(targetOpp.organizationId) !== String(scope.organizationId)) {
        throw createHttpError('Forbidden: opportunity is outside your organization', 403);
      }
    }
    filter.opportunityId = query.opportunityId;
  }

  if (query.status && APPLICATION_STATUSES.includes(query.status)) {
    filter.status = query.status;
  }

  const [rows, total] = await Promise.all([
    JobApplication.find(filter)
      .populate('opportunityId', 'title opportunityType workMode location')
      .populate('candidateId', 'name avatarUrl careerProfile.headline careerProfile.skills careerProfile.graduationYear')
      .populate('privateNotes.authorId', 'name email')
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
      resume: r.resume || null,
      applicantQualifications: r.applicantQualifications || null,
      careerPassportSnapshot: r.careerPassportSnapshot,
      statusHistory: r.statusHistory,
      interviewDetails: r.interviewDetails,
      interviews: r.interviews || [],
      privateNotes: r.privateNotes || [],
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
  recruitmentScope = null,
  organizationId = null,
  applicationId,
  payload = {},
  actor,
  ipAddress = ''
}) => {
  if (!mongoose.isValidObjectId(applicationId)) {
    throw createHttpError('Invalid application ID', 400);
  }

  const nextStatus = typeof payload.status === 'string' ? payload.status.trim().toUpperCase() : '';
  if (
    ![
      'APPLIED',
      'UNDER_REVIEW',
      'SHORTLISTED',
      'ASSESSMENT',
      'INTERVIEW',
      'INTERVIEW_SCHEDULED',
      'SELECTED',
      'REJECTED'
    ].includes(nextStatus)
  ) {
    throw createHttpError('Invalid target application status', 400);
  }

  const app = await JobApplication.findById(applicationId);
  if (!app) {
    throw createHttpError('Application not found', 404);
  }

  const oppDoc = await JobOpportunity.findById(app.opportunityId).lean();
  const scope = recruitmentScope || {
    mode: 'RECRUITER_ORG_SCOPED',
    role: RECRUITER_ROLES.RECRUITER_ADMIN,
    organizationId
  };
  opportunityService.assertOpportunityScopeAccess({
    opp: oppDoc,
    recruitmentScope: scope,
    actor,
    requireManage: true
  });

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

  if (typeof payload.privateNote === 'string' && payload.privateNote.trim()) {
    app.privateNotes.push({
      authorId: actor._id,
      note: payload.privateNote.trim().slice(0, 1500),
      createdAt: new Date()
    });
  }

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

  const effectiveOrgId = app.organizationId || organizationId || null;
  const mappedStage = STATUS_TO_PIPELINE_STAGE[nextStatus];
  if (mappedStage && effectiveOrgId) {
    const pipe = await RecruitmentPipeline.findOne({
      organizationId: effectiveOrgId,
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

  const org = effectiveOrgId
    ? await RecruiterOrganization.findById(effectiveOrgId).select('companyName').lean()
    : null;

  const hasLinkedAssessments =
    nextStatus === 'ASSESSMENT' &&
    ((Array.isArray(oppDoc?.linkedAssessments?.examIds) &&
      oppDoc.linkedAssessments.examIds.length > 0) ||
      (Array.isArray(oppDoc?.linkedAssessments?.codingProblemIds) &&
        oppDoc.linkedAssessments.codingProblemIds.length > 0));

  await Promise.all([
    RecruitmentActivity.create({
      organizationId: effectiveOrgId,
      actorId: actor._id,
      candidateId: app.candidateId,
      opportunityId: app.opportunityId,
      action: `application.status.${nextStatus.toLowerCase()}`,
      visibilityScope: effectiveOrgId ? 'ORG_ONLY' : 'PLATFORM_ADMIN',
      summary: `${actor.name} updated application for "${oppDoc?.title || 'Opportunity'}" to ${nextStatus}`
    }),
    auditService.recordAuditEvent({
      actorId: actor._id,
      actorRole: actor.platformRole,
      targetUserId: app.candidateId,
      institutionId: oppDoc?.ownerInstitutionId || null,
      targetEntityType: 'JobApplication',
      targetEntityId: app._id.toString(),
      action: 'recruitment.application.status_updated',
      ipAddress,
      status: 'SUCCESS',
      metadata: {
        organizationId: effectiveOrgId ? String(effectiveOrgId) : null,
        applicationId: app._id.toString(),
        status: nextStatus
      }
    }),
    notificationService.createBulkNotifications({
      recipientIds: [app.candidateId],
      senderId: actor._id,
      type: 'RECRUITMENT_APPLICATION_STATUS',
      title: `Application Update: ${oppDoc?.title || 'Opportunity'}`,
      message: `${org?.companyName || oppDoc?.companyName || 'Recruiter'} updated your application status to ${nextStatus.replace(/_/g, ' ')}.`,
      resourceType: 'application',
      resourceId: app._id,
      actionUrl: '/careers/applications',
      dedupeKey: `app-stat:${app._id}:${app.statusHistory.length}`
    }),
    hasLinkedAssessments
      ? notificationService.createBulkNotifications({
          recipientIds: [app.candidateId],
          senderId: actor._id,
          type: 'RECRUITMENT_ASSESSMENT_ASSIGNED',
          title: `Assessment Ready: ${oppDoc?.title || 'Opportunity'}`,
          message: `${org?.companyName || oppDoc?.companyName || 'Recruiter'} moved your application to the Assessment stage. Open My Applications to launch linked challenges.`,
          resourceType: 'application',
          resourceId: app._id,
          actionUrl: '/careers/applications',
          dedupeKey: `app-assess:${app._id}:${app.statusHistory.length}`
        })
      : Promise.resolve()
  ]);

  return app.toObject();
};

const loadScopedApplicationForManage = async ({
  recruitmentScope = null,
  organizationId = null,
  applicationId,
  actor,
  requireManage = true
}) => {
  if (!mongoose.isValidObjectId(applicationId)) {
    throw createHttpError('Invalid application ID', 400);
  }
  const app = await JobApplication.findById(applicationId);
  if (!app) {
    throw createHttpError('Application not found', 404);
  }
  const oppDoc = await JobOpportunity.findById(app.opportunityId).lean();
  const scope = recruitmentScope || {
    mode: 'RECRUITER_ORG_SCOPED',
    role: RECRUITER_ROLES.EMPLOYER_ADMIN,
    organizationId
  };
  opportunityService.assertOpportunityScopeAccess({
    opp: oppDoc,
    recruitmentScope: scope,
    actor,
    requireManage
  });
  return { app, oppDoc, scope };
};

const scheduleInterview = async ({
  recruitmentScope = null,
  organizationId = null,
  applicationId,
  payload = {},
  actor,
  ipAddress = ''
}) => {
  const { app, oppDoc } = await loadScopedApplicationForManage({
    recruitmentScope,
    organizationId,
    applicationId,
    actor,
    requireManage: true
  });

  if (['WITHDRAWN', 'REJECTED', 'SELECTED'].includes(app.status)) {
    throw createHttpError(`Cannot schedule an interview for an application in ${app.status} status`, 400);
  }

  const scheduledDate = payload.scheduledAt ? new Date(payload.scheduledAt) : null;
  if (!scheduledDate || Number.isNaN(scheduledDate.getTime())) {
    throw createHttpError('Valid scheduledAt date/time is required', 400);
  }

  const nextRoundNumber = (app.interviews?.length || 0) + 1;
  const roundName =
    String(payload.roundName || `Interview Round ${nextRoundNumber}`).trim().slice(0, 120) ||
    `Interview Round ${nextRoundNumber}`;
  const rawDuration = Number(payload.durationMinutes);
  const durationMinutes =
    Number.isFinite(rawDuration) && rawDuration >= 15 && rawDuration <= 480
      ? Math.round(rawDuration)
      : 45;
  const mode = INTERVIEW_MODES.includes(String(payload.mode || '').toUpperCase())
    ? String(payload.mode).toUpperCase()
    : 'VIDEO';
  const meetingLink = validateAndSanitizeMeetingLink(payload.meetingLink);
  const location = String(payload.location || '').trim().slice(0, 200);
  const notes = String(payload.notes || '').trim().slice(0, 800);
  const interviewers = sanitizeInterviewers(payload.interviewers);

  app.interviews.push({
    roundNumber: nextRoundNumber,
    roundName,
    scheduledAt: scheduledDate,
    durationMinutes,
    mode,
    meetingLink,
    location,
    interviewers,
    notes,
    status: 'SCHEDULED',
    scheduledBy: actor._id
  });

  app.status = 'INTERVIEW_SCHEDULED';
  app.statusHistory.push({
    status: 'INTERVIEW_SCHEDULED',
    changedBy: actor._id,
    note: `${roundName} scheduled for ${scheduledDate.toUTCString()}`,
    changedAt: new Date()
  });
  syncLatestInterviewDetails(app);
  await app.save();

  const effectiveOrgId = app.organizationId || organizationId || null;
  const pipe = effectiveOrgId
    ? await RecruitmentPipeline.findOne({
        organizationId: effectiveOrgId,
        opportunityId: app.opportunityId,
        candidateId: app.candidateId
      })
    : null;
  if (pipe && pipe.stage !== 'INTERVIEW') {
    const fromStage = pipe.stage;
    pipe.stage = 'INTERVIEW';
    pipe.stageHistory.push({
      fromStage,
      toStage: 'INTERVIEW',
      changedBy: actor._id,
      reason: `${roundName} scheduled`,
      changedAt: new Date()
    });
    await pipe.save();
  }

  const createdRound = app.interviews[app.interviews.length - 1];
  const roundId = String(createdRound._id);

  await Promise.all([
    RecruitmentActivity.create({
      organizationId: effectiveOrgId,
      actorId: actor._id,
      candidateId: app.candidateId,
      opportunityId: app.opportunityId,
      action: 'interview.scheduled',
      visibilityScope: effectiveOrgId ? 'ORG_ONLY' : 'PLATFORM_ADMIN',
      summary: `${actor.name} scheduled "${roundName}" for "${oppDoc?.title || 'Opportunity'}"`
    }),
    auditService.recordAuditEvent({
      actorId: actor._id,
      actorRole: actor.platformRole,
      targetUserId: app.candidateId,
      institutionId: oppDoc?.ownerInstitutionId || null,
      targetEntityType: 'JobApplication',
      targetEntityId: app._id.toString(),
      action: 'recruitment.interview.scheduled',
      ipAddress,
      status: 'SUCCESS',
      metadata: { applicationId: app._id.toString(), interviewId: roundId, roundName, mode }
    }),
    notificationService.createBulkNotifications({
      recipientIds: [app.candidateId],
      senderId: actor._id,
      type: 'RECRUITMENT_INTERVIEW_SCHEDULED',
      title: `Interview Scheduled: ${oppDoc?.title || 'Opportunity'}`,
      message: `${roundName} (${mode}) is scheduled for ${scheduledDate.toUTCString()}.`,
      resourceType: 'interview',
      resourceId: createdRound._id,
      actionUrl: '/careers/applications',
      dedupeKey: `iv-sched:${app._id}:${roundId}`
    })
  ]);

  return { application: app.toObject(), interview: createdRound };
};

const rescheduleInterview = async ({
  recruitmentScope = null,
  organizationId = null,
  applicationId,
  interviewId,
  payload = {},
  actor,
  ipAddress = ''
}) => {
  if (!mongoose.isValidObjectId(interviewId)) {
    throw createHttpError('Invalid interview ID', 400);
  }
  const { app, oppDoc } = await loadScopedApplicationForManage({
    recruitmentScope,
    organizationId,
    applicationId,
    actor,
    requireManage: true
  });

  const round = app.interviews.id(interviewId);
  if (!round) {
    throw createHttpError('Interview round not found', 404);
  }
  if (['CANCELLED', 'COMPLETED'].includes(round.status)) {
    throw createHttpError(`Cannot reschedule an interview that is already ${round.status}`, 400);
  }

  if (payload.scheduledAt !== undefined) {
    const nextDate = new Date(payload.scheduledAt);
    if (Number.isNaN(nextDate.getTime())) {
      throw createHttpError('Valid scheduledAt date/time is required', 400);
    }
    round.scheduledAt = nextDate;
  }
  if (payload.roundName !== undefined && String(payload.roundName).trim()) {
    round.roundName = String(payload.roundName).trim().slice(0, 120);
  }
  if (payload.durationMinutes !== undefined) {
    const d = Number(payload.durationMinutes);
    if (Number.isFinite(d) && d >= 15 && d <= 480) round.durationMinutes = Math.round(d);
  }
  if (payload.mode !== undefined && INTERVIEW_MODES.includes(String(payload.mode).toUpperCase())) {
    round.mode = String(payload.mode).toUpperCase();
  }
  if (payload.meetingLink !== undefined) {
    round.meetingLink = validateAndSanitizeMeetingLink(payload.meetingLink);
  }
  if (payload.location !== undefined) {
    round.location = String(payload.location || '').trim().slice(0, 200);
  }
  if (payload.notes !== undefined) {
    round.notes = String(payload.notes || '').trim().slice(0, 800);
  }
  if (payload.interviewers !== undefined) {
    round.interviewers = sanitizeInterviewers(payload.interviewers);
  }

  round.status = 'RESCHEDULED';
  round.updatedAt = new Date();
  syncLatestInterviewDetails(app);
  app.statusHistory.push({
    status: app.status,
    changedBy: actor._id,
    note: `${round.roundName} rescheduled to ${new Date(round.scheduledAt).toUTCString()}`,
    changedAt: new Date()
  });
  await app.save();

  const effectiveOrgId = app.organizationId || organizationId || null;
  await Promise.all([
    auditService.recordAuditEvent({
      actorId: actor._id,
      actorRole: actor.platformRole,
      targetUserId: app.candidateId,
      institutionId: oppDoc?.ownerInstitutionId || null,
      targetEntityType: 'JobApplication',
      targetEntityId: app._id.toString(),
      action: 'recruitment.interview.rescheduled',
      ipAddress,
      status: 'SUCCESS',
      metadata: { applicationId: app._id.toString(), interviewId: String(round._id) }
    }),
    notificationService.createBulkNotifications({
      recipientIds: [app.candidateId],
      senderId: actor._id,
      type: 'RECRUITMENT_INTERVIEW_RESCHEDULED',
      title: `Interview Rescheduled: ${oppDoc?.title || 'Opportunity'}`,
      message: `${round.roundName} has been rescheduled to ${new Date(round.scheduledAt).toUTCString()}.`,
      resourceType: 'interview',
      resourceId: round._id,
      actionUrl: '/careers/applications',
      dedupeKey: `iv-resched:${app._id}:${round._id}:${new Date(round.updatedAt).getTime()}`
    })
  ]);

  return { application: app.toObject(), interview: round };
};

const cancelInterview = async ({
  recruitmentScope = null,
  organizationId = null,
  applicationId,
  interviewId,
  reason = '',
  actor,
  ipAddress = ''
}) => {
  if (!mongoose.isValidObjectId(interviewId)) {
    throw createHttpError('Invalid interview ID', 400);
  }
  const { app, oppDoc } = await loadScopedApplicationForManage({
    recruitmentScope,
    organizationId,
    applicationId,
    actor,
    requireManage: true
  });

  const round = app.interviews.id(interviewId);
  if (!round) {
    throw createHttpError('Interview round not found', 404);
  }
  if (['CANCELLED', 'COMPLETED'].includes(round.status)) {
    throw createHttpError(`Interview round is already ${round.status}`, 400);
  }

  round.status = 'CANCELLED';
  round.cancelReason = String(reason || '').trim().slice(0, 400);
  round.updatedAt = new Date();
  syncLatestInterviewDetails(app);
  app.statusHistory.push({
    status: app.status,
    changedBy: actor._id,
    note: `${round.roundName} cancelled${round.cancelReason ? `: ${round.cancelReason}` : ''}`,
    changedAt: new Date()
  });
  await app.save();

  await Promise.all([
    auditService.recordAuditEvent({
      actorId: actor._id,
      actorRole: actor.platformRole,
      targetUserId: app.candidateId,
      institutionId: oppDoc?.ownerInstitutionId || null,
      targetEntityType: 'JobApplication',
      targetEntityId: app._id.toString(),
      action: 'recruitment.interview.cancelled',
      ipAddress,
      status: 'SUCCESS',
      metadata: { applicationId: app._id.toString(), interviewId: String(round._id) }
    }),
    notificationService.createBulkNotifications({
      recipientIds: [app.candidateId],
      senderId: actor._id,
      type: 'RECRUITMENT_INTERVIEW_CANCELLED',
      title: `Interview Cancelled: ${oppDoc?.title || 'Opportunity'}`,
      message: `${round.roundName} was cancelled${round.cancelReason ? ` (${round.cancelReason})` : ''}.`,
      resourceType: 'interview',
      resourceId: round._id,
      actionUrl: '/careers/applications',
      dedupeKey: `iv-cancel:${app._id}:${round._id}`
    })
  ]);

  return { application: app.toObject(), interview: round };
};

const completeInterview = async ({
  recruitmentScope = null,
  organizationId = null,
  applicationId,
  interviewId,
  notes = '',
  actor,
  ipAddress = ''
}) => {
  if (!mongoose.isValidObjectId(interviewId)) {
    throw createHttpError('Invalid interview ID', 400);
  }
  const { app, oppDoc } = await loadScopedApplicationForManage({
    recruitmentScope,
    organizationId,
    applicationId,
    actor,
    requireManage: true
  });

  const round = app.interviews.id(interviewId);
  if (!round) {
    throw createHttpError('Interview round not found', 404);
  }
  if (round.status === 'CANCELLED') {
    throw createHttpError('Cannot mark a cancelled interview as completed', 400);
  }

  round.status = 'COMPLETED';
  if (typeof notes === 'string' && notes.trim()) {
    round.notes = notes.trim().slice(0, 800);
  }
  round.updatedAt = new Date();
  syncLatestInterviewDetails(app);
  app.statusHistory.push({
    status: app.status,
    changedBy: actor._id,
    note: `${round.roundName} completed`,
    changedAt: new Date()
  });
  await app.save();

  await auditService.recordAuditEvent({
    actorId: actor._id,
    actorRole: actor.platformRole,
    targetUserId: app.candidateId,
    institutionId: oppDoc?.ownerInstitutionId || null,
    targetEntityType: 'JobApplication',
    targetEntityId: app._id.toString(),
    action: 'recruitment.interview.completed',
    ipAddress,
    status: 'SUCCESS',
    metadata: { applicationId: app._id.toString(), interviewId: String(round._id) }
  });

  return { application: app.toObject(), interview: round };
};

const getApplicationAssessments = async ({
  recruitmentScope = null,
  organizationId = null,
  applicationId,
  actor
}) => {
  const { app, oppDoc } = await loadScopedApplicationForManage({
    recruitmentScope,
    organizationId,
    applicationId,
    actor,
    requireManage: false
  });
  return resolveAssessmentProgressForCandidate({
    linkedAssessments: oppDoc?.linkedAssessments || {},
    candidateId: app.candidateId
  });
};

const addApplicationPrivateNote = async ({
  recruitmentScope = null,
  organizationId = null,
  applicationId,
  note,
  actor,
  ipAddress = ''
}) => {
  if (!mongoose.isValidObjectId(applicationId)) {
    throw createHttpError('Invalid application ID', 400);
  }
  const cleanNote = typeof note === 'string' ? note.trim() : '';
  if (!cleanNote) {
    throw createHttpError('Private note content is required', 400);
  }

  const app = await JobApplication.findById(applicationId);
  if (!app) {
    throw createHttpError('Application not found', 404);
  }

  const oppDoc = await JobOpportunity.findById(app.opportunityId).lean();
  const scope = recruitmentScope || {
    mode: 'RECRUITER_ORG_SCOPED',
    role: RECRUITER_ROLES.EMPLOYER_ADMIN,
    organizationId
  };
  opportunityService.assertOpportunityScopeAccess({
    opp: oppDoc,
    recruitmentScope: scope,
    actor,
    requireManage: true
  });

  app.privateNotes.push({
    authorId: actor._id,
    note: cleanNote.slice(0, 1500),
    createdAt: new Date()
  });
  await app.save();

  await auditService.recordAuditEvent({
    actorId: actor._id,
    actorRole: actor.platformRole,
    targetEntityType: 'JobApplication',
    targetEntityId: app._id.toString(),
    action: 'recruitment.application.note_added',
    ipAddress,
    status: 'SUCCESS',
    metadata: {
      organizationId: app.organizationId ? String(app.organizationId) : null,
      applicationId: app._id.toString()
    }
  });

  return {
    applicationId: app._id.toString(),
    privateNotes: app.privateNotes
  };
};

module.exports = {
  applyToOpportunity,
  listMyApplications,
  withdrawApplication,
  listOrganizationApplications,
  updateApplicationStatus,
  addApplicationPrivateNote,
  scheduleInterview,
  rescheduleInterview,
  cancelInterview,
  completeInterview,
  getApplicationAssessments
};
