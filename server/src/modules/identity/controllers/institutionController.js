const membershipService = require('../services/membershipService');
const departmentService = require('../services/departmentService');

const getClientIp = (req) => req.ip || req.connection?.remoteAddress || '';

const getInstitution = async (req, res, next) => {
  try {
    const institution = await membershipService.getInstitutionById(req.params.institutionId);
    return res.status(200).json({
      success: true,
      data: { institution }
    });
  } catch (error) {
    next(error);
  }
};

const createInstitution = async (req, res, next) => {
  try {
    const { name, slug, institutionType, description, website } = req.body;
    if (!name || typeof name !== 'string' || name.trim().length < 2) {
      return res.status(400).json({
        success: false,
        message: 'Institution name is required and must be at least 2 characters'
      });
    }

    const institution = await membershipService.createInstitution({
      name,
      slug,
      institutionType,
      description,
      website,
      createdByUserId: req.user._id
    });

    return res.status(201).json({
      success: true,
      message: 'Institution created successfully',
      data: { institution }
    });
  } catch (error) {
    next(error);
  }
};

const submitApplication = async (req, res, next) => {
  try {
    const ipAddress = req.ip || req.connection?.remoteAddress || '';
    const application = await membershipService.submitOrganizationApplication(req.body || {}, {
      ipAddress
    });
    return res.status(201).json({
      success: true,
      message: 'Organization onboarding application submitted for Super Admin review',
      data: { application }
    });
  } catch (error) {
    next(error);
  }
};

const listPublicDirectory = async (req, res, next) => {
  try {
    const organizations = await membershipService.listPublicOrganizationDirectory({
      q: req.query?.q,
      limit: req.query?.limit
    });
    return res.status(200).json({
      success: true,
      data: { organizations }
    });
  } catch (error) {
    next(error);
  }
};

const sendApplicationOtp = async (req, res, next) => {
  try {
    const data = await membershipService.sendInstitutionApplicationOtp({
      officialEmail: req.body?.officialEmail,
      organizationName: req.body?.organizationName,
      ipAddress: getClientIp(req)
    });
    return res.status(200).json({
      success: true,
      message: 'Verification OTP issued for your official organization email',
      data
    });
  } catch (error) {
    next(error);
  }
};

const verifyApplicationOtp = async (req, res, next) => {
  try {
    const data = await membershipService.verifyInstitutionApplicationOtp({
      officialEmail: req.body?.officialEmail,
      otp: req.body?.otp,
      ipAddress: getClientIp(req)
    });
    return res.status(200).json({
      success: true,
      message: 'Official organization email verified successfully',
      data
    });
  } catch (error) {
    next(error);
  }
};

const getApplicationStatus = async (req, res, next) => {
  try {
    const application = await membershipService.lookupInstitutionApplicationStatus({
      officialEmail: req.query?.officialEmail || req.query?.email,
      applicationId: req.query?.applicationId
    });
    return res.status(200).json({
      success: true,
      data: { application }
    });
  } catch (error) {
    next(error);
  }
};

const respondToAdditionalInfo = async (req, res, next) => {
  try {
    const application = await membershipService.respondToAdditionalInfoRequest({
      applicationId: req.params.applicationId,
      officialEmail: req.body?.officialEmail,
      responseNote: req.body?.responseNote || req.body?.response || '',
      supportingDocuments: req.body?.supportingDocuments,
      ipAddress: getClientIp(req)
    });
    return res.status(200).json({
      success: true,
      message: 'Additional information submitted. Your application is back under review.',
      data: { application }
    });
  } catch (error) {
    next(error);
  }
};

const listDepartments = async (req, res, next) => {
  try {
    const departments = await departmentService.listDepartments({
      institutionId: req.params.institutionId,
      status: req.query?.status || '',
      q: req.query?.q || '',
      includeArchived: req.query?.includeArchived === 'true'
    });
    return res.status(200).json({
      success: true,
      data: { departments }
    });
  } catch (error) {
    next(error);
  }
};

const createDepartment = async (req, res, next) => {
  try {
    const department = await departmentService.createDepartment({
      institutionId: req.params.institutionId,
      name: req.body?.name,
      code: req.body?.code,
      description: req.body?.description,
      headUserId: req.body?.headUserId || null,
      actor: req.user,
      ipAddress: getClientIp(req)
    });
    return res.status(201).json({
      success: true,
      message: 'Department created successfully',
      data: { department }
    });
  } catch (error) {
    next(error);
  }
};

const updateDepartment = async (req, res, next) => {
  try {
    const department = await departmentService.updateDepartment({
      institutionId: req.params.institutionId,
      departmentId: req.params.departmentId,
      name: req.body?.name,
      code: req.body?.code,
      description: req.body?.description,
      headUserId: req.body?.headUserId,
      status: req.body?.status,
      actor: req.user,
      ipAddress: getClientIp(req)
    });
    return res.status(200).json({
      success: true,
      message: 'Department updated successfully',
      data: { department }
    });
  } catch (error) {
    next(error);
  }
};

const archiveDepartment = async (req, res, next) => {
  try {
    const result = await departmentService.archiveDepartment({
      institutionId: req.params.institutionId,
      departmentId: req.params.departmentId,
      hardDelete: req.query?.hardDelete === 'true' || req.body?.hardDelete === true,
      actor: req.user,
      ipAddress: getClientIp(req)
    });
    return res.status(200).json({
      success: true,
      message:
        result.deletionMode === 'deleted'
          ? 'Department permanently removed'
          : 'Department archived',
      data: result
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getInstitution,
  createInstitution,
  sendApplicationOtp,
  verifyApplicationOtp,
  submitApplication,
  getApplicationStatus,
  respondToAdditionalInfo,
  listPublicDirectory,
  listDepartments,
  createDepartment,
  updateDepartment,
  archiveDepartment
};
