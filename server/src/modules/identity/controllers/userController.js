const userService = require('../services/userService');
const avatarService = require('../services/avatarService');

const getIp = (req) =>
  req.ip || req.headers['x-forwarded-for'] || req.connection?.remoteAddress || '';

const getProfile = async (req, res, next) => {
  try {
    const user = await userService.getUserProfile(req.user._id);
    return res.status(200).json({
      success: true,
      data: { user }
    });
  } catch (error) {
    next(error);
  }
};

const updateProfile = async (req, res, next) => {
  try {
    const { name, bio, avatarUrl, careerProfile } = req.body;
    const user = await userService.updateUserProfile(req.user._id, {
      name,
      bio,
      avatarUrl,
      careerProfile
    });

    return res.status(200).json({
      success: true,
      message: 'Profile updated successfully',
      data: { user }
    });
  } catch (error) {
    next(error);
  }
};

const uploadAvatar = async (req, res, next) => {
  try {
    const data = await avatarService.uploadAvatar({
      userId: req.user._id,
      fileName: req.body?.fileName,
      mimeType: req.body?.mimeType,
      contentBase64: req.body?.contentBase64,
      ipAddress: getIp(req)
    });
    return res.status(201).json({
      success: true,
      message: 'Profile picture updated successfully',
      data
    });
  } catch (error) {
    next(error);
  }
};

const deleteAvatar = async (req, res, next) => {
  try {
    const data = await avatarService.deleteAvatar({
      userId: req.user._id,
      ipAddress: getIp(req)
    });
    return res.status(200).json({
      success: true,
      message: 'Profile picture removed successfully',
      data
    });
  } catch (error) {
    next(error);
  }
};

const getAvatar = async (req, res, next) => {
  try {
    const { buffer, contentType } = await avatarService.getAvatarFile({
      avatarId: req.params.avatarId
    });
    res.setHeader('Content-Type', contentType);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    return res.status(200).send(buffer);
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getProfile,
  updateProfile,
  uploadAvatar,
  deleteAvatar,
  getAvatar
};
