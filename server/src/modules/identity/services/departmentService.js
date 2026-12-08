const mongoose = require('mongoose');
const Department = require('../models/Department');
const Institution = require('../models/Institution');
const InstitutionMembership = require('../models/InstitutionMembership');
const Course = require('../../learning/models/Course');
const Assignment = require('../../learning/models/Assignment');
const Exam = require('../../learning/models/Exam');
const { recordAuditEvent } = require('../../rbac/auditService');

const createHttpError = (message, statusCode) => {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
};

/**
 * Verifies that a departmentId exists, belongs to the target institution, and (optionally) is ACTIVE.
 */
const assertDepartmentInInstitution = async (
  departmentId,
  institutionId,
  { requireActive = true } = {}
) => {
  if (!departmentId) {
    return null;
  }
  if (!mongoose.isValidObjectId(departmentId)) {
    throw createHttpError('Invalid departmentId', 400);
  }
  if (!institutionId || !mongoose.isValidObjectId(institutionId)) {
    throw createHttpError('Institution context is required when associating a department', 400);
  }

  const department = await Department.findOne({
    _id: departmentId,
    institutionId
  }).lean();

  if (!department) {
    throw createHttpError('Department not found in this institution', 404);
  }

  if (requireActive && department.status !== 'ACTIVE') {
    throw createHttpError('Cannot link records to an archived department', 400);
  }

  return department;
};

const assertHeadBelongsToInstitution = async (headUserId, institutionId) => {
  if (!headUserId) {
    return null;
  }
  if (!mongoose.isValidObjectId(headUserId)) {
    throw createHttpError('Invalid department head userId', 400);
  }
  const activeMember = await InstitutionMembership.findOne({
    institutionId,
    userId: headUserId,
    status: 'ACTIVE'
  }).lean();

  if (!activeMember) {
    throw createHttpError(
      'Department head must be an active member of this institution',
      400
    );
  }
  return activeMember;
};

const listDepartments = async ({
  institutionId,
  status = '',
  q = '',
  includeArchived = false
}) => {
  const institution = await Institution.findById(institutionId).lean();
  if (!institution) {
    throw createHttpError('Institution not found', 404);
  }

  const filter = { institutionId: institution._id };
  if (status && ['ACTIVE', 'ARCHIVED'].includes(status)) {
    filter.status = status;
  } else if (!includeArchived) {
    filter.status = 'ACTIVE';
  }

  if (q && typeof q === 'string' && q.trim()) {
    const escaped = q.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(escaped, 'i');
    filter.$or = [{ name: regex }, { code: regex }];
  }

  const departments = await Department.find(filter)
    .populate('headUserId', 'name email avatarUrl')
    .sort({ status: 1, name: 1 })
    .lean();

  if (departments.length === 0) {
    return [];
  }

  const deptIds = departments.map((d) => d._id);
  const [memberAgg, courseAgg] = await Promise.all([
    InstitutionMembership.aggregate([
      {
        $match: {
          institutionId: institution._id,
          departmentId: { $in: deptIds },
          status: 'ACTIVE'
        }
      },
      { $group: { _id: '$departmentId', count: { $sum: 1 } } }
    ]),
    Course.aggregate([
      {
        $match: {
          institutionId: institution._id,
          departmentId: { $in: deptIds }
        }
      },
      { $group: { _id: '$departmentId', count: { $sum: 1 } } }
    ])
  ]);

  const memberCountMap = new Map(memberAgg.map((r) => [String(r._id), r.count]));
  const courseCountMap = new Map(courseAgg.map((r) => [String(r._id), r.count]));

  return departments.map((dept) => ({
    ...dept,
    memberCount: memberCountMap.get(String(dept._id)) || 0,
    courseCount: courseCountMap.get(String(dept._id)) || 0
  }));
};

const createDepartment = async ({
  institutionId,
  name,
  code,
  description = '',
  headUserId = null,
  actor,
  ipAddress = ''
}) => {
  const institution = await Institution.findById(institutionId);
  if (!institution) {
    throw createHttpError('Institution not found', 404);
  }
  if (institution.status !== 'ACTIVE') {
    throw createHttpError('Cannot create departments in a suspended or inactive institution', 403);
  }

  const cleanName = typeof name === 'string' ? name.trim() : '';
  const cleanCode = typeof code === 'string' ? code.trim().toUpperCase() : '';
  if (cleanName.length < 2 || cleanName.length > 120) {
    throw createHttpError('Department name must be between 2 and 120 characters', 400);
  }
  if (!/^[A-Z0-9][A-Z0-9_-]{1,23}$/.test(cleanCode)) {
    throw createHttpError(
      'Department code must be 2–24 characters using letters, numbers, hyphens, or underscores',
      400
    );
  }

  let resolvedHeadId = null;
  if (headUserId) {
    await assertHeadBelongsToInstitution(headUserId, institution._id);
    resolvedHeadId = headUserId;
  }

  let created;
  try {
    created = await Department.create({
      institutionId: institution._id,
      name: cleanName,
      normalizedName: cleanName.toLowerCase(),
      code: cleanCode,
      description: String(description || '').trim().slice(0, 500),
      headUserId: resolvedHeadId,
      status: 'ACTIVE',
      createdBy: actor?._id || null
    });
  } catch (err) {
    if (err && err.code === 11000) {
      throw createHttpError('Department with this name or code already exists in this institution', 409);
    }
    throw err;
  }

  await recordAuditEvent({
    actorId: actor?._id || null,
    actorRole: actor?.platformRole || null,
    institutionId: institution._id,
    targetEntityType: 'ORGANIZATION',
    targetEntityId: created._id.toString(),
    action: 'institution.department.created',
    ipAddress,
    status: 'SUCCESS',
    metadata: { name: created.name, code: created.code }
  });

  return Department.findById(created._id)
    .populate('headUserId', 'name email avatarUrl')
    .lean();
};

const updateDepartment = async ({
  institutionId,
  departmentId,
  name,
  code,
  description,
  headUserId,
  status,
  actor,
  ipAddress = ''
}) => {
  const [institution, department] = await Promise.all([
    Institution.findById(institutionId).select('status').lean(),
    Department.findOne({ _id: departmentId, institutionId })
  ]);
  if (!institution) {
    throw createHttpError('Institution not found', 404);
  }
  if (institution.status !== 'ACTIVE') {
    throw createHttpError('Cannot modify departments in a suspended or inactive institution', 403);
  }
  if (!department) {
    throw createHttpError('Department not found in this institution', 404);
  }

  if (name !== undefined) {
    const cleanName = typeof name === 'string' ? name.trim() : '';
    if (cleanName.length < 2 || cleanName.length > 120) {
      throw createHttpError('Department name must be between 2 and 120 characters', 400);
    }
    department.name = cleanName;
    department.normalizedName = cleanName.toLowerCase();
  }

  if (code !== undefined) {
    const cleanCode = typeof code === 'string' ? code.trim().toUpperCase() : '';
    if (!/^[A-Z0-9][A-Z0-9_-]{1,23}$/.test(cleanCode)) {
      throw createHttpError(
        'Department code must be 2–24 characters using letters, numbers, hyphens, or underscores',
        400
      );
    }
    department.code = cleanCode;
  }

  if (description !== undefined) {
    department.description = String(description || '').trim().slice(0, 500);
  }

  if (headUserId !== undefined) {
    if (!headUserId) {
      department.headUserId = null;
    } else {
      await assertHeadBelongsToInstitution(headUserId, institutionId);
      department.headUserId = headUserId;
    }
  }

  if (status !== undefined) {
    if (!['ACTIVE', 'ARCHIVED'].includes(status)) {
      throw createHttpError("Department status must be 'ACTIVE' or 'ARCHIVED'", 400);
    }
    department.status = status;
  }

  try {
    await department.save();
  } catch (err) {
    if (err && err.code === 11000) {
      throw createHttpError('Department with this name or code already exists in this institution', 409);
    }
    throw err;
  }

  await recordAuditEvent({
    actorId: actor?._id || null,
    actorRole: actor?.platformRole || null,
    institutionId,
    targetEntityType: 'ORGANIZATION',
    targetEntityId: department._id.toString(),
    action: 'institution.department.updated',
    ipAddress,
    status: 'SUCCESS',
    metadata: { name: department.name, code: department.code, status: department.status }
  });

  return Department.findById(department._id)
    .populate('headUserId', 'name email avatarUrl')
    .lean();
};

const archiveDepartment = async ({
  institutionId,
  departmentId,
  hardDelete = false,
  actor,
  ipAddress = ''
}) => {
  const [institution, department] = await Promise.all([
    Institution.findById(institutionId).select('status').lean(),
    Department.findOne({ _id: departmentId, institutionId })
  ]);
  if (!institution) {
    throw createHttpError('Institution not found', 404);
  }
  if (institution.status !== 'ACTIVE') {
    throw createHttpError('Cannot archive departments in a suspended or inactive institution', 403);
  }
  if (!department) {
    throw createHttpError('Department not found in this institution', 404);
  }

  const [memberCount, courseCount, assignmentCount, examCount] = await Promise.all([
    InstitutionMembership.countDocuments({ institutionId, departmentId: department._id }),
    Course.countDocuments({ institutionId, departmentId: department._id }),
    Assignment.countDocuments({ institutionId, departmentId: department._id }),
    Exam.countDocuments({ institutionId, departmentId: department._id })
  ]);

  const refCount = memberCount + courseCount + assignmentCount + examCount;
  let deletionMode = 'archived';

  if (hardDelete && refCount === 0) {
    await Department.deleteOne({ _id: department._id });
    deletionMode = 'deleted';
  } else {
    department.status = 'ARCHIVED';
    await department.save();
  }

  await recordAuditEvent({
    actorId: actor?._id || null,
    actorRole: actor?.platformRole || null,
    institutionId,
    targetEntityType: 'ORGANIZATION',
    targetEntityId: department._id.toString(),
    action: 'institution.department.archived',
    ipAddress,
    status: 'SUCCESS',
    metadata: { name: department.name, code: department.code, deletionMode, refCount }
  });

  return {
    departmentId: String(department._id),
    status: deletionMode === 'deleted' ? 'DELETED' : department.status,
    deletionMode,
    refCount
  };
};

module.exports = {
  assertDepartmentInInstitution,
  listDepartments,
  createDepartment,
  updateDepartment,
  archiveDepartment
};
