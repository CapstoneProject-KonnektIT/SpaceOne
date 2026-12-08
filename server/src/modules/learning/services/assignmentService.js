const mongoose = require('mongoose');
const Assignment = require('../models/Assignment');
const AssignmentSubmission = require('../models/AssignmentSubmission');
const Course = require('../models/Course');
const Enrollment = require('../models/Enrollment');
const Institution = require('../../identity/models/Institution');
const InstitutionMembership = require('../../identity/models/InstitutionMembership');
const User = require('../../identity/models/User');
const departmentService = require('../../identity/services/departmentService');
const rbacService = require('../../rbac/rbacService');
const auditService = require('../../rbac/auditService');
const { PERMISSIONS } = require('../../rbac/permissions');
const {
  INSTITUTION_ROLES,
  PLATFORM_ROLES,
  isSuperAdminRole,
  isPlatformAdminRole,
  normalizeInstitutionRole,
  normalizePlatformRole
} = require('../../rbac/roles');
const { notificationService } = require('../../notifications');
const {
  assertCanReadLearningResource,
  isResourceInstructorOrOwner
} = require('../utils/learningAuth');

const VALID_SUBMISSION_TYPES = ['text', 'file_url', 'text_or_file', 'code_link'];
const VALID_AUDIENCE_MODES = ['ALL_ENROLLED', 'BATCH', 'SPECIFIC_STUDENTS'];

const createHttpError = (message, statusCode) => {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
};

const formatDueDateLabel = (dateVal) => {
  const d = new Date(dateVal);
  if (Number.isNaN(d.getTime())) return 'TBD';
  return d.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
};

const isValidHttpUrl = (value) => {
  if (typeof value !== 'string' || !value.trim()) return false;
  try {
    const parsed = new URL(value.trim());
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
};

const normalizeAttachments = (attachments) => {
  if (attachments === undefined || attachments === null) return [];
  if (!Array.isArray(attachments)) {
    throw createHttpError('attachments must be an array of { title, url } objects', 400);
  }
  if (attachments.length > 10) {
    throw createHttpError('At most 10 reference attachments are allowed per assignment', 400);
  }
  return attachments
    .filter((item) => item && typeof item.url === 'string' && item.url.trim().length > 0)
    .map((item) => {
      if (!isValidHttpUrl(item.url)) {
        throw createHttpError(`Invalid attachment URL: ${item.url}. Must start with http:// or https://`, 400);
      }
      return {
        title: String(item.title || item.url).trim().slice(0, 160),
        url: item.url.trim().slice(0, 1000)
      };
    });
};

/**
 * Centralized role & tenant authorization for assignment management actions.
 */
const assertAssignmentManagePermission = async (
  course,
  user,
  requiredPermission = PERMISSIONS.ASSIGNMENTS_CREATE
) => {
  if (!course) {
    throw createHttpError('Course not found', 404);
  }
  if (!user || !user._id) {
    throw createHttpError('Authentication required', 401);
  }
  if (user.status && user.status !== 'ACTIVE') {
    throw createHttpError('Forbidden: inactive or suspended accounts cannot manage assignments', 403);
  }

  // 1. PLATFORM_SUPER_ADMIN — complete platform-wide authority
  if (isSuperAdminRole(user.platformRole)) {
    return course;
  }

  // 2. PLATFORM_ADMIN — full platform permissions
  if (isPlatformAdminRole(user.platformRole)) {
    const allowed = await rbacService.hasPermission(user, requiredPermission);
    if (!allowed) {
      throw createHttpError(`Forbidden: missing required permission '${requiredPermission}'`, 403);
    }
    return course;
  }

  // 3. PLATFORM_SUPPORT — denied by default unless explicitly granted the exact permission
  if (normalizePlatformRole(user.platformRole) === PLATFORM_ROLES.PLATFORM_SUPPORT) {
    const explicitlyGranted = await rbacService.hasPermission(user, requiredPermission);
    if (!explicitlyGranted) {
      throw createHttpError(
        `Forbidden: Platform Support requires explicit '${requiredPermission}' permission`,
        403
      );
    }
    return course;
  }

  // 4. Institution-scoped courses
  if (course.scope === 'institution') {
    if (!course.institutionId) {
      throw createHttpError('Institution course is missing an institution reference', 400);
    }
    const instId = course.institutionId._id || course.institutionId;
    const membership = await rbacService.getActiveInstitutionMembership(user._id, instId);
    if (!membership) {
      throw createHttpError(
        'Forbidden: active membership in this institution is required to manage assignments',
        403
      );
    }

    const canonicalRole = normalizeInstitutionRole(membership.role);
    const hasPerm = await rbacService.hasPermission(user, requiredPermission, {
      institutionId: instId
    });
    if (!hasPerm) {
      throw createHttpError(
        `Forbidden: your institution role does not permit '${requiredPermission}'`,
        403
      );
    }

    // INSTITUTION_ADMIN and INSTITUTION_MODERATOR can manage assignments across their active institution
    if (
      canonicalRole === INSTITUTION_ROLES.INSTITUTION_ADMIN ||
      canonicalRole === INSTITUTION_ROLES.INSTITUTION_MODERATOR
    ) {
      return course;
    }

    // INSTITUTION_TEACHER must be the owner or co-instructor of the course
    if (canonicalRole === INSTITUTION_ROLES.INSTITUTION_TEACHER) {
      if (!isResourceInstructorOrOwner(course, user)) {
        throw createHttpError(
          'Forbidden: teachers can only manage assignments within courses they instruct',
          403
        );
      }
      return course;
    }

    throw createHttpError('Forbidden: insufficient role to manage institution assignments', 403);
  }

  // 5. Global courses — only verified instructors/owners of the course
  if (isResourceInstructorOrOwner(course, user)) {
    const hasInstructorRole = await rbacService.hasAnyActiveInstitutionRole(user._id, [
      INSTITUTION_ROLES.INSTITUTION_TEACHER,
      INSTITUTION_ROLES.INSTITUTION_ADMIN
    ]);
    if (hasInstructorRole) {
      return course;
    }
  }

  throw createHttpError('Forbidden: you do not have permission to manage assignments for this course', 403);
};

/**
 * Determine if a user can manage assignments for a course (non-throwing boolean helper).
 */
const canManageCourseAssignments = async (course, user, permission = PERMISSIONS.ASSIGNMENTS_MANAGE) => {
  try {
    await assertAssignmentManagePermission(course, user, permission);
    return true;
  } catch {
    return false;
  }
};

/**
 * Compute all eligible student records for a given course.
 * For institution-scoped courses: active/completed enrollments INTERSECTED with ACTIVE STUDENT institution memberships.
 * For global courses: active/completed enrollments excluding course owner/instructors.
 */
const getEligibleStudentsForCourse = async (course) => {
  const enrollments = await Enrollment.find({
    courseId: course._id,
    status: { $in: ['active', 'completed'] }
  })
    .populate('userId', 'name email status')
    .lean();

  if (enrollments.length === 0) {
    return [];
  }

  const instructorIds = new Set(
    [
      course.ownerId?._id ? course.ownerId._id.toString() : course.ownerId?.toString(),
      ...(Array.isArray(course.instructors)
        ? course.instructors.map((i) => (i?._id ? i._id.toString() : i?.toString()))
        : [])
    ].filter(Boolean)
  );

  let membershipMap = null;
  if (course.scope === 'institution' && course.institutionId) {
    const instId = course.institutionId._id || course.institutionId;
    const memberships = await InstitutionMembership.find({
      institutionId: instId,
      status: 'ACTIVE',
      role: 'STUDENT'
    }).lean();
    membershipMap = new Map(memberships.map((m) => [m.userId.toString(), m]));
  }

  const eligible = [];
  for (const enr of enrollments) {
    const u = enr.userId;
    if (!u || !u._id) continue;
    if (u.status && u.status !== 'ACTIVE') continue;

    const uid = u._id.toString();
    if (instructorIds.has(uid)) continue;

    if (membershipMap) {
      const mem = membershipMap.get(uid);
      if (!mem) continue;
      eligible.push({
        userId: uid,
        name: u.name || '',
        email: u.email || '',
        batch: (enr.batch || mem.batch || '').trim()
      });
    } else {
      eligible.push({
        userId: uid,
        name: u.name || '',
        email: u.email || '',
        batch: (enr.batch || '').trim()
      });
    }
  }

  return eligible;
};

/**
 * Validate and normalize targetAudience against the course's eligible students.
 */
const validateAndNormalizeTargetAudience = async (rawAudience, course) => {
  if (!rawAudience || typeof rawAudience !== 'object') {
    return { mode: 'ALL_ENROLLED', batchName: '', studentIds: [] };
  }

  const mode = String(rawAudience.mode || 'ALL_ENROLLED').toUpperCase();
  if (!VALID_AUDIENCE_MODES.includes(mode)) {
    throw createHttpError(
      `Invalid targetAudience.mode. Must be one of: ${VALID_AUDIENCE_MODES.join(', ')}`,
      400
    );
  }

  if (mode === 'ALL_ENROLLED') {
    return { mode: 'ALL_ENROLLED', batchName: '', studentIds: [] };
  }

  if (mode === 'BATCH') {
    const batchName = String(rawAudience.batchName || '').trim();
    if (!batchName) {
      throw createHttpError('targetAudience.batchName is required when targeting a class/batch', 400);
    }
    return { mode: 'BATCH', batchName: batchName.slice(0, 100), studentIds: [] };
  }

  // SPECIFIC_STUDENTS
  const rawIds = Array.isArray(rawAudience.studentIds) ? rawAudience.studentIds : [];
  const normalizedIds = [
    ...new Set(
      rawIds
        .map((id) => (id && id._id ? id._id.toString() : String(id || '').trim()))
        .filter(Boolean)
    )
  ];

  if (normalizedIds.length === 0) {
    throw createHttpError(
      'At least one student must be selected when targetAudience.mode is SPECIFIC_STUDENTS',
      400
    );
  }

  for (const id of normalizedIds) {
    if (!mongoose.isValidObjectId(id)) {
      throw createHttpError(`Invalid student ID in target audience: ${id}`, 400);
    }
  }

  const eligible = await getEligibleStudentsForCourse(course);
  const eligibleSet = new Set(eligible.map((s) => s.userId));
  const invalidIds = normalizedIds.filter((id) => !eligibleSet.has(id));
  if (invalidIds.length > 0) {
    throw createHttpError(
      'One or more selected students are not eligible enrolled students in this course/institution',
      400
    );
  }

  return {
    mode: 'SPECIFIC_STUDENTS',
    batchName: '',
    studentIds: normalizedIds
  };
};

/**
 * Resolve the exact list of recipient student IDs for an assignment.
 */
const resolveTargetStudentIds = async (assignment, course) => {
  const eligible = await getEligibleStudentsForCourse(course);
  if (eligible.length === 0) return [];

  const audience = assignment.targetAudience || { mode: 'ALL_ENROLLED' };
  const mode = audience.mode || 'ALL_ENROLLED';

  if (mode === 'ALL_ENROLLED') {
    return eligible.map((s) => s.userId);
  }

  if (mode === 'BATCH') {
    const targetBatch = String(audience.batchName || '').trim().toLowerCase();
    if (!targetBatch) return [];
    return eligible
      .filter((s) => s.batch && s.batch.toLowerCase() === targetBatch)
      .map((s) => s.userId);
  }

  if (mode === 'SPECIFIC_STUDENTS') {
    const selectedSet = new Set(
      (audience.studentIds || []).map((id) => (id._id ? id._id.toString() : id.toString()))
    );
    return eligible.filter((s) => selectedSet.has(s.userId)).map((s) => s.userId);
  }

  return [];
};

/**
 * Check whether a specific student is within the assignment's target audience.
 */
const isUserTargetedByAssignment = async (assignment, course, user) => {
  if (!user || !user._id) return false;
  const uid = user._id.toString();

  // Institution membership isolation
  if (course.scope === 'institution' && course.institutionId) {
    const instId = course.institutionId._id || course.institutionId;
    const mem = await rbacService.getActiveInstitutionMembership(user._id, instId);
    if (!mem) return false;
  }

  const audience = assignment.targetAudience || { mode: 'ALL_ENROLLED' };
  if (audience.mode === 'ALL_ENROLLED' || !audience.mode) {
    return true;
  }

  if (audience.mode === 'SPECIFIC_STUDENTS') {
    return (audience.studentIds || []).some(
      (id) => (id._id ? id._id.toString() : id.toString()) === uid
    );
  }

  if (audience.mode === 'BATCH') {
    const targetBatch = String(audience.batchName || '').trim().toLowerCase();
    if (!targetBatch) return false;

    const [enr, mem] = await Promise.all([
      Enrollment.findOne({
        courseId: course._id,
        userId: user._id,
        status: { $in: ['active', 'completed'] }
      }).lean(),
      course.scope === 'institution' && course.institutionId
        ? rbacService.getActiveInstitutionMembership(
            user._id,
            course.institutionId._id || course.institutionId
          )
        : null
    ]);

    const userBatch = String(enr?.batch || mem?.batch || '').trim().toLowerCase();
    return Boolean(userBatch && userBatch === targetBatch);
  }

  return false;
};

/**
 * Build and dispatch idempotent student notifications for assignment lifecycle events.
 * On failure, records `notificationState.pendingRetry = true` so callers can safely retry
 * without losing or duplicating notifications.
 */
const dispatchAssignmentNotifications = async ({
  assignment,
  course,
  actor,
  type,
  title,
  message,
  dedupeKey,
  metadata = {},
  persistState = true
}) => {
  const recipientIds = await resolveTargetStudentIds(assignment, course);
  const actionUrl = `/assignments/${assignment._id.toString()}`;
  const payload = {
    recipientIds,
    senderId: actor?._id || null,
    institutionId: course.institutionId?._id || course.institutionId || null,
    type,
    title,
    message,
    resourceType: 'assignment',
    resourceId: assignment._id,
    actionUrl,
    dedupeKey,
    metadata: {
      assignmentId: assignment._id.toString(),
      assignmentTitle: assignment.title,
      courseId: course._id.toString(),
      courseTitle: course.title,
      creatorName: actor?.name || 'Instructor',
      dueAt: assignment.dueAt ? new Date(assignment.dueAt).toISOString() : null,
      ...metadata
    }
  };

  try {
    const summary = await notificationService.createBulkNotifications(payload);
    if (persistState) {
      await Assignment.updateOne(
        { _id: assignment._id },
        {
          $set: {
            notificationState: {
              lastEvent: type,
              lastNotifiedAt: new Date(),
              notifiedCount: summary.createdCount,
              pendingRetry: false,
              lastError: '',
              pendingPayload: null
            }
          }
        }
      );
    }
    return summary;
  } catch (err) {
    if (persistState) {
      await Assignment.updateOne(
        { _id: assignment._id },
        {
          $set: {
            notificationState: {
              lastEvent: type,
              lastNotifiedAt: assignment.notificationState?.lastNotifiedAt || null,
              notifiedCount: assignment.notificationState?.notifiedCount || 0,
              pendingRetry: true,
              lastError: String(err.message || 'Notification dispatch failed').slice(0, 300),
              pendingPayload: payload
            }
          }
        }
      ).catch(() => {});
    }
    return { recipientCount: recipientIds.length, createdCount: 0, skippedCount: 0, pendingRetry: true };
  }
};

const validateAssignmentFields = ({
  title,
  instructions,
  dueAt,
  maxScore,
  passingScore,
  submissionType,
  status,
  requireFutureDueDate = false
}) => {
  if (!title || typeof title !== 'string' || !title.trim()) {
    throw createHttpError('Assignment title is required', 400);
  }
  if (!instructions || typeof instructions !== 'string' || !instructions.trim()) {
    throw createHttpError('Assignment instructions are required', 400);
  }
  const parsedDue = new Date(dueAt);
  if (!dueAt || Number.isNaN(parsedDue.getTime())) {
    throw createHttpError('A valid due date and time (dueAt) is required', 400);
  }
  if (requireFutureDueDate && parsedDue.getTime() <= Date.now()) {
    throw createHttpError('Cannot publish an assignment with a due date in the past', 400);
  }

  const numericMax = maxScore === undefined || maxScore === null || maxScore === '' ? 100 : Number(maxScore);
  if (!Number.isFinite(numericMax) || numericMax < 1) {
    throw createHttpError('Maximum marks (maxScore) must be a number of at least 1', 400);
  }

  let numericPassing = null;
  if (passingScore !== undefined && passingScore !== null && passingScore !== '') {
    numericPassing = Number(passingScore);
    if (!Number.isFinite(numericPassing) || numericPassing < 0 || numericPassing > numericMax) {
      throw createHttpError(
        `Passing marks must be between 0 and maximum marks (${numericMax})`,
        400
      );
    }
  }

  const safeSubmissionType = submissionType || 'text_or_file';
  if (!VALID_SUBMISSION_TYPES.includes(safeSubmissionType)) {
    throw createHttpError(
      `submissionType must be one of: ${VALID_SUBMISSION_TYPES.join(', ')}`,
      400
    );
  }

  if (status && !['draft', 'published'].includes(status)) {
    throw createHttpError("Initial status must be 'draft' or 'published'", 400);
  }

  return {
    title: title.trim(),
    instructions: instructions.trim(),
    dueAt: parsedDue,
    maxScore: numericMax,
    passingScore: numericPassing,
    submissionType: safeSubmissionType
  };
};

/**
 * Create an assignment for a course (Draft or Published).
 */
const createAssignment = async (
  courseId,
  data,
  user,
  { defaultStatus = 'published', ipAddress = '' } = {}
) => {
  const resolvedCourseId = courseId || data.courseId;
  if (!resolvedCourseId || !mongoose.isValidObjectId(resolvedCourseId)) {
    throw createHttpError('A valid courseId is required', 400);
  }

  const course = await Course.findById(resolvedCourseId);
  if (!course) {
    throw createHttpError('Course not found', 404);
  }

  // Validate institution alignment if institutionId was explicitly provided
  if (data.institutionId) {
    if (!mongoose.isValidObjectId(data.institutionId)) {
      throw createHttpError('Invalid institutionId', 400);
    }
    const courseInstId = course.institutionId ? course.institutionId.toString() : null;
    if (course.scope !== 'institution' || courseInstId !== String(data.institutionId)) {
      throw createHttpError('Selected course does not belong to the specified institution', 400);
    }
  }

  const desiredStatus = data.status ? String(data.status).toLowerCase() : defaultStatus;
  if (!['draft', 'published'].includes(desiredStatus)) {
    throw createHttpError("Status must be 'draft' or 'published'", 400);
  }

  // Enforce RBAC: create permission (plus publish permission if publishing immediately)
  await assertAssignmentManagePermission(course, user, PERMISSIONS.ASSIGNMENTS_CREATE);
  if (desiredStatus === 'published') {
    await assertAssignmentManagePermission(course, user, PERMISSIONS.ASSIGNMENTS_PUBLISH);
  }

  const validated = validateAssignmentFields({
    title: data.title,
    instructions: data.instructions,
    dueAt: data.dueAt,
    maxScore: data.maxScore,
    passingScore: data.passingScore,
    submissionType: data.submissionType,
    status: desiredStatus,
    requireFutureDueDate: desiredStatus === 'published'
  });

  const attachments = normalizeAttachments(data.attachments);
  const targetAudience = await validateAndNormalizeTargetAudience(data.targetAudience, course);

  let resolvedDepartmentId = course.scope === 'institution' ? course.departmentId || null : null;
  if (data.departmentId !== undefined) {
    if (!data.departmentId) {
      resolvedDepartmentId = null;
    } else {
      await departmentService.assertDepartmentInInstitution(
        data.departmentId,
        course.scope === 'institution' ? course.institutionId : null
      );
      resolvedDepartmentId = data.departmentId;
    }
  }

  const assignment = await Assignment.create({
    courseId: course._id,
    institutionId: course.scope === 'institution' ? course.institutionId : null,
    departmentId: resolvedDepartmentId,
    scope: course.scope || 'global',
    createdBy: user._id,
    updatedBy: user._id,
    title: validated.title,
    description: typeof data.description === 'string' ? data.description.trim().slice(0, 2000) : '',
    instructions: validated.instructions,
    dueAt: validated.dueAt,
    maxScore: validated.maxScore,
    passingScore: validated.passingScore,
    submissionType: validated.submissionType,
    attachments,
    status: desiredStatus,
    publishedAt: desiredStatus === 'published' ? new Date() : null,
    targetAudience
  });

  let notificationSummary = { recipientCount: 0, createdCount: 0, skippedCount: 0 };
  if (desiredStatus === 'published') {
    notificationSummary = await dispatchAssignmentNotifications({
      assignment,
      course,
      actor: user,
      type: 'ASSIGNMENT_PUBLISHED',
      title: `New Assignment: ${assignment.title}`,
      message: `${user.name || 'Your instructor'} published "${assignment.title}" in ${course.title}. Due ${formatDueDateLabel(assignment.dueAt)}.`,
      dedupeKey: `assignment:${assignment._id.toString()}:published`
    });
  }

  await auditService.recordAuditEvent({
    actorId: user._id,
    institutionId: assignment.institutionId || null,
    action: desiredStatus === 'published' ? 'learning.assignment.published' : 'learning.assignment.created',
    ipAddress,
    status: 'SUCCESS',
    metadata: {
      assignmentId: assignment._id.toString(),
      courseId: course._id.toString(),
      title: assignment.title,
      assignmentStatus: assignment.status,
      targetMode: assignment.targetAudience.mode,
      notifiedCount: notificationSummary.createdCount
    }
  });

  const fresh = await Assignment.findById(assignment._id)
    .populate('courseId', 'title slug scope institutionId')
    .populate('institutionId', 'name slug')
    .populate('createdBy', 'name email platformRole');

  return fresh;
};

/**
 * Publish an existing draft assignment (idempotent if already published).
 */
const publishAssignment = async (assignmentId, user, { ipAddress = '' } = {}) => {
  const assignment = await Assignment.findById(assignmentId);
  if (!assignment) {
    throw createHttpError('Assignment not found', 404);
  }
  const course = await Course.findById(assignment.courseId);
  await assertAssignmentManagePermission(course, user, PERMISSIONS.ASSIGNMENTS_PUBLISH);

  if (assignment.status === 'archived') {
    throw createHttpError('Archived assignments cannot be published', 400);
  }

  // Validate due date and audience before publishing
  if (!assignment.dueAt || Number.isNaN(new Date(assignment.dueAt).getTime()) || new Date(assignment.dueAt).getTime() <= Date.now()) {
    throw createHttpError('Cannot publish an assignment with a missing or past due date', 400);
  }
  await validateAndNormalizeTargetAudience(assignment.targetAudience, course);

  const wasAlreadyPublished = assignment.status === 'published';
  if (!wasAlreadyPublished) {
    assignment.status = 'published';
    assignment.publishedAt = assignment.publishedAt || new Date();
    assignment.cancelledAt = null;
    assignment.updatedBy = user._id;
    await assignment.save();
  }

  // Idempotent notification dispatch — duplicate calls with same dedupeKey create 0 duplicates
  const summary = await dispatchAssignmentNotifications({
    assignment,
    course,
    actor: user,
    type: 'ASSIGNMENT_PUBLISHED',
    title: `New Assignment: ${assignment.title}`,
    message: `${user.name || 'Your instructor'} published "${assignment.title}" in ${course.title}. Due ${formatDueDateLabel(assignment.dueAt)}.`,
    dedupeKey: `assignment:${assignment._id.toString()}:published`
  });

  if (!wasAlreadyPublished) {
    await auditService.recordAuditEvent({
      actorId: user._id,
      institutionId: assignment.institutionId || null,
      action: 'learning.assignment.published',
      ipAddress,
      status: 'SUCCESS',
      metadata: {
        assignmentId: assignment._id.toString(),
        courseId: course._id.toString(),
        title: assignment.title,
        notifiedCount: summary.createdCount
      }
    });
  }

  const fresh = await Assignment.findById(assignment._id)
    .populate('courseId', 'title slug scope institutionId')
    .populate('institutionId', 'name slug')
    .populate('createdBy', 'name email platformRole');

  return { assignment: fresh, notificationSummary: summary };
};

/**
 * Update an assignment and trigger smart, deduplicated notifications for meaningful changes.
 */
const updateAssignment = async (assignmentId, data, user, { ipAddress = '' } = {}) => {
  const assignment = await Assignment.findById(assignmentId);
  if (!assignment) {
    throw createHttpError('Assignment not found', 404);
  }
  const course = await Course.findById(assignment.courseId);
  await assertAssignmentManagePermission(course, user, PERMISSIONS.ASSIGNMENTS_UPDATE);

  const previousStatus = assignment.status;
  const previousDueAt = assignment.dueAt ? new Date(assignment.dueAt) : null;
  const previousInstructions = String(assignment.instructions || '');
  const previousTitle = String(assignment.title || '');
  const previousMaxScore = assignment.maxScore;

  const nextStatus = data.status ? String(data.status).toLowerCase() : assignment.status;
  if (!['draft', 'published', 'cancelled', 'archived'].includes(nextStatus)) {
    throw createHttpError("status must be 'draft', 'published', 'cancelled', or 'archived'", 400);
  }
  if (nextStatus === 'published' && previousStatus !== 'published') {
    await assertAssignmentManagePermission(course, user, PERMISSIONS.ASSIGNMENTS_PUBLISH);
  }

  const nextTitle = data.title !== undefined ? String(data.title).trim() : assignment.title;
  const nextInstructions =
    data.instructions !== undefined ? String(data.instructions).trim() : assignment.instructions;
  const nextDueAt = data.dueAt !== undefined ? new Date(data.dueAt) : assignment.dueAt;
  const nextMaxScore = data.maxScore !== undefined ? Number(data.maxScore) : assignment.maxScore;
  const nextPassingScore =
    data.passingScore !== undefined ? data.passingScore : assignment.passingScore;
  const nextSubmissionType =
    data.submissionType !== undefined ? data.submissionType : assignment.submissionType;

  const validated = validateAssignmentFields({
    title: nextTitle,
    instructions: nextInstructions,
    dueAt: nextDueAt,
    maxScore: nextMaxScore,
    passingScore: nextPassingScore,
    submissionType: nextSubmissionType,
    requireFutureDueDate: nextStatus === 'published' && (previousStatus !== 'published' || data.dueAt !== undefined)
  });

  const nextAttachments =
    data.attachments !== undefined ? normalizeAttachments(data.attachments) : assignment.attachments;
  const nextAudience =
    data.targetAudience !== undefined
      ? await validateAndNormalizeTargetAudience(data.targetAudience, course)
      : assignment.targetAudience;

  const dueDateChanged =
    Boolean(previousDueAt) && Math.abs(validated.dueAt.getTime() - previousDueAt.getTime()) > 60 * 1000;

  // Detect significant instruction / content change (ignore trivial whitespace/typo tweaks)
  const normPrev = previousInstructions.replace(/\s+/g, ' ').trim();
  const normNext = validated.instructions.replace(/\s+/g, ' ').trim();
  const lengthDelta = Math.abs(normNext.length - normPrev.length);
  const significantInstructionChange =
    normPrev !== normNext && (lengthDelta >= 20 || Boolean(data.notifyStudentsOnEdit));
  const significantContentChange =
    significantInstructionChange ||
    validated.title !== previousTitle ||
    validated.maxScore !== previousMaxScore;

  assignment.title = validated.title;
  if (data.departmentId !== undefined) {
    if (!data.departmentId) {
      assignment.departmentId = null;
    } else {
      await departmentService.assertDepartmentInInstitution(
        data.departmentId,
        course.scope === 'institution' ? course.institutionId : null
      );
      assignment.departmentId = data.departmentId;
    }
  }
  if (data.description !== undefined) {
    assignment.description = String(data.description || '').trim().slice(0, 2000);
  }
  assignment.instructions = validated.instructions;
  assignment.dueAt = validated.dueAt;
  assignment.maxScore = validated.maxScore;
  assignment.passingScore = validated.passingScore;
  assignment.submissionType = validated.submissionType;
  assignment.attachments = nextAttachments;
  assignment.targetAudience = nextAudience;
  assignment.status = nextStatus;
  assignment.updatedBy = user._id;

  if (nextStatus === 'published' && previousStatus !== 'published') {
    assignment.publishedAt = assignment.publishedAt || new Date();
    assignment.cancelledAt = null;
  }
  if (previousStatus === 'published' && (nextStatus === 'cancelled' || nextStatus === 'draft')) {
    assignment.cancelledAt = new Date();
    assignment.statusVersion = (assignment.statusVersion || 1) + 1;
  }
  if (previousStatus === 'published' && nextStatus === 'published' && significantContentChange) {
    assignment.contentVersion = (assignment.contentVersion || 1) + 1;
  }

  await assignment.save();

  // Notification logic for published assignments
  if (previousStatus !== 'published' && nextStatus === 'published') {
    await dispatchAssignmentNotifications({
      assignment,
      course,
      actor: user,
      type: 'ASSIGNMENT_PUBLISHED',
      title: `New Assignment: ${assignment.title}`,
      message: `${user.name || 'Your instructor'} published "${assignment.title}" in ${course.title}. Due ${formatDueDateLabel(assignment.dueAt)}.`,
      dedupeKey: `assignment:${assignment._id.toString()}:published`
    });
  } else if (previousStatus === 'published' && (nextStatus === 'cancelled' || nextStatus === 'draft')) {
    await dispatchAssignmentNotifications({
      assignment,
      course,
      actor: user,
      type: 'ASSIGNMENT_CANCELLED',
      title: `Assignment ${nextStatus === 'cancelled' ? 'Cancelled' : 'Unpublished'}: ${assignment.title}`,
      message: `"${assignment.title}" in ${course.title} has been ${nextStatus === 'cancelled' ? 'cancelled' : 'unpublished'} by ${user.name || 'your instructor'}.`,
      dedupeKey: `assignment:${assignment._id.toString()}:cancelled:v${assignment.statusVersion}`
    });
  } else if (previousStatus === 'published' && nextStatus === 'published') {
    if (dueDateChanged) {
      await dispatchAssignmentNotifications({
        assignment,
        course,
        actor: user,
        type: 'ASSIGNMENT_DUE_DATE_CHANGED',
        title: `Due Date Updated: ${assignment.title}`,
        message: `The due date for "${assignment.title}" (${course.title}) has been updated to ${formatDueDateLabel(assignment.dueAt)} by ${user.name || 'your instructor'}.`,
        dedupeKey: `assignment:${assignment._id.toString()}:due:${assignment.dueAt.toISOString()}`
      });
    }
    if (significantContentChange) {
      await dispatchAssignmentNotifications({
        assignment,
        course,
        actor: user,
        type: 'ASSIGNMENT_UPDATED',
        title: `Assignment Updated: ${assignment.title}`,
        message: `Instructions or requirements for "${assignment.title}" in ${course.title} were updated by ${user.name || 'your instructor'}. Due ${formatDueDateLabel(assignment.dueAt)}.`,
        dedupeKey: `assignment:${assignment._id.toString()}:updated:v${assignment.contentVersion}`
      });
    }
  }

  await auditService.recordAuditEvent({
    actorId: user._id,
    institutionId: assignment.institutionId || null,
    action: 'learning.assignment.updated',
    ipAddress,
    status: 'SUCCESS',
    metadata: {
      assignmentId: assignment._id.toString(),
      courseId: course._id.toString(),
      previousStatus,
      newStatus: assignment.status,
      dueDateChanged,
      significantContentChange
    }
  });

  return Assignment.findById(assignment._id)
    .populate('courseId', 'title slug scope institutionId')
    .populate('institutionId', 'name slug')
    .populate('createdBy', 'name email platformRole');
};

/**
 * Safely delete an assignment:
 * - Preserves submission & grade integrity by archiving when submissions exist.
 * - Hard-deletes when zero submissions exist.
 * - Notifies affected students if the assignment was published.
 */
const deleteAssignment = async (assignmentId, user, { reason = '', ipAddress = '' } = {}) => {
  const assignment = await Assignment.findById(assignmentId);
  if (!assignment) {
    throw createHttpError('Assignment not found', 404);
  }
  const course = await Course.findById(assignment.courseId);
  await assertAssignmentManagePermission(course, user, PERMISSIONS.ASSIGNMENTS_DELETE);

  const wasPublished = assignment.status === 'published';
  const submissionCount = await AssignmentSubmission.countDocuments({ assignmentId: assignment._id });

  let deletionMode = 'soft';
  if (submissionCount === 0) {
    if (wasPublished) {
      await dispatchAssignmentNotifications({
        assignment,
        course,
        actor: user,
        type: 'ASSIGNMENT_DELETED',
        title: `Assignment Removed: ${assignment.title}`,
        message: `"${assignment.title}" in ${course.title} has been removed by ${user.name || 'your instructor'}.`,
        dedupeKey: `assignment:${assignment._id.toString()}:deleted`,
        persistState: false
      });
    }
    await Assignment.deleteOne({ _id: assignment._id });
    deletionMode = 'hard';
  } else {
    assignment.status = 'archived';
    assignment.updatedBy = user._id;
    await assignment.save();
    if (wasPublished) {
      await dispatchAssignmentNotifications({
        assignment,
        course,
        actor: user,
        type: 'ASSIGNMENT_DELETED',
        title: `Assignment Archived: ${assignment.title}`,
        message: `"${assignment.title}" in ${course.title} has been closed and archived. Your existing submission remains preserved.`,
        dedupeKey: `assignment:${assignment._id.toString()}:deleted`
      });
    }
  }

  await auditService.recordAuditEvent({
    actorId: user._id,
    institutionId: assignment.institutionId || null,
    action: 'learning.assignment.deleted',
    ipAddress,
    status: 'SUCCESS',
    metadata: {
      assignmentId: assignment._id.toString(),
      courseId: course._id.toString(),
      title: assignment.title,
      deletionMode,
      submissionCount,
      ...(reason ? { reason: String(reason).trim().slice(0, 500) } : {})
    }
  });

  return {
    assignmentId: assignment._id.toString(),
    deletionMode,
    submissionCount
  };
};

/**
 * Safely retry failed notification delivery for an assignment using its stored idempotent payload.
 */
const retryAssignmentNotifications = async (assignmentId, user, { ipAddress = '' } = {}) => {
  const assignment = await Assignment.findById(assignmentId);
  if (!assignment) {
    throw createHttpError('Assignment not found', 404);
  }
  const course = await Course.findById(assignment.courseId);
  await assertAssignmentManagePermission(course, user, PERMISSIONS.ASSIGNMENTS_MANAGE);

  const pending = assignment.notificationState?.pendingPayload;
  if (!pending) {
    if (assignment.status !== 'published') {
      throw createHttpError('No pending notifications to retry for this draft assignment', 400);
    }
    const summary = await dispatchAssignmentNotifications({
      assignment,
      course,
      actor: user,
      type: 'ASSIGNMENT_PUBLISHED',
      title: `New Assignment: ${assignment.title}`,
      message: `${user.name || 'Your instructor'} published "${assignment.title}" in ${course.title}. Due ${formatDueDateLabel(assignment.dueAt)}.`,
      dedupeKey: `assignment:${assignment._id.toString()}:published`
    });
    return { retried: true, summary };
  }

  const summary = await notificationService.createBulkNotifications(pending);
  await Assignment.updateOne(
    { _id: assignment._id },
    {
      $set: {
        notificationState: {
          lastEvent: pending.type,
          lastNotifiedAt: new Date(),
          notifiedCount: summary.createdCount,
          pendingRetry: false,
          lastError: '',
          pendingPayload: null
        }
      }
    }
  );

  await auditService.recordAuditEvent({
    actorId: user._id,
    institutionId: assignment.institutionId || null,
    action: 'learning.assignment.notifications_retried',
    ipAddress,
    status: 'SUCCESS',
    metadata: {
      assignmentId: assignment._id.toString(),
      createdCount: summary.createdCount,
      skippedCount: summary.skippedCount
    }
  });

  return { retried: true, summary };
};

/**
 * Strip targeting PII and internal notification retry payloads when serving assignments to students.
 */
const sanitizeAssignmentForStudent = (ass) => {
  if (!ass || typeof ass !== 'object') return ass;
  const { notificationState: _ignoredNotificationState, ...rest } = ass;
  if (rest.targetAudience && typeof rest.targetAudience === 'object') {
    rest.targetAudience = {
      mode: rest.targetAudience.mode,
      batchTag: rest.targetAudience.batchTag || ''
    };
  }
  return rest;
};

/**
 * List assignments for a specific course (filters drafts & non-targeted assignments out for students).
 */
const listAssignments = async (courseId, user = null) => {
  const course = await Course.findById(courseId);
  await assertCanReadLearningResource(course, user, 'course assignments');

  const isManager = user ? await canManageCourseAssignments(course, user, PERMISSIONS.ASSIGNMENTS_READ) : false;
  const canSeeDrafts =
    isManager ||
    (user &&
      (isPlatformAdminRole(user.platformRole) ||
        normalizePlatformRole(user.platformRole) === PLATFORM_ROLES.PLATFORM_SUPPORT));

  const query = { courseId: course._id };
  if (!canSeeDrafts) {
    query.status = { $in: ['published', 'cancelled'] };
  }

  const assignments = await Assignment.find(query)
    .populate('createdBy', 'name email')
    .sort({ dueAt: 1 })
    .lean();

  if (canSeeDrafts) {
    return assignments;
  }
  if (!user) {
    return assignments.map(sanitizeAssignmentForStudent);
  }

  // Filter strictly to assignments targeting this student
  const visible = [];
  for (const ass of assignments) {
    if (await isUserTargetedByAssignment(ass, course, user)) {
      visible.push(sanitizeAssignmentForStudent(ass));
    }
  }
  return visible;
};

/**
 * Get a single assignment detail with strict tenant, draft, and audience isolation.
 */
const getAssignmentById = async (assignmentId, user) => {
  if (!mongoose.isValidObjectId(assignmentId)) {
    throw createHttpError('Invalid assignment ID', 400);
  }
  const assignment = await Assignment.findById(assignmentId)
    .populate('courseId', 'title slug scope institutionId ownerId instructors status')
    .populate('institutionId', 'name slug')
    .populate('createdBy', 'name email platformRole')
    .lean();

  if (!assignment || !assignment.courseId) {
    throw createHttpError('Assignment not found', 404);
  }

  const course = assignment.courseId;
  const canManage = await canManageCourseAssignments(course, user, PERMISSIONS.ASSIGNMENTS_UPDATE);
  const isSupportReader =
    normalizePlatformRole(user.platformRole) === PLATFORM_ROLES.PLATFORM_SUPPORT;

  if (!canManage && !isSupportReader) {
    // Enforce course & institution isolation
    await assertCanReadLearningResource(course, user, 'assignment');

    if (assignment.status === 'draft') {
      throw createHttpError('Forbidden: draft assignments are not visible to students', 403);
    }

    const targeted = await isUserTargetedByAssignment(assignment, course, user);
    if (!targeted) {
      throw createHttpError('Forbidden: this assignment is not assigned to your class or group', 403);
    }
  }

  const mySubmission = await AssignmentSubmission.findOne({
    assignmentId: assignment._id,
    userId: user._id
  }).lean();

  const safeAssignment = !canManage && !isSupportReader
    ? sanitizeAssignmentForStudent(assignment)
    : assignment;

  return {
    ...safeAssignment,
    canManage,
    mySubmission: mySubmission || null
  };
};

/**
 * List all published assignments visible to the current student across their enrolled courses.
 */
const listMyAssignments = async (user) => {
  const enrollments = await Enrollment.find({
    userId: user._id,
    status: { $in: ['active', 'completed'] }
  }).lean();

  if (enrollments.length === 0) {
    return [];
  }

  const courseIds = enrollments.map((e) => e.courseId);
  const courses = await Course.find({ _id: { $in: courseIds }, status: 'published' }).lean();
  const courseMap = new Map(courses.map((c) => [c._id.toString(), c]));

  const assignments = await Assignment.find({
    courseId: { $in: courses.map((c) => c._id) },
    status: { $in: ['published', 'cancelled'] }
  })
    .populate('courseId', 'title slug scope institutionId')
    .populate('institutionId', 'name slug')
    .populate('createdBy', 'name email')
    .sort({ dueAt: 1 })
    .lean();

  const visible = [];
  for (const ass of assignments) {
    const course = courseMap.get(ass.courseId._id.toString());
    if (!course) continue;
    if (await isUserTargetedByAssignment(ass, course, user)) {
      visible.push(ass);
    }
  }

  const subIds = visible.map((a) => a._id);
  const mySubs =
    subIds.length > 0
      ? await AssignmentSubmission.find({
          assignmentId: { $in: subIds },
          userId: user._id
        }).lean()
      : [];
  const subMap = new Map(mySubs.map((s) => [s.assignmentId.toString(), s]));

  return visible.map((a) => ({
    ...sanitizeAssignmentForStudent(a),
    mySubmission: subMap.get(a._id.toString()) || null
  }));
};

/**
 * List assignments managed by the current authorized user.
 */
const listManagedAssignments = async (user, query = {}) => {
  const identity = rbacService.getPlatformIdentity(user);
  let courseFilter = {};

  if (identity.isPlatformSuperAdmin || identity.isPlatformAdmin) {
    courseFilter = {};
  } else if (identity.canonicalPlatformRole === PLATFORM_ROLES.PLATFORM_SUPPORT) {
    // Support can read assignments within platform visibility
    courseFilter = {};
  } else {
    const memberships = await rbacService.listActiveInstitutionMemberships(user._id);
    const adminOrModInstIds = memberships
      .filter((m) =>
        [INSTITUTION_ROLES.INSTITUTION_ADMIN, INSTITUTION_ROLES.INSTITUTION_MODERATOR].includes(
          normalizeInstitutionRole(m.role)
        )
      )
      .map((m) => m.institutionId);

    const teacherInstIds = memberships
      .filter((m) => normalizeInstitutionRole(m.role) === INSTITUTION_ROLES.INSTITUTION_TEACHER)
      .map((m) => m.institutionId);

    if (adminOrModInstIds.length === 0 && teacherInstIds.length === 0) {
      throw createHttpError('Forbidden: you do not have assignment management permissions', 403);
    }

    const allActiveInstIds = [
      ...new Set(memberships.map((m) => m.institutionId).filter(Boolean))
    ];
    const personalVisibilityFilter = {
      $or: [
        { scope: { $ne: 'institution' } },
        ...(allActiveInstIds.length > 0 ? [{ institutionId: { $in: allActiveInstIds } }] : [])
      ]
    };
    const orClauses = [
      { ownerId: user._id, ...personalVisibilityFilter },
      { instructors: user._id, ...personalVisibilityFilter }
    ];
    if (adminOrModInstIds.length > 0) {
      orClauses.push({ scope: 'institution', institutionId: { $in: adminOrModInstIds } });
    }
    courseFilter = { $or: orClauses };
  }

  const authorizedCourses = await Course.find(courseFilter).select('_id').lean();
  const filter = {
    courseId: { $in: authorizedCourses.map((c) => c._id) }
  };
  if (query.status && ['draft', 'published', 'cancelled', 'archived'].includes(query.status)) {
    filter.status = query.status;
  }
  if (query.courseId && mongoose.isValidObjectId(query.courseId)) {
    const allowedSet = new Set(authorizedCourses.map((c) => c._id.toString()));
    if (!allowedSet.has(String(query.courseId))) {
      throw createHttpError('Forbidden: you cannot access assignments for this course', 403);
    }
    filter.courseId = query.courseId;
  }

  return Assignment.find(filter)
    .populate('courseId', 'title slug scope institutionId')
    .populate('institutionId', 'name slug')
    .populate('createdBy', 'name email')
    .sort({ createdAt: -1 })
    .lean();
};

/**
 * Return institutions, courses, batches, and eligible students that the current creator
 * is authorized to select in the Assignment Creation form.
 */
const getAssignmentCreateContext = async (user) => {
  const identity = rbacService.getPlatformIdentity(user);
  let canCreate = false;
  let institutions = [];
  let courses = [];

  if (identity.isPlatformSuperAdmin || identity.isPlatformAdmin) {
    canCreate = true;
    [institutions, courses] = await Promise.all([
      Institution.find({ status: 'ACTIVE' }).select('name slug').sort({ name: 1 }).lean(),
      Course.find({ status: { $ne: 'archived' } })
        .select('title slug scope institutionId ownerId instructors status')
        .populate('institutionId', 'name slug')
        .sort({ createdAt: -1 })
        .lean()
    ]);
  } else if (identity.canonicalPlatformRole === PLATFORM_ROLES.PLATFORM_SUPPORT) {
    canCreate = await rbacService.hasPermission(user, PERMISSIONS.ASSIGNMENTS_CREATE);
    if (!canCreate) {
      throw createHttpError(
        'Forbidden: Platform Support requires explicit assignments:create permission',
        403
      );
    }
    [institutions, courses] = await Promise.all([
      Institution.find({ status: 'ACTIVE' }).select('name slug').sort({ name: 1 }).lean(),
      Course.find({ status: { $ne: 'archived' } })
        .select('title slug scope institutionId ownerId instructors status')
        .populate('institutionId', 'name slug')
        .sort({ createdAt: -1 })
        .lean()
    ]);
  } else {
    const memberships = await rbacService.listActiveInstitutionMemberships(user._id);
    const adminOrModInstIds = memberships
      .filter((m) =>
        [INSTITUTION_ROLES.INSTITUTION_ADMIN, INSTITUTION_ROLES.INSTITUTION_MODERATOR].includes(
          normalizeInstitutionRole(m.role)
        )
      )
      .map((m) => m.institutionId);

    const teacherInstIds = memberships
      .filter((m) => normalizeInstitutionRole(m.role) === INSTITUTION_ROLES.INSTITUTION_TEACHER)
      .map((m) => m.institutionId);

    const allCreatorInstIds = [...new Set([...adminOrModInstIds, ...teacherInstIds].map((id) => id.toString()))];
    if (allCreatorInstIds.length === 0) {
      throw createHttpError('Forbidden: you do not have permission to create assignments', 403);
    }
    canCreate = true;

    const orClauses = [];
    if (adminOrModInstIds.length > 0) {
      orClauses.push({ scope: 'institution', institutionId: { $in: adminOrModInstIds } });
    }
    if (teacherInstIds.length > 0) {
      orClauses.push({
        scope: 'institution',
        institutionId: { $in: teacherInstIds },
        $or: [{ ownerId: user._id }, { instructors: user._id }]
      });
      orClauses.push({
        scope: 'global',
        $or: [{ ownerId: user._id }, { instructors: user._id }]
      });
    } else if (adminOrModInstIds.length > 0) {
      orClauses.push({
        scope: 'global',
        $or: [{ ownerId: user._id }, { instructors: user._id }]
      });
    }

    [institutions, courses] = await Promise.all([
      Institution.find({ _id: { $in: allCreatorInstIds }, status: 'ACTIVE' })
        .select('name slug')
        .sort({ name: 1 })
        .lean(),
      Course.find({ status: { $ne: 'archived' }, $or: orClauses })
        .select('title slug scope institutionId ownerId instructors status')
        .populate('institutionId', 'name slug')
        .sort({ createdAt: -1 })
        .lean()
    ]);
  }

  const enrichedCourses = await Promise.all(
    courses.map(async (course) => {
      const students = await getEligibleStudentsForCourse(course);
      const batches = [...new Set(students.map((s) => s.batch).filter(Boolean))].sort();
      return {
        _id: course._id,
        title: course.title,
        slug: course.slug,
        scope: course.scope,
        status: course.status,
        institutionId: course.institutionId?._id || course.institutionId || null,
        institutionName: course.institutionId?.name || null,
        studentCount: students.length,
        batches,
        students
      };
    })
  );

  return {
    canCreate,
    canPublish:
      identity.isPlatformSuperAdmin ||
      identity.isPlatformAdmin ||
      (identity.canonicalPlatformRole === PLATFORM_ROLES.PLATFORM_SUPPORT
        ? await rbacService.hasPermission(user, PERMISSIONS.ASSIGNMENTS_PUBLISH)
        : true),
    institutions,
    courses: enrichedCourses
  };
};

/**
 * Submit an assignment (students only within their eligible course & target audience).
 */
const submitAssignment = async (assignmentId, data, user) => {
  const assignment = await Assignment.findById(assignmentId);
  if (!assignment) {
    throw createHttpError('Assignment not found', 404);
  }
  if (assignment.status !== 'published') {
    throw createHttpError('This assignment is not currently accepting submissions', 400);
  }

  const course = await Course.findById(assignment.courseId);
  if (!course) {
    throw createHttpError('Associated course not found', 404);
  }

  // Enforce institution isolation
  if (course.scope === 'institution' && course.institutionId) {
    const mem = await rbacService.getActiveInstitutionMembership(user._id, course.institutionId);
    if (!mem) {
      throw createHttpError('Forbidden: you must be an active member of this institution to submit', 403);
    }
  }

  // Check enrollment
  const enrollment = await Enrollment.findOne({
    courseId: assignment.courseId,
    userId: user._id,
    status: { $in: ['active', 'completed'] }
  });

  if (!enrollment) {
    throw createHttpError('Must be enrolled in the course to submit an assignment', 403);
  }

  // Check audience targeting eligibility
  const targeted = await isUserTargetedByAssignment(assignment, course, user);
  if (!targeted) {
    throw createHttpError('Forbidden: this assignment is not assigned to your class or group', 403);
  }

  const submission = await AssignmentSubmission.findOneAndUpdate(
    { assignmentId: assignment._id, userId: user._id },
    {
      content: data.content || '',
      fileUrl: data.fileUrl || '',
      submittedAt: new Date()
    },
    { returnDocument: 'after', upsert: true, setDefaultsOnInsert: true }
  );

  return submission;
};

/**
 * List all submissions for an assignment (authorized managers/instructors only).
 */
const listSubmissions = async (assignmentId, user) => {
  const assignment = await Assignment.findById(assignmentId);
  if (!assignment) {
    throw createHttpError('Assignment not found', 404);
  }

  const course = await Course.findById(assignment.courseId);
  await assertAssignmentManagePermission(course, user, PERMISSIONS.ASSIGNMENTS_MANAGE);

  const submissions = await AssignmentSubmission.find({ assignmentId })
    .populate('userId', 'name email avatarUrl')
    .sort({ submittedAt: -1 });

  return submissions;
};

/**
 * Grade a student assignment submission (authorized managers/instructors only).
 */
const gradeSubmission = async (submissionId, { score, feedback }, user) => {
  const submission = await AssignmentSubmission.findById(submissionId);
  if (!submission) {
    throw createHttpError('Submission not found', 404);
  }

  const assignment = await Assignment.findById(submission.assignmentId);
  if (!assignment) {
    throw createHttpError('Associated assignment not found', 404);
  }

  const course = await Course.findById(assignment.courseId);
  await assertAssignmentManagePermission(course, user, PERMISSIONS.ASSIGNMENTS_MANAGE);

  if (score > assignment.maxScore) {
    throw createHttpError(`Score cannot exceed maximum allowed score of ${assignment.maxScore}`, 400);
  }

  submission.grade = {
    score,
    feedback: feedback || '',
    gradedBy: user._id,
    gradedAt: new Date()
  };

  await submission.save();

  try {
    await notificationService.createBulkNotifications({
      recipientIds: [submission.userId],
      senderId: user._id,
      institutionId: course?.institutionId || null,
      type: 'ASSIGNMENT_GRADED',
      title: `Assignment Graded: ${assignment.title}`,
      message: `Your submission for "${assignment.title}" was graded (${score} / ${assignment.maxScore}).`,
      resourceType: 'assignment',
      resourceId: assignment._id,
      actionUrl: `/assignments/${assignment._id}`,
      metadata: {
        assignmentId: assignment._id.toString(),
        submissionId: submission._id.toString(),
        score,
        maxScore: assignment.maxScore
      }
    });
  } catch {
    // Non-blocking grade notification
  }

  return submission;
};

module.exports = {
  createAssignment,
  publishAssignment,
  updateAssignment,
  deleteAssignment,
  retryAssignmentNotifications,
  listAssignments,
  getAssignmentById,
  listMyAssignments,
  listManagedAssignments,
  getAssignmentCreateContext,
  submitAssignment,
  listSubmissions,
  gradeSubmission,
  resolveTargetStudentIds,
  assertAssignmentManagePermission
};
