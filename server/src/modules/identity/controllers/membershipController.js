const membershipService = require('../services/membershipService');

const getMyMemberships = async (req, res, next) => {
  try {
    const memberships = await membershipService.getUserMemberships(req.user._id);
    return res.status(200).json({
      success: true,
      data: { memberships }
    });
  } catch (error) {
    next(error);
  }
};

const getMyInstitutionMembership = async (req, res, next) => {
  try {
    const membership = await membershipService.getInstitutionMembership(
      req.params.institutionId,
      req.user._id
    );
    if (!membership) {
      return res.status(404).json({
        success: false,
        message: 'You have no membership record for this institution'
      });
    }
    return res.status(200).json({
      success: true,
      data: { membership }
    });
  } catch (error) {
    next(error);
  }
};

const inviteMember = async (req, res, next) => {
  try {
    const { email, role, departmentId, batch } = req.body;
    const { institutionId } = req.params;

    const membership = await membershipService.inviteMember({
      institutionId,
      email,
      role: role || 'STUDENT',
      departmentId: departmentId || null,
      batch: batch || '',
      invitedByUserId: req.user._id
    });

    return res.status(201).json({
      success: true,
      message: 'Invitation extended successfully',
      data: { membership }
    });
  } catch (error) {
    next(error);
  }
};

const resendInvitation = async (req, res, next) => {
  try {
    const { institutionId, membershipId } = req.params;
    const result = await membershipService.resendInvitation({
      institutionId,
      membershipId,
      actorId: req.user._id,
      ipAddress: req.ip || req.connection?.remoteAddress || ''
    });

    return res.status(200).json({
      success: true,
      message: 'Invitation resent successfully',
      data: result
    });
  } catch (error) {
    next(error);
  }
};

const revokeInvitation = async (req, res, next) => {
  try {
    const { institutionId, membershipId } = req.params;
    const membership = await membershipService.revokeInvitation({
      institutionId,
      membershipId,
      reason: req.body?.reason || '',
      actorId: req.user._id,
      ipAddress: req.ip || req.connection?.remoteAddress || ''
    });

    return res.status(200).json({
      success: true,
      message: 'Invitation revoked',
      data: { membership }
    });
  } catch (error) {
    next(error);
  }
};

const acceptInvitation = async (req, res, next) => {
  try {
    const { institutionId } = req.params;
    const membership = await membershipService.acceptInvitation({
      institutionId,
      userId: req.user._id
    });

    return res.status(200).json({
      success: true,
      message: 'Invitation accepted. Membership is now active.',
      data: { membership }
    });
  } catch (error) {
    next(error);
  }
};

const updateStatus = async (req, res, next) => {
  try {
    const { institutionId, membershipId } = req.params;
    const { status } = req.body;

    const membership = await membershipService.updateMemberStatus({
      institutionId,
      membershipId,
      newStatus: status
    });

    return res.status(200).json({
      success: true,
      message: `Membership status updated to ${status}`,
      data: { membership }
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getMyMemberships,
  getMyInstitutionMembership,
  inviteMember,
  resendInvitation,
  revokeInvitation,
  acceptInvitation,
  updateStatus
};
