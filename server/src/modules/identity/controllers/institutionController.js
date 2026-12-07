const membershipService = require('../services/membershipService');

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

module.exports = {
  getInstitution,
  createInstitution,
  submitApplication,
  listPublicDirectory
};
