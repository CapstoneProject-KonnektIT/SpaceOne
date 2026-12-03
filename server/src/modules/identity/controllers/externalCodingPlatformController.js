const codingPlatformService = require('../services/externalCodingPlatformService');

const getClientIp = (req) => req.ip || req.connection?.remoteAddress || '';

const listMyCodingPlatforms = async (req, res, next) => {
  try {
    const platforms = await codingPlatformService.listMyCodingPlatforms(req.user._id);
    return res.status(200).json({
      success: true,
      data: { platforms }
    });
  } catch (err) {
    return next(err);
  }
};

const addCodingPlatform = async (req, res, next) => {
  try {
    const platform = await codingPlatformService.addCodingPlatform(req.user, req.body, {
      ipAddress: getClientIp(req)
    });
    return res.status(201).json({
      success: true,
      message: 'Coding profile link added',
      data: { platform }
    });
  } catch (err) {
    return next(err);
  }
};

const updateCodingPlatform = async (req, res, next) => {
  try {
    const platform = await codingPlatformService.updateCodingPlatform(
      req.user,
      req.params.id,
      req.body,
      { ipAddress: getClientIp(req) }
    );
    return res.status(200).json({
      success: true,
      message: 'Coding profile link updated',
      data: { platform }
    });
  } catch (err) {
    return next(err);
  }
};

const removeCodingPlatform = async (req, res, next) => {
  try {
    const result = await codingPlatformService.removeCodingPlatform(req.user, req.params.id, {
      ipAddress: getClientIp(req)
    });
    return res.status(200).json({
      success: true,
      message: 'Coding profile link removed',
      data: result
    });
  } catch (err) {
    return next(err);
  }
};

const listUserCodingPlatforms = async (req, res, next) => {
  try {
    const platforms = await codingPlatformService.listVisibleCodingPlatformsForUser(
      req.params.userId,
      req.user
    );
    return res.status(200).json({
      success: true,
      data: { platforms }
    });
  } catch (err) {
    return next(err);
  }
};

module.exports = {
  listMyCodingPlatforms,
  addCodingPlatform,
  updateCodingPlatform,
  removeCodingPlatform,
  listUserCodingPlatforms
};
